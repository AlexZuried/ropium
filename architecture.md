# ROPIUM — Architecture and Incremental Roadmap

## Goal

Build a mobile-first, free-roam world with a single authoritative Bevy simulation. The player should be able to explore land, sea, and mountains, use vehicles and trains, and construct objects. Keep the runtime modular so those systems can be added without making every device load every asset or simulate every entity.

This document describes the repository as it exists, then defines a staged direction. A roadmap item is not considered implemented just because a corresponding concept or UI exists.

## Current repository shape

```text
React + Three.js browser preview (`src/`)
  UI, menus, persistence, and a separate TypeScript game simulation

Bevy + Avian3D runtime (`bevy-rope-hero/`)
  Rust game, touch HUD, physics, world construction, and Android/WASM builds

Assets
  `public/assets/`                    browser preview assets
  `bevy-rope-hero/assets/`             Bevy runtime assets

Automation
  `.github/workflows/`                 Android APK and Bevy WASM/Pages builds
```

These are currently **two game implementations**, not a React shell connected to Bevy. They duplicate world, physics, and progression behavior, and the asset trees are largely mirrored. Treat the Bevy runtime as the intended game authority; the Three.js version is a prototype/preview until a deliberate migration replaces it. Avoid adding new game rules to both runtimes by default.

The map scale also needs to be treated carefully: the world data declares a 24 km square boundary (`MAP_HALF_EXTENT` / `WORLD_HALF_EXTENT`), while the Bevy city bootstrap still describes and creates a 1.44 km central ground plane. A large coordinate boundary is not proof that terrain, traversal, collisions, and content exist across that whole area. Track **playable**, **generated**, and **streamed** extents separately until they are made consistent.

## Target runtime boundaries

```text
┌──────────────────────────────────────────────────────────────┐
│ Presentation                                                 │
│ Bevy UI / touch input / camera / HUD                         │
└────────────────────────────┬─────────────────────────────────┘
                             │ typed player intent + snapshots
┌────────────────────────────▼─────────────────────────────────┐
│ Game application                                             │
│ session state · save data · settings · progression           │
└────────────────────────────┬─────────────────────────────────┘
                             │ commands / events
┌────────────────────────────▼─────────────────────────────────┐
│ Simulation                                                   │
│ player · vehicles · building · interaction · world rules    │
│ fixed-step physics; presentation-independent components      │
└────────────────────────────┬─────────────────────────────────┘
                             │ region / entity data
┌────────────────────────────▼─────────────────────────────────┐
│ World and content                                            │
│ region definitions · terrain · chunk lifecycle · asset catalog│
└──────────────────────────────────────────────────────────────┘
```

In Bevy, keep feature ownership in plugins and cross-feature communication in components, resources, events/messages, and explicit schedules. Avoid letting a single `city.rs` module own world generation, traffic, pickups, NPCs, visual assets, and region streaming. Extract along these ownership boundaries as each feature is touched; do not do a risky all-at-once rewrite.

### Ownership rules

- **Simulation owns truth.** Player position, vehicle state, construction placement, and gameplay rules must not be inferred from UI or renderer state.
- **World data owns coordinates.** Region dimensions, surface queries, roads, water, and tunnels should have one authoritative Rust representation. Rendering and collision should consume the same definitions.
- **Realism is a world-shape requirement.** Mountains need connected ridgelines, valleys, passes, plausible slopes and directional relief; deserts need dune fields, lee faces, interdune washes and mesas. Do not use scattered props or a flat color plate as a substitute for terrain.
- **Presentation consumes snapshots.** HUD and map UI display state and send intent; they do not directly mutate simulation internals.
- **Assets are content, not architecture.** Define asset IDs/catalog entries separately from entity spawn logic. Load an asset when its feature or nearby region needs it.
- **Persistence stores durable state only.** Save player progression and placed structures, not transient ECS entities, render handles, or physics caches.

## Mobile-first performance architecture

### 1. Load a playable slice first

