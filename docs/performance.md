# Scan performance

Measured with the generated fixture in `crates/core/examples/scan_performance.rs`:

```sh
mkdir /tmp/dustfril-perf
cargo run --release -p dustfril-core --example scan_performance -- /tmp/dustfril-perf
```

The fixture has 114,604 entries: 300 Node and Rust projects in 12 folders, with
source trees, dependencies, build output, a symbolic link loop, hard links, and a
1 GiB sparse file. The scan is given the same root twice and one nested root.

| Measurement | Result |
| --- | --- |
| Hardware | Apple M2, 8 GB memory, internal SSD, macOS 27.2.1 |
| Complete scan, warm file cache | 1.3 to 1.5 s (3 runs) |
| First progress update | under 1 ms |
| First measured artifact | 3 to 4 ms |
| Stopping after cancellation | under 2 ms (3 runs) |
| Storage explorer on the same folder | 0.3 s for 102,302 files (1 run) |
| Peak memory of the process | 34 MiB for scans, 52 MiB with the explorer |

A cold run has not been measured. It needs a restart: run the example with
`--keep`, restart the computer, and run the same command again.
