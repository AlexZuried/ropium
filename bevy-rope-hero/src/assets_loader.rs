use avian3d::prelude::*;
use bevy::asset::UntypedAssetId;
use bevy::prelude::*;
use std::collections::HashSet;

/// Standard drop-in `.glb` asset paths relative to `bevy-rope-hero/assets/`.
/// Realistic mid-poly PBR models (~8k-20k tris with Albedo, Normal & MetallicRoughness maps)
/// sourced from open CC0/MIT GitHub repositories (mintdotgg/free-3d-models, mrdoob/three.js,
/// andrewnakas/deadops-cleanroom) and normalized to standard uncompressed glTF 2.0 (`reqExt: []`)
/// for full Bevy 0.20 (Android APK + WASM) and Three.js compatibility.
pub const GLB_CAR_SEDAN: &str = "models/cars/sedan.glb";
pub const GLB_CAR_TAXI: &str = "models/cars/taxi.glb";
pub const GLB_CAR_POLICE: &str = "models/cars/police.glb";
pub const GLB_CAR_SUPERCAR: &str = "models/cars/supercar.glb";
pub const GLB_CAR_MUSCLE: &str = "models/cars/muscle.glb";
pub const GLB_CAR_BIKE: &str = "models/cars/bike.glb";
pub const GLB_CAR_HELICOPTER: &str = "models/cars/helicopter.glb";
pub const GLB_CAR_TANK: &str = "models/cars/tank.glb";
pub const GLB_CAR_AMBULANCE: &str = "models/cars/ambulance.glb";
pub const GLB_CAR_FIRETRUCK: &str = "models/cars/firetruck.glb";
pub const GLB_CAR_BUS: &str = "models/cars/bus.glb";

pub const GLB_CHAR_HERO: &str = "models/characters/hero.glb";
pub const GLB_CHAR_HERO_KIRA: &str = "models/characters/hero_kira.glb";
pub const GLB_CHAR_HERO_BRUTUS: &str = "models/characters/hero_brutus.glb";
pub const GLB_CHAR_HERO_NOVA: &str = "models/characters/hero_nova.glb";
pub const GLB_CHAR_NPC: &str = "models/characters/npc.glb";
pub const GLB_CHAR_NPC_FEMALE: &str = "models/characters/npc_female.glb";
pub const GLB_CHAR_GUARD: &str = "models/characters/guard.glb";

pub const GLB_WEAPON_PISTOL: &str = "models/weapons/pistol.glb";
pub const GLB_WEAPON_SMG: &str = "models/weapons/smg.glb";
pub const GLB_WEAPON_SHOTGUN: &str = "models/weapons/shotgun.glb";
pub const GLB_WEAPON_RAILGUN: &str = "models/weapons/railgun.glb";

pub const GLB_MAP_FOUNTAIN: &str = "models/maps/fountain.glb";
pub const GLB_MAP_PALM_TREE: &str = "models/maps/palm_tree.glb";
pub const GLB_MAP_PARK_TREES: &str = "models/maps/suburban/park_trees.glb";

pub const GLB_LANDMARK_POLICE: &str = "models/maps/police_station.glb";
pub const GLB_LANDMARK_HOSPITAL: &str = "models/maps/hospital.glb";
pub const GLB_LANDMARK_CINEMA: &str = "models/maps/cinema.glb";
pub const GLB_LANDMARK_GAS_STATION: &str = "models/maps/gas_station.glb";
pub const GLB_LANDMARK_BANK: &str = "models/maps/bank.glb";
pub const GLB_LANDMARK_HOTEL: &str = "models/maps/hotel.glb";
pub const GLB_LANDMARK_FIRE_STATION: &str = "models/maps/fire_station.glb";
pub const GLB_LANDMARK_MALL: &str = "models/maps/shopping_mall.glb";
pub const GLB_LANDMARK_STADIUM: &str = "models/maps/stadium.glb";
pub const GLB_LANDMARK_AIRLINER: &str = "models/maps/airliner.glb";
pub const GLB_LANDMARK_ATC_TOWER: &str = "models/maps/atc_tower.glb";
pub const GLB_LANDMARK_CARGO_SHIP: &str = "models/maps/cargo_ship.glb";
pub const GLB_LANDMARK_YACHT: &str = "models/maps/yacht.glb";
pub const GLB_LANDMARK_LIFEGUARD: &str = "models/maps/lifeguard_tower.glb";
pub const GLB_LANDMARK_BARN: &str = "models/maps/barn.glb";
pub const GLB_MAP_PINE_TREE: &str = "models/maps/pine_tree.glb";

