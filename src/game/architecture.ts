import * as THREE from 'three';
import type { BuildingCollider } from './city';

export type FacadeStyle =
  | 'glass_blue'
  | 'glass_bronze'
  | 'glass_silver'
  | 'ribbon_concrete'
  | 'limestone'
  | 'brick_loft'
  | 'coastal_stucco'
  | 'industrial_steel';

export interface FacadePbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface ArchitecturePalette {
  facades: Record<FacadeStyle, FacadePbrSet>;
  storefrontMat: THREE.MeshStandardMaterial;
  concreteTrimMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  roofTarMat: THREE.MeshStandardMaterial;
  terracottaRoofMat: THREE.MeshStandardMaterial;
  stuccoWallMat: THREE.MeshStandardMaterial;
  glassRailingMat: THREE.MeshStandardMaterial;
  poolWaterMat: THREE.MeshStandardMaterial;
  awningMats: THREE.MeshStandardMaterial[];
  beaconRedMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Generates crisp 1024px architectural PBR curtain-wall / facade textures
 * with physically separate matte spandrels/mullions and low-roughness sky-mirroring glass panes.
 */
function buildFacadePbrSet(
  style: FacadeStyle,
  maxAnisotropy: number,
  seed: number
): FacadePbrSet {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  const metCanvas = document.createElement('canvas');
  const nrmCanvas = document.createElement('canvas');
  colCanvas.width = rghCanvas.width = metCanvas.width = nrmCanvas.width = size;
  colCanvas.height = rghCanvas.height = metCanvas.height = nrmCanvas.height = size;

  const colCtx = colCanvas.getContext('2d')!;
  const rghCtx = rghCanvas.getContext('2d')!;
  const metCtx = metCanvas.getContext('2d')!;
  const nrmCtx = nrmCanvas.getContext('2d')!;

  const cfg: Record<
    FacadeStyle,
    {
      cols: number;
      rows: number;
      frameX: number;
      spandrelY: number;
      frameColor: string;
      spandrelColor: string;
      glassBase: [number, number, number];
      glassMetal: number;
      glassRough: number;
      frameRough: number;
      litChance: number;
      warmTint: number;
      isCorrugated?: boolean;
    }
  > = {
    glass_blue: {
      cols: 8,
      rows: 8,
      frameX: 5,
      spandrelY: 14,
      frameColor: '#252e3a',
      spandrelColor: '#1d2734',
      glassBase: [46, 76, 108],
      glassMetal: 0.72,
      glassRough: 0.09,
      frameRough: 0.56,
      litChance: 0.22,
      warmTint: 0.5,
    },
    glass_bronze: {
      cols: 8,
      rows: 8,
      frameX: 6,
      spandrelY: 16,
      frameColor: '#3a3028',
      spandrelColor: '#2a221c',
      glassBase: [82, 68, 56],
      glassMetal: 0.68,
      glassRough: 0.11,
      frameRough: 0.58,
      litChance: 0.2,
      warmTint: 0.85,
    },
    glass_silver: {
      cols: 10,
      rows: 8,
      frameX: 4,
      spandrelY: 12,
      frameColor: '#8d96a2',
      spandrelColor: '#596370',
      glassBase: [78, 96, 114],
      glassMetal: 0.78,
      glassRough: 0.07,
      frameRough: 0.42,
      litChance: 0.18,
      warmTint: 0.35,
    },
    ribbon_concrete: {
      cols: 6,
      rows: 8,
      frameX: 6,
      spandrelY: 26,
      frameColor: '#a8a59e',
      spandrelColor: '#b7b3ab',
      glassBase: [38, 50, 62],
      glassMetal: 0.55,
      glassRough: 0.12,
      frameRough: 0.88,
      litChance: 0.24,
      warmTint: 0.6,
    },
    limestone: {
      cols: 6,
      rows: 6,
      frameX: 16,
      spandrelY: 26,
      frameColor: '#c9bfae',
      spandrelColor: '#beb3a0',
      glassBase: [36, 46, 56],
      glassMetal: 0.42,
      glassRough: 0.15,
      frameRough: 0.9,
      litChance: 0.22,
      warmTint: 0.75,
    },
    brick_loft: {
      cols: 6,
      rows: 6,
      frameX: 18,
      spandrelY: 28,
      frameColor: '#7a483a',
      spandrelColor: '#6d3f32',
      glassBase: [34, 42, 50],
      glassMetal: 0.35,
      glassRough: 0.16,
      frameRough: 0.92,
      litChance: 0.28,
      warmTint: 0.9,
    },
    coastal_stucco: {
      cols: 5,
      rows: 6,
      frameX: 14,
      spandrelY: 28,
      frameColor: '#dfd9ce',
      spandrelColor: '#d7d0c3',
      glassBase: [48, 68, 82],
      glassMetal: 0.48,
      glassRough: 0.12,
      frameRough: 0.9,
      litChance: 0.26,
      warmTint: 0.8,
    },
    industrial_steel: {
      cols: 4,
      rows: 4,
      frameX: 8,
      spandrelY: 40,
      frameColor: '#69727c',
      spandrelColor: '#5c6570',
      glassBase: [34, 44, 52],
      glassMetal: 0.38,
      glassRough: 0.22,
      frameRough: 0.78,
      litChance: 0.12,
      warmTint: 0.4,
      isCorrugated: true,
    },
  };

  const c = cfg[style];

  // Fill matte base frame/spandrel
  colCtx.fillStyle = c.spandrelColor;
  colCtx.fillRect(0, 0, size, size);

  const frV = Math.round(c.frameRough * 255);
  rghCtx.fillStyle = `rgb(${frV},${frV},${frV})`;
  rghCtx.fillRect(0, 0, size, size);

  const fmV = style === 'industrial_steel' ? 140 : style === 'glass_silver' ? 150 : 38;
  metCtx.fillStyle = `rgb(${fmV},${fmV},${fmV})`;
  metCtx.fillRect(0, 0, size, size);

  // Neutral normal base
  nrmCtx.fillStyle = 'rgb(128,128,255)';
  nrmCtx.fillRect(0, 0, size, size);

  // Subtle architectural masonry/stucco grain or industrial corrugation
  if (c.isCorrugated) {
    for (let x = 0; x < size; x += 8) {
      colCtx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      colCtx.fillRect(x, 0, 4, size);
      nrmCtx.fillStyle = x % 16 === 0 ? 'rgb(154,128,250)' : 'rgb(102,128,250)';
      nrmCtx.fillRect(x, 0, 4, size);
    }
  } else {
    for (let i = 0; i < 650; i++) {
      const gx = Math.floor(hash2(i, 1, seed) * size);
      const gy = Math.floor(hash2(i, 2, seed) * size);
      const gw = 4 + Math.floor(hash2(i, 3, seed) * 20);
      const gh = 2 + Math.floor(hash2(i, 4, seed) * 8);
      const dark = hash2(i, 5, seed) > 0.5;
      colCtx.fillStyle = dark ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
      colCtx.fillRect(gx, gy, gw, gh);
    }
    if (style === 'brick_loft') {
      // Crisp coursed brick lines
      for (let by = 0; by < size; by += 8) {
        colCtx.fillStyle = 'rgba(220,210,198,0.16)';
        colCtx.fillRect(0, by, size, 1);
        const offset = (by / 8) % 2 === 0 ? 0 : 12;
        for (let bx = offset; bx < size; bx += 24) {
          colCtx.fillRect(bx, by, 1, 8);
          const shade = (hash2(bx, by, seed) - 0.5) * 0.14;
          colCtx.fillStyle = shade > 0 ? `rgba(255,200,170,${shade})` : `rgba(20,10,8,${-shade})`;
          colCtx.fillRect(bx + 1, by + 1, 22, 6);
        }
      }
    }
  }

  const cellW = size / c.cols;
  const cellH = size / c.rows;

  // Draw individual recessed window panes with blinds, sky-reflection gradient & interior depth
  for (let row = 0; row < c.rows; row++) {
    for (let col = 0; col < c.cols; col++) {
      const x = Math.round(col * cellW + c.frameX);
      const y = Math.round(row * cellH + c.spandrelY * 0.5);
      const w = Math.max(4, Math.round(cellW - c.frameX * 2));
      const h = Math.max(6, Math.round(cellH - c.spandrelY));

      // Subtle spandrel band separation
      colCtx.fillStyle = 'rgba(0,0,0,0.16)';
      colCtx.fillRect(Math.round(col * cellW), Math.round(row * cellH), Math.ceil(cellW), 2);
      colCtx.fillStyle = 'rgba(255,255,255,0.06)';
      colCtx.fillRect(Math.round(col * cellW), Math.round(row * cellH + 2), Math.ceil(cellW), 1);

      const n1 = hash2(col, row, seed + 17);
      const n2 = hash2(col, row, seed + 93);
      const isLit = n1 < c.litChance;
      const hasBlind = n2 > 0.55;

      // Sky-tinted base glass gradient
      const [br, bg, bb] = c.glassBase;
      const grad = colCtx.createLinearGradient(x, y, x, y + h);
      const shift = (n2 - 0.5) * 20;
      if (isLit) {
        const wr = Math.round(168 + c.warmTint * 48);
        const wg = Math.round(156 + c.warmTint * 24);
        const wb = Math.round(138 - c.warmTint * 24);
        grad.addColorStop(0, `rgb(${Math.round(br + 18)},${Math.round(bg + 22)},${Math.round(bb + 26)})`);
        grad.addColorStop(0.55, `rgb(${wr},${wg},${wb})`);
        grad.addColorStop(1, `rgb(${Math.round(wr * 0.72)},${Math.round(wg * 0.7)},${Math.round(wb * 0.65)})`);
      } else {
        grad.addColorStop(0, `rgb(${Math.min(255, Math.max(12, br + 24 + shift))},${Math.min(255, Math.max(16, bg + 28 + shift))},${Math.min(255, Math.max(20, bb + 34 + shift))})`);
        grad.addColorStop(0.5, `rgb(${Math.min(255, Math.max(8, br + shift))},${Math.min(255, Math.max(10, bg + shift))},${Math.min(255, Math.max(14, bb + shift))})`);
        grad.addColorStop(1, `rgb(${Math.max(6, br - 16)},${Math.max(8, bg - 16)},${Math.max(12, bb - 12)})`);
      }
      colCtx.fillStyle = grad;
      colCtx.fillRect(x, y, w, h);

      // Subtle interior floor-slab/blind shadows for believable 3D office depth
      if (hasBlind && !isLit) {
        const blindH = Math.round(h * (0.28 + n1 * 0.34));
        colCtx.fillStyle = 'rgba(215,212,205,0.22)';
        colCtx.fillRect(x, y, w, blindH);
        for (let by = y + 3; by < y + blindH; by += 4) {
          colCtx.fillStyle = 'rgba(0,0,0,0.12)';
          colCtx.fillRect(x, by, w, 1);
        }
      }

      // Faint diagonal architectural glass sky reflection streak
      colCtx.fillStyle = 'rgba(210,232,250,0.08)';
      colCtx.fillRect(x, y + 2, Math.max(2, Math.round(w * 0.25)), Math.max(2, Math.round(h * 0.72)));

      // Crisp mullion divider inside wider windows
      if (w >= 34 && style !== 'industrial_steel') {
        colCtx.fillStyle = c.frameColor;
        colCtx.fillRect(Math.round(x + w * 0.5) - 1, y, 2, h);
        rghCtx.fillStyle = `rgb(${frV},${frV},${frV})`;
        rghCtx.fillRect(Math.round(x + w * 0.5) - 1, y, 2, h);
      }

      // Recessed window shadow bevel
      colCtx.fillStyle = 'rgba(0,0,0,0.34)';
      colCtx.fillRect(x, y, w, 2);
      colCtx.fillRect(x, y, 2, h);
      // Bottom window sill highlight
      colCtx.fillStyle = 'rgba(255,255,255,0.16)';
      colCtx.fillRect(x, y + h - 1, w, 1);

      // Roughness: crisp mirror-like glass vs matte stone/aluminum frame
      const grV = Math.round(c.glassRough * 255);
      rghCtx.fillStyle = `rgb(${grV},${grV},${grV})`;
      rghCtx.fillRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));

      // Metalness: reflective coated curtain-wall glass
      const gmV = Math.round(c.glassMetal * 255);
      metCtx.fillStyle = `rgb(${gmV},${gmV},${gmV})`;
      metCtx.fillRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));

      // Recessed normal bevel edges so sunlight catches every window ledge!
      nrmCtx.fillStyle = 'rgb(128,80,240)'; // top recessed edge
      nrmCtx.fillRect(x, y, w, 2);
      nrmCtx.fillStyle = 'rgb(128,176,240)'; // bottom protruding sill
      nrmCtx.fillRect(x, y + h - 2, w, 2);
      nrmCtx.fillStyle = 'rgb(80,128,240)'; // left edge
      nrmCtx.fillRect(x, y, 2, h);
      nrmCtx.fillStyle = 'rgb(176,128,240)'; // right edge
      nrmCtx.fillRect(x + w - 2, y, 2, h);
    }
  }

  const makeTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const map = makeTex(colCanvas, true);
  const normalMap = makeTex(nrmCanvas, false);
  const roughnessMap = makeTex(rghCanvas, false);
  const metalnessMap = makeTex(metCanvas, false);

  const material = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap,
    metalnessMap,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: style.startsWith('glass_') ? 1.45 : 0.9,
  });

  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    material,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
      material.dispose();
    },
  };
}

