# ROPIUM — Open-World 3D Rope Hero Sandbox

**ROPIUM** is a dual-target 3D open-world GTA-style Rope Hero physics sandbox featuring:
1. **Native Rust / Bevy 0.20 + Avian3D 0.8 Engine (`/bevy-rope-hero/`)** — builds to **Android APK (`arm64-v8a`)** and **WebAssembly (GitHub Pages)** via GitHub Actions.
2. **Interactive Three.js + React WebGL Preview (`/src/`)** — instant browser sandbox running the same 8×8 city layout, 3D `.glb` assets, vehicles, weapons, and touch/keyboard controls.

---

## Key Features

- **Expanded 8×8 GTA Metropolis (580m × 580m)**:
  - 9×9 paved 4-lane avenues with intersections, crosswalks, streetlights, central spawn plaza fountain, and 24 boulevard palm trees.
  - **Iconic Landmarks**: Police HQ (`(32, 32)`), City Hospital (`(-32, 32)`), and Downtown Cinema (`(96, 32)`).
  - **5 Distinct Districts**: Downtown skyscraper core, mid-ring suburban neighborhoods, outer commercial/industrial warehouses, 2 lush city parks (`(-96, -32)`, `(96, -96)`), 3 Helipad Yards, and 3 Armor Tank Depots.
- **30 Bundled CC0 3D `.glb` Models (~10.8 MB total)**:
  - Detailed low-to-medium poly 3D models for supercars, sedans, taxis, police cruisers, superbikes, helicopters, battle tanks, rigged citizens & syndicate guards, skyscrapers, landmarks, parks, and suburban homes — balanced for smooth mobile FPS and compact APK size.
- **Real Asset Loading Screen**:
  - Both the Bevy engine and WebGL preview track every map, vehicle, and character `.glb` asset (plus textures) on launch and hold the loading overlay until assets are ready (with an automatic offline failsafe).
- **Physics, Rope Swinging & Vehicles**:
  - Elastic grapple-rope swinging onto skyscraper edges, sprint boost, jump, and shockwave ground slam.
  - Enter & drive any street vehicle (supercar, superbike, police cruiser, sedan, taxi), pilot 3D helicopters with spinning rotors, or command armored battle tanks with firing shells.
  - GTA-style mobile driving pedals (steer left/right, gas, brake/reverse) plus dual-stick touch HUD.
- **Combat, Arsenal & Storylines**:
  - 4 playable operatives, 4 firearms + rope grapple, ADS zoom, reload, health/armor pickups, 5-star wanted level, and 3 playable mission storylines.
  - Dark & light hacker-terminal UI theme with interactive full-city minimap and fast-travel teleport.
- **Android Stability & Diagnostics**:
  - Includes an in-app **Android Crash Reporter** (`CrashActivity` / panic hook) that captures `RustStdoutStderr`, `AndroidRuntime`, `DEBUG`, and `libc` logs automatically if a crash occurs.
  - Applies the upstream `wgpu-hal` Vulkan descriptor pool fragmentation fix (`gfx-rs/wgpu#10264` + `#10124`) for ARM Mali GPUs (e.g., OPPO Reno 7 / Mali-G68) and PowerVR compatibility.

---

## Controls

### Desktop (Keyboard & Mouse)
| Action | Key |
| --- | --- |
| Move / Steer | `W A S D` or Arrow Keys |
| Look Around | Mouse / Drag |
| Jump / Heli Ascend | `Space` |
| Rope Grapple | Hold `E` |
| Reel Rope / Sprint | `Shift` |
| Shockwave Slam / Heli Descend | `F` |
| Enter / Exit Vehicle | `V` |
| Fire Weapon / Tank Cannon | `J` or Left Click |
| Aim Down Sights (ADS) | `Q` |
| Cycle Weapon / Select Slot | `Tab` or `1`–`5` |
| Reload | `R` |
| Horn / Siren | `H` |
| Full-Screen City Map | `M` |
| Pause / Settings | `Esc` or `P` |

### Mobile (Touch HUD)
- **Left Virtual Thumbstick** — Move on foot / pitch & roll in helicopter
- **Right Screen Drag** — Free-look camera orbit
- **Action Buttons** — Rope, Jump, Slam, Fire, Aim, Reload, Enter/Exit Vehicle
- **Vehicle Mode** — Dedicated GTA driving pedals (Steer Left/Right, Gas, Brake/Reverse) and helicopter Lift/Drop buttons

