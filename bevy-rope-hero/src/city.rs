use avian3d::prelude::*;
use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

use crate::assets_loader::{
    build_character_anim_graph, tracked_glb_scene_root, GlbCharacterAnim, TrackedGlbAssets,
    GLB_CAR_BIKE, GLB_CAR_HELICOPTER, GLB_CAR_POLICE, GLB_CAR_SEDAN, GLB_CAR_SUPERCAR,
    GLB_CAR_TANK, GLB_CAR_TAXI, GLB_CHAR_GUARD, GLB_CHAR_NPC, GLB_DOWNTOWN_BUILDINGS,
    GLB_LANDMARK_CINEMA, GLB_LANDMARK_HOSPITAL, GLB_LANDMARK_POLICE, GLB_MAP_FOUNTAIN,
    GLB_MAP_PALM_TREE, GLB_MAP_PARK_TREES, GLB_OUTER_BUILDINGS, GLB_SUBURBAN_BUILDINGS,
};
use crate::audio::{SfxEvent, SfxQueue};
use crate::game_state::{
    BulletTracer, GamePhase, GameSession, PlayerVitals, WeaponLoadout,
};
use crate::hero::Hero;
use crate::physics::ActiveVehicle;

pub const MAP_HALF_EXTENT: f32 = 290.0;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum VehicleStyle {
    #[default]
    Sedan,
    Supercar,
    Bike,
    Police,
}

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
    pub style: VehicleStyle,
    pub driver_controlled: bool,
    pub health: f32,
}

#[derive(Component)]
pub struct NpcCitizen {
    pub hostile: bool,
    pub health: f32,
    pub max_health: f32,
    pub axis_z: bool,
    pub dir: f32,
    pub speed: f32,
    pub walk_phase: f32,
    pub fire_cooldown: f32,
    pub panic_timer: f32,
    pub respawn_timer: f32,
    pub home: Vec3,
}

