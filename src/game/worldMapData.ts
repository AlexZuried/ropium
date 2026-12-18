/**
 * Single Source of Truth for ROPIUM's GTA-scale Open World:
 * "San Verano & Bay County" (1,440m × 1,440m, X/Z in [-720, +720]).
 *
 * Shared by the 3D world builder (`city.ts`), physics bounds (`physics.ts`),
 * and the top-down GTA cartographic atlas & circular radar (`Minimap.tsx`).
 */

export const WORLD_HALF_EXTENT = 720;

export type DistrictId =
  | 'downtown'
  | 'neon_strip'
  | 'golden_palm_beach'
  | 'vinecrest_hills'
  | 'oakwood'
  | 'eastside_industrial'
  | 'port_verano'
  | 'airport'
  | 'bay_countryside';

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
    tagline: 'Pacific Coastline & Del Verano Pier',
    minX: -565,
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
    tagline: 'Wealthy Suburbs & Estates',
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
    tagline: 'Residential Townhouses & Central Park',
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
    maxX: 590,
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
    maxX: 595,
    minZ: 165,
    maxZ: 530,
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
    minZ: -690,
    maxZ: -390,
    labelX: 115,
    labelZ: -555,
    spawnX: -64,
    spawnZ: -448,
    mapFill: '#88a375',
    accent: '#10b981',
  },
];

export function getDistrictAt(x: number, z: number): DistrictZone {
  for (const d of DISTRICTS) {
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      return d;
    }
  }
  if (x < -540 || z > 555 || x > 585) {
    return {
      id: 'golden_palm_beach',
      name: 'Pacific Ocean',
      shortName: 'Ocean',
      tagline: 'Coastal Waters',
      minX: -720,
      maxX: 720,
      minZ: -720,
      maxZ: 720,
      labelX: -640,
      labelZ: 0,
      spawnX: -448,
      spawnZ: 128,
      mapFill: '#1e4b73',
      accent: '#38bdf8',
    };
  }
  return DISTRICTS[DISTRICTS.length - 1];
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