---

## Project Structure

```text
.
├── src/                         # React + Three.js WebGL preview
│   ├── App.tsx                  # Loading screen, HUD, menus, theme toggle
│   ├── components/              # Minimap, TouchControls, BevyDrawer
│   └── game/                    # city.ts, glbLoader.ts, physics.ts, RopeHeroEngine.ts
├── public/assets/models/        # WebGL .glb models & textures
├── bevy-rope-hero/              # Native Rust Bevy 0.20 + Avian3D 0.8 game
│   ├── src/                     # lib.rs, city.rs, physics.rs, hero.rs, assets_loader.rs, ...
│   ├── assets/models/           # Bundled Bevy .glb models & textures
│   ├── android/                 # Android Gradle project + CrashActivity
│   └── patches/                 # Upstream wgpu-hal Vulkan Mali patch
└── .github/workflows/           # CI builds for Android APK & WASM GitHub Pages
```

---

## Running & Building

### 1. WebGL Preview (Local Dev)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### 2. Bevy Native / Headless Tests
```bash
cd bevy-rope-hero
cargo test --lib
```

### 3. Bevy Android APK (CI or Local)
GitHub Actions builds a signed/release `arm64-v8a` APK automatically via `.github/workflows/build-android-apk.yml`.
To build locally (requires Rust `aarch64-linux-android`, `cargo-ndk`, Android NDK, and JDK 17):
```bash
cd bevy-rope-hero
cargo ndk -t arm64-v8a -o android/app/src/main/jniLibs build --release --lib
cd android && ./gradlew assembleRelease
```

### 4. Bevy WebAssembly (GitHub Pages)
Built and deployed automatically by `.github/workflows/build-pages.yml` using `wasm32-unknown-unknown` + `wasm-bindgen`.

---

## Custom `.glb` Asset Drop-In Paths

Replace any `.glb` file in **both** `bevy-rope-hero/assets/models/` and `public/assets/models/` using these exact filenames:

| Category | Relative Path | Used For |
| --- | --- | --- |
| Vehicles | `cars/supercar.glb` | Hero & street supercars |
| Vehicles | `cars/sedan.glb` | Civilian traffic sedans |
| Vehicles | `cars/taxi.glb` | City taxis |
| Vehicles | `cars/police.glb` | Police cruisers |
| Vehicles | `cars/bike.glb` | Street superbikes |
| Vehicles | `cars/helicopter.glb` | Flyable helipad aircraft |
| Vehicles | `cars/tank.glb` | Armored battle tanks |
| Characters | `characters/hero.glb` | Hero character model |
| Characters | `characters/npc.glb` | Rigged strolling citizens |
| Characters | `characters/guard.glb` | Rigged syndicate guards |
| Landmarks | `maps/police_station.glb` | Downtown Police HQ `(32, 32)` |
| Landmarks | `maps/hospital.glb` | City Hospital `(-32, 32)` |
| Landmarks | `maps/cinema.glb` | Downtown Cinema `(96, 32)` |
| Landmarks | `maps/fountain.glb` | Central Spawn Plaza fountain |
| Nature | `maps/palm_tree.glb` | Boulevard palm trees |
| Nature | `maps/suburban/park_trees.glb` | Lush city parks |
| Buildings | `maps/skyscraper_a.glb` – `skyscraper_e.glb` | Downtown skyscrapers |
| Buildings | `maps/downtown_highrise.glb`, `seafront_apt.glb` | High-rise & seafront towers |
| Buildings | `maps/downtown_office.glb`, `street_shop.glb`, `warehouse.glb` | Commercial & industrial blocks |
| Buildings | `maps/suburban/building_small_a.glb` – `c.glb`, `building_garage.glb` | Suburban houses & garages |

---

## Asset Attribution

All bundled 3D `.glb` models and textures are **CC0 1.0 Public Domain**:
- **Kenney** (`Car Kit`, `City Kit Commercial`, `Mini Characters`, `Starter-Kit-City-Builder`) — CC0 1.0
- **Retro Urban Kit** (`downtown_highrise`, `downtown_office`, `seafront_apt`, `street_shop`, `warehouse`, `fountain`, `palm_tree`) — CC0 1.0
- **Mint Free 3D Models** (`helicopter`, `tank`, `bike`, `police_station`, `hospital`, `cinema`) — CC0 1.0
