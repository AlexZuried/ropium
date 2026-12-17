use avian3d::prelude::*;
use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

use crate::hero::Hero;
use crate::physics::ActiveVehicle;

pub const MAP_HALF_EXTENT: f32 = 225.0;

#[derive(Component)]
pub struct DynamicProp;

#[derive(Component)]
pub struct TrafficCar {
    pub axis_z: bool,
    pub dir: f32,
    pub speed: f32,
    pub lane_coord: f32,
    pub stun_timer: f32,
    pub parked: bool,
    pub is_police: bool,
    pub driver_controlled: bool,
}

#[derive(Component)]
pub struct Helicopter {
    pub rotor_speed: f32,
    pub pilot_controlled: bool,
}

#[derive(Component)]
pub struct MainRotor;

#[derive(Component)]
pub struct TailRotor;

#[derive(Component)]
pub struct Tank {
    pub turret_yaw: f32,
    pub fire_cooldown: f32,
}

#[derive(Component)]
pub struct TankTurret(pub Entity);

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
            .add_systems(FixedUpdate, update_traffic_cars)
            .add_systems(Update, update_energy_cores);
    }
}

fn create_window_facade_image(warm: bool) -> Image {
    let w = 64_u32;
    let h = 128_u32;
    let mut data = Vec::with_capacity((w * h * 4) as usize);

    for y in 0..h {
        for x in 0..w {
            let cell_x = x % 8;
            let cell_y = y % 8;
            let col = x / 8;
            let row = y / 8;
            let is_window = (1..=6).contains(&cell_x) && (1..=5).contains(&cell_y);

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

/// Procedural road texture with yellow centerlines & dashed white lanes baked in.
/// Replaces ~300 separate lane-dash entities with 14 textured meshes for mobile GPU savings.
fn create_road_image() -> Image {
    let w = 64_u32;
    let h = 512_u32;
    let mut data = Vec::with_capacity((w * h * 4) as usize);

    for y in 0..h {
        let dash_on = (y % 24) < 12;
        for x in 0..w {
            let is_center = x == 30 || x == 31 || x == 33 || x == 34;
            let is_lane_dash = dash_on && ((15..=17).contains(&x) || (47..=49).contains(&x));
            let is_curb = x <= 1 || x >= 62;

            let (r, g, b) = if is_center {
                (242_u8, 174_u8, 34_u8)
            } else if is_lane_dash {
                (224_u8, 232_u8, 244_u8)
            } else if is_curb {
                (64_u8, 74_u8, 92_u8)
            } else {
                (20_u8, 25_u8, 36_u8)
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
    // Shared unit cuboid mesh so Bevy batches/instances buildings, trims, pads, and vehicles
    let unit_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let helipad_cyl = meshes.add(Cylinder::new(12.0, 0.12));

    // Directional sunlight with shadow maps disabled for smooth mobile PowerVR/Mali FPS
    commands.spawn((
        DirectionalLight {
            illuminance: 24_000.0,
            shadow_maps_enabled: false,
            ..default()
        },
        Transform::from_xyz(80.0, 150.0, 65.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // Expanded 520m x 520m ground asphalt base for 6x6 city blocks
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.10, 0.13, 0.18),
            unlit: true,
            ..default()
        })),
        Transform::from_xyz(0.0, -1.0, 0.0).with_scale(Vec3::new(520.0, 2.0, 520.0)),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));

    // 7x7 Avenues using single procedural lane-striped road texture (unlit for minimal fragment cost)
    let road_tex = images.add(create_road_image());
    let road_mat = materials.add(StandardMaterial {
        base_color_texture: Some(road_tex),
        unlit: true,
        ..default()
    });

    let avenue_coords = [-192.0_f32, -128.0, -64.0, 0.0, 64.0, 128.0, 192.0];
    let road_plane = meshes.add(Plane3d::default().mesh().size(20.0, 440.0));

    for &ax in &avenue_coords {
        commands.spawn((
            Mesh3d(road_plane.clone()),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(ax, 0.03, 0.0),
        ));
    }
    for &az in &avenue_coords {
        commands.spawn((
            Mesh3d(road_plane.clone()),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(0.0, 0.04, az)
                .with_rotation(Quat::from_rotation_y(std::f32::consts::FRAC_PI_2)),
        ));
    }

    // Central Spawn Roundabout Plaza at (0, 0)
    commands.spawn((
        Mesh3d(meshes.add(Cylinder::new(8.5, 0.28))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.20, 0.26, 0.36),
            perceptual_roughness: 0.78,
            ..default()
        })),
        Transform::from_xyz(0.0, 0.14, 0.0),
        RigidBody::Static,
        Collider::cylinder(8.5, 0.28),
    ));

    // Materials for 6x6 city blocks
    let sidewalk_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.27, 0.32, 0.40),
        perceptual_roughness: 0.9,
        ..default()
    });
    let sidewalk_mesh = meshes.add(Cuboid::new(40.0, 0.24, 40.0));

    let facade_cool_tex = images.add(create_window_facade_image(false));
    let facade_warm_tex = images.add(create_window_facade_image(true));

    let tower_cool = materials.add(StandardMaterial {
        base_color_texture: Some(facade_cool_tex),
        metallic: 0.25,
        perceptual_roughness: 0.55,
        ..default()
    });
    let tower_warm = materials.add(StandardMaterial {
        base_color_texture: Some(facade_warm_tex),
        metallic: 0.22,
        perceptual_roughness: 0.58,
        ..default()
    });
    let amber_trim = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.65, 0.12),
        unlit: true,
        ..default()
    });
    let cyan_trim = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.84, 0.96),
        unlit: true,
        ..default()
    });
    let heli_pad_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.10, 0.80, 0.52),
        unlit: true,
        ..default()
    });
    let tank_pad_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.90, 0.58, 0.10),
        unlit: true,
        ..default()
    });

    let core_mesh = meshes.add(Cuboid::new(1.3, 1.3, 1.3));
    let core_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.92, 1.0),
        unlit: true,
        ..default()
    });

    let heli_body_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.12, 0.48, 0.36),
        metallic: 0.45,
        perceptual_roughness: 0.38,
        ..default()
    });
    let heli_glass_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.84, 0.98),
        unlit: true,
        ..default()
    });
    let dark_metal_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.10, 0.14),
        perceptual_roughness: 0.65,
        ..default()
    });

    let tank_armor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.28, 0.34, 0.22),
        metallic: 0.4,
        perceptual_roughness: 0.58,
        ..default()
    });
    let tank_cannon_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.22, 0.16),
        metallic: 0.55,
        perceptual_roughness: 0.42,
        ..default()
    });

    let block_centers = [-160.0_f32, -96.0, -32.0, 32.0, 96.0, 160.0];
    let mut core_count = 0_u32;

    for (ix, &bx) in block_centers.iter().enumerate() {
        for (iz, &bz) in block_centers.iter().enumerate() {
            // Raised concrete sidewalk pad
            commands.spawn((
                Mesh3d(sidewalk_mesh.clone()),
                MeshMaterial3d(sidewalk_mat.clone()),
                Transform::from_xyz(bx, 0.12, bz),
                RigidBody::Static,
                Collider::cuboid(40.0, 0.24, 40.0),
            ));

            // Dedicated Helipad Yards at (32, -32) and (160, -96)
            if (bx == 32.0 && bz == -32.0) || (bx == 160.0 && bz == -96.0) {
                commands.spawn((
                    Mesh3d(helipad_cyl.clone()),
                    MeshMaterial3d(heli_pad_mat.clone()),
                    Transform::from_xyz(bx, 0.30, bz),
                ));
                spawn_helicopter(
                    &mut commands,
                    unit_cube.clone(),
                    heli_body_mat.clone(),
                    heli_glass_mat.clone(),
                    dark_metal_mat.clone(),
                    Vec3::new(bx, 1.8, bz),
                );
                continue;
            }

            // Dedicated Tank Yards at (-32, -32) and (-160, 96)
            if (bx == -32.0 && bz == -32.0) || (bx == -160.0 && bz == 96.0) {
                commands.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(tank_pad_mat.clone()),
                    Transform::from_xyz(bx, 0.30, bz).with_scale(Vec3::new(24.0, 0.12, 24.0)),
                ));
                spawn_tank(
                    &mut commands,
                    unit_cube.clone(),
                    tank_armor_mat.clone(),
                    dark_metal_mat.clone(),
                    tank_cannon_mat.clone(),
                    Vec3::new(bx, 1.25, bz),
                );
                continue;
            }

            let hash = ((ix as i32 + 5).wrapping_mul(73856093)
                ^ (iz as i32 + 7).wrapping_mul(19349663))
            .unsigned_abs();
            let width = 18.0 + (hash % 8) as f32;
            let depth = 18.0 + ((hash / 7) % 8) as f32;
            let height = 32.0 + (hash % 54) as f32;
            let warm = (ix + iz) % 2 == 0;

            // Instanced shared unit cube + matching scaled collider (batches all towers into 2 draw calls!)
            commands.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(if warm {
                    tower_warm.clone()
                } else {
                    tower_cool.clone()
                }),
                Transform::from_xyz(bx, 0.24 + height * 0.5, bz)
                    .with_scale(Vec3::new(width, height, depth)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));

            // Unlit glowing rooftop trim band (also batched via shared unit_cube)
            commands.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(if warm {
                    amber_trim.clone()
                } else {
                    cyan_trim.clone()
                }),
                Transform::from_xyz(bx, 0.24 + height - 0.4, bz)
                    .with_scale(Vec3::new(width + 0.8, 1.1, depth + 0.8)),
            ));

            // Rooftop Energy Cores on alternating blocks
            if (ix + iz) % 2 == 0 {
                let cy = 0.24 + height + 1.8;
                commands.spawn((
                    EnergyCore {
                        base_y: cy,
                        phase: (ix * 3 + iz) as f32,
                    },
                    Mesh3d(core_mesh.clone()),
                    MeshMaterial3d(core_mat.clone()),
                    Transform::from_xyz(bx + width * 0.3, cy, bz + depth * 0.3),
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
        Vec3::new(64.0, 26.0, -64.0),
        Vec3::new(-64.0, 26.0, 64.0),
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

    // Drivable Traffic Cars, Police Cruisers, and a Parked Hero Sports Car right next to spawn
    spawn_city_cars(&mut commands, &mut meshes, &mut materials);

    // Dynamic Physics Crates around Plaza
    let crate_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.45, 0.14),
        perceptual_roughness: 0.7,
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
    ];
    for (cx, cz) in crate_spots {
        commands.spawn((
            DynamicProp,
            Mesh3d(crate_mesh.clone()),
            MeshMaterial3d(crate_mat.clone()),
            Transform::from_xyz(cx, 1.2, cz),
            RigidBody::Dynamic,
            TransformInterpolation,
            SweptCcd::default(),
            Collider::cuboid(1.8, 1.8, 1.8),
            Mass(25.0),
        ));
    }
}

