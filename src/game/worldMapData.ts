/**
 * Single Source of Truth for ROPIUM's 24 km × 24 km GTA-scale Open World:
 * "San Verano, Redrock Desert & Pacific Archipelago" (24,000m × 24,000m, X/Z in [-12000, +12000]).
 *
 * Shared by the 3D world builder (`city.ts`, `worldLandscapes.ts`),
 * physics engine (`physics.ts` — water, bridges, piers, terrain, boats),
 * and the top-down GTA cartographic atlas & radar (`Minimap.tsx`).
 */

import { tileFbm } from './textures';

export const WORLD_HALF_EXTENT = 12000;

export const WATER_LEVEL_OCEAN = -0.35;
export const WATER_LEVEL_RIVER = -0.22;
export const WATER_LEVEL_LAKE = -0.18;

export type BiomeId =
  | 'urban'
  | 'beach'
  | 'ocean'
  | 'mountains'
  | 'desert'
  | 'island'
  | 'countryside';

export type DistrictId =
  | 'downtown'
  | 'neon_strip'
  | 'golden_palm_beach'
  | 'vinecrest_hills'
  | 'oakwood'
  | 'eastside_industrial'
  | 'port_verano'
  | 'airport'
  | 'bay_countryside'
  | 'redrock_desert'
  | 'sierra_mountains'
  | 'palm_atoll'
  | 'lighthouse_cay'
  | 'obsidian_isle'
  | 'emerald_reef'
  | 'fort_bastion';

export interface DistrictZone {
  id: DistrictId;
  name: string;
  shortName: string;
  tagline: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  labelX: number;
  labelZ: number;
  spawnX: number;
  spawnZ: number;
  mapFill: string;
  accent: string;
}

export interface IslandSpec {
  id: DistrictId;
  name: string;
  tagline: string;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  peakHeight: number;
  style: 'tropical' | 'rocky' | 'volcanic' | 'emerald' | 'fort';
  hasLighthouse?: boolean;
  hasHelipad?: boolean;
  dockAngle?: number;
}

export const OUTER_ISLANDS: IslandSpec[] = [
  {
    id: 'palm_atoll',
    name: 'Palm Atoll',
    tagline: 'Tropical Beach Island & Cove',
    x: -3400,
    z: -750,
    radiusX: 820,
    radiusZ: 640,
    peakHeight: 42,
    style: 'tropical',
    hasHelipad: true,
    dockAngle: 0,
  },
  {
    id: 'lighthouse_cay',
    name: 'Lighthouse Cay',
    tagline: 'Rocky Coastal Cape & Beacon',
    x: -2350,
    z: 3200,
    radiusX: 600,
    radiusZ: 520,
    peakHeight: 74,
    style: 'rocky',
    hasLighthouse: true,
    dockAngle: -Math.PI * 0.35,
  },
  {
    id: 'obsidian_isle',
    name: 'Obsidian Isle',
    tagline: 'Volcanic Mountain Island (290m)',
    x: -6400,
    z: 4200,
    radiusX: 1450,
    radiusZ: 1200,
    peakHeight: 290,
    style: 'volcanic',
    hasHelipad: true,
    dockAngle: -0.25,
  },
  {
    id: 'emerald_reef',
    name: 'Emerald Reef',
    tagline: 'Lush Northern Archipelago',
    x: 5600,
    z: -5400,
    radiusX: 1020,
    radiusZ: 820,
    peakHeight: 118,
    style: 'emerald',
    hasHelipad: true,
    dockAngle: Math.PI * 0.8,
  },
  {
    id: 'fort_bastion',
    name: 'Fort Bastion',
    tagline: 'Offshore Naval Garrison Island',
    x: 2200,
    z: 6800,
    radiusX: 860,
    radiusZ: 680,
    peakHeight: 88,
    style: 'fort',
    hasHelipad: true,
    dockAngle: -Math.PI * 0.5,
  },
];

export const DESERT_MESAS = [
  { name: 'Redrock Citadel Mesa', x: 3400, z: 220, radiusX: 680, radiusZ: 520, height: 155 },
  { name: 'Coyote Butte', x: 4650, z: -850, radiusX: 540, radiusZ: 480, height: 128 },
  { name: 'Scorpion Ridge', x: 5200, z: 1650, radiusX: 760, radiusZ: 460, height: 142 },
  { name: 'Dustbowl Spire', x: 2650, z: 2450, radiusX: 580, radiusZ: 540, height: 112 },
  { name: 'Sunburst Canyon Bluff', x: 6400, z: 650, radiusX: 820, radiusZ: 720, height: 190 },
];