#[derive(Component)]
pub struct SupplyPickup {
    pub is_medkit: bool,
    pub base_y: f32,
    pub phase: f32,
    pub respawn_timer: f32,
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
            .add_systems(
                Update,
                (
                    update_energy_cores,
                    update_citizens_and_hostiles,
                    update_supply_pickups,
                ),
            );
    }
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
    asset_server: Res<AssetServer>,
    mut tracked: ResMut<TrackedGlbAssets>,
    mut graphs: ResMut<Assets<AnimationGraph>>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut images: ResMut<Assets<Image>>,
    mut score: ResMut<CoreScore>,
) {
    // Shared unit cuboid mesh for pads, crates, rotors, and pickups
    let unit_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let helipad_cyl = meshes.add(Cylinder::new(12.0, 0.12));

    // Warm golden-hour sunlight + cool opposite sky-fill light (shadowless for crisp mobile PowerVR/Mali FPS)
    commands.spawn((
        DirectionalLight {
            color: Color::srgb(1.0, 0.90, 0.74),
            illuminance: 29_000.0,
            shadow_maps_enabled: false,
            ..default()
        },
        Transform::from_xyz(125.0, 165.0, 90.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));
    commands.spawn((
        DirectionalLight {
            color: Color::srgb(0.45, 0.74, 1.0),
            illuminance: 7_200.0,
            shadow_maps_enabled: false,
            ..default()
        },
        Transform::from_xyz(-110.0, 95.0, -105.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // Expanded 720m x 720m ground asphalt base for 8x8 grand metropolis (64 blocks)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.10, 0.13, 0.18),
            unlit: true,
            ..default()
        })),
        Transform::from_xyz(0.0, -1.0, 0.0).with_scale(Vec3::new(720.0, 2.0, 720.0)),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));

    // 9x9 Avenues using single procedural lane-striped road texture (unlit for minimal fragment cost)
    let road_tex = images.add(create_road_image());
    let road_mat = materials.add(StandardMaterial {
        base_color_texture: Some(road_tex),
        unlit: true,
        ..default()
    });

    let avenue_coords = [
        -256.0_f32, -192.0, -128.0, -64.0, 0.0, 64.0, 128.0, 192.0, 256.0,
    ];
    let road_plane = meshes.add(Plane3d::default().mesh().size(20.0, 580.0));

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

    // Central Starting Point Roundabout Plaza at (0, 0)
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
    // Glowing Starting Point Respawn Ring Marker
    commands.spawn((
        Mesh3d(meshes.add(Torus::new(0.10, 2.35))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(1.0, 0.72, 0.16),
            unlit: true,
            ..default()
        })),
        Transform::from_xyz(0.0, 0.30, 0.0),
    ));

    // Central GTA Plaza Fountain (CC0 GLB) right in front of Spawn Plaza
    commands.spawn((
        tracked_glb_scene_root(&asset_server, &mut tracked, GLB_MAP_FOUNTAIN),
        Transform::from_xyz(0.0, 0.28, -4.6).with_scale(Vec3::splat(0.68)),
        RigidBody::Static,
        Collider::cylinder(2.2, 2.2),
    ));

    // Vice-City Boulevard Palm Trees (CC0 GLB) lining the expanded main avenues
    let palm_spots: [(f32, f32); 24] = [
        (15.5, 46.5),
        (-15.5, 46.5),
        (15.5, -46.5),
        (-15.5, -46.5),
        (46.5, 15.5),
        (-46.5, 15.5),
        (46.5, -15.5),
        (-46.5, -15.5),
        (15.5, 78.5),
        (-15.5, 78.5),
        (15.5, -78.5),
        (-15.5, -78.5),
        (78.5, 15.5),
        (-78.5, 15.5),
        (78.5, -15.5),
        (-78.5, -15.5),
        (15.5, 142.5),
        (-15.5, 142.5),
        (15.5, -142.5),
        (-15.5, -142.5),
        (142.5, 15.5),
        (-142.5, 15.5),
        (142.5, -15.5),
        (-142.5, -15.5),
    ];
    for (pi, &(px, pz)) in palm_spots.iter().enumerate() {
        let yaw = (pi as f32) * 0.95;
        commands.spawn((
            tracked_glb_scene_root(&asset_server, &mut tracked, GLB_MAP_PALM_TREE),
            Transform::from_xyz(px, 0.28, pz)
                .with_rotation(Quat::from_rotation_y(yaw))
                .with_scale(Vec3::splat(1.05)),
        ));
    }

    // Materials for 8x8 city blocks (64 blocks across 580m x 580m)
    let sidewalk_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.27, 0.32, 0.40),
        perceptual_roughness: 0.9,
        ..default()
    });
    let park_lawn_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.16, 0.46, 0.24),
        perceptual_roughness: 0.95,
        ..default()
    });
    let sidewalk_mesh = meshes.add(Cuboid::new(40.0, 0.24, 40.0));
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

    let dark_metal_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.10, 0.14),
        perceptual_roughness: 0.65,
        ..default()
    });

    let block_centers = [-224.0_f32, -160.0, -96.0, -32.0, 32.0, 96.0, 160.0, 224.0];
    let mut core_count = 0_u32;

    for (ix, &bx) in block_centers.iter().enumerate() {
        for (iz, &bz) in block_centers.iter().enumerate() {
            let is_park = (bx == -96.0 && bz == -32.0) || (bx == 96.0 && bz == -96.0);

            // Raised concrete sidewalk pad (or green park lawn for City Park blocks)
            commands.spawn((
                Mesh3d(sidewalk_mesh.clone()),
                MeshMaterial3d(if is_park {
                    park_lawn_mat.clone()
                } else {
                    sidewalk_mat.clone()
                }),
                Transform::from_xyz(bx, 0.12, bz),
                RigidBody::Static,
                Collider::cuboid(40.0, 0.24, 40.0),
            ));

            // Dedicated Helipad Yards: Central, East Airport, and North-East Skyport
            if (bx == 32.0 && bz == -32.0)
                || (bx == 160.0 && bz == -96.0)
                || (bx == 224.0 && bz == 160.0)
            {
                commands.spawn((
                    Mesh3d(helipad_cyl.clone()),
                    MeshMaterial3d(heli_pad_mat.clone()),
                    Transform::from_xyz(bx, 0.30, bz),
                ));
                spawn_helicopter(
                    &mut commands,
                    &asset_server,
                    &mut tracked,
                    unit_cube.clone(),
                    dark_metal_mat.clone(),
                    Vec3::new(bx, 1.8, bz),
                );
                continue;
            }

            // Dedicated Armor Tank Depots: Central, West Depot, and South-West Base
            if (bx == -32.0 && bz == -32.0)
                || (bx == -160.0 && bz == 96.0)
                || (bx == -224.0 && bz == -160.0)
            {
                commands.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(tank_pad_mat.clone()),
                    Transform::from_xyz(bx, 0.30, bz).with_scale(Vec3::new(24.0, 0.12, 24.0)),
                ));
                spawn_tank(
                    &mut commands,
                    &asset_server,
                    &mut tracked,
                    Vec3::new(bx, 1.25, bz),
                );
                continue;
            }

            // Lush City Parks with CC0 GLB tree groves & palms
            if is_park {
                for &(ox, oz) in &[(-10.0_f32, -10.0_f32), (10.0, -10.0), (-10.0, 10.0), (10.0, 10.0)] {
                    commands.spawn((
                        tracked_glb_scene_root(&asset_server, &mut tracked, GLB_MAP_PARK_TREES),
                        Transform::from_xyz(bx + ox, 0.24, bz + oz)
                            .with_scale(Vec3::splat(14.0)),
                    ));
                }
                commands.spawn((
                    EnergyCore {
                        base_y: 2.2,
                        phase: (ix + iz) as f32,
                    },
                    Mesh3d(core_mesh.clone()),
                    MeshMaterial3d(core_mat.clone()),
                    Transform::from_xyz(bx, 2.2, bz),
                ));
                core_count += 1;
                continue;
            }

            // Iconic GTA Landmarks around Downtown Core (Police HQ, City Hospital, Multiplex Cinema)
            let landmark: Option<(&str, f32, f32, f32, f32, f32, f32, f32)> =
                if bx == 32.0 && bz == 32.0 {
                    // (path, width, height, depth, raw_w, raw_h, raw_d, min_y)
                    Some((GLB_LANDMARK_POLICE, 26.0, 22.0, 26.0, 1.681, 1.881, 1.646, -0.941))
                } else if bx == -32.0 && bz == 32.0 {
                    Some((GLB_LANDMARK_HOSPITAL, 28.0, 18.0, 28.0, 1.92, 1.082, 1.926, -0.548))
                } else if bx == 96.0 && bz == 32.0 {
                    Some((GLB_LANDMARK_CINEMA, 28.0, 18.0, 22.0, 1.901, 1.187, 1.416, -0.599))
                } else {
                    None
                };

            if let Some((l_path, lw, lh, ld, rw, rh, rd, min_y)) = landmark {
                commands.spawn((
                    Transform::from_xyz(bx, 0.24 + lh * 0.5, bz),
                    RigidBody::Static,
                    Collider::cuboid(lw, lh, ld),
                ));
                let sy = lh / rh;
                commands.spawn((
                    tracked_glb_scene_root(&asset_server, &mut tracked, l_path),
                    Transform::from_xyz(bx, 0.24 - min_y * sy, bz)
                        .with_scale(Vec3::new(lw / rw, sy, ld / rd)),
                ));
                let cy = 0.24 + lh + 1.8;
                commands.spawn((
                    EnergyCore {
                        base_y: cy,
                        phase: (ix * 3 + iz) as f32,
                    },
                    Mesh3d(core_mesh.clone()),
                    MeshMaterial3d(core_mat.clone()),
                    Transform::from_xyz(bx, cy, bz),
                ));
                core_count += 1;
                continue;
            }

            let hash = ((ix as i32 + 5).wrapping_mul(73856093)
                ^ (iz as i32 + 7).wrapping_mul(19349663))
            .unsigned_abs();
            let ring = bx.abs().max(bz.abs());
            let (spec, height) = if ring >= 210.0 {
                // Outer Industrial & Waterfront Belt
                (
                    GLB_OUTER_BUILDINGS[(hash as usize) % GLB_OUTER_BUILDINGS.len()],
                    14.0 + (hash % 22) as f32,
                )
            } else if ring >= 150.0 {
                // Mid-Ring Suburban Villas & Commercial Blocks
                if hash % 2 == 0 {
                    (
                        GLB_SUBURBAN_BUILDINGS[(hash as usize) % GLB_SUBURBAN_BUILDINGS.len()],
                        12.0 + (hash % 14) as f32,
                    )
                } else {
                    (
                        GLB_OUTER_BUILDINGS[(hash as usize) % GLB_OUTER_BUILDINGS.len()],
                        18.0 + (hash % 22) as f32,
                    )
                }
            } else {
                // Downtown Skyscraper Core
                (
                    GLB_DOWNTOWN_BUILDINGS[(hash as usize) % GLB_DOWNTOWN_BUILDINGS.len()],
                    32.0 + (hash % 46) as f32,
                )
            };

            let width = 18.0 + (hash % 8) as f32;
            let depth = 18.0 + ((hash / 7) % 8) as f32;

            // Static lightweight cuboid physics collider matching the .glb building footprint
            commands.spawn((
                Transform::from_xyz(bx, 0.24 + height * 0.5, bz),
                RigidBody::Static,
                Collider::cuboid(width, height, depth),
            ));

            // CC0 GTA .glb building visual mesh
            let quarter_turn = (hash % 4) as usize;
            let rot_y = quarter_turn as f32 * std::f32::consts::FRAC_PI_2;
            let (fit_w, fit_d) = if quarter_turn % 2 == 1 {
                (depth, width)
            } else {
                (width, depth)
            };
            let scale_x = fit_w / spec.raw_w;
            let scale_y = height / spec.raw_h;
            let scale_z = fit_d / spec.raw_d;
            let base_y = 0.24 - spec.min_y * scale_y;

            commands.spawn((
                tracked_glb_scene_root(&asset_server, &mut tracked, spec.path),
                Transform::from_xyz(bx, base_y, bz)
                    .with_rotation(Quat::from_rotation_y(rot_y))
                    .with_scale(Vec3::new(scale_x, scale_y, scale_z)),
            ));

            // Rooftop Energy Cores on selected downtown & mid-ring towers
            if (ix + iz) % 3 == 0 && core_count < 24 {
                let cy = 0.24 + height + 1.8;
                commands.spawn((
                    EnergyCore {
                        base_y: cy,
                        phase: (ix * 3 + iz) as f32,
                    },
                    Mesh3d(core_mesh.clone()),
                    MeshMaterial3d(core_mat.clone()),
                    Transform::from_xyz(bx + width * 0.28, cy, bz + depth * 0.28),
                ));
                core_count += 1;
            }
        }
    }

    // Mid-air Avenue Energy Cores across the expanded 580m metropolis
    let air_cores = [
        Vec3::new(0.0, 18.0, -32.0),
        Vec3::new(0.0, 22.0, 32.0),
        Vec3::new(-32.0, 20.0, 0.0),
        Vec3::new(32.0, 24.0, 0.0),
        Vec3::new(64.0, 26.0, -64.0),
        Vec3::new(-64.0, 26.0, 64.0),
        Vec3::new(128.0, 28.0, 0.0),
        Vec3::new(-128.0, 28.0, 0.0),
        Vec3::new(0.0, 30.0, -192.0),
        Vec3::new(0.0, 30.0, 192.0),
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

    // Drivable Traffic Cars, Police Cruisers, Taxis, Supercars, Motorcycles, and Street NPCs (all CC0 GLB)
    spawn_city_cars(
        &mut commands,
        &asset_server,
        &mut tracked,
        &mut graphs,
        &mut meshes,
        &mut materials,
    );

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
    asset_server: &AssetServer,
    tracked: &mut TrackedGlbAssets,
    unit_cube: Handle<Mesh>,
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
            // CC0 3D Military Helicopter .glb fuselage
            heli.spawn((
                tracked_glb_scene_root(asset_server, tracked, GLB_CAR_HELICOPTER),
                Transform::from_xyz(0.0, 0.18, 0.0).with_scale(Vec3::new(3.4, 3.6, 4.4)),
            ));
            // Animated Spinning Main Rotor mounted above mast
            heli.spawn((
                MainRotor,
                Transform::from_xyz(0.0, 1.72, 0.0),
                Visibility::Inherited,
            ))
            .with_children(|rotor| {
                rotor.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_scale(Vec3::new(10.5, 0.08, 0.34)),
                ));
                rotor.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_scale(Vec3::new(0.34, 0.08, 10.5)),
                ));
            });
            // Animated Spinning Tail Rotor
            heli.spawn((
                TailRotor,
                Transform::from_xyz(0.45, 1.15, 4.1),
                Visibility::Inherited,
            ))
            .with_children(|tr| {
                tr.spawn((
                    Mesh3d(unit_cube),
                    MeshMaterial3d(dark_mat),
                    Transform::from_scale(Vec3::new(0.08, 1.75, 0.20)),
                ));
            });
        });
}

