import * as THREE from 'three';

export type ExplosionKind = 'fire' | 'plasma' | 'slam';

interface FireballPart {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  isCore: boolean;
  isPlasma: boolean;
}

interface SmokePart {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
}

interface SparkPart {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
}

interface BlastRingPart {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

/**
 * Multi-stage 3D GTA-style explosion manager (flash core, rising fireballs,
 * billowing smoke plumes, gravity-bound sparks, shockwave rings, dynamic flash light,
 * and distance-attenuated camera shake).
 */
export class ExplosionManager {
  private scene: THREE.Scene;
  private sphereGeo: THREE.SphereGeometry;
  private smokeGeo: THREE.DodecahedronGeometry;
  private sparkGeo: THREE.BoxGeometry;
  private ringGeo: THREE.RingGeometry;

  private fireballs: FireballPart[] = [];
  private smokes: SmokePart[] = [];
  private sparks: SparkPart[] = [];
  private rings: BlastRingPart[] = [];

  private flashLight: THREE.PointLight;
  private flashIntensity = 0;
  private shakeIntensity = 0;
  private shakeTime = 0;
  private _shakeOut = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.sphereGeo = new THREE.SphereGeometry(1, 10, 8);
    this.smokeGeo = new THREE.DodecahedronGeometry(1, 0);
    this.sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.58);
    this.ringGeo = new THREE.RingGeometry(0.65, 1.0, 28);

