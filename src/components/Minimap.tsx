import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Layers,
  Map as MapIcon,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { MinimapSnapshot } from '../game/RopeHeroEngine';
import { tileFbm } from '../game/textures';
import {
  AIRPORT_SPEC,
  DEL_VERANO_PIER,
  DESERT_MAINLAND_OUTLINE,
  DISTRICTS,
  getDistrictAt,
  GOLDEN_BEACH_POLY,
  KRONOS_TUNNEL,
  MAIN_ISLAND_OUTLINE,
  MAP_POIS,
  MIRROR_LAKE,
  OUTER_ISLANDS,
  RING_HIGHWAY_EAST_X,
  RING_HIGHWAY_NORTH_Z,
  RING_HIGHWAY_SOUTH_Z,
  RING_HIGHWAY_WEST_X,
  RIVER_BRIDGES,
  sampleTerrainHeight,
  SIERRA_MAINLAND_OUTLINE,
  STREET_LABELS,
  URBAN_AVENUES_X,
  URBAN_AVENUES_Z,
  VERANO_RIVER_PATH,
  VERANO_RIVER_WIDTH,
  WORLD_HALF_EXTENT,
} from '../game/worldMapData';

interface MinimapProps {
  data: MinimapSnapshot;
  expanded: boolean;
  onExpand: () => void;
  onClose: () => void;
  onSetWaypoint: (x: number, z: number) => void;
  onClearWaypoint: () => void;
  onTeleport: (x: number, z: number) => void;
}

type MapClickMode = 'waypoint' | 'teleport';

const ATLAS_PX = 1024;
const ATLAS_SCALE = ATLAS_PX / (WORLD_HALF_EXTENT * 2);
const ATLAS_HALF = ATLAS_PX / 2;
let atlasArtworkPromise: Promise<HTMLImageElement | null> | null = null;

export function loadWorldAtlasArtwork(): Promise<HTMLImageElement | null> {
  if (!atlasArtworkPromise) {
    atlasArtworkPromise = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = '/images/san-verano-atlas-terrain.webp';
    });
  }
  return atlasArtworkPromise;
}

const wxToAtlas = (wx: number) => ATLAS_HALF + wx * ATLAS_SCALE;
const wzToAtlas = (wz: number) => ATLAS_HALF + wz * ATLAS_SCALE;

function drawPoly(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(wxToAtlas(pts[0][0]), wzToAtlas(pts[0][1]));
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(wxToAtlas(pts[i][0]), wzToAtlas(pts[i][1]));
  }
  ctx.closePath();
}

/** Evaluates continuous elevation DEM across the 24 km world for realistic NW-lit hillshaded GTA cartography */
function sampleAtlasElevation(wx: number, wz: number): number {
  return sampleTerrainHeight(wx, wz);
}

/**
 * Renders the static, high-detail GTA V-style bird's-eye shaded-relief cartographic atlas:
 * 512×512 NW-lit hillshaded DEM topography, organic coastal bathymetry, weathered biome textures,
 * contour isolines, Verano River, Mirror Lake, Airport Runway 09L/27R, Port docks, shaded
 * building extrusions, layered road casings, bridges, and Kronos Mountain Tunnel.
 */