export const DISTRICTS: DistrictZone[] = [
  {
    id: 'downtown',
    name: 'Downtown San Verano',
    shortName: 'Downtown',
    tagline: 'Financial Core & Skyscrapers',
    minX: -160,
    maxX: 288,
    minZ: -160,
    maxZ: 288,
    labelX: 32,
    labelZ: -8,
    spawnX: 0,
    spawnZ: 0,
    mapFill: '#b5bcc5',
    accent: '#f59e0b',
  },
  {
    id: 'neon_strip',
    name: 'Neon Strip',
    shortName: 'Neon Strip',
    tagline: 'Entertainment, Arena & Hotels',
    minX: -395,
    maxX: -160,
    minZ: -160,
    maxZ: 288,
    labelX: -275,
    labelZ: 55,
    spawnX: -256,
    spawnZ: 64,
    mapFill: '#c4c1ce',
    accent: '#ec4899',
  },
  {
    id: 'golden_palm_beach',
    name: 'Golden Palm Beach',
    shortName: 'Palm Beach',
    tagline: 'Pacific Coastline, Marina & Del Verano Pier',
    minX: -575,
    maxX: -395,
    minZ: -160,
    maxZ: 420,
    labelX: -492,
    labelZ: 185,
    spawnX: -448,
    spawnZ: 128,
    mapFill: '#e4d19f',
    accent: '#06b6d4',
  },
  {
    id: 'vinecrest_hills',
    name: 'Vinecrest Hills',
    shortName: 'Vinecrest',
    tagline: 'Wealthy Suburbs & Luxury Villas',
    minX: -415,
    maxX: -160,
    minZ: -390,
    maxZ: -160,
    labelX: -285,
    labelZ: -275,
    spawnX: -256,
    spawnZ: -256,
    mapFill: '#aebc9d',
    accent: '#84cc16',
  },
  {
    id: 'oakwood',
    name: 'Oakwood',
    shortName: 'Oakwood',
    tagline: 'Residential Mid-Rise & Central Park',
    minX: -160,
    maxX: 300,
    minZ: -390,
    maxZ: -160,
    labelX: 85,
    labelZ: -275,
    spawnX: 64,
    spawnZ: -256,
    mapFill: '#c7cbc2',
    accent: '#22c55e',
  },
  {
    id: 'eastside_industrial',
    name: 'Eastside Industrial',
    shortName: 'Industrial',
    tagline: 'Warehouses, Fuel Yards & Garages',
    minX: 392,
    maxX: 600,
    minZ: -375,
    maxZ: 165,
    labelX: 492,
    labelZ: -95,
    spawnX: 448,
    spawnZ: -64,
    mapFill: '#a3a8b0',
    accent: '#f97316',
  },
  {
    id: 'port_verano',
    name: 'Port Verano',
    shortName: 'Port Docks',
    tagline: 'Deep-Water Container Terminal & Cranes',
    minX: 392,
    maxX: 605,
    minZ: 165,
    maxZ: 540,
    labelX: 495,
    labelZ: 345,
    spawnX: 448,
    spawnZ: 320,
    mapFill: '#98a0ab',
    accent: '#0ea5e9',
  },
  {
    id: 'airport',
    name: "San Verano Int'l Airport",
    shortName: 'Airport',
    tagline: 'Runway 09L/27R, Hangars & ATC Tower',
    minX: -395,
    maxX: 305,
    minZ: 355,
    maxZ: 565,
    labelX: -45,
    labelZ: 452,
    spawnX: -64,
    spawnZ: 382,
    mapFill: '#8d949e',
    accent: '#38bdf8',
  },
  {
    id: 'bay_countryside',
    name: 'Bay County & Mt. Kronos',
    shortName: 'Countryside',
    tagline: 'Mirror Lake, Sierra Ridge & Kronos Tunnel',
    minX: -620,
    maxX: 620,
    minZ: -740,
    maxZ: -390,
    labelX: 115,
    labelZ: -555,
    spawnX: -64,
    spawnZ: -448,
    mapFill: '#88a375',
    accent: '#10b981',
  },
  {
    id: 'redrock_desert',
    name: 'Redrock Mojave Desert',
    shortName: 'Redrock Desert',
    tagline: 'Dunes, Sandstone Mesas & Oasis Airstrip',
    minX: 980,
    maxX: 8200,
    minZ: -2600,
    maxZ: 4200,
    labelX: 3900,
    labelZ: 850,
    spawnX: 1850,
    spawnZ: 0,
    mapFill: '#d2a26c',
    accent: '#f59e0b',
  },
  {
    id: 'sierra_mountains',
    name: 'Sierra Alpine Range',
    shortName: 'Sierra Mtns',
    tagline: 'High Alpine Peaks (460m) & Pine Passes',
    minX: -4600,
    maxX: 3800,
    minZ: -8600,
    maxZ: -740,
    labelX: -600,
    labelZ: -3800,
    spawnX: -320,
    spawnZ: -2250,
    mapFill: '#7f8f78',
    accent: '#22c55e',
  },
  {
    id: 'palm_atoll',
    name: 'Palm Atoll Island',
    shortName: 'Palm Atoll',
    tagline: 'Tropical Lagoon & Western Resort Island',
    minX: -4220,
    maxX: -2580,
    minZ: -1390,
    maxZ: -110,
    labelX: -3400,
    labelZ: -750,
    spawnX: -2860,
    spawnZ: -750,
    mapFill: '#e0cb93',
    accent: '#06b6d4',
  },
  {
    id: 'lighthouse_cay',
    name: 'Lighthouse Cay',
    tagline: 'Rocky Beacon Cape in South Pacific',
    shortName: 'Lighthouse Cay',
    minX: -2950,
    maxX: -1750,
    minZ: 2680,
    maxZ: 3720,
    labelX: -2350,
    labelZ: 3200,
    spawnX: -2060,
    spawnZ: 2980,
    mapFill: '#9fa8a3',
    accent: '#f97316',
  },
  {
    id: 'obsidian_isle',
    name: 'Obsidian Volcanic Isle',
    shortName: 'Obsidian Isle',
    tagline: 'Massive Outer Volcanic Peak (290m)',
    minX: -7850,
    maxX: -4950,
    minZ: 3000,
    maxZ: 5400,
    labelX: -6400,
    labelZ: 4200,
    spawnX: -5450,
    spawnZ: 4050,
    mapFill: '#6d7078',
    accent: '#ef4444',
  },
  {
    id: 'emerald_reef',
    name: 'Emerald Reef Island',
    shortName: 'Emerald Reef',
    tagline: 'Northern Tropical Highland Island',
    minX: 4580,
    maxX: 6620,
    minZ: -6220,
    maxZ: -4580,
    labelX: 5600,
    labelZ: -5400,
    spawnX: 5000,
    spawnZ: -5150,
    mapFill: '#78aa7d',
    accent: '#10b981',
  },
  {
    id: 'fort_bastion',
    name: 'Fort Bastion Island',
    shortName: 'Fort Bastion',
    tagline: 'Southern Offshore Naval Garrison',
    minX: 1340,
    maxX: 3060,
    minZ: 6120,
    maxZ: 7480,
    labelX: 2200,
    labelZ: 6800,
    spawnX: 2200,
    spawnZ: 6320,
    mapFill: '#9098a3',
    accent: '#3b82f6',
  },
];