fn spawn_helicopter(
    commands: &mut Commands,
    unit_cube: Handle<Mesh>,
    body_mat: Handle<StandardMaterial>,
    glass_mat: Handle<StandardMaterial>,
    dark_mat: Handle<StandardMaterial>,
    pos: Vec3,
) {
    commands
        .spawn((
            Helicopter {
                rotor_speed: 2.0,
                pilot_controlled: false,
            },
            Transform::from_translation(pos),
            Visibility::Visible,
            RigidBody::Dynamic,
            TransformInterpolation,
            SweptCcd::default(),
            Collider::cuboid(2.8, 2.2, 6.2),
            LockedAxes::new().lock_rotation_x().lock_rotation_z(),
            Mass(1800.0),
            LinearDamping(1.2),
            AngularDamping(3.5),
            GravityScale(1.0),
        ))
        .with_children(|heli| {
            // Fuselage
            heli.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(body_mat.clone()),
                Transform::from_xyz(0.0, 0.0, 0.0).with_scale(Vec3::new(2.4, 1.7, 4.8)),
            ));
            // Cockpit canopy
            heli.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(glass_mat),
                Transform::from_xyz(0.0, 0.25, -2.0).with_scale(Vec3::new(2.1, 1.1, 1.9)),
            ));
            // Tail boom + vertical fin
            heli.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(body_mat.clone()),
                Transform::from_xyz(0.0, 0.3, 4.4).with_scale(Vec3::new(0.65, 0.65, 5.0)),
            ));
            heli.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(body_mat),
                Transform::from_xyz(0.0, 0.95, 6.6).with_scale(Vec3::new(0.22, 1.7, 0.95)),
            ));
            // Landing skids
            for sx in [-1.25_f32, 1.25_f32] {
                heli.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_xyz(sx, -1.05, -0.1).with_scale(Vec3::new(0.18, 0.18, 4.6)),
                ));
            }
            // Spinning Main Rotor
            heli.spawn((
                MainRotor,
                Transform::from_xyz(0.0, 1.25, 0.0),
                Visibility::Inherited,
            ))
            .with_children(|rotor| {
                rotor.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_scale(Vec3::new(11.0, 0.08, 0.36)),
                ));
                rotor.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_scale(Vec3::new(0.36, 0.08, 11.0)),
                ));
            });
            // Spinning Tail Rotor
            heli.spawn((
                TailRotor,
                Transform::from_xyz(0.35, 1.0, 6.6),
                Visibility::Inherited,
            ))
            .with_children(|tr| {
                tr.spawn((
                    Mesh3d(unit_cube),
                    MeshMaterial3d(dark_mat),
                    Transform::from_scale(Vec3::new(0.08, 2.0, 0.22)),
                ));
            });
        });
}