Boot with a small spawn region and only the player, camera, essential UI, starter vehicle (if required), and nearby environment. Load other regions and optional character/vehicle models on demand. Failed optional content should fall back to a lightweight placeholder and must not block entry into the world.

### 2. Stream region lifecycles, not only visibility

Legacy city `WorldChunk` systems still primarily switch detail/HLOD visibility. Visibility alone does not release mesh memory, asset references, colliders, or simulation work. The Redrock Stage-B terrain tile now has a first true ECS/physics lifecycle: `Unloaded → Loading → Active → Unloading`, separate 2.2 km load / 2.8 km unload radii, tagged terrain entities, despawn on unload, and resident mesh/collider/transition counters. Its deterministic 1.2 km coast-to-foothill surface uses one height query for render and collision, with a low-shelf asymmetric dune profile and a connected foothill ridge spine with a lower saddle. A second 1.2 km × 1.2 km Redrock interior dune tile now has multi-scale wind-shaped relief and interdune lows in a gap between existing mesas and the highway; its flat baseline visual/collider is removed from the tile footprint and a non-colliding HLOD proxy fills the distant view. Each generated tile streams its own mesh/collider through the region registry. New shared-query, dune slip-face, ridge-continuity, origin-rebase, floor-footprint, and mesh-sample tests are authored, but Rust compilation and visual traversal have not been run. Both generated regions remain unverified. This local dune test field does not establish realistic relief across the full Redrock desert or Sierra range. City traffic AI and pedestrian behavior also pause outside a 1.8 km active-simulation radius; off-neighborhood traffic is stopped and NPCs are hidden until re-entry. This is an isolated first streaming milestone, not full-world streaming; other city chunks, settlement contents, and several minor systems still use always-resident entities. Region streaming should retain explicit states and separate policies for:

- visual detail and distant proxies;
- collision and navigation data;
- active simulation (nearby entities only);
- persistence of player-built content.

Keep one active neighborhood around the player, use cheap distant representations, and unload transient regional data outside a bounded retention radius. Use hysteresis to avoid rapid load/unload churn.

### 3. Budget mobile work explicitly

Start with measurable budgets rather than aspirational FPS claims:

- cap render resolution / device pixel ratio on mobile;
- keep post-processing, shadows, and expensive effects optional;
- limit active physics bodies and NPC/traffic simulation by distance;
- use fixed-size pools for short-lived effects;
- avoid per-frame allocation in gameplay and telemetry paths;
- report frame time, loaded region count, visible entities, and memory where the platform exposes it.

The browser prototype now stops its animation loop while the document is hidden and restarts with a fresh delta when foregrounded. Apply the same lifecycle principle to native app pause/resume and future Bevy background tasks.

### 4. Keep platform edges thin

Keep Android lifecycle, browser canvas, audio backend, and persistence storage behind narrow adapters. The same simulation should build for Android and WASM; platform-specific code should not leak into world or gameplay rules. Preserve the distinct build targets, but make the chosen runtime and the deployed preview explicit in the README and CI.

## World map quality and implementation plan

The goal is a large world that looks coherent at a glance and remains believable at ground level—not just a larger rectangle with names on it. The 24 km atlas is a **design boundary**, not proof that all 24 km are playable. Keep map authoring, game simulation, rendered terrain, and the atlas presentation tied to one set of world coordinates and data.

### Map layers and ownership

| Layer | Authoritative data | Runtime use |
| --- | --- | --- |
| World manifest | World bounds, coordinate convention, seed/version, region IDs, tile index | Save compatibility, streaming, world map bounds |
| Terrain and water | Height/depth samples, coastlines, rivers/lakes, biome masks, material IDs | Terrain mesh, water, surface queries, collision, swimming/boat rules |
| Infrastructure | Road, bridge, rail and tunnel centerlines/width/grade, junctions, station IDs | Render splines, collision, vehicle navigation, map symbols |
| Region content | Spawn points, landmarks, build zones, asset IDs, intended LOD | Region streaming, discovery, map labels and pins |
| Player edits | Serialized structure definitions keyed by region/tile | Construction, save/load, region reload |

