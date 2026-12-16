use avian3d::prelude::*;
use bevy::prelude::*;

use crate::city::DynamicProp;
use crate::hero::{Hero, HeroCamera};
use crate::touch_controls::TouchInputState;

#[derive(Resource, Default)]
pub struct RopeState {
    pub active: bool,
    pub anchor: Vec3,
    pub rest_length: f32,
    pub tension: f32,
}

pub struct RopePhysicsPlugin;

impl Plugin for RopePhysicsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<RopeState>()
            .add_systems(
                FixedUpdate,
                (
                    handle_rope_grapple,
                    apply_hero_movement_and_pendulum,
                    apply_shockwave_slam,
                )
                    .chain(),
            )
            .add_systems(Update, render_energy_rope_gizmos);
    }
}

fn handle_rope_grapple(
    mut rope: ResMut<RopeState>,
    input: Res<TouchInputState>,
    spatial_query: SpatialQuery,
    hero_q: Query<(Entity, &Transform), With<Hero>>,
    cam_q: Query<&Transform, (With<HeroCamera>, Without<Hero>)>,
) {
    let Ok((hero_entity, hero_tf)) = hero_q.single() else {
        return;
    };
    let Ok(cam_tf) = cam_q.single() else {
        return;
    };

    if input.rope_held && !rope.active {
        let origin = hero_tf.translation + Vec3::Y * 1.4;
        let forward = cam_tf.forward().as_vec3();
        let aim_dir = (forward + Vec3::Y * 0.28).normalize_or_zero();
        if let Ok(dir) = Dir3::new(aim_dir) {
            let filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
            if let Some(hit) = spatial_query.cast_ray(origin, dir, 140.0, true, &filter) {
                if hit.distance > 3.5 {
                    rope.active = true;
                    rope.anchor = origin + *dir * hit.distance;
                    rope.rest_length = (hit.distance * 0.88).clamp(5.0, 120.0);
                    rope.tension = 0.0;
                }
            }
        }
    } else if !input.rope_held {
        rope.active = false;
        rope.tension = 0.0;
    }

    if rope.active && input.reel_held {
        rope.rest_length = (rope.rest_length - 0.55).max(3.5);
    }
}

fn apply_hero_movement_and_pendulum(
    time: Res<Time>,
    mut rope: ResMut<RopeState>,
    input: Res<TouchInputState>,
    spatial_query: SpatialQuery,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(Entity, &Transform, &mut LinearVelocity, &mut ExternalForce), With<Hero>>,
) {
    let dt = time.delta_secs();
    let Ok((hero_entity, hero_tf, mut vel, mut ext_force)) = hero_q.single_mut() else {
        return;
    };
    let Ok(cam) = cam_q.single() else {
        return;
    };

    ext_force.clear();

    // Ground probe via Avian SpatialQuery
    let ground_filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
    let grounded = spatial_query
        .cast_ray(
            hero_tf.translation + Vec3::Y * 0.2,
            Dir3::NEG_Y,
            1.15,
            true,
            &ground_filter,
        )
        .is_some();

    // Camera-relative planar movement vector from touch virtual stick / WASD
    let (sin_yaw, cos_yaw) = cam.yaw.sin_cos();
    let cam_forward = Vec3::new(-sin_yaw, 0.0, -cos_yaw);
    let cam_right = Vec3::new(cos_yaw, 0.0, -sin_yaw);
    let move_dir = (cam_right * input.move_axis.x + cam_forward * input.move_axis.y).normalize_or_zero();

    if grounded {
        let target_speed = if input.reel_held { 24.0 } else { 14.5 };
        let desired_vel = move_dir * target_speed;
        let horiz_vel = Vec3::new(vel.x, 0.0, vel.z);
        let accel = (desired_vel - horiz_vel) * 14.0;
        ext_force.apply_force(accel * 75.0);

        if input.jump_just_pressed {
            vel.y = 14.5;
        }
    } else {
        // Mid-air directional swing pumping
        let air_control = if rope.active { 38.0 } else { 18.0 };
        ext_force.apply_force(move_dir * air_control * 75.0);

        if input.jump_just_pressed && rope.active {
            // Release jump boost off the rope
            rope.active = false;
            vel.y = vel.y.max(0.0) + 12.0;
            vel.0 += cam_forward * 9.0;
        }
    }

    // Realistic inextensible pendulum + spring-damper rope physics
    if rope.active {
        let hero_hand = hero_tf.translation + Vec3::Y * 1.3;
        let to_anchor = rope.anchor - hero_hand;
        let dist = to_anchor.length();
        if dist > 0.01 {
            let dir = to_anchor / dist;
            if dist > rope.rest_length {
                let stretch = dist - rope.rest_length;
                let radial_speed = vel.0.dot(dir);
                let spring_k = 95.0;
                let damper_c = 12.0;
                let force_mag = (stretch * spring_k - radial_speed * damper_c).max(0.0);
                rope.tension = (force_mag / 600.0).clamp(0.0, 1.0);
                ext_force.apply_force(dir * force_mag * 75.0);

                // Remove outward radial velocity when taut so the arc feels crisp
                if radial_speed < 0.0 {
                    vel.0 -= dir * radial_speed * 0.78;
                }
            } else {
                rope.tension = 0.1;
            }

            if input.reel_held {
                ext_force.apply_force(dir * 52.0 * 75.0);
            }
        }
    }

    // Subtle aerodynamic drag
    let drag = -vel.0 * vel.0.length() * 0.004 * dt;
    vel.0 += drag;
}

fn apply_shockwave_slam(
    input: Res<TouchInputState>,
    mut hero_q: Query<(&Transform, &mut LinearVelocity), With<Hero>>,
    mut props_q: Query<(&Transform, &mut LinearVelocity), (With<DynamicProp>, Without<Hero>)>,
) {
    if !input.slam_just_pressed {
        return;
    }
    let Ok((hero_tf, mut hero_vel)) = hero_q.single_mut() else {
        return;
    };
    hero_vel.y = hero_vel.y.min(-18.0);

    for (prop_tf, mut prop_vel) in &mut props_q {
        let offset = prop_tf.translation - hero_tf.translation;
        let dist = offset.length();
        if dist < 16.0 && dist > 0.1 {
            let falloff = 1.0 - (dist / 16.0);
            let impulse = (offset.normalize() + Vec3::Y * 0.85).normalize() * (28.0 * falloff);
            prop_vel.0 += impulse;
        }
    }
}

fn render_energy_rope_gizmos(
    rope: Res<RopeState>,
    hero_q: Query<&Transform, With<Hero>>,
    mut gizmos: Gizmos,
) {
    if !rope.active {
        return;
    }
    if let Ok(hero_tf) = hero_q.single() {
        let start = hero_tf.translation + Vec3::Y * 1.35;
        let color = Color::srgb(0.96, 0.68, 0.14);
        gizmos.line(start, rope.anchor, color);
        gizmos.sphere(Isometry3d::from_translation(rope.anchor), 0.45, color);
    }
}
