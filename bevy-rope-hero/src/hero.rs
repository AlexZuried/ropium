use avian3d::prelude::*;
use bevy::core_pipeline::tonemapping::Tonemapping;
use bevy::light::cluster::ClusterConfig;
use bevy::prelude::*;

use crate::assets_loader::{
    build_full_character_anim_graph, tracked_glb_scene_root, CharAnimState, GlbCharacterAnim,
    TrackedGlbAssets, GLB_CHAR_HERO, GLB_CHAR_HERO_BRUTUS, GLB_CHAR_HERO_KIRA, GLB_CHAR_HERO_NOVA,
    GLB_WEAPON_PISTOL, GLB_WEAPON_RAILGUN, GLB_WEAPON_SHOTGUN, GLB_WEAPON_SMG,
};
use crate::city::is_in_deep_water;
use crate::explosions::CameraShake;
use crate::game_state::{
    CharacterId, GamePhase, GameSession, GameSettings, PlayerVitals, SelectedCharacter, WeaponKind,
    WeaponLoadout,
};
use crate::physics::{ActiveVehicle, RopeState, VehicleKind};
use crate::touch_controls::TouchInputState;
use crate::world_data::validate_player_spawn;
use crate::world_map::DEFAULT_PLAYER_SPAWN_XZ;
use crate::world_streaming::FloatingOrigin;

#[derive(Component)]
pub struct Hero;

/// Child visual rig shifted down by -1.0m so boots stand directly on the ground
/// at the bottom of `Collider::capsule(0.45, 1.1)` and yaw rotation never fights
/// Avian3D's `TransformInterpolation` on the `RigidBody` root.
#[derive(Component)]
pub struct HeroVisualRoot;

/// Marker on the spawned animated `.glb` character scene child under `HeroVisualRoot`.
#[derive(Component)]
pub struct HeroGlbCharacter;

/// Marker on each 3D `.glb` weapon mounted at the hero's right hand.
#[derive(Component)]
pub(crate) struct HeroWeaponGlb(pub WeaponKind);

#[derive(Component, Default)]
pub struct HeroCamera {
    pub yaw: f32,
    pub pitch: f32,
    pub manual_look_timer: f32,
}

pub struct HeroPlugin;

impl Plugin for HeroPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, spawn_hero_and_camera).add_systems(
            Update,
            (
                sync_character_appearance,
                update_hero_visibility_and_orientation,
                animate_hero_limbs,
                update_third_person_camera,
            ),
        );
    }
}

fn glb_path_for_character(id: CharacterId) -> &'static str {
    match id {
        CharacterId::Vex => GLB_CHAR_HERO,
        CharacterId::Kira => GLB_CHAR_HERO_KIRA,
        CharacterId::Brutus => GLB_CHAR_HERO_BRUTUS,
        CharacterId::Nova => GLB_CHAR_HERO_NOVA,
    }
}

fn spawn_hero_glb_child(
    parent: &mut ChildSpawnerCommands,
    asset_server: &AssetServer,
    tracker: &mut TrackedGlbAssets,
    graphs: &mut Assets<AnimationGraph>,
    char_id: CharacterId,
) {
    let char_path = glb_path_for_character(char_id);
    // PBR tactical operative (Soldier.glb): 0=Idle, 1=Run, 2=TPose, 3=Walk; model faces -Z (Bevy forward)
    let (graph_handle, idle_node, walk_node, run_node, jump_node) =
        build_full_character_anim_graph(asset_server, graphs, char_path, 0, Some(3), Some(1), Some(1));

    parent.spawn((
        HeroGlbCharacter,
        tracked_glb_scene_root(asset_server, tracker, char_path),
        // Soldier.glb natively faces -Z, matching Bevy forward without rotating PI
        Transform::IDENTITY.with_scale(Vec3::ONE),
        GlbCharacterAnim {
            graph_handle,
            idle_node,
            walk_node,
            run_node,
            jump_node,
            desired_state: CharAnimState::Idle,
            active_state: CharAnimState::Idle,
            player_entity: None,
        },
    ));
}

