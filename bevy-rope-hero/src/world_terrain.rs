use avian3d::prelude::*;
use bevy::asset::RenderAssetUsages;
use bevy::image::{ImageAddressMode, ImageSampler, ImageSamplerDescriptor};
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;

use crate::hero::Hero;
use crate::world_map::{
    REDROCK_DUNE_TEST_BOUNDS, REDROCK_TERRAIN_GENERATION_VERSION, RegionDefinition, RegionId,
    STAGE_B_TERRAIN_BOUNDS, STAGE_B_WORLD_SEED, WORLD_WATER_LEVEL_M, WorldBounds,
    WorldMapManifest,
};
use crate::world_streaming::{
    next_region_lifecycle_state, rebase_floating_origin, FloatingOrigin, RegionLifecycleState,
    RegionStreamingRegistry,
};
const GRID_CELLS: usize = 80;
const GRID_VERTICES: usize = GRID_CELLS + 1;
const UV_REPEAT_METERS: f32 = 18.0;
const DUNE_FIELD_CENTER: Vec2 = Vec2::new(1_200.0, 1_520.0);
const DUNE_FIELD_HALF_EXTENTS: Vec2 = Vec2::new(340.0, 270.0);
const DUNE_WAVELENGTH_M: f32 = 150.0;
const DUNE_RELIEF_M: f32 = 7.5;
const REDROCK_DUNE_CENTER: Vec2 = Vec2::new(4_200.0, -1_400.0);
const REDROCK_DUNE_MACRO_WAVELENGTH_M: f32 = 320.0;
const REDROCK_DUNE_RIPPLE_WAVELENGTH_M: f32 = 112.0;

#[derive(Resource, Default)]
struct TerrainTextureSamplerState {
    textures: Vec<Handle<Image>>,
    configured: bool,
}

#[derive(Resource)]
struct TerrainStreamTimer(Timer);

impl Default for TerrainStreamTimer {
    fn default() -> Self {
        Self(Timer::from_seconds(0.4, TimerMode::Repeating))
    }
}

#[derive(Component)]
struct StreamedTerrainEntity {
    region: RegionId,
}

