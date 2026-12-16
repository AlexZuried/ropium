# Apex Rope Hero — Bevy 0.20 + Avian3D 0.8 (WASM & GitHub Pages)

Mobile-first 3D Rope Hero physics sandbox built with **Bevy 0.20**, **Avian3D 0.8**, multi-touch mobile controls, and automated WebAssembly deployment to GitHub Pages via GitHub Actions.

## Features

- **Realistic Pendulum & Grapple Physics (`src/physics.rs`)**: Uses `avian3d` `SpatialQuery::cast_ray` for grapple anchor detection, Hooke's law spring-damper tension, radial constraint cancellation for smooth pendulum swinging, winch reel-in boost, and radial shockwave impulses.
- **Mobile Multi-Touch Controls (`src/touch_controls.rs`)**: Left-side virtual analog thumbstick, right-side swipe camera orbit, and thumb-zone Rope / Reel / Jump / Slam actions, plus full WASD + mouse fallback for desktop testing.
- **GitHub Actions CI/CD (`../.github/workflows/deploy-bevy-pages.yml`)**: Automatically builds `wasm32-unknown-unknown`, runs `wasm-bindgen` + `wasm-opt -Oz`, and deploys `dist/` to GitHub Pages.

## Local Build & Test

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli
cd bevy-rope-hero
RUSTFLAGS='--cfg getrandom_backend="wasm_js"' cargo build --release --target wasm32-unknown-unknown
wasm-bindgen --out-dir dist/pkg --target web target/wasm32-unknown-unknown/release/apex_rope_hero.wasm
cp index.html dist/index.html
npx serve dist
```