    this.flashLight = new THREE.PointLight(0xff8424, 0, 58, 1.7);
    this.flashLight.position.set(0, -100, 0);
    this.scene.add(this.flashLight);
  }

  public spawn(
    origin: THREE.Vector3,
    scale = 1.0,
    kind: ExplosionKind = 'fire',
    cameraPos?: THREE.Vector3
  ) {
    const isPlasma = kind === 'plasma';
    const isSlam = kind === 'slam';

    // Cap active bursts to keep mobile/software WebGL silky smooth
    if (this.fireballs.length > 48) {
      this.removeOldestFireballs(12);
    }

    // 1. Dynamic orange/cyan illumination flash
    this.flashLight.color.setHex(isPlasma ? 0x38bdf8 : 0xff8424);
    this.flashLight.position.set(origin.x, origin.y + 1.8 * scale, origin.z);
    this.flashIntensity = Math.max(this.flashIntensity, 22 * scale);

    // 2. Distance-scaled camera shake impulse
    if (cameraPos) {
      const dist = cameraPos.distanceTo(origin);
      const falloff = Math.max(0, 1 - dist / (65 * Math.max(1, scale)));
      this.shakeIntensity = Math.min(1.15, Math.max(this.shakeIntensity, falloff * 0.72 * scale));
    } else {
      this.shakeIntensity = Math.min(1.15, Math.max(this.shakeIntensity, 0.45 * scale));
    }

    // 3. Blinding white-yellow core flash
    const coreMat = new THREE.MeshBasicMaterial({
      color: isPlasma ? 0xe0f2fe : 0xfffbeb,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(this.sphereGeo, coreMat);
    coreMesh.position.set(origin.x, origin.y + 0.7 * scale, origin.z);
    coreMesh.scale.setScalar(0.6 * scale);
    this.scene.add(coreMesh);
    this.fireballs.push({
      mesh: coreMesh,
      mat: coreMat,
      vel: new THREE.Vector3(0, 2.2 * scale, 0),
      age: 0,
      life: 0.22,
      startScale: 0.6 * scale,
      endScale: 3.3 * scale,
      isCore: true,
      isPlasma,
    });

    // 4. Turbulent expanding fireball cluster
    const fireCount = isSlam ? 3 : 4;
    for (let i = 0; i < fireCount; i++) {
      const ang = (i / fireCount) * Math.PI * 2 + Math.random() * 0.6;
      const rad = (0.5 + Math.random() * 1.1) * scale;
      const fMat = new THREE.MeshBasicMaterial({
        color: isPlasma ? 0x22d3ee : i % 2 === 0 ? 0xfb923c : 0xf97316,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const fMesh = new THREE.Mesh(this.sphereGeo, fMat);
      fMesh.position.set(
        origin.x + Math.cos(ang) * rad * 0.6,
        origin.y + (0.5 + Math.random() * 0.9) * scale,
        origin.z + Math.sin(ang) * rad * 0.6
      );
      this.scene.add(fMesh);
      this.fireballs.push({
        mesh: fMesh,
        mat: fMat,
        vel: new THREE.Vector3(
          Math.cos(ang) * (2.6 + Math.random() * 2.5) * scale,
          (4.2 + Math.random() * 4.5) * scale,
          Math.sin(ang) * (2.6 + Math.random() * 2.5) * scale
        ),
        age: 0,
        life: 0.52 + Math.random() * 0.24,
        startScale: (0.7 + Math.random() * 0.4) * scale,
        endScale: (3.2 + Math.random() * 1.4) * scale,
        isCore: false,
        isPlasma,
      });
    }

    // 5. Billowing dark smoke plumes rising above blast
    const smokeCount = isSlam ? 4 : 6;
    for (let i = 0; i < smokeCount; i++) {
      const ang = (i / smokeCount) * Math.PI * 2 + Math.random() * 0.8;
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x1e293b : 0x0f172a,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sMesh = new THREE.Mesh(this.smokeGeo, sMat);
      sMesh.position.set(
        origin.x + Math.cos(ang) * 0.9 * scale,
        origin.y + (0.8 + Math.random() * 0.8) * scale,
        origin.z + Math.sin(ang) * 0.9 * scale
      );
      sMesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.scene.add(sMesh);
      this.smokes.push({
        mesh: sMesh,
        mat: sMat,
        vel: new THREE.Vector3(
          Math.cos(ang) * (1.8 + Math.random() * 2.4) * scale,
          (4.8 + Math.random() * 3.8) * scale,
          Math.sin(ang) * (1.8 + Math.random() * 2.4) * scale
        ),
        age: 0,
        life: 1.25 + Math.random() * 0.65,
        startScale: 0.9 * scale,
        endScale: (4.4 + Math.random() * 2.0) * scale,
      });
    }

    // 6. Fiery flying sparks & debris embers
    const sparkCount = isSlam ? 10 : 14;
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const horiz = (6.0 + Math.random() * 14.0) * scale;
      const spMat = new THREE.MeshBasicMaterial({
        color: isPlasma ? 0x67e8f9 : i % 3 === 0 ? 0xfef08a : 0xf97316,
        transparent: true,
        opacity: 1.0,
      });
      const spMesh = new THREE.Mesh(this.sparkGeo, spMat);
      spMesh.position.set(origin.x, origin.y + 0.6 * scale, origin.z);
      spMesh.scale.setScalar(0.85 + Math.random() * 0.6);
      this.scene.add(spMesh);
      this.sparks.push({
        mesh: spMesh,
        mat: spMat,
        vel: new THREE.Vector3(
          Math.cos(ang) * horiz,
          (7.5 + Math.random() * 11.5) * scale,
          Math.sin(ang) * horiz
        ),
        age: 0,
        life: 0.65 + Math.random() * 0.55,
      });
    }

    // 7. Ground blast shockwave ring
    const rMat = new THREE.MeshBasicMaterial({
      color: isPlasma ? 0x38bdf8 : 0xf59e0b,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(this.ringGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(origin.x, Math.max(0.18, origin.y + 0.14), origin.z);
    rMesh.scale.setScalar(0.8 * scale);
    this.scene.add(rMesh);
    this.rings.push({
      mesh: rMesh,
      mat: rMat,
      age: 0,
      life: 0.48,
      maxScale: (isSlam ? 15.0 : 11.5) * scale,
    });
  }

  private removeOldestFireballs(count: number) {
    const n = Math.min(count, this.fireballs.length);
    for (let i = 0; i < n; i++) {
      const f = this.fireballs[i];
      this.scene.remove(f.mesh);
      f.mat.dispose();
    }
    this.fireballs.splice(0, n);
  }

  public update(dt: number) {
    // Decay flash light
    if (this.flashIntensity > 0.05) {
      this.flashIntensity *= Math.exp(-9.5 * dt);
      this.flashLight.intensity = this.flashIntensity;
    } else if (this.flashLight.intensity !== 0) {
      this.flashIntensity = 0;
      this.flashLight.intensity = 0;
    }

    // Decay camera shake
    if (this.shakeIntensity > 0.005) {
      this.shakeTime += dt * 42;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);
    } else {
      this.shakeIntensity = 0;
    }

    // Update fireballs & flash cores
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i];
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        this.scene.remove(f.mesh);
        f.mat.dispose();
        this.fireballs.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      f.mesh.position.addScaledVector(f.vel, dt);
      f.vel.multiplyScalar(Math.max(0, 1 - 3.6 * dt));
      const sc = THREE.MathUtils.lerp(f.startScale, f.endScale, ease);
      f.mesh.scale.setScalar(sc);
      f.mat.opacity = Math.max(0, (1 - t) * (f.isCore ? 1.0 : 0.92));
      if (!f.isCore && !f.isPlasma) {
        // Shift bright amber -> orange -> deep ember red
        if (t < 0.45) {
          f.mat.color.setHex(0xfb923c);
        } else if (t < 0.75) {
          f.mat.color.setHex(0xea580c);
        } else {
          f.mat.color.setHex(0x991b1b);
        }
      }
    }

    // Update smoke plumes
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.age += dt;
      const t = s.age / s.life;
      if (t >= 1) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.smokes.splice(i, 1);
        continue;
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.x *= Math.max(0, 1 - 2.2 * dt);
      s.vel.z *= Math.max(0, 1 - 2.2 * dt);
      s.vel.y *= Math.max(0, 1 - 1.1 * dt);
      s.mesh.rotation.y += dt * 0.9;
      s.mesh.rotation.x += dt * 0.6;
      const sc = THREE.MathUtils.lerp(s.startScale, s.endScale, Math.sqrt(t));
      s.mesh.scale.setScalar(sc);
      s.mat.opacity = Math.max(0, 0.72 * (1 - t * t));
    }

    // Update flying sparks & embers
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      const t = sp.age / sp.life;
      if (t >= 1) {
        this.scene.remove(sp.mesh);
        sp.mat.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vel.y -= 24.0 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      if (sp.mesh.position.y < 0.14) {
        sp.mesh.position.y = 0.14;
        sp.vel.y = Math.abs(sp.vel.y) * 0.38;
        sp.vel.x *= 0.72;
        sp.vel.z *= 0.72;
      }
      sp.mesh.lookAt(
        sp.mesh.position.x + sp.vel.x,
        sp.mesh.position.y + sp.vel.y,
        sp.mesh.position.z + sp.vel.z
      );
      sp.mat.opacity = Math.max(0, 1 - t);
    }

    // Update blast rings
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
      const sc = 0.8 + (1 - Math.pow(1 - t, 2)) * r.maxScale;
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = Math.max(0, 0.88 * (1 - t));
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
    for (const f of this.fireballs) {
      this.scene.remove(f.mesh);
      f.mat.dispose();
    }
    for (const s of this.smokes) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    for (const sp of this.sparks) {
      this.scene.remove(sp.mesh);
      sp.mat.dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mat.dispose();
    }
    this.fireballs.length = 0;
    this.smokes.length = 0;
    this.sparks.length = 0;
    this.rings.length = 0;
    this.scene.remove(this.flashLight);
    this.sphereGeo.dispose();
    this.smokeGeo.dispose();
    this.sparkGeo.dispose();
    this.ringGeo.dispose();
  }
}
