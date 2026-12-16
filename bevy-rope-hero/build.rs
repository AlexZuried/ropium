use std::env;
use std::path::{Path, PathBuf};

fn main() {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo:rustc-link-lib=c++_shared");
        if let (Ok(output_path), Ok(sysroot_libs), Ok(android_target)) = (
            env::var("CARGO_NDK_OUTPUT_PATH"),
            env::var("CARGO_NDK_SYSROOT_LIBS_PATH"),
            env::var("CARGO_NDK_ANDROID_TARGET"),
        ) {
            let lib_path = PathBuf::from(sysroot_libs).join("libc++_shared.so");
            let target_dir = Path::new(&output_path).join(android_target);
            if lib_path.exists() && std::fs::create_dir_all(&target_dir).is_ok() {
                let _ = std::fs::copy(lib_path, target_dir.join("libc++_shared.so"));
            }
        }
    }
}