fn spawn_hero_and_camera(
    mut commands: Commands,
    asset_server: Res<AssetServer>,
    mut tracked: ResMut<TrackedGlbAssets>,
    mut graphs: ResMut<Assets<AnimationGraph>>,
    selected: Res<SelectedCharacter>,
) {
    let (spawn_x, spawn_z) = DEFAULT_PLAYER_SPAWN_XZ;
    let spawn_surface = validate_player_spawn(spawn_x, spawn_z)
        .unwrap_or_else(|error| panic!("configured player spawn is invalid: {error:?}"));
    let spawn_position = Vec3::new(spawn_x, spawn_surface.height_m + 2.2, spawn_z);

    commands
        .spawn((
            Hero,
            Transform::from_translation(spawn_position),
            Visibility::Visible,
            RigidBody::Dynamic,
            TransformInterpolation,
            SweptCcd::default(),
            Collider::capsule(0.45, 1.1),
            LockedAxes::ROTATION_LOCKED,
            Mass(75.0),
            LinearDamping(0.22),
            Friction::new(0.4),
        ))
        .with_children(|root| {
            root.spawn((
                HeroVisualRoot,
                Transform::from_xyz(0.0, -1.0, 0.0),
                Visibility::Inherited,
            ))
            .with_children(|parent| {
                // Real animated GTA `.glb` character model
                spawn_hero_glb_child(parent, &asset_server, &mut tracked, &mut graphs, selected.id);

                // Real 3D `.glb` GTA Weapons mounted at the hero's right-hand holster/aim position
                // Weapons are oriented along +X in source GLB; rotate +PI/2 around Y so barrel points -Z (forward)
                let weapon_specs: [(WeaponKind, &str, Vec3, f32); 6] = [
                    (
                        WeaponKind::Pistol,
                        GLB_WEAPON_PISTOL,
                        Vec3::new(0.28, 0.96, -0.14),
                        0.15,
                    ),
                    (
                        WeaponKind::Smg,
                        GLB_WEAPON_SMG,
                        Vec3::new(0.28, 0.96, -0.18),
                        0.14,
                    ),
                    (
                        WeaponKind::Shotgun,
                        GLB_WEAPON_SHOTGUN,
                        Vec3::new(0.28, 0.96, -0.22),
                        0.15,
                    ),
                    (
                        WeaponKind::Rifle,
                        GLB_WEAPON_SMG,
                        Vec3::new(0.29, 0.97, -0.24),
                        0.19,
                    ),
                    (
                        WeaponKind::Sniper,
                        GLB_WEAPON_RAILGUN,
                        Vec3::new(0.29, 0.98, -0.28),
                        0.48,
                    ),
                    (
                        WeaponKind::Railgun,
                        GLB_WEAPON_RAILGUN,
                        Vec3::new(0.29, 0.98, -0.25),
                        0.42,
                    ),
                ];

                for (kind, path, pos, scale) in weapon_specs {
                    parent.spawn((
                        HeroWeaponGlb(kind),
                        tracked_glb_scene_root(&asset_server, &mut tracked, path),
                        Transform::from_translation(pos)
                            .with_rotation(Quat::from_rotation_y(std::f32::consts::FRAC_PI_2))
                            .with_scale(Vec3::splat(scale)),
                        Visibility::Hidden,
                    ));
                }
            });
        });

    commands.spawn((
        HeroCamera {
            yaw: 0.0,
            pitch: -0.08,
            manual_look_timer: 0.0,
        },
        Camera3d::default(),
        Msaa::Off,
        Tonemapping::AcesFitted,
        ClusterConfig::Single,
        DistanceFog {
            color: Color::srgba(0.72, 0.81, 0.90, 1.0),
            directional_light_color: Color::srgba(1.0, 0.92, 0.78, 0.45),
            directional_light_exponent: 20.0,
            falloff: FogFalloff::Linear {
                start: 1800.0,
                end: 13_500.0,
            },
        },
        Projection::Perspective(PerspectiveProjection {
            fov: 66.0_f32.to_radians(),
            far: 16_500.0,
            ..default()
        }),
        Transform::from_translation(spawn_position + Vec3::new(0.0, 3.3, 10.5))
            .looking_at(spawn_position + Vec3::Y * -0.6, Vec3::Y),
    ));
}