export function getDistrictAt(x: number, z: number): DistrictZone {
  for (let i = 0; i < 9; i++) {
    const d = DISTRICTS[i];
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      return d;
    }
  }
  for (let i = 0; i < OUTER_ISLANDS.length; i++) {
    const isl = OUTER_ISLANDS[i];
    const nx = (x - isl.x) / isl.radiusX;
    const nz = (z - isl.z) / isl.radiusZ;
    if (nx * nx + nz * nz <= 1.05) {
      return DISTRICTS.find((d) => d.id === isl.id) ?? DISTRICTS[0];
    }
  }
  if (!isWaterAt(x, z)) {
    if (x > 920) {
      return DISTRICTS.find((d) => d.id === 'redrock_desert')!;
    }
    if (z < -720) {
      return DISTRICTS.find((d) => d.id === 'sierra_mountains')!;
    }
    return DISTRICTS[8];
  }
  return {
    id: 'golden_palm_beach',
    name: 'Pacific Ocean',
    shortName: 'Ocean',
    tagline: '24 km Open Coastal Waters & Shipping Lanes',
    minX: -WORLD_HALF_EXTENT,
    maxX: WORLD_HALF_EXTENT,
    minZ: -WORLD_HALF_EXTENT,
    maxZ: WORLD_HALF_EXTENT,
    labelX: -1800,
    labelZ: 900,
    spawnX: -448,
    spawnZ: 128,
    mapFill: '#1e4b73',
    accent: '#38bdf8',
  };
}

export interface MountainPeakSpec {
  name: string;
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  height: number;
  labelOffsetY?: number;
}

export const MOUNTAIN_PEAKS: MountainPeakSpec[] = [
  { name: 'Mount Kronos (142m)', x: -420, z: -560, radiusX: 175, radiusZ: 125, height: 142 },
  { name: 'Kronos Ridge', x: -255, z: -525, radiusX: 120, radiusZ: 92, height: 96 },
  { name: 'Eagle Peak (114m)', x: 225, z: -580, radiusX: 165, radiusZ: 115, height: 114 },
  { name: 'Redrock Mesa (86m)', x: 495, z: -525, radiusX: 125, radiusZ: 110, height: 86 },
  { name: 'Vinecrest Bluff', x: -515, z: -325, radiusX: 95, radiusZ: 105, height: 64 },
];

export const SIERRA_PEAKS: MountainPeakSpec[] = [
  { name: 'Mount Sentinel (460m)', x: -1650, z: -4200, radiusX: 1550, radiusZ: 1280, height: 460 },
  { name: 'Granite Crown (395m)', x: 1150, z: -3950, radiusX: 1450, radiusZ: 1180, height: 395 },
  { name: 'Glacier Ridge (340m)', x: -280, z: -6100, radiusX: 1750, radiusZ: 1250, height: 340 },
  { name: 'Timberline Peak (265m)', x: -2850, z: -2650, radiusX: 1120, radiusZ: 980, height: 265 },
  { name: 'Northwind Summit (310m)', x: 2450, z: -2500, radiusX: 1220, radiusZ: 1050, height: 310 },
];

export interface BridgeSpec {
  name: string;
  x: number;
  z: number;
  length: number;
  width: number;
  style: 'suspension' | 'arch' | 'causeway';
}

/** Verano River runs down X = 348 (width ~52m, spanning X in [322, 374]) from Mirror Lake to East Harbor Bay */
export const VERANO_RIVER_X = 348;
export const VERANO_RIVER_WIDTH = 52;

export const RIVER_BRIDGES: BridgeSpec[] = [
  { name: 'Sierra Viaduct Bridge', x: VERANO_RIVER_X, z: -448, length: 92, width: 22, style: 'arch' },
  { name: 'North Verano Bridge', x: VERANO_RIVER_X, z: -256, length: 92, width: 20, style: 'arch' },
  { name: 'Central Bay Suspension Bridge', x: VERANO_RIVER_X, z: 0, length: 96, width: 22, style: 'suspension' },
  { name: 'Harbor Parkway Bridge', x: VERANO_RIVER_X, z: 256, length: 92, width: 20, style: 'arch' },
  { name: 'Port Verano Causeway', x: VERANO_RIVER_X, z: 352, length: 92, width: 22, style: 'causeway' },
  // Great Trans-Bay Causeway linking Eastside San Verano directly to Redrock Mojave Desert!
  { name: 'Redrock Desert Causeway', x: 840, z: 0, length: 560, width: 24, style: 'causeway' },
];

export interface TunnelSpec {
  name: string;
  startX: number;
  endX: number;
  z: number;
  width: number;
  height: number;
}

