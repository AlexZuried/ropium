use avian3d::prelude::*;
use bevy::prelude::*;

use crate::city::{
    DynamicProp, Helicopter, MAP_HALF_EXTENT, MainRotor, TailRotor, Tank, TankTurret, TrafficCar,
};
use crate::hero::{Hero, HeroCamera};
use crate::touch_controls::TouchInputState;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum VehicleKind {
    Car,
    Police,
    Helicopter,
    Tank,
}

impl VehicleKind {
    pub fn label(self) -> &'static str {
        match self {
            VehicleKind::Car => "CAR",
            VehicleKind::Police => "POLICE",
            VehicleKind::Helicopter => "HELI",
            VehicleKind::Tank => "TANK",
        }
    }
}

#[derive(Resource, Default)]
pub struct ActiveVehicle {
    pub kind: Option<VehicleKind>,
    pub entity: Option<Entity>,
    pub nearby_kind: Option<VehicleKind>,
    pub nearby_entity: Option<Entity>,
}

#[derive(Resource, Default)]
pub struct WaypointState {
    pub target: Option<Vec2>,
    pub pending_teleport: Option<Vec2>,
}

#[derive(Resource, Default)]
pub struct RopeState {
    pub active: bool,
    pub anchor: Vec3,
    pub rest_length: f32,
    pub tension: f32,
    pub candidate_hit: Option<Vec3>,
    pub slam_pending_impact: bool,
}

#[derive(Resource, Default)]
pub struct SlamWaveFlash {
    pub center: Vec3,
    pub timer: f32,
    pub max_time: f32,
}

#[derive(Resource, Default)]
pub(crate) struct CannonFlash {
    start: Vec3,
    end: Vec3,
    timer: f32,
}

pub struct RopePhysicsPlugin;

impl Plugin for RopePhysicsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<RopeState>()
            .init_resource::<ActiveVehicle>()
            .init_resource::<WaypointState>()
            .init_resource::<SlamWaveFlash>()
            .init_resource::<CannonFlash>()
            .add_systems(
                FixedUpdate,
                (
                    process_map_teleport,
                    detect_and_toggle_vehicles,
                    handle_rope_grapple,
                    apply_hero_movement_and_pendulum,
                    control_active_car,
                    control_active_helicopter,
                    control_active_tank,
                    fire_tank_cannon,
                    apply_shockwave_slam,
                )
                    .chain(),
            )
            .add_systems(
                Update,
                (animate_rotors_and_turrets, render_world_gizmos),
            );
    }
}

/// Reliable grounded check for `Collider::capsule(0.45, 1.1)` (bottom is 1.0m below `hero_pos.y`).
/// Casts downward 1.42m from capsule center so Avian3D contact skin never causes false negatives,
/// with a road-plane height fallback when resting on flat asphalt/sidewalk.
pub fn is_hero_grounded(
    hero_entity: Entity,
    hero_pos: Vec3,
    hero_vel: Vec3,
    spatial_query: &SpatialQuery,
) -> bool {
    let ground_filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
    if spatial_query
        .cast_ray(hero_pos, Dir3::NEG_Y, 1.42, true, &ground_filter)
        .is_some()
    {
        return true;
    }
    hero_pos.y <= 1.32 && hero_vel.y.abs() < 1.2
}

pub(crate) fn process_map_teleport(
    mut commands: Commands,
    mut waypoint: ResMut<WaypointState>,
    mut active_vehicle: ResMut<ActiveVehicle>,
    mut rope: ResMut<RopeState>,
    mut hero_q: Query<(Entity, &mut Position, &mut Transform, &mut LinearVelocity), With<Hero>>,
    mut cars_q: Query<&mut TrafficCar>,
    mut helis_q: Query<(&mut Helicopter, &mut GravityScale)>,
) {
    let Some(dest) = waypoint.pending_teleport.take() else {
        return;
    };

    // Safely dismount if inside a vehicle before teleporting
    if let Some(ent) = active_vehicle.entity.take() {
        if let Ok(mut car) = cars_q.get_mut(ent) {
            car.driver_controlled = false;
            car.parked = true;
        }
        if let Ok((mut heli, mut grav)) = helis_q.get_mut(ent) {
            heli.pilot_controlled = false;
            grav.0 = 0.45;
        }
    }
    active_vehicle.kind = None;
    rope.active = false;

    if let Ok((hero_entity, mut pos, mut tf, mut vel)) = hero_q.single_mut() {
        commands
            .entity(hero_entity)
            .remove::<(RigidBodyDisabled, ColliderDisabled)>();
        let clamped_x = dest.x.clamp(-(MAP_HALF_EXTENT - 14.0), MAP_HALF_EXTENT - 14.0);
        let clamped_z = dest.y.clamp(-(MAP_HALF_EXTENT - 14.0), MAP_HALF_EXTENT - 14.0);
        // Drop smoothly from sky height so teleport never lands inside a skyscraper
        let target = Vec3::new(clamped_x, 42.0, clamped_z);
        pos.0 = target;
        tf.translation = target;
        vel.0 = Vec3::ZERO;
    }
}