export const DEL_VERANO_PIER = {
  name: 'Del Verano Pier',
  startX: -520,
  endX: -625,
  z: 128,
  width: 18,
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
  // Interstate Ring Highways (I-95)
  { name: 'Sierra Mountain Hwy', x: 80, z: -448, angleDeg: 0, tier: 'highway', shield: 'I-95' },
  { name: 'Oceanic Coastal Hwy', x: -448, z: -45, angleDeg: -90, tier: 'highway', shield: 'I-95' },
  { name: 'Portside Expressway', x: 448, z: 60, angleDeg: -90, tier: 'highway', shield: 'I-95' },
  { name: 'Runway Expressway', x: -45, z: 352, angleDeg: 0, tier: 'highway', shield: 'I-95' },
  // Crosstown Expressways (I-10 / US-1)
  { name: 'Liberty Blvd', x: -120, z: 0, angleDeg: 0, tier: 'highway', shield: 'I-10' },
  { name: 'Central Bay Bridge', x: 348, z: -18, angleDeg: 0, tier: 'highway' },
  { name: 'Verano Pkwy', x: 0, z: -192, angleDeg: -90, tier: 'highway', shield: 'US-1' },
  // Named Urban Avenues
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
  | 'tank';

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
  // Core Downtown San Verano Landmarks
  { id: 'bank', name: 'Central City Bank', category: 'bank', symbol: '$', color: '#eab308', x: 32, z: -96, district: 'downtown' },
  { id: 'police_hq', name: 'San Verano Police HQ', category: 'police', symbol: 'P', color: '#3b82f6', x: 32, z: 32, district: 'downtown' },
  { id: 'hospital_main', name: 'All Saints Hospital', category: 'hospital', symbol: '+', color: '#ef4444', x: -32, z: 32, district: 'downtown' },
  { id: 'cinema', name: 'Plaza Cinema', category: 'cinema', symbol: 'C', color: '#a855f7', x: 96, z: 32, district: 'downtown' },
  { id: 'fire_hq', name: 'Fire Station #1', category: 'fire', symbol: 'F', color: '#f97316', x: 96, z: -32, district: 'downtown' },
  { id: 'ammo_downtown', name: 'Ammu-Nation', category: 'ammo', symbol: 'A', color: '#f43f5e', x: 16, z: -24, district: 'downtown' },
  { id: 'paynspray_main', name: "Pay 'n' Spray", category: 'spray', symbol: 'S', color: '#10b981', x: -16, z: 96, district: 'downtown' },
  { id: 'gas_downtown', name: 'Ron Gas Station', category: 'gas', symbol: 'G', color: '#fb923c', x: -32, z: 96, district: 'downtown' },
  { id: 'mall', name: 'Grand Verano Mall', category: 'mall', symbol: 'M', color: '#ec4899', x: 96, z: 96, district: 'downtown' },

  // Neon Strip & Golden Palm Beach
  { id: 'hotel', name: 'Vice Grand Hotel', category: 'hotel', symbol: 'V', color: '#d946ef', x: -96, z: 32, district: 'neon_strip' },
  { id: 'stadium', name: 'Metropolis Arena', category: 'stadium', symbol: '★', color: '#f59e0b', x: -224, z: 160, district: 'neon_strip' },
  { id: 'pier', name: 'Del Verano Pier', category: 'pier', symbol: '⚓', color: '#06b6d4', x: -575, z: 128, district: 'golden_palm_beach' },
  { id: 'beach_garage', name: 'Pacific Customs Garage', category: 'garage', symbol: 'W', color: '#14b8a6', x: -416, z: 64, district: 'golden_palm_beach' },

  // Oakwood & Vinecrest Hills
  { id: 'central_park', name: 'Oakwood Central Park', category: 'park', symbol: '♣', color: '#22c55e', x: 96, z: -224, district: 'oakwood' },
  { id: 'police_north', name: 'Northside Precinct', category: 'police', symbol: 'P', color: '#3b82f6', x: 160, z: -288, district: 'oakwood' },
  { id: 'hospital_north', name: 'Vinecrest Medical', category: 'hospital', symbol: '+', color: '#ef4444', x: -224, z: -288, district: 'vinecrest_hills' },

  // Eastside Industrial & Port Verano
  { id: 'ind_garage', name: 'Eastside Mod Garage', category: 'garage', symbol: 'W', color: '#14b8a6', x: 480, z: 32, district: 'eastside_industrial' },
  { id: 'ind_gas', name: 'Fuel Refinery Depot', category: 'gas', symbol: 'G', color: '#fb923c', x: 480, z: -96, district: 'eastside_industrial' },
  { id: 'port_terminal', name: 'Port Verano Docks', category: 'port', symbol: '⚓', color: '#0ea5e9', x: 515, z: 310, district: 'port_verano' },

  // San Verano International Airport
  { id: 'airport_term', name: 'SVIA Terminal', category: 'airport', symbol: '✈', color: '#38bdf8', x: -64, z: 392, district: 'airport' },
  { id: 'airport_tower', name: 'ATC Control Tower', category: 'airport', symbol: '✈', color: '#38bdf8', x: 145, z: 405, district: 'airport' },

  // Bay County Countryside
  { id: 'sierra_gas', name: 'Sierra Truck Stop', category: 'gas', symbol: 'G', color: '#fb923c', x: 192, z: -415, district: 'bay_countryside' },

  // Tactical Vehicle Hubs (Helipads & Tank Depots)
  { id: 'heli_downtown', name: 'Downtown Helipad', category: 'helipad', symbol: 'H', color: '#10b981', x: 32, z: -32, district: 'downtown' },
  { id: 'heli_airport', name: 'Airport Helipad', category: 'helipad', symbol: 'H', color: '#10b981', x: -250, z: 412, district: 'airport' },
  { id: 'heli_port', name: 'Coastguard Helipad', category: 'helipad', symbol: 'H', color: '#10b981', x: 492, z: 455, district: 'port_verano' },
  { id: 'tank_downtown', name: 'Downtown Tank Yard', category: 'tank', symbol: 'T', color: '#f59e0b', x: -32, z: -32, district: 'downtown' },
  { id: 'tank_industrial', name: 'Eastside Armor Depot', category: 'tank', symbol: 'T', color: '#f59e0b', x: 480, z: -224, district: 'eastside_industrial' },
  { id: 'tank_country', name: 'Kronos Base Depot', category: 'tank', symbol: 'T', color: '#f59e0b', x: -160, z: -384, district: 'bay_countryside' },
];

/** Main island coastline polygon in world (X, Z) coordinates for both 3D terrain and crisp cartographic rendering */
export const MAIN_ISLAND_OUTLINE: Array<[number, number]> = [
  [-610, -685],
  [615, -685],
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

/** Urban street grid coordinates inside the main West-of-River city landmass */
export const URBAN_AVENUES_X = [-384, -320, -256, -192, -128, -64, 0, 64, 128, 192, 256];
export const URBAN_AVENUES_Z = [-320, -256, -192, -128, -64, 0, 64, 128, 192, 256];
export const RING_HIGHWAY_WEST_X = -448;
export const RING_HIGHWAY_EAST_X = 448;
export const RING_HIGHWAY_NORTH_Z = -448;
export const RING_HIGHWAY_SOUTH_Z = 352;
