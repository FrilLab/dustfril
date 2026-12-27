//! The volumes that share the space of one APFS disk, as Disk Utility shows
//! them. macOS keeps these numbers, so nothing is scanned.

use plist::{Dictionary, Value};

use crate::models::{DiskLayout, DiskVolume, VolumeRole};

/// The volumes beside the one that holds `path`. `None` where the disk is not
/// divided this way, or the system does not say.
#[cfg(target_os = "macos")]
pub fn layout(path: &std::path::Path) -> Option<DiskLayout> {
    use std::{ffi::CStr, process::Command, time::Duration};

    use crate::{
        operation::CancellationToken,
        process::{self, Limits},
    };

    const LIMITS: Limits = Limits {
        timeout: Duration::from_secs(10),
        output_bytes: 4 * 1024 * 1024,
    };

    let filesystem = rustix::fs::statfs(path).ok()?;
    let name = filesystem.f_mntfromname.map(|byte| byte as u8);
    let device = CStr::from_bytes_until_nul(&name).ok()?.to_str().ok()?;
    let device = device.strip_prefix("/dev/")?;
    let finished = process::run(
        Command::new("/usr/sbin/diskutil").args(["apfs", "list", "-plist", container_of(device)?]),
        &LIMITS,
        &CancellationToken::default(),
    )
    .ok()?;
    if !finished.status.success() {
        return None;
    }
    parse(finished.stdout.as_bytes(), device)
}

#[cfg(not(target_os = "macos"))]
pub fn layout(_path: &std::path::Path) -> Option<DiskLayout> {
    None
}

/// `disk3` for a volume `disk3s5` or its snapshot `disk3s1s1`.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn container_of(device: &str) -> Option<&str> {
    let number = device.strip_prefix("disk")?;
    let digits = number.find(|digit: char| !digit.is_ascii_digit())?;
    (digits > 0 && number[digits..].starts_with('s')).then(|| &device[..4 + digits])
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn parse(output: &[u8], device: &str) -> Option<DiskLayout> {
    let list = Value::from_reader(std::io::Cursor::new(output)).ok()?;
    let number = |entry: &Dictionary, key: &str| entry.get(key)?.as_unsigned_integer();
    let text = |entry: &Dictionary, key: &str| Some(entry.get(key)?.as_string()?.to_owned());

    let wanted = container_of(device)?;
    let container = list
        .as_dictionary()?
        .get("Containers")?
        .as_array()?
        .iter()
        .filter_map(Value::as_dictionary)
        .find(|container| text(container, "ContainerReference").as_deref() == Some(wanted))?;
    let mut volumes = container
        .get("Volumes")?
        .as_array()?
        .iter()
        .filter_map(Value::as_dictionary)
        .map(|volume| {
            let id = text(volume, "DeviceIdentifier")?;
            Some(DiskVolume {
                name: text(volume, "Name")?,
                role: role(volume),
                // A volume of unknown size would make the others look complete.
                used_bytes: number(volume, "CapacityInUse")?,
                current: device == id
                    || device
                        .strip_prefix(id.as_str())
                        .is_some_and(|snapshot| snapshot.starts_with('s')),
                id,
            })
        })
        .collect::<Option<Vec<_>>>()?;
    volumes.sort_by(|left, right| (left.role, &left.id).cmp(&(right.role, &right.id)));

    let total_bytes = number(container, "CapacityCeiling")?;
    Some(DiskLayout {
        total_bytes,
        available_bytes: number(container, "CapacityFree")?.min(total_bytes),
        volumes,
    })
}