pub(crate) fn detect_and_toggle_vehicles(
    mut commands: Commands,
    mut input: ResMut<TouchInputState>,
    mut active_vehicle: ResMut<ActiveVehicle>,
    mut rope: ResMut<RopeState>,
    spatial_query: SpatialQuery,
    mut hero_q: Query<(Entity, &Position, &mut LinearVelocity), With<Hero>>,
    mut cars_q: Query<(Entity, &Position, &mut TrafficCar), Without<Hero>>,
    mut helis_q: Query<
        (
            Entity,
            &Position,
            &mut Helicopter,
            &mut GravityScale,
            &mut LinearVelocity,
        ),
        (Without<Hero>, Without<TrafficCar>),
    >,
    tanks_q: Query<
        (Entity, &Position),
        (
            With<Tank>,
            Without<Hero>,
            Without<TrafficCar>,
            Without<Helicopter>,
        ),
    >,
) {
    let Ok((hero_entity, hero_pos, mut hero_vel)) = hero_q.single_mut() else {
        return;
    };

    // Find nearest enterable vehicle when on foot
    active_vehicle.nearby_entity = None;
    active_vehicle.nearby_kind = None;

    if active_vehicle.entity.is_none() {
        let mut best_dist = 8.5_f32;

        for (ent, pos, car) in &cars_q {
            let d = pos.0.distance(hero_pos.0);
            if d < best_dist {
                best_dist = d;
                active_vehicle.nearby_entity = Some(ent);
                active_vehicle.nearby_kind = Some(if car.is_police {
                    VehicleKind::Police
                } else {
                    VehicleKind::Car
                });
            }
        }
        for (ent, pos, _, _, _) in &helis_q {
            let d = pos.0.distance(hero_pos.0);
            if d < best_dist + 2.0 {
                best_dist = d;
                active_vehicle.nearby_entity = Some(ent);
                active_vehicle.nearby_kind = Some(VehicleKind::Helicopter);
            }
        }
        for (ent, pos) in &tanks_q {
            let d = pos.0.distance(hero_pos.0);
            if d < best_dist + 1.5 {
                best_dist = d;
                active_vehicle.nearby_entity = Some(ent);
                active_vehicle.nearby_kind = Some(VehicleKind::Tank);
            }
        }
    }

    if !input.vehicle_toggle_queued {
        return;
    }
    input.vehicle_toggle_queued = false;

    // Exit active vehicle
    if let Some(ent) = active_vehicle.entity.take() {
        let mut veh_pos = hero_pos.0;
        let mut exit_dist = 3.5_f32;
        if let Ok((_, pos, mut car)) = cars_q.get_mut(ent) {
            car.driver_controlled = false;
            car.parked = true;
            veh_pos = pos.0;
            exit_dist = 3.2;
        } else if let Ok((_, pos, mut heli, mut grav, mut h_vel)) = helis_q.get_mut(ent) {
            heli.pilot_controlled = false;
            grav.0 = 0.45; // Gentle descent onto rooftops/ground with solid SweptCcd collision
            h_vel.0 *= 0.25;
            veh_pos = pos.0;
            exit_dist = 4.0;
        } else if let Ok((_, pos)) = tanks_q.get(ent) {
            veh_pos = pos.0;
            exit_dist = 4.2;
        }

        // Probe outward directions so Hero never exits inside a skyscraper wall
        let filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity, ent]);
        let dirs = [Vec3::X, Vec3::NEG_X, Vec3::Z, Vec3::NEG_Z];
        let mut exit_pos = veh_pos + Vec3::Y * 2.6;
        for d in dirs {
            if let Ok(dir3) = Dir3::new(d) {
                let blocked = spatial_query
                    .cast_ray(veh_pos + Vec3::Y * 0.8, dir3, exit_dist + 0.8, true, &filter)
                    .is_some();
                if !blocked {
                    exit_pos = veh_pos + d * exit_dist + Vec3::Y * 0.9;
                    break;
                }
            }
        }
        exit_pos.y = exit_pos.y.max(1.25);

        active_vehicle.kind = None;
        commands
            .entity(hero_entity)
            .remove::<(RigidBodyDisabled, ColliderDisabled)>()
            .insert((Position(exit_pos), Transform::from_translation(exit_pos)));
        hero_vel.0 = Vec3::new(0.0, 2.5, 0.0);
        return;
    }

    // Enter nearby vehicle
    if let (Some(ent), Some(kind)) = (active_vehicle.nearby_entity, active_vehicle.nearby_kind) {
        rope.active = false;
        active_vehicle.entity = Some(ent);
        active_vehicle.kind = Some(kind);
        // Disable hero physics while seated so hero capsule NEVER fights vehicle collider
        commands
            .entity(hero_entity)
            .insert((RigidBodyDisabled, ColliderDisabled));
        match kind {
            VehicleKind::Car | VehicleKind::Police => {
                if let Ok((_, _, mut car)) = cars_q.get_mut(ent) {
                    car.driver_controlled = true;
                    car.parked = false;
                    car.stun_timer = 0.0;
                }
            }
            VehicleKind::Helicopter => {
                if let Ok((_, _, mut heli, mut grav, _)) = helis_q.get_mut(ent) {
                    heli.pilot_controlled = true;
                    grav.0 = 0.0;
                }
            }
            VehicleKind::Tank => {}
        }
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
            if let Some(hit) = spatial_query.cast_ray(origin, dir, 170.0, true, filter) {
                if hit.distance > 3.5 {
                    return Some((origin + *dir * hit.distance, hit.distance));
                }
            }
        }
    }
    None
}

