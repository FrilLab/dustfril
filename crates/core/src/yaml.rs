//! The YAML that DustFril reads: workflows, pnpm lockfiles, and settings.
//!
//! The options keep the meaning that these files always had here: `on` is
//! text, `<<` is an ordinary key, and `010` is not a number. Errors never quote
//! the file, because it can hold a token.

use std::{collections::HashSet, fmt};

use serde::{
    Deserialize, Deserializer, Serialize, Serializer,
    de::{DeserializeOwned, Error as _, MapAccess, SeqAccess, Visitor},
    ser::SerializeMap,
};
use serde_saphyr::{
    Error, Options,
    options::{DuplicateKeyPolicy, MergeKeyPolicy, NonFiniteFloatPolicy},
};

/// Any YAML value. A tag is dropped and the value under it is kept.
#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Number(Number),
    String(String),
    Sequence(Vec<Value>),
    Mapping(Mapping),
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Number {
    Integer(i128),
    Float(f64),
}

/// The entries in the order of the file. No key occurs twice.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Mapping(Vec<(Value, Value)>);

pub(crate) fn from_str<T: DeserializeOwned>(content: &str) -> Result<T, Error> {
    serde_saphyr::from_str_with_options(content, options())
}

/// Refuses a file with a tag that nothing here understands. Settings use this,
/// because another program could read such a value differently.
pub(crate) fn from_str_without_custom_tags<T: DeserializeOwned>(content: &str) -> Result<T, Error> {
    let mut options = options();
    options.reject_unsupported_tags = true;
    serde_saphyr::from_str_with_options(content, options)
}

pub(crate) fn to_string(value: &Value) -> Result<String, serde_saphyr::ser::Error> {
    serde_saphyr::to_string(value)
}

fn options() -> Options {
    serde_saphyr::options! {
        // Lockfiles of large workspaces are long, and a workflow can use one
        // anchor in every job. What an alias expands to stays limited.
        budget: serde_saphyr::budget! {
            max_events: 20_000_000,
            max_nodes: 20_000_000,
            max_total_scalar_bytes: 512 * 1024 * 1024,
            max_depth: 128,
            enforce_alias_anchor_ratio: false,
        },
        bom_inside_document_as_content: true,
        duplicate_keys: DuplicateKeyPolicy::PassThrough,
        merge_keys: MergeKeyPolicy::AsOrdinary,
        leading_zero_numbers_as_strings: true,
        allow_numeric_underscores: false,
        lowercase_radix_prefixes_only: true,
        strict_booleans: true,
        null_as_string: true,
        ignore_binary_tag_for_string: true,
        reject_tagged_field_names: false,
        non_finite_float_policy: NonFiniteFloatPolicy::PassThrough,
        block_scalar_indent_at_least_one: true,
        with_snippet: false,
    }
}

impl Value {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Self::String(value) => Some(value),
            _ => None,
        }
    }

    pub fn as_sequence(&self) -> Option<&[Value]> {
        match self {
            Self::Sequence(values) => Some(values),
            _ => None,
        }
    }

    pub fn as_mapping(&self) -> Option<&Mapping> {
        match self {
            Self::Mapping(mapping) => Some(mapping),
            _ => None,
        }
    }

    pub fn get(&self, key: &str) -> Option<&Value> {
        self.as_mapping()?.get(key)
    }
}

impl Mapping {
    pub fn get(&self, key: &str) -> Option<&Value> {
        self.iter()
            .find(|(name, _)| name.as_str() == Some(key))
            .map(|(_, value)| value)
    }

    pub fn iter(&self) -> impl Iterator<Item = (&Value, &Value)> {
        self.0.iter().map(|(key, value)| (key, value))
    }

    pub fn keys(&self) -> impl Iterator<Item = &Value> {
        self.0.iter().map(|(key, _)| key)
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl fmt::Display for Number {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Integer(value) => value.fmt(formatter),
            Self::Float(value) if value.is_nan() => formatter.write_str(".nan"),
            Self::Float(value) if value.is_infinite() => {
                formatter.write_str(if *value > 0.0 { ".inf" } else { "-.inf" })
            }
            // Keeps the point of a version such as `6.0`.
            Self::Float(value) => write!(formatter, "{value:?}"),
        }
    }
}

impl Serialize for Value {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        match self {
            Self::Null => serializer.serialize_unit(),
            Self::Bool(value) => serializer.serialize_bool(*value),
            Self::Number(Number::Integer(value)) => {
                match (i64::try_from(*value), u64::try_from(*value)) {
                    (Ok(value), _) => serializer.serialize_i64(value),
                    (_, Ok(value)) => serializer.serialize_u64(value),
                    _ => serializer.serialize_i128(*value),
                }
            }
            Self::Number(Number::Float(value)) => serializer.serialize_f64(*value),
            Self::String(value) => serializer.serialize_str(value),
            Self::Sequence(values) => values.serialize(serializer),
            Self::Mapping(mapping) => {
                let mut map = serializer.serialize_map(Some(mapping.0.len()))?;
                for (key, value) in mapping.iter() {
                    map.serialize_entry(key, value)?;
                }
                map.end()
            }
        }
    }
}

impl<'de> Deserialize<'de> for Value {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(ValueVisitor)
    }
}

struct ValueVisitor;