pub const GLB_PROP_TRAFFIC_LIGHT: &str = "models/props/semaforo.glb";
pub const GLB_PROP_STREET_LAMP: &str = "models/props/poste_luz.glb";
pub const GLB_PROP_HYDRANT: &str = "models/props/hydrant.glb";
pub const GLB_PROP_BUS_STOP: &str = "models/props/bus_stop.glb";
pub const GLB_PROP_BENCH: &str = "models/props/bench.glb";
pub const GLB_PROP_BARREL: &str = "models/props/barrel.glb";
pub const GLB_PROP_CONTAINER: &str = "models/props/shipping_container.glb";

#[allow(dead_code)]
pub const GLB_FULL_CITY_MAP: &str = "models/maps/city.glb";

/// Measured metadata for each modular GTA city `.glb` building so its visual mesh
/// scales cleanly onto each block's static physics collider.
#[derive(Clone, Copy)]
pub struct GlbBuildingSpec {
    pub path: &'static str,
    pub raw_w: f32,
    pub raw_h: f32,
    pub raw_d: f32,
    pub min_y: f32,
}

/// Realistic mid-poly PBR downtown skyscrapers (mintdotgg/free-3d-models CC0, minY=0.0)
pub const GLB_DOWNTOWN_BUILDINGS: [GlbBuildingSpec; 8] = [
    GlbBuildingSpec {
        path: "models/maps/skyscraper_a.glb",
        raw_w: 0.4745,
        raw_h: 1.8906,
        raw_d: 0.4805,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_b.glb",
        raw_w: 0.7561,
        raw_h: 1.8966,
        raw_d: 0.7660,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_c.glb",
        raw_w: 0.3592,
        raw_h: 1.8972,
        raw_d: 0.3164,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_d.glb",
        raw_w: 0.8283,
        raw_h: 1.9010,
        raw_d: 0.6591,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_e.glb",
        raw_w: 1.2124,
        raw_h: 1.9016,
        raw_d: 1.1225,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/downtown_highrise.glb",
        raw_w: 0.4752,
        raw_h: 1.8879,
        raw_d: 0.4580,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/seafront_apt.glb",
        raw_w: 1.0613,
        raw_h: 1.9263,
        raw_d: 1.2987,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/hotel.glb",
        raw_w: 1.4010,
        raw_h: 1.9057,
        raw_d: 1.2078,
        min_y: 0.0,
    },
];

/// Realistic mid-poly PBR suburban villas, brownstones & garages (mintdotgg/free-3d-models CC0)
pub const GLB_SUBURBAN_BUILDINGS: [GlbBuildingSpec; 4] = [
    GlbBuildingSpec {
        path: "models/maps/suburban/building_small_a.glb",
        raw_w: 1.9034,
        raw_h: 1.2570,
        raw_d: 1.7982,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/suburban/building_small_b.glb",
        raw_w: 1.4961,
        raw_h: 1.8930,
        raw_d: 1.1530,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/suburban/building_small_c.glb",
        raw_w: 1.5193,
        raw_h: 1.9068,
        raw_d: 1.6017,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/suburban/building_garage.glb",
        raw_w: 1.9047,
        raw_h: 0.9183,
        raw_d: 1.9097,
        min_y: 0.0,
    },
];

