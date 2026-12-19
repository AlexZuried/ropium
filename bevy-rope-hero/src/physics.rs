use avian3d::prelude::*;
use bevy::prelude::*;

use crate::audio::{SfxEvent, SfxQueue};
use crate::city::{
    CoreScore, DynamicProp, ExplosiveBarrel, Helicopter, is_in_deep_water, MAP_HALF_EXTENT,
    MainRotor, NpcCitizen, TailRotor, Tank, TankTurret, TrafficCar, VehicleStyle,
    WATER_LEVEL_OCEAN,
};
use crate::explosions::{CameraShake, ExplosionKind, ExplosionQueue};
use crate::game_state::{
    BulletTracer, DrivingControlMode, GamePhase, GameSession, GameSettings, PlayerProfileState,
    PlayerVitals, SelectedCharacter, StoryMissionState, StorylineId, WeaponKind, WeaponLoadout,
};
use crate::hero::{Hero, HeroCamera};
use crate::touch_controls::TouchInputState;
use crate::world_data::validate_player_spawn;
use crate::world_streaming::FloatingOrigin;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum VehicleKind {
    Car,
    Supercar,
    Bike,
    Police,
    Helicopter,
    Tank,
}

impl VehicleKind {
    pub fn label(self) -> &'static str {
        match self {
            VehicleKind::Car => "SEDAN",
            VehicleKind::Supercar => "SUPERCAR",
            VehicleKind::Bike => "BIKE",
            VehicleKind::Police => "POLICE",
            VehicleKind::Helicopter => "HELI",
            VehicleKind::Tank => "TANK",
        }
    }

    pub fn is_ground_car(self) -> bool {
        matches!(
            self,
            VehicleKind::Car | VehicleKind::Supercar | VehicleKind::Bike | VehicleKind::Police
        )
    }

    pub fn uses_driving_pedals(self) -> bool {
        self.is_ground_car() || self == VehicleKind::Tank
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
                    handle_hero_respawn,
                    process_map_teleport,
                    detect_and_toggle_vehicles,
                    handle_rope_grapple,
                    apply_hero_movement_and_pendulum,
                    control_active_car,
                    control_active_helicopter,
                    control_active_tank,
                    fire_tank_cannon,
                    fire_hero_weapon,
                    apply_shockwave_slam,
                    update_story_missions,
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

pub(crate) fn handle_hero_respawn(
    mut commands: Commands,
    mut session: ResMut<GameSession>,
    mut active_vehicle: ResMut<ActiveVehicle>,
    mut rope: ResMut<RopeState>,
    mut hero_q: Query<(Entity, &mut Position, &mut Transform, &mut LinearVelocity), With<Hero>>,
    mut cars_q: Query<&mut TrafficCar>,
    mut helis_q: Query<(&mut Helicopter, &mut GravityScale)>,
    mut cam_q: Query<&mut HeroCamera, Without<Hero>>,
) {
    if !session.respawn_pending {
        return;
    }
    session.respawn_pending = false;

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
    rope.slam_pending_impact = false;

    // Return hero to Central Plaza Starting Point
    let start_pos = Vec3::new(0.0, 2.2, 0.0);
    if let Ok((hero_entity, mut pos, mut tf, mut vel)) = hero_q.single_mut() {
        commands
            .entity(hero_entity)
            .remove::<(RigidBodyDisabled, ColliderDisabled)>();
        pos.0 = start_pos;
        tf.translation = start_pos;
        vel.0 = Vec3::ZERO;
    }
    if let Ok(mut cam) = cam_q.single_mut() {
        cam.yaw = 0.0;
        cam.pitch = -0.18;
        cam.manual_look_timer = 0.0;
    }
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

    // The map may display the full design envelope, but fast travel is only
    // accepted where the authoritative surface query can provide safe ground.
    if validate_player_spawn(dest.x, dest.y).is_err() {
        waypoint.target = None;
        return;
    }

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
        let target = Vec3::new(clamped_x, 42.0, clamped_z);
        pos.0 = target;
        tf.translation = target;
        vel.0 = Vec3::ZERO;
    }
}

