# ROPIUM — Complete Open-World Architecture & Roadmap

**Target World Scale:** `24 km × 24 km` (`WORLD_HALF_EXTENT = 12,000 m`)  
**Engine Stack:** Three.js / WebGL2 (React + TypeScript + Vite) with Dual-Target Native Rust/Bevy 0.20 + Avian3D 0.8 blueprint  
**Core Pillars:** Multi-biome open world (City, Sea, Mountains, Desert, Archipelago Islands), realistic third-person combat & swimming kinematics, economy/inventory/weapon shop, dynamic citizen & law-enforcement AI, land/sea/air vehicles, cinematic audio/VFX, and modular mission storylines.

---

## High-Level System Architecture

```text
┌────────────────────────────────────────────────────────────────────────┐
│                           React UI Shell (App.tsx)                     │
│  Main Menu · Pause/Exit Game Menu · Character Switcher · Inventory &   │
│  Cash Shop · 24 km Interactive World Atlas · Minimal HUD · Touch HUD   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ TelemetrySnapshot (14 Hz) / Commands
┌───────────────────────────────────▼────────────────────────────────────┐
│                       RopeHeroEngine.ts (Frame Loop)                   │
│  WebGL2 Renderer · ACES Filmic · HDRI IBL · PostFX · Camera Controller │
│  Audio Synth · Explosion/Splash/Wake/Smoke VFX · Ballistic Tracers     │
└──────────────┬───────────────────────────────────────────┬─────────────┘
               │                                           │
┌──────────────▼──────────────────┐     ┌──────────────────▼─────────────┐
│     World Data & Landscapes     │     │    Simulation & AI (physics)   │
│  worldMapData.ts (24 km SSOT)   │     │  Hero Movement / Swim / Rope   │
│  architecture.ts (PBR Facades)  │     │  Cars / Tanks / Helis / Boats  │
│  worldLandscapes.ts (Biomes)    │     │  Zero-Parallax Aim & Ballistics│
│  city.ts (Urban Core + Fleet)   │     │  Citizens, Kills & Police Heat │
└─────────────────────────────────┘     └────────────────────────────────┘
```

### Single Source of Truth Principle
- `worldMapData.ts` owns **all** world dimensions (`24 km × 24 km`), biome regions, islands, desert mesas, alpine peaks, lakes, rivers, bridges, piers, docks, and `sampleTerrainHeight(x, z)` / `getSurfaceInfo(x, z)` / `getBiomeAt(x, z)` queries.
- Rendering meshes, physics buoyancy/climbing, NPC navigation, vehicle spawning, boat containment, and the 24 km Atlas all read from the same functions so visuals never desync from collision.

---

## Phase 1 — Foundation: 24 km Multi-Biome World, Swimming, Rig Fix, Inventory, Police & Game UI *(Completed — TS & Rust/Bevy)*

- **Stage 1.1 — 24 km × 24 km Multi-Biome Geography & Atlas**
  - Expand `WORLD_HALF_EXTENT` from `960 m` to `12,000 m` (`24 km × 24 km`).
  - Add distinct large-scale landscapes:
    - **Pacific Ocean Sea** (`36 km × 36 km` continuous animated water)
    - **San Verano Urban Core** (dense PBR downtown, airport, port, beaches, river, Mirror Lake)
    - **Redrock Mojave Desert** (east/southeast dunes, sandstone mesas, rock buttes, desert oasis airstrip, scrub & cacti)
    - **Northern Sierra Alpine Mountains** (high peaks up to 480 m, glacial ridges, highland foothills)
    - **5 Outer Ocean Islands** (*Palm Atoll*, *Lighthouse Cay*, *Obsidian Isle*, *Emerald Reef*, *Fort Bastion*) reachable by boat, helicopter, or swimming
    - **Trans-Regional Highway Network** linking city, desert, and northern highlands
  - Upgrade `Minimap.tsx` Atlas to render the full `24 km × 24 km` map with zoom up to `24×` so both archipelago-wide navigation and downtown street detail are crisp.
- **Stage 1.2 — Realistic Swimming & Idle Weapon Hand Fix**
  - Fix the floating idle weapon bug by snapping the weapon mount 100% into the rigged right-hand bone palm position at low-ready carry (zero air gap / unnatural offset clamps) on both GLB and fallback rigs.
  - Add realistic procedural **treading water** (upright float, rhythmic sculling & kicking) and **freestyle crawl swimming** (horizontal pitch, alternating windmill arms, flutter kicks, torso roll, holstered weapon) when in deep water.
- **Stage 1.3 — Expanded Arsenal, Inventory & Cash Ammo Shop**
  - Add **M4 Assault Rifle** and **LR-308 Marksman Sniper** alongside 9mm Pistol, Vector SMG, Combat Shotgun, Pulse Railgun, and Grapple Launcher.
  - Track **owned weapons** and **reserve ammunition** in simulation state.
  - Build `InventoryModal.tsx` (`I` / `Tab`) where players equip weapons, inspect stats, and spend **Cash (`$`)** to buy ammo packs, unlock firearms, Armor Vests, and Medkits.