fn sync_character_appearance(
    mut commands: Commands,
    mut selected: ResMut<SelectedCharacter>,
    mut vitals: ResMut<PlayerVitals>,
    weapons: Res<WeaponLoadout>,
    asset_server: Option<Res<AssetServer>>,
    mut tracked: Option<ResMut<TrackedGlbAssets>>,
    mut graphs: Option<ResMut<Assets<AnimationGraph>>>,
    rig_q: Query<Entity, With<HeroVisualRoot>>,
    old_char_q: Query<Entity, With<HeroGlbCharacter>>,
    hero_tf_q: Query<&Transform, With<Hero>>,
    origin: Option<Res<FloatingOrigin>>,
    mut gun_q: Query<(&HeroWeaponGlb, &mut Visibility)>,
) {
    if selected.dirty {
        selected.dirty = false;
        let profile = selected.id.profile();
        vitals.sync_for_character(profile);

        if let (Some(server), Some(tracker), Some(anim_graphs), Ok(rig_ent)) = (
            asset_server.as_deref(),
            tracked.as_deref_mut(),
            graphs.as_deref_mut(),
            rig_q.single(),
        ) {
            for ent in &old_char_q {
                commands.entity(ent).despawn();
            }
            let char_id = selected.id;
            commands.entity(rig_ent).with_children(|parent| {
                spawn_hero_glb_child(parent, server, tracker, anim_graphs, char_id);
            });
        }
    }

    let off = origin.as_deref().map(|o| o.offset).unwrap_or(Vec3::ZERO);
    let swimming = hero_tf_q
        .single()
        .map(|tf| {
            is_in_deep_water(tf.translation.x + off.x, tf.translation.z + off.z)
                && tf.translation.y < 1.2
        })
        .unwrap_or(false);

    for (w_glb, mut vis) in &mut gun_q {
        let should_show = !swimming && weapons.active == w_glb.0;
        let target = if should_show {
            Visibility::Inherited
        } else {
            Visibility::Hidden
        };
        if *vis != target {
            *vis = target;
        }
    }
}

pub(crate) fn update_hero_visibility_and_orientation(
    time: Res<Time>,
    vehicle: Res<ActiveVehicle>,
    weapons: Res<WeaponLoadout>,
    cam_q: Query<&HeroCamera>,
    mut hero_q: Query<(&LinearVelocity, &mut Visibility), With<Hero>>,
    mut rig_q: Query<&mut Transform, With<HeroVisualRoot>>,
) {
    let Ok((vel, mut vis)) = hero_q.single_mut() else {
        return;
    };

    if vehicle.entity.is_some() {
        if *vis != Visibility::Hidden {
            *vis = Visibility::Hidden;
        }
        return;
    }
    if *vis != Visibility::Visible {
        *vis = Visibility::Visible;
    }

    if let Ok(mut rig_tf) = rig_q.single_mut() {
        if weapons.aim_held || weapons.muzzle_flash_timer > 0.0 {
            if let Ok(cam) = cam_q.single() {
                let target_rot = Quat::from_rotation_y(cam.yaw);
                rig_tf.rotation = rig_tf
                    .rotation
                    .slerp(target_rot, (time.delta_secs() * 18.0).min(1.0));
                return;
            }
        }
        let planar = Vec3::new(vel.x, 0.0, vel.z);
        if planar.length_squared() > 0.8 {
            let target_rot = Transform::IDENTITY
                .looking_to(planar.normalize(), Vec3::Y)
                .rotation;
            rig_tf.rotation = rig_tf
                .rotation
                .slerp(target_rot, (time.delta_secs() * 12.0).min(1.0));
        }
    }
}