export function createArchitecturePalette(maxAnisotropy: number): ArchitecturePalette {
  const styles: FacadeStyle[] = [
    'glass_blue',
    'glass_bronze',
    'glass_silver',
    'ribbon_concrete',
    'limestone',
    'brick_loft',
    'coastal_stucco',
    'industrial_steel',
  ];
  const facades = {} as Record<FacadeStyle, FacadePbrSet>;
  styles.forEach((s, idx) => {
    facades[s] = buildFacadePbrSet(s, maxAnisotropy, 100 + idx * 31);
  });

  const storefrontMat = new THREE.MeshStandardMaterial({
    color: 0x1c2836,
    roughness: 0.14,
    metalness: 0.65,
    envMapIntensity: 1.35,
  });
  const concreteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xbab6ae,
    roughness: 0.88,
    metalness: 0.05,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2c343e,
    roughness: 0.45,
    metalness: 0.68,
  });
  const roofTarMat = new THREE.MeshStandardMaterial({
    color: 0x45494e,
    roughness: 0.94,
    metalness: 0.04,
  });
  const terracottaRoofMat = new THREE.MeshStandardMaterial({
    color: 0x9b5336,
    roughness: 0.86,
    metalness: 0.04,
  });
  const stuccoWallMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd2,
    roughness: 0.92,
    metalness: 0.02,
  });
  const glassRailingMat = new THREE.MeshStandardMaterial({
    color: 0x7cb0cc,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.52,
  });
  const poolWaterMat = new THREE.MeshStandardMaterial({
    color: 0x1f9ab8,
    roughness: 0.08,
    metalness: 0.2,
    envMapIntensity: 1.4,
  });
  const awningMats = [
    new THREE.MeshStandardMaterial({ color: 0x7f2626, roughness: 0.85, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x1e3f5a, roughness: 0.85, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x244736, roughness: 0.85, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.85, metalness: 0.05 }),
  ];
  const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

  return {
    facades,
    storefrontMat,
    concreteTrimMat,
    darkSteelMat,
    roofTarMat,
    terracottaRoofMat,
    stuccoWallMat,
    glassRailingMat,
    poolWaterMat,
    awningMats,
    beaconRedMat,
    dispose: () => {
      styles.forEach((s) => facades[s].dispose());
      storefrontMat.dispose();
      concreteTrimMat.dispose();
      darkSteelMat.dispose();
      roofTarMat.dispose();
      terracottaRoofMat.dispose();
      stuccoWallMat.dispose();
      glassRailingMat.dispose();
      poolWaterMat.dispose();
      awningMats.forEach((m) => m.dispose());
      beaconRedMat.dispose();
    },
  };
}

