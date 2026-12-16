use avian3d::prelude::*;
use bevy::prelude::*;

use crate::hero::Hero;

#[derive(Component)]
pub struct DynamicProp;

#[derive(Component)]
pub struct TrafficCar {
    pub axis_z: bool,
    pub dir: f32,
    pub speed: f32,
    pub lane_coord: f32,
    pub stun_timer: f32,
}

#[derive(Component)]
pub struct EnergyCore {
    pub base_y: f32,
    pub phase: f32,
}

#[derive(Resource, Default)]
pub struct CoreScore {
    pub collected: u32,
    pub total: u32,
}

pub struct CityPlugin;

impl Plugin for CityPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<CoreScore>()
            .add_systems(Startup, build_metropolis_world)
            .add_systems(Update, (update_traffic_cars, update_energy_cores));
    }
}

fn build_metropolis_world(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut score: ResMut<CoreScore>,
) {
    // Warm directional sunlight
    commands.spawn((
        DirectionalLight {
            illuminance: 22_000.0,
            shadow_maps_enabled: true,
            ..default()
        },
        Transform::from_xyz(70.0, 140.0, 55.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // Ground asphalt base
    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(420.0, 2.0, 420.0))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.11, 0.14, 0.19),
            perceptual_roughness: 0.85,
            ..default()
        })),
        Transform::from_xyz(0.0, -1.0, 0.0),
        RigidBody::Static,
        Collider::cuboid(420.0, 2.0, 420.0),
    ));

    // Paved 4-lane avenues at -128, -64, 0, 64, 128 (width 20m)
    let road_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.07, 0.09, 0.13),
        perceptual_roughness: 0.82,
        ..default()
    });
    let line_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.96, 0.68, 0.12),
        emissive: LinearRgba::rgb(0.45, 0.25, 0.04),
        ..default()
    });
    let avenue_coords = [-128.0_f32, -64.0, 0.0, 64.0, 128.0];
    let road_mesh_z = meshes.add(Cuboid::new(20.0, 0.06, 340.0));
    let line_mesh_z = meshes.add(Cuboid::new(0.45, 0.07, 340.0));
    let road_mesh_x = meshes.add(Cuboid::new(340.0, 0.06, 20.0));
    let line_mesh_x = meshes.add(Cuboid::new(340.0, 0.07, 0.45));

    for &ax in &avenue_coords {
        commands.spawn((
            Mesh3d(road_mesh_z.clone()),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(ax, 0.03, 0.0),
        ));
        commands.spawn((
            Mesh3d(line_mesh_z.clone()),
            MeshMaterial3d(line_mat.clone()),
            Transform::from_xyz(ax, 0.04, 0.0),
        ));
    }
    for &az in &avenue_coords {
        commands.spawn((
            Mesh3d(road_mesh_x.clone()),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(0.0, 0.035, az),
        ));
        commands.spawn((
            Mesh3d(line_mesh_x.clone()),
            MeshMaterial3d(line_mat.clone()),
            Transform::from_xyz(0.0, 0.045, az),
        ));
    }

    // Central Spawn Roundabout Plaza at (0, 0) with solid collider
    commands.spawn((
        Mesh3d(meshes.add(Cylinder::new(8.5, 0.28))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.18, 0.24, 0.34),
            perceptual_roughness: 0.65,
            ..default()
        })),
        Transform::from_xyz(0.0, 0.14, 0.0),
        RigidBody::Static,
        Collider::cylinder(8.5, 0.28),
    ));

    // Sidewalks + Distinct Multi-Tier Skyscrapers on City Blocks (±32, ±96)
    let sidewalk_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.28, 0.33, 0.41),
        perceptual_roughness: 0.85,
        ..default()
    });
    let sidewalk_mesh = meshes.add(Cuboid::new(40.0, 0.24, 40.0));

    let tower_cool = materials.add(StandardMaterial {
        base_color: Color::srgb(0.20, 0.32, 0.48),
        metallic: 0.42,
        perceptual_roughness: 0.38,
        ..default()
    });
    let tower_warm = materials.add(StandardMaterial {
        base_color: Color::srgb(0.32, 0.27, 0.38),
        metallic: 0.38,
        perceptual_roughness: 0.42,
        ..default()
    });
    let podium_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.25, 0.30, 0.38),
        perceptual_roughness: 0.7,
        ..default()
    });
    let amber_trim = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.65, 0.12),
        emissive: LinearRgba::rgb(1.4, 0.75, 0.12),
        ..default()
    });
    let cyan_trim = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.82, 0.94),
        emissive: LinearRgba::rgb(0.2, 1.3, 1.6),
        ..default()
    });

    let core_mesh = meshes.add(Cuboid::new(1.3, 1.3, 1.3));
    let core_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.88, 0.96),
        emissive: LinearRgba::rgb(0.3, 1.6, 1.9),
        ..default()
    });

    let block_centers = [-96.0_f32, -32.0, 32.0, 96.0];
    let mut core_count = 0_u32;

    for (ix, &bx) in block_centers.iter().enumerate() {
        for (iz, &bz) in block_centers.iter().enumerate() {
            // Raised concrete sidewalk pad with collider
            commands.spawn((
                Mesh3d(sidewalk_mesh.clone()),
                MeshMaterial3d(sidewalk_mat.clone()),
                Transform::from_xyz(bx, 0.12, bz),
                RigidBody::Static,
                Collider::cuboid(40.0, 0.24, 40.0),
            ));

            let hash = ((ix as i32 + 5).wrapping_mul(73856093) ^ (iz as i32 + 7).wrapping_mul(19349663)).unsigned_abs();
            let width = 18.0 + (hash % 7) as f32;
            let depth = 18.0 + ((hash / 7) % 7) as f32;
            let height = 34.0 + (hash % 52) as f32;
            let warm = (ix + iz) % 2 == 0;

            // Main Skyscraper collider + mesh
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width, height, depth))),
                MeshMaterial3d(if warm { tower_warm.clone() } else { tower_cool.clone() }),
                Transform::from_xyz(bx, 0.24 + height * 0.5, bz),
                RigidBody::Static,
                Collider::cuboid(width, height, depth),
            ));

            // Podium collar
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width + 2.2, 4.5, depth + 2.2))),
                MeshMaterial3d(podium_mat.clone()),
                Transform::from_xyz(bx, 2.49, bz),
            ));

            // Illuminated rooftop edge band for clear silhouette & grapple target readability
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width + 0.8, 1.1, depth + 0.8))),
                MeshMaterial3d(if warm { amber_trim.clone() } else { cyan_trim.clone() }),
                Transform::from_xyz(bx, 0.24 + height - 0.4, bz),
            ));

            // Rooftop beacon spire
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width * 0.36, 4.5, depth * 0.36))),
                MeshMaterial3d(podium_mat.clone()),
                Transform::from_xyz(bx, 0.24 + height + 2.25, bz),
            ));

            // Rooftop Energy Core
            if (ix + iz) % 2 == 0 {
                let cy = 0.24 + height + 1.8;
                commands.spawn((
                    EnergyCore {
                        base_y: cy,
                        phase: (ix * 3 + iz) as f32,
                    },
                    Mesh3d(core_mesh.clone()),
                    MeshMaterial3d(core_mat.clone()),
                    Transform::from_xyz(bx + width * 0.32, cy, bz + depth * 0.32),
                ));
                core_count += 1;
            }
        }
    }

    // Mid-air Avenue Energy Cores
    let air_cores = [
        Vec3::new(0.0, 18.0, -32.0),
        Vec3::new(0.0, 22.0, 32.0),
        Vec3::new(-32.0, 20.0, 0.0),
        Vec3::new(32.0, 24.0, 0.0),
    ];
    for (i, pos) in air_cores.iter().enumerate() {
        commands.spawn((
            EnergyCore {
                base_y: pos.y,
                phase: i as f32 * 1.3,
            },
            Mesh3d(core_mesh.clone()),
            MeshMaterial3d(core_mat.clone()),
            Transform::from_translation(*pos),
        ));
        core_count += 1;
    }
    score.total = core_count;

    // Moving Traffic Cars strictly on unobstructed avenues (±64 ± 4.8) with full rigid-body physics
    let car_mesh = meshes.add(Cuboid::new(2.1, 1.1, 4.3));
    let car_colors = [
        Color::srgb(0.94, 0.27, 0.27),
        Color::srgb(0.23, 0.51, 0.96),
        Color::srgb(0.96, 0.62, 0.04),
        Color::srgb(0.06, 0.72, 0.51),
    ];
    let lanes = [
        (true, 1.0, -64.0 + 4.8, -110.0),
        (true, -1.0, -64.0 - 4.8, 95.0),
        (true, 1.0, 64.0 + 4.8, -50.0),
        (true, -1.0, 64.0 - 4.8, 110.0),
        (false, 1.0, -64.0 + 4.8, -80.0),
        (false, -1.0, 64.0 - 4.8, 80.0),
    ];
    for (idx, &(axis_z, dir, lane_coord, start)) in lanes.iter().enumerate() {
        let car_mat = materials.add(StandardMaterial {
            base_color: car_colors[idx % car_colors.len()],
            metallic: 0.55,
            perceptual_roughness: 0.3,
            ..default()
        });
        let pos = if axis_z {
            Vec3::new(lane_coord, 0.62, start)
        } else {
            Vec3::new(start, 0.62, lane_coord)
        };
        let rot = if axis_z {
            Quat::IDENTITY
        } else {
            Quat::from_rotation_y(std::f32::consts::FRAC_PI_2)
        };
        commands.spawn((
            TrafficCar {
                axis_z,
                dir,
                speed: 14.0 + (idx % 3) as f32 * 3.0,
                lane_coord,
                stun_timer: 0.0,
            },
            Mesh3d(car_mesh.clone()),
            MeshMaterial3d(car_mat),
            Transform::from_translation(pos).with_rotation(rot),
            RigidBody::Dynamic,
            Collider::cuboid(2.1, 1.1, 4.3),
            Mass(1200.0),
            Friction::new(0.45),
            Restitution::new(0.25),
            LinearDamping(0.2),
            AngularDamping(0.8),
        ));
    }

    // Dynamic Physics Crates around corners
    let crate_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.45, 0.14),
        perceptual_roughness: 0.6,
        ..default()
    });
    let crate_mesh = meshes.add(Cuboid::new(1.8, 1.8, 1.8));
    let crate_spots = [
        (14.0, 14.0), (-14.0, 14.0), (14.0, -14.0), (-14.0, -14.0),
        (14.0, 48.0), (-14.0, 48.0), (48.0, 14.0), (-48.0, -14.0),
    ];
    for (cx, cz) in crate_spots {
        commands.spawn((
            DynamicProp,
            Mesh3d(crate_mesh.clone()),
            MeshMaterial3d(crate_mat.clone()),
            Transform::from_xyz(cx, 1.2, cz),
            RigidBody::Dynamic,
            Collider::cuboid(1.8, 1.8, 1.8),
            Mass(25.0),
        ));
    }
}

