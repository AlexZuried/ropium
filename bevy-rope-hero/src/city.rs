use avian3d::prelude::*;
use bevy::asset::RenderAssetUsages;
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

use crate::assets_loader::{
    build_full_character_anim_graph, tracked_glb_scene_root, CharAnimState, GlbCharacterAnim,
    TrackedGlbAssets, GLB_CAR_AMBULANCE, GLB_CAR_BIKE, GLB_CAR_BUS, GLB_CAR_FIRETRUCK,
    GLB_CAR_HELICOPTER, GLB_CAR_MUSCLE, GLB_CAR_POLICE, GLB_CAR_SEDAN, GLB_CAR_SUPERCAR,
    GLB_CAR_TANK, GLB_CAR_TAXI, GLB_CHAR_GUARD, GLB_CHAR_NPC, GLB_CHAR_NPC_FEMALE,
    GLB_DOWNTOWN_BUILDINGS, GLB_LANDMARK_AIRLINER, GLB_LANDMARK_ATC_TOWER, GLB_LANDMARK_BANK,
    GLB_LANDMARK_BARN, GLB_LANDMARK_CARGO_SHIP, GLB_LANDMARK_CINEMA, GLB_LANDMARK_FIRE_STATION,
    GLB_LANDMARK_GAS_STATION, GLB_LANDMARK_HOSPITAL, GLB_LANDMARK_HOTEL, GLB_LANDMARK_LIFEGUARD,
    GLB_LANDMARK_MALL, GLB_LANDMARK_POLICE, GLB_LANDMARK_STADIUM, GLB_LANDMARK_YACHT,
    GLB_MAP_FOUNTAIN, GLB_MAP_PALM_TREE, GLB_MAP_PARK_TREES, GLB_MAP_PINE_TREE,
    GLB_OUTER_BUILDINGS, GLB_PROP_BARREL, GLB_PROP_BENCH, GLB_PROP_BUS_STOP, GLB_PROP_CONTAINER,
    GLB_PROP_HYDRANT, GLB_PROP_STREET_LAMP, GLB_PROP_TRAFFIC_LIGHT, GLB_SUBURBAN_BUILDINGS,
};
use crate::audio::{SfxEvent, SfxQueue};
use crate::game_state::{
    BulletTracer, GamePhase, GameSession, GameSettings, GraphicsQuality, PlayerVitals,
    StoryMissionState, WeaponLoadout,
};
use crate::hero::Hero;
use crate::physics::ActiveVehicle;
use crate::world_data::{
    AIRPORT_CONNECTOR_CENTER, CITY_HIGHWAY_EW_CENTER_X, CITY_HIGHWAY_EW_LENGTH_M,
    CITY_HIGHWAY_EW_WIDTH_M, CITY_HIGHWAY_EW_ZS, CITY_HIGHWAY_NS_CENTER_Z,
    CITY_HIGHWAY_NS_LENGTH_M, CITY_HIGHWAY_NS_WIDTH_M, CITY_HIGHWAY_NS_XS,
    CONNECTOR_LENGTH_M, CONNECTOR_WIDTH_M, DOWNTOWN_AVENUE_COORDS, DOWNTOWN_AVENUE_LENGTH_M,
    KRONOS_ROAD_TUNNEL, PORT_CONNECTOR_CENTER,
    REDROCK_CAUSEWAY_BOUNDS, validate_vehicle_placement,
};
use crate::world_map::{
    atlas_mainland_contains, atlas_polygon_contains, AtlasIsland, RegionId,
    ATLAS_OUTER_ISLANDS, REDROCK_DESERT_FLOOR_SEGMENTS,
    REDROCK_MAINLAND_OUTLINE, SAN_VERANO_MAINLAND_OUTLINE,
    SIERRA_BASE_BOUNDS, SIERRA_MAINLAND_OUTLINE, WorldBounds, WorldMapManifest,
    WORLD_DESIGN_HALF_EXTENT_M, WORLD_WATER_LEVEL_M,
};
use crate::world_terrain::sample_generated_surface;
use crate::world_streaming::{ACTIVE_SIMULATION_RADIUS_M, FloatingOrigin, WorldChunk};

pub const MAP_HALF_EXTENT: f32 = WORLD_DESIGN_HALF_EXTENT_M;
pub const RADAR_HALF_EXTENT: f32 = 720.0;
pub const WATER_LEVEL_OCEAN: f32 = WORLD_WATER_LEVEL_M;
const TRAFFIC_WRAP_EXTENT: f32 = 438.0;

fn atlas_island_peak_height(island: &AtlasIsland) -> f32 {
    match island.id {
        RegionId::PalmAtoll => 42.0,
        RegionId::LighthouseCay => 74.0,
        RegionId::ObsidianIsle => 290.0,
        RegionId::EmeraldReef => 118.0,
        RegionId::FortBastion => 88.0,
        _ => 0.0,
    }
}

