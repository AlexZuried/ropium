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
- **Presentation consumes snapshots.** HUD and map UI display state and send intent; they do not directly mutate simulation internals.
- **Assets are content, not architecture.** Define asset IDs/catalog entries separately from entity spawn logic. Load an asset when its feature or nearby region needs it.
- **Persistence stores durable state only.** Save player progression and placed structures, not transient ECS entities, render handles, or physics caches.

## Mobile-first performance architecture

### 1. Load a playable slice first

Boot with a small spawn region and only the player, camera, essential UI, starter vehicle (if required), and nearby environment. Load other regions and optional character/vehicle models on demand. Failed optional content should fall back to a lightweight placeholder and must not block entry into the world.

### 2. Stream region lifecycles, not only visibility

The current chunk systems primarily switch detail/HLOD visibility. Visibility alone does not release mesh memory, asset references, colliders, or simulation work. Region streaming should have explicit states such as `Unloaded → Loading → Active → Unloading`, with separate policies for:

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