fn spawn_tank(
    commands: &mut Commands,
    asset_server: &AssetServer,
    tracked: &mut TrackedGlbAssets,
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
            LinearDamping(0.15),
            AngularDamping(4.0),
            Friction::new(0.06),
        ))
        .id();

    commands.entity(tank_entity).with_children(|tank| {
        // CC0 3D Battle Tank .glb hull & turret
        tank.spawn((
            tracked_glb_scene_root(asset_server, tracked, GLB_CAR_TANK),
            Transform::from_xyz(0.0, 0.56, 0.0).with_scale(Vec3::new(4.2, 3.5, 3.4)),
        ));
        // Logical aiming TankTurret node for cannon shell direction
        tank.spawn((
            TankTurret(tank_entity),
            Transform::from_xyz(0.0, 1.15, 0.0),
            Visibility::Inherited,
        ));
    });
}

fn spawn_city_cars(
    commands: &mut Commands,
    asset_server: &AssetServer,
    tracked: &mut TrackedGlbAssets,
    graphs: &mut Assets<AnimationGraph>,
    meshes: &mut ResMut<Assets<Mesh>>,
    materials: &mut ResMut<Assets<StandardMaterial>>,
) {

    // (axis_z, dir, lane_coord, start, parked, style)
    let specs: [(bool, f32, f32, f32, bool, VehicleStyle); 16] = [
        // Parked Apex Supercar right beside central spawn
        (true, -1.0, 5.5, 13.5, true, VehicleStyle::Supercar),
        // Parked Street Motorcycle on opposite curb of plaza
        (true, -1.0, -5.5, 12.0, true, VehicleStyle::Bike),
        // Parked Police Interceptor near plaza north
        (false, 1.0, -16.0, -12.0, true, VehicleStyle::Police),
        // Active Police Cruisers, Supercars, Motorcycles, Taxis & Sedans on 9x9 avenues
        (true, 1.0, -64.0 + 4.8, -140.0, false, VehicleStyle::Police),
        (true, -1.0, -64.0 - 4.8, 120.0, false, VehicleStyle::Supercar),
        (true, 1.0, 64.0 + 4.8, -60.0, false, VehicleStyle::Sedan),
        (true, -1.0, 64.0 - 4.8, 140.0, false, VehicleStyle::Police),
        (false, 1.0, -64.0 + 4.8, -100.0, false, VehicleStyle::Sedan),
        (false, -1.0, 64.0 - 4.8, 100.0, false, VehicleStyle::Bike),
        (true, 1.0, 128.0 + 4.8, -90.0, false, VehicleStyle::Police),
        (false, -1.0, -128.0 - 4.8, 90.0, false, VehicleStyle::Supercar),
        (true, -1.0, 0.0 + 4.8, 78.0, false, VehicleStyle::Sedan),
        (true, 1.0, 192.0 + 4.8, -160.0, false, VehicleStyle::Supercar),
        (false, -1.0, 192.0 - 4.8, 150.0, false, VehicleStyle::Police),
        (true, -1.0, -192.0 - 4.8, 180.0, false, VehicleStyle::Sedan),
        (false, 1.0, -192.0 + 4.8, -140.0, false, VehicleStyle::Bike),
    ];

    for (idx, &(axis_z, dir, lane_coord, start, parked, style)) in specs.iter().enumerate() {
        let is_police = style == VehicleStyle::Police;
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

        let (collider, mass) = match style {
            VehicleStyle::Bike => (Collider::cuboid(0.85, 0.95, 2.35), Mass(320.0)),
            VehicleStyle::Supercar => (Collider::cuboid(2.15, 0.95, 4.45), Mass(1150.0)),
            _ => (Collider::cuboid(2.1, 1.1, 4.3), Mass(1200.0)),
        };

        commands
            .spawn((
                TrafficCar {
                    axis_z,
                    dir,
                    speed: if parked {
                        0.0
                    } else {
                        match style {
                            VehicleStyle::Police => 20.5,
                            VehicleStyle::Supercar => 22.0,
                            VehicleStyle::Bike => 18.5,
                            VehicleStyle::Sedan => 14.0 + (idx % 3) as f32 * 2.5,
                        }
                    },
                    lane_coord,
                    stun_timer: 0.0,
                    parked,
                    is_police,
                    style,
                    driver_controlled: false,
                    health: 100.0,
                },
                Transform::from_translation(pos).with_rotation(rot),
                Visibility::Visible,
                RigidBody::Dynamic,
                TransformInterpolation,
                SweptCcd::default(),
                collider,
                mass,
                Friction::new(0.05),
                Restitution::new(0.15),
                LinearDamping(0.05),
                AngularDamping(1.5),
            ))
            .with_children(|car| match style {
                VehicleStyle::Bike => {
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, GLB_CAR_BIKE),
                        Transform::from_xyz(0.0, 0.06, 0.0).with_scale(Vec3::new(1.12, 1.18, 1.24)),
                    ));
                }
                VehicleStyle::Supercar => {
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, GLB_CAR_SUPERCAR),
                        Transform::from_xyz(0.0, -0.58, 0.0).with_scale(Vec3::new(1.75, 1.40, 1.62)),
                    ));
                }
                VehicleStyle::Police => {
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, GLB_CAR_POLICE),
                        Transform::from_xyz(0.0, -0.62, 0.0).with_scale(Vec3::new(1.42, 1.35, 1.48)),
                    ));
                }
                VehicleStyle::Sedan => {
                    let use_taxi = idx % 2 == 1;
                    let (path, scale) = if use_taxi {
                        (GLB_CAR_TAXI, Vec3::new(1.42, 1.32, 1.54))
                    } else {
                        (GLB_CAR_SEDAN, Vec3::new(1.42, 1.35, 1.62))
                    };
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, path),
                        Transform::from_xyz(0.0, -0.62, 0.0).with_scale(scale),
                    ));
                }
            });
    }

    // 7. City People (Animated CC0 GLB Citizens + Armed Syndicate Hostile Guards)
    let npc_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let hostile_marker_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.22, 0.20),
        unlit: true,
        ..default()
    });
    // Animation clip index 2 = Walk, index 3 = Sprint in Kenney CC0 Mini Characters
    let (citizen_graph, citizen_walk, citizen_sprint) =
        build_character_anim_graph(asset_server, graphs, GLB_CHAR_NPC, 2, Some(3));
    let (guard_graph, guard_walk, guard_sprint) =
        build_character_anim_graph(asset_server, graphs, GLB_CHAR_GUARD, 2, Some(3));

    // (x, z, axis_z, dir, hostile)
    let npc_specs: [(f32, f32, bool, f32, bool); 16] = [
        (-13.5, 18.0, true, 1.0, false),
        (13.5, -18.0, true, -1.0, false),
        (-22.0, -13.5, false, 1.0, false),
        (24.0, 13.5, false, -1.0, false),
        (-52.0, 18.0, true, 1.0, false),
        (52.0, -24.0, true, -1.0, false),
        (13.5, 52.0, true, 1.0, false),
        (-13.5, -54.0, true, -1.0, false),
        (76.0, 13.5, false, -1.0, false),
        (-76.0, -13.5, false, 1.0, false),
        (36.0, 26.0, true, 1.0, true),
        (42.0, 32.0, false, -1.0, true),
        (-34.0, 28.0, true, -1.0, true),
        (-40.0, 34.0, false, 1.0, true),
        (4.0, -38.0, false, 1.0, true),
        (-26.0, -28.0, true, 1.0, true),
    ];

    for (i, &(nx, nz, axis_z, dir, hostile)) in npc_specs.iter().enumerate() {
        let home = Vec3::new(nx, 0.0, nz);
        let (char_path, graph_handle, idle_node, run_node) = if hostile {
            (GLB_CHAR_GUARD, guard_graph.clone(), guard_walk, guard_sprint)
        } else {
            (GLB_CHAR_NPC, citizen_graph.clone(), citizen_walk, citizen_sprint)
        };
        commands
            .spawn((
                NpcCitizen {
                    hostile,
                    health: if hostile { 85.0 } else { 40.0 },
                    max_health: if hostile { 85.0 } else { 40.0 },
                    axis_z,
                    dir,
                    speed: if hostile { 3.2 } else { 2.4 + (i % 3) as f32 * 0.35 },
                    walk_phase: i as f32 * 0.9,
                    fire_cooldown: 1.2 + (i % 3) as f32 * 0.35,
                    panic_timer: 0.0,
                    respawn_timer: 0.0,
                    home,
                },
                Transform::from_translation(home),
                Visibility::Visible,
            ))
            .with_children(|npc| {
                // Rotate child .glb by PI so Kenney +Z forward matches Bevy NPC yaw convention
                npc.spawn((
                    tracked_glb_scene_root(asset_server, tracked, char_path),
                    Transform::from_rotation(Quat::from_rotation_y(std::f32::consts::PI))
                        .with_scale(Vec3::splat(2.55)),
                    GlbCharacterAnim {
                        graph_handle,
                        idle_node,
                        run_node,
                        swing_node: None,
                    },
                ));
                if hostile {
                    // Compact glowing red target pip above armed Syndicate guards
                    npc.spawn((
                        Mesh3d(npc_cube.clone()),
                        MeshMaterial3d(hostile_marker_mat.clone()),
                        Transform::from_xyz(0.0, 2.15, 0.0)
                            .with_scale(Vec3::new(0.22, 0.22, 0.22)),
                    ));
                }
            });
    }

    // 8. Medkit & Armor Pickups around city plazas
    let medkit_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.12, 0.92, 0.48),
        unlit: true,
        ..default()
    });
    let armor_pickup_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.78, 1.0),
        unlit: true,
        ..default()
    });
    let pickup_spots: [(f32, f32, bool); 6] = [
        (12.0, -10.0, true),
        (-12.0, 10.0, false),
        (36.0, 16.0, true),
        (-36.0, -18.0, false),
        (0.0, 62.0, true),
        (0.0, -62.0, false),
    ];
    for (i, &(px, pz, is_medkit)) in pickup_spots.iter().enumerate() {
        commands.spawn((
            SupplyPickup {
                is_medkit,
                base_y: 1.15,
                phase: i as f32 * 1.1,
                respawn_timer: 0.0,
            },
            Mesh3d(npc_cube.clone()),
            MeshMaterial3d(if is_medkit {
                medkit_mat.clone()
            } else {
                armor_pickup_mat.clone()
            }),
            Transform::from_xyz(px, 1.15, pz).with_scale(Vec3::splat(0.68)),
            Visibility::Visible,
        ));
    }
}

