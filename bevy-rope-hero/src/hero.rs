use avian3d::prelude::*;
use bevy::core_pipeline::tonemapping::Tonemapping;
use bevy::light::cluster::ClusterConfig;
use bevy::prelude::*;

use crate::physics::{ActiveVehicle, RopeState, VehicleKind};
use crate::touch_controls::TouchInputState;

#[derive(Component)]
pub struct Hero;

/// Child visual rig shifted down by -1.0m so boots stand directly on the ground
/// at the bottom of `Collider::capsule(0.45, 1.1)` and yaw rotation never fights
/// Avian3D's `TransformInterpolation` on the `RigidBody` root.
#[derive(Component)]
pub struct HeroVisualRoot;

#[derive(Component)]
pub struct HeroCamera {
    pub yaw: f32,
    pub pitch: f32,
}

#[derive(Component)]
pub(crate) struct HeroLimb {
    kind: LimbKind,
}

#[derive(Clone, Copy)]
enum LimbKind {
    LeftLeg,
    RightLeg,
    LeftArm,
    RightArm,
    Cape,
    Torso,
}

pub struct HeroPlugin;

impl Plugin for HeroPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, spawn_hero_and_camera).add_systems(
            Update,
            (
                update_hero_visibility_and_orientation,
                animate_hero_limbs,
                update_third_person_camera,
            ),
        );
    }
}

