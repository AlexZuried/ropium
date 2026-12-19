use avian3d::prelude::Position;
use bevy::prelude::*;

use crate::hero::{Hero, HeroCamera};
use crate::world_map::RegionId;

/// Distance from the current GPU origin before floating-origin rebasing triggers (meters).
pub const FLOATING_ORIGIN_REBASE_DISTANCE: f32 = 2_048.0;
/// Radius in which city traffic and NPC behavior run at full fidelity.
pub const ACTIVE_SIMULATION_RADIUS_M: f32 = 1_800.0;

/// Tracks cumulative render-space offset so 24 km global coordinates remain precise on 32-bit GPUs.
#[derive(Resource, Default, Debug, Clone, Copy)]
pub struct FloatingOrigin {
    pub offset: Vec3,
    pub rebase_count: u32,
}

impl FloatingOrigin {
    /// Converts a local GPU-space `(x, z)` coordinate into true global world coordinates.
    #[inline]
    pub fn to_global_xz(&self, local_x: f32, local_z: f32) -> (f32, f32) {
        (local_x + self.offset.x, local_z + self.offset.z)
    }
}

/// Marks a streamed regional chunk (either detailed composite group or distant HLOD proxy).
#[derive(Component, Debug, Clone, Copy)]
pub struct WorldChunk {
    pub center: Vec2,
    pub stream_radius: f32,
    pub is_lod: bool,
    pub detailed: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum RegionLifecycleState {
    #[default]
    Unloaded,
    Loading,
    Active,
    Unloading,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RegionStreamRecord {
    pub id: RegionId,
    pub state: RegionLifecycleState,
    pub resident_meshes: u32,
    pub resident_colliders: u32,
}

/// Runtime region ownership registry. Records describe streamed ECS/physics payloads,
/// not the authoritative surface-query data, which remains available while unloaded.
#[derive(Resource, Default)]
pub struct RegionStreamingRegistry {
    pub records: Vec<RegionStreamRecord>,
    pub transition_count: u64,
}

pub fn next_region_lifecycle_state(
    current: RegionLifecycleState,
    distance_m: f32,
    load_radius_m: f32,
    unload_radius_m: f32,
) -> Option<RegionLifecycleState> {
    match current {
        RegionLifecycleState::Unloaded if distance_m <= load_radius_m => {
            Some(RegionLifecycleState::Loading)
        }
        RegionLifecycleState::Loading if distance_m <= unload_radius_m => {
            Some(RegionLifecycleState::Active)
        }
        RegionLifecycleState::Loading => Some(RegionLifecycleState::Unloaded),
        RegionLifecycleState::Active if distance_m > unload_radius_m => {
            Some(RegionLifecycleState::Unloading)
        }
        RegionLifecycleState::Unloading if distance_m <= unload_radius_m => {
            Some(RegionLifecycleState::Active)
        }
        RegionLifecycleState::Unloading => Some(RegionLifecycleState::Unloaded),
        RegionLifecycleState::Unloaded | RegionLifecycleState::Active => None,
    }
}

impl RegionStreamingRegistry {
    pub fn state(&self, id: RegionId) -> RegionLifecycleState {
        self.records
            .iter()
            .find(|record| record.id == id)
            .map_or(RegionLifecycleState::Unloaded, |record| record.state)
    }

    pub fn transition(&mut self, id: RegionId, state: RegionLifecycleState) {
        if let Some(record) = self.records.iter_mut().find(|record| record.id == id) {
            if record.state != state {
                record.state = state;
                self.transition_count = self.transition_count.saturating_add(1);
            }
        } else {
            self.records.push(RegionStreamRecord {
                id,
                state,
                resident_meshes: 0,
                resident_colliders: 0,
            });
            self.transition_count = self.transition_count.saturating_add(1);
        }
    }

    pub fn set_resident_counts(&mut self, id: RegionId, meshes: u32, colliders: u32) {
        if let Some(record) = self.records.iter_mut().find(|record| record.id == id) {
            record.resident_meshes = meshes;
            record.resident_colliders = colliders;
        }
    }
}

/// Bounded counters suitable for native/WASM diagnostics. Memory bytes are intentionally
/// omitted until the target backend exposes a comparable measurement.
#[derive(Resource, Default, Debug, Clone, Copy, PartialEq, Eq)]
pub struct WorldStreamingMetrics {
    pub active_regions: u32,
    pub resident_region_meshes: u32,
    pub resident_region_colliders: u32,
    pub visible_detail_chunks: u32,
    pub visible_lod_chunks: u32,
    pub transition_count: u64,
}

/// Periodic timer throttling chunk visibility updates to reduce CPU churn on mobile.
#[derive(Resource)]
pub struct ChunkStreamTimer(pub Timer);

impl Default for ChunkStreamTimer {
    fn default() -> Self {
        Self(Timer::from_seconds(0.3, TimerMode::Repeating))
    }
}

pub struct WorldStreamingPlugin;

impl Plugin for WorldStreamingPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<FloatingOrigin>()
            .init_resource::<ChunkStreamTimer>()
            .init_resource::<RegionStreamingRegistry>()
            .init_resource::<WorldStreamingMetrics>()
            .add_systems(Update, (rebase_floating_origin, update_world_chunks));
    }
}