fn spawn_tank(
    commands: &mut Commands,
    unit_cube: Handle<Mesh>,
    armor_mat: Handle<StandardMaterial>,
    tread_mat: Handle<StandardMaterial>,
    cannon_mat: Handle<StandardMaterial>,
    pos: Vec3,
) {
    let tank_entity = commands
        .spawn((
            Tank {
                turret_yaw: 0.0,
                fire_cooldown: 0.0,
            },
            Transform::from_translation(pos),
            Visibility::Visible,
            RigidBody::Dynamic,
            TransformInterpolation,
            SweptCcd::default(),
            Collider::cuboid(3.6, 1.9, 5.8),
            LockedAxes::new().lock_rotation_x().lock_rotation_z(),
            Mass(9000.0),
            LinearDamping(1.8),
            AngularDamping(4.0),
            Friction::new(0.7),
        ))
        .id();

    commands.entity(tank_entity).with_children(|tank| {
        // Hull
        tank.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(armor_mat.clone()),
            Transform::from_xyz(0.0, 0.1, 0.0).with_scale(Vec3::new(3.2, 1.15, 5.4)),
        ));
        // Left & Right Treads
        for tx in [-1.65_f32, 1.65_f32] {
            tank.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(tread_mat.clone()),
                Transform::from_xyz(tx, -0.35, 0.0).with_scale(Vec3::new(0.75, 0.95, 5.8)),
            ));
        }
        // Rotating Turret + Long Cannon Barrel
        tank.spawn((
            TankTurret(tank_entity),
            Transform::from_xyz(0.0, 1.05, 0.0),
            Visibility::Inherited,
        ))
        .with_children(|turret| {
            turret.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(armor_mat),
                Transform::from_scale(Vec3::new(2.3, 0.88, 2.7)),
            ));
            turret.spawn((
                Mesh3d(unit_cube),
                MeshMaterial3d(cannon_mat),
                Transform::from_xyz(0.0, 0.08, -3.2).with_scale(Vec3::new(0.32, 0.32, 4.4)),
            ));
        });
    });
}

