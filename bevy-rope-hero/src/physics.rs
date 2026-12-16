use avian3d::prelude::*;
use bevy::prelude::*;

use crate::city::{DynamicProp, TrafficCar};
use crate::hero::{Hero, HeroCamera};
use crate::touch_controls::TouchInputState;

#[derive(Resource, Default)]
pub struct RopeState {
    pub active: bool,
    pub anchor: Vec3,
    pub rest_length: f32,
    pub tension: f32,
    pub candidate_hit: Option<Vec3>,
    pub slam_pending_impact: bool,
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

fn find_cone_grapple_hit(
    spatial_query: &SpatialQuery,
    origin: Vec3,
    cam_tf: &Transform,
    filter: &SpatialQueryFilter,
) -> Option<(Vec3, f32)> {
    let base_fwd = cam_tf.forward().as_vec3();
    let right = cam_tf.right().as_vec3();
    let up = Vec3::Y;

    let probes = [
        (0.0_f32, 0.22_f32),
        (0.0, 0.36),
        (0.18, 0.25),
        (-0.18, 0.25),
        (0.35, 0.32),
        (-0.35, 0.32),
    ];

    for (rx, ry) in probes {
        let aim = (base_fwd + right * rx + up * ry).normalize_or_zero();
        if let Ok(dir) = Dir3::new(aim) {
            if let Some(hit) = spatial_query.cast_ray(origin, dir, 165.0, true, filter) {
                if hit.distance > 3.5 {
                    return Some((origin + *dir * hit.distance, hit.distance));
                }
            }
        }
    }
    None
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

    let origin = hero_tf.translation + Vec3::Y * 1.45;
    let filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
    let hit = find_cone_grapple_hit(&spatial_query, origin, cam_tf, &filter);
    rope.candidate_hit = hit.map(|(pt, _)| pt);

    if input.rope_held && !rope.active {
        if let Some((pt, dist)) = hit {
            rope.active = true;
            rope.anchor = pt;
            rope.rest_length = (dist * 0.86).clamp(5.5, 130.0);
            rope.tension = 0.25;
        }
    } else if !input.rope_held {
        rope.active = false;
        rope.tension = 0.0;
    }

    if rope.active && input.reel_held {
        rope.rest_length = (rope.rest_length - 0.65).max(3.5);
    }
}

fn apply_hero_movement_and_pendulum(
    time: Res<Time>,
    mut rope: ResMut<RopeState>,
    input: Res<TouchInputState>,
    spatial_query: SpatialQuery,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(Entity, &Transform, &mut LinearVelocity), With<Hero>>,
) {
    let dt = time.delta_secs();
    let Ok((hero_entity, hero_tf, mut vel)) = hero_q.single_mut() else {
        return;
    };
    let Ok(cam) = cam_q.single() else {
        return;
    };

    let ground_filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
    let grounded = spatial_query
        .cast_ray(
            hero_tf.translation + Vec3::Y * 0.25,
            Dir3::NEG_Y,
            1.2,
            true,
            &ground_filter,
        )
        .is_some();

    let (sin_yaw, cos_yaw) = cam.yaw.sin_cos();
    let cam_forward = Vec3::new(-sin_yaw, 0.0, -cos_yaw);
    let cam_right = Vec3::new(cos_yaw, 0.0, -sin_yaw);
    let move_dir = (cam_right * input.move_axis.x + cam_forward * input.move_axis.y).normalize_or_zero();

    if grounded {
        let target_speed = if input.reel_held { 25.0 } else { 15.0 };
        let desired_vel = move_dir * target_speed;
        let horiz_vel = Vec3::new(vel.x, 0.0, vel.z);
        let accel = (desired_vel - horiz_vel) * 14.0;
        vel.0 += accel * dt;

        if input.jump_just_pressed {
            vel.y = 14.5;
        }
    } else {
        let air_control = if rope.active { 38.0 } else { 19.0 };
        vel.0 += move_dir * air_control * dt;

        if input.jump_just_pressed && rope.active {
            rope.active = false;
            vel.y = vel.y.max(4.0) + 12.5;
            vel.0 += cam_forward * 10.0;
        }
    }

    if rope.active {
        let hero_hand = hero_tf.translation + Vec3::Y * 1.3;
        let to_anchor = rope.anchor - hero_hand;
        let dist = to_anchor.length();
        if dist > 0.01 {
            let dir = to_anchor / dist;
            if hero_tf.translation.y < 4.5 && vel.y < 0.0 && rope.anchor.y > 8.0 {
                vel.y += 28.0 * dt;
            }
            if dist > rope.rest_length {
                let stretch = dist - rope.rest_length;
                let radial_speed = vel.0.dot(dir);
                let spring_k = 105.0;
                let damper_c = 11.0;
                let force_mag = (stretch * spring_k - radial_speed * damper_c).max(0.0);
                rope.tension = (force_mag / 85.0).clamp(0.15, 1.0);
                vel.0 += dir * force_mag * dt;

                if radial_speed < 0.0 {
                    vel.0 -= dir * radial_speed * 0.85;
                }
            } else {
                rope.tension = 0.14;
            }

            if input.reel_held {
                vel.0 += dir * 52.0 * dt;
            }
        }
    }

    let drag = -vel.0 * vel.0.length() * 0.003 * dt;
    vel.0 += drag;
}

fn apply_shockwave_slam(
    input: Res<TouchInputState>,
    mut rope: ResMut<RopeState>,
    spatial_query: SpatialQuery,
    mut hero_q: Query<(Entity, &Transform, &mut LinearVelocity), With<Hero>>,
    mut props_q: Query<(&Transform, &mut LinearVelocity), (With<DynamicProp>, Without<Hero>, Without<TrafficCar>)>,
    mut cars_q: Query<(&mut TrafficCar, &Transform, &mut LinearVelocity, &mut AngularVelocity), Without<Hero>>,
) {
    let Ok((hero_entity, hero_tf, mut hero_vel)) = hero_q.single_mut() else {
        return;
    };

    let ground_filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
    let grounded = spatial_query
        .cast_ray(
            hero_tf.translation + Vec3::Y * 0.25,
            Dir3::NEG_Y,
            1.2,
            true,
            &ground_filter,
        )
        .is_some();

    let mut trigger_now = false;
    if input.slam_just_pressed {
        if grounded {
            trigger_now = true;
        } else {
            rope.active = false;
            rope.slam_pending_impact = true;
            hero_vel.y = hero_vel.y.min(-24.0);
        }
    } else if rope.slam_pending_impact && grounded {
        rope.slam_pending_impact = false;
        trigger_now = true;
    }

    if !trigger_now {
        return;
    }

    for (prop_tf, mut prop_vel) in &mut props_q {
        let offset = prop_tf.translation - hero_tf.translation;
        let horiz = Vec3::new(offset.x, 0.0, offset.z);
        let dist = offset.length();
        if dist < 19.0 {
            let falloff = (1.0 - dist / 19.0).max(0.2);
            let dir = horiz.normalize_or(Vec3::X);
            prop_vel.0 += dir * (22.0 * falloff);
            prop_vel.y = prop_vel.y.max(13.0 * falloff);
        }
    }

    for (mut car, car_tf, mut car_vel, mut car_ang) in &mut cars_q {
        let offset = car_tf.translation - hero_tf.translation;
        let horiz = Vec3::new(offset.x, 0.0, offset.z);
        let dist = offset.length();
        if dist < 19.0 {
            let falloff = (1.0 - dist / 19.0).max(0.25);
            let dir = horiz.normalize_or(Vec3::X);
            car_vel.0 += dir * (20.0 * falloff);
            car_vel.y = car_vel.y.max(11.0 * falloff);
            car_ang.0 = Vec3::new(2.2, 3.0, -1.8);
            car.stun_timer = 3.2;
        }
    }
}

fn render_energy_rope_gizmos(
    rope: Res<RopeState>,
    hero_q: Query<&Transform, With<Hero>>,
    mut gizmos: Gizmos,
) {
    if rope.active {
        if let Ok(hero_tf) = hero_q.single() {
            let start = hero_tf.translation + Vec3::Y * 1.35;
            let color = Color::srgb(0.98, 0.68, 0.14);
            gizmos.line(start, rope.anchor, color);
            gizmos.sphere(Isometry3d::from_translation(rope.anchor), 0.55, color);
        }
    } else if let Some(target) = rope.candidate_hit {
        gizmos.sphere(
            Isometry3d::from_translation(target),
            0.5,
            Color::srgb(0.14, 0.85, 0.96),
        );
    }
}
