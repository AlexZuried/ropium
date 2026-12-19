//! Grid-snapped, data-oriented construction primitives for the sandbox world.
//!
//! UI/input code submits requests to `BuildQueue`; this module owns validation and
//! entity creation so touch controls never need to know about rendering or physics.
use avian3d::prelude::*;
use bevy::prelude::*;

use crate::hero::Hero;
use crate::touch_controls::TouchInputState;

pub const BUILD_GRID: f32 = 2.0;
pub const BUILD_LIMIT: f32 = 12_000.0;
const MAX_PLACEMENTS_PER_FRAME: usize = 8;
const MAX_PENDING_PLACEMENTS: usize = 256;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BuildPiece {
    Stone,
    Wood,
    Glass,
}

impl BuildPiece {
    fn color(self) -> Color {
        match self {
            Self::Stone => Color::srgb(0.48, 0.51, 0.54),
            Self::Wood => Color::srgb(0.48, 0.27, 0.13),
            Self::Glass => Color::srgba(0.27, 0.72, 0.88, 0.58),
        }
    }

    fn material(self) -> StandardMaterial {
        StandardMaterial {
            base_color: self.color(),
            perceptual_roughness: if self == Self::Glass { 0.12 } else { 0.82 },
            alpha_mode: if self == Self::Glass {
                AlphaMode::Blend
            } else {
                AlphaMode::Opaque
            },
            ..default()
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct BuildRequest {
    pub position: Vec3,
    pub piece: BuildPiece,
}

/// Input/UI boundary. Requests are consumed in small batches to avoid mobile frame spikes.
#[derive(Resource, Default)]
pub struct BuildQueue(Vec<BuildRequest>);

impl BuildQueue {
    /// Returns `false` when the bounded queue is full instead of growing without limit.
    pub fn enqueue(&mut self, request: BuildRequest) -> bool {
        if self.0.len() >= MAX_PENDING_PLACEMENTS {
            return false;
        }
        self.0.push(request);
        true
    }

    pub fn pending(&self) -> usize {
        self.0.len()
    }
}

#[derive(Component, Debug, Clone, Copy)]
pub struct PlacedBuildPiece {
    pub kind: BuildPiece,
}

#[derive(Resource)]
struct ConstructionAssets {
    cube: Handle<Mesh>,
    materials: [Handle<StandardMaterial>; 3],
}

pub struct ConstructionPlugin;

impl Plugin for ConstructionPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<BuildQueue>()
            .add_systems(Startup, create_construction_assets)
            .add_systems(Update, (queue_player_build, process_build_queue).chain());
    }
}

fn create_construction_assets(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    commands.insert_resource(ConstructionAssets {
        cube: meshes.add(Cuboid::new(BUILD_GRID, BUILD_GRID, BUILD_GRID)),
        materials: [
            materials.add(BuildPiece::Stone.material()),
            materials.add(BuildPiece::Wood.material()),
            materials.add(BuildPiece::Glass.material()),
        ],
    });
}

/// Snaps each coordinate to the build grid; exposed so previews and placement share the rule.
pub fn snap_build_position(position: Vec3) -> Vec3 {
    (position / BUILD_GRID).round() * BUILD_GRID
}

fn valid_build_position(position: Vec3) -> bool {
    position.is_finite()
        && position.x.abs() <= BUILD_LIMIT
        && position.z.abs() <= BUILD_LIMIT
        && position.y >= -BUILD_LIMIT
        && position.y <= BUILD_LIMIT
}

fn queue_player_build(
    mut input: ResMut<TouchInputState>,
    mut queue: ResMut<BuildQueue>,
    hero: Query<&Transform, With<Hero>>,
) {
    if !input.build_queued {
        return;
    }
    input.build_queued = false;
    if !input.build_mode {
        return;
    }
    let Ok(transform) = hero.single() else { return };
    let forward = transform.rotation * Vec3::NEG_Z;
    let target = transform.translation + forward * (BUILD_GRID * 2.0);
    let position = snap_build_position(Vec3::new(target.x, BUILD_GRID * 0.5, target.z));
    let _accepted = queue.enqueue(BuildRequest {
        position,
        piece: BuildPiece::Stone,
    });
}

fn process_build_queue(
    mut commands: Commands,
    mut queue: ResMut<BuildQueue>,
    placed: Query<&Transform, With<PlacedBuildPiece>>,
    assets: Option<Res<ConstructionAssets>>,
) {
    let Some(assets) = assets else { return };
    let count = queue.0.len().min(MAX_PLACEMENTS_PER_FRAME);
    if count == 0 {
        return;
    }

    // Commands are deferred; track this batch too so duplicate queued requests cannot overlap.
    let mut accepted = Vec::with_capacity(count);
    for request in queue.0.drain(..count) {
        let position = snap_build_position(request.position);
        if !valid_build_position(position)
            || placed.iter().any(|transform| {
                (transform.translation - position).abs().max_element() < BUILD_GRID * 0.95
            })
            || accepted.iter().any(|other: &Vec3| *other == position)
        {
            continue;
        }

        accepted.push(position);
        let material = match request.piece {
            BuildPiece::Stone => assets.materials[0].clone(),
            BuildPiece::Wood => assets.materials[1].clone(),
            BuildPiece::Glass => assets.materials[2].clone(),
        };
        commands.spawn((
            PlacedBuildPiece { kind: request.piece },
            Mesh3d(assets.cube.clone()),
            MeshMaterial3d(material),
            Transform::from_translation(position),
            RigidBody::Static,
            Collider::cuboid(BUILD_GRID * 0.5, BUILD_GRID * 0.5, BUILD_GRID * 0.5),
        ));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snaps_to_two_meter_grid() {
        assert_eq!(snap_build_position(Vec3::new(1.1, 2.9, -3.2)), Vec3::new(2.0, 2.0, -4.0));
    }

    #[test]
    fn rejects_non_finite_and_out_of_world_positions() {
        assert!(!valid_build_position(Vec3::new(f32::NAN, 0.0, 0.0)));
        assert!(!valid_build_position(Vec3::new(BUILD_LIMIT + 2.0, 0.0, 0.0)));
        assert!(valid_build_position(Vec3::ZERO));
    }
}