fn role(volume: &Dictionary) -> VolumeRole {
    let roles = volume.get("Roles").and_then(Value::as_array);
    match roles
        .and_then(|roles| roles.first())
        .and_then(Value::as_string)
    {
        Some("System") => VolumeRole::System,
        Some("Data") => VolumeRole::Data,
        Some("VM") => VolumeRole::Vm,
        Some("Preboot") => VolumeRole::Preboot,
        Some("Recovery") => VolumeRole::Recovery,
        Some("Update") => VolumeRole::Update,
        Some("Backup") => VolumeRole::Backup,
        _ => VolumeRole::Other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn volume(id: &str, name: &str, role: &str, used: &str) -> String {
        let roles = if role.is_empty() {
            String::new()
        } else {
            format!("<string>{role}</string>")
        };
        format!(
            "<dict><key>DeviceIdentifier</key><string>{id}</string>
             <key>Name</key><string>{name}</string>
             <key>Roles</key><array>{roles}</array>{used}</dict>"
        )
    }

    fn used(bytes: u64) -> String {
        format!("<key>CapacityInUse</key><integer>{bytes}</integer>")
    }

    fn list(volumes: &[String]) -> String {
        format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?><plist version=\"1.0\"><dict>
             <key>Containers</key><array>
             <dict><key>ContainerReference</key><string>disk1</string>
             <key>CapacityCeiling</key><integer>5</integer>
             <key>CapacityFree</key><integer>5</integer><key>Volumes</key><array/></dict>
             <dict><key>ContainerReference</key><string>disk3</string>
             <key>CapacityCeiling</key><integer>1000</integer>
             <key>CapacityFree</key><integer>100</integer>
             <key>Volumes</key><array>{}</array></dict></array></dict></plist>",
            volumes.concat()
        )
    }

    #[test]
    fn volumes_of_the_same_disk_are_ordered_by_purpose() {
        let output = list(&[
            volume("disk3s1", "Macintosh HD", "System", &used(130)),
            volume("disk3s2", "Preboot", "Preboot", &used(90)),
            volume("disk3s5", "Data", "Data", &used(600)),
            volume("disk3s6", "VM", "VM", &used(60)),
            volume("disk3s7", "Work", "", &used(10)),
        ]);

        let layout = parse(output.as_bytes(), "disk3s5").unwrap();

        assert_eq!((layout.total_bytes, layout.available_bytes), (1000, 100));
        let volumes = layout
            .volumes
            .iter()
            .map(|volume| {
                (
                    volume.name.as_str(),
                    volume.role,
                    volume.used_bytes,
                    volume.current,
                )
            })
            .collect::<Vec<_>>();
        assert_eq!(
            volumes,
            [
                ("Macintosh HD", VolumeRole::System, 130, false),
                ("Data", VolumeRole::Data, 600, true),
                ("VM", VolumeRole::Vm, 60, false),
                ("Preboot", VolumeRole::Preboot, 90, false),
                ("Work", VolumeRole::Other, 10, false),
            ]
        );
    }

    #[test]
    fn the_running_system_is_a_snapshot_of_its_volume() {
        let output = list(&[
            volume("disk3s1", "Macintosh HD", "System", &used(130)),
            volume("disk3s11", "Work", "", &used(10)),
        ]);
        let current = |device| {
            parse(output.as_bytes(), device)
                .unwrap()
                .volumes
                .into_iter()
                .filter(|volume| volume.current)
                .map(|volume| volume.id)
                .collect::<Vec<_>>()
        };

        assert_eq!(current("disk3s1s1"), ["disk3s1"]);
        assert_eq!(current("disk3s11"), ["disk3s11"]);
    }

    #[test]
    fn nothing_is_shown_when_a_size_or_the_disk_is_unknown() {
        let incomplete = list(&[
            volume("disk3s1", "Macintosh HD", "System", &used(130)),
            volume("disk3s5", "Data", "Data", ""),
        ]);

        assert_eq!(parse(incomplete.as_bytes(), "disk3s5"), None);
        assert_eq!(parse(list(&[]).as_bytes(), "disk9s1"), None);
        assert_eq!(parse(b"not a list", "disk3s5"), None);
    }

    #[test]
    fn only_volumes_name_a_container() {
        assert_eq!(container_of("disk3s5"), Some("disk3"));
        assert_eq!(container_of("disk12s1s1"), Some("disk12"));
        for device in ["disk3", "disks1", "map auto_home", "server:/share"] {
            assert_eq!(container_of(device), None, "{device}");
        }
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn the_real_disk_adds_up() {
        let Some(layout) = layout(&std::env::temp_dir()) else {
            // Not an APFS disk.
            return;
        };

        let used = layout
            .volumes
            .iter()
            .map(|volume| volume.used_bytes)
            .sum::<u64>();
        assert!(used <= layout.total_bytes);
        assert_eq!(
            layout
                .volumes
                .iter()
                .filter(|volume| volume.current)
                .count(),
            1
        );
    }
}