/** Creates a box mesh with UV repeat scaled strictly by world meters (no stretched Minecraft textures!) */
function makeMetricBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  tileMetersX = 18,
  tileMetersY = 22
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z (4 verts each)
  const faceDims: Array<[number, number]> = [
    [d / tileMetersX, h / tileMetersY],
    [d / tileMetersX, h / tileMetersY],
    [w / tileMetersX, d / tileMetersX],
    [w / tileMetersX, d / tileMetersX],
    [w / tileMetersX, h / tileMetersY],
    [w / tileMetersX, h / tileMetersY],
  ];
  for (let f = 0; f < 6; f++) {
    const sx = faceDims[f][0];
    const sy = faceDims[f][1];
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * sx, uv.getY(idx) * sy);
    }
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addCollider(
  colliders: BuildingCollider[],
  cx: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  baseY = 0
) {
  colliders.push({
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: baseY,
    maxY: baseY + h,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    center: new THREE.Vector3(cx, baseY + h / 2, cz),
    width: w,
    depth: d,
  });
}

function addRooftopMechanicals(
  group: THREE.Group,
  palette: ArchitecturePalette,
  w: number,
  d: number,
  topY: number,
  seed: number,
  addHelipad = false,
  helipadMat?: THREE.Material
) {
  // Perimeter parapet wall so roof never looks like a bare flat slab
  const parapetH = 0.85;
  const pt = 0.45;
  const pN = new THREE.Mesh(new THREE.BoxGeometry(w, parapetH, pt), palette.concreteTrimMat);
  pN.position.set(0, topY + parapetH / 2, -d / 2 + pt / 2);
  const pS = pN.clone();
  pS.position.z = d / 2 - pt / 2;
  const pE = new THREE.Mesh(new THREE.BoxGeometry(pt, parapetH, d), palette.concreteTrimMat);
  pE.position.set(w / 2 - pt / 2, topY + parapetH / 2, 0);
  const pW = pE.clone();
  pW.position.x = -w / 2 + pt / 2;
  group.add(pN, pS, pE, pW);

  if (addHelipad && helipadMat) {
    const padSize = Math.min(w, d) * 0.72;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(padSize, padSize), helipadMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, topY + 0.08, 0);
    pad.receiveShadow = true;
    group.add(pad);
    return;
  }

  // Mechanical penthouse housing elevator core + HVAC chillers
  if (w > 10 && d > 10) {
    const pw = w * (0.34 + hash2(seed, 1, 7) * 0.16);
    const pd = d * (0.34 + hash2(seed, 2, 7) * 0.16);
    const ph = 2.6 + hash2(seed, 3, 7) * 2.8;
    const pent = makeMetricBox(pw, ph, pd, palette.concreteTrimMat, 12, 12);
    pent.position.set(
      (hash2(seed, 4, 7) - 0.5) * w * 0.18,
      topY + ph / 2,
      (hash2(seed, 5, 7) - 0.5) * d * 0.18
    );
    group.add(pent);

    // Rooftop chiller units & duct boxes
    const units = 2 + Math.floor(hash2(seed, 6, 7) * 3);
    for (let u = 0; u < units; u++) {
      const uw = 1.6 + hash2(seed, u, 19) * 1.4;
      const ud = 1.2 + hash2(seed, u, 29) * 1.2;
      const uh = 0.9 + hash2(seed, u, 37) * 0.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(uw, uh, ud), palette.darkSteelMat);
      box.position.set(
        (hash2(seed, u, 41) - 0.5) * (w - uw - 2.4),
        topY + uh / 2,
        (hash2(seed, u, 43) - 0.5) * (d - ud - 2.4)
      );
      box.castShadow = true;
      group.add(box);
    }
  }
}