fn spawn_hero_and_camera(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let unit_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let head_mesh = meshes.add(Sphere::new(0.21));

    let armor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.36, 0.84),
        metallic: 0.45,
        perceptual_roughness: 0.35,
        ..default()
    });
    let suit_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.11, 0.20),
        perceptual_roughness: 0.78,
        ..default()
    });
    let gold_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.65, 0.08),
        unlit: true,
        ..default()
    });
    let visor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.22, 0.92, 1.0),
        unlit: true,
        ..default()
    });
    let cape_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.80, 0.11, 0.13),
        perceptual_roughness: 0.85,
        ..default()
    });

    commands
        .spawn((
            Hero,
            Transform::from_xyz(0.0, 2.2, 0.0),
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
            // Visual rig shifted down -1.0m to match capsule bottom (half_len 0.55 + radius 0.45 = 1.0m)
            root.spawn((
                HeroVisualRoot,
                Transform::from_xyz(0.0, -1.0, 0.0),
                Visibility::Inherited,
            ))
            .with_children(|parent| {
                // Pelvis & Gold Belt
                parent.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(suit_mat.clone()),
                    Transform::from_xyz(0.0, 0.86, 0.0).with_scale(Vec3::new(0.48, 0.22, 0.30)),
                ));
                parent.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(gold_mat.clone()),
                    Transform::from_xyz(0.0, 0.97, 0.0).with_scale(Vec3::new(0.51, 0.09, 0.32)),
                ));

                // Articulated Legs + Armored Boots (bottom at y = 0.0 in visual rig)
                for (is_left, x_off) in [(true, -0.15_f32), (false, 0.15_f32)] {
                    parent
                        .spawn((
                            HeroLimb {
                                kind: if is_left {
                                    LimbKind::LeftLeg
                                } else {
                                    LimbKind::RightLeg
                                },
                            },
                            Transform::from_xyz(x_off, 0.82, 0.0),
                            Visibility::Inherited,
                        ))
                        .with_children(|leg| {
                            leg.spawn((
                                Mesh3d(unit_cube.clone()),
                                MeshMaterial3d(suit_mat.clone()),
                                Transform::from_xyz(0.0, -0.32, 0.0)
                                    .with_scale(Vec3::new(0.20, 0.62, 0.22)),
                            ));
                            leg.spawn((
                                Mesh3d(unit_cube.clone()),
                                MeshMaterial3d(armor_mat.clone()),
                                Transform::from_xyz(0.0, -0.70, -0.04)
                                    .with_scale(Vec3::new(0.22, 0.24, 0.32)),
                            ));
                        });
                }

                // Articulated Upper Body
                parent
                    .spawn((
                        HeroLimb {
                            kind: LimbKind::Torso,
                        },
                        Transform::from_xyz(0.0, 1.0, 0.0),
                        Visibility::Inherited,
                    ))
                    .with_children(|torso| {
                        torso.spawn((
                            Mesh3d(unit_cube.clone()),
                            MeshMaterial3d(armor_mat.clone()),
                            Transform::from_xyz(0.0, 0.32, 0.0)
                                .with_scale(Vec3::new(0.58, 0.64, 0.35)),
                        ));
                        torso.spawn((
                            Mesh3d(unit_cube.clone()),
                            MeshMaterial3d(visor_mat.clone()),
                            Transform::from_xyz(0.0, 0.36, -0.18)
                                .with_scale(Vec3::new(0.18, 0.18, 0.08)),
                        ));
                        for px in [-0.36_f32, 0.36_f32] {
                            torso.spawn((
                                Mesh3d(unit_cube.clone()),
                                MeshMaterial3d(gold_mat.clone()),
                                Transform::from_xyz(px, 0.56, 0.0)
                                    .with_scale(Vec3::new(0.22, 0.18, 0.32)),
                            ));
                        }
                        torso.spawn((
                            Mesh3d(head_mesh.clone()),
                            MeshMaterial3d(armor_mat.clone()),
                            Transform::from_xyz(0.0, 0.82, 0.0),
                        ));
                        torso.spawn((
                            Mesh3d(unit_cube.clone()),
                            MeshMaterial3d(visor_mat.clone()),
                            Transform::from_xyz(0.0, 0.84, -0.15)
                                .with_scale(Vec3::new(0.30, 0.09, 0.16)),
                        ));

                        for (is_left, ax) in [(true, -0.38_f32), (false, 0.38_f32)] {
                            torso
                                .spawn((
                                    HeroLimb {
                                        kind: if is_left {
                                            LimbKind::LeftArm
                                        } else {
                                            LimbKind::RightArm
                                        },
                                    },
                                    Transform::from_xyz(ax, 0.54, 0.0),
                                    Visibility::Inherited,
                                ))
                                .with_children(|arm| {
                                    arm.spawn((
                                        Mesh3d(unit_cube.clone()),
                                        MeshMaterial3d(suit_mat.clone()),
                                        Transform::from_xyz(0.0, -0.26, 0.0)
                                            .with_scale(Vec3::new(0.17, 0.54, 0.17)),
                                    ));
                                    if !is_left {
                                        arm.spawn((
                                            Mesh3d(unit_cube.clone()),
                                            MeshMaterial3d(gold_mat.clone()),
                                            Transform::from_xyz(0.0, -0.46, -0.04)
                                                .with_scale(Vec3::new(0.22, 0.22, 0.22)),
                                        ));
                                    }
                                });
                        }

                        torso
                            .spawn((
                                HeroLimb {
                                    kind: LimbKind::Cape,
                                },
                                Transform::from_xyz(0.0, 0.58, 0.19),
                                Visibility::Inherited,
                            ))
                            .with_children(|cape| {
                                cape.spawn((
                                    Mesh3d(unit_cube.clone()),
                                    MeshMaterial3d(cape_mat.clone()),
                                    Transform::from_xyz(0.0, -0.52, 0.0)
                                        .with_scale(Vec3::new(0.56, 1.05, 0.04)),
                                ));
                            });
                    });
            });
        });

    // Mobile-optimized Camera3d: Msaa::Off + Tonemapping::Reinhard + ClusterConfig::Single + tight far clip
    // No DistanceFog shader cost on PowerVR GE8320 / WebGL2
    commands.spawn((
        HeroCamera {
            yaw: 0.0,
            pitch: -0.18,
        },
        Camera3d::default(),
        Msaa::Off,
        Tonemapping::Reinhard,
        ClusterConfig::Single,
        Projection::Perspective(PerspectiveProjection {
            fov: 66.0_f32.to_radians(),
            far: 195.0,
            ..default()
        }),
        Transform::from_xyz(0.0, 5.5, 10.5).looking_at(Vec3::Y * 1.6, Vec3::Y),
    ));
}