/// Runs in FixedUpdate using Avian3D `Position` & `Rotation` directly so physics bodies
/// never drift out of sync with interpolated `Transform`, never tunnel through the road
/// during shockwave slams, and collide solidly with a standing Hero instead of passing through.
pub(crate) fn update_traffic_cars(
    time: Res<Time>,
    active_vehicle: Res<ActiveVehicle>,
    mut vitals: ResMut<PlayerVitals>,
    mut sfx: ResMut<SfxQueue>,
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
    let wanted_stars = vitals.wanted_stars;
    let mut hero_ref = if active_vehicle.entity.is_none() {
        hero_q.single_mut().ok()
    } else {
        None
    };
    let hero_world_pos = hero_ref.as_ref().map(|(p, _)| p.0);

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
            let hit_x = if car.style == VehicleStyle::Bike {
                0.92
            } else {
                1.62
            };
            let hit_z = if car.style == VehicleStyle::Bike {
                1.75
            } else {
                2.72
            };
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
                    sfx.push(SfxEvent::CarCrash);
                    if car_speed > 7.5 {
                        vitals.apply_damage(12.0);
                    }
                }
            }
        }

        if car.parked && !(car.is_police && wanted_stars >= 2) {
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

        // GTA Police Pursuit when Wanted Stars >= 1 and Hero is within 95m
        if car.is_police && wanted_stars > 0 {
            if let Some(hp) = hero_world_pos {
                let to_hero = Vec3::new(hp.x - pos.x, 0.0, hp.z - pos.z);
                let dist = to_hero.length();
                if dist > 6.5 && dist < 95.0 {
                    let chase_dir = to_hero / dist;
                    let chase_speed = 19.0 + wanted_stars as f32 * 2.2;
                    let target_yaw = chase_dir.x.atan2(chase_dir.z);
                    *rot = Rotation::from(Quat::from_rotation_y(target_yaw));
                    vel.x = chase_dir.x * chase_speed;
                    vel.z = chase_dir.z * chase_speed;
                    ang_vel.0 = Vec3::ZERO;
                    continue;
                }
            }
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
    mut vitals: ResMut<PlayerVitals>,
    mut sfx: ResMut<SfxQueue>,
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
                vitals.cash += 100;
                sfx.push(SfxEvent::Pickup);
                commands.entity(entity).despawn();
            }
        }
    }
}