export function buildStaticAtlasCanvas(
  buildings: Array<{ x: number; z: number; w: number; d: number }>,
  artwork: HTMLImageElement | null = null
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const s = ATLAS_SCALE;

  // 1. Deep Pacific Ocean Bathymetry + Nautical Graticule
  const oceanGrad = ctx.createRadialGradient(
    ATLAS_HALF,
    ATLAS_HALF,
    ATLAS_PX * 0.18,
    ATLAS_HALF,
    ATLAS_HALF,
    ATLAS_PX * 0.72
  );
  oceanGrad.addColorStop(0, '#1e5078');
  oceanGrad.addColorStop(0.6, '#163f63');
  oceanGrad.addColorStop(1, '#102e4b');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);

  // Subtle nautical coordinate graticule on ocean
  ctx.strokeStyle = 'rgba(186, 224, 248, 0.065)';
  ctx.lineWidth = 1;
  for (let g = -640; g <= 640; g += 128) {
    const p = wxToAtlas(g);
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, ATLAS_PX);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(ATLAS_PX, p);
    ctx.stroke();
  }

  // Coastal bathymetry depth shelves around mainland peninsulas & outer islands
  for (const poly of [MAIN_ISLAND_OUTLINE, DESERT_MAINLAND_OUTLINE, SIERRA_MAINLAND_OUTLINE]) {
    drawPoly(ctx, poly);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(54, 122, 166, 0.32)';
    ctx.lineWidth = 420 * s;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(78, 152, 194, 0.44)';
    ctx.lineWidth = 180 * s;
    ctx.stroke();
  }
  for (const isl of OUTER_ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(wxToAtlas(isl.x), wzToAtlas(isl.z), (isl.radiusX + 260) * s, (isl.radiusZ + 260) * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(66, 138, 182, 0.32)';
    ctx.fill();
  }

  // 2. Rasterize Real 512×512 NW-Lit Hillshaded Relief Terrain & Organic Biomes
  const demSize = 512;
  const demCanvas = document.createElement('canvas');
  demCanvas.width = demSize;
  demCanvas.height = demSize;
  const demCtx = demCanvas.getContext('2d')!;
  const demImg = demCtx.createImageData(demSize, demSize);
  const dd = demImg.data;

  // Precompute elevation grid for crisp central-difference hillshading normals
  const elevGrid = new Float32Array(demSize * demSize);
  for (let py = 0; py < demSize; py++) {
    const wz = ((py + 0.5) / demSize - 0.5) * WORLD_HALF_EXTENT * 2;
    for (let px = 0; px < demSize; px++) {
      const wx = ((px + 0.5) / demSize - 0.5) * WORLD_HALF_EXTENT * 2;
      elevGrid[py * demSize + px] = sampleAtlasElevation(wx, wz);
    }
  }

  // NW Sunlight vector for realistic cartographic relief shadows (standard USGS / GTA V lighting)
  const sunX = -0.62;
  const sunY = 0.56;
  const sunZ = -0.55;
  const cellWorld = (WORLD_HALF_EXTENT * 2) / demSize;

  for (let py = 0; py < demSize; py++) {
    const wz = ((py + 0.5) / demSize - 0.5) * WORLD_HALF_EXTENT * 2;
    for (let px = 0; px < demSize; px++) {
      const wx = ((px + 0.5) / demSize - 0.5) * WORLD_HALF_EXTENT * 2;
      const idx = py * demSize + px;
      const h = elevGrid[idx];

      // Central difference terrain normal
      const hL = elevGrid[py * demSize + Math.max(0, px - 1)];
      const hR = elevGrid[py * demSize + Math.min(demSize - 1, px + 1)];
      const hU = elevGrid[Math.max(0, py - 1) * demSize + px];
      const hD = elevGrid[Math.min(demSize - 1, py + 1) * demSize + px];
      const dzdx = (hR - hL) / (cellWorld * 2);
      const dzdy = (hD - hU) / (cellWorld * 2);
      const nx = -dzdx;
      const ny = 1.0;
      const nz = -dzdy;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const ndotl = Math.max(0.28, (nx * sunX + ny * sunY + nz * sunZ) * invLen);
      const shade = 0.62 + ndotl * 0.58;

      const u = (wx + 720) / 1440;
      const v = (wz + 720) / 1440;
      const micro = (tileFbm(u, v, 24, 3, 557) - 0.5) * 18;
      const macro = tileFbm(u, v, 6, 3, 617);

      // Smooth natural biome base color across 24 km world
      let r = 136;
      let g = 148;
      let b = 122;

      if (wx > 980) {
        // Redrock Mojave Desert sands & terracotta mesas
        r = 212 + (macro - 0.5) * 18;
        g = 166 + (macro - 0.5) * 16;
        b = 112 + (macro - 0.5) * 14;
        if (h > 40) {
          r = 176;
          g = 104;
          b = 72;
        }
      } else if (wz < -680) {
        // Northern Sierra Alpine forest & granite
        r = 98 + macro * 24;
        g = 124 + macro * 22;
        b = 88 + macro * 14;
        if (h > 280) {
          r = 228;
          g = 232;
          b = 238;
        } else if (h > 140) {
          r = 138;
          g = 140;
          b = 144;
        }
      }

      // Urban metropolitan core (Downtown, Neon Strip, Oakwood, Vinecrest)
      const urbanMaskX = Math.max(0, Math.min(1, (315 - Math.abs(wx + 48)) / 55));
      const urbanMaskZ = Math.max(0, Math.min(1, (315 - Math.abs(wz + 12)) / 55));
      const urbanW = urbanMaskX * urbanMaskZ;
      if (urbanW > 0) {
        const isNorthSuburb = wz < -160;
        const ur = isNorthSuburb ? 148 : 144;
        const ug = isNorthSuburb ? 156 : 149;
        const ub = isNorthSuburb ? 139 : 156;
        r = r * (1 - urbanW) + ur * urbanW;
        g = g * (1 - urbanW) + ug * urbanW;
        b = b * (1 - urbanW) + ub * urbanW;
      }

      // Eastside Industrial & Port Verano concrete peninsula
      if (wx > 372 && wz > -360 && wz < 545) {
        r = 126 + (macro - 0.5) * 14;
        g = 130 + (macro - 0.5) * 14;
        b = 136 + (macro - 0.5) * 14;
      }
      // San Verano International Airport tarmac apron
      if (wz > 352 && wx > -410 && wx < 318) {
        r = 112;
        g = 118;
        b = 126;
      }
      // Northern Bay County chaparral & alpine foothills
      if (wz < -335) {
        const northT = Math.min(1, (-335 - wz) / 48);
        const cr = 112 + macro * 26;
        const cg = 132 + macro * 20;
        const cb = 96 + macro * 14;
        r = r * (1 - northT) + cr * northT;
        g = g * (1 - northT) + cg * northT;
        b = b * (1 - northT) + cb * northT;
      }

      // Mountain elevation strata & alpine ridges
      if (h > 8) {
        const slope = 1 - ny * invLen;
        if (h > 86) {
          const snowT = Math.min(1, (h - 86) / 38);
          r = r * (1 - snowT) + 216 * snowT;
          g = g * (1 - snowT) + 220 * snowT;
          b = b * (1 - snowT) + 222 * snowT;
        } else if (h > 28) {
          const rockT = Math.min(1, (h - 28) / 42);
          r = r * (1 - rockT) + 148 * rockT;
          g = g * (1 - rockT) + 146 * rockT;
          b = b * (1 - rockT) + 138 * rockT;
        }
        if (slope > 0.16) {
          const cliffT = Math.min(1, (slope - 0.16) / 0.25);
          r = r * (1 - cliffT) + 124 * cliffT;
          g = g * (1 - cliffT) + 120 * cliffT;
          b = b * (1 - cliffT) + 114 * cliffT;
        }
      }

      // Apply directional hillshade + fine terrain micro-grain
      r = r * shade + micro;
      g = g * shade + micro;
      b = b * shade + micro;

      // Crisp subtle topographic elevation contour lines every 22m
      if (h > 14 && h % 22 < 1.35) {
        r *= 0.84;
        g *= 0.84;
        b *= 0.84;
      }

      const o = idx * 4;
      dd[o] = Math.max(24, Math.min(240, r));
      dd[o + 1] = Math.max(28, Math.min(242, g));
      dd[o + 2] = Math.max(28, Math.min(244, b));
      dd[o + 3] = 255;
    }
  }
  demCtx.putImageData(demImg, 0, 0);

  // Clip the realistic hillshaded terrain cleanly inside all 24 km landmasses + 5 outer islands
  ctx.save();
  ctx.beginPath();
  for (const poly of [MAIN_ISLAND_OUTLINE, DESERT_MAINLAND_OUTLINE, SIERRA_MAINLAND_OUTLINE]) {
    if (poly.length > 0) {
      ctx.moveTo(wxToAtlas(poly[0][0]), wzToAtlas(poly[0][1]));
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(wxToAtlas(poly[i][0]), wzToAtlas(poly[i][1]));
      }
      ctx.closePath();
    }
  }
  for (const isl of OUTER_ISLANDS) {
    ctx.moveTo(wxToAtlas(isl.x + isl.radiusX), wzToAtlas(isl.z));
    ctx.ellipse(wxToAtlas(isl.x), wzToAtlas(isl.z), isl.radiusX * s, isl.radiusZ * s, 0, 0, Math.PI * 2);
  }
  ctx.clip();
  ctx.drawImage(demCanvas, 0, 0, ATLAS_PX, ATLAS_PX);
  if (artwork) {
    // Blend the generated world-art plate into the existing data-driven land mask.
    // The vector roads, rivers, POIs, and labels are drawn afterward and remain authoritative.
    ctx.save();
    ctx.globalAlpha = 0.48;
    ctx.drawImage(artwork, 0, 0, ATLAS_PX, ATLAS_PX);
    ctx.restore();
  }

  // Golden Palm Beach sandy shoreline with soft wet-sand edge
  drawPoly(ctx, GOLDEN_BEACH_POLY);
  ctx.fillStyle = '#d7c294';
  ctx.fill();
  ctx.strokeStyle = 'rgba(164, 140, 96, 0.72)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // City green parks (Downtown West, Oakwood Central, Neon Park)
  ctx.fillStyle = 'rgba(104, 144, 88, 0.88)';
  for (const [px, pz] of [
    [-96, -32],
    [96, -224],
    [-288, -96],
  ]) {
    ctx.fillRect(wxToAtlas(px - 22), wzToAtlas(pz - 22), 44 * s, 44 * s);
  }

  // 4. Verano River & Mirror Lake
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(wxToAtlas(VERANO_RIVER_PATH[0][0]), wzToAtlas(VERANO_RIVER_PATH[0][1]));
  for (let i = 1; i < VERANO_RIVER_PATH.length; i++) {
    ctx.lineTo(wxToAtlas(VERANO_RIVER_PATH[i][0]), wzToAtlas(VERANO_RIVER_PATH[i][1]));
  }
  ctx.strokeStyle = '#1b557b';
  ctx.lineWidth = (VERANO_RIVER_WIDTH + 6) * s;
  ctx.stroke();
  ctx.strokeStyle = '#2d79a7';
  ctx.lineWidth = VERANO_RIVER_WIDTH * s;
  ctx.stroke();

  // Mirror Lake
  ctx.beginPath();
  ctx.ellipse(
    wxToAtlas(MIRROR_LAKE.x),
    wzToAtlas(MIRROR_LAKE.z),
    MIRROR_LAKE.radiusX * s,
    MIRROR_LAKE.radiusZ * s,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = '#2b77a5';
  ctx.fill();
  ctx.strokeStyle = '#1c5377';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 5. San Verano International Airport Runway 09L/27R & Taxiways
  const rwyX = wxToAtlas(AIRPORT_SPEC.runwayMinX);
  const rwyW = (AIRPORT_SPEC.runwayMaxX - AIRPORT_SPEC.runwayMinX) * s;
  const rwyH = AIRPORT_SPEC.runwayWidth * s;
  const rwyY = wzToAtlas(AIRPORT_SPEC.runwayZ) - rwyH / 2;

  // Taxiway
  ctx.fillStyle = '#474f5b';
  ctx.fillRect(rwyX + 18 * s, wzToAtlas(AIRPORT_SPEC.taxiwayZ) - 8 * s, rwyW - 36 * s, 16 * s);
  // Runway tarmac
  ctx.fillStyle = '#2c333e';
  ctx.fillRect(rwyX, rwyY, rwyW, rwyH);
  ctx.strokeStyle = '#1b2028';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rwyX, rwyY, rwyW, rwyH);

  // Crisp runway centerline & threshold stripes
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(rwyX + 26 * s, wzToAtlas(AIRPORT_SPEC.runwayZ));
  ctx.lineTo(rwyX + rwyW - 26 * s, wzToAtlas(AIRPORT_SPEC.runwayZ));
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('09L', rwyX + 16 * s, wzToAtlas(AIRPORT_SPEC.runwayZ));
  ctx.fillText('27R', rwyX + rwyW - 16 * s, wzToAtlas(AIRPORT_SPEC.runwayZ));

  // Port Verano container dockyard berths
  ctx.fillStyle = '#6c7480';
  for (const cx of [502, 514, 526, 548, 560]) {
    ctx.fillRect(wxToAtlas(cx - 2), wzToAtlas(228), 4 * s, 170 * s);
  }

  // 6. Building Footprints (subtle cartographic roof blocks + depth shadow)
  for (const b of buildings) {
    const bx = wxToAtlas(b.x - b.w / 2);
    const bz = wzToAtlas(b.z - b.d / 2);
    const bw = Math.max(2, b.w * s);
    const bd = Math.max(2, b.d * s);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(bx + 1.5, bz + 1.5, bw, bd);
    ctx.fillStyle = '#8b94a0';
    ctx.fillRect(bx, bz, bw, bd);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(bx, bz, bw, bd);
  }

  // 7. Layered Road Hierarchy (Casing Pass -> Inner Fill Pass for crisp fused intersections)
  const drawRoadLine = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width: number,
    color: string,
    dashed = false
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.setLineDash(dashed ? [6, 5] : []);
    ctx.beginPath();
    ctx.moveTo(wxToAtlas(x1), wzToAtlas(z1));
    ctx.lineTo(wxToAtlas(x2), wzToAtlas(z2));
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // Pass A: Dark casings for urban avenues
  for (const ax of URBAN_AVENUES_X) {
    drawRoadLine(ax, -340, ax, 300, 14.5 * s, '#46505e');
  }
  for (const az of URBAN_AVENUES_Z) {
    drawRoadLine(-410, az, 285, az, 14.5 * s, '#46505e');
  }
  // Eastside Industrial & Port local roads
  drawRoadLine(544, -320, 544, 460, 13 * s, '#46505e');
  drawRoadLine(448, -128, 560, -128, 13 * s, '#46505e');
  drawRoadLine(448, 128, 560, 128, 13 * s, '#46505e');
  drawRoadLine(256, -256, 560, -256, 15 * s, '#46505e');
  drawRoadLine(256, 256, 560, 256, 15 * s, '#46505e');

  // Pass B: Bright ivory urban avenue fills
  for (const ax of URBAN_AVENUES_X) {
    drawRoadLine(ax, -340, ax, 300, 10.5 * s, '#f2f4f7');
  }
  for (const az of URBAN_AVENUES_Z) {
    drawRoadLine(-410, az, 285, az, 10.5 * s, '#f2f4f7');
  }
  drawRoadLine(544, -320, 544, 460, 9.2 * s, '#e5e8ec');
  drawRoadLine(448, -128, 560, -128, 9.2 * s, '#e5e8ec');
  drawRoadLine(448, 128, 560, 128, 9.2 * s, '#e5e8ec');
  drawRoadLine(256, -256, 560, -256, 11 * s, '#f2f4f7');
  drawRoadLine(256, 256, 560, 256, 11 * s, '#f2f4f7');

  // Pass C: Interstate Freeways (I-95 Ring, I-10 Liberty Blvd, US-1 Verano Pkwy) — dark charcoal casing + GTA gold fill
  const freeways: Array<[number, number, number, number]> = [
    [RING_HIGHWAY_WEST_X, -448, RING_HIGHWAY_WEST_X, 352],
    [RING_HIGHWAY_EAST_X, -448, RING_HIGHWAY_EAST_X, 460],
    [-448, RING_HIGHWAY_NORTH_Z, KRONOS_TUNNEL.startX, RING_HIGHWAY_NORTH_Z],
    [KRONOS_TUNNEL.endX, RING_HIGHWAY_NORTH_Z, 448, RING_HIGHWAY_NORTH_Z],
    [-448, RING_HIGHWAY_SOUTH_Z, 448, RING_HIGHWAY_SOUTH_Z],
    [-448, 0, 560, 0],
    [0, -448, 0, 392],
  ];

  for (const [x1, z1, x2, z2] of freeways) {
    drawRoadLine(x1, z1, x2, z2, 22 * s, '#252b34');
  }
  for (const [x1, z1, x2, z2] of freeways) {
    drawRoadLine(x1, z1, x2, z2, 16 * s, '#e89b2d');
  }
  for (const [x1, z1, x2, z2] of freeways) {
    drawRoadLine(x1, z1, x2, z2, 1.4, 'rgba(255, 248, 220, 0.72)');
  }

  // Kronos Mountain Tunnel (Dashed subterranean freeway indicator)
  drawRoadLine(KRONOS_TUNNEL.startX, KRONOS_TUNNEL.z, KRONOS_TUNNEL.endX, KRONOS_TUNNEL.z, 20 * s, '#1f2937', true);
  drawRoadLine(KRONOS_TUNNEL.startX, KRONOS_TUNNEL.z, KRONOS_TUNNEL.endX, KRONOS_TUNNEL.z, 12 * s, '#fbbf24', true);

  // Highlighted River Bridge Decks & Suspension Pylons
  for (const br of RIVER_BRIDGES) {
    const bx = wxToAtlas(br.x - br.length / 2);
    const by = wzToAtlas(br.z - br.width / 2);
    ctx.strokeStyle = br.style === 'suspension' ? '#b91c1c' : '#334155';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(bx, by, br.length * s, br.width * s);
    if (br.style === 'suspension') {
      ctx.fillStyle = '#dc2626';
      for (const pxOff of [-22, 22]) {
        ctx.beginPath();
        ctx.arc(wxToAtlas(br.x + pxOff), wzToAtlas(br.z - br.width / 2), 3, 0, Math.PI * 2);
        ctx.arc(wxToAtlas(br.x + pxOff), wzToAtlas(br.z + br.width / 2), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Central Spawn Plaza Roundabout
  ctx.beginPath();
  ctx.arc(wxToAtlas(0), wzToAtlas(0), 14 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#334155';
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();

  // Crisp Coastline Strokes for all continents, desert peninsula, mountains & 5 outer islands
  ctx.strokeStyle = '#1b476d';
  ctx.lineWidth = 1.6;
  for (const poly of [MAIN_ISLAND_OUTLINE, DESERT_MAINLAND_OUTLINE, SIERRA_MAINLAND_OUTLINE]) {
    drawPoly(ctx, poly);
    ctx.stroke();
  }
  for (const isl of OUTER_ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(wxToAtlas(isl.x), wzToAtlas(isl.z), isl.radiusX * s, isl.radiusZ * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Great Redrock Causeway Bridge & Regional Interstate Highways (outside clip so bridges cross water!)
  ctx.strokeStyle = '#e89b2d';
  ctx.lineWidth = Math.max(2.2, 26 * s);
  ctx.beginPath();
  ctx.moveTo(wxToAtlas(550), wzToAtlas(0));
  ctx.lineTo(wxToAtlas(4400), wzToAtlas(0));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(wxToAtlas(-320), wzToAtlas(-650));
  ctx.lineTo(wxToAtlas(-320), wzToAtlas(-2900));
  ctx.stroke();

  // Del Verano Pier extending into Pacific Ocean (drawn outside island clip!)
  const pierX = wxToAtlas(DEL_VERANO_PIER.endX);
  const pierY = wzToAtlas(DEL_VERANO_PIER.z - DEL_VERANO_PIER.width / 2);
  const pierW = (DEL_VERANO_PIER.startX - DEL_VERANO_PIER.endX) * s;
  const pierH = DEL_VERANO_PIER.width * s;
  ctx.fillStyle = '#a0754d';
  ctx.fillRect(pierX, pierY, pierW, pierH);
  ctx.strokeStyle = '#5c3f24';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(pierX, pierY, pierW, pierH);

  return canvas;
}

export const Minimap: React.FC<MinimapProps> = ({
  data,
  expanded,
  onExpand,
  onClose,
  onSetWaypoint,
  onClearWaypoint,
  onTeleport,
}) => {
  const radarRef = useRef<HTMLCanvasElement | null>(null);
  const fullMapRef = useRef<HTMLCanvasElement | null>(null);
  const [clickMode, setClickMode] = useState<MapClickMode>('waypoint');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [showPois, setShowPois] = useState<boolean>(true);
  const [mapArtwork, setMapArtwork] = useState<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  const currentDistrict = useMemo(
    () => getDistrictAt(data.heroX, data.heroZ),
    [data.heroX, data.heroZ]
  );

  useEffect(() => {
    let mounted = true;
    void loadWorldAtlasArtwork().then((image) => {
      if (mounted) setMapArtwork(image);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Cache the data-driven atlas and regenerate once the terrain artwork is ready.
  const atlasCanvas = useMemo(
    () => buildStaticAtlasCanvas(data.buildings, mapArtwork),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.buildings.length, mapArtwork]
  );

  // ── 1. CIRCULAR HUD RADAR (Rotating GTA Cartographic View) ─────────────────
  useEffect(() => {
    const canvas = radarRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 120;
    const half = size / 2;
    const radarScale = 0.24; // ~250m visible radius around hero

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#1b476d';
    ctx.fillRect(0, 0, size, size);

    ctx.translate(half, half);
    ctx.rotate(data.camYaw);
    ctx.translate(-data.heroX * radarScale, -data.heroZ * radarScale);

    // Draw pre-rendered high-detail GTA terrain & road atlas!
    const drawSize = WORLD_HALF_EXTENT * 2 * radarScale;
    ctx.drawImage(
      atlasCanvas,
      -WORLD_HALF_EXTENT * radarScale,
      -WORLD_HALF_EXTENT * radarScale,
      drawSize,
      drawSize
    );

    // Cars & Police
    for (const c of data.cars) {
      ctx.fillStyle = c.isPolice ? '#38bdf8' : '#f97316';
      ctx.beginPath();
      ctx.arc(c.x * radarScale, c.z * radarScale, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Helicopters & Tanks
    for (const h of data.helicopters) {
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(h.x * radarScale, h.z * radarScale, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of data.tanks) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(t.x * radarScale - 2.5, t.z * radarScale - 2.5, 5, 5);
    }

    // Sailable Boats (yachts, speedboats, cruisers)
    for (const bt of data.boats ?? []) {
      const bx = bt.x * radarScale;
      const bz = bt.z * radarScale;
      ctx.fillStyle = bt.style === 'yacht' ? '#f8fafc' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(bx, bz - 3.6);
      ctx.lineTo(bx + 2.6, bz);
      ctx.lineTo(bx, bz + 3.6);
      ctx.lineTo(bx - 2.6, bz);
      ctx.closePath();
      ctx.fill();
    }

    // Hostiles
    ctx.fillStyle = '#ef4444';
    for (const host of data.hostiles) {
      ctx.beginPath();
      ctx.arc(host.x * radarScale, host.z * radarScale, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Service zones
    for (const sz of data.serviceZones ?? []) {
      ctx.fillStyle = sz.kind === 'pay_n_spray' ? '#10b981' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(sz.x * radarScale, sz.z * radarScale, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mission beacon
    if (data.missionTarget) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(data.missionTarget.x * radarScale, data.missionTarget.z * radarScale, 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(data.missionTarget.x * radarScale, data.missionTarget.z * radarScale, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // GPS Waypoint & route line
    if (data.waypoint) {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(data.heroX * radarScale, data.heroZ * radarScale);
      ctx.lineTo(data.waypoint.x * radarScale, data.waypoint.z * radarScale);
      ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(data.waypoint.x * radarScale, data.waypoint.z * radarScale, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Fixed Center Hero Arrow
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(data.camYaw - data.heroYaw + Math.PI);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 4.8);
    ctx.lineTo(0, 2.3);
    ctx.lineTo(-4.5, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Crisp Radar Ring & North Indicator
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    const northAngle = data.camYaw - Math.PI / 2;
    const nx = half + Math.cos(northAngle) * (half - 9);
    const ny = half + Math.sin(northAngle) * (half - 9);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }, [atlasCanvas, data]);

  // ── 2. FULL-SCREEN GTA CARTOGRAPHIC ATLAS ──────────────────────────────────
  useEffect(() => {
    if (!expanded) return;
    const canvas = fullMapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const viewSize = 760;
    const half = viewSize / 2;
    const baseScale = viewSize / (WORLD_HALF_EXTENT * 2);
    const scale = baseScale * zoom;

    const toX = (wx: number) => half + wx * scale + pan.x;
    const toY = (wz: number) => half + wz * scale + pan.y;

    ctx.clearRect(0, 0, viewSize, viewSize);
    ctx.fillStyle = '#1b476d';
    ctx.fillRect(0, 0, viewSize, viewSize);

    // Use the generated realistic terrain plate in the expanded atlas while keeping
    // all coordinate-driven roads, POIs, region markers and labels on top. The compact
    // radar continues to use the blended data-driven atlas for legibility.
    const imgSpan = WORLD_HALF_EXTENT * 2 * scale;
    ctx.drawImage(
      mapArtwork ?? atlasCanvas,
      toX(-WORLD_HALF_EXTENT),
      toY(-WORLD_HALF_EXTENT),
      imgSpan,
      imgSpan
    );

    // Cartographic Street Labels & Interstate Shields
    if (showLabels) {
      ctx.save();
      for (const st of STREET_LABELS) {
        const isUrbanStreetLabel = Math.abs(st.x) <= 850 && Math.abs(st.z) <= 800;
        if (st.tier === 'avenue' && zoom < 1.15) continue;
        if (zoom < 4.5 && isUrbanStreetLabel) continue;
        const sx = toX(st.x);
        const sy = toY(st.z);
        if (sx < -60 || sx > viewSize + 60 || sy < -60 || sy > viewSize + 60) continue;

        ctx.save();
        ctx.translate(sx, sy);
        if (st.shield) {
          // Crisp Interstate / US Route Shield badge
          const bw = 28;
          const bh = 15;
          ctx.fillStyle = st.shield.startsWith('I-') ? '#1e3a8a' : '#f8fafc';
          ctx.strokeStyle = st.shield.startsWith('I-') ? '#f8fafc' : '#1e293b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = st.shield.startsWith('I-') ? '#ffffff' : '#0f172a';
          ctx.font = 'bold 8.5px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(st.shield, 0, 0.5);
        } else {
          ctx.rotate((st.angleDeg * Math.PI) / 180);
          ctx.font =
            st.tier === 'highway'
              ? '700 9.5px ui-sans-serif, system-ui, sans-serif'
              : '600 8.5px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.strokeText(st.name, 0, 0);
          ctx.fillStyle = st.tier === 'highway' ? '#fef3c7' : '#f1f5f9';
          ctx.fillText(st.name, 0, 0);
        }
        ctx.restore();
      }

      // Geographic Water & Peak Labels
      const geoLabels: Array<{ text: string; x: number; z: number; color: string; size: number }> = [
        { text: 'PACIFIC OCEAN', x: -3400, z: 1650, color: '#bae6fd', size: 13 },
        { text: 'REDROCK MOJAVE DESERT', x: 3900, z: 950, color: '#fde68a', size: 12 },
        { text: 'SIERRA ALPINE RANGE · 460m', x: -800, z: -4200, color: '#f8fafc', size: 12 },
        { text: 'PALM ATOLL', x: -3400, z: -750, color: '#a5f3fc', size: 10 },
        { text: 'LIGHTHOUSE CAY', x: -2350, z: 3200, color: '#fed7aa', size: 10 },
        { text: 'OBSIDIAN ISLE · 290m', x: -6400, z: 4200, color: '#fecaca', size: 10.5 },
        { text: 'EMERALD REEF', x: 5600, z: -5400, color: '#bbf7d0', size: 10 },
        { text: 'FORT BASTION', x: 2200, z: 6800, color: '#bfdbfe', size: 10 },
      ];
      for (const gl of geoLabels) {
        const gx = toX(gl.x);
        const gy = toY(gl.z);
        ctx.font = `italic 700 ${gl.size}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.strokeText(gl.text, gx, gy);
        ctx.fillStyle = gl.color;
        ctx.fillText(gl.text, gx, gy);
      }

      // Major District Titles (Clean GTA Cartographic Typography)
      for (const d of DISTRICTS) {
        if (zoom < 4.5 && !['downtown', 'redrock_desert', 'sierra_mountains', 'palm_atoll', 'obsidian_isle', 'emerald_reef', 'fort_bastion'].includes(d.id)) {
          continue;
        }
        const dx = toX(d.labelX);
        const dy = toY(d.labelZ);
        ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeText(d.name.toUpperCase(), dx, dy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(d.name.toUpperCase(), dx, dy);
      }
      ctx.restore();
    }

    // Live Dynamic Vehicles, Energy Cores & Hostiles
    for (const core of data.cores) {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(toX(core.x), toY(core.z), 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const c of data.cars) {
      ctx.fillStyle = c.isPolice ? '#38bdf8' : '#fb923c';
      ctx.beginPath();
      ctx.arc(toX(c.x), toY(c.z), c.isPolice ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const bt of data.boats ?? []) {
      const bx = toX(bt.x);
      const by = toY(bt.z);
      ctx.fillStyle = bt.style === 'yacht' ? '#f8fafc' : '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, by - 5.5);
      ctx.lineTo(bx + 4, by);
      ctx.lineTo(bx, by + 5.5);
      ctx.lineTo(bx - 4, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    for (const host of data.hostiles) {
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(toX(host.x), toY(host.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp GTA POI Symbols
    if (showPois) {
      for (const poi of MAP_POIS) {
        // The overview is a 24 km view: city services collapse into an unreadable knot
        // around San Verano. Keep remote landmarks visible, reveal local POIs as the player zooms in.
        const isUrbanPoi = Math.abs(poi.x) <= 850 && Math.abs(poi.z) <= 800;
        if (zoom < 3.5 && isUrbanPoi) continue;

        const px = toX(poi.x);
        const py = toY(poi.z);
        if (px < -20 || px > viewSize + 20 || py < -20 || py > viewSize + 20) continue;

        const r = poi.category === 'helipad' || poi.category === 'tank' ? 9 : 8.2;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = poi.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (poi.category === 'tank') {
          ctx.roundRect(px - r, py - r, r * 2, r * 2, 3);
        } else {
          ctx.arc(px, py, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9.5px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(poi.symbol, px, py + 0.5);

        if (zoom >= 4.5) {
          ctx.font = '600 8.5px ui-sans-serif, system-ui, sans-serif';
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.strokeText(poi.name, px, py + r + 9);
          ctx.fillStyle = '#f8fafc';
          ctx.fillText(poi.name, px, py + r + 9);
        }
      }
    }

    // Active Mission Beacon (Gold Star Ring)
    if (data.missionTarget) {
      const mx = toX(data.missionTarget.x);
      const my = toY(data.missionTarget.z);
      ctx.fillStyle = '#422006';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(mx, my, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', mx, my + 0.5);
    }

    // GPS Waypoint & Dashed Route Line
    if (data.waypoint) {
      const wx = toX(data.waypoint.x);
      const wy = toY(data.waypoint.z);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(toX(data.heroX), toY(data.heroZ));
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#3b0764';
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(wx, wy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath();
      ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live Hero Directional Arrow
    const heroPx = toX(data.heroX);
    const heroPy = toY(data.heroZ);
    ctx.save();
    ctx.translate(heroPx, heroPy);
    ctx.rotate(-data.heroYaw + Math.PI);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cartographic Compass Rose & Scale Bar (bottom-left & top-right)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(14, viewSize - 42, 134, 28, 6);
    ctx.fill();
    const meters200 = 200 * scale;
    const barW = Math.min(92, Math.max(36, meters200));
    const shownMeters = Math.round(barW / scale);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, viewSize - 24);
    ctx.lineTo(24 + barW, viewSize - 24);
    ctx.moveTo(24, viewSize - 29);
    ctx.lineTo(24, viewSize - 21);
    ctx.moveTo(24 + barW, viewSize - 29);
    ctx.lineTo(24 + barW, viewSize - 21);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${shownMeters}m`, 24 + barW + 8, viewSize - 26);

    // North Compass Rose
    const crx = viewSize - 32;
    const cry = 32;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.arc(crx, cry, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(crx, cry - 13);
    ctx.lineTo(crx + 4, cry - 2);
    ctx.lineTo(crx - 4, cry - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9.5px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', crx, cry + 7);
  }, [atlasCanvas, data, expanded, zoom, pan, showLabels, showPois]);

  const clampPan = (nx: number, ny: number, z: number) => {
    const maxOffset = Math.max(0, (760 * (z - 1)) / 2);
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, nx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, ny)),
    };
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(24, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const step = zoom < 4 ? 0.65 : zoom < 10 ? 1.5 : 2.5;
    adjustZoom(e.deltaY < 0 ? step : -step);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
    }
    if (zoom > 1 && dragRef.current.moved) {
      const canvas = fullMapRef.current;
      const ratio = canvas ? 760 / canvas.getBoundingClientRect().width : 1;
      setPan(
        clampPan(
          dragRef.current.origPanX + dx * ratio,
          dragRef.current.origPanY + dy * ratio,
          zoom
        )
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasDrag) return;

    const canvas = fullMapRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = ((e.clientX - rect.left) / rect.width) * 760;
    const normY = ((e.clientY - rect.top) / rect.height) * 760;
    const scale = (760 / (WORLD_HALF_EXTENT * 2)) * zoom;
    const wx = Math.max(
      -WORLD_HALF_EXTENT + 18,
      Math.min(WORLD_HALF_EXTENT - 18, (normX - 380 - pan.x) / scale)
    );
    const wz = Math.max(
      -WORLD_HALF_EXTENT + 18,
      Math.min(WORLD_HALF_EXTENT - 18, (normY - 380 - pan.y) / scale)
    );

    if (clickMode === 'teleport') {
      onTeleport(wx, wz);
      onClose();
    } else {
      onSetWaypoint(wx, wz);
    }
  };

  const travelOrPin = (x: number, z: number) => {
    if (clickMode === 'teleport') {
      onTeleport(x, z);
      onClose();
    } else {
      onSetWaypoint(x, z);
    }
  };

  return (
    <>
      {/* Clickable Circular GTA Radar Minimap */}
      <button
        type="button"
        onClick={onExpand}
        aria-label="Open San Verano full map"
        title="Open San Verano & Bay County Map (M)"
        className="pointer-events-auto fixed left-4 top-[134px] z-20 flex flex-col items-center transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:top-[144px]"
      >
        <canvas
          ref={radarRef}
          width={120}
          height={120}
          className="h-24 w-24 rounded-full shadow-lg sm:h-[116px] sm:w-[116px]"
        />
        <span className="mt-1 flex items-center gap-1 rounded bg-slate-950/85 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-100 border border-white/15 max-w-[126px] truncate">
          <MapIcon className="h-2.5 w-2.5 shrink-0 text-amber-400" />
          <span className="truncate">{currentDistrict.shortName}</span>
        </span>
      </button>

      {/* Full-Screen Interactive GTA Bird's-Eye Cartographic Map */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="San Verano and Bay County Open-World Map"
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/95 p-3 sm:p-5"
        >
          <div className="flex h-full max-h-[92vh] w-full max-w-6xl flex-col gap-3 rounded-xl border border-white/15 bg-slate-900 p-4 shadow-2xl">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Compass className="h-5 w-5 shrink-0 text-amber-400" />
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-white sm:text-lg truncate">
                    San Verano &amp; Bay County Atlas
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    Current Location: <span className="text-amber-300 font-medium">{currentDistrict.name}</span>
                    {' · '}24 km × 24 km Open World
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Click Action Mode */}
                <div className="flex rounded-lg border border-white/15 bg-slate-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setClickMode('waypoint')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                      clickMode === 'waypoint'
                        ? 'bg-purple-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    GPS Waypoint
                  </button>
                  <button
                    type="button"
                    onClick={() => setClickMode('teleport')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                      clickMode === 'teleport'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Fast Travel
                  </button>
                </div>

                {/* Zoom & Layer Controls */}
                <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950 p-0.5">
                  <button
                    type="button"
                    onClick={() => adjustZoom(-0.5)}
                    aria-label="Zoom out"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono text-xs tabular-nums text-slate-200">
                    {zoom.toFixed(1)}×
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustZoom(0.5)}
                    aria-label="Zoom in"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    aria-label="Reset map view"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close city map"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Main Split Body: Interactive Cartographic Canvas + District/Legend Sidebar */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
              {/* Map Canvas Container */}
              <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#1b476d]">
                <canvas
                  ref={fullMapRef}
                  width={760}
                  height={760}
                  onWheel={handleWheel}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={() => {
                    dragRef.current.active = false;
                  }}
                  className={`aspect-square max-h-full w-auto max-w-full block select-none ${
                    zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
                  }`}
                />
              </div>

              {/* Right Cartographic Directory & Legend */}
              <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1 text-xs">
                {/* Layer Toggles */}
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <Layers className="h-3.5 w-3.5 text-amber-400" />
                    Map Layers
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowLabels((v) => !v)}
                      className={`rounded px-2 py-1 font-medium transition-colors ${
                        showLabels
                          ? 'bg-slate-700 text-white'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Labels
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPois((v) => !v)}
                      className={`rounded px-2 py-1 font-medium transition-colors ${
                        showPois
                          ? 'bg-slate-700 text-white'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Symbols
                    </button>
                  </div>
                </div>

                {/* 9 Districts Quick Travel / GPS List */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span>Districts (Click to {clickMode === 'teleport' ? 'Travel' : 'Pin'})</span>
                    {data.waypoint && (
                      <button
                        type="button"
                        onClick={onClearWaypoint}
                        className="text-rose-400 hover:text-rose-300 font-medium"
                      >
                        Clear GPS
                      </button>
                    )}
                  </div>
                  {DISTRICTS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => travelOrPin(d.spawnX, d.spawnZ)}
                      className="flex items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors hover:bg-slate-800/90"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{d.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">{d.tagline}</div>
                      </div>
                      <span
                        className="ml-2 h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: d.mapFill }}
                      />
                    </button>
                  ))}
                </div>

                {/* Key Services & Tactical Hubs */}
                <div className="border-t border-white/10 pt-2.5">
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                    Key Landmarks &amp; Services
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {data.missionTarget && (
                      <button
                        type="button"
                        onClick={() => travelOrPin(data.missionTarget!.x, data.missionTarget!.z + 6)}
                        className="rounded border border-yellow-500/40 bg-yellow-950/50 px-2 py-1.5 text-left font-medium text-yellow-200 hover:bg-yellow-900/50 truncate"
                      >
                        M · Active Mission
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => travelOrPin(-16, 96)}
                      className="rounded border border-emerald-500/35 bg-emerald-950/40 px-2 py-1.5 text-left font-medium text-emerald-200 hover:bg-emerald-900/50 truncate"
                    >
                      S · Pay &apos;n&apos; Spray
                    </button>
                    <button
                      type="button"
                      onClick={() => travelOrPin(16, -24)}
                      className="rounded border border-rose-500/35 bg-rose-950/40 px-2 py-1.5 text-left font-medium text-rose-200 hover:bg-rose-900/50 truncate"
                    >
                      A · Ammu-Nation
                    </button>
                    <button
                      type="button"
                      onClick={() => travelOrPin(32, -96)}
                      className="rounded border border-amber-500/35 bg-amber-950/40 px-2 py-1.5 text-left font-medium text-amber-200 hover:bg-amber-900/50 truncate"
                    >
                      $ · Central Bank
                    </button>
                    <button
                      type="button"
                      onClick={() => travelOrPin(-250, 412)}
                      className="rounded border border-sky-500/35 bg-sky-950/40 px-2 py-1.5 text-left font-medium text-sky-200 hover:bg-sky-900/50 truncate"
                    >
                      ✈ · SVIA Airport
                    </button>
                    <button
                      type="button"
                      onClick={() => travelOrPin(-260, -448)}
                      className="rounded border border-slate-500/35 bg-slate-950/60 px-2 py-1.5 text-left font-medium text-slate-200 hover:bg-slate-800 truncate"
                    >
                      I-95 · Kronos Tunnel
                    </button>
                  </div>
                </div>

                {/* Clean Cartographic Map Symbol Legend */}
                <div className="border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
                  <div className="mb-1.5 font-semibold text-slate-300">Map Legend</div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                    <span><strong className="text-amber-400">I-95</strong> Interstate Hwy</span>
                    <span><strong className="text-slate-100">━━</strong> Major Avenues</span>
                    <span><strong className="text-blue-400">P</strong> Police Station</span>
                    <span><strong className="text-red-400">+</strong> Hospital</span>
                    <span><strong className="text-yellow-400">$</strong> Bank</span>
                    <span><strong className="text-emerald-400">S</strong> Pay &apos;n&apos; Spray</span>
                    <span><strong className="text-orange-400">G</strong> Gas Station</span>
                    <span><strong className="text-teal-400">W</strong> Mod Garage</span>
                    <span><strong className="text-sky-400">✈</strong> Airport</span>
                    <span><strong className="text-cyan-400">⚓</strong> Port / Pier</span>
                    <span><strong className="text-emerald-300">H</strong> Helipad</span>
                    <span><strong className="text-amber-300">T</strong> Armor Tank</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
