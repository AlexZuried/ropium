use avian3d::prelude::Position;
use bevy::prelude::*;

use crate::hero::{Hero, HeroCamera};

/// Distance from the current GPU origin before floating-origin rebasing triggers (meters).
pub const FLOATING_ORIGIN_REBASE_DISTANCE: f32 = 2_048.0;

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
    }
}