The map UI must be a **view** of these layers. Do not separately hand-author map-only roads, coastlines, tunnel positions, or spawn coordinates. Do not store a large rendered map image as the source of game truth.

### Staged map work

#### Map stage A — Reconcile scale and coordinates

- Audit the TypeScript map, Bevy city bootstrap, map bounds, spawn locations, road/tunnel definitions, and current assets. Record what is generated, playable, streamed, and merely planned.
- Establish one documented world convention: meters, +X east, -Z north, +Y up, origin at the San Verano central plaza ground-plane datum, and closed/inclusive X/Z bounds.
- Make a small manifest and deterministic region/tile IDs. Keep the current 24 km square as a target envelope only; define the actual playable envelope from generated and tested content.
- Select a minimum mobile device and record baseline world download size, memory, startup time, and frame time before increasing density.

**Acceptance:** boundary and spawn tests agree across map, renderer, collision and simulation; every unbuilt area is shown as planned/unavailable rather than represented as completed terrain.

**Bevy implementation in progress:** `bevy-rope-hero/src/world_map.rs` now defines the Bevy coordinate convention, 24 km design envelope, schema version, and a named central bootstrap region whose recorded coverage is only the 1.46 km ground plane. `city.rs` consumes that manifest for the bootstrap plane size instead of duplicating the number. Unit tests encode the boundary and scale distinction. This is Bevy-side groundwork only; it does not claim that the rest of the map has been audited or generated, and the TypeScript preview still has a separate world-data implementation.

Remaining stage A work: audit all Bevy land/sea/road/rail/spawn extents, classify generated versus playable content, then reconcile the browser preview without silently claiming parity.

#### Map stage B — Build one high-fidelity terrain slice

- Implement a compact Bevy region first, with authored or deterministic height data, a believable coastline, a beach-to-hills transition, and one small mountain feature.
- Use a stable terrain sampling API for height, normal, biome, water level and surface material. Terrain visuals and collision must derive from the same samples or mesh source.
- Layer landforms at different scales: broad elevation, ridges/valleys, erosion-shaped drainage, and restrained surface detail. Do not use high-frequency noise to substitute for mountain structure.
- Add a small PBR material set with sensible roughness/normal detail and mobile-friendly texture sizes. Keep terrain geometry separate from decorative props so LOD and collision can be budgeted independently.
- Preserve deterministic generation with a world seed and version, so test fixtures and saves do not shift when a region is reloaded.

**Acceptance:** height, slope, biome, shoreline and collision agree at test points; a player can traverse the complete test slice without floating, falling through, or crossing an invalid land/water boundary. Capture a ground-level and aerial reference on the minimum device.

**Bevy implementation in progress:** `world_map.rs` now carries the atlas mainland coastline polygons and expanded Redrock/Sierra extents. Bevy land/water queries, central-city ground, Sierra ground, and segmented Redrock baseline meshes use those masks rather than rectangular mainland floors; the five outer-island centers and ellipses now use the same coordinates as `src/game/worldMapData.ts`, including their outposts. The three Redrock mesa meshes retained outside the test tile/highway corridor now sit on atlas landmark centers and extents. This aligns coastlines and island placement, but does not yet reproduce the atlas's detailed relief. `world_terrain.rs` still generates only the 1.2 km × 1.2 km Redrock coastal-foothill slice and a separate 1.2 km × 1.2 km interior dune tile from the shared versioned seed. The rest of the desert and Sierra retain flat baseline interiors with a few legacy mesh peaks. Authored tests cover polygon masks, island alignment, coast and dune profiles, region lookup, baseline-floor tile gaps, and render/collision sample agreement. Rust compilation and on-device traversal remain required.

Remaining stage B work: verify Rust builds/tests, walk and drive the region on Android, tune shoreline transitions against the existing neighboring desert/ocean meshes, and capture ground-level/aerial evidence on a named device.