export interface SkyscraperOptions {
  x: number;
  z: number;
  baseY: number;
  width: number;
  depth: number;
  height: number;
  style: FacadeStyle;
  seed: number;
  tiers?: 2 | 3 | 4;
  hasSpire?: boolean;
  hasHelipad?: boolean;
  helipadMat?: THREE.Material;
}

/**
 * Multi-tier GTA V-style architectural skyscraper with street-level retail podium,
 * structural colonnade, setbacks with crisp concrete cornice ledges, vertical curtain-wall fins,
 * rooftop mechanical penthouse, and optional aviation spire or helipad.
 */
export function buildRealisticSkyscraper(
  root: THREE.Group,
  colliders: BuildingCollider[],
  palette: ArchitecturePalette,
  opts: SkyscraperOptions
): THREE.Group {
  const { x, z, baseY, width, depth, height, style, seed } = opts;
  const tiers = opts.tiers ?? (height > 62 ? 3 : 2);
  const group = new THREE.Group();
  group.position.set(x, baseY, z);

  const facadeMat = palette.facades[style].material;
  const podiumH = Math.min(9.5, Math.max(5.8, height * 0.14));

  // 1. Street-front Retail Podium + Recessed Glass Storefronts + Awning Canopy
  const podiumCore = makeMetricBox(width - 0.6, podiumH, depth - 0.6, palette.storefrontMat, 10, 8);
  podiumCore.position.y = podiumH / 2;
  group.add(podiumCore);

  // Stone structural piers wrapping the podium corners and perimeter bays
  const colThick = 1.05;
  const numX = Math.max(2, Math.floor(width / 6.5));
  const numZ = Math.max(2, Math.floor(depth / 6.5));
  for (let i = 0; i <= numX; i++) {
    const px = -width / 2 + 0.5 + (i / numX) * (width - 1.0);
    const pierF = new THREE.Mesh(
      new THREE.BoxGeometry(colThick, podiumH, colThick),
      palette.concreteTrimMat
    );
    pierF.position.set(px, podiumH / 2, depth / 2 - 0.3);
    pierF.castShadow = true;
    const pierB = pierF.clone();
    pierB.position.z = -depth / 2 + 0.3;
    group.add(pierF, pierB);
  }
  for (let j = 1; j < numZ; j++) {
    const pz = -depth / 2 + 0.5 + (j / numZ) * (depth - 1.0);
    const pierL = new THREE.Mesh(
      new THREE.BoxGeometry(colThick, podiumH, colThick),
      palette.concreteTrimMat
    );
    pierL.position.set(-width / 2 + 0.3, podiumH / 2, pz);
    const pierR = pierL.clone();
    pierR.position.x = width / 2 - 0.3;
    group.add(pierL, pierR);
  }

  // Podium cornice slab & dark steel entrance canopy
  const podiumSlab = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.7, 0.7, depth + 0.7),
    palette.concreteTrimMat
  );
  podiumSlab.position.y = podiumH;
  podiumSlab.castShadow = true;
  podiumSlab.receiveShadow = true;
  group.add(podiumSlab);

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.62, 0.32, 2.3),
    palette.darkSteelMat
  );
  canopy.position.set(0, 3.85, depth / 2 + 1.0);
  canopy.castShadow = true;
  group.add(canopy);

  addCollider(colliders, x, z, width, podiumH, depth, baseY);

  // 2. Stepped Architectural Tower Shaft Tiers
  let curY = podiumH;
  let curW = width * 0.88;
  let curD = depth * 0.88;
  const remainingH = Math.max(8, height - podiumH);
  const tierFracs =
    tiers === 4
      ? [0.4, 0.28, 0.2, 0.12]
      : tiers === 3
        ? [0.52, 0.31, 0.17]
        : [0.68, 0.32];

  for (let t = 0; t < tierFracs.length; t++) {
    const th = remainingH * tierFracs[t];
    const shaft = makeMetricBox(curW, th, curD, facadeMat, 18, 22);
    shaft.position.y = curY + th / 2;
    group.add(shaft);

    // Architectural corner vertical fins for real skyscraper silhouette break-up
    if (style.startsWith('glass_') && t < 2) {
      const finSize = 0.7;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const fin = new THREE.Mesh(
            new THREE.BoxGeometry(finSize, th, finSize),
            palette.darkSteelMat
          );
          fin.position.set(sx * (curW / 2 - 0.12), curY + th / 2, sz * (curD / 2 - 0.12));
          group.add(fin);
        }
      }
    }

    // Horizontal belt cornice at every setback
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(curW + 0.55, 0.55, curD + 0.55),
      t === tierFracs.length - 1 ? palette.concreteTrimMat : palette.darkSteelMat
    );
    belt.position.y = curY + th;
    belt.castShadow = true;
    belt.receiveShadow = true;
    group.add(belt);

    addCollider(colliders, x, z, curW, th, curD, baseY + curY);

    curY += th;
    if (t < tierFracs.length - 1) {
      curW *= 0.8 + hash2(seed, t, 55) * 0.08;
      curD *= 0.8 + hash2(seed, t, 61) * 0.08;
    }
  }

  // Dark tar roof deck
  const roof = new THREE.Mesh(
    new THREE.PlaneGeometry(curW - 0.6, curD - 0.6),
    palette.roofTarMat
  );
  roof.rotation.x = -Math.PI / 2;
  roof.position.y = curY + 0.29;
  roof.receiveShadow = true;
  group.add(roof);

  addRooftopMechanicals(
    group,
    palette,
    curW,
    curD,
    curY + 0.28,
    seed,
    opts.hasHelipad,
    opts.helipadMat
  );

  // 3. Tall architectural spire + aviation warning beacon
  if (opts.hasSpire && !opts.hasHelipad) {
    const spireH = 12 + hash2(seed, 9, 99) * 18;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(curW * 0.14, curW * 0.3, 4.2, 4),
      palette.darkSteelMat
    );
    crown.rotation.y = Math.PI / 4;
    crown.position.y = curY + 2.3;
    crown.castShadow = true;
    group.add(crown);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.55, spireH, 6),
      palette.darkSteelMat
    );
    spire.position.y = curY + 4.2 + spireH / 2;
    group.add(spire);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), palette.beaconRedMat);
    beacon.position.y = curY + 4.2 + spireH + 0.2;
    group.add(beacon);
  }

  root.add(group);
  return group;
}

