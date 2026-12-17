Place your .glb models inside this directory (preserving subfolders) so both GitHub Pages (WASM) and Android (.apk) bundle them automatically:

- bevy-rope-hero/assets/models/characters/hero.glb
- bevy-rope-hero/assets/models/characters/npc.glb
- bevy-rope-hero/assets/models/cars/sedan.glb
- bevy-rope-hero/assets/models/cars/police.glb
- bevy-rope-hero/assets/models/maps/city.glb

Then spawn them in Bevy via WorldAssetRoot(asset_server.load("models/cars/police.glb#Scene0")) or use the helpers in src/assets_loader.rs.
