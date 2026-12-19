# ROPIUM Roadmap

A mobile-first, free-roam sandbox where players can travel across land, sea, mountains, and underground routes, drive and sail vehicles, ride trains through tunnels, and build their own places and machines. The design goal is broad player freedom built from reliable, composable systems—not a promise that every imaginable feature ships at once.

## How this roadmap is used

- **Bevy is the authoritative game runtime.** The React/Three.js app is a separate prototype, not a client connected to Bevy. New gameplay work belongs in Bevy unless a task explicitly targets the prototype.
- Work **one phase at a time**. Keep the earliest incomplete phase active; if its remaining checks are blocked on external toolchain/device access, only proceed with a small, isolated next-phase milestone that does not claim the earlier phase is verified. Keep both status and open checks explicit.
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

**Status: In progress (verification blocked)** — Bevy now has a manifest and query API for central/desert/Sierra ground masks, registered outer-island landing surfaces, the generated terrain slice, ocean/causeway answers, shared city roads, and the existing road tunnel. Map fast travel and city-car placement consult validation helpers. Rail/buildable features remain unavailable; Rust compilation is blocked by missing Rust tooling here, and traversal/map-to-geometry verification still needs CI and a device.

### Deliverable
A Rust world definition that gives rendering, collision, navigation, streaming, and construction the same coordinates and surface answers.

### Work
- Establish world units, origin, coordinate convention, region dimensions, and an explicit distinction between declared world bounds and generated playable area.
- Put terrain height, water level, biome/region lookup, roads, rails, tunnels, and buildable areas behind a small world-data API.
- Generate a compact test region from data; produce its visual terrain and collision from the same input. The current 1.2 km Redrock slice follows this pattern.
- Add bounds checks for spawn positions, vehicle placement, and map requests. Query helpers now reject water, out-of-envelope coordinates, unmapped surfaces, and invalid/oversized map bounds.
- Keep feature queries honest: known city road corridors and the road tunnel resolve from shared definitions; there are no physical rail routes or buildable areas yet.

### Exit checks
- [ ] Tests show terrain, collision, water/road queries, and map bounds agree at representative points and edges (Rust tests are authored but not run here).
- [ ] No system maintains a competing hard-coded Bevy map extent; browser React/Three.js map data remains a separate prototype and is not reconciled.
- [x] README and Bevy map UI distinguish the 24 km design bounds from partial surface coverage; React atlas also labels itself prototype-only and states its Bevy coverage discrepancy.
- [ ] Verify traversal, collision, rendering, water, and road agreement in Rust CI and on target devices; retain unverified coverage labels until then.

## Phase 3 — Real region streaming and mobile budgets

**Status: In progress (two streamed terrain milestones)** — the Redrock coast/foothill slice and a separate interior desert dune tile now load/unload through the region registry with hysteresis and residency counters. The coast slice has an asymmetric coastal dune profile and linked foothill ridge with saddle; the interior tile adds multi-scale slip-faced dunes and interdune low ground in a gap clear of the existing mesa footprints and highway corridor, all sampled by render and collision. Baseline desert meshes/colliders are split around the generated tile. Generator version 3 tests are authored but not executed. Phase 2 Rust/device acceptance checks remain open; this does not mark Phase 2 or visual realism verified.

### Deliverable
A bounded region lifecycle that loads and unloads content and simulation work, rather than only hiding distant meshes.

### Work
- [x] Model the first streamed terrain region with explicit `Unloaded → Loading → Active → Unloading` states; broader city-region lifecycle coverage remains open.
- [ ] Separate visual detail, collision/navigation, active simulation, and persisted player content for all region types.
- [x] Pause city traffic AI and pedestrian behavior beyond a 1.8 km neighborhood radius; stop far traffic and hide far NPCs until the player returns. Other content remains always resident and needs the same treatment.
- [x] Load the deterministic Stage-B terrain mesh and collider when the player approaches; despawn its tagged entities after leaving. Distant HLOD proxies remain for legacy settlement chunks.
- [x] Add load/unload hysteresis (2.2 km enter, 2.8 km exit) to the Stage-B slice to avoid threshold churn.
- [x] Refine the coast/foothill slice with a connected ridge spine and saddle plus asymmetric sandy dunes; add shape tests.
- [x] Generate a separate 1.2 km interior Redrock dune test tile with broad and fine slip-faced ridges and interdune washes, placed clear of existing mesa and highway footprints. Share one height sampler across terrain queries, render mesh, and collision; stream it as a separate region, remove the baseline floor/collider from its footprint, and retain a non-colliding flat HLOD proxy underneath. It is not the full desert, and runtime appearance remains unverified.
- [x] Track active streamed regions, resident mesh/collider counts, visible detail/HLOD chunks, and transition count in a cross-platform resource. Memory bytes and frame time still need platform instrumentation.
- [ ] Move settlement/prop assets to on-demand region factories and verify all transient ECS/physics state is released and recreated safely.