/** Realistic street-front mid-rise commercial/apartment building with awnings, balconies & parapet */
export function buildMidRiseBuilding(
  root: THREE.Group,
  colliders: BuildingCollider[],
  palette: ArchitecturePalette,
  x: number,
  z: number,
  baseY: number,
  w: number,
  d: number,
  h: number,
  style: FacadeStyle,
  seed: number,
  addBalconies = false
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);

  // Ground-floor retail band
  const shopH = Math.min(4.6, h * 0.28);
  const shop = makeMetricBox(w - 0.1, shopH, d - 0.1, palette.storefrontMat, 10, 6);
  shop.position.y = shopH / 2;
  group.add(shop);

  // Upper facade body
  const upperH = Math.max(4, h - shopH);
  const upper = makeMetricBox(w, upperH, d, palette.facades[style].material, 16, 18);
  upper.position.y = shopH + upperH / 2;
  group.add(upper);

  // Crisp cornice trim separating ground retail & rooftop
  const trimMid = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.45, 0.4, d + 0.45),
    palette.concreteTrimMat
  );
  trimMid.position.y = shopH;
  group.add(trimMid);

  const trimTop = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.55, 0.52, d + 0.55),
    palette.concreteTrimMat
  );
  trimTop.position.y = h;
  group.add(trimTop);

  // Fabric retail awning on front facade
  const awningMat = palette.awningMats[seed % palette.awningMats.length];
  const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.22, 1.5), awningMat);
  awning.position.set(0, 3.25, d / 2 + 0.65);
  awning.rotation.x = 0.24;
  awning.castShadow = true;
  group.add(awning);

  // Optional coastal/residential glass balconies
  if (addBalconies && h >= 12) {
    const floors = Math.floor((upperH - 1.5) / 3.4);
    for (let fl = 0; fl < Math.min(5, floors); fl++) {
      const by = shopH + 1.8 + fl * 3.4;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, 0.22, 1.35),
        palette.concreteTrimMat
      );
      slab.position.set(0, by, d / 2 + 0.6);
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.84, 0.92, 0.08),
        palette.glassRailingMat
      );
      rail.position.set(0, by + 0.56, d / 2 + 1.22);
      group.add(slab, rail);
    }
  }

  addRooftopMechanicals(group, palette, w, d, h + 0.24, seed, false);
  addCollider(colliders, x, z, w, h, d, baseY);

  root.add(group);
  return group;
}

