# ROPIUM — Open-World 3D Rope Hero Sandbox

**ROPIUM** is an early mobile-first open-world prototype with two currently separate game runtimes:
1. **Rust / Bevy + Avian3D (`/bevy-rope-hero/`)** — the intended authoritative game runtime; GitHub Actions builds an Android APK and a WebAssembly GitHub Pages app.
2. **React + Three.js (`/src/`)** — a separate browser prototype with its own simulation, UI, and largely mirrored assets. It is not currently a frontend connected to Bevy.

The runtimes duplicate gameplay and world data today. New game systems should target Bevy unless the prototype is intentionally being changed. The declared map bounds and generated playable terrain are also not yet equivalent. See [`architecture.md`](architecture.md) for current boundaries and [`roadmap.md`](roadmap.md) for phased implementation and verification. Do not interpret roadmap items below as verified complete features.

---

## Prototype feature inventory (availability varies by runtime)

The items below are design and prototype inventory, not a guarantee that each feature is implemented in Bevy or verified on a device. The browser prototype has its own map/simulation data; it is not connected to the Bevy world manifest.

**Current Bevy coverage status:** the 24 km × 24 km envelope is a design boundary, not a playable-area claim. The manifest records a 1.46 km × 1.46 km central ground plane, baseline desert/Sierra ground planes, and two separated 1.2 km × 1.2 km generated Redrock terrain/collision test tiles: a coast/foothill slice and an interior dune tile. Neither tile nor their region-to-geometry agreement has been traversal-verified; they do not establish a continuous traversable world, and most of the desert and all of the Sierra remain flat baselines. Rail/buildable-area queries report unavailable. See [`roadmap.md`](roadmap.md) for pending checks.

- **24 km world design blueprint — partial Bevy surface coverage (see `map.md`)**:
  - **9 Distinct Districts**: Downtown San Verano, Vinecrest Hills, Oakwood Residential, Neon Strip & Entertainment, Golden Palm Beach & Del Verano Pier, Eastside Industrial, Port Verano Container Docks, San Verano International Airport (`Runway 09L/27R`, terminal, 3 hangars, 36m ATC tower), and Bay County Countryside & Alpine Peaks.
  - **Complete Road, Highway, Bridge & Tunnel Network**: 9×9 paved urban avenues, Interstate `I-95` Ring Freeway, `I-10` Liberty Blvd, `US-1` Verano Pkwy, **5 Verano River Bridges** (including the flagship Central Bay Suspension Bridge), and the drivable **Kronos Mountain Tunnel** beneath Mount Kronos (`142m`) + Eagle Peak & Redrock Mesa overlooking Mirror Lake.
  - **Professional GTA Bird's-Eye Cartographic Map & Radar**: Top-down terrain elevation contours, layered highway shields & street labels, district directory, zoom/pan controls, waypoint pinning, and fast-travel teleportation.
  - **Iconic Landmarks & Interactive World Systems**: Central Bank (`(32, -96)`), Pay 'n' Spray (`(-16, 96)`), Ammu-Nation (`(16, -24)`), Police HQ, City Hospital, Cinema, Vice Grand Hotel, Fire HQ, Shopping Mall, Metropolis Stadium, 3 regional Helipads, 3 regional Armor Tank Depots, 12 shootable explosive barrels, and dynamic Day / Golden Sunset / Night lighting.
- **52 Bundled Open-License GTA `.glb` Models (100% Bevy 0.20 & Three.js Compatible)**:
  - Sourced from open GitHub repositories and pre-processed (`dequantize` + meshopt decode + root-centered real-world meters) so every `.glb` has zero unsupported extensions (`reqExt: []`) for native Bevy 0.20 + Android Vulkan and WebGL.
  - **Vehicles**: Sleek supercar, muscle car, police cruiser, sedan, taxi, superbike, police Maverick helicopter, ambulance, firetruck, city bus, and armored battle tank.
  - **Animated Characters & 3D Weapons**: 4 playable rigged heroes (`VEX`, `KIRA`, `BRUTUS`, `NOVA` with Idle/Walk/Sprint/Jump clips), realistic animated tactical SWAT guards (`Soldier.glb`), male/female pedestrians, and 3D held weapons (`pistol`, `smg`, `shotgun`, `railgun`).
- **Real Asset Loading Screen**:
  - Both the Bevy engine and WebGL preview track every map, vehicle, and character `.glb` asset on launch and hold the loading overlay until assets are ready.
