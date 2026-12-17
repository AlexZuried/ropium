ROPIUM — .GLB 3D Asset Drop-In Guide (Android APK + GitHub Pages WASM + Web Preview)
====================================================================================

To replace any vehicle, character, or city building, drop your `.glb` file into BOTH:
  1. `bevy-rope-hero/assets/models/...`  (bundled into Android APK & GitHub Pages WASM)
  2. `public/assets/models/...`          (loaded live by the browser WebGL preview)

Use these exact subfolders and filenames:

VEHICLES (`cars/`)
------------------
  cars/sedan.glb          -> Civilian traffic sedans
  cars/taxi.glb           -> Yellow city taxis
  cars/police.glb         -> Police interceptors / chase cruisers
  cars/supercar.glb       -> Parked hero supercar & traffic supercars
  cars/Textures/colormap.png -> Shared texture atlas (only needed if your .glb uses an external URI)

CHARACTERS (`characters/`)
--------------------------
  characters/npc.glb      -> Strolling street citizens (animation clip index 2 = walk, 3 = sprint)
  characters/guard.glb    -> Armed Syndicate hostile guards (clip 2 = walk, 3 = sprint)
  characters/hero.glb     -> Optional drop-in Hero character (wire via `attach_glb_character_to_hero` in `src/assets_loader.rs`)
  characters/Textures/colormap.png -> Shared texture atlas (if external)

GTA CITY MAP & PROPS (`maps/`)
------------------------------
  Downtown Skyscrapers:
    maps/skyscraper_a.glb
    maps/skyscraper_b.glb
    maps/skyscraper_c.glb
    maps/skyscraper_d.glb
    maps/skyscraper_e.glb
    maps/downtown_highrise.glb
    maps/seafront_apt.glb

  Outer Shops & Warehouses:
    maps/downtown_office.glb
    maps/street_shop.glb
    maps/warehouse.glb

  Plaza & Boulevard Props:
    maps/fountain.glb       -> Central Spawn Plaza fountain
    maps/palm_tree.glb      -> Boulevard palm trees

  Optional Full Single-File Map Override:
    maps/city.glb           -> Single-file full city map (load with `spawn_glb_city_map` in `src/assets_loader.rs`)

  maps/Textures/colormap.png -> Shared Kenney skyscraper texture atlas (if external)

NOTES
-----
- Orientation: Vehicles and characters should face `+Z` forward with wheels/feet resting at `Y = 0`.
- Keep individual `.glb` files small (50 KB - 500 KB) and embed textures when exporting from Blender (`glTF Binary (.glb)`) so Android APK size stays compact and mobile GPU FPS stays smooth.
- Currently bundled assets are 100% CC0 1.0 Public Domain (Kenney Car Kit, Mini Characters, City Kit Commercial + Retro Town CC0, total 2.4 MB).