pub(crate) fn handle_rope_grapple(
    mut rope: ResMut<RopeState>,
    active_vehicle: Res<ActiveVehicle>,
    input: Res<TouchInputState>,
    spatial_query: SpatialQuery,
    hero_q: Query<(Entity, &Position), With<Hero>>,
    cam_q: Query<&Transform, (With<HeroCamera>, Without<Hero>)>,
) {
    if active_vehicle.entity.is_some() || input.map_open {
        rope.active = false;
        rope.candidate_hit = None;
        return;
    }

    let Ok((hero_entity, hero_pos)) = hero_q.single() else {
        return;
    };
    let Ok(cam_tf) = cam_q.single() else {
        return;
    };

    let origin = hero_pos.0 + Vec3::Y * 0.45;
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

pub(crate) fn apply_hero_movement_and_pendulum(
    time: Res<Time>,
    mut rope: ResMut<RopeState>,
    active_vehicle: Res<ActiveVehicle>,
    mut input: ResMut<TouchInputState>,
    spatial_query: SpatialQuery,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(Entity, &Position, &mut LinearVelocity), With<Hero>>,
) {
    if active_vehicle.entity.is_some() || input.map_open {
        return;
    }

    let dt = time.delta_secs();
    let Ok((hero_entity, hero_pos, mut vel)) = hero_q.single_mut() else {
        return;
    };
    let Ok(cam) = cam_q.single() else {
        return;
    };

    let grounded = is_hero_grounded(hero_entity, hero_pos.0, vel.0, &spatial_query);

    let (sin_yaw, cos_yaw) = cam.yaw.sin_cos();
    let cam_forward = Vec3::new(-sin_yaw, 0.0, -cos_yaw);
    let cam_right = Vec3::new(cos_yaw, 0.0, -sin_yaw);
    let move_dir =
        (cam_right * input.move_axis.x + cam_forward * input.move_axis.y).normalize_or_zero();

    let jump_pressed = input.jump_queued;
    input.jump_queued = false;

    if grounded {
        let target_speed = if input.reel_held { 26.0 } else { 15.5 };
        let desired_vel = move_dir * target_speed;
        let horiz_vel = Vec3::new(vel.x, 0.0, vel.z);
        let accel = (desired_vel - horiz_vel) * 14.0;
        vel.0 += accel * dt;

        if jump_pressed {
            vel.y = 14.5;
        }
    } else {
        let air_control = if rope.active { 38.0 } else { 19.0 };
        vel.0 += move_dir * air_control * dt;

        if jump_pressed && rope.active {
            rope.active = false;
            vel.y = vel.y.max(4.0) + 12.5;
            vel.0 += cam_forward * 10.0;
        }
    }

    if rope.active {
        let hero_hand = hero_pos.0 + Vec3::Y * 0.35;
        let to_anchor = rope.anchor - hero_hand;
        let dist = to_anchor.length();
        if dist > 0.01 {
            let dir = to_anchor / dist;
            if hero_pos.y < 4.5 && vel.y < 0.0 && rope.anchor.y > 8.0 {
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

pub(crate) fn control_active_car(
    time: Res<Time>,
    active_vehicle: Res<ActiveVehicle>,
    input: Res<TouchInputState>,
    mut hero_q: Query<(&mut Position, &mut Transform, &mut LinearVelocity), With<Hero>>,
    mut cars_q: Query<
        (
            &mut Position,
            &mut Rotation,
            &mut LinearVelocity,
            &mut AngularVelocity,
        ),
        (With<TrafficCar>, Without<Hero>),
    >,
) {
    let Some(ent) = active_vehicle.entity else {
        return;
    };
    if !matches!(
        active_vehicle.kind,
        Some(VehicleKind::Car | VehicleKind::Police)
    ) {
        return;
    }
    let Ok((mut car_pos, mut car_rot, mut car_vel, mut car_ang)) = cars_q.get_mut(ent) else {
        return;
    };

    let dt = time.delta_secs();
    let throttle = input.move_axis.y;
    let steer = -input.move_axis.x;
    let max_speed = if input.reel_held { 44.0 } else { 29.0 };

    let (mut yaw, _, _) = Quat::from(*car_rot).to_euler(EulerRot::YXZ);
    let forward = Vec3::new(yaw.sin(), 0.0, yaw.cos());
    let forward_speed = car_vel.0.dot(forward);

    if forward_speed.abs() > 0.6 || throttle.abs() > 0.1 {
        let dir_sign = if forward_speed >= -0.5 { 1.0 } else { -1.0 };
        yaw += steer * 2.1 * dir_sign * dt;
    }

    *car_rot = Rotation::from(Quat::from_rotation_y(yaw));
    car_pos.y = car_pos.y.max(0.68);
    car_ang.0 = Vec3::ZERO;

    let new_fwd = Vec3::new(yaw.sin(), 0.0, yaw.cos());
    let target_speed = if input.rope_held {
        0.0
    } else {
        throttle * max_speed
    };
    let blended = forward_speed + (target_speed - forward_speed) * (dt * 4.5).min(1.0);
    car_vel.x = new_fwd.x * blended;
    car_vel.z = new_fwd.z * blended;

    if let Ok((mut hero_pos, mut hero_tf, mut hero_vel)) = hero_q.single_mut() {
        let seated = car_pos.0 + Vec3::Y * 0.5;
        hero_pos.0 = seated;
        hero_tf.translation = seated;
        hero_vel.0 = car_vel.0;
    }
}

pub(crate) fn control_active_helicopter(
    time: Res<Time>,
    active_vehicle: Res<ActiveVehicle>,
    input: Res<TouchInputState>,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(&mut Position, &mut Transform, &mut LinearVelocity), With<Hero>>,
    mut helis_q: Query<
        (
            &mut Helicopter,
            &mut Position,
            &mut Rotation,
            &mut LinearVelocity,
            &mut AngularVelocity,
        ),
        Without<Hero>,
    >,
) {
    let Some(ent) = active_vehicle.entity else {
        return;
    };
    if active_vehicle.kind != Some(VehicleKind::Helicopter) {
        return;
    }
    let Ok((mut heli, mut pos, mut rot, mut vel, mut ang)) = helis_q.get_mut(ent) else {
        return;
    };
    let Ok(cam) = cam_q.single() else {
        return;
    };

    let dt = time.delta_secs();
    heli.rotor_speed = (heli.rotor_speed + dt * 14.0).min(24.0);

    let (sin_yaw, cos_yaw) = cam.yaw.sin_cos();
    let cam_fwd = Vec3::new(-sin_yaw, 0.0, -cos_yaw);
    let cam_right = Vec3::new(cos_yaw, 0.0, -sin_yaw);

    let horiz_speed = if input.reel_held { 46.0 } else { 30.0 };
    let desired_horiz =
        (cam_right * input.move_axis.x + cam_fwd * input.move_axis.y) * horiz_speed;

    let desired_y = if input.ascend_held {
        20.0
    } else if input.descend_held {
        -16.0
    } else {
        0.0
    };

    let blend = (dt * 4.2).min(1.0);
    vel.x += (desired_horiz.x - vel.x) * blend;
    vel.z += (desired_horiz.z - vel.z) * blend;
    vel.y += (desired_y - vel.y) * (dt * 5.0).min(1.0);
    ang.0 = Vec3::ZERO;

    pos.y = pos.y.clamp(1.6, 135.0);
    pos.x = pos.x.clamp(-MAP_HALF_EXTENT, MAP_HALF_EXTENT);
    pos.z = pos.z.clamp(-MAP_HALF_EXTENT, MAP_HALF_EXTENT);

    let cur_q = Quat::from(*rot);
    let target_rot = Quat::from_rotation_y(cam.yaw);
    *rot = Rotation::from(cur_q.slerp(target_rot, (dt * 6.0).min(1.0)));

    if let Ok((mut hero_pos, mut hero_tf, mut hero_vel)) = hero_q.single_mut() {
        hero_pos.0 = pos.0;
        hero_tf.translation = pos.0;
        hero_vel.0 = vel.0;
    }
}

pub(crate) fn control_active_tank(
    time: Res<Time>,
    active_vehicle: Res<ActiveVehicle>,
    input: Res<TouchInputState>,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(&mut Position, &mut Transform, &mut LinearVelocity), With<Hero>>,
    mut tanks_q: Query<
        (
            &mut Tank,
            &mut Position,
            &mut Rotation,
            &mut LinearVelocity,
            &mut AngularVelocity,
        ),
        Without<Hero>,
    >,
) {
    let Some(ent) = active_vehicle.entity else {
        return;
    };
    if active_vehicle.kind != Some(VehicleKind::Tank) {
        return;
    }
    let Ok((mut tank, mut pos, mut rot, mut vel, mut ang)) = tanks_q.get_mut(ent) else {
        return;
    };
    let Ok(cam) = cam_q.single() else {
        return;
    };

    let dt = time.delta_secs();
    tank.fire_cooldown = (tank.fire_cooldown - dt).max(0.0);

    let (mut yaw, _, _) = Quat::from(*rot).to_euler(EulerRot::YXZ);
    yaw += -input.move_axis.x * 1.45 * dt;
    *rot = Rotation::from(Quat::from_rotation_y(yaw));
    pos.y = pos.y.max(1.1);
    ang.0 = Vec3::ZERO;

    let fwd = Vec3::new(-yaw.sin(), 0.0, -yaw.cos());
    let max_speed = if input.reel_held { 23.0 } else { 15.0 };
    let target_v = fwd * (input.move_axis.y * max_speed);
    vel.x += (target_v.x - vel.x) * (dt * 5.0).min(1.0);
    vel.z += (target_v.z - vel.z) * (dt * 5.0).min(1.0);

    tank.turret_yaw = cam.yaw - yaw;

    if let Ok((mut hero_pos, mut hero_tf, mut hero_vel)) = hero_q.single_mut() {
        let seated = pos.0 + Vec3::Y * 0.8;
        hero_pos.0 = seated;
        hero_tf.translation = seated;
        hero_vel.0 = vel.0;
    }
}

/// Separate system for tank cannon raycast + blast impulses so `SpatialQuery` never conflicts
/// with `&mut Position` / `&mut Rotation` (avoids Bevy ECS error[B0001]).
pub(crate) fn fire_tank_cannon(
    active_vehicle: Res<ActiveVehicle>,
    mut input: ResMut<TouchInputState>,
    mut flash: ResMut<CannonFlash>,
    cam_q: Query<&HeroCamera>,
    spatial_query: SpatialQuery,
    mut tanks_q: Query<(Entity, &mut Tank, &Position), Without<Hero>>,
    mut cars_q: Query<
        (
            &mut TrafficCar,
            &Position,
            &mut LinearVelocity,
            &mut AngularVelocity,
        ),
        (Without<Hero>, Without<Tank>),
    >,
    mut props_q: Query<
        (&Position, &mut LinearVelocity),
        (
            With<DynamicProp>,
            Without<Hero>,
            Without<Tank>,
            Without<TrafficCar>,
        ),
    >,
) {
    let Some(ent) = active_vehicle.entity else {
        return;
    };
    if active_vehicle.kind != Some(VehicleKind::Tank) || !input.slam_queued {
        return;
    }
    let Ok((tank_entity, mut tank, pos)) = tanks_q.get_mut(ent) else {
        return;
    };
    let Ok(cam) = cam_q.single() else {
        return;
    };
    if tank.fire_cooldown > 0.0 {
        return;
    }

    input.slam_queued = false;
    tank.fire_cooldown = 0.75;

    let (sy, cy) = cam.yaw.sin_cos();
    let aim_dir = Vec3::new(-sy, 0.04, -cy).normalize();
    let muzzle = pos.0 + Vec3::Y * 1.5 + aim_dir * 4.5;
    let filter = SpatialQueryFilter::default().with_excluded_entities([tank_entity]);
    let hit_dist = if let Ok(dir) = Dir3::new(aim_dir) {
        spatial_query
            .cast_ray(muzzle, dir, 140.0, true, &filter)
            .map(|h| h.distance)
            .unwrap_or(120.0)
    } else {
        120.0
    };
    let impact = muzzle + aim_dir * hit_dist;
    flash.start = muzzle;
    flash.end = impact;
    flash.timer = 0.35;

    for (mut car, c_pos, mut c_vel, mut c_ang) in &mut cars_q {
        let offset = c_pos.0 - impact;
        let dist = offset.length();
        if dist < 24.0 {
            let falloff = (1.0 - dist / 24.0).max(0.25);
            let dir = Vec3::new(offset.x, 0.0, offset.z).normalize_or(Vec3::X);
            c_vel.0 += dir * (28.0 * falloff);
            c_vel.y = c_vel.y.max(15.0 * falloff);
            c_ang.0 = Vec3::new(2.6, 3.2, -2.0);
            car.stun_timer = 3.5;
        }
    }
    for (p_pos, mut p_vel) in &mut props_q {
        let offset = p_pos.0 - impact;
        let dist = offset.length();
        if dist < 24.0 {
            let falloff = (1.0 - dist / 24.0).max(0.25);
            let dir = Vec3::new(offset.x, 0.0, offset.z).normalize_or(Vec3::X);
            p_vel.0 += dir * (30.0 * falloff);
            p_vel.y = p_vel.y.max(16.0 * falloff);
        }
    }
}

pub(crate) fn apply_shockwave_slam(
    mut input: ResMut<TouchInputState>,
    active_vehicle: Res<ActiveVehicle>,
    mut rope: ResMut<RopeState>,
    mut slam_flash: ResMut<SlamWaveFlash>,
    spatial_query: SpatialQuery,
    mut hero_q: Query<(Entity, &Position, &mut LinearVelocity), With<Hero>>,
    mut props_q: Query<
        (&Position, &mut LinearVelocity),
        (With<DynamicProp>, Without<Hero>, Without<TrafficCar>),
    >,
    mut cars_q: Query<
        (
            &mut TrafficCar,
            &Position,
            &mut LinearVelocity,
            &mut AngularVelocity,
        ),
        Without<Hero>,
    >,
) {
    if active_vehicle.entity.is_some() {
        return;
    }

    let Ok((hero_entity, hero_pos, mut hero_vel)) = hero_q.single_mut() else {
        return;
    };

    let grounded = is_hero_grounded(hero_entity, hero_pos.0, hero_vel.0, &spatial_query);

    let slam_pressed = input.slam_queued;
    input.slam_queued = false;

    let mut trigger_now = false;
    if slam_pressed {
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

    // Trigger bright expanding 3D shockwave visual & small hero impact bounce
    slam_flash.center = Vec3::new(hero_pos.x, (hero_pos.y - 0.95).max(0.15), hero_pos.z);
    slam_flash.max_time = 0.55;
    slam_flash.timer = 0.55;
    hero_vel.y = hero_vel.y.max(2.6);

    for (prop_pos, mut prop_vel) in &mut props_q {
        let offset = prop_pos.0 - hero_pos.0;
        let horiz = Vec3::new(offset.x, 0.0, offset.z);
        let dist = offset.length();
        if dist < 21.0 {
            let falloff = (1.0 - dist / 21.0).max(0.25);
            let dir = horiz.normalize_or(Vec3::X);
            prop_vel.0 += dir * (24.0 * falloff);
            prop_vel.y = prop_vel.y.max(14.0 * falloff);
        }
    }

    for (mut car, car_pos, mut car_vel, mut car_ang) in &mut cars_q {
        let offset = car_pos.0 - hero_pos.0;
        let horiz = Vec3::new(offset.x, 0.0, offset.z);
        let dist = offset.length();
        if dist < 21.0 {
            let falloff = (1.0 - dist / 21.0).max(0.28);
            let dir = horiz.normalize_or(Vec3::X);
            car_vel.0 += dir * (22.0 * falloff);
            car_vel.y = car_vel.y.max(12.5 * falloff);
            car_ang.0 = Vec3::new(2.2, 3.0, -1.8);
            car.stun_timer = 3.2;
        }
    }
}

pub(crate) fn animate_rotors_and_turrets(
    time: Res<Time>,
    mut helis_q: Query<&mut Helicopter>,
    mut main_rotors: Query<&mut Transform, (With<MainRotor>, Without<TailRotor>, Without<TankTurret>)>,
    mut tail_rotors: Query<&mut Transform, (With<TailRotor>, Without<MainRotor>, Without<TankTurret>)>,
    tanks_q: Query<&Tank>,
    mut turrets_q: Query<(&TankTurret, &mut Transform), (Without<MainRotor>, Without<TailRotor>)>,
) {
    let dt = time.delta_secs();
    let mut active_spin = 2.0_f32;
    for mut heli in &mut helis_q {
        if !heli.pilot_controlled {
            heli.rotor_speed = (heli.rotor_speed - dt * 4.0).max(1.5);
        }
        active_spin = active_spin.max(heli.rotor_speed);
    }

    for mut tf in &mut main_rotors {
        tf.rotate_y(dt * active_spin);
    }
    for mut tf in &mut tail_rotors {
        tf.rotate_x(dt * active_spin * 1.4);
    }

    for (turret, mut turret_tf) in &mut turrets_q {
        if let Ok(tank) = tanks_q.get(turret.0) {
            turret_tf.rotation = Quat::from_rotation_y(tank.turret_yaw);
        }
    }
}

fn render_world_gizmos(
    time: Res<Time>,
    rope: Res<RopeState>,
    waypoint: Res<WaypointState>,
    mut slam_flash: ResMut<SlamWaveFlash>,
    mut flash: ResMut<CannonFlash>,
    hero_q: Query<&Transform, With<Hero>>,
    mut gizmos: Gizmos,
) {
    if rope.active {
        if let Ok(hero_tf) = hero_q.single() {
            let start = hero_tf.translation + Vec3::Y * 0.35;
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

    // Shockwave Slam expanding energy rings
    if slam_flash.timer > 0.0 {
        slam_flash.timer = (slam_flash.timer - time.delta_secs()).max(0.0);
        let progress = 1.0 - (slam_flash.timer / slam_flash.max_time.max(0.01));
        let outer_r = 1.8 + progress * 19.5;
        let inner_r = (outer_r * 0.58).max(0.8);
        let rot_flat = Quat::from_rotation_x(std::f32::consts::FRAC_PI_2);
        gizmos.circle(
            Isometry3d::new(slam_flash.center + Vec3::Y * 0.25, rot_flat),
            outer_r,
            Color::srgb(1.0, 0.58, 0.12),
        );
        gizmos.circle(
            Isometry3d::new(slam_flash.center + Vec3::Y * 0.55, rot_flat),
            inner_r,
            Color::srgb(0.22, 0.94, 1.0),
        );
    }

    // Glowing emerald 3D Waypoint Beacon column
    if let Some(wp) = waypoint.target {
        let base = Vec3::new(wp.x, 0.2, wp.y);
        let top = Vec3::new(wp.x, 120.0, wp.y);
        let col = Color::srgb(0.18, 0.92, 0.56);
        gizmos.line(base, top, col);
        gizmos.sphere(Isometry3d::from_translation(base + Vec3::Y * 2.0), 1.6, col);
    }

    // Tank cannon tracer + blast sphere
    if flash.timer > 0.0 {
        flash.timer = (flash.timer - time.delta_secs()).max(0.0);
        let col = Color::srgb(1.0, 0.52, 0.10);
        gizmos.line(flash.start, flash.end, col);
        gizmos.sphere(
            Isometry3d::from_translation(flash.end),
            4.5 * (flash.timer / 0.35).clamp(0.2, 1.0),
            col,
        );
    }
}