pub const STAGE_B_LOAD_RADIUS_M: f32 = 2_200.0;
pub const STAGE_B_UNLOAD_RADIUS_M: f32 = 2_800.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TerrainSurface {
    Water,
    Sand,
    Grass,
    Rock,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TerrainSample {
    pub height_m: f32,
    pub normal: Vec3,
    pub slope_radians: f32,
    pub water_level_m: f32,
    pub surface: TerrainSurface,
}

#[derive(Clone, Copy, Debug)]
struct TerrainVertex {
    global_x: f32,
    height: f32,
    global_z: f32,
    normal: Vec3,
}

/// Deterministic world-data query for the generated Redrock coastal foothill slice.
/// The same height function feeds rendered vertices and the Avian3D collision mesh.
pub fn sample_stage_b_surface(x: f32, z: f32) -> Option<TerrainSample> {
    if !STAGE_B_TERRAIN_BOUNDS.contains_xz(x, z) {
        return None;
    }

    let height_m = stage_b_terrain_height(x, z);
    let normal = terrain_normal_with(x, z, stage_b_terrain_height);
    let slope_radians = normal.dot(Vec3::Y).clamp(-1.0, 1.0).acos();
    let surface = classify_surface(x, z, height_m, slope_radians);
    Some(TerrainSample {
        height_m,
        normal,
        slope_radians,
        water_level_m: WORLD_WATER_LEVEL_M,
        surface,
    })
}

/// Deterministic generated Redrock desert dune tile, separate from the coastal
/// foothill slice so its relief and coverage are explicit in the map manifest.
pub fn sample_redrock_dune_surface(x: f32, z: f32) -> Option<TerrainSample> {
    if !REDROCK_DUNE_TEST_BOUNDS.contains_xz(x, z) {
        return None;
    }
    let height_m = redrock_dune_height(x, z);
    let normal = terrain_normal_with(x, z, redrock_dune_height);
    let slope_radians = normal.dot(Vec3::Y).clamp(-1.0, 1.0).acos();
    let surface = if height_m <= WORLD_WATER_LEVEL_M {
        TerrainSurface::Water
    } else if slope_radians >= 0.82 {
        TerrainSurface::Rock
    } else {
        TerrainSurface::Sand
    };
    Some(TerrainSample {
        height_m,
        normal,
        slope_radians,
        water_level_m: WORLD_WATER_LEVEL_M,
        surface,
    })
}

/// Query either explicitly generated terrain tile; leave all other map regions to
/// their declared baseline coverage or return no sample.
pub fn sample_generated_surface(x: f32, z: f32) -> Option<TerrainSample> {
    sample_stage_b_surface(x, z).or_else(|| sample_redrock_dune_surface(x, z))
}

fn smoothstep(edge0: f32, edge1: f32, value: f32) -> f32 {
    let t = ((value - edge0) / (edge1 - edge0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn stage_b_terrain_height(x: f32, z: f32) -> f32 {
    let shoreline = smoothstep(900.0, 1_100.0, x);
    let beach_inland = smoothstep(1_010.0, 1_190.0, x);
    let foothill_base = smoothstep(1_150.0, 1_400.0, x);

    // A broad, asymmetric foothill massif, plus a lower shoulder ridge. These long
    // forms establish landform structure; the seeded modulation is deliberately mild.
    let hill_dx = (x - 1_560.0) / 210.0;
    let hill_dz = (z - 1_330.0) / 300.0;
    let hill_envelope = (-0.5 * (hill_dx * hill_dx + hill_dz * hill_dz)).exp();
    let seed_phase =
        (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
    let ridge_noise = ((z - 1_330.0) * 0.008 + seed_phase).sin() * 2.4 * hill_envelope;
    let massif = 38.0 * hill_envelope + ridge_noise;
    let ridge_spine = linked_ridge_height(x, z);

    let shoulder_dx = (x - 1_720.0) / 180.0;
    let shoulder_dz = (z - 1_050.0) / 240.0;
    let shoulder = 11.0
        * (-0.5 * (shoulder_dx * shoulder_dx + shoulder_dz * shoulder_dz)).exp();

    // A narrow, gently meandering drainage swale cuts through the foothill rather
    // than relying on noisy micro-relief to suggest erosion.
    let drainage_gate =
        smoothstep(970.0, 1_120.0, z) * (1.0 - smoothstep(1_540.0, 1_700.0, z));
    let drainage_center_x = 1_335.0 + 50.0 * ((z - 1_050.0) * 0.006 + seed_phase).sin();
    let drainage_dx = (x - drainage_center_x) / 34.0;
    let drainage = -2.2 * (-0.5 * drainage_dx * drainage_dx).exp() * drainage_gate;

    let mut height = -6.5 + 7.1 * shoreline + 1.5 * beach_inland + 2.4 * foothill_base;
    height += massif + ridge_spine + shoulder + drainage;
    height += dune_relief(x, z);

    // Fade high ground into the neighboring flat desert at the tile edges. Keep the
    // seabed below datum so the existing ocean plane masks the submerged slope.
    if height > 0.0 {
        let east_fade = 1.0 - smoothstep(1_760.0, 1_930.0, x);
        let south_fade = 1.0 - smoothstep(1_760.0, 1_930.0, z);
        let north_fade = smoothstep(730.0, 900.0, z);
        height *= east_fade * south_fade * north_fade;
    }

    height
}

fn linked_ridge_height(x: f32, z: f32) -> f32 {
    let seed_phase =
        (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
    let center_x = 1_540.0 + 45.0 * ((z - 1_330.0) * 0.005 + seed_phase).sin();
    let across_ridge = (x - center_x) / 92.0;
    let ridge_ends =
        smoothstep(930.0, 1_100.0, z) * (1.0 - smoothstep(1_550.0, 1_710.0, z));
    let crest_and_saddle =
        0.72 + 0.28 * (0.5 + 0.5 * ((z - 1_330.0) * std::f32::consts::TAU / 420.0).cos());
    24.0 * (-0.5 * across_ridge * across_ridge).exp() * ridge_ends * crest_and_saddle
}

/// Seeded transverse dunes have a long windward ramp, a short steep lee face, and
/// a low interdune wash. The bounded envelope keeps the field out of the tile seams.
fn dune_relief(x: f32, z: f32) -> f32 {
    let dx = (x - DUNE_FIELD_CENTER.x) / DUNE_FIELD_HALF_EXTENTS.x;
    let dz = (z - DUNE_FIELD_CENTER.y) / DUNE_FIELD_HALF_EXTENTS.y;
    let envelope = (-0.5 * (dx * dx + dz * dz)).exp();
    let seed_phase =
        (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
    let crosswind = (z - DUNE_FIELD_CENTER.y) * 0.82 - (x - DUNE_FIELD_CENTER.x) * 0.57;
    let phase = crosswind * std::f32::consts::TAU / DUNE_WAVELENGTH_M + seed_phase;
    let cycle = (phase / std::f32::consts::TAU).rem_euclid(1.0);
    DUNE_RELIEF_M * envelope * asymmetric_dune_profile(cycle)
}

fn asymmetric_dune_profile(cycle: f32) -> f32 {
    if cycle < 0.64 {
        smoothstep(0.0, 0.64, cycle)
    } else if cycle < 0.76 {
        1.0 - 0.92 * smoothstep(0.64, 0.76, cycle)
    } else {
        0.08 * (1.0 - smoothstep(0.76, 1.0, cycle))
    }
}

fn redrock_dune_height(x: f32, z: f32) -> f32 {
    let bounds = REDROCK_DUNE_TEST_BOUNDS;
    let edge_x = smoothstep(bounds.min_x, bounds.min_x + 180.0, x)
        * (1.0 - smoothstep(bounds.max_x - 180.0, bounds.max_x, x));
    let edge_z = smoothstep(bounds.min_z, bounds.min_z + 180.0, z)
        * (1.0 - smoothstep(bounds.max_z - 180.0, bounds.max_z, z));
    let seed_phase =
        (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
    let crosswind = (x - REDROCK_DUNE_CENTER.x) * 0.82
        + (z - (REDROCK_DUNE_CENTER.y + 250.0)) * 0.57;
    let macro_cycle = (crosswind / REDROCK_DUNE_MACRO_WAVELENGTH_M
        + seed_phase / std::f32::consts::TAU)
        .rem_euclid(1.0);
    let ripple_cycle = (crosswind / REDROCK_DUNE_RIPPLE_WAVELENGTH_M
        + (seed_phase + 1.17) / std::f32::consts::TAU)
        .rem_euclid(1.0);
    let relief = 14.0 * asymmetric_dune_profile(macro_cycle)
        + 2.4 * asymmetric_dune_profile(ripple_cycle);
    relief * edge_x * edge_z
}

fn generated_terrain_height(x: f32, z: f32) -> f32 {
    if REDROCK_DUNE_TEST_BOUNDS.contains_xz(x, z) {
        redrock_dune_height(x, z)
    } else {
        stage_b_terrain_height(x, z)
    }
}

fn terrain_normal_with(x: f32, z: f32, height_fn: fn(f32, f32) -> f32) -> Vec3 {
    const SAMPLE_DELTA_M: f32 = 2.0;
    let dh_dx = (height_fn(x + SAMPLE_DELTA_M, z) - height_fn(x - SAMPLE_DELTA_M, z))
        / (2.0 * SAMPLE_DELTA_M);
    let dh_dz = (height_fn(x, z + SAMPLE_DELTA_M) - height_fn(x, z - SAMPLE_DELTA_M))
        / (2.0 * SAMPLE_DELTA_M);
    Vec3::new(-dh_dx, 1.0, -dh_dz).normalize()
}

fn generated_terrain_normal(x: f32, z: f32) -> Vec3 {
    if REDROCK_DUNE_TEST_BOUNDS.contains_xz(x, z) {
        terrain_normal_with(x, z, redrock_dune_height)
    } else {
        terrain_normal_with(x, z, stage_b_terrain_height)
    }
}

fn classify_surface(x: f32, z: f32, height_m: f32, slope_radians: f32) -> TerrainSurface {
    if height_m <= WORLD_WATER_LEVEL_M {
        TerrainSurface::Water
    } else if (dune_relief(x, z) > 0.8 || height_m <= 3.2) && slope_radians < 0.72 {
        TerrainSurface::Sand
    } else if height_m >= 20.0 || slope_radians >= 0.72 {
        TerrainSurface::Rock
    } else {
        TerrainSurface::Grass
    }
}

fn build_grid(bounds: WorldBounds) -> (Vec<TerrainVertex>, Vec<[u32; 3]>) {
    let mut vertices = Vec::with_capacity(GRID_VERTICES * GRID_VERTICES);
    let mut triangles = Vec::with_capacity(GRID_CELLS * GRID_CELLS * 2);
    let step_x = bounds.width() / GRID_CELLS as f32;
    let step_z = bounds.depth() / GRID_CELLS as f32;

    for row in 0..GRID_VERTICES {
        let z = bounds.min_z + row as f32 * step_z;
        for col in 0..GRID_VERTICES {
            let x = bounds.min_x + col as f32 * step_x;
            vertices.push(TerrainVertex {
                global_x: x,
                height: generated_terrain_height(x, z),
                global_z: z,
                normal: generated_terrain_normal(x, z),
            });
        }
    }

    for row in 0..GRID_CELLS {
        for col in 0..GRID_CELLS {
            let i00 = (row * GRID_VERTICES + col) as u32;
            let i10 = i00 + 1;
            let i01 = i00 + GRID_VERTICES as u32;
            let i11 = i01 + 1;
            // Winding is counter-clockwise when viewed from above (+Y).
            triangles.push([i00, i01, i10]);
            triangles.push([i10, i01, i11]);
        }
    }

    (vertices, triangles)
}

#[derive(Default)]
struct SurfaceMeshData {
    positions: Vec<[f32; 3]>,
    normals: Vec<[f32; 3]>,
    uvs: Vec<[f32; 2]>,
    indices: Vec<u32>,
}

impl SurfaceMeshData {
    fn push_triangle(&mut self, triangle: [&TerrainVertex; 3], center: Vec2) {
        for vertex in triangle {
            let local_x = vertex.global_x - center.x;
            let local_z = vertex.global_z - center.y;
            let index = self.positions.len() as u32;
            self.positions.push([local_x, vertex.height, local_z]);
            self.normals
                .push([vertex.normal.x, vertex.normal.y, vertex.normal.z]);
            self.uvs.push([
                vertex.global_x / UV_REPEAT_METERS,
                vertex.global_z / UV_REPEAT_METERS,
            ]);
            self.indices.push(index);
        }
    }

    fn into_mesh(self) -> Mesh {
        let mut mesh = Mesh::new(
            PrimitiveTopology::TriangleList,
            RenderAssetUsages::RENDER_WORLD,
        );
        mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, self.positions);
        mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, self.normals);
        mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, self.uvs);
        mesh.insert_indices(Indices::U32(self.indices));
        mesh
    }
}

fn create_surface_meshes(
    vertices: &[TerrainVertex],
    triangles: &[[u32; 3]],
    bounds: WorldBounds,
) -> [SurfaceMeshData; 3] {
    let center = Vec2::new(
        (bounds.min_x + bounds.max_x) * 0.5,
        (bounds.min_z + bounds.max_z) * 0.5,
    );
    let mut meshes: [SurfaceMeshData; 3] = Default::default();

    for triangle_indices in triangles {
        let triangle = [
            &vertices[triangle_indices[0] as usize],
            &vertices[triangle_indices[1] as usize],
            &vertices[triangle_indices[2] as usize],
        ];
        let avg_height = (triangle[0].height + triangle[1].height + triangle[2].height) / 3.0;
        if avg_height <= WORLD_WATER_LEVEL_M {
            continue;
        }

        let avg_x = (triangle[0].global_x + triangle[1].global_x + triangle[2].global_x) / 3.0;
        let avg_z = (triangle[0].global_z + triangle[1].global_z + triangle[2].global_z) / 3.0;
        let sample = sample_generated_surface(avg_x, avg_z)
            .expect("generated terrain triangle must lie inside its region bounds");
        let surface = if sample.surface == TerrainSurface::Water {
            TerrainSurface::Sand
        } else {
            sample.surface
        };
        let slot = match surface {
            TerrainSurface::Sand => 0,
            TerrainSurface::Grass => 1,
            TerrainSurface::Rock => 2,
            TerrainSurface::Water => unreachable!(),
        };
        meshes[slot].push_triangle(triangle, center);
    }

    meshes
}

fn textured_terrain_material(
    materials: &mut Assets<StandardMaterial>,
    texture: Handle<Image>,
    roughness: f32,
) -> Handle<StandardMaterial> {
    materials.add(StandardMaterial {
        base_color_texture: Some(texture),
        perceptual_roughness: roughness,
        metallic: 0.0,
        ..default()
    })
}

fn region_local_center(global_center: Vec2, origin_offset: Vec3) -> Vec3 {
    Vec3::new(
        global_center.x - origin_offset.x,
        0.0,
        global_center.y - origin_offset.z,
    )
}

fn spawn_region_terrain(
    commands: &mut Commands,
    asset_server: &AssetServer,
    meshes: &mut Assets<Mesh>,
    materials: &mut Assets<StandardMaterial>,
    sampler_state: &mut TerrainTextureSamplerState,
    manifest: &WorldMapManifest,
    region: RegionDefinition,
    origin_offset: Vec3,
) -> (u32, u32) {
    debug_assert!(
        region.bounds == STAGE_B_TERRAIN_BOUNDS || region.bounds == REDROCK_DUNE_TEST_BOUNDS
    );
    debug_assert_eq!(manifest.stage_b_world_seed, STAGE_B_WORLD_SEED);
    debug_assert_eq!(
        manifest.redrock_terrain_generation_version,
        REDROCK_TERRAIN_GENERATION_VERSION
    );
    let (grid_vertices, triangles) = build_grid(region.bounds);
    let center = Vec2::new(
        (region.bounds.min_x + region.bounds.max_x) * 0.5,
        (region.bounds.min_z + region.bounds.max_z) * 0.5,
    );
    let local_center = region_local_center(center, origin_offset);
    let surface_meshes = create_surface_meshes(&grid_vertices, &triangles, region.bounds);

    if sampler_state.textures.is_empty() {
        sampler_state.textures = vec![
            asset_server.load::<Image>("textures/sand_diff.jpg"),
            asset_server.load::<Image>("textures/grass_diff.jpg"),
            asset_server.load::<Image>("textures/rock_diff.jpg"),
        ];
    }
    let texture_handles = [
        sampler_state.textures[0].clone(),
        sampler_state.textures[1].clone(),
        sampler_state.textures[2].clone(),
    ];
    let surface_materials = [
        textured_terrain_material(materials, texture_handles[0].clone(), 0.96),
        textured_terrain_material(materials, texture_handles[1].clone(), 0.94),
        textured_terrain_material(materials, texture_handles[2].clone(), 0.92),
    ];

    let mut mesh_count = 0;
    for (surface, material) in surface_meshes.into_iter().zip(surface_materials) {
        if surface.indices.is_empty() {
            continue;
        }
        commands.spawn((
            StreamedTerrainEntity { region: region.id },
            Mesh3d(meshes.add(surface.into_mesh())),
            MeshMaterial3d(material),
            Transform::from_translation(local_center),
        ));
        mesh_count += 1;
    }

    let collider_vertices = grid_vertices
        .iter()
        .map(|vertex| {
            Vec3::new(
                vertex.global_x - center.x,
                vertex.height,
                vertex.global_z - center.y,
            )
        })
        .collect();
    commands.spawn((
        StreamedTerrainEntity { region: region.id },
        RigidBody::Static,
        Collider::trimesh(collider_vertices, triangles),
        CollisionMargin(0.04),
        Transform::from_translation(local_center),
    ));
    (mesh_count, 1)
}

fn update_generated_terrain_stream(
    mut commands: Commands,
    time: Res<Time>,
    mut timer: ResMut<TerrainStreamTimer>,
    origin: Res<FloatingOrigin>,
    hero_q: Query<&Transform, With<Hero>>,
    manifest: Res<WorldMapManifest>,
    asset_server: Res<AssetServer>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    mut sampler_state: ResMut<TerrainTextureSamplerState>,
    mut registry: ResMut<RegionStreamingRegistry>,
    terrain_entities: Query<(Entity, &StreamedTerrainEntity)>,
) {
    if !timer.0.tick(time.delta()).just_finished() {
        return;
    }
    let Ok(hero_tf) = hero_q.single() else {
        return;
    };

    let (global_x, global_z) = origin.to_global_xz(hero_tf.translation.x, hero_tf.translation.z);
    for region in [
        manifest.stage_b_terrain_region,
        manifest.redrock_dune_test_region,
    ] {
        let center = Vec2::new(
            (region.bounds.min_x + region.bounds.max_x) * 0.5,
            (region.bounds.min_z + region.bounds.max_z) * 0.5,
        );
        let distance = Vec2::new(global_x, global_z).distance(center);
        let state = registry.state(region.id);
        let next = next_region_lifecycle_state(
            state,
            distance,
            STAGE_B_LOAD_RADIUS_M,
            STAGE_B_UNLOAD_RADIUS_M,
        );

        match (state, next) {
            (RegionLifecycleState::Unloaded, Some(RegionLifecycleState::Loading)) => {
                registry.transition(region.id, RegionLifecycleState::Loading);
            }
            (RegionLifecycleState::Loading, Some(RegionLifecycleState::Active)) => {
                let (mesh_count, collider_count) = spawn_region_terrain(
                    &mut commands,
                    &asset_server,
                    &mut meshes,
                    &mut materials,
                    &mut sampler_state,
                    &manifest,
                    region,
                    origin.offset,
                );
                registry.set_resident_counts(region.id, mesh_count, collider_count);
                registry.transition(region.id, RegionLifecycleState::Active);
            }
            (RegionLifecycleState::Loading, Some(RegionLifecycleState::Unloaded)) => {
                registry.transition(region.id, RegionLifecycleState::Unloaded);
            }
            (RegionLifecycleState::Active, Some(RegionLifecycleState::Unloading)) => {
                registry.transition(region.id, RegionLifecycleState::Unloading);
            }
            (RegionLifecycleState::Unloading, Some(RegionLifecycleState::Active)) => {
                registry.transition(region.id, RegionLifecycleState::Active);
            }
            (RegionLifecycleState::Unloading, Some(RegionLifecycleState::Unloaded)) => {
                for (entity, streamed) in &terrain_entities {
                    if streamed.region == region.id {
                        commands.entity(entity).despawn();
                    }
                }
                registry.set_resident_counts(region.id, 0, 0);
                registry.transition(region.id, RegionLifecycleState::Unloaded);
            }
            _ => {}
        }
    }
}

fn configure_repeat_terrain_textures(
    mut sampler_state: ResMut<TerrainTextureSamplerState>,
    mut images: ResMut<Assets<Image>>,
) {
    if sampler_state.configured || sampler_state.textures.is_empty() {
        return;
    }

    let mut descriptor = ImageSamplerDescriptor::linear();
    descriptor.set_address_mode(ImageAddressMode::Repeat);
    let sampler = ImageSampler::Descriptor(descriptor);
    for handle in &sampler_state.textures {
        let Some(image) = images.get_mut(handle) else {
            return;
        };
        image.sampler = sampler.clone();
    }
    sampler_state.configured = true;
}

fn spawn_dune_region_hlod_proxy(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    manifest: Res<WorldMapManifest>,
) {
    let region = manifest.redrock_dune_test_region;
    let center_x = (region.bounds.min_x + region.bounds.max_x) * 0.5;
    let center_z = (region.bounds.min_z + region.bounds.max_z) * 0.5;
    commands.spawn((
        Mesh3d(meshes.add(
            Plane3d::default()
                .mesh()
                .size(region.bounds.width(), region.bounds.depth()),
        )),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.76, 0.56, 0.36),
            perceptual_roughness: 0.96,
            ..default()
        })),
        Transform::from_xyz(center_x, -0.03, center_z),
    ));
}

pub struct WorldTerrainPlugin;

impl Plugin for WorldTerrainPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<TerrainTextureSamplerState>()
            .init_resource::<TerrainStreamTimer>()
            .add_systems(Startup, spawn_dune_region_hlod_proxy)
            .add_systems(
                Update,
                update_generated_terrain_stream.after(rebase_floating_origin),
            )
            .add_systems(Update, configure_repeat_terrain_textures);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn streamed_region_roots_are_spawned_in_current_local_origin_space() {
        let global_center = Vec2::new(4_200.0, -1_400.0);
        let offset = Vec3::new(2_048.0, 0.0, -1_280.0);
        let local = region_local_center(global_center, offset);

        assert_eq!(local, Vec3::new(2_152.0, 0.0, -120.0));
        assert_eq!(local.x + offset.x, global_center.x);
        assert_eq!(local.z + offset.z, global_center.y);
    }

    #[test]
    fn stage_b_surface_query_reports_water_sand_grass_and_rock() {
        let water = sample_stage_b_surface(760.0, 1_300.0).unwrap();
        let beach = sample_stage_b_surface(1_070.0, 1_300.0).unwrap();
        let foothill = sample_stage_b_surface(1_330.0, 1_050.0).unwrap();
        let swale = sample_stage_b_surface(1_335.0, 1_330.0).unwrap();
        let swale_flank = sample_stage_b_surface(1_395.0, 1_330.0).unwrap();
        let summit = sample_stage_b_surface(1_505.0, 1_330.0).unwrap();

        assert_eq!(water.surface, TerrainSurface::Water);
        assert!(water.height_m < water.water_level_m);
        assert!(crate::city::is_in_deep_water(760.0, 1_300.0));
        assert!(!crate::city::is_in_deep_water(1_505.0, 1_330.0));
        assert_eq!(beach.surface, TerrainSurface::Sand);
        assert!(beach.height_m > beach.water_level_m);
        assert!(
            foothill.surface == TerrainSurface::Grass || foothill.surface == TerrainSurface::Rock
        );
        assert!(swale.height_m < swale_flank.height_m);
        assert_eq!(summit.surface, TerrainSurface::Rock);
        assert!(summit.height_m > 20.0);
    }

    #[test]
    fn foothill_ridgeline_stays_linked_over_a_lower_saddle() {
        let seed_phase =
            (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
        let crest_z = 1_330.0;
        let saddle_z = 1_540.0;
        let crest_x =
            1_540.0 + 45.0 * ((crest_z - 1_330.0) * 0.005 + seed_phase).sin();
        let saddle_x =
            1_540.0 + 45.0 * ((saddle_z - 1_330.0) * 0.005 + seed_phase).sin();
        let crest = sample_stage_b_surface(crest_x, crest_z).unwrap();
        let saddle = sample_stage_b_surface(saddle_x, saddle_z).unwrap();

        assert_eq!(crest.surface, TerrainSurface::Rock);
        assert!(crest.height_m - saddle.height_m > 8.0);
        assert!(saddle.height_m > 20.0);
    }

    #[test]
    fn coastal_dune_field_has_repeated_asymmetric_ridges_and_sandy_surface() {
        let seed_phase =
            (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
        let crest_offset_z = (0.64 * std::f32::consts::TAU - seed_phase)
            * DUNE_WAVELENGTH_M
            / std::f32::consts::TAU
            / 0.82;
        let trough_offset_z = (0.90 * std::f32::consts::TAU - seed_phase)
            * DUNE_WAVELENGTH_M
            / std::f32::consts::TAU
            / 0.82;
        let slipface_offset_z = (0.70 * std::f32::consts::TAU - seed_phase)
            * DUNE_WAVELENGTH_M
            / std::f32::consts::TAU
            / 0.82;
        let crest_z = DUNE_FIELD_CENTER.y + crest_offset_z;
        let trough_z = DUNE_FIELD_CENTER.y + trough_offset_z;
        let slipface_z = DUNE_FIELD_CENTER.y + slipface_offset_z;
        let crest = sample_stage_b_surface(DUNE_FIELD_CENTER.x, crest_z).unwrap();
        let trough = sample_stage_b_surface(DUNE_FIELD_CENTER.x, trough_z).unwrap();
        let slipface = sample_stage_b_surface(DUNE_FIELD_CENTER.x, slipface_z).unwrap();

        assert!(crest.height_m - trough.height_m > 5.0);
        assert_eq!(crest.surface, TerrainSurface::Sand);
        assert_eq!(slipface.surface, TerrainSurface::Sand);
        assert!(crest.normal.y > 0.0);
        assert!(crest.slope_radians < 0.72);
        assert!(slipface.slope_radians > 0.25 && slipface.slope_radians < 0.72);
    }

    #[test]
    fn redrock_dune_tile_has_multi_scale_ridges_and_interdune_lows() {
        let seed_phase =
            (STAGE_B_WORLD_SEED & 0xffff) as f32 / 65_535.0 * std::f32::consts::TAU;
        let crest_x = REDROCK_DUNE_CENTER.x
            + (0.64 - seed_phase / std::f32::consts::TAU)
                * REDROCK_DUNE_MACRO_WAVELENGTH_M
                / 0.82;
        let trough_x = REDROCK_DUNE_CENTER.x
            + (0.90 - seed_phase / std::f32::consts::TAU)
                * REDROCK_DUNE_MACRO_WAVELENGTH_M
                / 0.82;
        let z = REDROCK_DUNE_CENTER.y + 250.0;
        let crest = sample_redrock_dune_surface(crest_x, z).unwrap();
        let trough = sample_redrock_dune_surface(trough_x, z).unwrap();
        let edge = sample_redrock_dune_surface(REDROCK_DUNE_TEST_BOUNDS.max_x, z).unwrap();

        assert_eq!(crest.surface, TerrainSurface::Sand);
        assert!(!crate::city::is_in_deep_water(crest_x, z));
        assert!(crest.height_m - trough.height_m > 8.0);
        assert!(crest.height_m > 5.0);
        assert_eq!(edge.height_m, 0.0);
        assert!(edge.normal.is_finite());
    }

    #[test]
    fn generated_dune_render_vertices_match_the_shared_terrain_query() {
        let (vertices, triangles) = build_grid(REDROCK_DUNE_TEST_BOUNDS);
        assert_eq!(vertices.len(), GRID_VERTICES * GRID_VERTICES);
        assert_eq!(triangles.len(), GRID_CELLS * GRID_CELLS * 2);
        for vertex in vertices.iter().step_by(GRID_VERTICES * 9) {
            let sample = sample_redrock_dune_surface(vertex.global_x, vertex.global_z).unwrap();
            assert!((vertex.height - sample.height_m).abs() < f32::EPSILON);
        }

        let center = REDROCK_DUNE_CENTER;
        let surfaces = create_surface_meshes(
            &vertices,
            &triangles,
            REDROCK_DUNE_TEST_BOUNDS,
        );
        for surface in surfaces {
            for position in surface.positions.chunks_exact(3) {
                let sample = sample_redrock_dune_surface(
                    position[0] + center.x,
                    position[2] + center.y,
                )
                .unwrap();
                assert!((position[1] - sample.height_m).abs() < f32::EPSILON);
            }
        }
    }

    #[test]
    fn surface_samples_are_bounded_finite_and_use_upward_normals() {
        assert!(sample_stage_b_surface(729.99, 1_000.0).is_none());
        assert!(sample_stage_b_surface(1_000.0, 1_930.01).is_none());

        let sample = sample_stage_b_surface(1_505.0, 1_330.0).unwrap();
        assert!(sample.height_m.is_finite());
        assert!(sample.normal.is_finite());
        assert!((sample.normal.length() - 1.0).abs() < 1.0e-4);
        assert!(sample.normal.y > 0.0);
        assert!(sample.slope_radians.is_finite());
    }

    #[test]
    fn collision_grid_vertices_match_the_surface_height_query() {
        let (vertices, triangles) = build_grid(STAGE_B_TERRAIN_BOUNDS);
        assert_eq!(vertices.len(), GRID_VERTICES * GRID_VERTICES);
        assert_eq!(triangles.len(), GRID_CELLS * GRID_CELLS * 2);

        for index in [
            0,
            GRID_VERTICES / 2,
            GRID_VERTICES * GRID_VERTICES / 2,
            vertices.len() - 1,
        ] {
            let vertex = vertices[index];
            let sample = sample_stage_b_surface(vertex.global_x, vertex.global_z).unwrap();
            assert!((vertex.height - sample.height_m).abs() < f32::EPSILON);
        }

        let tri = triangles[GRID_CELLS * 41 * 2];
        let a = &vertices[tri[0] as usize];
        let b = &vertices[tri[1] as usize];
        let c = &vertices[tri[2] as usize];
        let ab = Vec3::new(
            b.global_x - a.global_x,
            b.height - a.height,
            b.global_z - a.global_z,
        );
        let ac = Vec3::new(
            c.global_x - a.global_x,
            c.height - a.height,
            c.global_z - a.global_z,
        );
        assert!(ab.cross(ac).y > 0.0);
    }

    #[test]
    fn rendered_surface_triangles_use_the_collision_height_samples() {
        let (vertices, triangles) = build_grid(STAGE_B_TERRAIN_BOUNDS);
        let surfaces = create_surface_meshes(&vertices, &triangles, STAGE_B_TERRAIN_BOUNDS);
        let center = Vec2::new(1_330.0, 1_330.0);
        let mut rendered_triangle_count = 0;

        for surface in surfaces {
            assert_eq!(surface.positions.len(), surface.indices.len());
            assert_eq!(surface.indices.len() % 3, 0);
            rendered_triangle_count += surface.indices.len() / 3;
            for triangle in surface.positions.chunks_exact(3) {
                for position in triangle {
                    let sample = sample_stage_b_surface(
                        position[0] + center.x,
                        position[2] + center.y,
                    )
                    .unwrap();
                    assert!((position[1] - sample.height_m).abs() < f32::EPSILON);
                }
            }
        }
        assert!(rendered_triangle_count > 0);
    }

    #[test]
    fn terrain_query_is_deterministic_and_returns_none_outside_region() {
        let a = sample_stage_b_surface(1_505.0, 1_330.0).unwrap();
        let b = sample_stage_b_surface(1_505.0, 1_330.0).unwrap();
        assert_eq!(a, b);
        assert!(sample_stage_b_surface(0.0, 0.0).is_none());
    }
}
