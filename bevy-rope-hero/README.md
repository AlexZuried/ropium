# Apex Rope Hero — Bevy 0.20 + Avian3D 0.8 (Android APK & GitHub Pages WASM)

Mobile-first 3D Rope Hero physics game written in Rust using **Bevy 0.20** and **Avian3D 0.8**, targeting both **native Android (`.apk`)** and **WebAssembly (`GitHub Pages`)**.

## World terrain status

The current terrain milestone generates two separated, versioned **1.2 km × 1.2 km** Redrock test tiles: coastal foothills and an interior multi-scale dune field. Their sampled height/surface data drives PBR terrain meshes, static collision, and explicit region records; both remain generated-but-unverified until Rust tests, Android traversal, and device capture pass. Most of the desert and the Sierra remain flat baselines, and the declared 24 km map is a design envelope, not completed terrain coverage.

## 1. Where to Find the Android `.apk`

The workflow `.github/workflows/build-android-apk.yml` compiles the Rust crate into a native `arm64-v8a` Android library (`libapex_rope_hero.so`) using `cargo-ndk` and packages a debug-signed `.apk` via Gradle `GameActivity`.

1. Push to `main` or the active development branch (or trigger **Build Bevy Android APK** manually in the **Actions** tab).
2. Open the completed **Build Bevy Android APK** workflow run in GitHub → **Actions**.
3. Scroll to **Artifacts** and download **`apex-rope-hero-android-apk`** (contains `app-release.apk`), transfer to your Android phone, and install.

## 2. Playing on GitHub Pages (Bevy → WebAssembly)

The workflow `.github/workflows/deploy-bevy-pages.yml` compiles the exact same Bevy 0.20 Rust game to WebAssembly (`wasm32-unknown-unknown`) and deploys it to GitHub Pages for instant browser testing on mobile and desktop.