export const KRONOS_TUNNEL: TunnelSpec = {
  name: 'Kronos Mountain Tunnel',
  startX: -335,
  endX: -185,
  z: -448,
  width: 22,
  height: 11,
};

export const MIRROR_LAKE = {
  name: 'Mirror Lake',
  x: -55,
  z: -515,
  radiusX: 112,
  radiusZ: 56,
};

export const MIRROR_LAKE_DOCK = {
  x: -55,
  minZ: -468,
  maxZ: -442,
  halfWidth: 5.5,
  deckY: 0.45,
};

export const DEL_VERANO_PIER = {
  name: 'Del Verano Pier',
  startX: -520,
  endX: -625,
  z: 128,
  width: 18,
  deckY: 1.225,
};

export const MARINA_JETTY = {
  startX: -545,
  endX: -632,
  z: 42,
  width: 7,
  deckY: 0.65,
};

export const AIRPORT_SPEC = {
  name: "San Verano Int'l Airport",
  code: 'SVIA',
  runwayZ: 488,
  runwayMinX: -340,
  runwayMaxX: 250,
  runwayWidth: 42,
  taxiwayZ: 432,
  terminalX: -64,
  terminalZ: 392,
  towerX: 145,
  towerZ: 405,
};

export interface StreetLabelSpec {
  name: string;
  x: number;
  z: number;
  angleDeg: number;
  tier: 'highway' | 'avenue' | 'rural';
  shield?: string;
}

export const STREET_LABELS: StreetLabelSpec[] = [
  { name: 'Sierra Mountain Hwy', x: 80, z: -448, angleDeg: 0, tier: 'highway', shield: 'I-95' },
  { name: 'Oceanic Coastal Hwy', x: -448, z: -45, angleDeg: -90, tier: 'highway', shield: 'I-95' },
  { name: 'Portside Expressway', x: 448, z: 60, angleDeg: -90, tier: 'highway', shield: 'I-95' },
  { name: 'Runway Expressway', x: -45, z: 352, angleDeg: 0, tier: 'highway', shield: 'I-95' },
  { name: 'Liberty Blvd', x: -120, z: 0, angleDeg: 0, tier: 'highway', shield: 'I-10' },
  { name: 'Redrock Causeway', x: 840, z: -18, angleDeg: 0, tier: 'highway', shield: 'I-10' },
  { name: 'Mojave Interstate', x: 2600, z: 0, angleDeg: 0, tier: 'highway', shield: 'I-10' },
  { name: 'Sierra Pass Hwy', x: -320, z: -2200, angleDeg: -90, tier: 'highway', shield: 'US-1' },
  { name: 'Central Bay Bridge', x: 348, z: -18, angleDeg: 0, tier: 'highway' },
  { name: 'Verano Pkwy', x: 0, z: -192, angleDeg: -90, tier: 'highway', shield: 'US-1' },
  { name: 'Vinecrest Dr', x: -245, z: -256, angleDeg: 0, tier: 'avenue' },
  { name: 'Oakwood Ave', x: 145, z: -256, angleDeg: 0, tier: 'avenue' },
  { name: 'Sunset Strip', x: -240, z: 128, angleDeg: 0, tier: 'avenue' },
  { name: 'Commerce St', x: -128, z: 175, angleDeg: -90, tier: 'avenue' },
  { name: 'Civic Ave', x: 128, z: 175, angleDeg: -90, tier: 'avenue' },
  { name: 'Riverside Dr', x: 256, z: -80, angleDeg: -90, tier: 'avenue' },
  { name: 'Bayfront Pkwy', x: 96, z: 256, angleDeg: 0, tier: 'avenue' },
  { name: 'Kronos Tunnel', x: -260, z: -468, angleDeg: 0, tier: 'rural' },
];

export type PoiCategory =
  | 'police'
  | 'hospital'
  | 'bank'
  | 'gas'
  | 'spray'
  | 'ammo'
  | 'mall'
  | 'stadium'
  | 'hotel'
  | 'fire'
  | 'cinema'
  | 'garage'
  | 'airport'
  | 'port'
  | 'pier'
  | 'park'
  | 'helipad'
  | 'tank'
  | 'marina'
  | 'island'
  | 'desert'
  | 'mountain';

export interface MapPoiSpec {
  id: string;
  name: string;
  category: PoiCategory;
  symbol: string;
  color: string;
  x: number;
  z: number;
  district: DistrictId;
}