pub(crate) fn detect_and_toggle_vehicles(
    mut commands: Commands,
    session: Res<GameSession>,
    mut input: ResMut<TouchInputState>,
    mut active_vehicle: ResMut<ActiveVehicle>,
    mut rope: ResMut<RopeState>,
    mut vitals: ResMut<PlayerVitals>,
    mut sfx: ResMut<SfxQueue>,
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

    // Auto-dismount if hero enters Wasted recovery state
    if session.phase == GamePhase::Wasted {
        if let Some(ent) = active_vehicle.entity.take() {
            if let Ok((_, _, mut car)) = cars_q.get_mut(ent) {
                car.driver_controlled = false;
                car.parked = true;
            } else if let Ok((_, _, mut heli, mut grav, _)) = helis_q.get_mut(ent) {
                heli.pilot_controlled = false;
                grav.0 = 0.45;
            }
            active_vehicle.kind = None;
            commands
                .entity(hero_entity)
                .remove::<(RigidBodyDisabled, ColliderDisabled)>()
                .insert((
                    Position(Vec3::new(0.0, 2.0, 0.0)),
                    Transform::from_xyz(0.0, 2.0, 0.0),
                ));
            hero_vel.0 = Vec3::ZERO;
        }
        return;
    }

    if session.phase != GamePhase::Playing {
        input.vehicle_toggle_queued = false;
        return;
    }

    active_vehicle.nearby_entity = None;
    active_vehicle.nearby_kind = None;

    if active_vehicle.entity.is_none() {
        let mut best_dist = 8.5_f32;

        for (ent, pos, car) in &cars_q {
            let d = pos.0.distance(hero_pos.0);
            if d < best_dist {
                best_dist = d;
                active_vehicle.nearby_entity = Some(ent);
                active_vehicle.nearby_kind = Some(match car.style {
                    VehicleStyle::Supercar | VehicleStyle::Muscle => VehicleKind::Supercar,
                    VehicleStyle::Bike => VehicleKind::Bike,
                    VehicleStyle::Police => VehicleKind::Police,
                    VehicleStyle::Sedan | VehicleStyle::Heavy => {
                        if car.is_police {
                            VehicleKind::Police
                        } else {
                            VehicleKind::Car
                        }
                    }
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
            exit_dist = if car.style == VehicleStyle::Bike {
                2.2
            } else {
                3.2
            };
        } else if let Ok((_, pos, mut heli, mut grav, mut h_vel)) = helis_q.get_mut(ent) {
            heli.pilot_controlled = false;
            grav.0 = 0.45;
            h_vel.0 *= 0.25;
            veh_pos = pos.0;
            exit_dist = 4.0;
        } else if let Ok((_, pos)) = tanks_q.get(ent) {
            veh_pos = pos.0;
            exit_dist = 4.2;
        }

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
        sfx.push(SfxEvent::Pickup);
        commands
            .entity(hero_entity)
            .insert((RigidBodyDisabled, ColliderDisabled));
        match kind {
            VehicleKind::Car
            | VehicleKind::Supercar
            | VehicleKind::Bike
            | VehicleKind::Police => {
                if let Ok((_, _, mut car)) = cars_q.get_mut(ent) {
                    car.driver_controlled = true;
                    car.parked = false;
                    car.stun_timer = 0.0;
                    if car.is_police {
                        vitals.add_wanted_heat(16.0);
                    }
                }
            }
            VehicleKind::Helicopter => {
                if let Ok((_, _, mut heli, mut grav, _)) = helis_q.get_mut(ent) {
                    heli.pilot_controlled = true;
                    grav.0 = 0.0;
                }
            }
            VehicleKind::Tank => {
                vitals.add_wanted_heat(20.0);
            }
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
    session: Res<GameSession>,
    mut rope: ResMut<RopeState>,
    active_vehicle: Res<ActiveVehicle>,
    input: Res<TouchInputState>,
    mut sfx: ResMut<SfxQueue>,
    spatial_query: SpatialQuery,
    hero_q: Query<(Entity, &Position), With<Hero>>,
    cam_q: Query<&Transform, (With<HeroCamera>, Without<Hero>)>,
) {
    if session.phase != GamePhase::Playing || active_vehicle.entity.is_some() || input.map_open {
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
            sfx.push(SfxEvent::Grapple);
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
    session: Res<GameSession>,
    selected_char: Res<SelectedCharacter>,
    mut rope: ResMut<RopeState>,
    active_vehicle: Res<ActiveVehicle>,
    mut input: ResMut<TouchInputState>,
    origin: Option<Res<FloatingOrigin>>,
    spatial_query: SpatialQuery,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(Entity, &Position, &mut LinearVelocity), With<Hero>>,
) {
    if session.phase != GamePhase::Playing || active_vehicle.entity.is_some() || input.map_open {
        input.jump_queued = false;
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
    let speed_mult = selected_char.id.profile().speed_mult;

    let (sin_yaw, cos_yaw) = cam.yaw.sin_cos();
    let cam_forward = Vec3::new(-sin_yaw, 0.0, -cos_yaw);
    let cam_right = Vec3::new(cos_yaw, 0.0, -sin_yaw);
    let move_dir =
        (cam_right * input.move_axis.x + cam_forward * input.move_axis.y).normalize_or_zero();

    let jump_pressed = input.jump_queued;
    input.jump_queued = false;

    let off = origin.as_deref().map(|o| o.offset).unwrap_or(Vec3::ZERO);
    let swimming =
        is_in_deep_water(hero_pos.0.x + off.x, hero_pos.0.z + off.z) && hero_pos.0.y < 1.2;

    if swimming {
        let swim_speed = (if input.reel_held { 9.5 } else { 6.2 }) * speed_mult;
        let desired_vel = move_dir * swim_speed;
        let horiz_vel = Vec3::new(vel.x, 0.0, vel.z);
        vel.0 += (desired_vel - horiz_vel) * 8.0 * dt;
        // Buoyant hold near ocean waterline (counteracts world gravity)
        let target_y = WATER_LEVEL_OCEAN + 0.15;
        let buoy_force = (target_y - hero_pos.0.y) * 28.0 + 24.0;
        vel.y += (buoy_force - vel.y * 5.0) * dt;
        if jump_pressed {
            vel.y = 7.5;
        }
    } else if grounded {
        let base_speed = if input.reel_held { 25.0 } else { 15.5 };
        let aim_damp = if input.aim_held { 0.65 } else { 1.0 };
        let target_speed = base_speed * speed_mult * aim_damp;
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
    session: Res<GameSession>,
    settings: Res<GameSettings>,
    selected_char: Res<SelectedCharacter>,
    active_vehicle: Res<ActiveVehicle>,
    mut input: ResMut<TouchInputState>,
    mut sfx: ResMut<SfxQueue>,
    mut shake: Option<ResMut<CameraShake>>,
    mut screech_cd: Local<f32>,
    mut crash_cd: Local<f32>,
    mut prev_speed: Local<f32>,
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
    if session.phase != GamePhase::Playing {
        return;
    }
    let Some(ent) = active_vehicle.entity else {
        return;
    };
    let Some(kind) = active_vehicle.kind else {
        return;
    };
    if !kind.is_ground_car() {
        return;
    }
    let Ok((mut car_pos, mut car_rot, mut car_vel, mut car_ang)) = cars_q.get_mut(ent) else {
        return;
    };

    if input.horn_queued {
        input.horn_queued = false;
        sfx.push(SfxEvent::Horn);
    }

    let dt = time.delta_secs();
    let (mut yaw, _, _) = Quat::from(*car_rot).to_euler(EulerRot::YXZ);
    let forward = Vec3::new(yaw.sin(), 0.0, yaw.cos());
    let forward_speed = car_vel.0.dot(forward);

    // True GTA driving steering: dedicated Left/Right steering paddles take priority when pressed,
    // with automatic fallback to joystick/WASD axis.
    let paddle_steer: f32 =
        (if input.steer_left_held { 1.0 } else { 0.0 })
            - (if input.steer_right_held { 1.0 } else { 0.0 });
    let steer = if paddle_steer.abs() > 0.01 {
        paddle_steer
    } else {
        -input.move_axis.x
    };

    // True GTA driving pedals: dedicated GAS and BRK/REV pedals, with WASD / Joystick fallback
    let (throttle, handbrake) = if input.gas_held || input.brake_held {
        if input.brake_held && forward_speed > 2.2 {
            (0.0, true)
        } else if input.brake_held {
            (-0.55, false)
        } else {
            (1.0, false)
        }
    } else if settings.driving_mode == DrivingControlMode::Joystick {
        (input.move_axis.y, input.rope_held)
    } else {
        (input.move_axis.y, false)
    };

    let veh_mult = selected_char.id.profile().vehicle_mult;
    let (base_spd, turbo_spd, turn_rate) = match kind {
        VehicleKind::Supercar => (38.0, 56.0, 2.35),
        VehicleKind::Bike => (35.0, 50.0, 2.85),
        VehicleKind::Police => (33.0, 47.0, 2.25),
        _ => (29.0, 43.0, 2.05),
    };
    let max_speed = (if input.reel_held { turbo_spd } else { base_spd }) * veh_mult;

    if forward_speed.abs() > 0.5 || throttle.abs() > 0.08 {
        let dir_sign = if forward_speed >= -0.5 { 1.0 } else { -1.0 };
        let speed_turn_scale = (forward_speed.abs() / 6.0).clamp(0.45, 1.0);
        yaw += steer * turn_rate * speed_turn_scale * dir_sign * dt;
    }

    *car_rot = Rotation::from(Quat::from_rotation_y(yaw));
    if car_pos.y <= 0.72 {
        car_pos.y = 0.68;
        if car_vel.y < 0.0 {
            car_vel.y = 0.0;
        }
    }
    car_ang.0 = Vec3::ZERO;

    let new_fwd = Vec3::new(yaw.sin(), 0.0, yaw.cos());
    let target_speed = if handbrake { 0.0 } else { throttle * max_speed };
    let accel_rate = if handbrake {
        9.5
    } else if throttle.abs() > 0.05 {
        5.2
    } else {
        2.2 // Natural coasting deceleration when releasing GAS
    };
    let blended = forward_speed + (target_speed - forward_speed) * (dt * accel_rate).min(1.0);
    car_vel.x = new_fwd.x * blended;
    car_vel.z = new_fwd.z * blended;

    // GTA tire screech SFX on hard braking or high-speed drift turns
    *screech_cd = (*screech_cd - dt).max(0.0);
    if *screech_cd <= 0.0
        && ((handbrake && forward_speed.abs() > 10.5)
            || (steer.abs() > 0.65 && forward_speed.abs() > 19.5))
    {
        *screech_cd = 0.65;
        sfx.push(SfxEvent::TireScreech);
    }

    // GTA car crash impact SFX + camera rattle when slamming into buildings or traffic
    *crash_cd = (*crash_cd - dt).max(0.0);
    let current_spd = Vec2::new(car_vel.x, car_vel.z).length();
    if *prev_speed > 13.5 && (*prev_speed - forward_speed.abs()) > 9.0 && !handbrake && *crash_cd <= 0.0 {
        *crash_cd = 0.55;
        sfx.push(SfxEvent::CarCrash);
        if let Some(ref mut s) = shake {
            s.add(0.28);
        }
    }
    *prev_speed = current_spd;

    if let Ok((mut hero_pos, mut hero_tf, mut hero_vel)) = hero_q.single_mut() {
        let seated = car_pos.0 + Vec3::Y * 0.5;
        hero_pos.0 = seated;
        hero_tf.translation = seated;
        hero_vel.0 = car_vel.0;
    }
}

pub(crate) fn control_active_helicopter(
    time: Res<Time>,
    session: Res<GameSession>,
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
    if session.phase != GamePhase::Playing {
        return;
    }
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
    session: Res<GameSession>,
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
    if session.phase != GamePhase::Playing {
        return;
    }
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

    let paddle_steer: f32 =
        (if input.steer_left_held { 1.0 } else { 0.0 })
            - (if input.steer_right_held { 1.0 } else { 0.0 });
    let steer = if paddle_steer.abs() > 0.01 {
        paddle_steer
    } else {
        -input.move_axis.x
    };
    let throttle = if input.gas_held {
        1.0
    } else if input.brake_held {
        -0.65
    } else {
        input.move_axis.y
    };

    let (mut yaw, _, _) = Quat::from(*rot).to_euler(EulerRot::YXZ);
    yaw += steer * 1.45 * dt;
    *rot = Rotation::from(Quat::from_rotation_y(yaw));
    if pos.y <= 1.15 {
        pos.y = 1.1;
        if vel.y < 0.0 {
            vel.y = 0.0;
        }
    }
    ang.0 = Vec3::ZERO;

    let fwd = Vec3::new(-yaw.sin(), 0.0, -yaw.cos());
    let max_speed = if input.reel_held { 23.0 } else { 15.0 };
    let target_v = fwd * (throttle * max_speed);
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
    session: Res<GameSession>,
    active_vehicle: Res<ActiveVehicle>,
    mut input: ResMut<TouchInputState>,
    mut flash: ResMut<CannonFlash>,
    mut explosions: ResMut<ExplosionQueue>,
    mut sfx: ResMut<SfxQueue>,
    mut vitals: ResMut<PlayerVitals>,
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
    if session.phase != GamePhase::Playing {
        return;
    }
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
    sfx.push(SfxEvent::Explosion);
    vitals.add_wanted_heat(10.0);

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
    explosions.push(impact, 1.55, ExplosionKind::Fire);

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

/// Separate gunfire system using read-only `&Position` + `SpatialQuery` (zero B0001 conflict).
pub(crate) fn fire_hero_weapon(
    time: Res<Time>,
    session: Res<GameSession>,
    settings: Res<GameSettings>,
    active_vehicle: Res<ActiveVehicle>,
    mut input: ResMut<TouchInputState>,
    mut weapons: ResMut<WeaponLoadout>,
    mut vitals: ResMut<PlayerVitals>,
    mut explosions: ResMut<ExplosionQueue>,
    mut sfx: ResMut<SfxQueue>,
    spatial_query: SpatialQuery,
    hero_q: Query<(Entity, &Position), With<Hero>>,
    cam_q: Query<&Transform, (With<HeroCamera>, Without<Hero>)>,
    mut npcs_q: Query<(Entity, &mut NpcCitizen, &Transform), Without<Hero>>,
    mut cars_q: Query<
        (Entity, &mut TrafficCar, &Position, &mut LinearVelocity),
        (Without<Hero>, Without<NpcCitizen>, Without<DynamicProp>),
    >,
    mut props_q: Query<
        (Entity, &Position, &mut LinearVelocity),
        (
            With<DynamicProp>,
            Without<Hero>,
            Without<NpcCitizen>,
            Without<TrafficCar>,
        ),
    >,
    mut barrels_q: Query<
        (Entity, &mut ExplosiveBarrel, &Transform),
        (
            Without<Hero>,
            Without<NpcCitizen>,
            Without<TrafficCar>,
            Without<DynamicProp>,
        ),
    >,
) {
    let dt = time.delta_secs();
    weapons.fire_cooldown = (weapons.fire_cooldown - dt).max(0.0);

    if weapons.reload_timer > 0.0 {
        weapons.reload_timer = (weapons.reload_timer - dt).max(0.0);
        if weapons.reload_timer == 0.0 {
            let idx = weapons.active.index();
            let need = weapons.active.mag_size().saturating_sub(weapons.ammo[idx]);
            let take = need.min(weapons.reserve_ammo[idx]);
            weapons.ammo[idx] += take;
            weapons.reserve_ammo[idx] -= take;
        }
    }

    if input.weapon_switch_queued {
        input.weapon_switch_queued = false;
        weapons.active = weapons.next_owned();
        weapons.reload_timer = 0.0;
        sfx.push(SfxEvent::Reload);
    }

    if input.reload_queued {
        input.reload_queued = false;
        let active = weapons.active;
        if active.is_gun()
            && weapons.reload_timer <= 0.0
            && weapons.current_ammo() < active.mag_size()
            && weapons.current_reserve() > 0
        {
            weapons.reload_timer = if active == WeaponKind::Sniper {
                1.35
            } else {
                0.95
            };
            sfx.push(SfxEvent::Reload);
        }
    }

    let can_aim = session.phase == GamePhase::Playing
        && active_vehicle.entity.is_none()
        && !input.map_open
        && weapons.active.is_gun();
    weapons.aim_held = can_aim && input.aim_held;

    if !can_aim || !input.fire_held || weapons.fire_cooldown > 0.0 || weapons.reload_timer > 0.0 {
        return;
    }

    let active = weapons.active;
    let idx = active.index();
    if weapons.ammo[idx] == 0 {
        if weapons.reserve_ammo[idx] > 0 {
            weapons.reload_timer = if active == WeaponKind::Sniper {
                1.35
            } else {
                0.95
            };
            sfx.push(SfxEvent::Reload);
        }
        return;
    }

    let Ok((hero_entity, hero_pos)) = hero_q.single() else {
        return;
    };
    let Ok(cam_tf) = cam_q.single() else {
        return;
    };

    weapons.ammo[idx] -= 1;
    weapons.fire_cooldown = active.fire_interval();
    weapons.muzzle_flash_timer = 0.08;
    sfx.push(SfxEvent::Gunshot(active));

    let cam_origin = cam_tf.translation;
    let cam_fwd = cam_tf.forward().as_vec3();
    let cam_right = cam_tf.right().as_vec3();
    let cam_up = cam_tf.up().as_vec3();
    let muzzle = hero_pos.0 + Vec3::Y * 0.42 + cam_right * 0.36 + cam_fwd * 0.45;
    let filter = SpatialQueryFilter::default().with_excluded_entities([hero_entity]);
    let spread_scale = if weapons.aim_held { 0.35 } else { 1.0 };
    let base_spread = active.spread() * spread_scale;
    let range = active.range();
    let elapsed = time.elapsed_secs();

    // Compute zero-parallax camera-ray convergence aim_point (skipping behind hero)
    let hero_rel = (hero_pos.0 - cam_origin).dot(cam_fwd);
    let min_aim_t = (hero_rel + 0.5).max(1.0);
    let aim_point = if let Ok(c_dir) = Dir3::new(cam_fwd) {
        let mut target_t = range;
        if let Some(h) = spatial_query.cast_ray(cam_origin, c_dir, range, true, &filter) {
            if h.distance >= min_aim_t {
                target_t = h.distance;
            }
        }
        cam_origin + cam_fwd * target_t
    } else {
        muzzle + cam_fwd * range
    };
    let converged_fwd = (aim_point - muzzle).normalize_or(cam_fwd);

    let mut any_hit = false;
    let mut panic_near_shots = false;

    for pellet in 0..active.pellets() {
        let seed = elapsed * 31.7 + pellet as f32 * 1.91;
        let sx = (seed * 12.9898).sin() * base_spread;
        let sy = (seed * 78.233).cos() * base_spread;
        let aim_vec = (converged_fwd + cam_right * sx + cam_up * sy).normalize_or_zero();
        let Ok(dir) = Dir3::new(aim_vec) else {
            continue;
        };

        let world_hit = spatial_query.cast_ray(muzzle, dir, range, true, &filter);
        let mut best_dist = world_hit.map(|h| h.distance).unwrap_or(range);
        let mut hit_npc: Option<(Entity, bool)> = None;

        // Crisp head-sphere + vertical capsule check against alive Citizens & Hostile Guards
        for (npc_ent, npc, npc_tf) in &npcs_q {
            if npc.respawn_timer > 0.0 {
                continue;
            }
            let base = npc_tf.translation;

            // Head sphere (Y = base.y + 1.62, r = 0.30)
            let head_center = base + Vec3::Y * 1.62;
            let to_head = head_center - muzzle;
            let h_proj = to_head.dot(aim_vec);
            if h_proj > 0.4 && h_proj < best_dist {
                let ray_pt = muzzle + aim_vec * h_proj;
                if (ray_pt - head_center).length_squared() <= 0.30 * 0.30 {
                    best_dist = h_proj;
                    hit_npc = Some((npc_ent, true));
                    continue;
                }
            }

            // Torso capsule (0.15m..1.58m)
            let to_base = base + Vec3::Y * 0.92 - muzzle;
            let proj = to_base.dot(aim_vec);
            if proj > 0.4 && proj < best_dist {
                let ray_pt = muzzle + aim_vec * proj;
                let clamped_y = ray_pt.y.clamp(base.y + 0.15, base.y + 1.58);
                let capsule_pt = Vec3::new(base.x, clamped_y, base.z);
                let assist_bonus = if settings.aim_assist { 0.24 } else { 0.0 };
                let hit_radius = (if weapons.aim_held { 0.72 } else { 0.88 }) + assist_bonus;
                if (ray_pt - capsule_pt).length_squared() <= hit_radius * hit_radius {
                    best_dist = proj;
                    let is_head = ray_pt.y >= base.y + 1.42;
                    hit_npc = Some((npc_ent, is_head));
                }
            }
        }

        let end_pt = muzzle + aim_vec * best_dist;
        if weapons.tracers.len() >= 24 {
            weapons.tracers.remove(0);
        }
        weapons.tracers.push(BulletTracer {
            start: muzzle,
            end: end_pt,
            color: active.tracer_color(),
            timer: if active == WeaponKind::Railgun {
                0.22
            } else {
                0.08
            },
        });

        if let Some((npc_ent, is_headshot)) = hit_npc {
            if let Ok((_, mut npc, _)) = npcs_q.get_mut(npc_ent) {
                any_hit = true;
                panic_near_shots = true;
                let dmg = if is_headshot {
                    active.damage() * 2.2
                } else {
                    active.damage()
                };
                npc.health -= dmg;
                npc.panic_timer = 6.0;
                if npc.health <= 0.0 {
                    npc.respawn_timer = 14.0;
                    vitals.kills += 1;
                    if npc.hostile {
                        vitals.cash += if is_headshot { 225 } else { 150 };
                        vitals.add_wanted_heat(7.0);
                    } else {
                        vitals.cash += if is_headshot { 85 } else { 55 };
                        vitals.add_wanted_heat(24.0);
                    }
                }
            }
        } else if let Some(hit) = world_hit {
            let impulse = match active {
                WeaponKind::Railgun => 24.0,
                WeaponKind::Sniper => 14.0,
                WeaponKind::Shotgun => 7.5,
                WeaponKind::Rifle => 5.5,
                WeaponKind::Pistol => 4.0,
                WeaponKind::Smg => 2.5,
                WeaponKind::Rope => 0.0,
            };
            if let Ok((_, mut car, car_pos, mut vel)) = cars_q.get_mut(hit.entity) {
                any_hit = true;
                vel.0 += aim_vec * impulse + Vec3::Y * (impulse * 0.18);
                car.stun_timer = car.stun_timer.max(1.4);
                car.health -= active.damage() * 0.72;
                vitals.add_wanted_heat(4.0);
                if active == WeaponKind::Railgun {
                    explosions.push(end_pt, 0.85, ExplosionKind::Plasma);
                    sfx.push(SfxEvent::Explosion);
                }
                if car.health <= 0.0 {
                    car.health = 100.0;
                    car.stun_timer = 4.2;
                    vel.0 += Vec3::new(aim_vec.x * 14.0, 14.5, aim_vec.z * 14.0);
                    explosions.push(car_pos.0 + Vec3::Y * 0.8, 1.45, ExplosionKind::Fire);
                    sfx.push(SfxEvent::Explosion);
                    vitals.add_wanted_heat(18.0);
                    vitals.cash += 120;
                }
            } else if let Ok((_, _, mut vel)) = props_q.get_mut(hit.entity) {
                any_hit = true;
                vel.0 += aim_vec * (impulse * 1.4) + Vec3::Y * (impulse * 0.35);
                if active == WeaponKind::Railgun {
                    explosions.push(end_pt, 0.75, ExplosionKind::Plasma);
                }
            } else if let Ok((_, mut barrel, b_tf)) = barrels_q.get_mut(hit.entity) {
                if !barrel.exploded {
                    any_hit = true;
                    barrel.exploded = true;
                    barrel.respawn_timer = 18.0;
                    let b_pos = b_tf.translation + Vec3::Y * 0.7;
                    explosions.push(b_pos, 1.55, ExplosionKind::Fire);
                    sfx.push(SfxEvent::Explosion);
                    vitals.add_wanted_heat(14.0);
                    for (_, mut car, c_pos, mut c_vel) in &mut cars_q {
                        let off = c_pos.0 - b_pos;
                        let d = off.length();
                        if d < 18.0 {
                            let fall = (1.0 - d / 18.0).max(0.25);
                            let dir_xz = Vec3::new(off.x, 0.0, off.z).normalize_or(Vec3::X);
                            c_vel.0 += dir_xz * (22.0 * fall) + Vec3::Y * (13.0 * fall);
                            car.stun_timer = car.stun_timer.max(3.2);
                        }
                    }
                    for (_, mut npc, n_tf) in &mut npcs_q {
                        if npc.respawn_timer <= 0.0 && n_tf.translation.distance(b_pos) < 15.0 {
                            npc.health = 0.0;
                            npc.respawn_timer = 14.0;
                            vitals.kills += 1;
                            if npc.hostile {
                                vitals.cash += 150;
                            }
                        }
                    }
                }
            } else if active == WeaponKind::Railgun {
                explosions.push(end_pt, 0.8, ExplosionKind::Plasma);
            }
        }
    }

    if any_hit {
        weapons.hit_marker_timer = 0.18;
        sfx.push(SfxEvent::HitMarker);
    }

    // Gunfire startles nearby citizens
    if panic_near_shots || active == WeaponKind::Shotgun || active == WeaponKind::Railgun {
        for (_, mut npc, npc_tf) in &mut npcs_q {
            if !npc.hostile && npc_tf.translation.distance_squared(hero_pos.0) < 30.0 * 30.0 {
                npc.panic_timer = npc.panic_timer.max(5.0);
            }
        }
    }
}

pub(crate) fn apply_shockwave_slam(
    session: Res<GameSession>,
    mut input: ResMut<TouchInputState>,
    active_vehicle: Res<ActiveVehicle>,
    mut rope: ResMut<RopeState>,
    mut slam_flash: ResMut<SlamWaveFlash>,
    mut explosions: ResMut<ExplosionQueue>,
    mut sfx: ResMut<SfxQueue>,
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
    if session.phase != GamePhase::Playing || active_vehicle.entity.is_some() {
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

    sfx.push(SfxEvent::Slam);
    sfx.push(SfxEvent::Explosion);
    slam_flash.center = Vec3::new(hero_pos.x, (hero_pos.y - 0.95).max(0.15), hero_pos.z);
    slam_flash.max_time = 0.55;
    slam_flash.timer = 0.55;
    explosions.push(slam_flash.center, 1.15, ExplosionKind::Slam);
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

pub(crate) fn update_story_missions(
    mut session: ResMut<GameSession>,
    active_vehicle: Res<ActiveVehicle>,
    score: Res<CoreScore>,
    mut vitals: ResMut<PlayerVitals>,
    mut mission: ResMut<StoryMissionState>,
    mut sfx: ResMut<SfxQueue>,
    mut profile: Option<ResMut<PlayerProfileState>>,
    hero_q: Query<&Position, With<Hero>>,
) {
    if session.phase != GamePhase::Playing {
        return;
    }
    let Ok(hero_pos) = hero_q.single() else {
        return;
    };
    let hero_xz = Vec2::new(hero_pos.x, hero_pos.z);
    let (title, target_xz, reward) = mission.current_objective();
    let dist = hero_xz.distance(target_xz);

    let completed = match (mission.storyline, mission.stage) {
        (StorylineId::ShadowProtocol, 0) => dist < 9.5,
        (StorylineId::ShadowProtocol, 1) => vitals.kills >= mission.kills_at_stage_start + 2,
        (StorylineId::ShadowProtocol, _) => active_vehicle.kind == Some(VehicleKind::Helicopter),
        (StorylineId::StreetKing, 0) => active_vehicle
            .kind
            .map(|k| k.is_ground_car())
            .unwrap_or(false),
        (StorylineId::StreetKing, 1) => dist < 14.0,
        (StorylineId::StreetKing, _) => {
            active_vehicle.kind == Some(VehicleKind::Tank) || dist < 10.0
        }
        (StorylineId::CityGuardian, 0) => vitals.kills >= mission.kills_at_stage_start + 1,
        (StorylineId::CityGuardian, 1) => score.collected >= mission.cores_at_stage_start + 3,
        (StorylineId::CityGuardian, _) => dist < 12.0,
    };

    if completed {
        let prev_storyline = mission.storyline;
        let prev_stage = mission.stage;
        let was_full_arc = prev_stage >= 2;
        let kills = vitals.kills;
        mission.advance_stage(&mut vitals, kills, score.collected);
        sfx.push(SfxEvent::MissionComplete);
        if let Some(ref mut p) = profile {
            p.record_mission_completion(prev_storyline, prev_stage, title, reward, was_full_arc);
            if p.auto_victory_overlay && was_full_arc {
                session.phase = GamePhase::Victory;
            }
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
    session: Res<GameSession>,
    rope: Res<RopeState>,
    waypoint: Res<WaypointState>,
    weapons: Res<WeaponLoadout>,
    mission: Res<StoryMissionState>,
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

    // Bullet tracers (hero guns + hostile syndicate fire)
    for tracer in &weapons.tracers {
        gizmos.line(tracer.start, tracer.end, tracer.color);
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

    // Active Story Mission 3D pulsing objective beacon
    if session.phase == GamePhase::Playing {
        let (_, m_pt, _) = mission.current_objective();
        let pulse = 1.8 + (time.elapsed_secs() * 3.5).sin() * 0.45;
        let base = Vec3::new(m_pt.x, 0.3, m_pt.y);
        let top = Vec3::new(m_pt.x, 75.0, m_pt.y);
        let col = Color::srgb(0.98, 0.80, 0.16);
        let rot_flat = Quat::from_rotation_x(std::f32::consts::FRAC_PI_2);
        gizmos.line(base, top, col);
        gizmos.circle(Isometry3d::new(base + Vec3::Y * 0.2, rot_flat), pulse * 1.4, col);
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
