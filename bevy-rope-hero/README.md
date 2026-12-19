# Apex Rope Hero — Bevy 0.20 + Avian3D 0.8 (Android APK & GitHub Pages WASM)

Mobile-first 3D Rope Hero physics game written in Rust using **Bevy 0.20** and **Avian3D 0.8**, targeting both **native Android (`.apk`)** and **WebAssembly (`GitHub Pages`)**.

## 1. Where to Find the Android `.apk`

The workflow `.github/workflows/build-android-apk.yml` compiles the Rust crate into a native `arm64-v8a` Android library (`libapex_rope_hero.so`) using `cargo-ndk` and packages a debug-signed `.apk` via Gradle `GameActivity`.

1. Push to `main` (or trigger **Build Bevy Android APK** manually in the **Actions** tab).
2. Open the completed **Build Bevy Android APK** workflow run in GitHub → **Actions**.
3. Scroll to **Artifacts** and download **`apex-rope-hero-android-apk`** (contains `app-debug.apk`), transfer to your Android phone, and install.

## 2. Sandbox construction foundation

`src/construction.rs` starts the player-facing build loop: tap **BUILD** in the HUD (or press **B**), then tap/press the primary action to place a Stone block two grid cells ahead. Pieces snap to a 2 m grid, have static collision, reject occupied/out-of-world cells, and are spawned at most eight per frame. Stone, Wood, and Glass share three cached material handles and one cube mesh; currently the player control places Stone only. Build previews, material selection, removal, terrain-aware placement, persistence, and save/load remain follow-up work.

## 3. Playing on GitHub Pages (Bevy → WebAssembly)

The workflow `.github/workflows/deploy-bevy-pages.yml` compiles the exact same Bevy 0.20 Rust game to WebAssembly (`wasm32-unknown-unknown`) and deploys it to GitHub Pages for instant browser testing on mobile and desktop.
