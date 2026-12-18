ROPIUM REALISTIC MID-POLY PBR 3D ASSET PACK (Bevy 0.20 + Three.js Compatible)
=============================================================================

Every .glb file in this directory has been optimized for mobile GPU budgets
(~8,000-20,000 triangles, 512-768px embedded PBR JPEG textures: Albedo,
Normal, MetallicRoughness) and verified to contain ZERO unsupported glTF
extensions (reqExt: [], no Draco, meshopt, or KHR_mesh_quantization) so
Bevy 0.20 (Android Vulkan & WASM) and Three.js load them natively.

Open-Source GitHub Repositories Integrated:
- mintdotgg/free-3d-models (CC0 1.0):
  Vehicles (normalized 1:1 meters, minY=0):
    cars/supercar.glb, muscle.glb, police.glb, sedan.glb, taxi.glb,
    bike.glb, ambulance.glb, firetruck.glb, bus.glb, helicopter.glb, tank.glb
  Skyscrapers, Suburban & Industrial Buildings (normalized minY=0):
    maps/skyscraper_a..e.glb, downtown_highrise.glb, seafront_apt.glb,
    downtown_office.glb, street_shop.glb, warehouse.glb,
    maps/suburban/building_small_a..c.glb, building_garage.glb
  GTA Landmarks (normalized minY=0):
    maps/bank.glb, gas_station.glb, hotel.glb, fire_station.glb,
    shopping_mall.glb, stadium.glb, police_station.glb, hospital.glb, cinema.glb
  Nature & Street Props (pre-scaled 1:1 real-world meters, minY=0):
    maps/palm_tree.glb, maps/suburban/park_trees.glb,
    props/barrel.glb, semaforo.glb, poste_luz.glb, bus_stop.glb, hydrant.glb, bench.glb
- mrdoob/three.js (MIT):
  characters/hero.glb, hero_kira.glb, hero_brutus.glb, hero_nova.glb
    (Xbot.glb metallic armored humanoids — 1.81m, 7 clips: idle/walk/run/sneak_pose)
  characters/guard.glb, npc.glb, npc_female.glb
    (Soldier.glb PBR tactical & civilian rigs — 1.83m, 4 clips: Idle/Run/TPose/Walk)
- andrewnakas/deadops-cleanroom (CC0):
  weapons/pistol.glb, smg.glb, shotgun.glb, railgun.glb

Keep bevy-rope-hero/assets/models/ and public/assets/models/ in sync when
swapping custom .glb assets.
