use bevy::prelude::Resource;

/// World space uses meters: +X is east, -Z is north, +Y is up, and (0, 0, 0)
/// is the San Verano central plaza at the bootstrap ground-plane datum. Keep map,
/// rendering, collision and simulation coordinates in this convention.
pub const WORLD_COORDINATE_CONVENTION: &str =
    "+X east, -Z north, +Y up; meters; origin at San Verano central plaza ground datum";
pub const WORLD_MAP_SCHEMA_VERSION: u32 = 2;
pub const WORLD_WATER_LEVEL_M: f32 = -0.35;
pub const STAGE_B_WORLD_SEED: u64 = 0x524f_5049_554d_0001;
pub const REDROCK_TERRAIN_GENERATION_VERSION: u32 = 3;
pub const DEFAULT_PLAYER_SPAWN_XZ: (f32, f32) = (0.0, 0.0);

/// Target envelope used by the current map UI. This is a design boundary, not a
/// claim that terrain, collision or traversal has been generated across 24 km.
pub const WORLD_DESIGN_HALF_EXTENT_M: f32 = 12_000.0;

/// Bounding envelope for the startup city's polygon-clipped ground mesh.
/// Roads, props and regional meshes may extend beyond this footprint and need a separate
/// measured coverage audit before being called playable.
pub const CENTRAL_GROUND_PLANE_HALF_EXTENT_M: f32 = 730.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WorldBounds {
    pub min_x: f32,
    pub max_x: f32,
    pub min_z: f32,
    pub max_z: f32,
}

impl WorldBounds {
    pub const fn square(half_extent_m: f32) -> Self {
        Self {
            min_x: -half_extent_m,
            max_x: half_extent_m,
            min_z: -half_extent_m,
            max_z: half_extent_m,
        }
    }

    pub const fn width(self) -> f32 {
        self.max_x - self.min_x
    }

    pub const fn depth(self) -> f32 {
        self.max_z - self.min_z
    }

    pub const fn is_valid(self) -> bool {
        self.min_x <= self.max_x && self.min_z <= self.max_z
    }

    /// Bounds are closed/inclusive on all four X/Z edges.
    pub fn contains_xz(self, x: f32, z: f32) -> bool {
        x >= self.min_x && x <= self.max_x && z >= self.min_z && z <= self.max_z
    }
}

/// Bounds of the first generated coast-to-foothill terrain test slice.
pub const STAGE_B_TERRAIN_BOUNDS: WorldBounds = WorldBounds {
    min_x: 730.0,
    max_x: 1_930.0,
    min_z: 730.0,
    max_z: 1_930.0,
};
/// First generated Redrock desert dune tile. The remaining desert envelope stays a
/// flat, unverified baseline until it receives its own generated terrain tiles.
pub const REDROCK_DUNE_TEST_BOUNDS: WorldBounds = WorldBounds {
    min_x: 3_600.0,
    max_x: 4_800.0,
    min_z: -2_000.0,
    max_z: -800.0,
};
pub const SAN_VERANO_MAINLAND_BOUNDS: WorldBounds = WorldBounds {
    min_x: -610.0,
    max_x: 625.0,
    min_z: -705.0,
    max_z: 575.0,
};
pub const REDROCK_DESERT_BOUNDS: WorldBounds = WorldBounds {
    min_x: 1_060.0,
    max_x: 8_250.0,
    min_z: -2_450.0,
    max_z: 3_850.0,
};
pub const SIERRA_BASE_BOUNDS: WorldBounds = WorldBounds {
    min_x: -4_650.0,
    max_x: 3_650.0,
    min_z: -8_250.0,
    max_z: -695.0,
};

/// Mainland coastlines copied from the atlas world-coordinate contract in
/// `src/game/worldMapData.ts`. They are used by Bevy's surface queries and mesh masks.
pub const SAN_VERANO_MAINLAND_OUTLINE: [[f32; 2]; 21] = [
    [-610.0, -705.0], [615.0, -705.0], [625.0, -420.0], [602.0, -260.0],
    [595.0, 120.0], [608.0, 360.0], [592.0, 535.0], [410.0, 545.0],
    [378.0, 495.0], [378.0, 365.0], [318.0, 365.0], [315.0, 558.0],
    [265.0, 575.0], [-385.0, 575.0], [-425.0, 515.0], [-455.0, 425.0],
    [-555.0, 390.0], [-572.0, 220.0], [-562.0, 20.0], [-578.0, -170.0],
    [-595.0, -365.0],
];
pub const REDROCK_MAINLAND_OUTLINE: [[f32; 2]; 10] = [
    [1_090.0, -1_450.0], [2_450.0, -2_450.0], [5_600.0, -2_300.0],
    [7_850.0, -650.0], [8_250.0, 1_450.0], [6_850.0, 3_250.0],
    [3_900.0, 3_850.0], [1_650.0, 2_900.0], [1_080.0, 950.0],
    [1_060.0, -220.0],
];
pub const SIERRA_MAINLAND_OUTLINE: [[f32; 2]; 10] = [
    [-4_200.0, -1_950.0], [-4_650.0, -4_900.0], [-2_400.0, -7_850.0],
    [1_250.0, -8_250.0], [3_650.0, -5_900.0], [3_450.0, -2_100.0],
    [1_600.0, -1_100.0], [615.0, -695.0], [-610.0, -695.0],
    [-1_800.0, -1_250.0],
];