**Phase 2 world-data API:** `world_data.rs` queries the central, desert, and Sierra baseline ground, registered outer-island landing surfaces, the generated Redrock terrain sampler, ocean/causeway surface, shared road corridors, and the existing Kronos road tunnel. Design bounds without a known surface return no sample. It validates player spawns, city-car placement, and map-request bounds; fast travel rejects water and unmapped destinations. Fort Bastion now resolves to its atlas-aligned landing footprint. Physical rail and buildable-area queries explicitly return unavailable; no concept route is mislabeled as working gameplay. City road and tunnel construction consume shared definitions where implemented. Rust tests, collision/render agreement, and device traversal remain unverified; the browser map remains a separate prototype.

#### Map stage C — Make roads, water and rail physical world data

- Store roads, bridges, rail alignments and tunnels as spline/graph data with widths, grades, junctions and endpoint IDs. Generate their visuals, collision and navigation from the same definitions.
- Add river paths, lake/ocean masks and water levels to the same surface-query API used by walking, cars and boats.
- Define the mountain train route as a connected rail graph with station/boarding points and a tunnel segment whose clearance is tested against the train envelope. Keep the atlas route marked **concept** until the track and train pass the same in-game tests.
- Validate graph continuity, grade limits, bridge approaches, tunnel clearance, coast crossings and safe vehicle spawn points automatically.

**Acceptance:** cars follow valid road surfaces; boats remain within navigable water; the train traverses connected track through the mountain tunnel without derailment or collider gaps. Drawn routes match the simulated route coordinates.

#### Map stage D — Produce the atlas from world data

- Build the in-game atlas from terrain elevation and world feature data: shaded relief, coastline/bathymetry, rivers, roads, rail, region names, landmarks, scale bar, coordinate grid and a clear legend.
- Keep top-down overview symbols distinct from ground-level realism. Use zoom levels so a 24 km overview stays readable while downtown streets and build plots remain selectable.
- Separate **verified/playable**, **generated but unverified**, and **planned** map states. Provide a region card with coordinates, available traversal modes and content status.
- Keep touch interaction first: pan/zoom, select region, set waypoint, and confirm travel. Make the atlas and selection controls keyboard/accessibility usable on desktop later.

**Acceptance:** every selectable map coordinate resolves to the same region/surface query used by the game; labels do not imply unsupported gameplay; atlas rendering does not block the simulation or repeatedly regenerate unchanged terrain.

#### Map stage E — Stream and expand by measured increments

- Split terrain and content into region tiles with explicit `Unloaded → Loading → Active → Unloading` lifecycle. Load detailed meshes/colliders near the player, simplified proxies farther away, and release transient content outside the retention radius.
- Use LOD and instancing for repeated terrain details, vegetation, buildings and infrastructure. Do not instantiate one independent high-detail entity per distant prop.
- Expand from the verified slice to coast, city, foothills, mountain range, desert and islands one region at a time. Expand playable bounds only after terrain, navigation, streaming, save/load and a travel route are verified.
- Profile download size, resident memory, visible triangles/draw calls, physics bodies, tile transition time and frame time on the minimum phone and a representative mid-range phone. Set thresholds from those baselines; keep a 30 FPS floor on the minimum device as the initial mobile target, then tune visual density.

**Acceptance:** repeated travel across tile boundaries shows no missing geometry/collision, stale entities, unbounded memory growth or long gameplay stalls. Record the device, build, measurements and evidence for each region added.

### Map quality guardrails

