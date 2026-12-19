use bevy::prelude::{Vec2, Vec3};

use crate::city::is_in_deep_water;
use crate::world_map::{RegionCoverage, RegionId, WORLD_WATER_LEVEL_M, WorldBounds, WorldMapManifest};
use crate::world_terrain::{sample_generated_surface, TerrainSurface};

pub const DOWNTOWN_AVENUE_COORDS: [f32; 9] = [
    -256.0, -192.0, -128.0, -64.0, 0.0, 64.0, 128.0, 192.0, 256.0,
];
pub const DOWNTOWN_AVENUE_WIDTH_M: f32 = 20.0;
pub const DOWNTOWN_AVENUE_LENGTH_M: f32 = 610.0;

pub const CITY_HIGHWAY_NS_XS: [f32; 3] = [-448.0, 0.0, 448.0];
pub const CITY_HIGHWAY_EW_ZS: [f32; 3] = [-448.0, 0.0, 352.0];
pub const CITY_HIGHWAY_NS_CENTER_Z: f32 = -48.0;
pub const CITY_HIGHWAY_NS_WIDTH_M: f32 = 24.0;
pub const CITY_HIGHWAY_NS_LENGTH_M: f32 = 824.0;
pub const CITY_HIGHWAY_EW_CENTER_X: f32 = 0.0;
pub const CITY_HIGHWAY_EW_WIDTH_M: f32 = 24.0;
pub const CITY_HIGHWAY_EW_LENGTH_M: f32 = 924.0;

pub const AIRPORT_CONNECTOR_CENTER: Vec2 = Vec2::new(-192.0, 372.0);
pub const PORT_CONNECTOR_CENTER: Vec2 = Vec2::new(448.0, 446.0);
pub const CONNECTOR_WIDTH_M: f32 = 20.0;
pub const CONNECTOR_LENGTH_M: f32 = 240.0;