fn update_traffic_cars(
    time: Res<Time>,
    mut query: Query<(
        &mut TrafficCar,
        &mut Transform,
        &mut LinearVelocity,
        &mut AngularVelocity,
    )>,
) {
    let dt = time.delta_secs();
    for (mut car, mut tf, mut vel, mut ang_vel) in &mut query {
        if car.stun_timer > 0.0 {
            car.stun_timer -= dt;
            if car.stun_timer <= 0.0 {
                // Recover back onto open lane upright
                tf.translation.y = tf.translation.y.max(0.62);
                ang_vel.0 = Vec3::ZERO;
                if car.axis_z {
                    tf.translation.x = car.lane_coord;
                    tf.rotation = if car.dir >= 0.0 {
                        Quat::IDENTITY
                    } else {
                        Quat::from_rotation_y(std::f32::consts::PI)
                    };
                } else {
                    tf.translation.z = car.lane_coord;
                    tf.rotation = Quat::from_rotation_y(if car.dir >= 0.0 {
                        std::f32::consts::FRAC_PI_2
                    } else {
                        -std::f32::consts::FRAC_PI_2
                    });
                }
            }
            continue;
        }

        // Drive via velocity so cars collide realistically with standing heroes and never pass through roads
        ang_vel.0 = Vec3::ZERO;
        tf.translation.y = tf.translation.y.max(0.60);
        if car.axis_z {
            tf.rotation = if car.dir >= 0.0 {
                Quat::IDENTITY
            } else {
                Quat::from_rotation_y(std::f32::consts::PI)
            };
            vel.x = (car.lane_coord - tf.translation.x) * 4.0;
            vel.z = car.dir * car.speed;
            if tf.translation.z > 145.0 {
                tf.translation.z = -145.0;
            } else if tf.translation.z < -145.0 {
                tf.translation.z = 145.0;
            }
        } else {
            tf.rotation = Quat::from_rotation_y(if car.dir >= 0.0 {
                std::f32::consts::FRAC_PI_2
            } else {
                -std::f32::consts::FRAC_PI_2
            });
            vel.z = (car.lane_coord - tf.translation.z) * 4.0;
            vel.x = car.dir * car.speed;
            if tf.translation.x > 145.0 {
                tf.translation.x = -145.0;
            } else if tf.translation.x < -145.0 {
                tf.translation.x = 145.0;
            }
        }
    }
}

fn update_energy_cores(
    mut commands: Commands,
    time: Res<Time>,
    mut score: ResMut<CoreScore>,
    hero_q: Query<&Transform, With<Hero>>,
    mut cores_q: Query<(Entity, &mut EnergyCore, &mut Transform), Without<Hero>>,
) {
    let dt = time.delta_secs();
    let hero_pos = hero_q.single().map(|t| t.translation).ok();

    for (entity, mut core, mut tf) in &mut cores_q {
        core.phase += dt * 2.6;
        tf.rotate_y(dt * 2.2);
        tf.translation.y = core.base_y + core.phase.sin() * 0.35;

        if let Some(hp) = hero_pos {
            if (tf.translation - (hp + Vec3::Y)).length_squared() < 9.0 {
                score.collected += 1;
                commands.entity(entity).despawn();
            }
        }
    }
}