pub(crate) fn update_hero_visibility_and_orientation(
    time: Res<Time>,
    vehicle: Res<ActiveVehicle>,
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

    let planar = Vec3::new(vel.x, 0.0, vel.z);
    if planar.length_squared() > 0.8 {
        if let Ok(mut rig_tf) = rig_q.single_mut() {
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
    hero_q: Query<&LinearVelocity, With<Hero>>,
    mut limbs_q: Query<(&HeroLimb, &mut Transform)>,
) {
    if vehicle.entity.is_some() {
        return;
    }
    let Ok(vel) = hero_q.single() else {
        return;
    };
    let t = time.elapsed_secs();
    let alpha = (time.delta_secs() * 14.0).min(1.0);
    let planar_speed = Vec2::new(vel.x, vel.z).length();
    let airborne = vel.y.abs() > 1.8;

    for (limb, mut tf) in &mut limbs_q {
        let target_x = match limb.kind {
            LimbKind::LeftLeg => {
                if rope.active {
                    -0.42
                } else if airborne {
                    0.35
                } else if planar_speed > 0.8 {
                    (t * (7.5 + planar_speed * 0.4)).sin() * (0.25 + planar_speed * 0.035).min(0.85)
                } else {
                    0.0
                }
            }
            LimbKind::RightLeg => {
                if rope.active {
                    0.28
                } else if airborne {
                    -0.30
                } else if planar_speed > 0.8 {
                    -(t * (7.5 + planar_speed * 0.4)).sin()
                        * (0.25 + planar_speed * 0.035).min(0.85)
                } else {
                    0.0
                }
            }
            LimbKind::LeftArm => {
                if rope.active {
                    -0.45
                } else if airborne {
                    0.65
                } else if planar_speed > 0.8 {
                    -(t * (7.5 + planar_speed * 0.4)).sin() * 0.65
                } else {
                    (t * 2.2).sin() * 0.04
                }
            }
            LimbKind::RightArm => {
                if rope.active {
                    std::f32::consts::PI * 0.82
                } else if airborne {
                    0.65
                } else if planar_speed > 0.8 {
                    (t * (7.5 + planar_speed * 0.4)).sin() * 0.65
                } else {
                    -(t * 2.2).sin() * 0.04
                }
            }
            LimbKind::Torso => {
                if rope.active {
                    -0.24
                } else if planar_speed > 0.8 {
                    -(planar_speed * 0.015).min(0.28)
                } else {
                    0.0
                }
            }
            LimbKind::Cape => {
                let lift = (0.14 + planar_speed * 0.035 + vel.y.abs() * 0.015).min(1.15);
                let flutter = (t * (6.0 + planar_speed * 0.4)).sin() * (0.06 + planar_speed * 0.004);
                lift + flutter
            }
        };

        let target_rot = Quat::from_rotation_x(target_x);
        tf.rotation = tf.rotation.slerp(target_rot, alpha);
    }
}

pub(crate) fn update_third_person_camera(
    time: Res<Time>,
    input: Res<TouchInputState>,
    vehicle: Res<ActiveVehicle>,
    hero_q: Query<(&Transform, &LinearVelocity), (With<Hero>, Without<HeroCamera>)>,
    veh_tf_q: Query<&Transform, (Without<Hero>, Without<HeroCamera>)>,
    mut cam_q: Query<(&mut HeroCamera, &mut Transform, &mut Projection)>,
) {
    let Ok((hero_tf, hero_vel)) = hero_q.single() else {
        return;
    };
    let Ok((mut cam, mut cam_tf, mut proj)) = cam_q.single_mut() else {
        return;
    };

    if !input.map_open {
        cam.yaw -= input.look_delta.x * 0.0055;
        cam.pitch = (cam.pitch - input.look_delta.y * 0.0042).clamp(-1.05, 0.58);
    }

    let (dist, lift, pivot_y) = match vehicle.kind {
        Some(VehicleKind::Helicopter) => (18.5, 3.6, 2.2),
        Some(VehicleKind::Tank) => (14.5, 2.2, 2.4),
        Some(VehicleKind::Car | VehicleKind::Police) => (12.0, 1.8, 1.7),
        None => (10.0, 0.85, 0.95),
    };

    let focus_pos = vehicle
        .entity
        .and_then(|ent| veh_tf_q.get(ent).ok())
        .map(|tf| tf.translation)
        .unwrap_or(hero_tf.translation);

    let rot = Quat::from_euler(EulerRot::YXZ, cam.yaw, cam.pitch, 0.0);
    let target_pivot = focus_pos + Vec3::Y * pivot_y;
    let desired_pos = target_pivot + rot * Vec3::new(0.0, lift, dist);

    let dt = time.delta_secs().min(0.05);
    let alpha = 1.0 - (-16.0 * dt).exp();
    cam_tf.translation = cam_tf.translation.lerp(desired_pos, alpha);
    cam_tf.look_at(target_pivot, Vec3::Y);

    if let Projection::Perspective(ref mut perspective) = *proj {
        let speed = hero_vel.length();
        let target_fov = (66.0 + (speed * 0.42).min(18.0)).to_radians();
        perspective.fov = perspective.fov.lerp(target_fov, alpha);
    }
}