/** Realistic Vinecrest Hills luxury California stucco villa with pitched terracotta roof, garage & pool */
export function buildLuxuryVilla(
  root: THREE.Group,
  colliders: BuildingCollider[],
  palette: ArchitecturePalette,
  x: number,
  z: number,
  baseY: number,
  rotY: number,
  seed: number
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);
  group.rotation.y = rotY;

  const mainW = 14 + hash2(seed, 1, 13) * 3;
  const mainD = 10 + hash2(seed, 2, 13) * 2.5;
  const mainH = 7.4;

  // Main two-story stucco volume
  const body = makeMetricBox(mainW, mainH, mainD, palette.facades.coastal_stucco.material, 10, 8);
  body.position.set(0, mainH / 2, -1.5);
  group.add(body);

  // Pitched terracotta hip/gable roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(mainW, mainD) * 0.74, 3.2, 4),
    palette.terracottaRoofMat
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(mainW / Math.max(mainW, mainD), 1, mainD / Math.max(mainW, mainD));
  roof.position.set(0, mainH + 1.55, -1.5);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Side attached garage wing
  const garage = makeMetricBox(6.8, 4.0, 7.2, palette.stuccoWallMat, 8, 6);
  garage.position.set(-mainW / 2 - 2.6, 2.0, 0.4);
  group.add(garage);
  const gDoor = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.8, 0.14), palette.darkSteelMat);
  gDoor.position.set(-mainW / 2 - 2.6, 1.4, 4.02);
  group.add(gDoor);

  // Rear turquoise swimming pool with stone coping
  const poolDeck = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.16, 6.0),
    palette.concreteTrimMat
  );
  poolDeck.position.set(2.5, 0.08, 6.2);
  poolDeck.receiveShadow = true;
  const poolWater = new THREE.Mesh(
    new THREE.PlaneGeometry(7.8, 4.4),
    palette.poolWaterMat
  );
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(2.5, 0.18, 6.2);
  group.add(poolDeck, poolWater);

  // World-space collider approximation
  const cW = Math.abs(Math.cos(rotY)) * mainW + Math.abs(Math.sin(rotY)) * mainD;
  const cD = Math.abs(Math.sin(rotY)) * mainW + Math.abs(Math.cos(rotY)) * mainD;
  addCollider(colliders, x, z, cW, mainH, cD, baseY);

  root.add(group);
  return group;
}

