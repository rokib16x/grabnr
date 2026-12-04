//! Free-space check, so a big download fails up front instead of at 90%.

use std::path::Path;

use crate::error::{Error, Result};

/// Bytes available to this user on the volume holding `dir`; `None` when it cannot be determined.
pub fn free_space(dir: &Path) -> Option<u64> {
    #[cfg(unix)]
    {
        use std::ffi::CString;
        use std::os::unix::ffi::OsStrExt;
        let c = CString::new(dir.as_os_str().as_bytes()).ok()?;
        let mut st: libc::statvfs = unsafe { std::mem::zeroed() };
        if unsafe { libc::statvfs(c.as_ptr(), &mut st) } != 0 {
            return None;
        }
        Some((st.f_bavail as u64).saturating_mul(st.f_frsize as u64))
    }
    #[cfg(not(unix))]
    {
        let _ = dir;
        None
    }
}

/// Whether downloads can be saved into `dir`: it exists, or could be created inside the nearest folder that does.
/// False when that folder is read-only or nothing on the path exists, which is what an external drive that is not
/// plugged in looks like (`/Volumes/Backup/...` on macOS, `/media/...` on Linux, `E:\...` on Windows).
pub fn folder_available(dir: &Path) -> bool {
    let Some(base) = dir.ancestors().find(|a| !a.as_os_str().is_empty() && a.exists()) else {
        return false;
    };
    if !base.is_dir() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::ffi::CString;
        use std::os::unix::ffi::OsStrExt;
        let Ok(c) = CString::new(base.as_os_str().as_bytes()) else {
            return false;
        };
        // The folder itself may already exist and be read-only, or be missing under a parent we cannot write to.
        unsafe { libc::access(c.as_ptr(), libc::W_OK) == 0 }
    }
    #[cfg(not(unix))]
    {
        true
    }
}

/// Fail with a plain explanation when `dir` cannot take the download, instead of a raw "permission denied".
pub fn ensure_folder(dir: &Path) -> Result<()> {
    if folder_available(dir) {
        Ok(())
    } else {
        Err(Error::Other(format!(
            "The folder {} is not available. If it is on an external drive, connect the drive and try again, or choose another folder.",
            dir.display()
        )))
    }
}

const MARGIN: u64 = 32 << 20;

/// Fail when `need` bytes (plus a small margin) will not fit.
pub fn ensure_space(dir: &Path, need: u64) -> Result<()> {
    match free_space(dir) {
        Some(free) if free < need.saturating_add(MARGIN) => Err(Error::DiskFull { need, free }),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_space_and_refuses_the_impossible() {
        let d = std::env::temp_dir();
        #[cfg(unix)]
        assert!(free_space(&d).unwrap() > 0);
        assert!(ensure_space(&d, 1 << 20).is_ok());
        #[cfg(unix)]
        assert!(matches!(ensure_space(&d, u64::MAX / 2), Err(Error::DiskFull { .. })));
    }

    #[test]
    fn knows_a_folder_it_can_make_from_one_on_a_missing_drive() {
        let d = std::env::temp_dir();
        assert!(folder_available(&d));
        // Missing folders are fine when they can be created.
        assert!(folder_available(&d.join("grabnr-not-made-yet").join("deeper")));
        #[cfg(target_os = "macos")]
        assert!(!folder_available(Path::new("/Volumes/grabnr-unplugged-drive/Downloads")));
        #[cfg(unix)]
        assert!(!folder_available(Path::new("/grabnr-no-such-root/Downloads")));
        assert!(ensure_folder(&d).is_ok());
    }
}
