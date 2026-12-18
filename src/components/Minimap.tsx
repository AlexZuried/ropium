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
import {
  AIRPORT_SPEC,
  DEL_VERANO_PIER,
  DISTRICTS,
  getDistrictAt,
  GOLDEN_BEACH_POLY,
  KRONOS_TUNNEL,
  MAIN_ISLAND_OUTLINE,
  MAP_POIS,
  MIRROR_LAKE,
  MOUNTAIN_PEAKS,
  RING_HIGHWAY_EAST_X,
  RING_HIGHWAY_NORTH_Z,
  RING_HIGHWAY_SOUTH_Z,
  RING_HIGHWAY_WEST_X,
  RIVER_BRIDGES,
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

/**
 * Renders the static, high-detail GTA bird's-eye cartographic terrain, coastline,
 * elevation contours, river, lake, airport runway, port docks, road hierarchy,
 * bridges, tunnel, and building footprints onto an offscreen 1024×1024 canvas.
 */
function buildStaticAtlasCanvas(
  buildings: Array<{ x: number; z: number; w: number; d: number }>
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const s = ATLAS_SCALE;

  // 1. Deep Pacific Ocean with bathymetry depth bands
  ctx.fillStyle = '#1b476d';
  ctx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);

  // Subtle nautical coordinate graticule on ocean
  ctx.strokeStyle = 'rgba(186, 224, 248, 0.07)';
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

  // Coastal shallow water halo around island
  drawPoly(ctx, MAIN_ISLAND_OUTLINE);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(72, 146, 192, 0.42)';
  ctx.lineWidth = 54 * s;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(104, 178, 218, 0.48)';
  ctx.lineWidth = 24 * s;
  ctx.stroke();

  // 2. Main Island Base Landmass (Countryside Meadow)
  drawPoly(ctx, MAIN_ISLAND_OUTLINE);
  ctx.fillStyle = '#89a476';
  ctx.fill();

  // Clip terrain biomes neatly inside island outline
  ctx.save();
  drawPoly(ctx, MAIN_ISLAND_OUTLINE);
  ctx.clip();

  // Subtle natural terrain texture dither (deterministic, zero flicker)
  ctx.fillStyle = 'rgba(42, 62, 34, 0.055)';
  for (let i = 0; i < 420; i++) {
    const rx = ((i * 2654435761) % 1024 + 1024) % 1024;
    const ry = ((i * 1597334677) % 1024 + 1024) % 1024;
    const rad = 10 + (i % 18);
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // District biome land zones
  for (const d of DISTRICTS) {
    if (d.id === 'bay_countryside') continue;
    ctx.fillStyle = d.mapFill;
    ctx.fillRect(
      wxToAtlas(d.minX),
      wzToAtlas(d.minZ),
      (d.maxX - d.minX) * s,
      (d.maxZ - d.minZ) * s
    );
  }

  // Golden Palm Beach sandy shoreline
  drawPoly(ctx, GOLDEN_BEACH_POLY);
  ctx.fillStyle = '#e5d2a1';
  ctx.fill();
  ctx.strokeStyle = '#c8b37e';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // City green parks (Downtown West, Oakwood Central, Neon Park)
  ctx.fillStyle = '#7da66c';
  for (const [px, pz] of [
    [-96, -32],
    [96, -224],
    [-288, -96],
  ]) {
    ctx.fillRect(wxToAtlas(px - 22), wzToAtlas(pz - 22), 44 * s, 44 * s);
  }

  // 3. Mountain Topographic Elevation Contours (Mount Kronos, Eagle Peak, Sierra Ridge)
  for (const peak of MOUNTAIN_PEAKS) {
    const cx = wxToAtlas(peak.x);
    const cy = wzToAtlas(peak.z);
    const strata = [
      { mult: 1.0, fill: '#718d61', stroke: 'rgba(42,58,38,0.34)' },
      { mult: 0.78, fill: '#7c8773', stroke: 'rgba(42,50,42,0.38)' },
      { mult: 0.56, fill: '#92988b', stroke: 'rgba(42,48,44,0.42)' },
      { mult: 0.34, fill: '#b0b3a8', stroke: 'rgba(55,60,55,0.46)' },
      { mult: 0.16, fill: '#cbcdc5', stroke: 'rgba(70,74,70,0.42)' },
    ];
    for (const st of strata) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, peak.radiusX * st.mult * s, peak.radiusZ * st.mult * s, -0.12, 0, Math.PI * 2);
      ctx.fillStyle = st.fill;
      ctx.fill();
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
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

  // Crisp Island Coastline Stroke
  drawPoly(ctx, MAIN_ISLAND_OUTLINE);
  ctx.strokeStyle = '#1b476d';
  ctx.lineWidth = 2;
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

  // Cache static cartographic atlas whenever building footprints initialize
  const atlasCanvas = useMemo(
    () => buildStaticAtlasCanvas(data.buildings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.buildings.length]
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

    // Draw pre-rendered high-resolution cartographic terrain + roads
    const imgSpan = WORLD_HALF_EXTENT * 2 * scale;
    ctx.drawImage(
      atlasCanvas,
      toX(-WORLD_HALF_EXTENT),
      toY(-WORLD_HALF_EXTENT),
      imgSpan,
      imgSpan
    );

    // Cartographic Street Labels & Interstate Shields
    if (showLabels) {
      ctx.save();
      for (const st of STREET_LABELS) {
        if (st.tier === 'avenue' && zoom < 1.15) continue;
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
        { text: 'PACIFIC OCEAN', x: -640, z: -20, color: '#bae6fd', size: 12 },
        { text: 'EAST HARBOR BAY', x: 645, z: 460, color: '#bae6fd', size: 10 },
        { text: 'MIRROR LAKE', x: MIRROR_LAKE.x, z: MIRROR_LAKE.z, color: '#e0f2fe', size: 10 },
        { text: 'VERANO RIVER', x: 348, z: -135, color: '#e0f2fe', size: 9 },
        { text: 'MOUNT KRONOS · 142m', x: -420, z: -568, color: '#f8fafc', size: 10 },
        { text: 'EAGLE PEAK · 114m', x: 225, z: -585, color: '#f8fafc', size: 9.5 },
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
        const dx = toX(d.labelX);
        const dy = toY(d.labelZ);
        ctx.font = '800 11.5px ui-sans-serif, system-ui, sans-serif';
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

        if (zoom >= 1.6) {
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
      const next = Math.max(1, Math.min(3.5, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.35 : -0.35);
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
                    {' · '}1.44 km × 1.44 km Open World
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
