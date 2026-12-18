use avian3d::prelude::*;
use bevy::asset::UntypedAssetId;
use bevy::prelude::*;
use std::collections::HashSet;

/// Standard drop-in `.glb` asset paths relative to `bevy-rope-hero/assets/`.
/// Replace any file at these exact paths to swap models in both Android APK and GitHub Pages.
pub const GLB_CAR_SEDAN: &str = "models/cars/sedan.glb";
pub const GLB_CAR_TAXI: &str = "models/cars/taxi.glb";
pub const GLB_CAR_POLICE: &str = "models/cars/police.glb";
pub const GLB_CAR_SUPERCAR: &str = "models/cars/supercar.glb";
pub const GLB_CAR_BIKE: &str = "models/cars/bike.glb";
pub const GLB_CAR_HELICOPTER: &str = "models/cars/helicopter.glb";
pub const GLB_CAR_TANK: &str = "models/cars/tank.glb";

#[allow(dead_code)]
pub const GLB_CHAR_HERO: &str = "models/characters/hero.glb";
pub const GLB_CHAR_NPC: &str = "models/characters/npc.glb";
pub const GLB_CHAR_GUARD: &str = "models/characters/guard.glb";

pub const GLB_MAP_FOUNTAIN: &str = "models/maps/fountain.glb";
pub const GLB_MAP_PALM_TREE: &str = "models/maps/palm_tree.glb";
pub const GLB_MAP_PARK_TREES: &str = "models/maps/suburban/park_trees.glb";

pub const GLB_LANDMARK_POLICE: &str = "models/maps/police_station.glb";
pub const GLB_LANDMARK_HOSPITAL: &str = "models/maps/hospital.glb";
pub const GLB_LANDMARK_CINEMA: &str = "models/maps/cinema.glb";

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

/// Inner-downtown skyscrapers (Kenney CC0 + Retro Town CC0)
pub const GLB_DOWNTOWN_BUILDINGS: [GlbBuildingSpec; 7] = [
    GlbBuildingSpec {
        path: "models/maps/skyscraper_a.glb",
        raw_w: 1.36,
        raw_h: 2.88,
        raw_d: 1.36,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_b.glb",
        raw_w: 1.36,
        raw_h: 4.48,
        raw_d: 1.36,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_c.glb",
        raw_w: 1.28,
        raw_h: 4.08,
        raw_d: 1.39,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_d.glb",
        raw_w: 1.28,
        raw_h: 5.47,
        raw_d: 1.39,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/skyscraper_e.glb",
        raw_w: 1.29,
        raw_h: 4.08,
        raw_d: 1.24,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/downtown_highrise.glb",
        raw_w: 20.0,
        raw_h: 33.16,
        raw_d: 26.87,
        min_y: -0.3,
    },
    GlbBuildingSpec {
        path: "models/maps/seafront_apt.glb",
        raw_w: 20.0,
        raw_h: 34.39,
        raw_d: 26.0,
        min_y: -0.3,
    },
];

/// Mid-ring suburban & commercial buildings (Kenney City Builder CC0)
pub const GLB_SUBURBAN_BUILDINGS: [GlbBuildingSpec; 4] = [
    GlbBuildingSpec {
        path: "models/maps/suburban/building_small_a.glb",
        raw_w: 1.0,
        raw_h: 0.95,
        raw_d: 1.0,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/suburban/building_small_b.glb",
        raw_w: 1.0,
        raw_h: 1.626,
        raw_d: 1.0,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/suburban/building_small_c.glb",
        raw_w: 1.0,
        raw_h: 1.75,
        raw_d: 1.0,
        min_y: 0.0,
    },
    GlbBuildingSpec {
        path: "models/maps/suburban/building_garage.glb",
        raw_w: 1.0,
        raw_h: 0.55,
        raw_d: 1.0,
        min_y: 0.0,
    },
];

/// Outer commercial & industrial GTA district buildings (Retro Town CC0)
pub const GLB_OUTER_BUILDINGS: [GlbBuildingSpec; 4] = [
    GlbBuildingSpec {
        path: "models/maps/downtown_office.glb",
        raw_w: 18.0,
        raw_h: 12.5,
        raw_d: 23.11,
        min_y: -0.3,
    },
    GlbBuildingSpec {
        path: "models/maps/street_shop.glb",
        raw_w: 14.0,
        raw_h: 7.5,
        raw_d: 18.0,
        min_y: -0.3,
    },
    GlbBuildingSpec {
        path: "models/maps/warehouse.glb",
        raw_w: 30.0,
        raw_h: 10.52,
        raw_d: 36.0,
        min_y: -0.3,
    },
    GlbBuildingSpec {
        path: "models/maps/seafront_apt.glb",
        raw_w: 20.0,
        raw_h: 34.39,
        raw_d: 26.0,
        min_y: -0.3,
    },
];

/// Tracks every unique `.glb` map, vehicle, and character handle so the ROPIUM loading screen
/// stays up until all 3D models and their textures are loaded into memory.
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
/// carrying a `GlbCharacterAnim` component and tracks `.glb` load readiness.
pub struct GlbAssetsPlugin;