/// Realistic mid-poly PBR commercial, retail & industrial buildings (mintdotgg/free-3d-models CC0)
pub const GLB_OUTER_BUILDINGS: [GlbBuildingSpec; 4] = [
    GlbBuildingSpec {
        path: "models/maps/downtown_office.glb",
        raw_w: 1.4086,
        raw_h: 1.9026,
        raw_d: 1.5765,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/street_shop.glb",
        raw_w: 1.9029,
        raw_h: 0.6603,
        raw_d: 0.8940,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/warehouse.glb",
        raw_w: 1.9090,
        raw_h: 0.8144,
        raw_d: 1.4019,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/seafront_apt.glb",
        raw_w: 1.0613,
        raw_h: 1.9263,
        raw_d: 1.2987,
        min_y: 0.0,
    },
];

/// Tracks every unique `.glb` map, vehicle, weapon, and character handle so the ROPIUM loading
/// screen stays up until all 3D models and their textures are loaded into memory.
#[derive(Resource, Default)]
pub struct TrackedGlbAssets {
    pub ids: Vec<UntypedAssetId>,
    seen: HashSet<UntypedAssetId>,
    pub elapsed: f32,
}

impl TrackedGlbAssets {
    pub fn track_id(&mut self, id: UntypedAssetId) {
        if self.seen.insert(id) {
            self.ids.push(id);
        }
    }
}

/// Plugin that automatically attaches AnimationGraphs to any spawned .glb character
/// carrying a `GlbCharacterAnim` component and switches animations dynamically.
pub struct GlbAssetsPlugin;

impl Plugin for GlbAssetsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<TrackedGlbAssets>().add_systems(
            Update,
            (start_added_glb_animations, sync_glb_character_anim_state),
        );
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum CharAnimState {
    #[default]
    Idle,
    Walk,
    Run,
    Jump,
}

/// Attach this component to a parent entity (or child scene entity) that spawns an animated .glb.
#[derive(Component)]
pub struct GlbCharacterAnim {
    pub graph_handle: Handle<AnimationGraph>,
    pub idle_node: AnimationNodeIndex,
    pub walk_node: Option<AnimationNodeIndex>,
    pub run_node: Option<AnimationNodeIndex>,
    pub jump_node: Option<AnimationNodeIndex>,
    pub desired_state: CharAnimState,
    pub active_state: CharAnimState,
    pub player_entity: Option<Entity>,
}

fn node_for_state(cfg: &GlbCharacterAnim, state: CharAnimState) -> AnimationNodeIndex {
    match state {
        CharAnimState::Idle => cfg.idle_node,
        CharAnimState::Walk => cfg.walk_node.unwrap_or(cfg.idle_node),
        CharAnimState::Run => cfg.run_node.or(cfg.walk_node).unwrap_or(cfg.idle_node),
        CharAnimState::Jump => cfg.jump_node.or(cfg.run_node).unwrap_or(cfg.idle_node),
    }
}

fn start_added_glb_animations(
    mut commands: Commands,
    parents_q: Query<&ChildOf>,
    mut anim_cfg_q: Query<&mut GlbCharacterAnim>,
    mut new_players: Query<(Entity, &mut AnimationPlayer), Added<AnimationPlayer>>,
) {
    for (player_entity, mut player) in &mut new_players {
        let mut cursor = player_entity;
        for _ in 0..8 {
            if let Ok(mut cfg) = anim_cfg_q.get_mut(cursor) {
                commands
                    .entity(player_entity)
                    .insert(AnimationGraphHandle(cfg.graph_handle.clone()));
                let start_node = node_for_state(&cfg, cfg.desired_state);
                player.play(start_node).repeat();
                cfg.active_state = cfg.desired_state;
                cfg.player_entity = Some(player_entity);
                break;
            }
            if let Ok(child_of) = parents_q.get(cursor) {
                cursor = child_of.parent();
            } else {
                break;
            }
        }
    }
}