/// Returns true when `(x, z)` is over open ocean outside San Verano, the desert causeway/peninsula,
/// the northern Sierra highlands, and all 5 outer Pacific islands.
pub fn is_in_deep_water(x: f32, z: f32) -> bool {
    if let Some(surface) = sample_generated_surface(x, z) {
        return surface.height_m <= surface.water_level_m;
    }

    // Follow the atlas coastlines rather than treating the three mainland bounding boxes
    // as land. The desert causeway is a separate narrow bridge across open water.
    if atlas_mainland_contains(x, z) || REDROCK_CAUSEWAY_BOUNDS.contains_xz(x, z) {
        return false;
    }
    // Outer Pacific Islands use the same ellipse records as region/surface queries.
    for island in &ATLAS_OUTER_ISLANDS {
        let dx = (x - island.center_x) / island.radius_x;
        let dz = (z - island.center_z) / island.radius_z;
        if dx * dx + dz * dz <= 1.0 {
            return false;
        }
    }
    true
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum VehicleStyle {
    #[default]
    Sedan,
    Supercar,
    Muscle,
    Bike,
    Police,
    Heavy,
}

#[derive(Component)]
pub struct DynamicProp;

#[derive(Component)]
pub struct ExplosiveBarrel {
    pub exploded: bool,
    pub respawn_timer: f32,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ServiceKind {
    PayNSpray,
    AmmuNation,
}

#[derive(Component)]
pub struct ServiceZone {
    pub kind: ServiceKind,
    pub cooldown: f32,
}

#[derive(Component)]
pub struct SunLight;

#[derive(Resource)]
pub struct DayNightCycle {
    /// 0.0..1.0 full day cycle (starts at 0.22 = vibrant afternoon golden hour)
    pub time_of_day: f32,
}

impl Default for DayNightCycle {
    fn default() -> Self {
        Self { time_of_day: 0.22 }
    }
}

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
            .init_resource::<DayNightCycle>()
            .add_systems(Startup, build_metropolis_world)
            .add_systems(FixedUpdate, update_traffic_cars)
            .add_systems(
                Update,
                (
                    update_day_night_cycle,
                    update_energy_cores,
                    update_citizens_and_hostiles,
                    update_supply_pickups,
                    update_service_zones,
                    update_explosive_barrels,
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

/// Build a coarse, collidable landmass from the same coastline polygon used by atlas queries.
/// Grid filtering prevents rectangular floor slabs from filling the ocean around the islands.
fn build_atlas_landmass_mesh(
    bounds: WorldBounds,
    coastline: &[[f32; 2]],
    cell_size_m: f32,
    excluded: &[WorldBounds],
) -> (Mesh, Vec<Vec3>, Vec<[u32; 3]>, Vec3) {
    let columns = (bounds.width() / cell_size_m).ceil() as usize;
    let rows = (bounds.depth() / cell_size_m).ceil() as usize;
    let step_x = bounds.width() / columns as f32;
    let step_z = bounds.depth() / rows as f32;
    let center = Vec3::new(
        (bounds.min_x + bounds.max_x) * 0.5,
        0.0,
        (bounds.min_z + bounds.max_z) * 0.5,
    );
    let mut positions = Vec::with_capacity((columns + 1) * (rows + 1));
    let mut normals = Vec::with_capacity((columns + 1) * (rows + 1));
    let mut uvs = Vec::with_capacity((columns + 1) * (rows + 1));
    let mut collider_vertices = Vec::with_capacity((columns + 1) * (rows + 1));

    for row in 0..=rows {
        let z = bounds.min_z + row as f32 * step_z;
        for column in 0..=columns {
            let x = bounds.min_x + column as f32 * step_x;
            let local = Vec3::new(x - center.x, 0.0, z - center.z);
            positions.push(local.to_array());
            normals.push(Vec3::Y.to_array());
            uvs.push([x / 48.0, z / 48.0]);
            collider_vertices.push(local);
        }
    }

    let mut triangles = Vec::with_capacity(columns * rows * 2);
    for row in 0..rows {
        for column in 0..columns {
            let x0 = bounds.min_x + column as f32 * step_x;
            let x1 = x0 + step_x;
            let z0 = bounds.min_z + row as f32 * step_z;
            let z1 = z0 + step_z;
            let i00 = (row * (columns + 1) + column) as u32;
            let i10 = i00 + 1;
            let i01 = i00 + (columns + 1) as u32;
            let i11 = i01 + 1;
            let candidates = [[i00, i01, i10], [i10, i01, i11]];
            let centroids = [
                ((x0 + x0 + x1) / 3.0, (z0 + z1 + z0) / 3.0),
                ((x1 + x0 + x1) / 3.0, (z0 + z1 + z1) / 3.0),
            ];
            for (triangle, (cx, cz)) in candidates.into_iter().zip(centroids) {
                if atlas_polygon_contains(cx, cz, coastline)
                    && !excluded.iter().any(|hole| hole.contains_xz(cx, cz))
                {
                    triangles.push(triangle);
                }
            }
        }
    }

    let mut mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD);
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
    mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uvs);
    mesh.insert_indices(Indices::U32(
        triangles.iter().flat_map(|triangle| triangle.iter().copied()).collect(),
    ));
    (mesh, collider_vertices, triangles, center)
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
    map_manifest: Res<WorldMapManifest>,
) {
    // Shared unit cuboid mesh for pads, crates, rotors, and pickups
    let unit_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let helipad_cyl = meshes.add(Cylinder::new(12.0, 0.12));

    // Main sun casts optional real-time shadows in High quality; Balanced/Performance keep the mobile-safe no-shadow path.
    commands.spawn((
        SunLight,
        DirectionalLight {
            color: Color::srgb(1.0, 0.96, 0.90),
            illuminance: 34_000.0,
            shadow_maps_enabled: false,
            ..default()
        },
        Transform::from_xyz(140.0, 195.0, 96.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));
    commands.spawn((
        DirectionalLight {
            color: Color::srgb(0.72, 0.84, 0.98),
            illuminance: 6_500.0,
            shadow_maps_enabled: false,
            ..default()
        },
        Transform::from_xyz(-120.0, 110.0, -105.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // Central bootstrap ground uses the atlas mainland coastline instead of a square pad.
    // Coverage remains limited to this central region; the 24 km atlas is not all generated terrain.
    let (mainland_mesh, mainland_vertices, mainland_triangles, mainland_center) =
        build_atlas_landmass_mesh(
            map_manifest.central_bootstrap_region.bounds,
            &SAN_VERANO_MAINLAND_OUTLINE,
            24.0,
            &[],
        );
    commands.spawn((
        Mesh3d(meshes.add(mainland_mesh)),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.11, 0.14, 0.19),
            unlit: true,
            ..default()
        })),
        Transform::from_translation(mainland_center),
        RigidBody::Static,
        Collider::trimesh(mainland_vertices, mainland_triangles),
    ));

    // Grand GTA San Verano & Bay County macro-geography (Ocean, Beach, Pier, River, Bridges,
    // Mountains, Drivable Kronos Tunnel, I-95 Ring Freeway, Airport, Port Docks, Industrial)
    build_san_verano_macro_landscape(
        &mut commands,
        &asset_server,
        &mut tracked,
        &mut meshes,
        &mut materials,
        &mut images,
        unit_cube.clone(),
        helipad_cyl.clone(),
    );

    // 9x9 Downtown & Suburban Avenues using single procedural lane-striped road texture (unlit for mobile FPS)
    let road_tex = images.add(create_road_image());
    let road_mat = materials.add(StandardMaterial {
        base_color_texture: Some(road_tex),
        unlit: true,
        ..default()
    });

    // A readable street hierarchy: central boulevards, wider district avenues, and narrower
    // local streets. Keep every corridor within the existing 24 m block-to-block gap.
    let avenue_width = |coordinate: f32| {
        let distance = coordinate.abs();
        if distance == 0.0 || distance == 128.0 {
            24.0
        } else if distance == 256.0 {
            20.0
        } else {
            14.0
        }
    };

    for &ax in &DOWNTOWN_AVENUE_COORDS {
        let road_plane = meshes.add(
            Plane3d::default()
                .mesh()
                .size(avenue_width(ax), DOWNTOWN_AVENUE_LENGTH_M),
        );
        commands.spawn((
            Mesh3d(road_plane),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(ax, 0.04, 0.0),
        ));
    }
    for &az in &DOWNTOWN_AVENUE_COORDS {
        let road_plane = meshes.add(
            Plane3d::default()
                .mesh()
                .size(avenue_width(az), DOWNTOWN_AVENUE_LENGTH_M),
        );
        commands.spawn((
            Mesh3d(road_plane),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(0.0, 0.05, az)
                .with_rotation(Quat::from_rotation_y(std::f32::consts::FRAC_PI_2)),
        ));
    }

    // Extended I-10 Liberty Blvd (Z = 0) & US-1 Verano Pkwy (X = 0) plus I-95 Ring Freeway
    let hwy_long_ns = meshes.add(
        Plane3d::default()
            .mesh()
            .size(CITY_HIGHWAY_NS_WIDTH_M, CITY_HIGHWAY_NS_LENGTH_M),
    );
    let hwy_long_ew = meshes.add(
        Plane3d::default()
            .mesh()
            .size(CITY_HIGHWAY_EW_WIDTH_M, CITY_HIGHWAY_EW_LENGTH_M),
    );
    for &hx in &CITY_HIGHWAY_NS_XS {
        commands.spawn((
            Mesh3d(hwy_long_ns.clone()),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(hx, 0.045, CITY_HIGHWAY_NS_CENTER_Z),
        ));
    }
    for &hz in &CITY_HIGHWAY_EW_ZS {
        commands.spawn((
            Mesh3d(hwy_long_ew.clone()),
            MeshMaterial3d(road_mat.clone()),
            Transform::from_xyz(CITY_HIGHWAY_EW_CENTER_X, 0.055, hz)
                .with_rotation(Quat::from_rotation_y(std::f32::consts::FRAC_PI_2)),
        ));
    }
    // Airport Connector (X = -192, Z = 256..488) & Port Causeway (X = 448, Z = 352..540)
    let connector_plane = meshes.add(
        Plane3d::default()
            .mesh()
            .size(CONNECTOR_WIDTH_M, CONNECTOR_LENGTH_M),
    );
    commands.spawn((
        Mesh3d(connector_plane.clone()),
        MeshMaterial3d(road_mat.clone()),
        Transform::from_xyz(
            AIRPORT_CONNECTOR_CENTER.x,
            0.05,
            AIRPORT_CONNECTOR_CENTER.y,
        ),
    ));
    commands.spawn((
        Mesh3d(connector_plane),
        MeshMaterial3d(road_mat.clone()),
        Transform::from_xyz(PORT_CONNECTOR_CENTER.x, 0.05, PORT_CONNECTOR_CENTER.y),
    ));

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
                .with_rotation(Quat::from_rotation_y(yaw)),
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

            // Lush City Parks with realistic PBR Oak Trees (pre-scaled 11.5m)
            if is_park {
                for &(ox, oz) in &[(-10.0_f32, -10.0_f32), (10.0, -10.0), (-10.0, 10.0), (10.0, 10.0)] {
                    commands.spawn((
                        tracked_glb_scene_root(&asset_server, &mut tracked, GLB_MAP_PARK_TREES),
                        Transform::from_xyz(bx + ox, 0.24, bz + oz),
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

            // Iconic GTA Landmarks around Downtown Core (all realistic mid-poly PBR)
            let landmark: Option<(&str, f32, f32, f32, f32, f32, f32, f32)> =
                if bx == 32.0 && bz == 32.0 {
                    // (path, width, height, depth, raw_w, raw_h, raw_d, min_y)
                    Some((GLB_LANDMARK_POLICE, 26.0, 22.0, 26.0, 1.681, 1.881, 1.646, -0.941))
                } else if bx == -32.0 && bz == 32.0 {
                    Some((GLB_LANDMARK_HOSPITAL, 28.0, 18.0, 28.0, 1.92, 1.082, 1.926, -0.548))
                } else if bx == 96.0 && bz == 32.0 {
                    Some((GLB_LANDMARK_CINEMA, 28.0, 18.0, 22.0, 1.901, 1.187, 1.416, -0.599))
                } else if bx == 32.0 && bz == -96.0 {
                    Some((GLB_LANDMARK_BANK, 26.0, 18.0, 26.0, 1.9326, 1.5923, 1.6506, 0.0))
                } else if bx == -32.0 && bz == 96.0 {
                    Some((GLB_LANDMARK_GAS_STATION, 26.0, 12.5, 26.0, 1.9245, 0.6724, 1.6715, 0.0))
                } else if bx == -96.0 && bz == 32.0 {
                    Some((GLB_LANDMARK_HOTEL, 26.0, 44.0, 26.0, 1.4010, 1.9057, 1.2078, 0.0))
                } else if bx == 96.0 && bz == -32.0 {
                    Some((GLB_LANDMARK_FIRE_STATION, 26.0, 20.0, 26.0, 1.2683, 1.9048, 0.7542, 0.0))
                } else if bx == -96.0 && bz == -96.0 {
                    Some((GLB_LANDMARK_MALL, 34.0, 16.0, 34.0, 1.9075, 0.9799, 1.4390, 0.0))
                } else if bx == 160.0 && bz == 160.0 {
                    Some((GLB_LANDMARK_STADIUM, 38.0, 22.0, 38.0, 1.9008, 0.4803, 1.8987, 0.0))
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

            // Break the repeated centered-box silhouette: keep each parcel inside its 40 m block,
            // but vary its frontage and setback deterministically. The CBD gets broader footprints;
            // the outer belt stays smaller, leaving believable service lanes and side yards.
            let (width, depth) = if ring < 150.0 {
                (25.0 + (hash % 6) as f32, 24.0 + ((hash / 7) % 6) as f32)
            } else if ring < 210.0 {
                (22.0 + (hash % 6) as f32, 21.0 + ((hash / 7) % 7) as f32)
            } else {
                (23.0 + (hash % 6) as f32, 20.0 + ((hash / 7) % 7) as f32)
            };
            let lot_x = bx + (((hash >> 5) % 7) as f32 - 3.0) * 0.9;
            let lot_z = bz + (((hash >> 9) % 7) as f32 - 3.0) * 0.9;
            let quarter_turn = (hash % 4) as usize;
            let rot_y = quarter_turn as f32 * std::f32::consts::FRAC_PI_2;

            // Static lightweight cuboid physics collider matching the rotated .glb footprint
            commands.spawn((
                Transform::from_xyz(lot_x, 0.24 + height * 0.5, lot_z)
                    .with_rotation(Quat::from_rotation_y(rot_y)),
                RigidBody::Static,
                Collider::cuboid(width, height, depth),
            ));

            // CC0 GTA .glb building visual mesh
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
                Transform::from_xyz(lot_x, base_y, lot_z)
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

    // Authentic GTA Street Furniture: Intersection Traffic Lights, Boulevard Street Lamps,
    // Bus Stops, Fire Hydrants, and Park Benches (kayquer/kit-cidade-lowpoly CC0)
    let traffic_spots: [(f32, f32, f32); 8] = [
        (11.5, 11.5, 0.0),
        (-11.5, -11.5, std::f32::consts::PI),
        (52.5, 11.5, 0.0),
        (-52.5, 11.5, std::f32::consts::FRAC_PI_2),
        (11.5, 52.5, 0.0),
        (-11.5, 52.5, std::f32::consts::PI),
        (11.5, -52.5, 0.0),
        (-11.5, -52.5, std::f32::consts::PI),
    ];
    for (tx, tz, yaw) in traffic_spots {
        commands.spawn((
            tracked_glb_scene_root(&asset_server, &mut tracked, GLB_PROP_TRAFFIC_LIGHT),
            Transform::from_xyz(tx, 0.24, tz).with_rotation(Quat::from_rotation_y(yaw)),
        ));
    }

    let lamp_spots: [(f32, f32, f32); 12] = [
        (12.2, 28.0, 0.0),
        (-12.2, 28.0, std::f32::consts::PI),
        (12.2, -28.0, 0.0),
        (-12.2, -28.0, std::f32::consts::PI),
        (28.0, 12.2, std::f32::consts::FRAC_PI_2),
        (-28.0, 12.2, std::f32::consts::FRAC_PI_2),
        (28.0, -12.2, -std::f32::consts::FRAC_PI_2),
        (-28.0, -12.2, -std::f32::consts::FRAC_PI_2),
        (12.2, 92.0, 0.0),
        (-12.2, 92.0, std::f32::consts::PI),
        (12.2, -92.0, 0.0),
        (-12.2, -92.0, std::f32::consts::PI),
    ];
    for (lx, lz, yaw) in lamp_spots {
        commands.spawn((
            tracked_glb_scene_root(&asset_server, &mut tracked, GLB_PROP_STREET_LAMP),
            Transform::from_xyz(lx, 0.24, lz).with_rotation(Quat::from_rotation_y(yaw)),
        ));
    }

    for (bx, bz, yaw) in [
        (13.0, 34.0, -std::f32::consts::FRAC_PI_2),
        (-13.0, -34.0, std::f32::consts::FRAC_PI_2),
        (34.0, -76.0, 0.0),
        (-34.0, 76.0, std::f32::consts::PI),
    ] {
        commands.spawn((
            tracked_glb_scene_root(&asset_server, &mut tracked, GLB_PROP_BUS_STOP),
            Transform::from_xyz(bx, 0.24, bz).with_rotation(Quat::from_rotation_y(yaw)),
        ));
    }
    for (hx, hz) in [
        (12.6, 18.0),
        (-12.6, -18.0),
        (18.0, 12.6),
        (-18.0, -12.6),
        (12.6, -78.0),
        (-12.6, 78.0),
    ] {
        commands.spawn((
            tracked_glb_scene_root(&asset_server, &mut tracked, GLB_PROP_HYDRANT),
            Transform::from_xyz(hx, 0.24, hz),
        ));
    }
    for (px, pz, yaw) in [
        (7.2, 5.2, -0.6),
        (-7.2, 5.2, 0.6),
        (-86.0, -32.0, 0.0),
        (86.0, -96.0, std::f32::consts::PI),
    ] {
        commands.spawn((
            tracked_glb_scene_root(&asset_server, &mut tracked, GLB_PROP_BENCH),
            Transform::from_xyz(px, 0.28, pz).with_rotation(Quat::from_rotation_y(yaw)),
        ));
    }

    // Shootable GTA Explosive Barrels (realistic PBR red oil drums, 1.15m)
    let barrel_spots: [(f32, f32); 12] = [
        (-17.0, 88.0),
        (-17.0, 93.0),
        (-22.0, 82.0),
        (-44.0, 88.0),
        (17.0, -88.0),
        (17.0, -94.0),
        (34.0, 18.0),
        (38.0, 18.0),
        (-20.0, -24.0),
        (-20.0, -30.0),
        (11.0, 8.0),
        (-11.0, -8.0),
    ];
    for (bx, bz) in barrel_spots {
        commands
            .spawn((
                ExplosiveBarrel {
                    exploded: false,
                    respawn_timer: 0.0,
                },
                Transform::from_xyz(bx, 0.24, bz),
                Visibility::Visible,
                RigidBody::Static,
                Collider::cylinder(0.45, 1.35),
            ))
            .with_children(|b| {
                b.spawn((
                    tracked_glb_scene_root(&asset_server, &mut tracked, GLB_PROP_BARREL),
                    Transform::IDENTITY,
                ));
            });
    }

    // GTA Service Zones: Pay 'n' Spray at Gas Station (-16, 96) & Ammu-Nation near Plaza (16, -24)
    let service_ring_mesh = meshes.add(Torus::new(0.14, 3.1));
    let paynspray_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.10, 0.96, 0.45),
        unlit: true,
        ..default()
    });
    let ammunation_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.34, 0.14),
        unlit: true,
        ..default()
    });
    commands.spawn((
        ServiceZone {
            kind: ServiceKind::PayNSpray,
            cooldown: 0.0,
        },
        Mesh3d(service_ring_mesh.clone()),
        MeshMaterial3d(paynspray_mat),
        Transform::from_xyz(-16.0, 0.32, 96.0),
    ));
    commands.spawn((
        ServiceZone {
            kind: ServiceKind::AmmuNation,
            cooldown: 0.0,
        },
        Mesh3d(service_ring_mesh),
        MeshMaterial3d(ammunation_mat),
        Transform::from_xyz(16.0, 0.32, -24.0),
    ));
}

/// Deterministic tileable 128x128 organic surface texture generator for Bevy PBR terrain materials
/// (ocean waves, wind-rippled sand, chaparral grass, striated cliff rock, weathered concrete).
fn create_surface_noise_image(
    base: [u8; 3],
    delta: [i16; 3],
    strata_strength: f32,
    seed: u32,
) -> Image {
    let size = 128_u32;
    let mut data = vec![0_u8; (size * size * 4) as usize];
    for y in 0..size {
        for x in 0..size {
            let fx = x as f32 / size as f32 * std::f32::consts::TAU;
            let fy = y as f32 / size as f32 * std::f32::consts::TAU;
            let wave1 = (fx * 2.0 + fy * 1.0 + seed as f32 * 0.7).sin() * 0.5 + 0.5;
            let wave2 = (fx * 5.0 - fy * 4.0 + seed as f32 * 1.9).cos() * 0.5 + 0.5;
            let h = x.wrapping_mul(374761393)
                ^ y.wrapping_mul(668265263)
                ^ seed.wrapping_mul(1442695041);
            let grain = ((h ^ (h >> 13)).wrapping_mul(1274126177) & 0xff) as f32 / 255.0;
            let strata = ((fy * 6.0 + wave1 * 2.2).sin().abs()) * strata_strength;
            let t = (wave1 * 0.38 + wave2 * 0.28 + grain * 0.34 + strata - 0.5).clamp(-0.6, 0.6);

            let idx = ((y * size + x) * 4) as usize;
            for c in 0..3 {
                let v = (base[c] as i16 + (delta[c] as f32 * t) as i16).clamp(8, 248);
                data[idx + c] = v as u8;
            }
            data[idx + 3] = 255;
        }
    }
    Image::new(
        Extent3d {
            width: size,
            height: size,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        data,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    )
}

/// Builds the 1.44 km x 1.44 km San Verano & Bay County macro-geography:
/// Wave-textured Pacific Ocean, Golden Palm Beach & Del Verano Pier, Bay County Countryside & Mirror Lake,
/// Multi-crag Sierra Kronos Mountain Range, drivable Kronos Mountain Tunnel, Verano River & 5 bridges
/// (including the Central Bay Suspension Bridge), San Verano International Airport,
/// Port Verano Container Docks, and Eastside Industrial & regional vehicle depots.
#[allow(clippy::too_many_arguments)]
fn build_san_verano_macro_landscape(
    commands: &mut Commands,
    asset_server: &AssetServer,
    tracked: &mut TrackedGlbAssets,
    meshes: &mut ResMut<Assets<Mesh>>,
    materials: &mut ResMut<Assets<StandardMaterial>>,
    images: &mut ResMut<Assets<Image>>,
    unit_cube: Handle<Mesh>,
    helipad_cyl: Handle<Mesh>,
) {
    // 1. Procedural PBR Terrain Textures (zero extra draw calls, Mali/PowerVR friendly)
    let ocean_tex = images.add(create_surface_noise_image([14, 52, 84], [18, 32, 38], 0.14, 11));
    let water_tex = images.add(create_surface_noise_image([22, 80, 114], [22, 34, 36], 0.16, 23));
    let sand_tex = images.add(create_surface_noise_image([198, 178, 134], [28, 24, 20], 0.12, 37));
    let grass_tex = images.add(create_surface_noise_image([74, 96, 58], [32, 36, 22], 0.08, 53));
    let rock_tex = images.add(create_surface_noise_image([102, 98, 90], [42, 40, 36], 0.28, 71));
    let concrete_tex = images.add(create_surface_noise_image([84, 90, 98], [22, 22, 24], 0.06, 89));

    let ocean_mat = materials.add(StandardMaterial {
        base_color_texture: Some(ocean_tex),
        perceptual_roughness: 0.22,
        metallic: 0.35,
        ..default()
    });
    let water_mat = materials.add(StandardMaterial {
        base_color_texture: Some(water_tex),
        perceptual_roughness: 0.18,
        metallic: 0.38,
        ..default()
    });
    let sand_mat = materials.add(StandardMaterial {
        base_color_texture: Some(sand_tex),
        perceptual_roughness: 0.94,
        ..default()
    });
    let grass_mat = materials.add(StandardMaterial {
        base_color_texture: Some(grass_tex),
        perceptual_roughness: 0.95,
        ..default()
    });
    let rock_mat = materials.add(StandardMaterial {
        base_color_texture: Some(rock_tex),
        perceptual_roughness: 0.92,
        ..default()
    });
    let snow_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.84, 0.87, 0.90),
        perceptual_roughness: 0.84,
        ..default()
    });
    let concrete_mat = materials.add(StandardMaterial {
        base_color_texture: Some(concrete_tex),
        perceptual_roughness: 0.88,
        ..default()
    });
    let pier_wood_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.42, 0.31, 0.21),
        perceptual_roughness: 0.88,
        ..default()
    });
    let bridge_red_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.64, 0.22, 0.16),
        perceptual_roughness: 0.50,
        metallic: 0.55,
        ..default()
    });
    let dark_metal_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.11, 0.14, 0.18),
        perceptual_roughness: 0.62,
        metallic: 0.45,
        ..default()
    });
    let runway_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.16, 0.18, 0.21),
        perceptual_roughness: 0.86,
        ..default()
    });
    let stripe_white_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.92, 0.94, 0.96),
        unlit: true,
        ..default()
    });
    let glass_cyan_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.34, 0.44),
        perceptual_roughness: 0.14,
        metallic: 0.85,
        ..default()
    });
    let sodium_glow_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.78, 0.34),
        unlit: true,
        ..default()
    });
    let heli_pad_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.10, 0.76, 0.48),
        unlit: true,
        ..default()
    });
    let tank_pad_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.84, 0.54, 0.12),
        unlit: true,
        ..default()
    });

    // 24 km x 24 km surrounding Pacific Ocean plane (30 km extent)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(ocean_mat.clone()),
        Transform::from_xyz(0.0, WATER_LEVEL_OCEAN - 0.15, 0.0)
            .with_scale(Vec3::new(30_000.0, 0.30, 30_000.0)),
    ));

    // Great Redrock Causeway Bridge (connects Port Verano east directly to the Mojave Desert!)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(concrete_mat.clone()),
        Transform::from_xyz(
            (REDROCK_CAUSEWAY_BOUNDS.min_x + REDROCK_CAUSEWAY_BOUNDS.max_x) * 0.5,
            -0.5,
            (REDROCK_CAUSEWAY_BOUNDS.min_z + REDROCK_CAUSEWAY_BOUNDS.max_z) * 0.5,
        )
        .with_scale(Vec3::new(
            REDROCK_CAUSEWAY_BOUNDS.width(),
            1.0,
            REDROCK_CAUSEWAY_BOUNDS.depth(),
        )),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));

    // Redrock Mojave Desert Peninsula follows the atlas coastline (X = 1060..8250, Z = -2450..3850).
    let desert_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.76, 0.56, 0.36),
        perceptual_roughness: 0.96,
        ..default()
    });
    let mesa_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.60, 0.32, 0.22),
        perceptual_roughness: 0.94,
        ..default()
    });
    // Atlas-coastline desert floor, split around the coastal foothill and dune test tiles.
    // Cells outside the Redrock peninsula polygon are omitted, so the flat baseline no longer
    // paints or collides with ocean at the corners of its bounding box.
    for segment in REDROCK_DESERT_FLOOR_SEGMENTS {
        let (segment_mesh, vertices, triangles, center) = build_atlas_landmass_mesh(
            segment,
            &REDROCK_MAINLAND_OUTLINE,
            48.0,
            &[],
        );
        commands.spawn((
            Mesh3d(meshes.add(segment_mesh)),
            MeshMaterial3d(desert_mat.clone()),
            Transform::from_translation(center),
            RigidBody::Static,
            Collider::trimesh(vertices, triangles),
        ));
    }
    // Mojave Interstate + Desert Oasis Airstrip
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(runway_mat.clone()),
        Transform::from_xyz(2760.0, 0.06, 0.0).with_scale(Vec3::new(3300.0, 0.08, 22.0)),
    ));
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(runway_mat.clone()),
        Transform::from_xyz(2450.0, 0.08, 85.0).with_scale(Vec3::new(520.0, 0.08, 32.0)),
    ));
    // Redrock mesas use matching atlas centers/extents (selected around the tested dune tile
    // and Mojave highway so those authored traversal corridors remain unobstructed).
    for &(mx, mz, mw, mh, md) in &[
        (5_200.0_f32, 1_650.0_f32, 1_520.0_f32, 142.0_f32, 920.0_f32), // Scorpion Ridge
        (2_650.0, 2_450.0, 1_160.0, 112.0, 1_080.0),                  // Dustbowl Spire
        (6_400.0, 650.0, 1_640.0, 190.0, 1_440.0),                    // Sunburst Canyon Bluff
    ] {
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(mesa_mat.clone()),
            Transform::from_xyz(mx, mh * 0.5, mz).with_scale(Vec3::new(mw, mh, md)),
            RigidBody::Static,
            Collider::cuboid(1.0, 1.0, 1.0),
        ));
    }

    // Sierra's baseline follows the atlas peninsula outline; the old 8 km rectangle
    // filled large wedges of Pacific Ocean with walkable ground.
    let (sierra_mesh, sierra_vertices, sierra_triangles, sierra_center) =
        build_atlas_landmass_mesh(SIERRA_BASE_BOUNDS, &SIERRA_MAINLAND_OUTLINE, 64.0, &[]);
    commands.spawn((
        Mesh3d(meshes.add(sierra_mesh)),
        MeshMaterial3d(grass_mat.clone()),
        Transform::from_translation(sierra_center),
        RigidBody::Static,
        Collider::trimesh(sierra_vertices, sierra_triangles),
    ));
    let sierra_cone = meshes.add(Cone::new(1.0, 1.0));
    // Principal massif anchors match the atlas `SIERRA_PEAKS` world coordinates.
    for &(px, pz, radius_x, radius_z, h) in &[
        (-1_650.0_f32, -4_200.0_f32, 1_550.0_f32, 1_280.0_f32, 460.0_f32),
        (1_150.0, -3_950.0, 1_450.0, 1_180.0, 395.0),
        (-280.0, -6_100.0, 1_750.0, 1_250.0, 340.0),
        (-2_850.0, -2_650.0, 1_120.0, 980.0, 265.0),
        (2_450.0, -2_500.0, 1_220.0, 1_050.0, 310.0),
    ] {
        commands.spawn((
            Mesh3d(sierra_cone.clone()),
            MeshMaterial3d(rock_mat.clone()),
            Transform::from_xyz(px, h * 0.5, pz).with_scale(Vec3::new(radius_x, h, radius_z)),
        ));
        commands.spawn((
            Mesh3d(sierra_cone.clone()),
            MeshMaterial3d(snow_mat.clone()),
            Transform::from_xyz(px, h * 0.84, pz).with_scale(Vec3::new(
                radius_x * 0.34,
                h * 0.34,
                radius_z * 0.34,
            )),
        ));
    }

    // 5 Outer Pacific Islands (walkable/landable discs + Lighthouse Cay beacon)
    let island_cyl = meshes.add(Cylinder::new(1.0, 1.0));
    for island in &ATLAS_OUTER_ISLANDS {
        let ix = island.center_x;
        let iz = island.center_z;
        let radius_x = island.radius_x;
        let radius_z = island.radius_z;
        let peak_h = atlas_island_peak_height(island);
        let top_mat = match island.id {
            RegionId::ObsidianIsle => rock_mat.clone(),
            RegionId::FortBastion => concrete_mat.clone(),
            _ => grass_mat.clone(),
        };
        commands.spawn((
            Mesh3d(island_cyl.clone()),
            MeshMaterial3d(sand_mat.clone()),
            Transform::from_xyz(ix, -0.7, iz).with_scale(Vec3::new(radius_x, 1.4, radius_z)),
            RigidBody::Static,
            Collider::cylinder(1.0, 1.0),
        ));
        commands.spawn((
            Mesh3d(island_cyl.clone()),
            MeshMaterial3d(top_mat),
            Transform::from_xyz(ix, 0.02, iz)
                .with_scale(Vec3::new(radius_x * 0.82, 0.04, radius_z * 0.82)),
        ));
        if peak_h > 40.0 {
            commands.spawn((
                Mesh3d(sierra_cone.clone()),
                MeshMaterial3d(rock_mat.clone()),
                Transform::from_xyz(ix, peak_h * 0.5, iz)
                    .with_scale(Vec3::new(radius_x * 0.38, peak_h, radius_z * 0.38)),
            ));
        }
        if island.id == RegionId::LighthouseCay {
            commands.spawn((
                Mesh3d(meshes.add(Cylinder::new(3.5, 42.0))),
                MeshMaterial3d(stripe_white_mat.clone()),
                Transform::from_xyz(ix, 21.0, iz),
            ));
            commands.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(sodium_glow_mat.clone()),
                Transform::from_xyz(ix, 43.0, iz).with_scale(Vec3::splat(6.5)),
            ));
        }
    }

    // ── PHASE 2 STAGE 2.2 & 2.3: STREAMED REGIONAL SETTLEMENTS & OUTPOSTS ────
    let settle_stucco = materials.add(StandardMaterial {
        base_color: Color::srgb(0.85, 0.76, 0.62),
        perceptual_roughness: 0.92,
        ..default()
    });
    let settle_trim = materials.add(StandardMaterial {
        base_color: Color::srgb(0.24, 0.27, 0.31),
        perceptual_roughness: 0.62,
        metallic: 0.35,
        ..default()
    });
    let settle_steel = materials.add(StandardMaterial {
        base_color: Color::srgb(0.49, 0.53, 0.58),
        perceptual_roughness: 0.42,
        metallic: 0.72,
        ..default()
    });
    let settle_solar = materials.add(StandardMaterial {
        base_color: Color::srgb(0.06, 0.17, 0.28),
        perceptual_roughness: 0.16,
        metallic: 0.84,
        ..default()
    });
    let settle_timber = materials.add(StandardMaterial {
        base_color: Color::srgb(0.42, 0.28, 0.16),
        perceptual_roughness: 0.9,
        ..default()
    });
    let settle_canvas = materials.add(StandardMaterial {
        base_color: Color::srgb(0.71, 0.61, 0.44),
        perceptual_roughness: 0.95,
        ..default()
    });
    let settle_pine = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.31, 0.20),
        perceptual_roughness: 0.9,
        ..default()
    });
    let settle_beacon_red = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.35, 0.35),
        emissive: LinearRgba::new(2.4, 0.25, 0.25, 1.0),
        ..default()
    });

    // Helper closure to attach both a detail chunk root and a distant HLOD proxy box
    let spawn_hlod = |cmds: &mut Commands, cx: f32, cy: f32, cz: f32, r: f32, sx: f32, sy: f32, sz: f32, mat: Handle<StandardMaterial>| {
        cmds.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(mat),
            Transform::from_xyz(cx, cy + sy * 0.5, cz).with_scale(Vec3::new(sx, sy, sz)),
            Visibility::Visible,
            WorldChunk {
                center: Vec2::new(cx, cz),
                stream_radius: r,
                is_lod: true,
                detailed: false,
            },
        ));
    };

    // A. Dustwater Junction — Redrock Desert Town (2450, -35)
    spawn_hlod(commands, 2450.0, 0.5, -35.0, 1950.0, 95.0, 12.0, 65.0, settle_stucco.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(2450.0, -35.0),
                stream_radius: 1950.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            // Gas Station canopy, fascia & convenience store
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_stucco.clone()),
                Transform::from_xyz(2420.0, 6.6, -46.0).with_scale(Vec3::new(24.0, 1.1, 14.0)),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(bridge_red_mat.clone()),
                Transform::from_xyz(2420.0, 7.2, -46.0).with_scale(Vec3::new(24.4, 0.55, 14.4)),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_stucco.clone()),
                Transform::from_xyz(2420.0, 2.7, -57.5).with_scale(Vec3::new(16.0, 4.6, 8.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_beacon_red.clone()),
                Transform::from_xyz(2404.0, 13.5, -39.0).with_scale(Vec3::new(5.2, 2.8, 0.8)),
            ));
            // Desert Motel L-shape strip
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_stucco.clone()),
                Transform::from_xyz(2505.0, 2.6, -46.0).with_scale(Vec3::new(36.0, 4.8, 9.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_trim.clone()),
                Transform::from_xyz(2505.0, 5.4, -44.8).with_scale(Vec3::new(37.4, 0.8, 12.2)),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_stucco.clone()),
                Transform::from_xyz(2519.5, 2.6, -33.0).with_scale(Vec3::new(9.0, 4.8, 22.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            // Elevated Steel Water Tower
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_steel.clone()),
                Transform::from_xyz(2472.0, 15.8, -84.0).with_scale(Vec3::new(8.2, 6.2, 8.2)),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_steel.clone()),
                Transform::from_xyz(2472.0, 6.7, -84.0).with_scale(Vec3::new(5.4, 13.0, 5.4)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
        });

    // B. Mojave Solar Array (3100, -420) & Redrock Canyon Arch Bridge (3650, 0)
    spawn_hlod(commands, 3100.0, 0.5, -420.0, 2100.0, 120.0, 5.0, 84.0, settle_solar.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(3100.0, -420.0),
                stream_radius: 2100.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            for rx in -2..=2 {
                for rz in -2..=2 {
                    let px = 3100.0 + rx as f32 * 21.0;
                    let pz = -420.0 + rz as f32 * 15.0;
                    p.spawn((
                        Mesh3d(unit_cube.clone()),
                        MeshMaterial3d(settle_solar.clone()),
                        Transform::from_xyz(px, 2.7, pz)
                            .with_rotation(Quat::from_rotation_x(0.42))
                            .with_scale(Vec3::new(12.5, 0.3, 4.8)),
                    ));
                }
            }
        });

    spawn_hlod(commands, 3650.0, 0.5, 0.0, 2200.0, 118.0, 18.0, 24.0, bridge_red_mat.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(3650.0, 0.0),
                stream_radius: 2200.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(concrete_mat.clone()),
                Transform::from_xyz(3650.0, 0.9, 0.0).with_scale(Vec3::new(118.0, 1.4, 24.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            for &rz in &[-11.5_f32, 11.5_f32] {
                p.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(bridge_red_mat.clone()),
                    Transform::from_xyz(3650.0, 10.0, rz).with_scale(Vec3::new(92.0, 2.2, 1.6)),
                ));
            }
        });

    // C. Pinecrest Summit — Northern Sierra Alpine Ski Lodge, Radio Tower & Pines (-320, -2450)
    spawn_hlod(commands, -320.0, 14.0, -2450.0, 2300.0, 70.0, 26.0, 70.0, settle_timber.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(-320.0, -2450.0),
                stream_radius: 2300.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_timber.clone()),
                Transform::from_xyz(-345.0, 17.1, -2445.0).with_scale(Vec3::new(26.0, 6.2, 18.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(sierra_cone.clone()),
                MeshMaterial3d(settle_trim.clone()),
                Transform::from_xyz(-345.0, 25.5, -2445.0).with_scale(Vec3::new(20.0, 11.5, 20.0)),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(sodium_glow_mat.clone()),
                Transform::from_xyz(-345.0, 17.4, -2435.8).with_scale(Vec3::new(15.0, 2.8, 0.4)),
            ));
            // Radio Transmission Tower + aviation beacons
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_steel.clone()),
                Transform::from_xyz(-290.0, 41.0, -2465.0).with_scale(Vec3::new(3.6, 54.0, 3.6)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_beacon_red.clone()),
                Transform::from_xyz(-290.0, 68.8, -2465.0).with_scale(Vec3::splat(2.4)),
            ));
            for i in 0..24 {
                let ang = (i as f32 * 2.4) % std::f32::consts::TAU;
                let rad = 32.0 + ((i * 29) % 140) as f32;
                let tx = -320.0 + ang.cos() * rad;
                let tz = -2450.0 + ang.sin() * rad;
                p.spawn((
                    Mesh3d(sierra_cone.clone()),
                    MeshMaterial3d(settle_pine.clone()),
                    Transform::from_xyz(tx, 21.0, tz).with_scale(Vec3::new(5.5, 14.0, 5.5)),
                ));
            }
        });

    // D. Port Verano Extended Quay & Control Watchtower (530, 415)
    spawn_hlod(commands, 530.0, 0.0, 415.0, 1400.0, 48.0, 18.0, 28.0, concrete_mat.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(530.0, 415.0),
                stream_radius: 1400.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(concrete_mat.clone()),
                Transform::from_xyz(530.0, 0.3, 422.0).with_scale(Vec3::new(52.0, 1.2, 22.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(concrete_mat.clone()),
                Transform::from_xyz(516.0, 9.0, 418.0).with_scale(Vec3::new(7.5, 18.0, 7.5)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(glass_cyan_mat.clone()),
                Transform::from_xyz(516.0, 19.6, 418.0).with_scale(Vec3::new(10.5, 4.2, 10.5)),
            ));
        });

    // E. Outer Island Settlements (Lighthouse Cay Dock, Obsidian Bandit Camp, Palm Atoll Cabanas, Fort Bastion Radar)
    spawn_hlod(commands, -2350.0, 0.8, 3200.0, 2200.0, 38.0, 16.0, 38.0, stripe_white_mat.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(-2350.0, 3200.0),
                stream_radius: 2200.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(stripe_white_mat.clone()),
                Transform::from_xyz(-2332.0, 3.5, 3210.0).with_scale(Vec3::new(14.0, 5.2, 10.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(pier_wood_mat.clone()),
                Transform::from_xyz(-1800.0, 0.75, 3200.0).with_scale(Vec3::new(46.0, 0.8, 8.5)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
        });

    spawn_hlod(commands, -6400.0, 1.0, 4200.0, 2200.0, 52.0, 14.0, 48.0, settle_timber.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(-6400.0, 4200.0),
                stream_radius: 2200.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_timber.clone()),
                Transform::from_xyz(-6400.0, 6.5, 4200.0).with_scale(Vec3::new(4.8, 11.0, 4.8)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            for &(dx, dz) in &[(-18.0_f32, 12.0_f32), (16.0, 14.0), (-10.0, -20.0)] {
                p.spawn((
                    Mesh3d(sierra_cone.clone()),
                    MeshMaterial3d(settle_canvas.clone()),
                    Transform::from_xyz(-6400.0 + dx, 3.0, 4200.0 + dz)
                        .with_scale(Vec3::new(6.8, 4.2, 6.8)),
                ));
            }
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_beacon_red.clone()),
                Transform::from_xyz(-6400.0, 1.8, 4214.0).with_scale(Vec3::splat(2.0)),
            ));
        });

    spawn_hlod(commands, -3400.0, 0.8, -750.0, 2100.0, 50.0, 8.0, 36.0, settle_canvas.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(-3400.0, -750.0),
                stream_radius: 2100.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(pier_wood_mat.clone()),
                Transform::from_xyz(-2580.0, 0.7, -750.0).with_scale(Vec3::new(44.0, 0.7, 7.5)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            for i in -1..=1 {
                p.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(settle_timber.clone()),
                    Transform::from_xyz(-3400.0 + i as f32 * 16.0, 2.8, -732.0)
                        .with_scale(Vec3::new(6.8, 3.6, 6.8)),
                ));
                p.spawn((
                    Mesh3d(sierra_cone.clone()),
                    MeshMaterial3d(settle_canvas.clone()),
                    Transform::from_xyz(-3400.0 + i as f32 * 16.0, 6.0, -732.0)
                        .with_scale(Vec3::new(6.2, 3.2, 6.2)),
                ));
            }
        });

    spawn_hlod(commands, 2200.0, 1.5, 6800.0, 2300.0, 56.0, 18.0, 42.0, settle_steel.clone());
    commands
        .spawn((
            Transform::default(),
            Visibility::Hidden,
            WorldChunk {
                center: Vec2::new(2200.0, 6800.0),
                stream_radius: 2300.0,
                is_lod: false,
                detailed: false,
            },
        ))
        .with_children(|p| {
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(concrete_mat.clone()),
                Transform::from_xyz(2200.0, 5.2, 6800.0).with_scale(Vec3::new(28.0, 7.5, 22.0)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(settle_steel.clone()),
                Transform::from_xyz(2200.0, 14.5, 6800.0).with_scale(Vec3::new(2.4, 11.0, 2.4)),
            ));
            p.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(stripe_white_mat.clone()),
                Transform::from_xyz(2200.0, 20.4, 6800.0)
                    .with_rotation(Quat::from_rotation_x(0.72))
                    .with_scale(Vec3::new(12.0, 12.0, 1.8)),
            ));
        });

    // 2. Golden Palm Beach (West Coast X = -555..-455) & Del Verano Pier
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(sand_mat),
        Transform::from_xyz(-505.0, 0.02, 20.0).with_scale(Vec3::new(110.0, 0.05, 760.0)),
    ));
    // Del Verano Boardwalk Pier jutting west into the Pacific at Z = 64
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(pier_wood_mat.clone()),
        Transform::from_xyz(-592.0, 1.3, 64.0).with_scale(Vec3::new(132.0, 0.45, 16.0)),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(pier_wood_mat),
        Transform::from_xyz(-518.0, 0.65, 64.0)
            .with_rotation(Quat::from_rotation_z(-0.08))
            .with_scale(Vec3::new(18.0, 0.35, 14.0)),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));
    for pi in 0..8 {
        let pz = -260.0 + pi as f32 * 78.0;
        commands.spawn((
            tracked_glb_scene_root(asset_server, tracked, GLB_MAP_PALM_TREE),
            Transform::from_xyz(-474.0, 0.05, pz)
                .with_rotation(Quat::from_rotation_y(pi as f32 * 1.1)),
        ));
    }

    // 3. Bay County Countryside (North Z = -610..-345) & Mirror Lake
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(grass_mat.clone()),
        Transform::from_xyz(35.0, 0.02, -482.0).with_scale(Vec3::new(1160.0, 0.05, 276.0)),
    ));
    // Mirror Lake at (-55, -515)
    let lake_mesh = meshes.add(Cylinder::new(1.0, 0.08));
    commands.spawn((
        Mesh3d(lake_mesh),
        MeshMaterial3d(water_mat.clone()),
        Transform::from_xyz(-55.0, 0.06, -515.0).with_scale(Vec3::new(82.0, 1.0, 44.0)),
    ));

    // 4. Multi-Crag Rugged Sierra Kronos Mountain Massifs (asymmetric ridges + granite buttresses)
    let crag_mesh = meshes.add(Cone::new(1.0, 1.0));
    let peaks: [(f32, f32, f32, f32, bool); 5] = [
        (-260.0, -535.0, 132.0, 136.0, true),  // Mount Kronos
        (-425.0, -540.0, 102.0, 108.0, true),  // Eagle Peak
        (220.0, -548.0, 96.0, 84.0, false),    // Redrock Mesa
        (465.0, -518.0, 84.0, 72.0, false),    // North Ridge
        (-135.0, -575.0, 74.0, 64.0, false),   // Cedar Bluff
    ];
    for (idx, &(px, pz, rad, h, snow)) in peaks.iter().enumerate() {
        let yaw = idx as f32 * 0.72;
        // Wide forested talus apron
        commands.spawn((
            Mesh3d(crag_mesh.clone()),
            MeshMaterial3d(grass_mat.clone()),
            Transform::from_xyz(px, h * 0.22, pz)
                .with_rotation(Quat::from_rotation_y(yaw))
                .with_scale(Vec3::new(rad * 1.15, h * 0.44, rad * 0.92)),
        ));
        // Main weathered granite crag & two asymmetric flank ridges for natural alpine silhouette
        commands.spawn((
            Mesh3d(crag_mesh.clone()),
            MeshMaterial3d(rock_mat.clone()),
            Transform::from_xyz(px, h * 0.48, pz)
                .with_rotation(Quat::from_rotation_y(yaw + 0.4))
                .with_scale(Vec3::new(rad * 0.74, h * 0.88, rad * 0.62)),
        ));
        for &(ox, oz, s_rad, s_h) in &[(-0.36_f32, 0.14_f32, 0.56_f32, 0.62_f32), (0.34, -0.16, 0.52, 0.58)] {
            commands.spawn((
                Mesh3d(crag_mesh.clone()),
                MeshMaterial3d(rock_mat.clone()),
                Transform::from_xyz(px + rad * ox, h * s_h * 0.45, pz + rad * oz)
                    .with_rotation(Quat::from_rotation_y(yaw - ox * 2.0))
                    .with_scale(Vec3::new(rad * s_rad, h * s_h, rad * (s_rad * 0.82))),
            ));
        }
        if snow {
            commands.spawn((
                Mesh3d(crag_mesh.clone()),
                MeshMaterial3d(snow_mat.clone()),
                Transform::from_xyz(px, h * 0.84, pz)
                    .with_rotation(Quat::from_rotation_y(yaw + 0.4))
                    .with_scale(Vec3::new(rad * 0.26, h * 0.26, rad * 0.22)),
            ));
        }
    }

    // 5. Drivable Kronos Mountain Tunnel (X = -335..-185, Z = -448)
    let tunnel = KRONOS_ROAD_TUNNEL;
    let tunnel_len = tunnel.length_m;
    let tunnel_cx = tunnel.center.x;
    let tunnel_z = tunnel.center.y;
    for dz in [-tunnel.wall_offset_m, tunnel.wall_offset_m] {
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(concrete_mat.clone()),
            Transform::from_xyz(
                tunnel_cx,
                tunnel.wall_height_m * 0.5,
                tunnel_z + dz,
            )
            .with_scale(Vec3::new(
                tunnel_len,
                tunnel.wall_height_m,
                tunnel.wall_thickness_m,
            )),
            RigidBody::Static,
            Collider::cuboid(1.0, 1.0, 1.0),
        ));
    }
    // Tunnel ceiling vault & rocky ridge overburden
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(concrete_mat.clone()),
        Transform::from_xyz(tunnel_cx, tunnel.ceiling_center_y_m, tunnel_z).with_scale(Vec3::new(
            tunnel_len,
            tunnel.ceiling_thickness_m,
            2.0 * (tunnel.wall_offset_m + tunnel.wall_thickness_m * 0.5),
        )),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));
    commands.spawn((
        Mesh3d(crag_mesh),
        MeshMaterial3d(rock_mat),
        Transform::from_xyz(tunnel_cx, 28.0, tunnel_z).with_scale(Vec3::new(76.0, 34.0, 34.0)),
    ));
    // Tunnel overhead sodium lamps
    for li in 0..5 {
        let lx = tunnel_cx - tunnel_len * 0.4 + li as f32 * tunnel_len * 0.2;
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(sodium_glow_mat.clone()),
            Transform::from_xyz(lx, tunnel.wall_height_m - 0.6, tunnel_z)
                .with_scale(Vec3::new(3.2, 0.3, 1.4)),
        ));
    }

    // 6. Verano River (X = 348, width 52m) & 5 Cross-River Bridges
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(water_mat),
        Transform::from_xyz(348.0, 0.02, -10.0).with_scale(Vec3::new(52.0, 0.05, 1190.0)),
    ));
    let bridge_zs = [-448.0_f32, -192.0, 0.0, 192.0, 352.0];
    for &bz in &bridge_zs {
        // Solid raised bridge deck & concrete side guardrails
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(concrete_mat.clone()),
            Transform::from_xyz(348.0, 0.08, bz).with_scale(Vec3::new(66.0, 0.14, 24.0)),
        ));
        for &rz in &[-12.2_f32, 12.2_f32] {
            commands.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(concrete_mat.clone()),
                Transform::from_xyz(348.0, 1.1, bz + rz).with_scale(Vec3::new(66.0, 1.6, 0.8)),
                RigidBody::Static,
                Collider::cuboid(1.0, 1.0, 1.0),
            ));
        }
    }
    // Flagship Central Bay Suspension Bridge Towers & Cables at (348, 0)
    for &tx in &[328.0_f32, 368.0_f32] {
        for &tz in &[-12.2_f32, 12.2_f32] {
            commands.spawn((
                Mesh3d(unit_cube.clone()),
                MeshMaterial3d(bridge_red_mat.clone()),
                Transform::from_xyz(tx, 17.5, tz).with_scale(Vec3::new(2.2, 35.0, 2.2)),
            ));
        }
        // Top & mid cross-girders spanning roadway
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(bridge_red_mat.clone()),
            Transform::from_xyz(tx, 33.0, 0.0).with_scale(Vec3::new(2.0, 2.2, 26.5)),
        ));
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(bridge_red_mat.clone()),
            Transform::from_xyz(tx, 18.0, 0.0).with_scale(Vec3::new(1.6, 1.8, 25.5)),
        ));
    }
    // Twin overhead suspension cables along Central Bay Bridge
    for &tz in &[-12.2_f32, 12.2_f32] {
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(bridge_red_mat.clone()),
            Transform::from_xyz(348.0, 31.5, tz).with_scale(Vec3::new(42.0, 0.65, 0.65)),
        ));
    }

    // 7. San Verano International Airport (South-West Z = 385..560)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(concrete_mat.clone()),
        Transform::from_xyz(-130.0, 0.025, 470.0).with_scale(Vec3::new(620.0, 0.05, 178.0)),
    ));
    // Runway 09L/27R (560m x 34m at Z = 488)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(runway_mat),
        Transform::from_xyz(-130.0, 0.05, 488.0).with_scale(Vec3::new(560.0, 0.04, 34.0)),
    ));
    // Runway white dashed centerline stripes
    for si in 0..14 {
        let sx = -390.0 + si as f32 * 40.0;
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(stripe_white_mat.clone()),
            Transform::from_xyz(sx, 0.075, 488.0).with_scale(Vec3::new(18.0, 0.02, 1.6)),
        ));
    }
    // Airport Concourse Terminal & 3 Aviation Hangars (with static colliders)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(concrete_mat.clone()),
        Transform::from_xyz(-60.0, 8.0, 412.0).with_scale(Vec3::new(112.0, 16.0, 32.0)),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
    ));
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(glass_cyan_mat.clone()),
        Transform::from_xyz(-60.0, 9.0, 428.5).with_scale(Vec3::new(104.0, 9.0, 0.8)),
    ));
    for hi in 0..3 {
        let hx = 52.0 + hi as f32 * 48.0;
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(concrete_mat.clone()),
            Transform::from_xyz(hx, 7.5, 418.0).with_scale(Vec3::new(36.0, 15.0, 32.0)),
            RigidBody::Static,
            Collider::cuboid(1.0, 1.0, 1.0),
        ));
    }
    // Realistic CC0 Airport ATC Control Tower at (-145, 412)
    commands.spawn((
        tracked_glb_scene_root(asset_server, tracked, GLB_LANDMARK_ATC_TOWER),
        Transform::from_xyz(-145.0, 0.9552 * 22.0, 412.0).with_scale(Vec3::splat(22.0)),
    ));
    commands.spawn((
        Transform::from_xyz(-145.0, 18.0, 412.0),
        RigidBody::Static,
        Collider::cuboid(10.0, 36.0, 10.0),
    ));
    // Parked realistic Commercial Airliners on apron
    for &(ax, az, ayaw) in &[(-155.0_f32, 488.0_f32, 1.57_f32), (-15.0_f32, 444.0_f32, 0.4_f32)] {
        commands.spawn((
            tracked_glb_scene_root(asset_server, tracked, GLB_LANDMARK_AIRLINER),
            Transform::from_xyz(ax, 0.3342 * 16.0, az)
                .with_rotation(Quat::from_rotation_y(ayaw))
                .with_scale(Vec3::splat(16.0)),
        ));
    }
    // Realistic beach lifeguard towers along West Pacific shoreline
    for &lz in &[-140.0_f32, 60.0_f32, 240.0_f32] {
        commands.spawn((
            tracked_glb_scene_root(asset_server, tracked, GLB_LANDMARK_LIFEGUARD),
            Transform::from_xyz(-435.0, 0.9523 * 4.5, lz)
                .with_rotation(Quat::from_rotation_y(-std::f32::consts::FRAC_PI_2))
                .with_scale(Vec3::splat(4.5)),
        ));
    }
    // Realistic Countryside Ranch Barn & Alpine Scots Pine Trees in Sierra Kronos Foothills
    commands.spawn((
        tracked_glb_scene_root(asset_server, tracked, GLB_LANDMARK_BARN),
        Transform::from_xyz(175.0, 0.8581 * 9.5, -365.0).with_scale(Vec3::splat(9.5)),
    ));
    for &(px, pz, ps) in &[
        (-360.0_f32, -410.0_f32, 11.0_f32),
        (-285.0_f32, -425.0_f32, 12.5_f32),
        (115.0_f32, -420.0_f32, 11.5_f32),
        (240.0_f32, -415.0_f32, 12.0_f32),
        (315.0_f32, -390.0_f32, 10.5_f32),
    ] {
        commands.spawn((
            tracked_glb_scene_root(asset_server, tracked, GLB_MAP_PINE_TREE),
            Transform::from_xyz(px, 0.9565 * ps, pz).with_scale(Vec3::splat(ps)),
        ));
    }
    // Dedicated Airport Helipad at (-250, 412) + Flyable Helicopter
    commands.spawn((
        Mesh3d(helipad_cyl.clone()),
        MeshMaterial3d(heli_pad_mat.clone()),
        Transform::from_xyz(-250.0, 0.14, 412.0),
    ));
    spawn_helicopter(
        commands,
        asset_server,
        tracked,
        unit_cube.clone(),
        dark_metal_mat.clone(),
        Vec3::new(-250.0, 1.8, 412.0),
    );

    // 8. Port Verano Container Docks (South-East X = 400..615, Z = 340..555)
    commands.spawn((
        Mesh3d(unit_cube.clone()),
        MeshMaterial3d(concrete_mat.clone()),
        Transform::from_xyz(505.0, 0.04, 450.0).with_scale(Vec3::new(220.0, 0.08, 215.0)),
    ));
    let container_colors = [
        materials.add(StandardMaterial {
            base_color: Color::srgb(0.76, 0.19, 0.17),
            perceptual_roughness: 0.72,
            ..default()
        }),
        materials.add(StandardMaterial {
            base_color: Color::srgb(0.15, 0.42, 0.72),
            perceptual_roughness: 0.72,
            ..default()
        }),
        materials.add(StandardMaterial {
            base_color: Color::srgb(0.84, 0.56, 0.14),
            perceptual_roughness: 0.72,
            ..default()
        }),
        materials.add(StandardMaterial {
            base_color: Color::srgb(0.16, 0.54, 0.36),
            perceptual_roughness: 0.72,
            ..default()
        }),
    ];
    // Realistic CC0 Shipping Containers + Berth Cargo Ship & Luxury Yachts at Port Verano
    for row in 0..2 {
        for col in 0..2 {
            let cx = 532.0 + col as f32 * 26.0;
            let cz = 376.0 + row as f32 * 42.0;
            let _ = &container_colors;
            commands.spawn((
                tracked_glb_scene_root(asset_server, tracked, GLB_PROP_CONTAINER),
                Transform::from_xyz(cx, 0.9401 * 5.2, cz).with_scale(Vec3::splat(5.2)),
            ));
            commands.spawn((
                Transform::from_xyz(cx, 4.8, cz),
                RigidBody::Static,
                Collider::cuboid(10.0, 9.6, 10.0),
            ));
        }
    }
    commands.spawn((
        tracked_glb_scene_root(asset_server, tracked, GLB_LANDMARK_CARGO_SHIP),
        Transform::from_xyz(640.0, 0.3508 * 42.0 - 3.0, 445.0).with_scale(Vec3::splat(42.0)),
    ));
    for &(yx, yz, yyaw) in &[(-525.0_f32, 165.0_f32, 0.35_f32), (-540.0_f32, -85.0_f32, -0.25_f32)] {
        commands.spawn((
            tracked_glb_scene_root(asset_server, tracked, GLB_LANDMARK_YACHT),
            Transform::from_xyz(yx, 0.4074 * 14.0 - 1.8, yz)
                .with_rotation(Quat::from_rotation_y(yyaw))
                .with_scale(Vec3::splat(14.0)),
        ));
    }
    // 3 Towering 26m Red Gantry Cranes along East Quay
    for ci in 0..3 {
        let cz = 376.0 + ci as f32 * 64.0;
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(bridge_red_mat.clone()),
            Transform::from_xyz(602.0, 13.0, cz).with_scale(Vec3::new(3.5, 26.0, 14.0)),
        ));
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(bridge_red_mat.clone()),
            Transform::from_xyz(586.0, 25.0, cz).with_scale(Vec3::new(42.0, 2.6, 4.0)),
        ));
    }
    // Port Coastguard Helipad at (492, 455) + Flyable Helicopter
    commands.spawn((
        Mesh3d(helipad_cyl),
        MeshMaterial3d(heli_pad_mat),
        Transform::from_xyz(492.0, 0.14, 455.0),
    ));
    spawn_helicopter(
        commands,
        asset_server,
        tracked,
        unit_cube.clone(),
        dark_metal_mat,
        Vec3::new(492.0, 1.8, 455.0),
    );

    // 9. Eastside Industrial Warehouses (East of Verano River X = 490..570) & Regional Tank Depots
    let ind_spots: [(f32, f32, f32, f32, f32); 5] = [
        (518.0, -96.0, 48.0, 15.0, 36.0),
        (518.0, 32.0, 46.0, 18.0, 40.0),
        (518.0, 160.0, 52.0, 14.0, 34.0),
        (518.0, 256.0, 44.0, 16.0, 36.0),
        (498.0, -310.0, 44.0, 14.0, 32.0),
    ];
    for &(ix, iz, iw, ih, id) in &ind_spots {
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(concrete_mat.clone()),
            Transform::from_xyz(ix, ih * 0.5, iz).with_scale(Vec3::new(iw, ih, id)),
            RigidBody::Static,
            Collider::cuboid(1.0, 1.0, 1.0),
        ));
    }
    // Eastside Armor Tank Depot (480, -224) & Kronos Base Tank Depot (-160, -384)
    for &(tx, tz) in &[(480.0_f32, -224.0_f32), (-160.0_f32, -384.0_f32)] {
        commands.spawn((
            Mesh3d(unit_cube.clone()),
            MeshMaterial3d(tank_pad_mat.clone()),
            Transform::from_xyz(tx, 0.14, tz).with_scale(Vec3::new(24.0, 0.12, 24.0)),
        ));
        spawn_tank(commands, asset_server, tracked, Vec3::new(tx, 1.25, tz));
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
            // Realistic Mid-Poly Police Helicopter .glb (normalized 1:1 meters, minY=0, forward=-Z)
            heli.spawn((
                tracked_glb_scene_root(asset_server, tracked, GLB_CAR_HELICOPTER),
                Transform::from_xyz(0.0, -1.08, 0.0).with_scale(Vec3::splat(0.84)),
            ));
            // Animated Spinning Main Rotor mounted above mast
            heli.spawn((
                MainRotor,
                Transform::from_xyz(0.0, 3.35, 0.0),
                Visibility::Inherited,
            ))
            .with_children(|rotor| {
                rotor.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_scale(Vec3::new(10.2, 0.07, 0.30)),
                ));
                rotor.spawn((
                    Mesh3d(unit_cube.clone()),
                    MeshMaterial3d(dark_mat.clone()),
                    Transform::from_scale(Vec3::new(0.30, 0.07, 10.2)),
                ));
            });
            // Animated Spinning Tail Rotor
            heli.spawn((
                TailRotor,
                Transform::from_xyz(0.38, 1.38, 4.35),
                Visibility::Inherited,
            ))
            .with_children(|tr| {
                tr.spawn((
                    Mesh3d(unit_cube),
                    MeshMaterial3d(dark_mat),
                    Transform::from_scale(Vec3::new(0.08, 1.65, 0.18)),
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
    let specs: [(bool, f32, f32, f32, bool, VehicleStyle); 26] = [
        // Parked Crimson Supercar right beside central Starting Point
        (true, -1.0, 5.8, 13.5, true, VehicleStyle::Supercar),
        // Parked Street Superbike on opposite curb of Starting Point
        (true, -1.0, -5.8, 12.0, true, VehicleStyle::Bike),
        // Parked GTA Orange Muscle Car near Central Plaza East
        (false, 1.0, 14.5, 16.0, true, VehicleStyle::Muscle),
        // Parked Police Interceptor near plaza north
        (false, 1.0, -16.0, -12.0, true, VehicleStyle::Police),
        // Parked Fire Truck outside City Fire Station (96, -32)
        (true, 1.0, 74.0, -32.0, true, VehicleStyle::Heavy),
        // Parked Ambulance outside City Hospital (-32, 32)
        (true, -1.0, -14.0, 32.0, true, VehicleStyle::Heavy),
        // Active Police Cruisers, Supercars, Muscle Cars, Bikes, Taxis, Sedans & Buses on 9x9 avenues
        (true, 1.0, -64.0 + 4.8, -140.0, false, VehicleStyle::Police),
        (true, -1.0, -64.0 - 4.8, 120.0, false, VehicleStyle::Supercar),
        (true, 1.0, 64.0 + 4.8, -60.0, false, VehicleStyle::Sedan),
        (true, -1.0, 64.0 - 4.8, 140.0, false, VehicleStyle::Police),
        (false, 1.0, -64.0 + 4.8, -100.0, false, VehicleStyle::Muscle),
        (false, -1.0, 64.0 - 4.8, 100.0, false, VehicleStyle::Bike),
        (true, 1.0, 128.0 + 4.8, -90.0, false, VehicleStyle::Police),
        (false, -1.0, -128.0 - 4.8, 90.0, false, VehicleStyle::Supercar),
        (true, -1.0, 0.0 + 4.8, 78.0, false, VehicleStyle::Sedan),
        (true, 1.0, 192.0 + 4.8, -160.0, false, VehicleStyle::Muscle),
        (false, -1.0, 192.0 - 4.8, 150.0, false, VehicleStyle::Police),
        (true, -1.0, -192.0 - 4.8, 180.0, false, VehicleStyle::Heavy),
        (false, 1.0, -192.0 + 4.8, -140.0, false, VehicleStyle::Bike),
        (false, 1.0, 0.0 + 4.8, -72.0, false, VehicleStyle::Sedan),
        // Interstate I-95 Ring Freeway, Central Bay Bridge & Airport Cruisers
        (false, 1.0, -448.0 + 5.2, -260.0, false, VehicleStyle::Supercar),
        (false, -1.0, 352.0 - 5.2, 220.0, false, VehicleStyle::Police),
        (true, 1.0, -448.0 + 5.2, -140.0, false, VehicleStyle::Muscle),
        (true, -1.0, 448.0 - 5.2, 160.0, false, VehicleStyle::Heavy),
        (false, 1.0, 0.0 - 5.2, 310.0, false, VehicleStyle::Supercar),
        (false, -1.0, 452.0, -140.0, true, VehicleStyle::Supercar),
    ];

    for (idx, &(axis_z, dir, lane_coord, start, parked, style)) in specs.iter().enumerate() {
        let is_police = style == VehicleStyle::Police;
        let pos = if axis_z {
            Vec3::new(lane_coord, 0.68, start)
        } else {
            Vec3::new(start, 0.68, lane_coord)
        };
        if validate_vehicle_placement(pos.x, pos.z).is_err() {
            continue;
        }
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
            VehicleStyle::Bike => (Collider::cuboid(0.95, 1.05, 2.25), Mass(320.0)),
            VehicleStyle::Supercar => (Collider::cuboid(2.35, 1.05, 4.6), Mass(1150.0)),
            VehicleStyle::Muscle => (Collider::cuboid(2.3, 1.15, 4.8), Mass(1320.0)),
            VehicleStyle::Heavy => (Collider::cuboid(2.45, 1.85, 5.8), Mass(2600.0)),
            _ => (Collider::cuboid(2.25, 1.2, 4.7), Mass(1250.0)),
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
                            VehicleStyle::Police => 21.0,
                            VehicleStyle::Supercar => 23.0,
                            VehicleStyle::Muscle => 20.0,
                            VehicleStyle::Bike => 19.0,
                            VehicleStyle::Heavy => 12.5,
                            VehicleStyle::Sedan => 14.5 + (idx % 3) as f32 * 2.5,
                        }
                    },
                    lane_coord,
                    stun_timer: 0.0,
                    parked,
                    is_police,
                    style,
                    driver_controlled: false,
                    health: if style == VehicleStyle::Heavy { 180.0 } else { 100.0 },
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
                        Transform::from_xyz(0.0, -0.52, 0.0),
                    ));
                }
                VehicleStyle::Supercar => {
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, GLB_CAR_SUPERCAR),
                        Transform::from_xyz(0.0, -0.55, 0.0),
                    ));
                }
                VehicleStyle::Muscle => {
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, GLB_CAR_MUSCLE),
                        Transform::from_xyz(0.0, -0.56, 0.0),
                    ));
                }
                VehicleStyle::Police => {
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, GLB_CAR_POLICE),
                        Transform::from_xyz(0.0, -0.58, 0.0),
                    ));
                }
                VehicleStyle::Heavy => {
                    let path = match idx % 3 {
                        0 => GLB_CAR_BUS,
                        1 => GLB_CAR_FIRETRUCK,
                        _ => GLB_CAR_AMBULANCE,
                    };
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, path),
                        Transform::from_xyz(0.0, -0.60, 0.0),
                    ));
                }
                VehicleStyle::Sedan => {
                    let path = if idx % 2 == 1 {
                        GLB_CAR_TAXI
                    } else {
                        GLB_CAR_SEDAN
                    };
                    car.spawn((
                        tracked_glb_scene_root(asset_server, tracked, path),
                        Transform::from_xyz(0.0, -0.58, 0.0),
                    ));
                }
            });
    }

    // 7. City People (Animated CC0/MIT GTA Citizens + Realistic Armed Tactical SWAT Guards)
    let npc_cube = meshes.add(Cuboid::new(1.0, 1.0, 1.0));
    let hostile_marker_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.22, 0.20),
        unlit: true,
        ..default()
    });
    // Realistic PBR Soldier.glb variants for Citizens & SWAT Guards: 0=Idle, 3=Walk, 1=Run (1.83m, faces -Z)
    let (citizen_m_graph, citizen_m_idle, citizen_m_walk, citizen_m_run, _) =
        build_full_character_anim_graph(asset_server, graphs, GLB_CHAR_NPC, 0, Some(3), Some(1), None);
    let (citizen_f_graph, citizen_f_idle, citizen_f_walk, citizen_f_run, _) =
        build_full_character_anim_graph(asset_server, graphs, GLB_CHAR_NPC_FEMALE, 0, Some(3), Some(1), None);
    let (guard_graph, guard_idle, guard_walk, guard_run, _) =
        build_full_character_anim_graph(asset_server, graphs, GLB_CHAR_GUARD, 0, Some(3), Some(1), None);

    // (x, z, axis_z, dir, hostile)
    let npc_specs: [(f32, f32, bool, f32, bool); 18] = [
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
        // Armed Tactical SWAT / Syndicate Guards around Police HQ, Bank, Gas Station & Plaza
        (36.0, 26.0, true, 1.0, true),
        (42.0, 32.0, false, -1.0, true),
        (-34.0, 28.0, true, -1.0, true),
        (-40.0, 34.0, false, 1.0, true),
        (22.0, -84.0, false, 1.0, true),
        (38.0, -82.0, true, -1.0, true),
        (-22.0, 84.0, false, 1.0, true),
        (-26.0, -28.0, true, 1.0, true),
    ];

    for (i, &(nx, nz, axis_z, dir, hostile)) in npc_specs.iter().enumerate() {
        let home = Vec3::new(nx, 0.0, nz);
        let is_female = !hostile && i % 2 == 1;
        let (char_path, graph_handle, idle_node, walk_node, run_node, char_scale, yaw_fix) =
            if hostile {
                (
                    GLB_CHAR_GUARD,
                    guard_graph.clone(),
                    guard_idle,
                    guard_walk,
                    guard_run,
                    1.02_f32,
                    0.0_f32,
                )
            } else if is_female {
                (
                    GLB_CHAR_NPC_FEMALE,
                    citizen_f_graph.clone(),
                    citizen_f_idle,
                    citizen_f_walk,
                    citizen_f_run,
                    0.96_f32,
                    0.0_f32,
                )
            } else {
                (
                    GLB_CHAR_NPC,
                    citizen_m_graph.clone(),
                    citizen_m_idle,
                    citizen_m_walk,
                    citizen_m_run,
                    1.0_f32,
                    0.0_f32,
                )
            };
        commands
            .spawn((
                NpcCitizen {
                    hostile,
                    health: if hostile { 90.0 } else { 40.0 },
                    max_health: if hostile { 90.0 } else { 40.0 },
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
                npc.spawn((
                    tracked_glb_scene_root(asset_server, tracked, char_path),
                    Transform::from_rotation(Quat::from_rotation_y(yaw_fix))
                        .with_scale(Vec3::splat(char_scale)),
                    GlbCharacterAnim {
                        graph_handle,
                        idle_node,
                        walk_node,
                        run_node,
                        jump_node: None,
                        desired_state: CharAnimState::Walk,
                        active_state: CharAnimState::Idle,
                        player_entity: None,
                    },
                ));
                if hostile {
                    // Compact glowing red target pip above armed SWAT / Syndicate guards
                    npc.spawn((
                        Mesh3d(npc_cube.clone()),
                        MeshMaterial3d(hostile_marker_mat.clone()),
                        Transform::from_xyz(0.0, 2.25, 0.0)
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
    let mut hero_ref = hero_q.single_mut().ok();
    let hero_world_pos = hero_ref.as_ref().map(|(p, _)| p.0);
    if active_vehicle.entity.is_some() {
        hero_ref = None;
    }

    for (mut car, mut pos, mut rot, mut tf, mut vel, mut ang_vel) in &mut query {
        if let Some(hero_pos) = hero_world_pos {
            let dx = hero_pos.x - pos.x;
            let dz = hero_pos.z - pos.z;
            if dx * dx + dz * dz > ACTIVE_SIMULATION_RADIUS_M * ACTIVE_SIMULATION_RADIUS_M {
                if !car.driver_controlled {
                    vel.x = 0.0;
                    vel.z = 0.0;
                    ang_vel.0 = Vec3::ZERO;
                }
                continue;
            }
        }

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
            if pos.z > TRAFFIC_WRAP_EXTENT {
                pos.z = -TRAFFIC_WRAP_EXTENT;
                tf.translation = pos.0;
            } else if pos.z < -TRAFFIC_WRAP_EXTENT {
                pos.z = TRAFFIC_WRAP_EXTENT;
                tf.translation = pos.0;
            }
        } else {
            vel.z = (car.lane_coord - pos.z) * 4.0;
            vel.x = car.dir * car.speed;
            if pos.x > TRAFFIC_WRAP_EXTENT {
                pos.x = -TRAFFIC_WRAP_EXTENT;
                tf.translation = pos.0;
            } else if pos.x < -TRAFFIC_WRAP_EXTENT {
                pos.x = TRAFFIC_WRAP_EXTENT;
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
    origin: Option<Res<FloatingOrigin>>,
    hero_q: Query<&Transform, With<Hero>>,
    mut npcs_q: Query<(&mut NpcCitizen, &mut Transform, &mut Visibility), Without<Hero>>,
) {
    if session.phase != GamePhase::Playing {
        return;
    }
    let dt = time.delta_secs().min(0.05);
    let hero_pos = hero_q.single().map(|t| t.translation).ok();
    let off = origin.as_deref().map(|o| o.offset).unwrap_or(Vec3::ZERO);
    let wanted_stars = vitals.wanted_stars;

    // Count responding hostile officers already near the player when wanted
    let mut near_officers = 0_usize;
    if wanted_stars >= 1 {
        if let Some(hp) = hero_pos {
            for (npc, tf, _) in npcs_q.iter() {
                if npc.hostile && npc.health > 0.0 {
                    let dx = hp.x - tf.translation.x;
                    let dz = hp.z - tf.translation.z;
                    if dx * dx + dz * dz < 85.0 * 85.0 {
                        near_officers += 1;
                    }
                }
            }
        }
    }
    let desired_officers = (1 + wanted_stars as usize).min(4);
    let mut redeploy_idx = 0_usize;

    for (mut npc, mut tf, mut vis) in &mut npcs_q {
        if let Some(hp) = hero_pos {
            let dx = hp.x - tf.translation.x;
            let dz = hp.z - tf.translation.z;
            if dx * dx + dz * dz > ACTIVE_SIMULATION_RADIUS_M * ACTIVE_SIMULATION_RADIUS_M {
                if *vis != Visibility::Hidden {
                    *vis = Visibility::Hidden;
                }
                continue;
            }
        }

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

        // Dynamic Police Response: redeploy distant officers in a pursuit ring around wanted player
        if npc.hostile && wanted_stars >= 1 && near_officers < desired_officers {
            if let Some(hp) = hero_pos {
                let d_sq = (hp.x - tf.translation.x).powi(2) + (hp.z - tf.translation.z).powi(2);
                if d_sq > 95.0 * 95.0 && !is_in_deep_water(hp.x + off.x, hp.z + off.z) {
                    let angle = (redeploy_idx as f32 * 2.1 + wanted_stars as f32) % std::f32::consts::TAU;
                    let rx = hp.x + angle.cos() * 44.0;
                    let rz = hp.z + angle.sin() * 44.0;
                    if !is_in_deep_water(rx + off.x, rz + off.z) {
                        tf.translation = Vec3::new(rx, 0.0, rz);
                        near_officers += 1;
                        redeploy_idx += 1;
                    }
                }
            }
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
                let aggro_range = if wanted_stars >= 1 { 165.0 } else { 36.0 };
                if dist < aggro_range && hp.y < 18.0 {
                    // Hostile SWAT / Police Officer faces hero, closes in, and fires
                    if dist > 0.1 {
                        let aim_dir = to_hero / dist;
                        let yaw = aim_dir.x.atan2(aim_dir.z);
                        tf.rotation = Quat::from_rotation_y(yaw + std::f32::consts::PI);
                        if dist > 14.0 {
                            move_dir = aim_dir;
                            move_speed = if wanted_stars >= 1 { 5.4 } else { 3.8 };
                        } else {
                            move_speed = 0.0;
                        }
                    }
                    npc.fire_cooldown -= dt;
                    if npc.fire_cooldown <= 0.0 {
                        npc.fire_cooldown = if wanted_stars >= 3 { 1.05 } else { 1.45 };
                        let origin = tf.translation + Vec3::Y * 1.35;
                        let target = hp + Vec3::Y * 0.2;
                        weapons.tracers.push(BulletTracer {
                            start: origin,
                            end: target,
                            color: Color::srgb(1.0, 0.16, 0.24),
                            timer: 0.14,
                        });
                        if dist < 32.0 {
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

pub(crate) fn update_day_night_cycle(
    time: Res<Time>,
    settings: Res<GameSettings>,
    mut cycle: ResMut<DayNightCycle>,
    mut clear_color: Option<ResMut<ClearColor>>,
    mut ambient: Option<ResMut<GlobalAmbientLight>>,
    mut sun_q: Query<(&mut DirectionalLight, &mut Transform), With<SunLight>>,
    mut fog_q: Query<&mut DistanceFog>,
) {
    let dt = time.delta_secs().min(0.05);
    // Gentle 4-minute GTA day/sunset/twilight cycle (never pitch black so streets stay playable)
    cycle.time_of_day = (cycle.time_of_day + dt / 240.0) % 1.0;
    let angle = cycle.time_of_day * std::f32::consts::TAU;
    let sun_h = angle.sin(); // -1..1
    let day_t = ((sun_h + 0.35) / 1.35).clamp(0.0, 1.0);
    let sunset_t = (1.0 - (sun_h - 0.12).abs() * 3.2).clamp(0.0, 1.0);

    let sun_pos = Vec3::new(angle.cos() * 160.0, sun_h.max(0.18) * 175.0, 95.0);
    for (mut light, mut tf) in &mut sun_q {
        *tf = Transform::from_translation(sun_pos).looking_at(Vec3::ZERO, Vec3::Y);
        light.shadow_maps_enabled = settings.graphics_quality == GraphicsQuality::High;
        let r = 0.62 + 0.38 * day_t + 0.12 * sunset_t;
        let g = 0.68 + 0.24 * day_t - 0.16 * sunset_t;
        let b = 0.92 - 0.18 * day_t - 0.32 * sunset_t;
        light.color = Color::srgb(r.clamp(0.35, 1.0), g.clamp(0.35, 0.96), b.clamp(0.32, 1.0));
        light.illuminance = 10_500.0 + day_t * 20_500.0;
    }

    if let Some(ref mut amb) = ambient {
        amb.brightness = 640.0 + day_t * 480.0;
    }

    let sky_r = (0.09 + day_t * 0.20 + sunset_t * 0.36).clamp(0.07, 0.72);
    let sky_g = (0.13 + day_t * 0.31 + sunset_t * 0.16).clamp(0.10, 0.58);
    let sky_b = (0.26 + day_t * 0.42 - sunset_t * 0.12).clamp(0.22, 0.76);
    if let Some(ref mut cc) = clear_color {
        cc.0 = Color::srgb(sky_r, sky_g, sky_b);
    }
    for mut fog in &mut fog_q {
        fog.color = Color::srgba(
            (sky_r + 0.12).min(0.85),
            (sky_g + 0.10).min(0.76),
            (sky_b + 0.08).min(0.84),
            1.0,
        );
    }
}

pub(crate) fn update_service_zones(
    time: Res<Time>,
    session: Res<GameSession>,
    mut vitals: ResMut<PlayerVitals>,
    mut weapons: ResMut<WeaponLoadout>,
    mut mission: ResMut<StoryMissionState>,
    mut sfx: ResMut<SfxQueue>,
    hero_q: Query<&Transform, With<Hero>>,
    mut zones_q: Query<(&mut ServiceZone, &mut Transform), Without<Hero>>,
) {
    if session.phase != GamePhase::Playing {
        return;
    }
    let dt = time.delta_secs();
    let Ok(hero_tf) = hero_q.single() else {
        return;
    };

    for (mut zone, mut tf) in &mut zones_q {
        tf.rotate_y(dt * 1.4);
        if zone.cooldown > 0.0 {
            zone.cooldown = (zone.cooldown - dt).max(0.0);
            continue;
        }
        let dist_sq = Vec2::new(
            hero_tf.translation.x - tf.translation.x,
            hero_tf.translation.z - tf.translation.z,
        )
        .length_squared();
        if dist_sq > 16.0 {
            continue;
        }

        match zone.kind {
            ServiceKind::PayNSpray => {
                let needs_service = vitals.wanted_stars > 0
                    || vitals.health < vitals.max_health - 5.0
                    || vitals.armor < vitals.max_armor - 5.0;
                if needs_service && vitals.cash >= 250 {
                    vitals.cash -= 250;
                    vitals.wanted_stars = 0;
                    vitals.wanted_heat = 0.0;
                    vitals.health = vitals.max_health;
                    vitals.armor = vitals.max_armor;
                    zone.cooldown = 6.0;
                    mission.banner_text = "PAY 'N' SPRAY — WANTED CLEARED & REPAIRED (-$250)".into();
                    mission.banner_timer = 3.0;
                    sfx.push(SfxEvent::MissionComplete);
                }
            }
            ServiceKind::AmmuNation => {
                if vitals.cash >= 200 {
                    vitals.cash -= 200;
                    weapons.refill_all();
                    vitals.armor = vitals.max_armor;
                    zone.cooldown = 6.0;
                    mission.banner_text = "AMMU-NATION — FULL ARSENAL & ARMOR (-$200)".into();
                    mission.banner_timer = 3.0;
                    sfx.push(SfxEvent::Reload);
                    sfx.push(SfxEvent::Pickup);
                }
            }
        }
    }
}

pub(crate) fn update_explosive_barrels(
    time: Res<Time>,
    mut barrels_q: Query<(&mut ExplosiveBarrel, &mut Visibility)>,
) {
    let dt = time.delta_secs();
    for (mut barrel, mut vis) in &mut barrels_q {
        if barrel.exploded {
            if *vis != Visibility::Hidden {
                *vis = Visibility::Hidden;
            }
            barrel.respawn_timer -= dt;
            if barrel.respawn_timer <= 0.0 {
                barrel.exploded = false;
                *vis = Visibility::Visible;
            }
        }
    }
}

#[cfg(test)]
mod atlas_alignment_tests {
    use super::*;

    #[test]
    fn coastline_floor_mesh_uses_upward_triangles_inside_the_atlas_outline() {
        let (_mesh, vertices, triangles, center) = build_atlas_landmass_mesh(
            WorldBounds::square(730.0),
            &SAN_VERANO_MAINLAND_OUTLINE,
            24.0,
            &[],
        );
        assert!(!triangles.is_empty());
        for [a, b, c] in triangles {
            let edge_a = vertices[b as usize] - vertices[a as usize];
            let edge_b = vertices[c as usize] - vertices[a as usize];
            assert!(edge_a.cross(edge_b).y > 0.0);
            let centroid =
                (vertices[a as usize] + vertices[b as usize] + vertices[c as usize]) / 3.0;
            assert!(atlas_polygon_contains(
                centroid.x + center.x,
                centroid.z + center.z,
                &SAN_VERANO_MAINLAND_OUTLINE,
            ));
        }
    }

    #[test]
    fn island_meshes_and_surface_queries_share_atlas_footprints() {
        for island in &ATLAS_OUTER_ISLANDS {
            assert!(!is_in_deep_water(island.center_x, island.center_z));
            assert!(is_in_deep_water(island.center_x + island.radius_x + 1.0, island.center_z));
            assert!(is_in_deep_water(island.center_x, island.center_z + island.radius_z + 1.0));

            let sample = crate::world_data::sample_world_surface(island.center_x, island.center_z)
                .expect("registered island center should have a ground sample");
            assert_eq!(sample.region, Some(island.id));
            assert_eq!(sample.biome, crate::world_data::SurfaceBiome::IslandGround);
            assert_eq!(sample.height_m, 0.0);
            assert!(atlas_island_peak_height(island) > 0.0);
        }
    }
}