export const MAP_POIS: MapPoiSpec[] = [
  { id: 'bank', name: 'Central City Bank', category: 'bank', symbol: '$', color: '#eab308', x: 32, z: -96, district: 'downtown' },
  { id: 'police_hq', name: 'San Verano Police HQ', category: 'police', symbol: 'P', color: '#3b82f6', x: 32, z: 32, district: 'downtown' },
  { id: 'hospital_main', name: 'All Saints Hospital', category: 'hospital', symbol: '+', color: '#ef4444', x: -32, z: 32, district: 'downtown' },
  { id: 'cinema', name: 'Plaza Cinema', category: 'cinema', symbol: 'C', color: '#a855f7', x: 96, z: 32, district: 'downtown' },
  { id: 'fire_hq', name: 'Fire Station #1', category: 'fire', symbol: 'F', color: '#f97316', x: 96, z: -32, district: 'downtown' },
  { id: 'ammo_downtown', name: 'Ammu-Nation', category: 'ammo', symbol: 'A', color: '#f43f5e', x: 16, z: -24, district: 'downtown' },
  { id: 'paynspray_main', name: "Pay 'n' Spray", category: 'spray', symbol: 'S', color: '#10b981', x: -16, z: 96, district: 'downtown' },
  { id: 'gas_downtown', name: 'Ron Gas Station', category: 'gas', symbol: 'G', color: '#fb923c', x: -32, z: 96, district: 'downtown' },
  { id: 'mall', name: 'Grand Verano Mall', category: 'mall', symbol: 'M', color: '#ec4899', x: 96, z: 96, district: 'downtown' },
  { id: 'hotel', name: 'Vice Grand Hotel', category: 'hotel', symbol: 'V', color: '#d946ef', x: -96, z: 32, district: 'neon_strip' },
  { id: 'stadium', name: 'Metropolis Arena', category: 'stadium', symbol: '★', color: '#f59e0b', x: -224, z: 160, district: 'neon_strip' },
  { id: 'pier', name: 'Del Verano Pier', category: 'pier', symbol: '⚓', color: '#06b6d4', x: -575, z: 128, district: 'golden_palm_beach' },
  { id: 'marina', name: 'Pacific Boat Marina', category: 'marina', symbol: '⛵', color: '#0ea5e9', x: -620, z: 42, district: 'golden_palm_beach' },
  { id: 'beach_garage', name: 'Pacific Customs Garage', category: 'garage', symbol: 'W', color: '#14b8a6', x: -416, z: 64, district: 'golden_palm_beach' },
  { id: 'central_park', name: 'Oakwood Central Park', category: 'park', symbol: '♣', color: '#22c55e', x: 96, z: -224, district: 'oakwood' },
  { id: 'police_north', name: 'Northside Precinct', category: 'police', symbol: 'P', color: '#3b82f6', x: 160, z: -288, district: 'oakwood' },
  { id: 'hospital_north', name: 'Vinecrest Medical', category: 'hospital', symbol: '+', color: '#ef4444', x: -224, z: -288, district: 'vinecrest_hills' },
  { id: 'ind_garage', name: 'Eastside Mod Garage', category: 'garage', symbol: 'W', color: '#14b8a6', x: 480, z: 32, district: 'eastside_industrial' },
  { id: 'ind_gas', name: 'Fuel Refinery Depot', category: 'gas', symbol: 'G', color: '#fb923c', x: 480, z: -96, district: 'eastside_industrial' },
  { id: 'port_terminal', name: 'Port Verano Docks', category: 'port', symbol: '⚓', color: '#0ea5e9', x: 515, z: 310, district: 'port_verano' },
  { id: 'airport_term', name: 'SVIA Terminal', category: 'airport', symbol: '✈', color: '#38bdf8', x: -64, z: 392, district: 'airport' },
  { id: 'airport_tower', name: 'ATC Control Tower', category: 'airport', symbol: '✈', color: '#38bdf8', x: 145, z: 405, district: 'airport' },
  { id: 'sierra_gas', name: 'Sierra Truck Stop', category: 'gas', symbol: 'G', color: '#fb923c', x: 192, z: -415, district: 'bay_countryside' },
  { id: 'heli_downtown', name: 'Downtown Helipad', category: 'helipad', symbol: 'H', color: '#10b981', x: 32, z: -32, district: 'downtown' },
  { id: 'heli_airport', name: 'Airport Helipad', category: 'helipad', symbol: 'H', color: '#10b981', x: -250, z: 412, district: 'airport' },
  { id: 'heli_port', name: 'Coastguard Helipad', category: 'helipad', symbol: 'H', color: '#10b981', x: 492, z: 455, district: 'port_verano' },
  { id: 'tank_downtown', name: 'Downtown Tank Yard', category: 'tank', symbol: 'T', color: '#f59e0b', x: -32, z: -32, district: 'downtown' },
  { id: 'tank_industrial', name: 'Eastside Armor Depot', category: 'tank', symbol: 'T', color: '#f59e0b', x: 480, z: -224, district: 'eastside_industrial' },
  { id: 'tank_country', name: 'Kronos Base Depot', category: 'tank', symbol: 'T', color: '#f59e0b', x: -160, z: -384, district: 'bay_countryside' },
  // 24 km Outer Regional Landmarks
  { id: 'desert_oasis', name: 'Redrock Oasis & Airstrip', category: 'desert', symbol: '☀', color: '#f59e0b', x: 2450, z: 0, district: 'redrock_desert' },
  { id: 'desert_mesa', name: 'Redrock Citadel Mesa', category: 'mountain', symbol: '▲', color: '#d97706', x: 3400, z: 220, district: 'redrock_desert' },
  { id: 'sierra_pass', name: 'Sierra Alpine Pass', category: 'mountain', symbol: '▲', color: '#e2e8f0', x: -1650, z: -4200, district: 'sierra_mountains' },
  { id: 'isl_palm', name: 'Palm Atoll Resort', category: 'island', symbol: 'I', color: '#06b6d4', x: -3400, z: -750, district: 'palm_atoll' },
  { id: 'isl_lighthouse', name: 'Lighthouse Cay Beacon', category: 'island', symbol: 'L', color: '#f97316', x: -2350, z: 3200, district: 'lighthouse_cay' },
  { id: 'isl_obsidian', name: 'Obsidian Volcano Peak', category: 'island', symbol: 'V', color: '#ef4444', x: -6400, z: 4200, district: 'obsidian_isle' },
  { id: 'isl_emerald', name: 'Emerald Reef Island', category: 'island', symbol: 'E', color: '#10b981', x: 5600, z: -5400, district: 'emerald_reef' },
  { id: 'isl_fort', name: 'Fort Bastion Naval Base', category: 'island', symbol: 'B', color: '#3b82f6', x: 2200, z: 6800, district: 'fort_bastion' },
];