fn spawn_city_cars(
    commands: &mut Commands,
    meshes: &mut ResMut<Assets<Mesh>>,
    materials: &mut ResMut<Assets<StandardMaterial>>,
) {
    let chassis_mesh = meshes.add(Cuboid::new(2.1, 0.72, 4.3));
    let cabin_mesh = meshes.add(Cuboid::new(1.72, 0.62, 2.2));
    let wheel_mesh = meshes.add(Cylinder::new(0.38, 0.3));
    let siren_mesh = meshes.add(Cuboid::new(0.62, 0.2, 0.42));

    let wheel_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.05, 0.07, 0.1),
        perceptual_roughness: 0.9,
        ..default()
    });
    let glass_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.05, 0.09, 0.18),
        metallic: 0.6,
        perceptual_roughness: 0.25,
        ..default()
    });
    let police_roof_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.95, 0.99),
        ..default()
    });
    let police_blue_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.62, 1.0),
        unlit: true,
        ..default()
    });
    let police_red_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.20, 0.22),
        unlit: true,
        ..default()
    });

    // (axis_z, dir, lane_coord, start, parked, is_police, color)
    let specs: [(bool, f32, f32, f32, bool, bool, Color); 9] = [
        // Parked yellow sports car right next to central spawn
        (true, -1.0, 5.0, 14.0, true, false, Color::srgb(0.98, 0.72, 0.08)),
        // Active Police Cruisers & Civilian Traffic on 6x6 avenues
        (true, 1.0, -64.0 + 4.8, -140.0, false, true, Color::srgb(0.12, 0.15, 0.22)),
        (true, -1.0, -64.0 - 4.8, 120.0, false, false, Color::srgb(0.94, 0.27, 0.27)),
        (true, 1.0, 64.0 + 4.8, -60.0, false, false, Color::srgb(0.06, 0.72, 0.51)),
        (true, -1.0, 64.0 - 4.8, 140.0, false, true, Color::srgb(0.12, 0.15, 0.22)),
        (false, 1.0, -64.0 + 4.8, -100.0, false, false, Color::srgb(0.23, 0.51, 0.96)),
        (false, -1.0, 64.0 - 4.8, 100.0, false, false, Color::srgb(0.96, 0.48, 0.10)),
        (true, 1.0, 128.0 + 4.8, -90.0, false, true, Color::srgb(0.12, 0.15, 0.22)),
        (false, -1.0, -128.0 - 4.8, 90.0, false, false, Color::srgb(0.78, 0.22, 0.72)),
    ];

    for (idx, &(axis_z, dir, lane_coord, start, parked, is_police, color)) in
        specs.iter().enumerate()
    {
        let car_mat = materials.add(StandardMaterial {
            base_color: color,
            metallic: 0.45,
            perceptual_roughness: 0.35,
            ..default()
        });
        let pos = if axis_z {
            Vec3::new(lane_coord, 0.68, start)
        } else {
            Vec3::new(start, 0.68, lane_coord)
        };
        let rot = if axis_z {
            if dir >= 0.0 {
                Quat::IDENTITY
            } else {
                Quat::from_rotation_y(std::f32::consts::PI)
            }
        } else {
            Quat::from_rotation_y(if dir >= 0.0 {
                std::f32::consts::FRAC_PI_2
            } else {
                -std::f32::consts::FRAC_PI_2
            })
        };

        commands
            .spawn((
                TrafficCar {
                    axis_z,
                    dir,
                    speed: if parked {
                        0.0
                    } else if is_police {
                        19.5
                    } else {
                        14.0 + (idx % 3) as f32 * 2.5
                    },
                    lane_coord,
                    stun_timer: 0.0,
                    parked,
                    is_police,
                    driver_controlled: false,
                },
                Transform::from_translation(pos).with_rotation(rot),
                Visibility::Visible,
                RigidBody::Dynamic,
                TransformInterpolation,
                SweptCcd::default(),
                Collider::cuboid(2.1, 1.1, 4.3),
                Mass(1200.0),
                Friction::new(0.45),
                Restitution::new(0.2),
                LinearDamping(0.35),
                AngularDamping(1.5),
            ))
            .with_children(|car| {
                car.spawn((
                    Mesh3d(chassis_mesh.clone()),
                    MeshMaterial3d(car_mat),
                    Transform::from_xyz(0.0, 0.02, 0.0),
                ));
                car.spawn((
                    Mesh3d(cabin_mesh.clone()),
                    MeshMaterial3d(if is_police {
                        police_roof_mat.clone()
                    } else {
                        glass_mat.clone()
                    }),
                    Transform::from_xyz(0.0, 0.64, -0.15),
                ));
                if is_police {
                    car.spawn((
                        Mesh3d(siren_mesh.clone()),
                        MeshMaterial3d(police_red_mat.clone()),
                        Transform::from_xyz(-0.32, 1.04, -0.15),
                    ));
                    car.spawn((
                        Mesh3d(siren_mesh.clone()),
                        MeshMaterial3d(police_blue_mat.clone()),
                        Transform::from_xyz(0.32, 1.04, -0.15),
                    ));
                }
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
            });
    }
}