pub(crate) fn animate_hero_limbs(
    time: Res<Time>,
    rope: Res<RopeState>,
    vehicle: Res<ActiveVehicle>,
    weapons: Res<WeaponLoadout>,
    origin: Option<Res<FloatingOrigin>>,
    cam_q: Query<&HeroCamera>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut rig_q: Query<&mut Transform, (With<HeroVisualRoot>, Without<Hero>, Without<HeroWeaponGlb>)>,
    mut anim_q: Query<&mut GlbCharacterAnim, With<HeroGlbCharacter>>,
    mut gun_q: Query<(&HeroWeaponGlb, &mut Transform), (Without<Hero>, Without<HeroVisualRoot>)>,
) {
    if vehicle.entity.is_some() {
        return;
    }
    let Ok((hero_tf, vel)) = hero_q.single() else {
        return;
    };
    let planar_speed = Vec2::new(vel.x, vel.z).length();
    let off = origin.as_deref().map(|o| o.offset).unwrap_or(Vec3::ZERO);
    let swimming = is_in_deep_water(hero_tf.translation.x + off.x, hero_tf.translation.z + off.z)
        && hero_tf.translation.y < 1.2;
    let airborne = !swimming && (vel.y.abs() > 2.1 || rope.active);

    let desired = if swimming {
        if planar_speed > 0.6 {
            CharAnimState::Walk
        } else {
            CharAnimState::Idle
        }
    } else if airborne {
        CharAnimState::Jump
    } else if planar_speed > 11.5 {
        CharAnimState::Run
    } else if planar_speed > 0.9 {
        CharAnimState::Walk
    } else {
        CharAnimState::Idle
    };

    for mut anim in &mut anim_q {
        anim.desired_state = desired;
    }

    // Realistic freestyle crawl / treading-water body posture on the visual rig
    if let Ok(mut rig_tf) = rig_q.single_mut() {
        if swimming {
            let t = time.elapsed_secs();
            let stroke = if planar_speed > 0.6 {
                (t * 5.2).sin()
            } else {
                (t * 2.4).sin()
            };
            let target_y = if planar_speed > 0.6 {
                -0.62 + stroke.abs() * 0.08
            } else {
                -0.88 + stroke * 0.08
            };
            rig_tf.translation.y += (target_y - rig_tf.translation.y) * 0.16;
            let (yaw, _, _) = rig_tf.rotation.to_euler(EulerRot::YXZ);
            let swim_pitch = if planar_speed > 0.6 { -1.18 } else { -0.14 };
            let swim_roll = if planar_speed > 0.6 { stroke * 0.18 } else { 0.0 };
            rig_tf.rotation = Quat::from_euler(EulerRot::YXZ, yaw, swim_pitch, swim_roll);
        } else {
            rig_tf.translation.y += (-1.0 - rig_tf.translation.y) * 0.22;
        }
    }

    // Dynamic 3D weapon aim pitch, tight hand-locked idle carry, recoil kickback, and reload tilt
    let aim_pitch = cam_q
        .single()
        .map(|c| c.pitch.clamp(-0.65, 0.55))
        .unwrap_or(0.0);
    let aiming = !swimming && (weapons.aim_held || weapons.muzzle_flash_timer > 0.0);
    let recoil_t = (weapons.muzzle_flash_timer / 0.08).clamp(0.0, 1.0);
    let reloading = weapons.reload_timer > 0.0;
    let reload_dip = if reloading {
        ((1.0 - (weapons.reload_timer / 0.95).clamp(0.0, 1.0)) * std::f32::consts::PI).sin()
    } else {
        0.0
    };

    for (w_glb, mut tf) in &mut gun_q {
        if weapons.active != w_glb.0 {
            continue;
        }
        let idle_z = match w_glb.0 {
            WeaponKind::Pistol => -0.12,
            WeaponKind::Smg => -0.16,
            WeaponKind::Shotgun => -0.20,
            WeaponKind::Rifle => -0.22,
            WeaponKind::Sniper => -0.26,
            WeaponKind::Railgun => -0.24,
            WeaponKind::Rope => -0.12,
        };
        let ads_z = match w_glb.0 {
            WeaponKind::Pistol => -0.34,
            WeaponKind::Smg => -0.44,
            WeaponKind::Shotgun => -0.50,
            WeaponKind::Rifle => -0.48,
            WeaponKind::Sniper => -0.56,
            WeaponKind::Railgun => -0.52,
            WeaponKind::Rope => -0.34,
        };
        let recoil_kick_z = match w_glb.0 {
            WeaponKind::Shotgun | WeaponKind::Sniper | WeaponKind::Railgun => 0.14 * recoil_t,
            _ => 0.08 * recoil_t,
        };
        let recoil_rise = match w_glb.0 {
            WeaponKind::Shotgun | WeaponKind::Sniper | WeaponKind::Railgun => 0.24 * recoil_t,
            _ => 0.14 * recoil_t,
        };
        let x_pos = if aiming { 0.24 } else { 0.28 };
        let y_pos = if aiming { 1.38 } else { 0.96 } - reload_dip * 0.18;
        let z_pos = (if aiming { ads_z } else { idle_z }) + recoil_kick_z + reload_dip * 0.12;
        tf.translation = Vec3::new(x_pos, y_pos, z_pos);

        let pitch_rot = if reloading {
            -0.55 * reload_dip
        } else if aiming {
            aim_pitch + recoil_rise
        } else {
            -0.62 + recoil_rise
        };
        let roll_rot = if reloading { 0.45 * reload_dip } else { 0.0 };
        tf.rotation = Quat::from_rotation_y(std::f32::consts::FRAC_PI_2)
            * Quat::from_euler(EulerRot::XYZ, roll_rot, 0.0, pitch_rot);
    }
}

