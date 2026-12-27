use std::{fmt, str::FromStr, time::SystemTime};

use jiff::{SignedDuration, tz::TimeZone};
use serde::{Deserialize, Deserializer, Serialize, Serializer, de::Error as _};

/// A moment in UTC. It is saved as RFC 3339 text with a `Z` and as many
/// fraction digits as it needs, in groups of three. History, snapshots, and
/// baselines from every version have this form.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Timestamp(jiff::Timestamp);

impl Timestamp {
    pub const UNIX_EPOCH: Self = Self(jiff::Timestamp::UNIX_EPOCH);

    pub fn now() -> Self {
        Self(jiff::Timestamp::now())
    }

    /// `None` when the calendar does not reach that far.
    pub fn from_unix_millis(milliseconds: i64) -> Option<Self> {
        jiff::Timestamp::from_millisecond(milliseconds)
            .ok()
            .map(Self)
    }

    pub fn from_system_time(time: SystemTime) -> Option<Self> {
        jiff::Timestamp::try_from(time).ok().map(Self)
    }

    pub fn unix_millis(self) -> i64 {
        // Rounds toward the past, also before 1970.
        self.0.as_nanosecond().div_euclid(1_000_000) as i64
    }

    pub fn unix_nanos(self) -> i128 {
        self.0.as_nanosecond()
    }

    /// The moment this many days of 24 hours earlier.
    pub fn days_before(self, days: u32) -> Option<Self> {
        self.0
            .checked_sub(SignedDuration::from_hours(i64::from(days) * 24))
            .ok()
            .map(Self)
    }

    /// Formats the moment in the timezone of this computer.
    pub fn format_local(self, format: &str) -> String {
        self.0
            .to_zoned_datetime(TimeZone::system())
            .strftime(format)
            .to_string()
    }

    pub fn format_utc(self, format: &str) -> String {
        self.0.strftime(format).to_string()
    }

    /// RFC 3339 with `+00:00`, the form that the desktop page receives.
    pub fn to_rfc3339(self) -> String {
        format!("{}+00:00", self.date_and_time('T'))
    }

    fn date_and_time(self, separator: char) -> String {
        let nanoseconds = self.0.as_nanosecond().rem_euclid(1_000_000_000);
        let fraction = if nanoseconds == 0 {
            String::new()
        } else if nanoseconds % 1_000_000 == 0 {
            format!(".{:03}", nanoseconds / 1_000_000)
        } else if nanoseconds % 1_000 == 0 {
            format!(".{:06}", nanoseconds / 1_000)
        } else {
            format!(".{nanoseconds:09}")
        };
        let seconds = self.format_utc(&format!("%Y-%m-%d{separator}%H:%M:%S"));
        format!("{seconds}{fraction}")
    }
}

impl fmt::Display for Timestamp {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{} UTC", self.date_and_time(' '))
    }
}

impl FromStr for Timestamp {
    type Err = jiff::Error;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        text.parse().map(Self)
    }
}

impl Serialize for Timestamp {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&format!("{}Z", self.date_and_time('T')))
    }
}

impl<'de> Deserialize<'de> for Timestamp {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        String::deserialize(deserializer)?
            .parse()
            .map_err(D::Error::custom)
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;

    fn timestamp(text: &str) -> Timestamp {
        text.parse().unwrap()
    }

    #[test]
    fn every_form_keeps_the_text_of_earlier_versions() {
        for (seconds, nanoseconds, fraction) in [
            (0, 0, ""),
            (1, 120_000_000, ".120"),
            (1, 123_400_000, ".123400"),
            (1, 123_456_700, ".123456700"),
            (1, 1, ".000000001"),
        ] {
            let time = SystemTime::UNIX_EPOCH + Duration::new(seconds, nanoseconds);
            let time = Timestamp::from_system_time(time).unwrap();
            let clock = format!("00:00:0{seconds}{fraction}");
            assert_eq!(
                serde_json::to_string(&time).unwrap(),
                format!("\"1970-01-01T{clock}Z\"")
            );
            assert_eq!(time.to_rfc3339(), format!("1970-01-01T{clock}+00:00"));
            assert_eq!(time.to_string(), format!("1970-01-01 {clock} UTC"));
        }
    }

    #[test]
    fn times_with_an_offset_or_before_1970_are_read() {
        assert_eq!(
            timestamp("2026-01-02T12:04:05+09:00"),
            timestamp("2026-01-02T03:04:05Z")
        );
        let early = timestamp("1969-12-31T23:59:59.999500Z");
        assert_eq!(early.unix_millis(), -1);
        assert_eq!(
            serde_json::to_string(&early).unwrap(),
            "\"1969-12-31T23:59:59.999500Z\""
        );
        assert!(serde_json::from_str::<Timestamp>("\"yesterday\"").is_err());
    }

    #[test]
    fn a_day_before_is_always_24_hours() {
        assert_eq!(
            timestamp("2026-03-30T01:30:00Z").days_before(2),
            Some(timestamp("2026-03-28T01:30:00Z"))
        );
        assert_eq!(Timestamp::now().days_before(u32::MAX), None);
        assert_eq!(Timestamp::from_unix_millis(i64::MAX), None);
    }
}
