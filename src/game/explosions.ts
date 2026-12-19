import * as THREE from 'three';

export type ExplosionKind = 'fire' | 'plasma' | 'slam' | 'splash';

interface BillboardPart {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  rotSpeed: number;
  startOpacity: number;
  isFire: boolean;
  isPlasma: boolean;
  isSplash: boolean;
}

interface DebrisPart {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  life: number;
  isEmber: boolean;
}

interface ScorchDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
}

interface ShockRingPart {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

function hash2(x: number, y: number, s: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function createSoftCloudTexture(seed: number, innerRgb: string, midRgb: string, outerRgb: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Layer turbulent overlapping soft radial puffs for genuine billowing fire/smoke silhouettes
  for (let i = 0; i < 28; i++) {
    const a = hash2(i, 1, seed) * Math.PI * 2;
    const dist = Math.sqrt(hash2(i, 2, seed)) * 56;
    const px = size * 0.5 + Math.cos(a) * dist;
    const py = size * 0.5 + Math.sin(a) * dist;
    const rad = 36 + hash2(i, 3, seed) * 44;
    const grad = ctx.createRadialGradient(px, py, rad * 0.08, px, py, rad);
    grad.addColorStop(0, innerRgb);
    grad.addColorStop(0.45, midRgb);
    grad.addColorStop(1, outerRgb);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createScorchTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const r = 10 + hash2(i, 4, 88) * 32;
    const px = 128 + Math.cos(a) * r;
    const py = 128 + Math.sin(a) * r;
    const rad = 38 + hash2(i, 9, 88) * 48;
    const grad = ctx.createRadialGradient(px, py, 6, px, py, rad);
    grad.addColorStop(0, 'rgba(10, 9, 8, 0.72)');
    grad.addColorStop(0.55, 'rgba(20, 18, 16, 0.38)');
    grad.addColorStop(1, 'rgba(20, 18, 16, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Photorealistic GTA-style explosion, scorch-decal, burning-wreck smoke,
 * boat-wake foam, and water-splash manager using soft-alpha billowing sprite textures
 * (zero cartoon flat spheres or low-poly dodecahedron rocks!).
 */
export class ExplosionManager {
  private scene: THREE.Object3D;
  private fireTex: THREE.CanvasTexture;
  private smokeTex: THREE.CanvasTexture;
  private splashTex: THREE.CanvasTexture;
  private scorchTex: THREE.CanvasTexture;

  private debrisGeo: THREE.BoxGeometry;
  private emberGeo: THREE.BoxGeometry;
  private scorchGeo: THREE.PlaneGeometry;
  private ringGeo: THREE.RingGeometry;

  private sprites: BillboardPart[] = [];
  private debris: DebrisPart[] = [];
  private scorches: ScorchDecal[] = [];
  private rings: ShockRingPart[] = [];

  private flashLight: THREE.PointLight;
  private flashIntensity = 0;
  private shakeIntensity = 0;
  private shakeTime = 0;
  private _shakeOut = new THREE.Vector3();

  constructor(scene: THREE.Object3D) {
    this.scene = scene;
    this.fireTex = createSoftCloudTexture(
      17,
      'rgba(255, 245, 200, 0.42)',
      'rgba(255, 118, 28, 0.24)',
      'rgba(180, 30, 8, 0.0)'
    );
    this.smokeTex = createSoftCloudTexture(
      43,
      'rgba(32, 30, 28, 0.34)',
      'rgba(46, 44, 42, 0.19)',
      'rgba(24, 22, 20, 0.0)'
    );
    this.splashTex = createSoftCloudTexture(
      71,
      'rgba(235, 246, 255, 0.38)',
      'rgba(186, 218, 238, 0.20)',
      'rgba(140, 190, 220, 0.0)'
    );
    this.scorchTex = createScorchTexture();

    this.debrisGeo = new THREE.BoxGeometry(0.32, 0.16, 0.42);
    this.emberGeo = new THREE.BoxGeometry(0.08, 0.08, 0.42);
    this.scorchGeo = new THREE.PlaneGeometry(1, 1);
    this.ringGeo = new THREE.RingGeometry(0.82, 1.0, 36);

    this.flashLight = new THREE.PointLight(0xff8c28, 0, 72, 1.6);
    this.flashLight.position.set(0, -100, 0);
    this.scene.add(this.flashLight);
  }

  public spawn(
    origin: THREE.Vector3,
    scale = 1.0,
    kind: ExplosionKind = 'fire',
    cameraPos?: THREE.Vector3
  ) {
    if (kind === 'splash') {
      this.spawnWaterSplash(origin, scale);
      return;
    }

    const isPlasma = kind === 'plasma';
    const isSlam = kind === 'slam';

    // Keep particle count smooth across software/mobile WebGL
    if (this.sprites.length > 96) {
      this.trimOldestSprites(24);
    }

    // 1. Dynamic real-time blast illumination flash
    this.flashLight.color.setHex(isPlasma ? 0x38bdf8 : 0xff8c28);
    this.flashLight.position.set(origin.x, origin.y + 2.2 * scale, origin.z);
    this.flashIntensity = Math.max(this.flashIntensity, 28 * scale);

    // 2. Distance-scaled camera shake impulse
    if (cameraPos) {
      const dist = cameraPos.distanceTo(origin);
      const falloff = Math.max(0, 1 - dist / (85 * Math.max(1, scale)));
      this.shakeIntensity = Math.min(1.25, Math.max(this.shakeIntensity, falloff * 0.78 * scale));
    } else {
      this.shakeIntensity = Math.min(1.25, Math.max(this.shakeIntensity, 0.48 * scale));
    }

    // 3. Soft turbulent incandescent fire core plumes (additive glow, zero cartoon spheres!)
    const fireCount = isSlam ? 4 : 8;
    for (let i = 0; i < fireCount; i++) {
      const ang = (i / fireCount) * Math.PI * 2 + Math.random() * 0.7;
      const rad = (0.35 + Math.random() * 1.15) * scale;
      const mat = new THREE.SpriteMaterial({
        map: this.fireTex,
        color: isPlasma ? 0x7dd3fc : i < 2 ? 0xfff3c4 : 0xff9d4a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        origin.x + Math.cos(ang) * rad * 0.55,
        origin.y + (0.65 + Math.random() * 1.1) * scale,
        origin.z + Math.sin(ang) * rad * 0.55
      );
      mat.rotation = Math.random() * Math.PI * 2;
      const startSc = (1.6 + Math.random() * 1.0) * scale;
      sprite.scale.set(startSc, startSc, 1);
      this.scene.add(sprite);
      this.sprites.push({
        sprite,
        mat,
        vel: new THREE.Vector3(
          Math.cos(ang) * (1.8 + Math.random() * 2.8) * scale,
          (2.8 + Math.random() * 4.8) * scale,
          Math.sin(ang) * (1.8 + Math.random() * 2.8) * scale
        ),
        age: 0,
        life: i < 2 ? 0.28 : 0.55 + Math.random() * 0.35,
        startScale: startSc,
        endScale: (5.2 + Math.random() * 3.2) * scale,
        rotSpeed: (Math.random() - 0.5) * 1.4,
        startOpacity: 0.95,
        isFire: true,
        isPlasma,
        isSplash: false,
      });
    }

    // 4. Heavy billowing dark diesel/soot smoke column
    const smokeCount = isSlam ? 5 : 9;
    for (let i = 0; i < smokeCount; i++) {
      const ang = (i / smokeCount) * Math.PI * 2 + Math.random() * 0.9;
      const shade = 0.26 + Math.random() * 0.22;
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: new THREE.Color(shade, shade * 0.98, shade * 0.95),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        origin.x + Math.cos(ang) * (0.6 + Math.random() * 1.1) * scale,
        origin.y + (0.9 + Math.random() * 1.4) * scale,
        origin.z + Math.sin(ang) * (0.6 + Math.random() * 1.1) * scale
      );
      mat.rotation = Math.random() * Math.PI * 2;
      const startSc = (2.1 + Math.random() * 1.1) * scale;
      sprite.scale.set(startSc, startSc, 1);
      this.scene.add(sprite);
      this.sprites.push({
        sprite,
        mat,
        vel: new THREE.Vector3(
          Math.cos(ang) * (1.2 + Math.random() * 2.2) * scale,
          (3.6 + Math.random() * 4.4) * scale,
          Math.sin(ang) * (1.2 + Math.random() * 2.2) * scale
        ),
        age: 0,
        life: 1.65 + Math.random() * 1.15,
        startScale: startSc,
        endScale: (7.5 + Math.random() * 4.0) * scale,
        rotSpeed: (Math.random() - 0.5) * 0.65,
        startOpacity: 0.82,
        isFire: false,
        isPlasma,
        isSplash: false,
      });
    }

    // 5. Hot glowing embers + charred flying metal shrapnel debris
    const emberCount = isSlam ? 10 : 18;
    for (let i = 0; i < emberCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const horiz = (7.0 + Math.random() * 15.0) * scale;
      const isEmber = i % 3 !== 0;
      const mat = isEmber
        ? new THREE.MeshBasicMaterial({
            color: isPlasma ? 0x7dd3fc : i % 2 === 0 ? 0xfef08a : 0xf97316,
            transparent: true,
            opacity: 1.0,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x201e1c,
            roughness: 0.92,
            metalness: 0.35,
          });
      const mesh = new THREE.Mesh(isEmber ? this.emberGeo : this.debrisGeo, mat);
      mesh.position.set(origin.x, origin.y + 0.6 * scale, origin.z);
      mesh.scale.setScalar((0.75 + Math.random() * 0.9) * Math.min(1.5, scale));
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          Math.cos(ang) * horiz,
          (8.0 + Math.random() * 13.5) * scale,
          Math.sin(ang) * horiz
        ),
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        age: 0,
        life: isEmber ? 0.55 + Math.random() * 0.55 : 1.4 + Math.random() * 0.8,
        isEmber,
      });
    }

    // 6. Subtle translucent heat/dust pressure ring
    const rMat = new THREE.MeshBasicMaterial({
      color: isPlasma ? 0x7dd3fc : 0xd6d0c4,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(this.ringGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(origin.x, Math.max(0.14, origin.y + 0.12), origin.z);
    rMesh.scale.setScalar(0.9 * scale);
    this.scene.add(rMesh);
    this.rings.push({
      mesh: rMesh,
      mat: rMat,
      age: 0,
      life: 0.42,
      maxScale: (isSlam ? 15.5 : 12.0) * scale,
    });

    // 7. Persistent charred ground scorch decal on dry surfaces
    if (!isPlasma && origin.y < 1.8) {
      if (this.scorches.length >= 18) {
        const old = this.scorches.shift()!;
        this.scene.remove(old.mesh);
        old.mat.dispose();
      }
      const scMat = new THREE.MeshBasicMaterial({
        map: this.scorchTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const scMesh = new THREE.Mesh(this.scorchGeo, scMat);
      scMesh.rotation.x = -Math.PI / 2;
      scMesh.rotation.z = Math.random() * Math.PI * 2;
      scMesh.position.set(origin.x, Math.max(0.06, origin.y + 0.05), origin.z);
      const decSz = (4.8 + Math.random() * 2.4) * scale;
      scMesh.scale.set(decSz, decSz, 1);
      this.scene.add(scMesh);
      this.scorches.push({ mesh: scMesh, mat: scMat, age: 0 });
    }
  }

  /** Rising soft dark smoke + subtle ember flame from burning wrecked cars/helicopters */
  public spawnWreckSmoke(origin: THREE.Vector3, burning = true) {
    if (this.sprites.length > 105) return;
    const mat = new THREE.SpriteMaterial({
      map: burning && Math.random() < 0.3 ? this.fireTex : this.smokeTex,
      color: burning && Math.random() < 0.3 ? 0xff8c2b : 0x242220,
      transparent: true,
      opacity: burning ? 0.52 : 0.44,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      origin.x + (Math.random() - 0.5) * 1.1,
      origin.y + 1.0,
      origin.z + (Math.random() - 0.5) * 1.1
    );
    mat.rotation = Math.random() * Math.PI * 2;
    sprite.scale.set(1.5, 1.5, 1);
    this.scene.add(sprite);
    this.sprites.push({
      sprite,
      mat,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, 3.2 + Math.random() * 1.6, (Math.random() - 0.5) * 1.1),
      age: 0,
      life: 1.8 + Math.random() * 0.9,
      startScale: 1.4,
      endScale: 5.4,
      rotSpeed: (Math.random() - 0.5) * 0.55,
      startOpacity: mat.opacity,
      isFire: false,
      isPlasma: false,
      isSplash: false,
    });
  }

  /** Soft frothy water splash spray plume when projectiles, cars, or hero hit water */
  public spawnWaterSplash(origin: THREE.Vector3, scale = 1.0) {
    if (this.sprites.length > 105) return;
    const count = scale > 1.0 ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const mat = new THREE.SpriteMaterial({
        map: this.splashTex,
        color: 0xe6f2fa,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        origin.x + Math.cos(ang) * 0.6 * scale,
        origin.y + 0.35 * scale,
        origin.z + Math.sin(ang) * 0.6 * scale
      );
      mat.rotation = Math.random() * Math.PI * 2;
      const startSc = 1.2 * scale;
      sprite.scale.set(startSc, startSc, 1);
      this.scene.add(sprite);
      this.sprites.push({
        sprite,
        mat,
        vel: new THREE.Vector3(
          Math.cos(ang) * (1.8 + Math.random() * 2.2) * scale,
          (4.0 + Math.random() * 3.8) * scale,
          Math.sin(ang) * (1.8 + Math.random() * 2.2) * scale
        ),
        age: 0,
        life: 0.75 + Math.random() * 0.35,
        startScale: startSc,
        endScale: 3.8 * scale,
        rotSpeed: (Math.random() - 0.5) * 0.8,
        startOpacity: 0.72,
        isFire: false,
        isPlasma: false,
        isSplash: true,
      });
    }
  }

  /** Subtle frothy wake foam trail behind moving boats */
  public spawnWakeFoam(origin: THREE.Vector3, scale = 1.0) {
    if (this.sprites.length > 105) return;
    const mat = new THREE.SpriteMaterial({
      map: this.splashTex,
      color: 0xdff0fa,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(origin.x, origin.y + 0.14, origin.z);
    mat.rotation = Math.random() * Math.PI * 2;
    const startSc = 1.3 * scale;
    sprite.scale.set(startSc, startSc, 1);
    this.scene.add(sprite);
    this.sprites.push({
      sprite,
      mat,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.25, (Math.random() - 0.5) * 0.6),
      age: 0,
      life: 1.15,
      startScale: startSc,
      endScale: 4.2 * scale,
      rotSpeed: 0.25,
      startOpacity: 0.45,
      isFire: false,
      isPlasma: false,
      isSplash: false,
    });
  }

  private trimOldestSprites(count: number) {
    const n = Math.min(count, this.sprites.length);
    for (let i = 0; i < n; i++) {
      const s = this.sprites[i];
      this.scene.remove(s.sprite);
      s.mat.dispose();
    }
    this.sprites.splice(0, n);
  }

  public update(dt: number) {
    // Decay flash light
    if (this.flashIntensity > 0.05) {
      this.flashIntensity *= Math.exp(-8.5 * dt);
      this.flashLight.intensity = this.flashIntensity;
    } else if (this.flashLight.intensity !== 0) {
      this.flashIntensity = 0;
      this.flashLight.intensity = 0;
    }

    // Decay camera shake
    if (this.shakeIntensity > 0.005) {
      this.shakeTime += dt * 40;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.8);
    } else {
      this.shakeIntensity = 0;
    }

    // Update billowing sprites (fire, smoke, splashes, boat wakes)
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const s = this.sprites[i];
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        this.scene.remove(s.sprite);
        s.mat.dispose();
        this.sprites.splice(i, 1);
        continue;
      }
      if (s.isSplash) {
        s.vel.y -= 11.5 * dt;
      } else {
        s.vel.x *= Math.max(0, 1 - 1.9 * dt);
        s.vel.z *= Math.max(0, 1 - 1.9 * dt);
        s.vel.y *= Math.max(0, 1 - 0.85 * dt);
      }
      s.sprite.position.addScaledVector(s.vel, dt);
      const sc = THREE.MathUtils.lerp(s.startScale, s.endScale, Math.pow(t, 0.55));
      s.sprite.scale.set(sc, sc, 1);
      s.mat.rotation += s.rotSpeed * dt;
      s.mat.opacity = Math.max(0, s.startOpacity * (1 - t * t));

      if (s.isFire && !s.isPlasma) {
        if (t < 0.3) s.mat.color.setHex(0xfff0b8);
        else if (t < 0.65) s.mat.color.setHex(0xf97316);
        else s.mat.color.setHex(0x7c2d12);
      }
    }

    // Update embers & metal shrapnel debris
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.age += dt;
      const t = d.age / d.life;
      if (t >= 1) {
        this.scene.remove(d.mesh);
        d.mat.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= 24.0 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < 0.14) {
        d.mesh.position.y = 0.14;
        d.vel.y = Math.abs(d.vel.y) * 0.35;
        d.vel.x *= 0.68;
        d.vel.z *= 0.68;
        d.spin.multiplyScalar(0.5);
      }
      if (d.isEmber) {
        d.mesh.lookAt(
          d.mesh.position.x + d.vel.x,
          d.mesh.position.y + d.vel.y,
          d.mesh.position.z + d.vel.z
        );
        (d.mat as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      } else {
        d.mesh.rotation.x += d.spin.x * dt;
        d.mesh.rotation.y += d.spin.y * dt;
        d.mesh.rotation.z += d.spin.z * dt;
      }
    }

    // Update subtle pressure rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const sc = 0.9 + (1 - Math.pow(1 - t, 2)) * r.maxScale;
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = Math.max(0, 0.36 * (1 - t));
    }

    // Slowly age ground scorch marks (fade after 40s)
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.age += dt;
      if (sc.age > 45) {
        this.scene.remove(sc.mesh);
        sc.mat.dispose();
        this.scorches.splice(i, 1);
      } else if (sc.age > 30) {
        sc.mat.opacity = 0.78 * (1 - (sc.age - 30) / 15);
      }
    }
  }

  public getShakeOffset(): THREE.Vector3 {
    if (this.shakeIntensity <= 0.005) {
      this._shakeOut.set(0, 0, 0);
      return this._shakeOut;
    }
    const amp = this.shakeIntensity;
    this._shakeOut.set(
      Math.sin(this.shakeTime * 1.13) * amp,
      Math.cos(this.shakeTime * 1.47) * amp * 0.75,
      Math.sin(this.shakeTime * 0.89 + 1.4) * amp
    );
    return this._shakeOut;
  }

  public dispose() {
    for (const s of this.sprites) {
      this.scene.remove(s.sprite);
      s.mat.dispose();
    }
    for (const d of this.debris) {
      this.scene.remove(d.mesh);
      d.mat.dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mat.dispose();
    }
    for (const sc of this.scorches) {
      this.scene.remove(sc.mesh);
      sc.mat.dispose();
    }
    this.sprites.length = 0;
    this.debris.length = 0;
    this.rings.length = 0;
    this.scorches.length = 0;
    this.scene.remove(this.flashLight);
    this.fireTex.dispose();
    this.smokeTex.dispose();
    this.splashTex.dispose();
    this.scorchTex.dispose();
    this.debrisGeo.dispose();
    this.emberGeo.dispose();
    this.scorchGeo.dispose();
    this.ringGeo.dispose();
  }
}