pub(crate) fn update_third_person_camera(
    time: Res<Time>,
    session: Res<GameSession>,
    settings: Res<GameSettings>,
    input: Res<TouchInputState>,
    vehicle: Res<ActiveVehicle>,
    weapons: Res<WeaponLoadout>,
    shake: Option<Res<CameraShake>>,
    mut prev_vehicle: Local<Option<Entity>>,
    hero_q: Query<(&Transform, &LinearVelocity), (With<Hero>, Without<HeroCamera>)>,
    veh_tf_q: Query<(&Transform, Option<&LinearVelocity>), (Without<Hero>, Without<HeroCamera>)>,
    mut cam_q: Query<(&mut HeroCamera, &mut Transform, &mut Projection)>,
) {
    let Ok((hero_tf, hero_vel)) = hero_q.single() else {
        return;
    };
    let Ok((mut cam, mut cam_tf, mut proj)) = cam_q.single_mut() else {
        return;
    };

    let dt = time.delta_secs().min(0.05);

    // Immediately align camera behind newly entered vehicle
    if *prev_vehicle != vehicle.entity {
        *prev_vehicle = vehicle.entity;
        cam.manual_look_timer = 0.0;
    }

    if session.phase != GamePhase::Playing {
        // Cinematic slow orbit around the hero on the ROPIUM title/loading/wasted screen
        cam.yaw += dt * 0.28;
        cam.pitch = -0.16;
    } else if !input.map_open {
        if input.look_delta.length_squared() > 0.0001 {
            let sens = settings.look_sensitivity.clamp(0.4, 2.2)
                * if weapons.aim_held { 0.58 } else { 1.0 };
            cam.yaw -= input.look_delta.x * 0.0055 * sens;
            cam.pitch = (cam.pitch - input.look_delta.y * 0.0042 * sens).clamp(-1.05, 0.58);
            cam.manual_look_timer = 1.45;
        } else if cam.manual_look_timer > 0.0 {
            cam.manual_look_timer = (cam.manual_look_timer - dt).max(0.0);
        }

        // GTA Auto-Follow Driving Camera: smoothly swings behind cars, bikes, police cruisers, and tanks
        if cam.manual_look_timer <= 0.0 {
            if let (Some(ent), Some(kind)) = (vehicle.entity, vehicle.kind) {
                if kind.uses_driving_pedals() {
                    if let Ok((veh_tf, veh_vel)) = veh_tf_q.get(ent) {
                        let (veh_yaw, _, _) = veh_tf.rotation.to_euler(EulerRot::YXZ);
                        // Ground cars move along +Z (camera behind = veh_yaw + PI); Tank moves along -Z (camera behind = veh_yaw)
                        let target_yaw = if kind == VehicleKind::Tank {
                            veh_yaw
                        } else {
                            veh_yaw + std::f32::consts::PI
                        };
                        let diff = (target_yaw - cam.yaw + std::f32::consts::PI)
                            .rem_euclid(std::f32::consts::TAU)
                            - std::f32::consts::PI;
                        let veh_speed = veh_vel
                            .map(|v| Vec2::new(v.x, v.z).length())
                            .unwrap_or(0.0);
                        let align_rate = if veh_speed > 1.5 {
                            (3.8 + veh_speed * 0.14).min(7.8)
                        } else {
                            3.2
                        };
                        let align_alpha = 1.0 - (-align_rate * dt).exp();
                        cam.yaw += diff * align_alpha;
                        cam.pitch += (-0.18 - cam.pitch) * (1.0 - (-3.5 * dt).exp());
                    }
                }
            }
        }
    }

    let aiming = session.phase == GamePhase::Playing
        && vehicle.entity.is_none()
        && (weapons.aim_held || (input.aim_held && weapons.active.is_gun()));

    let (dist, lift, pivot_y, side_offset) = if aiming {
        (3.45, 0.0, 1.48, 0.72)
    } else {
        match vehicle.kind {
            Some(VehicleKind::Helicopter) => (18.5, 3.6, 2.2, 0.0),
            Some(VehicleKind::Tank) => (14.5, 2.2, 2.4, 0.0),
            Some(VehicleKind::Bike) => (9.2, 1.4, 1.4, 0.0),
            Some(VehicleKind::Supercar | VehicleKind::Car | VehicleKind::Police) => {
                (11.8, 1.8, 1.7, 0.0)
            }
            None => (8.8, 0.55, 1.05, 0.0),
        }
    };

    let focus_pos = vehicle
        .entity
        .and_then(|ent| veh_tf_q.get(ent).ok())
        .map(|(tf, _)| tf.translation)
        .unwrap_or(hero_tf.translation);

    let rot = Quat::from_euler(EulerRot::YXZ, cam.yaw, cam.pitch, 0.0);
    let target_pivot = focus_pos + Vec3::Y * pivot_y + rot * Vec3::new(side_offset, 0.0, 0.0);
    let desired_pos = target_pivot + rot * Vec3::new(0.0, lift, dist);

    let alpha = 1.0 - (-16.0 * dt).exp();
    let shake_off = shake.map(|s| s.offset()).unwrap_or(Vec3::ZERO);
    if cam_tf.translation.distance_squared(desired_pos) > 400.0 {
        cam_tf.translation = desired_pos + shake_off;
    } else {
        cam_tf.translation = cam_tf.translation.lerp(desired_pos, alpha) + shake_off;
    }
    if aiming {
        let aim_point = cam_tf.translation + rot * Vec3::new(0.0, 0.0, -45.0);
        cam_tf.look_at(aim_point + shake_off * 0.35, Vec3::Y);
    } else {
        cam_tf.look_at(target_pivot + shake_off * 0.35, Vec3::Y);
    }

    if let Projection::Perspective(ref mut perspective) = *proj {
        let speed = hero_vel.length();
        let target_fov = if aiming {
            if weapons.active == WeaponKind::Sniper {
                20.0_f32.to_radians()
            } else if weapons.active == WeaponKind::Railgun {
                36.0_f32.to_radians()
            } else {
                48.0_f32.to_radians()
            }
        } else {
            (66.0 + (speed * 0.42).min(18.0)).to_radians()
        };
        perspective.fov = perspective.fov.lerp(target_fov, alpha);
    }
}