- **Stage 1.4 — Citizen Kills & Dynamic Police Response**
  - Citizens take lethal weapon & vehicle impact damage, drop cash, panic nearby pedestrians, and immediately escalate **Wanted Stars**.
  - Active **police response system**: shooting or running over citizens triggers responding officers who pursue on foot (with wall line-of-sight checks) and dynamically redeploy near the player when wanted heat climbs.
- **Stage 1.5 — In-Game Interfaces: Pause/Exit Menu & Character Switcher**
  - Build mobile-first `GameMenuModal.tsx` (`Esc`) and native Bevy 2-column Game Menu & Armory Hub with **Resume**, **Switch Character** (instant swap between *VEX*, *KIRA*, *BRUTUS*, and *NOVA* mid-session), **Inventory & Shop**, **Fast Travel**, **Settings**, and **Exit to Title Menu**.

---

## Phase 2 — Floating-Origin Streaming & High-Detail Regional World Building *(Completed — TS & Rust/Bevy)*

- **Stage 2.1 — Floating-Origin Precision Rebasing**
  - Rebase render origin dynamically when player distance from origin exceeds `2,048 m` (snapped to a `256 m` grid in `worldStreaming.ts` and `world_streaming.rs`) so shadow cascades, vertices, and physics maintain sub-millimeter precision across the full `24 km` world.
- **Stage 2.2 — Tile-Based Chunk Streaming & LOD Pyramids**
  - Stream detail prop/settlement chunks paired with distant HLOD silhouettes using `1.14×` hysteresis (`updateWorldChunks` / `update_world_chunks`) across desert mesas, mountain peaks, harbor, and outer islands.
- **Stage 2.3 — Populated Desert Towns, Mountain Outposts & Island Settlements**
  - Add **Dustwater Junction** (gas station, motel, water tower), **Mojave Solar Array**, **Redrock Canyon Arch Bridge**, **Pinecrest Summit** (ski lodge, radio tower, pines), **Port Verano** extended quay/watchtower, **Lighthouse Cay** dock & cottage, **Obsidian Isle** bandit camp, **Palm Atoll** cabanas & pier, and **Fort Bastion** radar bunker — mirrored in both Three.js and Rust/Bevy.

---

## Phase 3 — Advanced Animation, Physics & Combat Polish

- **Stage 3.1 — Dedicated Motion-Captured / Retargeted Animation Clips**
  - Dedicated GLB animations for rifle/pistol ADS, tactical crouch, sprint-to-stop, climbing onto ledges/piers/boats, swimming, diving underwater, and ragdoll death/hit reactions.
- **Stage 3.2 — Cover System, Underwater Diving & Breath Meter**
  - Low-wall crouch cover, underwater breath stamina, diving below ocean waves with volumetric underwater tint/caustics, and shore climb-out animations.
- **Stage 3.3 — Tactical Weapon Attachments & Recoil Patterns**
  - Suppressors, red-dot optics, extended mags, ballistic bullet drop on sniper rifles, destructible glass windows, and scorch/bullet decals on vehicles & walls.

---

## Phase 4 — Full Law Enforcement, Traffic & Living Ecosystem

- **Stage 4.1 — Escalating 5-Star Police AI**
  - 1★ Local patrol foot pursuit · 2★ Squad car chase with roadblocks · 3★ Armed SWAT intercept · 4★ Police Maverick helicopter searchlight & fire · 5★ Armored Rhino tank response.
- **Stage 4.2 — Persistent Wanted Line-of-Sight & Witness Reporting**
  - Last-known-position search cones on the radar, witness call-in timer, hiding in alleys/desert/islands to evade heat.
- **Stage 4.3 — Living Pedestrians, Boats & Air Traffic**
  - Ambient highway traffic across the desert interstate, circling passenger jets at SVIA, ocean shipping lanes, and wildlife in the Sierra highlands.

---

## Phase 5 — Campaigns, Economy, Progression & Persistence

- **Stage 5.1 — Multi-Biome Story Campaigns**
  - Cross-region heists spanning Downtown Bank → Desert Airstrip → Obsidian Isle fortress using land, sea, and air vehicles.
- **Stage 5.2 — Properties, Garages & Customization**
  - Buyable safehouses, vehicle paint/armor upgrades at Mod Garages, boat slips, and helipads.
- **Stage 5.3 — Save/Load System & Native Bevy Parity**
  - Persist cash, owned weapons, ammo, completed missions, and character selection across sessions, and mirror the Phase 1–4 architecture in `/bevy-rope-hero/` for native desktop builds.

---

## Phase 6 — Audio, Weather, Optimization & Release QA

- **Stage 6.1 — Dynamic Weather & Volumetric Time-of-Day**
  - Clear daylight, golden hour, fog banks over Mirror Lake, ocean squalls, and desert sandstorms.
- **Stage 6.2 — Spatial Audio & Adaptive Radio/Score**
  - Occluded indoor reverb, distant highway hum, surf near beaches, wind at mountain altitudes, and distinct gunshot tails by biome.
- **Stage 6.3 — Performance Profiling & Automated Regression Tests**
  - GPU instancing budget targets (`60 FPS` desktop / `30+ FPS` mobile), memory leak checks on chunk unload, and full physics/aim/economy verification suite.
