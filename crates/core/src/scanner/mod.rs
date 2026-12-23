mod detector;
mod scan;

#[cfg(test)]
mod tests;

pub use detector::detector_for;
pub use scan::scan;
pub(crate) use scan::{Discovery, discover};