impl<'de> Visitor<'de> for ValueVisitor {
    type Value = Value;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("any YAML value")
    }

    fn visit_unit<E>(self) -> Result<Value, E> {
        Ok(Value::Null)
    }

    fn visit_none<E>(self) -> Result<Value, E> {
        Ok(Value::Null)
    }

    fn visit_some<D: Deserializer<'de>>(self, deserializer: D) -> Result<Value, D::Error> {
        Value::deserialize(deserializer)
    }

    fn visit_bool<E>(self, value: bool) -> Result<Value, E> {
        Ok(Value::Bool(value))
    }

    fn visit_i64<E>(self, value: i64) -> Result<Value, E> {
        Ok(Value::Number(Number::Integer(value.into())))
    }

    fn visit_u64<E>(self, value: u64) -> Result<Value, E> {
        Ok(Value::Number(Number::Integer(value.into())))
    }

    fn visit_i128<E>(self, value: i128) -> Result<Value, E> {
        Ok(Value::Number(Number::Integer(value)))
    }

    fn visit_f64<E>(self, value: f64) -> Result<Value, E> {
        Ok(Value::Number(Number::Float(value)))
    }

    fn visit_str<E>(self, value: &str) -> Result<Value, E> {
        Ok(Value::String(value.to_owned()))
    }

    fn visit_string<E>(self, value: String) -> Result<Value, E> {
        Ok(Value::String(value))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut access: A) -> Result<Value, A::Error> {
        let mut values = Vec::new();
        while let Some(value) = access.next_element()? {
            values.push(value);
        }
        Ok(Value::Sequence(values))
    }

    fn visit_map<A: MapAccess<'de>>(self, mut access: A) -> Result<Value, A::Error> {
        let mut entries = Vec::new();
        let mut known = HashSet::new();
        while let Some((key, value)) = access.next_entry::<Value, Value>()? {
            if !known.insert(format!("{key:?}")) {
                return Err(A::Error::custom("a mapping has the same key twice"));
            }
            entries.push((key, value));
        }
        Ok(Value::Mapping(Mapping(entries)))
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use super::*;

    fn value(content: &str) -> Value {
        from_str(content).unwrap()
    }

    #[test]
    fn plain_text_that_other_yaml_versions_convert_stays_text() {
        for text in [
            "on", "off", "yes", "No", "y", "010", "0XFF", "1_000", "1.2.3",
        ] {
            assert_eq!(value(text), Value::String(text.to_owned()));
            assert_eq!(value(&format!("{text}: 1")).get(text), Some(&value("1")));
        }
        assert_eq!(value("True"), Value::Bool(true));
        assert_eq!(value("~"), Value::Null);
    }

    #[test]
    fn numbers_keep_the_form_of_a_version() {
        for (written, shown) in [("9", "9"), ("5.4", "5.4"), ("6.0", "6.0"), ("0x1F", "31")] {
            let Value::Number(number) = value(written) else {
                panic!("{written} is a number");
            };
            assert_eq!(number.to_string(), shown);
        }
        // A field that is text takes the number as it is written.
        let names: BTreeMap<String, String> = from_str("a: 1.10\nb: ~\nc: true").unwrap();
        assert_eq!(names["a"], "1.10");
        assert_eq!(names["b"], "~");
        assert_eq!(names["c"], "true");
    }

    #[test]
    fn a_merge_key_is_an_ordinary_key() {
        let document = value("base: &base {A: 1}\njob:\n  <<: *base\n  B: 2\n");
        let job = document.get("job").unwrap();
        assert_eq!(job.get("A"), None);
        assert_eq!(job.get("<<"), document.get("base"));
    }

    #[test]
    fn a_key_that_occurs_twice_is_an_error() {
        assert!(from_str::<Value>("a: 1\na: 2").is_err());
        assert!(from_str::<Value>("1: a\n1: b").is_err());
        assert!(from_str::<Value>("1: a\n'1': b").is_ok());
    }

    #[test]
    fn hostile_files_end_with_an_error() {
        let mut aliases = String::from("a0: &a0 [x, x, x, x, x, x, x, x, x, x]\n");
        for level in 1..12 {
            let previous = format!("*a{},", level - 1).repeat(10);
            aliases.push_str(&format!("a{level}: &a{level} [{previous}]\n"));
        }
        assert!(from_str::<Value>(&aliases).is_err());
        assert!(from_str::<Value>(&"[".repeat(100_000)).is_err());
        assert!(from_str::<Value>("a: &a [*a]").is_err());
        assert!(from_str::<Value>("a: 1\n---\nb: 2").is_err());
    }

    #[test]
    fn a_long_lockfile_and_many_uses_of_one_anchor_are_read() {
        let mut lockfile = String::from("packages:\n");
        for package in 0..150_000 {
            lockfile.push_str(&format!("  /p{package}@1.0.0:\n    dev: true\n"));
        }
        assert!(from_str::<Value>(&lockfile).is_ok());

        let mut jobs = String::from("shared: &shared {A: 1}\n");
        for job in 0..500 {
            jobs.push_str(&format!("job{job}: *shared\n"));
        }
        assert!(from_str::<Value>(&jobs).is_ok());
    }

    #[test]
    fn an_error_does_not_quote_the_file() {
        for content in [
            "token: hunter2\ntoken: hunter2",
            "token: [hunter2",
            "hunter2",
        ] {
            let error = from_str::<BTreeMap<String, Value>>(content);
            let error = error.err().or_else(|| from_str::<Value>(content).err());
            assert!(!error.unwrap().to_string().contains("hunter2"), "{content}");
        }
    }
}