pub(crate) fn update_citizens_and_hostiles(
    time: Res<Time>,
    session: Res<GameSession>,
    mut vitals: ResMut<PlayerVitals>,
    mut weapons: ResMut<WeaponLoadout>,
    hero_q: Query<&Transform, With<Hero>>,
    mut npcs_q: Query<(&mut NpcCitizen, &mut Transform, &mut Visibility), Without<Hero>>,
) {
    if session.phase != GamePhase::Playing {
        return;
    }
    let dt = time.delta_secs().min(0.05);
    let hero_pos = hero_q.single().map(|t| t.translation).ok();

    for (mut npc, mut tf, mut vis) in &mut npcs_q {
        if npc.health <= 0.0 {
            if *vis != Visibility::Hidden {
                *vis = Visibility::Hidden;
            }
            npc.respawn_timer -= dt;
            if npc.respawn_timer <= 0.0 {
                npc.health = npc.max_health;
                tf.translation = npc.home;
                *vis = Visibility::Visible;
            }
            continue;
        }
        if *vis != Visibility::Visible {
            *vis = Visibility::Visible;
        }

        if npc.panic_timer > 0.0 {
            npc.panic_timer = (npc.panic_timer - dt).max(0.0);
        }

        let mut move_dir = if npc.axis_z {
            Vec3::new(0.0, 0.0, npc.dir)
        } else {
            Vec3::new(npc.dir, 0.0, 0.0)
        };
        let mut move_speed = npc.speed;

        if let Some(hp) = hero_pos {
            let to_hero = Vec3::new(hp.x - tf.translation.x, 0.0, hp.z - tf.translation.z);
            let dist = to_hero.length();

            if npc.hostile {
                if dist < 36.0 && hp.y < 14.0 {
                    // Hostile Syndicate Guard faces hero, strafes, and fires red plasma shots
                    if dist > 0.1 {
                        let aim_dir = to_hero / dist;
                        let yaw = aim_dir.x.atan2(aim_dir.z);
                        tf.rotation = Quat::from_rotation_y(yaw + std::f32::consts::PI);
                        if dist > 14.0 {
                            move_dir = aim_dir;
                            move_speed = 3.8;
                        } else {
                            move_speed = 0.0;
                        }
                    }
                    npc.fire_cooldown -= dt;
                    if npc.fire_cooldown <= 0.0 {
                        npc.fire_cooldown = 1.45;
                        let origin = tf.translation + Vec3::Y * 1.35;
                        let target = hp + Vec3::Y * 0.2;
                        weapons.tracers.push(BulletTracer {
                            start: origin,
                            end: target,
                            color: Color::srgb(1.0, 0.16, 0.24),
                            timer: 0.14,
                        });
                        if dist < 30.0 {
                            vitals.apply_damage(6.0);
                        }
                    }
                }
            } else if npc.panic_timer > 0.0 && dist > 0.2 && dist < 42.0 {
                // Panicked citizens sprint away from gunfire or shockwaves
                move_dir = -(to_hero / dist);
                move_speed = 6.2;
            }
        }

        if move_speed > 0.1 {
            tf.translation += move_dir * move_speed * dt;
            npc.walk_phase += dt * move_speed * 2.4;
            tf.translation.y = (npc.walk_phase.sin().abs()) * 0.06;
            if !npc.hostile {
                let yaw = move_dir.x.atan2(move_dir.z);
                tf.rotation = Quat::from_rotation_y(yaw + std::f32::consts::PI);
            }
            if (tf.translation.x - npc.home.x).abs() > 26.0
                || (tf.translation.z - npc.home.z).abs() > 26.0
            {
                npc.dir = -npc.dir;
            }
        }
    }
}