/** Main San Verano city island coastline polygon in world (X, Z) coordinates */
export const MAIN_ISLAND_OUTLINE: Array<[number, number]> = [
  [-610, -705],
  [615, -705],
  [625, -420],
  [602, -260],
  [595, 120],
  [608, 360],
  [592, 535],
  [410, 545],
  [378, 495],
  [378, 365],
  [318, 365],
  [315, 558],
  [265, 575],
  [-385, 575],
  [-425, 515],
  [-455, 425],
  [-555, 390],
  [-572, 220],
  [-562, 20],
  [-578, -170],
  [-595, -365],
];

/** Massive Eastern Redrock Mojave Desert Peninsula (~7.2 km × 6.8 km) */
export const DESERT_MAINLAND_OUTLINE: Array<[number, number]> = [
  [1090, -1450],
  [2450, -2450],
  [5600, -2300],
  [7850, -650],
  [8250, 1450],
  [6850, 3250],
  [3900, 3850],
  [1650, 2900],
  [1080, 950],
  [1060, -220],
];

/** Massive Northern Sierra Alpine Range Peninsula (~8.4 km × 7.6 km) */
export const SIERRA_MAINLAND_OUTLINE: Array<[number, number]> = [
  [-4200, -1950],
  [-4650, -4900],
  [-2400, -7850],
  [1250, -8250],
  [3650, -5900],
  [3450, -2100],
  [1600, -1100],
  [615, -695],
  [-610, -695],
  [-1800, -1250],
];

/** Golden Palm Beach sand band along the western coastline */
export const GOLDEN_BEACH_POLY: Array<[number, number]> = [
  [-568, -145],
  [-468, -145],
  [-462, 120],
  [-458, 385],
  [-555, 395],
  [-572, 220],
  [-562, 20],
];

/** Verano River centerline points from Mirror Lake to East Harbor Bay */
export const VERANO_RIVER_PATH: Array<[number, number]> = [
  [35, -510],
  [145, -495],
  [275, -478],
  [348, -448],
  [348, -256],
  [348, 0],
  [348, 256],
  [348, 390],
  [352, 560],
];

export const URBAN_AVENUES_X = [-384, -320, -256, -192, -128, -64, 0, 64, 128, 192, 256];
export const URBAN_AVENUES_Z = [-320, -256, -192, -128, -64, 0, 64, 128, 192, 256];
export const RING_HIGHWAY_WEST_X = -448;
export const RING_HIGHWAY_EAST_X = 448;
export const RING_HIGHWAY_NORTH_Z = -448;
export const RING_HIGHWAY_SOUTH_Z = 352;

// ── SINGLE-SOURCE-OF-TRUTH GEOGRAPHY & PHYSICS HELPERS ───────────────────────

