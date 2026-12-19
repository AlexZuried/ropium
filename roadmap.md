# ROPIUM Roadmap

A mobile-first, free-roam sandbox where players can travel across land, sea, mountains, and underground routes, drive and sail vehicles, ride trains through tunnels, and build their own places and machines. The design goal is broad player freedom built from reliable, composable systems—not a promise that every imaginable feature ships at once.

## How this roadmap is used

- **Bevy is the authoritative game runtime.** The React/Three.js app is a separate prototype, not a client connected to Bevy. New gameplay work belongs in Bevy unless a task explicitly targets the prototype.
- Work **one phase at a time**. Keep only the earliest incomplete phase active; do not start a later phase until the current phase meets its exit checks.
- A phase is **Verified** only when its code, checks, and target-platform evidence are recorded here. A design or placeholder is not a completed feature.
- Each phase should be small enough to review and test. Split a phase into numbered milestones if it cannot be verified in one change.
- Mobile Android is the first device target. Bevy WASM is a browser preview/build target; desktop/PC is a later target and must not constrain the first mobile slice unnecessarily.
- Capture deployment screenshots or short clips when a usable preview exists. Record the build/run URL, device/browser, and what the evidence demonstrates. No deployment screenshot is attached yet because a current deployed preview was not available in this task.

### Status key

- **Verified** — acceptance checks passed and evidence is recorded.
- **In progress** — implementation or verification is underway.
- **Planned** — not started.
- **Blocked** — a named dependency prevents work.

## Phase 0 — Make the project understandable and buildable

**Status: In progress** — the first architecture cleanup is in the working tree; Bevy/WASM verification is still required.

### Deliverable
A truthful project baseline with clear runtime ownership, a reproducible browser dependency graph, and a distinct size-focused WASM build profile.

### Work
- [x] Document the separate Bevy and React/Three.js runtimes and set Bevy as the intended source of gameplay truth.
- [x] Record the mismatch between declared 24 km bounds and the Bevy 1.44 km central ground plane.
- [x] Split the browser game engine into a deferred JS chunk and stop its render loop while the page is hidden.
- [x] Remove unused web dependencies and refresh `bun.lock`.
- [x] Add a size-focused Bevy WASM profile and point the Pages workflow at it.
- [ ] Confirm the lockfile installs cleanly from a fresh checkout in CI.
- [ ] Run the Bevy tests and produce the new WASM artifact in GitHub Actions; record artifact size and confirm the deployed Pages app starts.
- [ ] Establish a baseline for Android startup, frame time, memory, and download size on at least one named phone.

### Exit checks
- `npm run lint` and `npm run build` pass; a clean dependency install is confirmed in CI.
- CI passes Rust library tests and the new WASM build; deployment loads the Bevy app.
- Record actual artifact size and Android baseline instead of claiming a performance improvement without measurement.

## Phase 1 — A dependable mobile Bevy vertical slice

**Status: Planned**

### Deliverable
A fresh player can start the Bevy game on Android, move around a compact, well-bounded region with touch controls, interact with the world, pause, resume, and recover from a failure without a crash or softlock.

### Work
- Verify existing Bevy loading, touch input, character movement, camera, collision, pause/menu, and respawn as one flow; fix gaps rather than expanding the map.
- Define an explicit small playable test region, its spawn point, ground/collision bounds, and safe fallback for failed optional assets.
- Keep only essential player and nearby-region assets on the entry path; optional content must not prevent starting the slice.
- Add deterministic tests for core state transitions and a manual Android smoke-test checklist.

### Exit checks
- A new session reaches controllable gameplay on a supported Android device.
- Touch movement, camera look, jump, pause/resume, collision, death/respawn, and app background/foreground are verified.
- No missing required asset, unbounded fall, or stale input after resume blocks play.
- Record device, Android version, build ID, startup time, and screenshots/clip of the flow.

## Phase 2 — One authoritative world model

**Status: Planned**

### Deliverable
A Rust world definition that gives rendering, collision, navigation, streaming, and construction the same coordinates and surface answers.

### Work
- Establish world units, origin, coordinate convention, region dimensions, and an explicit distinction between declared world bounds and generated playable area.
- Put terrain height, water level, biome/region lookup, roads, rails, tunnels, and buildable areas behind a small world-data API.
- Generate a compact test region from data; produce its visual terrain and collision from the same input.
- Add bounds checks for spawn positions, vehicle placement, and map requests.

### Exit checks
- Tests show terrain, collision, water/road queries, and map bounds agree at representative points and edges.
- No system maintains a competing hard-coded map extent.
- The README and in-game map report the actual playable extent, not a future target.

## Phase 3 — Real region streaming and mobile budgets

**Status: Planned**

### Deliverable
A bounded region lifecycle that loads and unloads content and simulation work, rather than only hiding distant meshes.

### Work
- Model region states explicitly: `Unloaded → Loading → Active → Unloading`.
- Separate visual detail, collision/navigation, active simulation, and persisted player content.
- Load region assets on demand; use lightweight distant proxies; release transient entities and references on unload.
- Add hysteresis and a small bounded neighborhood around the player to avoid churn.
- Instrument active regions, entities, physics bodies, asset load failures, memory where available, and frame time.