pub(crate) fn update_supply_pickups(
    time: Res<Time>,
    mut vitals: ResMut<PlayerVitals>,
    mut sfx: ResMut<SfxQueue>,
    hero_q: Query<&Transform, With<Hero>>,
    mut pickups_q: Query<(&mut SupplyPickup, &mut Transform, &mut Visibility), Without<Hero>>,
) {
    let dt = time.delta_secs();
    let hero_pos = hero_q.single().map(|t| t.translation).ok();

    for (mut pickup, mut tf, mut vis) in &mut pickups_q {
        if pickup.respawn_timer > 0.0 {
            pickup.respawn_timer = (pickup.respawn_timer - dt).max(0.0);
            if pickup.respawn_timer <= 0.0 {
                *vis = Visibility::Visible;
            }
            continue;
        }
        pickup.phase += dt * 2.4;
        tf.rotate_y(dt * 2.0);
        tf.translation.y = pickup.base_y + pickup.phase.sin() * 0.22;

        if let Some(hp) = hero_pos {
            if (tf.translation - hp).length_squared() < 6.25 {
                let needed = if pickup.is_medkit {
                    vitals.health < vitals.max_health - 0.5
                } else {
                    vitals.armor < vitals.max_armor - 0.5
                };
                if needed {
                    if pickup.is_medkit {
                        vitals.health = (vitals.health + 45.0).min(vitals.max_health);
                    } else {
                        vitals.armor = (vitals.armor + 50.0).min(vitals.max_armor);
                    }
                    pickup.respawn_timer = 16.0;
                    *vis = Visibility::Hidden;
                    sfx.push(SfxEvent::Pickup);
                }
            }
        }
    }
}