/// Point-in-polygon test shared by Bevy's geography and polygon-masked ground meshes.
pub fn atlas_polygon_contains(x: f32, z: f32, outline: &[[f32; 2]]) -> bool {
    if outline.len() < 3 {
        return false;
    }
    let mut inside = false;
    let mut previous = outline.len() - 1;
    for current in 0..outline.len() {
        let [xi, zi] = outline[current];
        let [xj, zj] = outline[previous];
        let crosses = (zi > z) != (zj > z)
            && x < (xj - xi) * (z - zi) / (zj - zi) + xi;
        if crosses {
            inside = !inside;
        }
        previous = current;
    }
    inside
}

pub fn atlas_mainland_contains(x: f32, z: f32) -> bool {
    atlas_polygon_contains(x, z, &SAN_VERANO_MAINLAND_OUTLINE)
        || atlas_polygon_contains(x, z, &REDROCK_MAINLAND_OUTLINE)
        || atlas_polygon_contains(x, z, &SIERRA_MAINLAND_OUTLINE)
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AtlasIsland {
    pub id: RegionId,
    pub name: &'static str,
    pub center_x: f32,
    pub center_z: f32,
    pub radius_x: f32,
    pub radius_z: f32,
}

pub const ATLAS_OUTER_ISLANDS: [AtlasIsland; 5] = [
    AtlasIsland {
        id: RegionId::PalmAtoll,
        name: "Palm Atoll",
        center_x: -3_400.0,
        center_z: -750.0,
        radius_x: 820.0,
        radius_z: 640.0,
    },
    AtlasIsland {
        id: RegionId::LighthouseCay,
        name: "Lighthouse Cay",
        center_x: -2_350.0,
        center_z: 3_200.0,
        radius_x: 600.0,
        radius_z: 520.0,
    },
    AtlasIsland {
        id: RegionId::ObsidianIsle,
        name: "Obsidian Isle",
        center_x: -6_400.0,
        center_z: 4_200.0,
        radius_x: 1_450.0,
        radius_z: 1_200.0,
    },
    AtlasIsland {
        id: RegionId::EmeraldReef,
        name: "Emerald Reef",
        center_x: 5_600.0,
        center_z: -5_400.0,
        radius_x: 1_020.0,
        radius_z: 820.0,
    },
    AtlasIsland {
        id: RegionId::FortBastion,
        name: "Fort Bastion",
        center_x: 2_200.0,
        center_z: 6_800.0,
        radius_x: 860.0,
        radius_z: 680.0,
    },
];

/// Flat desert ground is partitioned around both authored generated terrain tiles.
pub const REDROCK_DESERT_FLOOR_SEGMENTS: [WorldBounds; 6] = [
    WorldBounds { min_x: 1_060.0, max_x: 1_930.0, min_z: -2_450.0, max_z: 730.0 },
    WorldBounds { min_x: 1_060.0, max_x: 1_930.0, min_z: 1_930.0, max_z: 3_850.0 },
    WorldBounds { min_x: 1_930.0, max_x: 3_600.0, min_z: -2_450.0, max_z: 3_850.0 },
    WorldBounds { min_x: 3_600.0, max_x: 4_800.0, min_z: -2_450.0, max_z: -2_000.0 },
    WorldBounds { min_x: 3_600.0, max_x: 4_800.0, min_z: -800.0, max_z: 3_850.0 },
    WorldBounds { min_x: 4_800.0, max_x: 8_250.0, min_z: -2_450.0, max_z: 3_850.0 },
];

pub const WORLD_DESIGN_BOUNDS: WorldBounds = WorldBounds::square(WORLD_DESIGN_HALF_EXTENT_M);
pub const CENTRAL_GROUND_PLANE_BOUNDS: WorldBounds =
    WorldBounds::square(CENTRAL_GROUND_PLANE_HALF_EXTENT_M);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RegionId {
    SanVeranoCentralBootstrap,
    RedrockCoastalFoothills,
    RedrockDuneTest,
    RedrockDesertFloor,
    SierraBaseline,
    PalmAtoll,
    LighthouseCay,
    ObsidianIsle,
    EmeraldReef,
    FortBastion,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RegionCoverage {
    /// Bounds are design references only; no authoritative generated surface is available.
    DesignOnly,
    /// A flat startup ground plane only; not verified gameplay coverage.
    GroundPlaneOnly,
    /// Generated terrain and collision exist, but device traversal is not yet verified.
    GeneratedSurfaceUnverified,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RegionDefinition {
    pub id: RegionId,
    pub name: &'static str,
    pub bounds: WorldBounds,
    pub coverage: RegionCoverage,
}

pub const CENTRAL_BOOTSTRAP_REGION: RegionDefinition = RegionDefinition {
    id: RegionId::SanVeranoCentralBootstrap,
    name: "San Verano central bootstrap",
    bounds: CENTRAL_GROUND_PLANE_BOUNDS,
    coverage: RegionCoverage::GroundPlaneOnly,
};

pub const STAGE_B_TERRAIN_REGION: RegionDefinition = RegionDefinition {
    id: RegionId::RedrockCoastalFoothills,
    name: "Redrock coastal foothill test slice",
    bounds: STAGE_B_TERRAIN_BOUNDS,
    coverage: RegionCoverage::GeneratedSurfaceUnverified,
};
pub const REDROCK_DUNE_TEST_REGION: RegionDefinition = RegionDefinition {
    id: RegionId::RedrockDuneTest,
    name: "Redrock multi-scale dune test tile",
    bounds: REDROCK_DUNE_TEST_BOUNDS,
    coverage: RegionCoverage::GeneratedSurfaceUnverified,
};
pub const REDROCK_DESERT_REGION: RegionDefinition = RegionDefinition {
    id: RegionId::RedrockDesertFloor,
    name: "Redrock desert baseline floor",
    bounds: REDROCK_DESERT_BOUNDS,
    coverage: RegionCoverage::GroundPlaneOnly,
};
pub const SIERRA_BASELINE_REGION: RegionDefinition = RegionDefinition {
    id: RegionId::SierraBaseline,
    name: "Sierra baseline ground plane",
    bounds: SIERRA_BASE_BOUNDS,
    coverage: RegionCoverage::GroundPlaneOnly,
};

/// Runtime-readable world contract. New region coverage must be added explicitly;
/// it must not be inferred from the larger design envelope.
#[derive(Resource, Clone, Copy, Debug, PartialEq)]
pub struct WorldMapManifest {
    pub schema_version: u32,
    pub coordinate_convention: &'static str,
    pub design_bounds: WorldBounds,
    pub central_bootstrap_region: RegionDefinition,
    pub stage_b_terrain_region: RegionDefinition,
    pub redrock_dune_test_region: RegionDefinition,
    pub redrock_desert_region: RegionDefinition,
    pub sierra_baseline_region: RegionDefinition,
    pub stage_b_world_seed: u64,
    pub redrock_terrain_generation_version: u32,
}

impl WorldMapManifest {
    pub fn contains_design_xz(&self, x: f32, z: f32) -> bool {
        self.design_bounds.contains_xz(x, z)
    }

    /// Returns the most specific declared region at a world coordinate.
    pub fn region_at(&self, x: f32, z: f32) -> Option<RegionDefinition> {
        [
            self.stage_b_terrain_region,
            self.redrock_dune_test_region,
            self.central_bootstrap_region,
            self.redrock_desert_region,
            self.sierra_baseline_region,
        ]
        .into_iter()
        .find(|region| {
            if !region.bounds.contains_xz(x, z) {
                return false;
            }
            match region.id {
                RegionId::SanVeranoCentralBootstrap => {
                    atlas_polygon_contains(x, z, &SAN_VERANO_MAINLAND_OUTLINE)
                }
                RegionId::RedrockDesertFloor => {
                    atlas_polygon_contains(x, z, &REDROCK_MAINLAND_OUTLINE)
                }
                RegionId::SierraBaseline => {
                    atlas_polygon_contains(x, z, &SIERRA_MAINLAND_OUTLINE)
                }
                RegionId::RedrockCoastalFoothills | RegionId::RedrockDuneTest => true,
                RegionId::PalmAtoll
                | RegionId::LighthouseCay
                | RegionId::ObsidianIsle
                | RegionId::EmeraldReef
                | RegionId::FortBastion => true,
            }
        })
        .or_else(|| {
            ATLAS_OUTER_ISLANDS
                .iter()
                .find(|island| {
                    let dx = (x - island.center_x) / island.radius_x;
                    let dz = (z - island.center_z) / island.radius_z;
                    dx * dx + dz * dz <= 1.0
                })
                .map(|island| RegionDefinition {
                    id: island.id,
                    name: island.name,
                    bounds: WorldBounds {
                        min_x: island.center_x - island.radius_x,
                        max_x: island.center_x + island.radius_x,
                        min_z: island.center_z - island.radius_z,
                        max_z: island.center_z + island.radius_z,
                    },
                    coverage: RegionCoverage::GroundPlaneOnly,
                })
        })
    }
}

impl Default for WorldMapManifest {
    fn default() -> Self {
        Self {
            schema_version: WORLD_MAP_SCHEMA_VERSION,
            coordinate_convention: WORLD_COORDINATE_CONVENTION,
            design_bounds: WORLD_DESIGN_BOUNDS,
            central_bootstrap_region: CENTRAL_BOOTSTRAP_REGION,
            stage_b_terrain_region: STAGE_B_TERRAIN_REGION,
            redrock_dune_test_region: REDROCK_DUNE_TEST_REGION,
            redrock_desert_region: REDROCK_DESERT_REGION,
            sierra_baseline_region: SIERRA_BASELINE_REGION,
            stage_b_world_seed: STAGE_B_WORLD_SEED,
            redrock_terrain_generation_version: REDROCK_TERRAIN_GENERATION_VERSION,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn design_bounds_are_a_24_km_square_in_world_coordinates() {
        assert_eq!(WORLD_DESIGN_BOUNDS.width(), 24_000.0);
        assert_eq!(WORLD_DESIGN_BOUNDS.depth(), 24_000.0);
        assert!(WORLD_DESIGN_BOUNDS.contains_xz(-12_000.0, 12_000.0));
        assert!(WORLD_DESIGN_BOUNDS.contains_xz(12_000.0, -12_000.0));
        assert!(!WORLD_DESIGN_BOUNDS.contains_xz(12_000.1, 0.0));
    }

    #[test]
    fn atlas_land_masks_keep_mainland_coastlines_and_outer_seas_distinct() {
        assert!(atlas_polygon_contains(0.0, 0.0, &SAN_VERANO_MAINLAND_OUTLINE));
        assert!(!atlas_polygon_contains(700.0, 0.0, &SAN_VERANO_MAINLAND_OUTLINE));
        assert!(atlas_polygon_contains(4_000.0, 0.0, &REDROCK_MAINLAND_OUTLINE));
        assert!(!atlas_polygon_contains(8_000.0, -2_000.0, &REDROCK_MAINLAND_OUTLINE));
        assert!(atlas_polygon_contains(-1_650.0, -4_200.0, &SIERRA_MAINLAND_OUTLINE));
        assert!(!atlas_polygon_contains(-3_400.0, -750.0, &SIERRA_MAINLAND_OUTLINE));
    }

    #[test]
    fn redrock_baseline_floor_leaves_both_generated_tile_footprints_open() {
        let covered_area: f32 = REDROCK_DESERT_FLOOR_SEGMENTS
            .iter()
            .map(|segment| segment.width() * segment.depth())
            .sum();
        let stage_b_overlap = WorldBounds {
            min_x: STAGE_B_TERRAIN_BOUNDS.min_x.max(REDROCK_DESERT_BOUNDS.min_x),
            max_x: STAGE_B_TERRAIN_BOUNDS.max_x.min(REDROCK_DESERT_BOUNDS.max_x),
            min_z: STAGE_B_TERRAIN_BOUNDS.min_z.max(REDROCK_DESERT_BOUNDS.min_z),
            max_z: STAGE_B_TERRAIN_BOUNDS.max_z.min(REDROCK_DESERT_BOUNDS.max_z),
        };
        let expected_area = REDROCK_DESERT_BOUNDS.width() * REDROCK_DESERT_BOUNDS.depth()
            - REDROCK_DUNE_TEST_BOUNDS.width() * REDROCK_DUNE_TEST_BOUNDS.depth()
            - stage_b_overlap.width() * stage_b_overlap.depth();

        assert!((covered_area - expected_area).abs() < 1.0);
        for segment in REDROCK_DESERT_FLOOR_SEGMENTS {
            assert!(segment.is_valid());
            for hole in [STAGE_B_TERRAIN_BOUNDS, REDROCK_DUNE_TEST_BOUNDS] {
                let overlaps_x = segment.min_x < hole.max_x && segment.max_x > hole.min_x;
                let overlaps_z = segment.min_z < hole.max_z && segment.max_z > hole.min_z;
                assert!(!(overlaps_x && overlaps_z));
            }
        }
    }

    #[test]
    fn recorded_bootstrap_plane_is_smaller_than_the_design_envelope() {
        assert_eq!(CENTRAL_GROUND_PLANE_BOUNDS.width(), 1_460.0);
        assert_eq!(CENTRAL_GROUND_PLANE_BOUNDS.depth(), 1_460.0);
        assert!(WORLD_DESIGN_BOUNDS.width() > CENTRAL_GROUND_PLANE_BOUNDS.width());
        assert_eq!(CENTRAL_BOOTSTRAP_REGION.coverage, RegionCoverage::GroundPlaneOnly);
    }

    #[test]
    fn stage_b_slice_has_a_stable_named_region_inside_the_design_envelope() {
        assert_eq!(STAGE_B_TERRAIN_BOUNDS.width(), 1_200.0);
        assert_eq!(STAGE_B_TERRAIN_BOUNDS.depth(), 1_200.0);
        assert_eq!(REDROCK_DUNE_TEST_BOUNDS.width(), 1_200.0);
        assert_eq!(REDROCK_DUNE_TEST_BOUNDS.depth(), 1_200.0);
        assert!(WORLD_DESIGN_BOUNDS.contains_xz(
            REDROCK_DUNE_TEST_BOUNDS.min_x,
            REDROCK_DUNE_TEST_BOUNDS.min_z
        ));
        assert_eq!(
            REDROCK_DUNE_TEST_REGION.coverage,
            RegionCoverage::GeneratedSurfaceUnverified
        );
        assert!(WORLD_DESIGN_BOUNDS.contains_xz(
            STAGE_B_TERRAIN_BOUNDS.min_x,
            STAGE_B_TERRAIN_BOUNDS.max_z
        ));
        assert_eq!(WORLD_WATER_LEVEL_M, -0.35);
        assert_eq!(
            STAGE_B_TERRAIN_REGION.coverage,
            RegionCoverage::GeneratedSurfaceUnverified
        );
    }

    #[test]
    fn manifest_defaults_to_the_documented_coordinate_contract() {
        let manifest = WorldMapManifest::default();
        assert_eq!(manifest.schema_version, WORLD_MAP_SCHEMA_VERSION);
        assert_eq!(manifest.coordinate_convention, WORLD_COORDINATE_CONVENTION);
        assert_eq!(manifest.design_bounds, WORLD_DESIGN_BOUNDS);
        assert_eq!(
            manifest.central_bootstrap_region.id,
            RegionId::SanVeranoCentralBootstrap
        );
        assert_eq!(
            manifest.stage_b_terrain_region.id,
            RegionId::RedrockCoastalFoothills
        );
        assert_eq!(
            manifest.stage_b_terrain_region.coverage,
            RegionCoverage::GeneratedSurfaceUnverified
        );
        assert_eq!(
            manifest.region_at(1_500.0, 1_300.0).unwrap().id,
            RegionId::RedrockCoastalFoothills
        );
        assert_eq!(
            manifest.region_at(4_200.0, -1_400.0).unwrap().id,
            RegionId::RedrockDuneTest
        );
        assert_eq!(
            manifest.region_at(2_000.0, 0.0).unwrap().id,
            RegionId::RedrockDesertFloor
        );
        assert_eq!(manifest.region_at(700.0, 0.0), None);
        let fort = manifest.region_at(2_200.0, 6_320.0).unwrap();
        assert_eq!(fort.id, RegionId::FortBastion);
        assert_eq!(fort.coverage, RegionCoverage::GroundPlaneOnly);
        assert_eq!(manifest.region_at(3_100.0, 6_320.0), None);
        assert_eq!(manifest.region_at(8_000.0, -2_000.0), None);
        assert_eq!(manifest.region_at(10_000.0, 10_000.0), None);
        assert!(manifest.contains_design_xz(12_000.0, -12_000.0));
        assert!(!manifest.contains_design_xz(12_000.1, 0.0));
        assert_eq!(manifest.stage_b_world_seed, STAGE_B_WORLD_SEED);
        assert_eq!(
            manifest.redrock_terrain_generation_version,
            REDROCK_TERRAIN_GENERATION_VERSION
        );
    }
}