- **Physics, Rope Swinging, Driving & Combat**:
  - Elastic grapple-rope swinging onto skyscraper edges, sprint boost, jump, and shockwave ground slam.
  - Auto-follow GTA driving camera, GTA mobile driving pedals (steer left/right, gas, brake/reverse), realistic multi-stage explosions, and procedural GTA sound effects (gunfire, explosions, sirens, tire screech, crashes, horn, engine).
  - 3 landmark-tied GTA storylines (`CENTRAL BANK HEIST`, `STREET KING`, `CITY GUARDIAN`), 5-star wanted level, and starting-point respawn after WASTED.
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
├── map.md                       # Master San Verano & Bay County GTA world blueprint
├── src/                         # React + Three.js WebGL preview
│   ├── App.tsx                  # Loading screen, HUD, menus, theme toggle
│   ├── components/              # World Atlas/character picker, gameplay Minimap, touch controls & menus
│   └── game/                    # worldMapData.ts, worldLandscapes.ts, city.ts, glbLoader.ts, physics.ts, RopeHeroEngine.ts
├── public/assets/models/        # WebGL .glb models & textures (mirrored from Bevy)
├── bevy-rope-hero/              # Native Rust Bevy 0.20 + Avian3D 0.8 game
│   ├── src/                     # lib.rs, city.rs, physics.rs, hero.rs, touch_controls.rs, ...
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
| Vehicles | `cars/supercar.glb`, `cars/muscle.glb` | Hero supercars & street muscle cars |
| Vehicles | `cars/sedan.glb`, `cars/taxi.glb`, `cars/police.glb` | Civilian traffic, taxis & police cruisers |
| Vehicles | `cars/bike.glb`, `cars/helicopter.glb`, `cars/tank.glb` | Superbikes, Police Maverick & battle tanks |
| Vehicles | `cars/ambulance.glb`, `cars/firetruck.glb`, `cars/bus.glb` | Heavy emergency & city transit fleet |
| Characters | `characters/hero.glb`, `hero_kira.glb`, `hero_brutus.glb`, `hero_nova.glb` | 4 playable animated GTA operatives |
| Characters | `characters/npc.glb`, `characters/npc_female.glb`, `characters/guard.glb` | Rigged citizens & SWAT tactical guards |
| Weapons | `weapons/pistol.glb`, `smg.glb`, `shotgun.glb`, `railgun.glb` | 3D held firearms |
| Landmarks | `maps/bank.glb`, `gas_station.glb`, `hotel.glb`, `fire_station.glb`, `shopping_mall.glb`, `stadium.glb` | Central Bank, Pay 'n' Spray, Vice Hotel, Fire HQ, Mall & Stadium |
| Landmarks | `maps/police_station.glb`, `hospital.glb`, `cinema.glb`, `fountain.glb` | Police HQ, Hospital, Cinema & Spawn Fountain |
| Street Props | `props/barrel.glb`, `semaforo.glb`, `poste_luz.glb`, `bus_stop.glb`, `hydrant.glb`, `bench.glb` | Explosive barrels & GTA street furniture |
| Buildings | `maps/skyscraper_a.glb` – `e.glb`, `downtown_highrise.glb`, `seafront_apt.glb`, `suburban/*.glb` | Downtown, suburban & industrial blocks |

---

## Asset Attribution (Open-Source GitHub Repositories)

All bundled 3D `.glb` assets are realistic mid-poly PBR models (~8,000–20,000 triangles with Albedo, Normal, and MetallicRoughness maps) sourced from permissive open-source GitHub repositories and optimized/normalized (`reqExt: []`) for 100% Bevy 0.20 (Android Vulkan + WASM) and Three.js compatibility:
- **`mintdotgg/free-3d-models`** (CC0 1.0) — Realistic mid-poly PBR vehicles (`supercar`, `muscle`, `police`, `sedan`, `taxi`, `bike`, `ambulance`, `firetruck`, `bus`, `helicopter`, `tank`), downtown skyscrapers, suburban houses, commercial/industrial blocks, all 9 GTA landmarks (`bank`, `gas_station`, `hotel`, `fire_station`, `shopping_mall`, `stadium`, `police_station`, `hospital`, `cinema`), coconut palms, oak park trees, and street props (`barrel`, `semaforo`, `poste_luz`, `bus_stop`, `hydrant`, `bench`).
- **`mrdoob/three.js`** (MIT) — Realistic metallic armored playable heroes (`Xbot.glb` → `hero.glb`, `hero_kira.glb`, `hero_brutus.glb`, `hero_nova.glb` with 7 animation clips) and realistic PBR rigged tactical SWAT guards & citizens (`Soldier.glb` → `guard.glb`, `npc.glb`, `npc_female.glb` with Idle/Walk/Run clips).
- **`andrewnakas/deadops-cleanroom`** (CC0) — 3D held firearms (`pistol.glb`, `smg.glb`, `shotgun.glb`, `railgun.glb`).