impl Plugin for GlbAssetsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<TrackedGlbAssets>()
            .add_systems(Update, start_added_glb_animations);
    }
}

/// Attach this component to a parent entity (or child scene entity) that spawns an animated .glb.
#[derive(Component)]
pub struct GlbCharacterAnim {
    pub graph_handle: Handle<AnimationGraph>,
    pub idle_node: AnimationNodeIndex,
    #[allow(dead_code)]
    pub run_node: Option<AnimationNodeIndex>,
    #[allow(dead_code)]
    pub swing_node: Option<AnimationNodeIndex>,
}

fn start_added_glb_animations(
    mut commands: Commands,
    parents_q: Query<&ChildOf>,
    anim_cfg_q: Query<&GlbCharacterAnim>,
    mut new_players: Query<(Entity, &mut AnimationPlayer), Added<AnimationPlayer>>,
) {
    for (player_entity, mut player) in &mut new_players {
        let mut cursor = player_entity;
        for _ in 0..8 {
            if let Ok(cfg) = anim_cfg_q.get(cursor) {
                commands
                    .entity(player_entity)
                    .insert(AnimationGraphHandle(cfg.graph_handle.clone()));
                player.play(cfg.idle_node).repeat();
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

/// Build an AnimationGraph with one looping default clip (and optional sprint clip) for a `.glb` character.
pub fn build_character_anim_graph(
    asset_server: &AssetServer,
    graphs: &mut Assets<AnimationGraph>,
    asset_path: &str,
    default_clip_index: usize,
    sprint_clip_index: Option<usize>,
) -> (Handle<AnimationGraph>, AnimationNodeIndex, Option<AnimationNodeIndex>) {
    let mut graph = AnimationGraph::new();
    let default_clip = asset_server.load(
        GltfAssetLabel::Animation(default_clip_index).from_asset(asset_path.to_string()),
    );
    let idle_node = graph.add_clip(default_clip, 1.0, graph.root);
    let run_node = sprint_clip_index.map(|idx| {
        let clip = asset_server.load(
            GltfAssetLabel::Animation(idx).from_asset(asset_path.to_string()),
        );
        graph.add_clip(clip, 1.0, graph.root)
    });
    (graphs.add(graph), idle_node, run_node)
}

/// Helper: Spawn a full single-file `.glb` city map (`models/maps/city.glb`) with automatic static
/// trimesh colliders so the hero, cars, and rope grapple rays interact with every building and road.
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

/// Helper: Spawn a standalone `.glb` car or police car with lightweight box physics.
#[allow(dead_code)]
pub fn spawn_glb_car(
    commands: &mut Commands,
    asset_server: &AssetServer,
    asset_path: &str,
    pos: Vec3,
    rot: Quat,
) -> Entity {
    let scene_root = glb_scene_root(asset_server, asset_path);
    commands
        .spawn((
            Transform::from_translation(pos).with_rotation(rot),
            Visibility::default(),
            RigidBody::Dynamic,
            Collider::cuboid(2.1, 1.1, 4.3),
            Mass(1200.0),
            Friction::new(0.45),
            Restitution::new(0.25),
        ))
        .with_children(|parent| {
            parent.spawn((
                scene_root,
                Transform::from_xyz(0.0, -0.58, 0.0).with_scale(Vec3::new(1.42, 1.35, 1.54)),
            ));
        })
        .id()
}

/// Helper: Attach a custom animated `.glb` character (`models/characters/hero.glb`) to the Hero entity.
#[allow(dead_code)]
pub fn attach_glb_character_to_hero(
    commands: &mut Commands,
    hero_entity: Entity,
    asset_server: &AssetServer,
    graphs: &mut Assets<AnimationGraph>,
    asset_path: &str,
    idle_index: usize,
    run_index: Option<usize>,
    swing_index: Option<usize>,
) {
    let mut graph = AnimationGraph::new();
    let idle_clip = asset_server.load(
        GltfAssetLabel::Animation(idle_index).from_asset(asset_path.to_string()),
    );
    let idle_node = graph.add_clip(idle_clip, 1.0, graph.root);

    let run_node = run_index.map(|idx| {
        let clip = asset_server.load(
            GltfAssetLabel::Animation(idx).from_asset(asset_path.to_string()),
        );
        graph.add_clip(clip, 1.0, graph.root)
    });

    let swing_node = swing_index.map(|idx| {
        let clip = asset_server.load(
            GltfAssetLabel::Animation(idx).from_asset(asset_path.to_string()),
        );
        graph.add_clip(clip, 1.0, graph.root)
    });

    let graph_handle = graphs.add(graph);
    let scene_root = glb_scene_root(asset_server, asset_path);

    commands.entity(hero_entity).with_children(|parent| {
        parent.spawn((
            scene_root,
            Transform::from_xyz(0.0, -0.95, 0.0).with_scale(Vec3::splat(2.55)),
            GlbCharacterAnim {
                graph_handle,
                idle_node,
                run_node,
                swing_node,
            },
        ));
    });
}