- Realism is the priority for the map: recognizable mountain massifs with linked ridges, shadowed faces, valleys and passes; a Redrock desert with wind-shaped dunes, slip faces, interdune washes, mesas and long cast shadows; a believable coast with bathymetry and beach transitions. Avoid a smooth flat terrain plate or isolated decorative peaks.
- Use multi-scale landforms: broad elevation and drainage first, then ridges/dunes, then restrained surface detail. Derive visible terrain, normals, biome/material selection and collision from the same samples. Keep relief legible at atlas scale and believable at ground level.
- Use directional hillshade in the atlas as an always-readable low-cost relief cue; use real cast shadows in the 3D world where the graphics preset can afford them. Mobile performance presets may lower shadow distance/resolution, but should retain terrain shape and baked/analytic relief rather than flattening the map.
- Quality comes from correct scale, landform structure, material response, lighting, water, and coherent route layouts—not polygon count or oversized textures alone.
- Keep high-detail source data where useful, but produce mobile-sized terrain tiles, mipmapped textures and lower-cost distant representations.
- Every source asset/data set needs a recorded license and attribution. Prefer authored procedural data for terrain; do not silently mix incompatible coordinate systems or units.
- `public/images/san-verano-atlas-terrain.webp` remains illustrative art for the React/Three.js atlas and minimap; it is **not** a heightmap or collision source. Its coordinate outlines and island positions are now mirrored in Bevy's authored land masks, while detailed relief is still generated separately.
- Bevy's coarse coastline geometry now follows the atlas silhouette, but interior relief remains incomplete: only one coastal foothill tile and one interior dune tile use generated heightfields; the rest of Redrock and Sierra retain flat baselines with a few legacy peaks. The primary Bevy sun enables real-time shadow maps only in the High graphics preset; Balanced/Performance keep shadows off for the mobile-safe baseline. Device cost, map-to-world appearance and traversal are unverified. Do not present the atlas art as proof that detailed 3D landforms exist.

## Bevy module responsibilities (target)

| Plugin / module | Owns |
| --- | --- |
| `app` | Bevy setup, target configuration, top-level plugin registration |
| `session` | Loading, title/menu/playing/paused/respawn state transitions |
| `input` | Keyboard, touch, and future gamepad mapping into player intent |
| `player` | Character movement, interaction, and camera target state |
| `vehicles` | Shared vehicle interface plus car, boat, train, and aircraft implementations |
| `building` | Placement preview, validation, construction commands, and placed-object persistence |
| `world` | Region catalog, terrain/surface queries, roads, water, tunnels, and spawn points |
| `streaming` | Region lifecycle, LOD selection, budgets, and unload cleanup |
| `content` | Asset IDs, loading policies, fallback visuals, and asset readiness |
| `ui` | HUD, touch controls, map, inventory, and settings presentation |
| `audio` / `effects` | Optional feedback driven by game events |

The existing files are larger and more coupled than these boundaries. Split modules incrementally when extracting a cohesive owner improves testability; avoid moving code only to rename a file.

## Source-of-truth migration

1. **Stabilize the Bevy vertical slice.** Keep one small region with walking, a usable vehicle, touch input, collisions, and save/load smoke tests. State which platform builds are verified.
2. **Unify world data in Rust.** Make terrain, water, roads, tunnels, and playable bounds queryable from one module; derive render meshes and colliders from those definitions. Validate that declared bounds match generated content.
3. **Make world streaming real.** Separate region metadata from spawned entities; add load/unload and cleanup behavior, then verify memory/entity counts return to baseline after repeated travel.
4. **Add vehicles through a shared contract.** Implement land, boat, and train control as separate modules. Rails and tunnels become world data plus vehicle constraints, not special cases in the UI.
5. **Add construction as persisted simulation data.** Represent placed objects with compact serializable definitions; instantiate visuals and colliders from that data as regions load.
6. **Reduce parallel implementation.** Once Bevy WASM preview is reliable, retire duplicated Three.js gameplay in stages or clearly label it as a prototype. Do not silently change which runtime GitHub Pages deploys.

## Verification checklist

For each architecture change:

- run TypeScript type-check for the browser app when it changes;
- run `cargo fmt --check` and Bevy library tests when Rust is available;
- build the WASM and Android targets in CI;
- verify touch controls, context loss/recovery, pause/resume, and save behavior on target devices;
- record startup time, download size, memory, and frame-time deltas against a named device/profile.

Do not label an area, vehicle, or system complete until it exists in the authoritative runtime and has a reproducible test or manual verification step.
