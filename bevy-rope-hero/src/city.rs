use avian3d::prelude::*;
use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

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

fn create_window_facade_image(warm: bool) -> Image {
    let w = 128_u32;
    let h = 256_u32;
    let mut data = Vec::with_capacity((w * h * 4) as usize);

    for y in 0..h {
        for x in 0..w {
            let cell_x = x % 16;
            let cell_y = y % 16;
            let col = x / 16;
            let row = y / 16;
            let is_window = (3..=12).contains(&cell_x) && (3..=11).contains(&cell_y);

            let (r, g, b) = if is_window {
                let seed = ((col * 73856093) ^ (row * 19349663)).wrapping_mul(16807);
                let lit = (seed % 10) < 4;
                if lit {
                    if warm {
                        (253_u8, 224_u8, 120_u8)
                    } else {
                        (110_u8, 231_u8, 250_u8)
                    }
                } else {
                    (28_u8, 45_u8, 72_u8)
                }
            } else if warm {
                (44_u8, 39_u8, 58_u8)
            } else {
                (26_u8, 42_u8, 66_u8)
            };

            data.push(r);
            data.push(g);
            data.push(b);
            data.push(255);
        }
    }

    Image::new(
        Extent3d {
            width: w,
            height: h,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        data,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    )
}

fn build_metropolis_world(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut images: ResMut<Assets<Image>>,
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

    // Paved 4-lane avenues at -128, -64, 0, 64, 128 (width 20m) with yellow centerlines & white dashed lane dividers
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
    let dash_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.88, 0.92, 0.98),
        perceptual_roughness: 0.7,
        ..default()
    });

    let avenue_coords = [-128.0_f32, -64.0, 0.0, 64.0, 128.0];
    let road_mesh_z = meshes.add(Cuboid::new(20.0, 0.06, 340.0));
    let line_mesh_z = meshes.add(Cuboid::new(0.45, 0.07, 340.0));
    let dash_mesh_z = meshes.add(Cuboid::new(0.28, 0.075, 4.2));
    let road_mesh_x = meshes.add(Cuboid::new(340.0, 0.06, 20.0));
    let line_mesh_x = meshes.add(Cuboid::new(340.0, 0.07, 0.45));
    let dash_mesh_x = meshes.add(Cuboid::new(4.2, 0.075, 0.28));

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
        if ax.abs() <= 64.0 {
            for z_step in (-132..=132).step_by(14) {
                for lane_div in [-4.8_f32, 4.8_f32] {
                    commands.spawn((
                        Mesh3d(dash_mesh_z.clone()),
                        MeshMaterial3d(dash_mat.clone()),
                        Transform::from_xyz(ax + lane_div, 0.045, z_step as f32),
                    ));
                }
            }
        }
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
        if az.abs() <= 64.0 {
            for x_step in (-132..=132).step_by(14) {
                for lane_div in [-4.8_f32, 4.8_f32] {
                    commands.spawn((
                        Mesh3d(dash_mesh_x.clone()),
                        MeshMaterial3d(dash_mat.clone()),
                        Transform::from_xyz(x_step as f32, 0.048, az + lane_div),
                    ));
                }
            }
        }
    }

    // Crosswalk zebra stripes at inner intersections
    let zebra_mesh = meshes.add(Cuboid::new(1.1, 0.08, 3.2));
    for &ax in &[-64.0_f32, 0.0, 64.0] {
        for &az in &[-64.0_f32, 0.0, 64.0] {
            if ax == 0.0 && az == 0.0 {
                continue;
            }
            for s in [-6.6_f32, -2.2, 2.2, 6.6] {
                commands.spawn((
                    Mesh3d(zebra_mesh.clone()),
                    MeshMaterial3d(dash_mat.clone()),
                    Transform::from_xyz(ax + s, 0.05, az - 10.6),
                ));
                commands.spawn((
                    Mesh3d(zebra_mesh.clone()),
                    MeshMaterial3d(dash_mat.clone()),
                    Transform::from_xyz(ax + s, 0.05, az + 10.6),
                ));
            }
        }
    }

    // Central Spawn Roundabout Plaza at (0, 0) with solid collider & golden edge ring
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

    // Sidewalks + Textured Multi-Tier Skyscrapers on City Blocks (±32, ±96)
    let sidewalk_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.28, 0.33, 0.41),
        perceptual_roughness: 0.85,
        ..default()
    });
    let sidewalk_mesh = meshes.add(Cuboid::new(40.0, 0.24, 40.0));

    let facade_cool_tex = images.add(create_window_facade_image(false));
    let facade_warm_tex = images.add(create_window_facade_image(true));

    let tower_cool = materials.add(StandardMaterial {
        base_color_texture: Some(facade_cool_tex),
        metallic: 0.45,
        perceptual_roughness: 0.34,
        ..default()
    });
    let tower_warm = materials.add(StandardMaterial {
        base_color_texture: Some(facade_warm_tex),
        metallic: 0.42,
        perceptual_roughness: 0.36,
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

    let pole_mesh = meshes.add(Cylinder::new(0.14, 6.0));
    let lamp_mesh = meshes.add(Cuboid::new(0.9, 0.22, 0.42));
    let pole_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.32, 0.38, 0.48),
        metallic: 0.8,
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

            // Corner Streetlights on inner blocks
            if bx.abs() < 60.0 && bz.abs() < 60.0 {
                let sx = if bx > 0.0 { bx - 18.5 } else { bx + 18.5 };
                let sz = if bz > 0.0 { bz - 18.5 } else { bz + 18.5 };
                commands.spawn((
                    Mesh3d(pole_mesh.clone()),
                    MeshMaterial3d(pole_mat.clone()),
                    Transform::from_xyz(sx, 3.12, sz),
                ));
                commands.spawn((
                    Mesh3d(lamp_mesh.clone()),
                    MeshMaterial3d(amber_trim.clone()),
                    Transform::from_xyz(sx, 6.1, sz),
                ));
            }

            let hash = ((ix as i32 + 5).wrapping_mul(73856093)
                ^ (iz as i32 + 7).wrapping_mul(19349663))
            .unsigned_abs();
            let width = 18.0 + (hash % 7) as f32;
            let depth = 18.0 + ((hash / 7) % 7) as f32;
            let height = 34.0 + (hash % 52) as f32;
            let warm = (ix + iz) % 2 == 0;

            // Main Skyscraper collider + textured window facade mesh
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width, height, depth))),
                MeshMaterial3d(if warm {
                    tower_warm.clone()
                } else {
                    tower_cool.clone()
                }),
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

            // Illuminated rooftop edge band
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width + 0.8, 1.1, depth + 0.8))),
                MeshMaterial3d(if warm {
                    amber_trim.clone()
                } else {
                    cyan_trim.clone()
                }),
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

    // Multi-Part Urban Traffic Cars & Police Cruisers on open lanes (±64 ± 4.8)
    let chassis_mesh = meshes.add(Cuboid::new(2.1, 0.72, 4.3));
    let cabin_mesh = meshes.add(Cuboid::new(1.72, 0.62, 2.2));
    let wheel_mesh = meshes.add(Cylinder::new(0.38, 0.3));
    let light_mesh = meshes.add(Cuboid::new(0.4, 0.2, 0.1));
    let siren_half_mesh = meshes.add(Cuboid::new(0.62, 0.2, 0.42));

    let wheel_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.05, 0.07, 0.1),
        perceptual_roughness: 0.9,
        ..default()
    });
    let glass_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.03, 0.06, 0.12),
        metallic: 0.8,
        perceptual_roughness: 0.18,
        ..default()
    });
    let headlight_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.95, 0.55),
        emissive: LinearRgba::rgb(1.4, 1.3, 0.5),
        ..default()
    });
    let taillight_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.95, 0.18, 0.18),
        emissive: LinearRgba::rgb(1.3, 0.15, 0.15),
        ..default()
    });
    let police_blue_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.15, 0.55, 1.0),
        emissive: LinearRgba::rgb(0.3, 1.4, 2.5),
        ..default()
    });
    let police_red_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.18, 0.2),
        emissive: LinearRgba::rgb(2.4, 0.2, 0.2),
        ..default()
    });

    let car_colors = [
        Color::srgb(0.94, 0.27, 0.27),
        Color::srgb(0.12, 0.15, 0.22), // Police cruiser 1
        Color::srgb(0.96, 0.62, 0.04),
        Color::srgb(0.06, 0.72, 0.51),
        Color::srgb(0.12, 0.15, 0.22), // Police cruiser 2
        Color::srgb(0.23, 0.51, 0.96),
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
        let is_police = idx == 1 || idx == 4;
        let car_mat = materials.add(StandardMaterial {
            base_color: car_colors[idx % car_colors.len()],
            metallic: 0.6,
            perceptual_roughness: 0.26,
            ..default()
        });
        let pos = if axis_z {
            Vec3::new(lane_coord, 0.68, start)
        } else {
            Vec3::new(start, 0.68, lane_coord)
        };
        let rot = if axis_z {
            Quat::IDENTITY
        } else {
            Quat::from_rotation_y(std::f32::consts::FRAC_PI_2)
        };
        commands
            .spawn((
                TrafficCar {
                    axis_z,
                    dir,
                    speed: if is_police {
                        19.0
                    } else {
                        14.0 + (idx % 3) as f32 * 2.5
                    },
                    lane_coord,
                    stun_timer: 0.0,
                },
                Transform::from_translation(pos).with_rotation(rot),
                Visibility::default(),
                RigidBody::Dynamic,
                Collider::cuboid(2.1, 1.1, 4.3),
                Mass(1200.0),
                Friction::new(0.45),
                Restitution::new(0.25),
                LinearDamping(0.2),
                AngularDamping(0.8),
            ))
            .with_children(|car| {
                // Lower body
                car.spawn((
                    Mesh3d(chassis_mesh.clone()),
                    MeshMaterial3d(car_mat),
                    Transform::from_xyz(0.0, 0.02, 0.0),
                ));
                // Cabin
                car.spawn((
                    Mesh3d(cabin_mesh.clone()),
                    MeshMaterial3d(if is_police {
                        dash_mat.clone()
                    } else {
                        glass_mat.clone()
                    }),
                    Transform::from_xyz(0.0, 0.64, -0.15),
                ));
                // Police roof lightbar
                if is_police {
                    car.spawn((
                        Mesh3d(siren_half_mesh.clone()),
                        MeshMaterial3d(police_red_mat.clone()),
                        Transform::from_xyz(-0.32, 1.04, -0.15),
                    ));
                    car.spawn((
                        Mesh3d(siren_half_mesh.clone()),
                        MeshMaterial3d(police_blue_mat.clone()),
                        Transform::from_xyz(0.32, 1.04, -0.15),
                    ));
                }
                // 4 Wheels
                for (wx, wz) in [
                    (-1.05_f32, 1.35_f32),
                    (1.05, 1.35),
                    (-1.05, -1.35),
                    (1.05, -1.35),
                ] {
                    car.spawn((
                        Mesh3d(wheel_mesh.clone()),
                        MeshMaterial3d(wheel_mat.clone()),
                        Transform::from_xyz(wx, -0.25, wz)
                            .with_rotation(Quat::from_rotation_z(std::f32::consts::FRAC_PI_2)),
                    ));
                }
                // Headlights (+Z front in car local space? Note: dir=+1 faces +Z, dir=-1 rotated PI)
                for hx in [-0.68_f32, 0.68_f32] {
                    car.spawn((
                        Mesh3d(light_mesh.clone()),
                        MeshMaterial3d(headlight_mat.clone()),
                        Transform::from_xyz(hx, 0.06, 2.16),
                    ));
                    car.spawn((
                        Mesh3d(light_mesh.clone()),
                        MeshMaterial3d(taillight_mat.clone()),
                        Transform::from_xyz(hx, 0.06, -2.16),
                    ));
                }
            });
    }

    // Dynamic Physics Crates around corners
    let crate_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.45, 0.14),
        perceptual_roughness: 0.6,
        ..default()
    });
    let crate_mesh = meshes.add(Cuboid::new(1.8, 1.8, 1.8));
    let crate_spots = [
        (14.0, 14.0),
        (-14.0, 14.0),
        (14.0, -14.0),
        (-14.0, -14.0),
        (14.0, 48.0),
        (-14.0, 48.0),
        (48.0, 14.0),
        (-48.0, -14.0),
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
                tf.translation.y = tf.translation.y.max(0.68);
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
        tf.translation.y = tf.translation.y.max(0.66);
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