### Exit checks
- Repeatedly travel between regions and verify entity/body counts and memory return to a stable range after unload.
- Only the active neighborhood runs full gameplay simulation.
- Mobile low/medium presets obey measured budgets; record actual device results.

## Phase 4 — Player-built world

**Status: Planned**

### Deliverable
A simple, reliable construction loop: select a piece, preview and snap placement, place/remove it, and retain it after leaving and re-entering its region.

### Work
- Create a small catalog of grid-snapped structural pieces (foundation, wall, floor, ramp, support) with shared visual/collision metadata.
- Add touch-friendly rotate, confirm, cancel, and remove actions; validate placement against terrain, world bounds, and existing objects.
- Start with free placement; do not introduce an economy before building feels usable.
- Store placed objects as compact serializable definitions keyed to a region. Recreate ECS/render/physics entities from saved definitions when loading.
- Add mobile-safe limits and batching so large builds do not create unbounded draw calls or physics work.

### Exit checks
- Place, rotate, remove, save, reload, and revisit a small structure on Android and WASM.
- Collision matches visuals, invalid placements fail safely, and saved builds survive region unload/reload.
- Stress-test the documented build limit on the target phone.

## Phase 5 — Traversal: roads, water, rails, and tunnels

**Status: Planned**

### Deliverable
Distinct, readable ways to explore the region, implemented as simulation features rather than UI-only vehicle toggles.

### Work
- Stabilize walking and a basic drivable car against the shared world model.
- Add water entry/shore exits, buoyancy/handling, and a controllable small boat.
- Add rail/track pieces and a train with constrained movement, boarding/exiting, braking, and a test route through a mountain tunnel.
- Reuse common interaction and vehicle-state interfaces while keeping car, boat, and train behavior distinct.
- Treat aircraft or complex vehicle types as follow-up work after the core land/sea/rail loop is verified.

### Exit checks
- Each supported vehicle can be entered/exited, controlled by touch, stopped safely, and recovered after a region transition.
- Boats remain on valid water and trains remain on track through curves, slopes, and tunnel entrances.
- Verify controls and collision in the same world coordinates used by terrain and streaming.

## Phase 6 — Exploration regions and world scale

**Status: Planned**

### Deliverable
A sequence of connected regions that expand from the verified slice into coast, open water, foothills, mountains, caves/tunnels, and settlements.

### Work
- Build one new region at a time from the shared world data and streaming lifecycle.
- Add transitions between regions, recognizable landmarks, navigation, and recoverable spawn points.
- Prefer procedural or reusable low-cost content where it reduces asset duplication; profile before increasing visual density.
- Expand declared bounds only when traversal, collision, streaming, and save/load support that area.

### Exit checks
- Travel between region types without broken coordinates, terrain gaps, water/land mismatches, or lost builds.
- Streaming memory and frame-time budgets remain within the Phase 3 limits.
- Each region has a tested route on foot and at least one relevant travel mode.

## Phase 7 — A living, reactive sandbox

**Status: Planned**

### Deliverable
World objects respond consistently to players and player-built structures, with optional lightweight inhabitants and activities.

### Work
- Add interaction events and reusable rules for switches, doors, bridges, stations, signals, and simple machines.
- Add small-budget ambient traffic/NPCs only after their navigation and region lifetime are defined.
- Add optional damage, repair, and recovery behavior where it supports sandbox play.
- Keep simulation state independent of renderer and HUD; test rules without opening a 3D window.

### Exit checks
- Interactions produce deterministic state changes and work after save/load.
- Entity budgets, NPC update rates, and failure recovery are tested on mobile hardware.

## Phase 8 — Persistence, accessibility, and release quality

**Status: Planned**

### Deliverable
A reliable offline-friendly mobile release, with desktop controls as a later compatible input target.

### Work
- Version save data and support safe migrations, backups, and recovery from corrupt/partial saves.
- Add remappable control settings, readable HUD scaling, audio/graphics presets, and accessibility options.
- Audit licensing and attribution for every shipped model, texture, font, and sound.
- Keep Android and WASM build/test/deploy paths automated; add desktop CI when that target is actively supported.
- Retire duplicated React/Three.js gameplay only after the Bevy WASM preview has feature parity for the intended preview scope; keep a rollback until verified.

### Exit checks
- Fresh install, update, offline launch, save migration, and recovery paths pass.
- Android and WASM artifacts are reproducible in CI and their sizes are tracked.
- Release checklist and asset attributions are complete; desktop work does not regress mobile controls.

## Verification log

| Date (UTC) | Phase / milestone | Result | Evidence |
| --- | --- | --- | --- |
| 2026-12-19 | Phase 0 — architecture and browser build cleanup | Web type-check and production build passed; Bun frozen lockfile metadata check passed. Rust/WASM profile not yet built in this environment. | `npm run lint`; `npm run build`; `npx --yes bun install --frozen-lockfile --lockfile-only`. Production still reports a >500 kB UI chunk warning. |

Update this log only with commands actually run or target-device evidence actually captured. Do not insert illustrative screenshots or estimated benchmark numbers as results.