/// Shifts root world entities back toward `(0, 0, 0)` whenever the Hero drifts beyond
/// `FLOATING_ORIGIN_REBASE_DISTANCE`, keeping shadows, physics, and vertex buffers crisp.
pub fn rebase_floating_origin(
    mut origin: ResMut<FloatingOrigin>,
    mut hero_mut_q: Query<(&mut Transform, Option<&mut Position>), With<Hero>>,
    mut cam_q: Query<&mut Transform, (With<HeroCamera>, Without<Hero>, Without<Node>)>,
    mut world_q: Query<
        (&mut Transform, Option<&mut Position>),
        (
            Without<Hero>,
            Without<HeroCamera>,
            Without<Node>,
            Without<ChildOf>,
            Without<DirectionalLight>,
        ),
    >,
    mut child_body_pos_q: Query<
        &mut Position,
        (
            With<ChildOf>,
            With<avian3d::prelude::RigidBody>,
            Without<Hero>,
            Without<HeroCamera>,
        ),
    >,
) {
    let Ok((mut hero_tf, hero_pos_opt)) = hero_mut_q.single_mut() else {
        return;
    };
    let hx = hero_tf.translation.x;
    let hz = hero_tf.translation.z;
    if Vec2::new(hx, hz).length() <= FLOATING_ORIGIN_REBASE_DISTANCE {
        return;
    }

    let snap_x = (hx / 256.0).round() * 256.0;
    let snap_z = (hz / 256.0).round() * 256.0;
    let delta = Vec3::new(snap_x, 0.0, snap_z);

    origin.offset += delta;
    origin.rebase_count = origin.rebase_count.saturating_add(1);

    hero_tf.translation -= delta;
    if let Some(mut pos) = hero_pos_opt {
        pos.0 -= delta;
    }
    if let Ok(mut cam_tf) = cam_q.single_mut() {
        cam_tf.translation -= delta;
    }
    for (mut tf, pos_opt) in &mut world_q {
        tf.translation -= delta;
        if let Some(mut pos) = pos_opt {
            pos.0 -= delta;
        }
    }
    for mut pos in &mut child_body_pos_q {
        pos.0 -= delta;
    }
}

