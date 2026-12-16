use avian3d::prelude::*;
use bevy::prelude::*;

/// Plugin that automatically attaches AnimationGraphs to any spawned .glb character
/// carrying a `GlbCharacterAnim` component.
pub struct GlbAssetsPlugin;

impl Plugin for GlbAssetsPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, start_added_glb_animations);
    }
}

/// Attach this component to a parent entity (or child scene entity) that spawns an animated .glb.
#[allow(dead_code)]
#[derive(Component)]
pub struct GlbCharacterAnim {
    pub graph_handle: Handle<AnimationGraph>,
    pub idle_node: AnimationNodeIndex,
    pub run_node: Option<AnimationNodeIndex>,
    pub swing_node: Option<AnimationNodeIndex>,
}

fn start_added_glb_animations(
    mut commands: Commands,
    parents_q: Query<&ChildOf>,
    anim_cfg_q: Query<&GlbCharacterAnim>,
    mut new_players: Query<(Entity, &mut AnimationPlayer), Added<AnimationPlayer>>,
) {
    for (player_entity, mut player) in &mut new_players {
        // Walk up the hierarchy to find the nearest GlbCharacterAnim config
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

/// Helper: Spawn a full .glb city map with automatic static trimesh colliders so
/// the hero, cars, and rope grapple rays interact with every building and road.
#[allow(dead_code)]
pub fn spawn_glb_city_map(
    commands: &mut Commands,
    asset_server: &AssetServer,
    asset_path: &str,
) {
    commands.spawn((
        WorldAssetRoot(
            asset_server.load(GltfAssetLabel::Scene(0).from_asset(asset_path.to_string())),
        ),
        Transform::IDENTITY,
        RigidBody::Static,
        ColliderConstructorHierarchy::new(ColliderConstructor::TrimeshFromMesh),
    ));
}

/// Helper: Spawn a .glb car or police car with lightweight box physics.
#[allow(dead_code)]
pub fn spawn_glb_car(
    commands: &mut Commands,
    asset_server: &AssetServer,
    asset_path: &str,
    pos: Vec3,
    rot: Quat,
) -> Entity {
    let scene = asset_server.load(GltfAssetLabel::Scene(0).from_asset(asset_path.to_string()));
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
                WorldAssetRoot(scene),
                Transform::from_xyz(0.0, -0.55, 0.0),
            ));
        })
        .id()
}

/// Helper: Build an AnimationGraph from glTF animation indices (e.g. 0 = Idle, 1 = Run, 2 = Swing)
/// and attach a .glb character mesh to a Hero entity.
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
    let scene = asset_server.load(GltfAssetLabel::Scene(0).from_asset(asset_path.to_string()));

    commands.entity(hero_entity).with_children(|parent| {
        parent.spawn((
            WorldAssetRoot(scene),
            Transform::from_xyz(0.0, -0.95, 0.0),
            GlbCharacterAnim {
                graph_handle,
                idle_node,
                run_node,
                swing_node,
            },
        ));
    });
}