### Exit checks
- [ ] Repeatedly travel across streamed regions and verify entity/body counts and memory return to a stable range after unload (implemented only for the Stage-B terrain payload; not yet run).
- [ ] Only the active neighborhood runs full gameplay simulation.
- [ ] Mobile low/medium presets obey measured budgets; record actual device results.
- [ ] Compile and run the Rust lifecycle tests in CI, then verify load/unload transitions and terrain collision on Android and WASM.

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
| 2026-12-19 | World hub design prototype | Replaced the flat map and drawn portraits with the existing shaded-relief atlas and interactive GLB character viewer; rail overlay is explicitly labeled concept. Still a browser-prototype screen, not a Bevy implementation. | `npm run lint`; `npm run build`; preview and VEX GLB asset returned HTTP 200. No deployment screenshot captured. |
| 2026-12-19 | Phase 3 — streamed terrain lifecycle starter | Added region state registry, separate enter/exit radii, on-demand Stage-B terrain mesh/collider spawn and despawn, residency/transition counters, and lifecycle tests. Rust tests/device traversal not run; only the Stage-B terrain payload is truly unloaded, while legacy city chunks remain visibility-based. | `npm run lint`; `npm run build`; `git diff --check`. `cargo`, `rustc`, and `rustfmt` unavailable. |
| 2026-12-19 | Phase 3 — Stage-B coastal dune profile (implementation only) | Added a deterministic 150 m asymmetric dune-ridge profile on the low coastal shelf, shared by render/collision height sampling; bumped Stage-B generator version and authored a ridge/material assertion. A separate Python sanity calculation found an 8.73 m profile difference across sample crest/trough points; this is not a Rust test or visual/runtime realism verification. | `npm run lint`; `npm run build`; `git diff --check`; one-off Python formula sanity check. Rust tests and Bevy visual/device traversal remain blocked by missing Rust tooling. |
| 2026-12-19 | Phase 3 — Redrock interior dune tile and Stage-B landform refinement (implementation only) | Added a separately registered/streamed 1.2 km dune tile with broad/fine asymmetric profiles, interdune low points, shared height query/render/collision, a split-out flat baseline footprint, and a non-colliding fallback proxy. Refined the coastal slice with a connected ridge/saddle and sandy lee faces. Generator version is 3; shape, map, and render/query agreement tests are authored but unrun. A one-off Python formula check computed a 13.39 m crest-to-interdune difference for the desert tile. No Rust compile or visual/device realism verification. | `npm run lint`; `npm run build`; `git diff --check`; one-off Python formula sanity check. `cargo test --manifest-path bevy-rope-hero/Cargo.toml --lib` failed because `cargo` is unavailable. |
| 2026-12-19 | Atlas geography mirrored into Bevy (implementation only) | Added polygon-clipped central, desert, and Sierra ground meshes/colliders; atlas coast masks now drive baseline region lookup and deep-water queries. Expanded the Redrock footprint to the atlas extent, aligned outer-island centers/ellipses and Sierra peak anchors, moved island outposts to their matching coordinates, and repositioned the retained Redrock mesas to atlas landmark centers outside the test-tile/highway corridor. Registered outer-island ground samples and corrected Fort Bastion fast travel to its actual island. Added authored coastline/winding/island alignment tests. Interior Sierra/desert relief is still mostly placeholder geometry and all Bevy changes remain uncompiled/unverified. | `npm run lint`; `npm run build`; `git diff --check`; Python polygon/mask-area sanity check. Cargo/rustfmt unavailable. |

Update this log only with commands actually run or target-device evidence actually captured. Do not insert illustrative screenshots or estimated benchmark numbers as results.
