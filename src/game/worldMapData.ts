/**
 * Single Source of Truth for ROPIUM's expanded GTA-scale Open World:
 * "San Verano & Bay County" (1,920m × 1,920m, X/Z in [-960, +960]).
 *
 * Shared by the 3D world builder (`city.ts`, `worldLandscapes.ts`),
 * physics engine (`physics.ts` — water, bridges, piers, terrain, boats),
 * and the top-down GTA cartographic atlas & radar (`Minimap.tsx`).
 */

import { tileFbm } from './textures';

export const WORLD_HALF_EXTENT = 960;

export const WATER_LEVEL_OCEAN = -0.35;
export const WATER_LEVEL_RIVER = -0.22;
export const WATER_LEVEL_LAKE = -0.18;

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
];

export function getDistrictAt(x: number, z: number): DistrictZone {
  for (const d of DISTRICTS) {
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      return d;
    }
  }
  if (isWaterAt(x, z)) {
    return {
      id: 'golden_palm_beach',
      name: 'Pacific Ocean',
      shortName: 'Ocean',
      tagline: 'Open Coastal Waters',
      minX: -WORLD_HALF_EXTENT,
      maxX: WORLD_HALF_EXTENT,
      minZ: -WORLD_HALF_EXTENT,
      maxZ: WORLD_HALF_EXTENT,
      labelX: -680,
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
  | 'marina';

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
];

/** Main island coastline polygon in world (X, Z) coordinates */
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

/** Shared continuous mountain/foothill heightfield matching the 3D terrain mesh 1:1 */
export function sampleTerrainHeight(wx: number, wz: number): number {
  if (wz > -355) return 0;

  let h = 0;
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
      h = Math.max(h, peak.height * smooth * ridge);
    }
  }

  if (wz < -370 && Math.abs(wx) < 570) {
    const northFade = Math.min(1, (-370 - wz) / 90);
    const edgeFade = Math.max(0, 1 - Math.max(0, (Math.abs(wx) - 470) / 120));
    const hillNoise = tileFbm((wx + 720) / 1440, (wz + 720) / 1440, 6, 3, 313);
    const foothills = Math.max(0, hillNoise - 0.44) * 32 * northFade * edgeFade;
    h = Math.max(h, foothills);
  }

  const ldx = (wx - MIRROR_LAKE.x) / (MIRROR_LAKE.radiusX + 46);
  const ldz = (wz - MIRROR_LAKE.z) / (MIRROR_LAKE.radiusZ + 42);
  const lakeR = Math.hypot(ldx, ldz);
  if (lakeR < 1.0) {
    const blend = Math.max(0, (lakeR - 0.62) / 0.38);
    h *= blend * blend;
  }

  const riverDist = Math.abs(wx - VERANO_RIVER_X);
  if (riverDist < 62) {
    const blend = Math.max(0, (riverDist - 34) / 28);
    h *= blend * blend;
  }

  // Keep northern highway flat except directly above the Kronos Tunnel arch
  const inTunnelX = wx > KRONOS_TUNNEL.startX + 10 && wx < KRONOS_TUNNEL.endX - 10;
  const hwyDist = Math.abs(wz - RING_HIGHWAY_NORTH_Z);
  if (!inTunnelX && hwyDist < 34) {
    const blend = Math.max(0, (hwyDist - 18) / 16);
    h *= blend * blend;
  }
  if (inTunnelX && hwyDist < 24) {
    const tEdge = Math.min(
      (wx - (KRONOS_TUNNEL.startX + 10)) / 24,
      (KRONOS_TUNNEL.endX - 10 - wx) / 24,
      1
    );
    const archSpan = Math.max(0, 1 - hwyDist / 24);
    const minOverburden = KRONOS_TUNNEL.height + 4.5 + archSpan * 24 * tEdge;
    h = Math.max(h, minOverburden);
  }

  if (wz > -395) {
    const t = Math.max(0, (-355 - wz) / 40);
    h *= t * t * (3 - 2 * t);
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

  // Open Pacific Ocean / East Harbor Bay outside main island coastline
  return !isPointInPolygon(x, z, MAIN_ISLAND_OUTLINE);
}

/** Returns solid walkable bridge / pier / dock deck height if standing over water, otherwise null */
export function getWalkableDeckHeight(x: number, z: number): number | null {
  // 5 Verano River Bridges
  for (let i = 0; i < RIVER_BRIDGES.length; i++) {
    const br = RIVER_BRIDGES[i];
    if (Math.abs(x - br.x) <= br.length * 0.5 && Math.abs(z - br.z) <= br.width * 0.5 + 1.0) {
      return 0.24;
    }
  }
  // Del Verano Pier extending out into the Pacific Ocean
  if (
    x >= DEL_VERANO_PIER.endX &&
    x <= DEL_VERANO_PIER.startX &&
    Math.abs(z - DEL_VERANO_PIER.z) <= DEL_VERANO_PIER.width * 0.5
  ) {
    return DEL_VERANO_PIER.deckY;
  }
  // Marina Jetty dock next to the sailable boats
  if (
    x >= MARINA_JETTY.endX &&
    x <= MARINA_JETTY.startX &&
    Math.abs(z - MARINA_JETTY.z) <= MARINA_JETTY.width * 0.5
  ) {
    return MARINA_JETTY.deckY;
  }
  // Mirror Lake boat dock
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
  for (let r = 8; r <= 120; r += 8) {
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