/** Realistic industrial warehouse with corrugated steel walls, roll-up bays & loading canopy */
export function buildIndustrialWarehouse(
  root: THREE.Group,
  colliders: BuildingCollider[],
  palette: ArchitecturePalette,
  x: number,
  z: number,
  baseY: number,
  w: number,
  d: number,
  h: number
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);

  const body = makeMetricBox(w, h, d, palette.facades.industrial_steel.material, 14, 10);
  body.position.y = h / 2;
  group.add(body);

  // Low-slope standing-seam roof cap
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.9, 0.55, d + 0.9),
    palette.roofTarMat
  );
  roof.position.y = h + 0.25;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Corrugated steel roll-up loading bay doors
  const bayCount = Math.max(2, Math.floor(w / 9));
  for (let i = 0; i < bayCount; i++) {
    const bx = -w / 2 + ((i + 0.5) / bayCount) * w;
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 0.16), palette.darkSteelMat);
    door.position.set(bx, 2.1, d / 2 + 0.08);
    group.add(door);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.28, 1.4), palette.concreteTrimMat);
    hood.position.set(bx, 4.4, d / 2 + 0.65);
    group.add(hood);
  }

  addCollider(colliders, x, z, w, h, d, baseY);
  root.add(group);
  return group;
}

/** Realistic Metropolis Sports Arena / Stadium replacing the blurry low-poly GLB */
export function buildRealisticArena(
  root: THREE.Group,
  colliders: BuildingCollider[],
  palette: ArchitecturePalette,
  x: number,
  z: number,
  baseY: number,
  radiusX: number,
  radiusZ: number,
  height: number
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, baseY, z);

  // Outer stepped concrete bowl
  const bowlGeo = new THREE.CylinderGeometry(1.0, 0.92, height, 32);
  const bowl = new THREE.Mesh(bowlGeo, palette.concreteTrimMat);
  bowl.scale.set(radiusX, 1, radiusZ);
  bowl.position.y = height / 2;
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  group.add(bowl);

  // Illuminated glass concourse band
  const glassBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 1.02, height * 0.28, 32),
    palette.facades.glass_silver.material
  );
  glassBand.scale.set(radiusX, 1, radiusZ);
  glassBand.position.y = height * 0.58;
  group.add(glassBand);

  // Steel ribbed roof canopy ring
  const roofRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.14, 10, 32),
    palette.darkSteelMat
  );
  roofRing.rotation.x = Math.PI / 2;
  roofRing.scale.set(radiusX, radiusZ, 0.45);
  roofRing.position.y = height + 0.6;
  group.add(roofRing);

  const roofCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.92, 2.2, 32),
    palette.roofTarMat
  );
  roofCap.scale.set(radiusX, 1, radiusZ);
  roofCap.position.y = height + 0.5;
  roofCap.castShadow = true;
  group.add(roofCap);

  // Exterior structural ribs
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, height + 1.2, 2.0), palette.darkSteelMat);
    rib.position.set(Math.cos(a) * radiusX * 0.99, height / 2, Math.sin(a) * radiusZ * 0.99);
    rib.rotation.y = -a + Math.PI / 2;
    group.add(rib);
  }

  addCollider(colliders, x, z, radiusX * 1.75, height, radiusZ * 1.75, baseY);
  root.add(group);
  return group;
}