function isPointInPolygon(x: number, z: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Shared continuous multi-biome heightfield across the full 24 km × 24 km world */
export function sampleTerrainHeight(wx: number, wz: number): number {
  let h = 0;

  // 1. Check all 5 Outer Ocean Islands first (organic beaches + hills/volcano peak)
  for (let i = 0; i < OUTER_ISLANDS.length; i++) {
    const isl = OUTER_ISLANDS[i];
    const dx = (wx - isl.x) / isl.radiusX;
    const dz = (wz - isl.z) / isl.radiusZ;
    const r = Math.hypot(dx, dz);
    if (r < 1.05) {
      const coast = Math.max(0, 1 - r / 1.0);
      const u = (wx + 12000) / 24000;
      const v = (wz + 12000) / 24000;
      const ridge = tileFbm(u * 2.5, v * 2.5, 16, 3, 149 + i * 31);
      const body = coast * coast * (3 - 2 * coast);
      const baseShelf = Math.min(1, coast * 5.0) * 1.4;
      const peak = Math.pow(coast, isl.style === 'volcanic' ? 1.7 : 1.35) * isl.peakHeight * (0.65 + ridge * 0.55);
      h = Math.max(h, baseShelf + peak * body);
    }
  }

  // 2. Redrock Mojave Desert dunes & flat-topped sandstone mesas (east peninsula)
  if (wx > 1020 && wx < 8400 && wz > -2650 && wz < 4050) {
    const u = (wx + 12000) / 24000;
    const v = (wz + 12000) / 24000;
    const dune = tileFbm(u * 3.0, v * 3.0, 16, 3, 419);
    const edgeFade = Math.min(1, (wx - 1020) / 240);
    let dh = Math.max(0.2, dune * 22 * edgeFade);
    // Keep Mojave Interstate & Oasis Airstrip flat for driving/landing!
    const hwyDist = Math.abs(wz);
    if (wx < 4800 && hwyDist < 120) {
      const flatT = Math.max(0, (hwyDist - 35) / 85);
      dh *= flatT * flatT;
    }
    for (let i = 0; i < DESERT_MESAS.length; i++) {
      const m = DESERT_MESAS[i];
      const dx = (wx - m.x) / m.radiusX;
      const dz = (wz - m.z) / m.radiusZ;
      const r = Math.hypot(dx, dz);
      if (r < 1.15) {
        // Steep sandstone cliffs + flat plateau top!
        const cliff = Math.max(0, Math.min(1, (1.12 - r) / 0.42));
        const plateau = cliff * cliff * (3 - 2 * cliff);
        dh = Math.max(dh, m.height * plateau);
      }
    }
    h = Math.max(h, dh);
  }

  // 3. Northern Sierra Alpine Range (giant peaks up to 460m!)
  if (wz < -680) {
    const u = (wx + 12000) / 24000;
    const v = (wz + 12000) / 24000;
    const northFade = Math.min(1, (-680 - wz) / 260);
    const alpineNoise = 1 - Math.abs(tileFbm(u * 2.4, v * 2.4, 16, 4, 271) * 2 - 1);
    let sh = Math.max(0, (alpineNoise - 0.18) * 95 * northFade);
    for (let i = 0; i < SIERRA_PEAKS.length; i++) {
      const pk = SIERRA_PEAKS[i];
      const dx = (wx - pk.x) / pk.radiusX;
      const dz = (wz - pk.z) / pk.radiusZ;
      const r2 = dx * dx + dz * dz;
      if (r2 < 1.2) {
        const f = Math.max(0, 1 - r2 / 1.2);
        const s = f * f * (3 - 2 * f);
        sh = Math.max(sh, pk.height * s * (0.68 + alpineNoise * 0.45));
      }
    }
    // Keep Sierra Pass highway corridor drivable
    const passDist = Math.abs(wx + 320);
    if (wz > -3200 && passDist < 90) {
      const t = Math.max(0, (passDist - 24) / 66);
      sh *= t * t;
    }
    h = Math.max(h, sh);
  }

  // 4. Local San Verano Mount Kronos / Eagle Peak / foothills (exact 1:1 preservation inside city)
  if (wz <= -355 && wz > -760 && Math.abs(wx) < 650) {
    let ch = 0;
    for (let i = 0; i < MOUNTAIN_PEAKS.length; i++) {
      const peak = MOUNTAIN_PEAKS[i];
      const dx = (wx - peak.x) / (peak.radiusX * 1.18);
      const dz = (wz - peak.z) / (peak.radiusZ * 1.18);
      const r2 = dx * dx + dz * dz;
      if (r2 < 1.35) {
        const falloff = Math.max(0, 1 - r2 / 1.35);
        const smooth = falloff * falloff * (3 - 2 * falloff);
        const u = (wx + 800) / 1600;
        const v = (wz + 800) / 1600;
        const n1 = 1 - Math.abs(tileFbm(u, v, 8, 4, 73) * 2 - 1);
        const n2 = tileFbm(u * 2.1, v * 2.1, 16, 3, 199);
        const ridge = 0.62 + n1 * 0.44 + (n2 - 0.5) * 0.24;
        ch = Math.max(ch, peak.height * smooth * ridge);
      }
    }

    if (wz < -370 && Math.abs(wx) < 570) {
      const northFade = Math.min(1, (-370 - wz) / 90);
      const edgeFade = Math.max(0, 1 - Math.max(0, (Math.abs(wx) - 470) / 120));
      const hillNoise = tileFbm((wx + 720) / 1440, (wz + 720) / 1440, 6, 3, 313);
      const foothills = Math.max(0, hillNoise - 0.44) * 32 * northFade * edgeFade;
      ch = Math.max(ch, foothills);
    }

    const ldx = (wx - MIRROR_LAKE.x) / (MIRROR_LAKE.radiusX + 46);
    const ldz = (wz - MIRROR_LAKE.z) / (MIRROR_LAKE.radiusZ + 42);
    const lakeR = Math.hypot(ldx, ldz);
    if (lakeR < 1.0) {
      const blend = Math.max(0, (lakeR - 0.62) / 0.38);
      ch *= blend * blend;
    }

    const riverDist = Math.abs(wx - VERANO_RIVER_X);
    if (riverDist < 62) {
      const blend = Math.max(0, (riverDist - 34) / 28);
      ch *= blend * blend;
    }

    const inTunnelX = wx > KRONOS_TUNNEL.startX + 10 && wx < KRONOS_TUNNEL.endX - 10;
    const hwyDist = Math.abs(wz - RING_HIGHWAY_NORTH_Z);
    if (!inTunnelX && hwyDist < 34) {
      const blend = Math.max(0, (hwyDist - 18) / 16);
      ch *= blend * blend;
    }
    if (inTunnelX && hwyDist < 24) {
      const tEdge = Math.min(
        (wx - (KRONOS_TUNNEL.startX + 10)) / 24,
        (KRONOS_TUNNEL.endX - 10 - wx) / 24,
        1
      );
      const archSpan = Math.max(0, 1 - hwyDist / 24);
      const minOverburden = KRONOS_TUNNEL.height + 4.5 + archSpan * 24 * tEdge;
      ch = Math.max(ch, minOverburden);
    }

    if (wz > -395) {
      const t = Math.max(0, (-355 - wz) / 40);
      ch *= t * t * (3 - 2 * t);
    }
    h = Math.max(h, ch);
  }

  return h;
}

/** True if (x, z) lies inside open ocean, Verano River, tributary, or Mirror Lake (ignoring bridges/piers) */
export function isWaterAt(x: number, z: number): boolean {
  // Mirror Lake oval
  const ldx = (x - MIRROR_LAKE.x) / (MIRROR_LAKE.radiusX - 4);
  const ldz = (z - MIRROR_LAKE.z) / (MIRROR_LAKE.radiusZ - 4);
  if (ldx * ldx + ldz * ldz < 1.0) return true;

  // Verano River north-south channel (X in [322, 374])
  if (x > VERANO_RIVER_X - VERANO_RIVER_WIDTH * 0.5 && x < VERANO_RIVER_X + VERANO_RIVER_WIDTH * 0.5 && z > -480 && z < 565) {
    return true;
  }

  // Northern tributary connecting Mirror Lake to Verano River
  if (x > 25 && x < 355 && z > -535 && z < -462) {
    const t = (x - 35) / 313;
    const riverZ = -510 + t * 62;
    if (Math.abs(z - riverZ) < 18) return true;
  }

  // Outer Ocean Islands
  for (let i = 0; i < OUTER_ISLANDS.length; i++) {
    const isl = OUTER_ISLANDS[i];
    const nx = (x - isl.x) / isl.radiusX;
    const nz = (z - isl.z) / isl.radiusZ;
    if (nx * nx + nz * nz < 0.96) return false;
  }

  // Main San Verano island, Redrock Desert peninsula, or Northern Sierra Range
  if (isPointInPolygon(x, z, MAIN_ISLAND_OUTLINE)) return false;
  if (isPointInPolygon(x, z, DESERT_MAINLAND_OUTLINE)) return false;
  if (isPointInPolygon(x, z, SIERRA_MAINLAND_OUTLINE)) return false;

  return true;
}

export function getBiomeAt(x: number, z: number): BiomeId {
  if (isWaterAt(x, z)) return 'ocean';
  for (let i = 0; i < OUTER_ISLANDS.length; i++) {
    const isl = OUTER_ISLANDS[i];
    const nx = (x - isl.x) / isl.radiusX;
    const nz = (z - isl.z) / isl.radiusZ;
    if (nx * nx + nz * nz < 1.0) return 'island';
  }
  if (x > 980) return 'desert';
  if (z < -690) return 'mountains';
  if (x < -460 && z > -160 && z < 420) return 'beach';
  if (z < -360) return 'countryside';
  return 'urban';
}

/** Returns solid walkable bridge / pier / dock deck height if standing over water, otherwise null */
export function getWalkableDeckHeight(x: number, z: number): number | null {
  for (let i = 0; i < RIVER_BRIDGES.length; i++) {
    const br = RIVER_BRIDGES[i];
    if (Math.abs(x - br.x) <= br.length * 0.5 && Math.abs(z - br.z) <= br.width * 0.5 + 1.0) {
      return 0.24;
    }
  }
  if (
    x >= DEL_VERANO_PIER.endX &&
    x <= DEL_VERANO_PIER.startX &&
    Math.abs(z - DEL_VERANO_PIER.z) <= DEL_VERANO_PIER.width * 0.5
  ) {
    return DEL_VERANO_PIER.deckY;
  }
  if (
    x >= MARINA_JETTY.endX &&
    x <= MARINA_JETTY.startX &&
    Math.abs(z - MARINA_JETTY.z) <= MARINA_JETTY.width * 0.5
  ) {
    return MARINA_JETTY.deckY;
  }
  if (
    Math.abs(x - MIRROR_LAKE_DOCK.x) <= MIRROR_LAKE_DOCK.halfWidth &&
    z >= MIRROR_LAKE_DOCK.minZ &&
    z <= MIRROR_LAKE_DOCK.maxZ
  ) {
    return MIRROR_LAKE_DOCK.deckY;
  }
  return null;
}

export interface SurfaceInfo {
  groundY: number;
  waterY: number;
  isWater: boolean;
  onDeck: boolean;
}

/** Authoritative surface height & water state for physics, swimming, boating, cars, NPCs, and explosions */
export function getSurfaceInfo(x: number, z: number): SurfaceInfo {
  const deckY = getWalkableDeckHeight(x, z);
  if (deckY !== null) {
    return { groundY: deckY, waterY: WATER_LEVEL_OCEAN, isWater: false, onDeck: true };
  }

  const water = isWaterAt(x, z);
  if (water) {
    const ldx = (x - MIRROR_LAKE.x) / MIRROR_LAKE.radiusX;
    const ldz = (z - MIRROR_LAKE.z) / MIRROR_LAKE.radiusZ;
    const waterY =
      ldx * ldx + ldz * ldz < 1.0
        ? WATER_LEVEL_LAKE
        : x > 315 && x < 380 && z > -490 && z < 555
          ? WATER_LEVEL_RIVER
          : WATER_LEVEL_OCEAN;
    return { groundY: waterY - 4.5, waterY, isWater: true, onDeck: false };
  }

  // Inside Kronos Mountain Tunnel bore, driving floor stays flat at highway elevation!
  const inTunnel =
    x > KRONOS_TUNNEL.startX &&
    x < KRONOS_TUNNEL.endX &&
    Math.abs(z - KRONOS_TUNNEL.z) < KRONOS_TUNNEL.width * 0.52;
  if (inTunnel) {
    return { groundY: 0.08, waterY: WATER_LEVEL_OCEAN, isWater: false, onDeck: false };
  }

  const terrainH = sampleTerrainHeight(x, z);
  const onPlaza = x * x + z * z < 8.8 * 8.8;
  const baseY = onPlaza ? 0.28 : 0.04;
  return {
    groundY: Math.max(baseY, terrainH),
    waterY: WATER_LEVEL_OCEAN,
    isWater: false,
    onDeck: false,
  };
}

/** Finds nearest safe dry point if someone teleports or disembarks near water */
export function findNearestDryPoint(x: number, z: number): { x: number; z: number } {
  const s0 = getSurfaceInfo(x, z);
  if (!s0.isWater) return { x, z };
  for (let r = 8; r <= 240; r += 12) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const nx = x + Math.cos(a) * r;
      const nz = z + Math.sin(a) * r;
      if (!getSurfaceInfo(nx, nz).isWater) {
        return { x: nx, z: nz };
      }
    }
  }
  return { x: 0, z: 0 };
}