fn sync_glb_character_anim_state(
    mut anim_cfg_q: Query<&mut GlbCharacterAnim>,
    mut players_q: Query<&mut AnimationPlayer>,
) {
    for mut cfg in &mut anim_cfg_q {
        if cfg.desired_state == cfg.active_state {
            continue;
        }
        if let Some(player_ent) = cfg.player_entity {
            if let Ok(mut player) = players_q.get_mut(player_ent) {
                let target_node = node_for_state(&cfg, cfg.desired_state);
                player.stop_all();
                player.play(target_node).repeat();
                cfg.active_state = cfg.desired_state;
            }
        }
    }
}

/// Load a glTF/GLB default scene wrapped in `WorldAssetRoot` by relative asset path.
#[allow(dead_code)]
pub fn glb_scene_root(asset_server: &AssetServer, asset_path: &str) -> WorldAssetRoot {
    WorldAssetRoot(
        asset_server.load(GltfAssetLabel::Scene(0).from_asset(asset_path.to_string())),
    )
}

/// Load a glTF/GLB default scene and register its handle in `TrackedGlbAssets` for the loading screen.
pub fn tracked_glb_scene_root(
    asset_server: &AssetServer,
    tracker: &mut TrackedGlbAssets,
    asset_path: &str,
) -> WorldAssetRoot {
    let handle = asset_server.load(GltfAssetLabel::Scene(0).from_asset(asset_path.to_string()));
    tracker.track_id(handle.id().untyped());
    WorldAssetRoot(handle)
}

/// Build an AnimationGraph with Idle, Walk, Run/Sprint, and optional Jump clips for a `.glb` character.
pub fn build_full_character_anim_graph(
    asset_server: &AssetServer,
    graphs: &mut Assets<AnimationGraph>,
    asset_path: &str,
    idle_idx: usize,
    walk_idx: Option<usize>,
    run_idx: Option<usize>,
    jump_idx: Option<usize>,
) -> (
    Handle<AnimationGraph>,
    AnimationNodeIndex,
    Option<AnimationNodeIndex>,
    Option<AnimationNodeIndex>,
    Option<AnimationNodeIndex>,
) {
    let mut graph = AnimationGraph::new();
    let idle_clip = asset_server.load(
        GltfAssetLabel::Animation(idle_idx).from_asset(asset_path.to_string()),
    );
    let idle_node = graph.add_clip(idle_clip, 1.0, graph.root);
    let walk_node = walk_idx.map(|idx| {
        let clip = asset_server.load(
            GltfAssetLabel::Animation(idx).from_asset(asset_path.to_string()),
        );
        graph.add_clip(clip, 1.0, graph.root)
    });
    let run_node = run_idx.map(|idx| {
        let clip = asset_server.load(
            GltfAssetLabel::Animation(idx).from_asset(asset_path.to_string()),
        );
        graph.add_clip(clip, 1.0, graph.root)
    });
    let jump_node = jump_idx.map(|idx| {
        let clip = asset_server.load(
            GltfAssetLabel::Animation(idx).from_asset(asset_path.to_string()),
        );
        graph.add_clip(clip, 1.0, graph.root)
    });
    (graphs.add(graph), idle_node, walk_node, run_node, jump_node)
}

/// Helper: Spawn a full single-file `.glb` city map (`models/maps/city.glb`) with automatic static
/// trimesh colliders.
#[allow(dead_code)]
pub fn spawn_glb_city_map(
    commands: &mut Commands,
    asset_server: &AssetServer,
    asset_path: &str,
) {
    commands.spawn((
        glb_scene_root(asset_server, asset_path),
        Transform::IDENTITY,
        RigidBody::Static,
        ColliderConstructorHierarchy::new(ColliderConstructor::TrimeshFromMesh),
    ));
}