pub const REDROCK_CAUSEWAY_BOUNDS: WorldBounds = WorldBounds {
    min_x: 550.0,
    max_x: 1_130.0,
    min_z: -13.0,
    max_z: 13.0,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RoadKind {
    DowntownAvenue,
    CityHighway,
    AirportConnector,
    PortConnector,
    RedrockCauseway,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RoadSample {
    pub kind: RoadKind,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RoadTunnelDefinition {
    pub center: Vec2,
    pub length_m: f32,
    pub inner_width_m: f32,
    pub wall_offset_m: f32,
    pub wall_thickness_m: f32,
    pub wall_height_m: f32,
    pub ceiling_center_y_m: f32,
    pub ceiling_thickness_m: f32,
}

pub static KRONOS_ROAD_TUNNEL: RoadTunnelDefinition = RoadTunnelDefinition {
    center: Vec2::new(-260.0, -448.0),
    length_m: 150.0,
    inner_width_m: 24.8,
    wall_offset_m: 13.5,
    wall_thickness_m: 2.2,
    wall_height_m: 11.0,
    ceiling_center_y_m: 11.4,
    ceiling_thickness_m: 1.6,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SurfaceBiome {
    Ocean,
    UrbanGround,
    IslandGround,
    Desert,
    SierraGround,
    Roadway,
    Sand,
    Grass,
    Rock,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WorldSurfaceSample {
    pub region: Option<RegionId>,
    pub coverage: RegionCoverage,
    pub height_m: f32,
    pub normal: Vec3,
    pub water_level_m: f32,
    pub biome: SurfaceBiome,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RailSample {
    pub route_id: &'static str,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WorldDataError {
    InvalidBounds,
    OutsideDesignBounds,
    NoSurfaceData,
    Water,
    TooSteep,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WorldQuery {
    pub surface: Option<WorldSurfaceSample>,
    pub road: Option<RoadSample>,
    pub road_tunnel: Option<&'static RoadTunnelDefinition>,
    /// There is no physical rail alignment yet; conceptual atlas routes are not returned.
    pub physical_rail: Option<RailSample>,
    /// There are no validated buildable areas yet.
    pub buildable: bool,
}

/// Sample the current authoritative Bevy surface model in global world coordinates.
/// Unknown or merely conceptual regions return `None` rather than a guessed height.
pub fn sample_world_surface(x: f32, z: f32) -> Option<WorldSurfaceSample> {
    let manifest = WorldMapManifest::default();
    if !manifest.contains_design_xz(x, z) {
        return None;
    }

    if let Some(sample) = sample_generated_surface(x, z) {
        let biome = match sample.surface {
            TerrainSurface::Water => SurfaceBiome::Ocean,
            TerrainSurface::Sand => SurfaceBiome::Sand,
            TerrainSurface::Grass => SurfaceBiome::Grass,
            TerrainSurface::Rock => SurfaceBiome::Rock,
        };
        let region = manifest.region_at(x, z).map(|definition| definition.id);
        return Some(WorldSurfaceSample {
            region,
            coverage: RegionCoverage::GeneratedSurfaceUnverified,
            height_m: sample.height_m,
            normal: sample.normal,
            water_level_m: sample.water_level_m,
            biome,
        });
    }

    // The causeway has a real static collider with its deck top at y = 0.
    if REDROCK_CAUSEWAY_BOUNDS.contains_xz(x, z) {
        return Some(WorldSurfaceSample {
            region: None,
            coverage: RegionCoverage::GeneratedSurfaceUnverified,
            height_m: 0.0,
            normal: Vec3::Y,
            water_level_m: WORLD_WATER_LEVEL_M,
            biome: SurfaceBiome::Roadway,
        });
    }

    if let Some(region) = manifest.region_at(x, z) {
        let biome = match region.id {
            RegionId::SanVeranoCentralBootstrap => SurfaceBiome::UrbanGround,
            RegionId::RedrockDesertFloor => SurfaceBiome::Desert,
            RegionId::SierraBaseline => SurfaceBiome::SierraGround,
            RegionId::PalmAtoll
            | RegionId::LighthouseCay
            | RegionId::ObsidianIsle
            | RegionId::EmeraldReef
            | RegionId::FortBastion => SurfaceBiome::IslandGround,
            RegionId::RedrockCoastalFoothills | RegionId::RedrockDuneTest => {
                unreachable!("handled by the terrain sampler")
            },
        };
        if region.coverage == RegionCoverage::DesignOnly {
            return None;
        }
        return Some(WorldSurfaceSample {
            region: Some(region.id),
            coverage: region.coverage,
            height_m: 0.0,
            normal: Vec3::Y,
            water_level_m: WORLD_WATER_LEVEL_M,
            biome,
        });
    }

    if is_in_deep_water(x, z) {
        return Some(WorldSurfaceSample {
            region: None,
            coverage: RegionCoverage::GeneratedSurfaceUnverified,
            height_m: WORLD_WATER_LEVEL_M,
            normal: Vec3::Y,
            water_level_m: WORLD_WATER_LEVEL_M,
            biome: SurfaceBiome::Ocean,
        });
    }

    None
}

pub fn road_at(x: f32, z: f32) -> Option<RoadSample> {
    if REDROCK_CAUSEWAY_BOUNDS.contains_xz(x, z) {
        return Some(RoadSample {
            kind: RoadKind::RedrockCauseway,
        });
    }

    let avenue_half_width = DOWNTOWN_AVENUE_WIDTH_M * 0.5;
    let avenue_half_length = DOWNTOWN_AVENUE_LENGTH_M * 0.5;
    for center in DOWNTOWN_AVENUE_COORDS {
        if ((x - center).abs() <= avenue_half_width && z.abs() <= avenue_half_length)
            || ((z - center).abs() <= avenue_half_width && x.abs() <= avenue_half_length)
        {
            return Some(RoadSample {
                kind: RoadKind::DowntownAvenue,
            });
        }
    }

    let ns_half_width = CITY_HIGHWAY_NS_WIDTH_M * 0.5;
    let ns_half_length = CITY_HIGHWAY_NS_LENGTH_M * 0.5;
    for center in CITY_HIGHWAY_NS_XS {
        if (x - center).abs() <= ns_half_width
            && (z - CITY_HIGHWAY_NS_CENTER_Z).abs() <= ns_half_length
        {
            return Some(RoadSample {
                kind: RoadKind::CityHighway,
            });
        }
    }

    let ew_half_width = CITY_HIGHWAY_EW_WIDTH_M * 0.5;
    let ew_half_length = CITY_HIGHWAY_EW_LENGTH_M * 0.5;
    for center in CITY_HIGHWAY_EW_ZS {
        if (z - center).abs() <= ew_half_width
            && (x - CITY_HIGHWAY_EW_CENTER_X).abs() <= ew_half_length
        {
            return Some(RoadSample {
                kind: RoadKind::CityHighway,
            });
        }
    }

    for (center, kind) in [
        (AIRPORT_CONNECTOR_CENTER, RoadKind::AirportConnector),
        (PORT_CONNECTOR_CENTER, RoadKind::PortConnector),
    ] {
        if (x - center.x).abs() <= CONNECTOR_WIDTH_M * 0.5
            && (z - center.y).abs() <= CONNECTOR_LENGTH_M * 0.5
        {
            return Some(RoadSample { kind });
        }
    }

    None
}

pub fn road_tunnel_at(x: f32, z: f32) -> Option<&'static RoadTunnelDefinition> {
    let tunnel = &KRONOS_ROAD_TUNNEL;
    ((x - tunnel.center.x).abs() <= tunnel.length_m * 0.5
        && (z - tunnel.center.y).abs() <= tunnel.inner_width_m * 0.5)
        .then_some(tunnel)
}

/// Returns only tested in-world rail, never the atlas's dashed concept alignment.
pub fn physical_rail_at(_x: f32, _z: f32) -> Option<RailSample> {
    None
}

/// Construction remains unavailable until a tested buildable-area catalog exists.
pub fn buildable_area_at(_x: f32, _z: f32) -> Option<RegionId> {
    None
}

pub fn query_world(x: f32, z: f32) -> WorldQuery {
    WorldQuery {
        surface: sample_world_surface(x, z),
        road: road_at(x, z),
        road_tunnel: road_tunnel_at(x, z),
        physical_rail: physical_rail_at(x, z),
        buildable: buildable_area_at(x, z).is_some(),
    }
}

pub fn validate_player_spawn(x: f32, z: f32) -> Result<WorldSurfaceSample, WorldDataError> {
    let manifest = WorldMapManifest::default();
    if !manifest.contains_design_xz(x, z) {
        return Err(WorldDataError::OutsideDesignBounds);
    }
    let surface = sample_world_surface(x, z).ok_or(WorldDataError::NoSurfaceData)?;
    if surface.biome == SurfaceBiome::Ocean {
        return Err(WorldDataError::Water);
    }
    if surface.normal.dot(Vec3::Y).clamp(-1.0, 1.0).acos() > 0.70 {
        return Err(WorldDataError::TooSteep);
    }
    Ok(surface)
}

pub fn validate_vehicle_placement(x: f32, z: f32) -> Result<WorldSurfaceSample, WorldDataError> {
    let surface = validate_player_spawn(x, z)?;
    if surface.normal.dot(Vec3::Y).clamp(-1.0, 1.0).acos() > 0.35 {
        return Err(WorldDataError::TooSteep);
    }
    Ok(surface)
}

pub fn validate_map_request(bounds: WorldBounds) -> Result<(), WorldDataError> {
    if !bounds.is_valid() {
        return Err(WorldDataError::InvalidBounds);
    }
    let manifest = WorldMapManifest::default();
    if !manifest.contains_design_xz(bounds.min_x, bounds.min_z)
        || !manifest.contains_design_xz(bounds.max_x, bounds.max_z)
    {
        return Err(WorldDataError::OutsideDesignBounds);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world_map::DEFAULT_PLAYER_SPAWN_XZ;

    #[test]
    fn unified_surface_queries_distinguish_water_city_desert_and_terrain() {
        assert_eq!(sample_world_surface(0.0, 0.0).unwrap().biome, SurfaceBiome::UrbanGround);
        assert_eq!(sample_world_surface(2_000.0, 0.0).unwrap().biome, SurfaceBiome::Desert);
        assert_eq!(sample_world_surface(-1_000.0, -1_000.0).unwrap().biome, SurfaceBiome::SierraGround);
        assert_eq!(sample_world_surface(840.0, 0.0).unwrap().biome, SurfaceBiome::Roadway);
        assert_eq!(sample_world_surface(760.0, 1_300.0).unwrap().biome, SurfaceBiome::Ocean);
        assert_eq!(sample_world_surface(1_505.0, 1_330.0).unwrap().biome, SurfaceBiome::Rock);
        let dune = sample_world_surface(4_450.0, -1_150.0).unwrap();
        assert_eq!(dune.biome, SurfaceBiome::Sand);
        assert_eq!(dune.region, Some(RegionId::RedrockDuneTest));
        assert!(dune.height_m > 5.0);
        assert!(validate_player_spawn(4_450.0, -1_150.0).is_ok());
        assert!(validate_vehicle_placement(4_450.0, -1_150.0).is_ok());
        assert_eq!(sample_world_surface(4_900.0, 4_800.0), None);
    }

    #[test]
    fn fort_bastion_fast_travel_resolves_to_registered_island_ground() {
        let fort = sample_world_surface(2_200.0, 6_320.0).unwrap();
        assert_eq!(fort.region, Some(RegionId::FortBastion));
        assert_eq!(fort.coverage, RegionCoverage::GroundPlaneOnly);
        assert_eq!(fort.biome, SurfaceBiome::IslandGround);
        assert_eq!(fort.height_m, 0.0);
        assert!(validate_player_spawn(2_200.0, 6_320.0).is_ok());
    }

    #[test]
    fn spawn_vehicle_and_map_requests_reject_invalid_coordinates() {
        assert!(validate_player_spawn(DEFAULT_PLAYER_SPAWN_XZ.0, DEFAULT_PLAYER_SPAWN_XZ.1).is_ok());
        assert_eq!(validate_player_spawn(760.0, 1_300.0), Err(WorldDataError::Water));
        assert_eq!(
            validate_player_spawn(13_000.0, 0.0),
            Err(WorldDataError::OutsideDesignBounds)
        );
        assert_eq!(
            validate_vehicle_placement(0.0, 0.0).unwrap().biome,
            SurfaceBiome::UrbanGround
        );
        assert_eq!(
            validate_map_request(WorldBounds {
                min_x: 11_000.0,
                max_x: 12_000.0,
                min_z: -500.0,
                max_z: 500.0,
            }),
            Ok(())
        );
        assert_eq!(
            validate_map_request(WorldBounds {
                min_x: 12_000.1,
                max_x: 13_000.0,
                min_z: 0.0,
                max_z: 1.0,
            }),
            Err(WorldDataError::OutsideDesignBounds)
        );
        assert_eq!(
            validate_map_request(WorldBounds {
                min_x: 20.0,
                max_x: 10.0,
                min_z: 0.0,
                max_z: 1.0,
            }),
            Err(WorldDataError::InvalidBounds)
        );
    }

    #[test]
    fn road_tunnel_and_unimplemented_features_are_explicit_in_the_query_api() {
        assert_eq!(road_at(0.0, 50.0).unwrap().kind, RoadKind::DowntownAvenue);
        assert_eq!(road_at(840.0, 0.0).unwrap().kind, RoadKind::RedrockCauseway);
        assert!(road_tunnel_at(-260.0, -448.0).is_some());
        assert_eq!(physical_rail_at(0.0, 0.0), None);
        let query = query_world(0.0, 0.0);
        assert_eq!(query.physical_rail, None);
        assert!(!query.buildable);
        assert_eq!(buildable_area_at(0.0, 0.0), None);
    }
}
