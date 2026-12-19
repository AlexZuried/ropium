import * as THREE from 'three';

export interface PbrTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export type PhotogrammetryKind =
  | 'asphalt'
  | 'concrete'
  | 'sand'
  | 'grass'
  | 'rock'
  | 'wood'
  | 'sidewalk'
  | 'facade_tile'
  | 'brick'
  | 'stucco'
  | 'metal';

export interface PhotogrammetryPbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  dispose: () => void;
}

const sharedTexLoader = new THREE.TextureLoader();

/**
 * Loads a real Poly Haven CC0 1K scanned photogrammetry PBR texture set
 * (albedo SRGB + OpenGL tangent-space normal + linear roughness) with RepeatWrapping & anisotropy.
 */
export function loadPhotogrammetryPbrSet(
  kind: PhotogrammetryKind,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): PhotogrammetryPbrSet {
  const prep = (url: string, isColor: boolean): THREE.Texture => {
    const tex = sharedTexLoader.load(url);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };
  const map = prep(`/assets/textures/${kind}_diff.jpg`, true);
  const normalMap = prep(`/assets/textures/${kind}_nor.jpg`, false);
  const roughnessMap = prep(`/assets/textures/${kind}_rough.jpg`, false);
  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Transparent weathered road-marking overlay (tire wear tracks + double-yellow centerline + dashed white lanes) layered cleanly over real Poly Haven asphalt PBR */
export function createRoadMarkingsOverlayTexture(
  maxAnisotropy: number,
  repeatLen: number
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark rubber tire-wear tracks in all 4 lanes for authentic Los Santos road age
  const tireCenters = [0.16, 0.25, 0.34, 0.43, 0.57, 0.66, 0.75, 0.84];
  for (const tc of tireCenters) {
    const gx = tc * w;
    const grad = ctx.createLinearGradient(gx - 10, 0, gx + 10, 0);
    grad.addColorStop(0, 'rgba(12, 14, 18, 0)');
    grad.addColorStop(0.5, 'rgba(12, 14, 18, 0.26)');
    grad.addColorStop(1, 'rgba(12, 14, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 10, 0, 20, h);
  }

  // Concrete edge curb shadow strips
  ctx.fillStyle = 'rgba(20, 22, 26, 0.38)';
  ctx.fillRect(0, 0, 8, h);
  ctx.fillRect(w - 8, 0, 8, h);

  // Slightly weathered painted shoulder white lines
  ctx.fillStyle = 'rgba(226, 228, 226, 0.76)';
  ctx.fillRect(10, 0, 4, h);
  ctx.fillRect(w - 14, 0, 4, h);

  // Double California amber-yellow centerline
  ctx.fillStyle = 'rgba(218, 166, 36, 0.84)';
  ctx.fillRect(122, 0, 4, h);
  ctx.fillRect(130, 0, 4, h);

  // Dashed lane dividers
  ctx.fillStyle = 'rgba(222, 224, 222, 0.68)';
  for (let y = 18; y < h; y += 64) {
    ctx.fillRect(66, y, 4, 28);
    ctx.fillRect(186, y, 4, 28);
  }

  // Subtle asphalt paint chipping speckles so lines look weathered rather than sticker-flat
  for (let i = 0; i < 650; i++) {
    const px = hash2d(i, 5, 19) * w;
    const py = hash2d(i, 9, 29) * h;
    ctx.clearRect(px, py, 2, 2 + hash2d(i, 13, 37) * 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, repeatLen);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Realistic painted weathered concrete garage bay stencil (replaces arcade neon service cylinders) */
export function createServiceBayDecalTexture(
  label: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Corner hazard parking bay brackets
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 14;
  const pad = 42;
  const arm = 96;
  ctx.beginPath();
  ctx.moveTo(pad, pad + arm); ctx.lineTo(pad, pad); ctx.lineTo(pad + arm, pad);
  ctx.moveTo(size - pad - arm, pad); ctx.lineTo(size - pad, pad); ctx.lineTo(size - pad, pad + arm);
  ctx.moveTo(pad, size - pad - arm); ctx.lineTo(pad, size - pad); ctx.lineTo(pad + arm, size - pad);
  ctx.moveTo(size - pad - arm, size - pad); ctx.lineTo(size - pad, size - pad); ctx.lineTo(size - pad, size - pad - arm);
  ctx.stroke();

  // Subtle dashed stall perimeter
  ctx.setLineDash([20, 18]);
  ctx.lineWidth = 5;
  ctx.globalAlpha = 0.45;
  ctx.strokeRect(pad + 14, pad + 14, size - (pad + 14) * 2, size - (pad + 14) * 2);
  ctx.setLineDash([]);

  // Painted concrete stencil text
  ctx.globalAlpha = 0.76;
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 46px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2);

  // Subtle oil/tire wear scuffs over the stencil
  ctx.globalAlpha = 1;
  for (let i = 0; i < 420; i++) {
    const rx = hash2d(i, 3, 211) * size;
    const ry = hash2d(i, 7, 223) * size;
    ctx.clearRect(rx, ry, 2 + hash2d(i, 11, 227) * 5, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Realistic weathered aviation helipad tarmac decal (yellow circle & H, zero neon glow) */
export function createHelipadTarmacTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  // Darkened rubberized concrete pad disc
  const padGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 244);
  padGrad.addColorStop(0, 'rgba(38, 42, 48, 0.94)');
  padGrad.addColorStop(0.86, 'rgba(50, 54, 60, 0.92)');
  padGrad.addColorStop(1, 'rgba(58, 62, 68, 0)');
  ctx.fillStyle = padGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 244, 0, Math.PI * 2);
  ctx.fill();

  // Weathered aviation yellow perimeter ring
  ctx.strokeStyle = 'rgba(218, 174, 46, 0.85)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp weathered white H
  ctx.fillStyle = 'rgba(232, 234, 236, 0.86)';
  ctx.fillRect(cx - 78, cy - 102, 28, 204);
  ctx.fillRect(cx + 50, cy - 102, 28, 204);
  ctx.fillRect(cx - 78, cy - 16, 156, 32);

  // Subtle skid oil stains across painted markings
  for (let i = 0; i < 420; i++) {
    const rx = hash2d(i, 3, 71) * size;
    const ry = hash2d(i, 7, 79) * size;
    const dist = Math.hypot(rx - cx, ry - cy);
    if (dist > 228) continue;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(26, 28, 32, 0.22)' : 'rgba(92, 96, 102, 0.14)';
    ctx.fillRect(rx, ry, 5 + hash2d(i, 11, 83) * 14, 2 + hash2d(i, 13, 89) * 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** High-intensity volumetric ballistic muzzle flash star texture */
export function createMuzzleFlashTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.48);
  core.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.18, 'rgba(255, 240, 175, 0.96)');
  core.addColorStop(0.45, 'rgba(255, 152, 32, 0.65)');
  core.addColorStop(0.75, 'rgba(220, 72, 12, 0.22)');
  core.addColorStop(1, 'rgba(180, 40, 0, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // 6 asymmetric directional flame spikes
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 6; i++) {
    ctx.rotate((Math.PI * 2) / 6 + (i % 2 === 0 ? 0.14 : -0.1));
    const len = size * (i % 2 === 0 ? 0.46 : 0.34);
    const spike = ctx.createLinearGradient(0, 0, len, 0);
    spike.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
    spike.addColorStop(0.45, 'rgba(255, 178, 56, 0.62)');
    spike.addColorStop(1, 'rgba(255, 92, 12, 0.0)');
    ctx.fillStyle = spike;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function hash2d(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Seamless tileable 2D value noise on [0, period) */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const gx = ((x % period) + period) % period;
  const gy = ((y % period) + period) % period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const tx = gx - x0;
  const ty = gy - y0;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const a = hash2d(x0, y0, seed);
  const b = hash2d(x1, y0, seed);
  const c = hash2d(x0, y1, seed);
  const d = hash2d(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Tileable multi-octave FBM noise in [0, 1] */
export function tileFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    val += amp * tileNoise(u * freq, v * freq, freq, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Weathered urban asphalt with subtle oil streaks, aggregate grain, and crack seams */
export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const macro = tileFbm(u, v, 4, 3, 11);
      const grain = tileFbm(u, v, 32, 2, 23);
      const wear = Math.sin(u * Math.PI * 4) * 0.04;
      const base = 36 + macro * 18 + grain * 14 + wear * 20;
      const idx = (y * size + x) * 4;
      d[idx] = Math.max(18, Math.min(82, base));
      d[idx + 1] = Math.max(20, Math.min(86, base + 2));
      d[idx + 2] = Math.max(24, Math.min(92, base + 6));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle weathered tar crack lines
  ctx.strokeStyle = 'rgba(14, 17, 22, 0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    let cx = (i * 47 + 19) % size;
    let cy = (i * 83 + 11) % size;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 8; s++) {
      cx += (hash2d(i, s, 91) - 0.5) * 28;
      cy += 14 + hash2d(s, i, 97) * 14;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  return finalizeTexture(canvas, 28, 28, maxAnisotropy, true);
}

/** Realistic GTA 4-lane weathered highway / boulevard asphalt with wear tracks & crisp painted markings */
export function createRoadStripTexture(maxAnisotropy: number, repeatLen: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const macro = tileFbm(u, v, 4, 3, 41);
      const grain = tileFbm(u, v, 24, 2, 53);
      // Darker tire-wear tracks in the 4 vehicle lanes
      const tireDist = Math.min(
        Math.abs(u - 0.17),
        Math.abs(u - 0.36),
        Math.abs(u - 0.64),
        Math.abs(u - 0.83)
      );
      const tireDark = tireDist < 0.055 ? (1 - tireDist / 0.055) * 9 : 0;
      const base = 30 + macro * 15 + grain * 13 - tireDark;
      const idx = (y * w + x) * 4;
      d[idx] = Math.max(14, Math.min(72, base));
      d[idx + 1] = Math.max(16, Math.min(76, base + 2));
      d[idx + 2] = Math.max(20, Math.min(82, base + 5));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Concrete shoulder strips on outer edges
  ctx.fillStyle = 'rgba(130, 138, 148, 0.24)';
  ctx.fillRect(0, 0, 10, h);
  ctx.fillRect(w - 10, 0, 10, h);

  // Slightly weathered white shoulder lines
  ctx.fillStyle = 'rgba(236, 240, 244, 0.78)';
  ctx.fillRect(12, 0, 4, h);
  ctx.fillRect(w - 16, 0, 4, h);

  // Double amber-yellow highway centerline
  ctx.fillStyle = 'rgba(234, 179, 32, 0.88)';
  ctx.fillRect(122, 0, 4, h);
  ctx.fillRect(130, 0, 4, h);

  // Dashed white lane dividers
  ctx.fillStyle = 'rgba(226, 232, 240, 0.68)';
  for (let y = 16; y < h; y += 64) {
    ctx.fillRect(66, y, 4, 30);
    ctx.fillRect(186, y, 4, 30);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, repeatLen);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Realistic ocean & river water albedo + wave normal/bump texture pair */
export function createWaterTextures(
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
  deepTint: [number, number, number] = [14, 54, 86]
): PbrTexturePair {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const swell = tileFbm(u * 1.0, v * 1.6, 6, 4, 101);
      const chop = tileFbm(u * 2.2, v * 1.4, 12, 3, 137);
      const h = swell * 0.62 + chop * 0.38;
      const crest = Math.max(0, (h - 0.64) / 0.36);

      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(255, deepTint[0] + h * 26 + crest * 52);
      colImg.data[idx + 1] = Math.min(255, deepTint[1] + h * 42 + crest * 64);
      colImg.data[idx + 2] = Math.min(255, deepTint[2] + h * 46 + crest * 58);
      colImg.data[idx + 3] = 255;

      const b = Math.floor(Math.max(0, Math.min(255, h * 255)));
      bumpImg.data[idx] = b;
      bumpImg.data[idx + 1] = b;
      bumpImg.data[idx + 2] = b;
      bumpImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  return {
    map: finalizeTexture(colCanvas, repeatX, repeatY, maxAnisotropy, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, maxAnisotropy, false),
  };
}

/** Realistic Bay County countryside meadow / dry chaparral grass + earth micro-bump */
export function createCountrysideTextures(
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
  lush = false
): PbrTexturePair {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const patch = tileFbm(u, v, 4, 4, 211);
      const tuft = tileFbm(u, v, 24, 3, 229);
      const dryMask = Math.max(0, Math.min(1, (patch - 0.56) * 3.0));

      // Blend rich Southern-California olive meadow with sun-baked dry earth patches
      const grassR = lush ? 58 : 74;
      const grassG = lush ? 94 : 96;
      const grassB = lush ? 46 : 54;
      const soilR = 122;
      const soilG = 104;
      const soilB = 74;

      const r = grassR * (1 - dryMask) + soilR * dryMask + (tuft - 0.5) * 30;
      const g = grassG * (1 - dryMask) + soilG * dryMask + (tuft - 0.5) * 34;
      const b = grassB * (1 - dryMask) + soilB * dryMask + (tuft - 0.5) * 20;

      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.max(20, Math.min(220, r));
      colImg.data[idx + 1] = Math.max(24, Math.min(220, g));
      colImg.data[idx + 2] = Math.max(18, Math.min(200, b));
      colImg.data[idx + 3] = 255;

      const bv = Math.floor(Math.max(0, Math.min(255, (patch * 0.4 + tuft * 0.6) * 255)));
      bumpImg.data[idx] = bv;
      bumpImg.data[idx + 1] = bv;
      bumpImg.data[idx + 2] = bv;
      bumpImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  return {
    map: finalizeTexture(colCanvas, repeatX, repeatY, maxAnisotropy, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, maxAnisotropy, false),
  };
}

/** Realistic wind-rippled Golden Palm Beach sand + fine dune bump map */
export function createBeachSandTextures(
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number
): PbrTexturePair {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const dune = tileFbm(u, v, 4, 3, 307);
      const ripple = 0.5 + 0.5 * Math.sin((u * 18 + dune * 2.2) * Math.PI * 2);
      const grain = tileFbm(u, v, 48, 2, 331);
      const shade = dune * 0.55 + ripple * 0.25 + grain * 0.2;

      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(242, 184 + shade * 40);
      colImg.data[idx + 1] = Math.min(226, 162 + shade * 36);
      colImg.data[idx + 2] = Math.min(182, 118 + shade * 32);
      colImg.data[idx + 3] = 255;

      const bv = Math.floor(Math.max(0, Math.min(255, (ripple * 0.55 + grain * 0.45) * 255)));
      bumpImg.data[idx] = bv;
      bumpImg.data[idx + 1] = bv;
      bumpImg.data[idx + 2] = bv;
      bumpImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  return {
    map: finalizeTexture(colCanvas, repeatX, repeatY, maxAnisotropy, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, maxAnisotropy, false),
  };
}

/** Realistic stratified alpine granite & cliff rock detail map + strong relief bump */
export function createMountainRockTextures(
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number
): PbrTexturePair {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const macro = tileFbm(u, v, 6, 4, 401);
      // Ridged sedimentary strata cracks
      const strata = Math.abs(Math.sin((v * 10 + macro * 2.4) * Math.PI));
      const detail = tileFbm(u, v, 24, 3, 433);
      const crevice = 1 - Math.abs(detail * 2 - 1);
      const val = 0.58 + (macro - 0.5) * 0.34 + (strata - 0.5) * 0.22 - (1 - crevice) * 0.18;

      const idx = (y * size + x) * 4;
      const lum = Math.max(96, Math.min(242, val * 225));
      colImg.data[idx] = lum;
      colImg.data[idx + 1] = Math.max(92, Math.min(238, lum * 0.98));
      colImg.data[idx + 2] = Math.max(88, Math.min(234, lum * 0.94));
      colImg.data[idx + 3] = 255;

      const bv = Math.floor(Math.max(0, Math.min(255, (strata * 0.5 + crevice * 0.5) * 255)));
      bumpImg.data[idx] = bv;
      bumpImg.data[idx + 1] = bv;
      bumpImg.data[idx + 2] = bv;
      bumpImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  return {
    map: finalizeTexture(colCanvas, repeatX, repeatY, maxAnisotropy, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, maxAnisotropy, false),
  };
}

/** Realistic weathered concrete slabs with expansion joints & oil weathering (Industrial, Port, Airport Apron, Tunnel) */
export function createConcreteTextures(
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
  baseTone = 94
): PbrTexturePair {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const stain = tileFbm(u, v, 4, 3, 503);
      const grain = tileFbm(u, v, 32, 2, 521);
      const seam = x % 64 < 2 || y % 64 < 2 ? -22 : 0;
      const vCol = baseTone + (stain - 0.5) * 26 + (grain - 0.5) * 16 + seam;

      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.max(24, Math.min(210, vCol));
      colImg.data[idx + 1] = Math.max(26, Math.min(212, vCol + 2));
      colImg.data[idx + 2] = Math.max(30, Math.min(218, vCol + 5));
      colImg.data[idx + 3] = 255;

      const bv = Math.floor(Math.max(0, Math.min(255, 130 + (grain - 0.5) * 90 + seam * 3)));
      bumpImg.data[idx] = bv;
      bumpImg.data[idx + 1] = bv;
      bumpImg.data[idx + 2] = bv;
      bumpImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  return {
    map: finalizeTexture(colCanvas, repeatX, repeatY, maxAnisotropy, true),
    bumpMap: finalizeTexture(bumpCanvas, repeatX, repeatY, maxAnisotropy, false),
  };
}

/** Realistic weathered airport runway asphalt with rubber tire touchdown skid marks & painted markings */
export function createRunwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Weathered runway tarmac base
  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 6500; i++) {
    const x = hash2d(i, 1, 601) * w;
    const y = hash2d(i, 2, 607) * h;
    const v = 30 + Math.floor(hash2d(i, 3, 613) * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Dark rubber tire skid marks in both touchdown zones
  for (const tzX of [180, w - 180]) {
    for (let s = 0; s < 22; s++) {
      const sy = h * 0.5 + (hash2d(s, tzX, 619) - 0.5) * 76;
      const slen = 60 + hash2d(s, tzX, 631) * 110;
      ctx.fillStyle = 'rgba(10, 12, 16, 0.34)';
      ctx.fillRect(tzX - slen * 0.5, sy, slen, 2.5);
    }
  }

  // Side edge lines
  ctx.fillStyle = 'rgba(235, 240, 246, 0.85)';
  ctx.fillRect(8, 12, w - 16, 5);
  ctx.fillRect(8, h - 17, w - 16, 5);

  // Threshold piano keys at both ends (09L & 27R)
  for (const ex of [22, w - 62]) {
    for (let py = 28; py < h - 36; py += 22) {
      ctx.fillRect(ex, py, 40, 11);
    }
  }

  // Aiming point blocks
  ctx.fillRect(150, 56, 52, 20);
  ctx.fillRect(150, h - 76, 52, 20);
  ctx.fillRect(w - 202, 56, 52, 20);
  ctx.fillRect(w - 202, h - 76, 52, 20);

  // Dashed centerline
  for (let cx = 110; cx < w - 110; cx += 46) {
    ctx.fillRect(cx, h * 0.5 - 3, 24, 6);
  }

  // Runway numbers
  ctx.fillStyle = 'rgba(240, 244, 248, 0.88)';
  ctx.font = 'bold 34px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(96, h * 0.5);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('09L', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(w - 96, h * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('27R', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Corrugated shipping container steel bump + weathered plank texture */
export function createCorrugatedBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < size; x++) {
    const rib = Math.floor((0.5 + 0.5 * Math.sin((x / size) * Math.PI * 24)) * 210 + 25);
    ctx.fillStyle = `rgb(${rib},${rib},${rib})`;
    ctx.fillRect(x, 0, 1, size);
  }
  // Top & bottom structural frame rails
  ctx.fillStyle = 'rgb(230,230,230)';
  ctx.fillRect(0, 0, size, 10);
  ctx.fillRect(0, size - 10, size, 10);
  return finalizeTexture(canvas, 2, 1, maxAnisotropy, false);
}

/** Weathered coastal timber planks for Del Verano Pier & Mirror Lake dock */
export function createTimberDeckTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6f533a';
  ctx.fillRect(0, 0, size, size);

  const planks = 16;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const tone = 92 + Math.floor(hash2d(i, 7, 709) * 34);
    ctx.fillStyle = `rgb(${tone + 18}, ${tone - 4}, ${tone - 26})`;
    ctx.fillRect(i * pw + 1, 0, pw - 2, size);
    ctx.fillStyle = 'rgba(28, 18, 10, 0.55)';
    ctx.fillRect(i * pw, 0, 1.5, size);
  }
  return finalizeTexture(canvas, 18, 2, maxAnisotropy, true);
}

export function createFacadeTexture(
  baseHex: string,
  warmRatio: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  const cols = 8;
  const rows = 20;
  const padX = 6;
  const padY = 5;
  const cellW = 256 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random();
      if (lit < 0.34) {
        ctx.fillStyle = lit < 0.34 * warmRatio ? '#fbbf24' : '#38bdf8';
        ctx.globalAlpha = 0.55 + Math.random() * 0.4;
      } else {
        ctx.fillStyle = '#0b1324';
        ctx.globalAlpha = 0.85;
      }
      ctx.fillRect(
        c * cellW + padX,
        r * cellH + padY,
        cellW - padX * 2,
        cellH - padY * 2
      );
    }
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let r = 0; r < rows; r += 4) {
    ctx.fillRect(0, r * cellH, 256, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