/// Toggles regional detail vs. HLOD silhouette visibility with hysteresis as the player roams.
pub fn update_world_chunks(
    time: Res<Time>,
    mut timer: ResMut<ChunkStreamTimer>,
    origin: Res<FloatingOrigin>,
    registry: Res<RegionStreamingRegistry>,
    mut metrics: ResMut<WorldStreamingMetrics>,
    hero_q: Query<&Transform, With<Hero>>,
    mut chunks_q: Query<(&mut WorldChunk, &mut Visibility)>,
) {
    if !timer.0.tick(time.delta()).just_finished() {
        return;
    }
    let Ok(hero_tf) = hero_q.single() else {
        return;
    };
    let (gx, gz) = origin.to_global_xz(hero_tf.translation.x, hero_tf.translation.z);
    let hero_global = Vec2::new(gx, gz);

    let mut visible_detail_chunks = 0;
    let mut visible_lod_chunks = 0;
    for (mut chunk, mut vis) in &mut chunks_q {
        let dist = hero_global.distance(chunk.center);
        let enter_r = chunk.stream_radius;
        let exit_r = chunk.stream_radius * 1.14;
        if chunk.detailed {
            if dist > exit_r {
                chunk.detailed = false;
            }
        } else if dist <= enter_r {
            chunk.detailed = true;
        }

        let should_show = if chunk.is_lod {
            !chunk.detailed
        } else {
            chunk.detailed
        };
        let target = if should_show {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        if *vis != target {
            *vis = target;
        }
        if *vis == Visibility::Visible {
            if chunk.is_lod {
                visible_lod_chunks += 1;
            } else {
                visible_detail_chunks += 1;
            }
        }
    }

    metrics.active_regions = registry
        .records
        .iter()
        .filter(|record| record.state == RegionLifecycleState::Active)
        .count() as u32;
    metrics.resident_region_meshes = registry.records.iter().map(|r| r.resident_meshes).sum();
    metrics.resident_region_colliders = registry.records.iter().map(|r| r.resident_colliders).sum();
    metrics.visible_detail_chunks = visible_detail_chunks;
    metrics.visible_lod_chunks = visible_lod_chunks;
    metrics.transition_count = registry.transition_count;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn region_lifecycle_uses_separate_enter_exit_radii_to_prevent_churn() {
        let load = 2_200.0;
        let unload = 2_800.0;
        assert_eq!(
            next_region_lifecycle_state(RegionLifecycleState::Unloaded, load, load, unload),
            Some(RegionLifecycleState::Loading)
        );
        assert_eq!(
            next_region_lifecycle_state(RegionLifecycleState::Unloaded, load + 1.0, load, unload),
            None
        );
        assert_eq!(
            next_region_lifecycle_state(RegionLifecycleState::Active, unload, load, unload),
            None
        );
        assert_eq!(
            next_region_lifecycle_state(RegionLifecycleState::Active, unload + 1.0, load, unload),
            Some(RegionLifecycleState::Unloading)
        );
        assert_eq!(
            next_region_lifecycle_state(RegionLifecycleState::Unloading, unload, load, unload),
            Some(RegionLifecycleState::Active)
        );
        assert_eq!(
            next_region_lifecycle_state(RegionLifecycleState::Unloading, unload + 1.0, load, unload),
            Some(RegionLifecycleState::Unloaded)
        );
    }

    #[test]
    fn streaming_registry_tracks_separate_redrock_tile_lifecycles() {
        let coast = RegionId::RedrockCoastalFoothills;
        let dunes = RegionId::RedrockDuneTest;
        let mut registry = RegionStreamingRegistry::default();

        registry.transition(coast, RegionLifecycleState::Loading);
        registry.transition(dunes, RegionLifecycleState::Loading);
        registry.transition(dunes, RegionLifecycleState::Active);

        assert_eq!(registry.state(coast), RegionLifecycleState::Loading);
        assert_eq!(registry.state(dunes), RegionLifecycleState::Active);
        assert_eq!(registry.transition_count, 3);
    }

    #[test]
    fn streaming_registry_tracks_lifecycle_counts_and_avoids_duplicate_transitions() {
        let id = RegionId::RedrockCoastalFoothills;
        let mut registry = RegionStreamingRegistry::default();
        assert_eq!(registry.state(id), RegionLifecycleState::Unloaded);

        registry.transition(id, RegionLifecycleState::Loading);
        registry.transition(id, RegionLifecycleState::Active);
        registry.set_resident_counts(id, 3, 1);
        registry.transition(id, RegionLifecycleState::Active);

        assert_eq!(registry.state(id), RegionLifecycleState::Active);
        assert_eq!(registry.transition_count, 2);
        assert_eq!(registry.records[0].resident_meshes, 3);
        assert_eq!(registry.records[0].resident_colliders, 1);

        registry.transition(id, RegionLifecycleState::Unloading);
        registry.set_resident_counts(id, 0, 0);
        registry.transition(id, RegionLifecycleState::Unloaded);
        assert_eq!(registry.state(id), RegionLifecycleState::Unloaded);
        assert_eq!(registry.transition_count, 4);
        assert_eq!(registry.records[0].resident_meshes, 0);
        assert_eq!(registry.records[0].resident_colliders, 0);
    }
}