/// Runs in FixedUpdate using Avian3D `Position` & `Rotation` directly so physics bodies
/// never drift out of sync with interpolated `Transform`, never tunnel through the road
/// during shockwave slams, and collide solidly with a standing Hero instead of passing through.
pub(crate) fn update_traffic_cars(
    time: Res<Time>,
    active_vehicle: Res<ActiveVehicle>,
    mut hero_q: Query<(&mut Position, &mut LinearVelocity), (With<Hero>, Without<TrafficCar>)>,
    mut query: Query<
        (
            &mut TrafficCar,
            &mut Position,
            &mut Rotation,
            &mut Transform,
            &mut LinearVelocity,
            &mut AngularVelocity,
        ),
        Without<Hero>,
    >,
) {
    let dt = time.delta_secs();
    let mut hero_ref = if active_vehicle.entity.is_none() {
        hero_q.single_mut().ok()
    } else {
        None
    };

    for (mut car, mut pos, mut rot, mut tf, mut vel, mut ang_vel) in &mut query {
        // Hard road floor guard: cars can NEVER sink or get slammed through the asphalt road
        if pos.y < 0.62 {
            pos.y = 0.62;
            if vel.y < 0.0 {
                vel.y = 0.0;
            }
        }

        if car.driver_controlled {
            continue;
        }

        // Solid Hero-vs-Car impact guard: prevent traffic cars from phasing through a standing Hero
        if let Some((ref mut hero_pos, ref mut hero_vel)) = hero_ref {
            let rel = hero_pos.0 - pos.0;
            let inv_rot = Quat::from(*rot).inverse();
            let local_rel = inv_rot * rel;
            // Car collider half-extents (1.05, 0.55, 2.15) + Hero radius 0.45
            let hit_x = 1.62_f32;
            let hit_z = 2.72_f32;
            if local_rel.x.abs() < hit_x
                && local_rel.z.abs() < hit_z
                && hero_pos.y < pos.y + 1.55
                && hero_pos.y > pos.y - 1.1
            {
                let pen_x = hit_x - local_rel.x.abs();
                let pen_z = hit_z - local_rel.z.abs();
                let local_push = if pen_x < pen_z {
                    let sx = if local_rel.x >= 0.0 { 1.0 } else { -1.0 };
                    Vec3::new(sx * (pen_x + 0.12), 0.0, 0.0)
                } else {
                    let sz = if local_rel.z >= 0.0 { 1.0 } else { -1.0 };
                    Vec3::new(0.0, 0.0, sz * (pen_z + 0.12))
                };
                let world_push = Quat::from(*rot) * local_push;
                hero_pos.0 += Vec3::new(world_push.x, 0.0, world_push.z);

                let car_speed = Vec2::new(vel.x, vel.z).length();
                if car_speed > 2.5 {
                    let push_dir = Vec3::new(vel.x, 0.0, vel.z)
                        .normalize_or(world_push.normalize_or(Vec3::X));
                    hero_vel.x = push_dir.x * (car_speed * 0.75).max(8.0);
                    hero_vel.z = push_dir.z * (car_speed * 0.75).max(8.0);
                    hero_vel.y = hero_vel.y.max(5.5);
                    vel.x *= 0.35;
                    vel.z *= 0.35;
                    car.stun_timer = car.stun_timer.max(0.75);
                }
            }
        }

        if car.parked {
            vel.x *= 0.9;
            vel.z *= 0.9;
            ang_vel.0 *= 0.85;
            continue;
        }

        if car.stun_timer > 0.0 {
            car.stun_timer -= dt;
            if car.stun_timer <= 0.0 {
                pos.y = pos.y.max(0.68);
                ang_vel.0 = Vec3::ZERO;
                let target_rot = if car.axis_z {
                    if car.dir >= 0.0 {
                        Quat::IDENTITY
                    } else {
                        Quat::from_rotation_y(std::f32::consts::PI)
                    }
                } else {
                    Quat::from_rotation_y(if car.dir >= 0.0 {
                        std::f32::consts::FRAC_PI_2
                    } else {
                        -std::f32::consts::FRAC_PI_2
                    })
                };
                *rot = Rotation::from(target_rot);
            }
            continue;
        }

        ang_vel.0 = Vec3::ZERO;
        let lane_rot = if car.axis_z {
            if car.dir >= 0.0 {
                Quat::IDENTITY
            } else {
                Quat::from_rotation_y(std::f32::consts::PI)
            }
        } else {
            Quat::from_rotation_y(if car.dir >= 0.0 {
                std::f32::consts::FRAC_PI_2
            } else {
                -std::f32::consts::FRAC_PI_2
            })
        };
        *rot = Rotation::from(lane_rot);

        if car.axis_z {
            vel.x = (car.lane_coord - pos.x) * 4.0;
            vel.z = car.dir * car.speed;
            if pos.z > MAP_HALF_EXTENT - 10.0 {
                pos.z = -(MAP_HALF_EXTENT - 10.0);
                tf.translation = pos.0;
            } else if pos.z < -(MAP_HALF_EXTENT - 10.0) {
                pos.z = MAP_HALF_EXTENT - 10.0;
                tf.translation = pos.0;
            }
        } else {
            vel.z = (car.lane_coord - pos.z) * 4.0;
            vel.x = car.dir * car.speed;
            if pos.x > MAP_HALF_EXTENT - 10.0 {
                pos.x = -(MAP_HALF_EXTENT - 10.0);
                tf.translation = pos.0;
            } else if pos.x < -(MAP_HALF_EXTENT - 10.0) {
                pos.x = MAP_HALF_EXTENT - 10.0;
                tf.translation = pos.0;
            }
        }
    }
}

pub(crate) fn update_energy_cores(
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
            if (tf.translation - hp).length_squared() < 16.0 {
                score.collected += 1;
                commands.entity(entity).despawn();
            }
        }
    }
}
