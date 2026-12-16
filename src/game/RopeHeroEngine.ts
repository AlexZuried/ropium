import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { buildCityWorld, MAP_HALF_EXTENT, type CityWorld } from './city';
import { animateHeroRig, createHeroRig, type HeroRig } from './heroModel';
import {
  findSafeTeleportY,
  stepSimulation,
  type ActiveVehicleRef,
  type HeroPhysicsState,
  type InputControls,
} from './physics';

export interface MinimapSnapshot {
  heroX: number;
  heroZ: number;
  heroYaw: number;
  camYaw: number;
  ropeAnchor: { x: number; z: number } | null;
  waypoint: { x: number; z: number } | null;
  buildings: Array<{ x: number; z: number; w: number; d: number }>;
  cars: Array<{ x: number; z: number; isPolice: boolean }>;
  helicopters: Array<{ x: number; z: number }>;
  tanks: Array<{ x: number; z: number }>;
  cores: Array<{ x: number; z: number }>;
}

export interface TelemetrySnapshot {
  speed: number;
  altitude: number;
  coresCollected: number;
  totalCores: number;
  ropeActive: boolean;
  hasGrappleTarget: boolean;
  ropeTension: number;
  activeVehicle: ActiveVehicleRef | null;
  nearbyVehicle: ActiveVehicleRef | null;
  minimap: MinimapSnapshot;
}

export class RopeHeroEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;

  private city: CityWorld;
  private heroRig: HeroRig;
  private audio: GameAudio;

  private ropeMesh: THREE.Mesh;
  private anchorMarker: THREE.Mesh;
  private targetReticle: THREE.Mesh;
  private shockwaveRing: THREE.Mesh;
  private waypointBeam: THREE.Mesh;
  private shellMeshes: THREE.Mesh[] = [];
  private shellGeo: THREE.SphereGeometry;
  private shellMat: THREE.MeshStandardMaterial;
  private shockwaveTimer = 0;

  private physics: HeroPhysicsState;
  private input: InputControls;
  private camYaw = 0;
  private camPitch = -0.14;
  private camPos = new THREE.Vector3(0, 5, 11);
  private camTarget = new THREE.Vector3(0, 1.8, 0);

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private paused = false;
  private telemetryTimer = 0;
  private onTelemetry: (snap: TelemetrySnapshot) => void;
  private onContextLost: (lost: boolean) => void;
  private buildingFootprints: Array<{ x: number; z: number; w: number; d: number }>;

  private _ropeStart = new THREE.Vector3();
  private _ropeMid = new THREE.Vector3();
  private _ropeDir = new THREE.Vector3();
  private _up = new THREE.Vector3(0, 1, 0);
  private _camDesiredPos = new THREE.Vector3();
  private _camDesiredTarget = new THREE.Vector3();
  private _lookQuat = new THREE.Quaternion();
  private _keyLightOffset = new THREE.Vector3(45, 85, 35);

  private keyLight: THREE.DirectionalLight;

  constructor(
    container: HTMLElement,
    input: InputControls,
    onTelemetry: (snap: TelemetrySnapshot) => void,
    onContextLost: (lost: boolean) => void
  ) {
    this.container = container;
    this.input = input;
    this.onTelemetry = onTelemetry;
    this.onContextLost = onContextLost;
    this.audio = new GameAudio();

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'w-full h-full block touch-none-canvas';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    const skyColor = 0x101d35;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0032);

    this.camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      650
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.95);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff4de, 2.2);
    this.keyLight.position.copy(this._keyLightOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 65;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 230;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-55, 45, -60);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.city = buildCityWorld(maxAniso, this.isSoftwareGl);
    this.scene.add(this.city.root);

    this.buildingFootprints = this.city.colliders.map((b) => ({
      x: b.center.x,
      z: b.center.z,
      w: b.width,
      d: b.depth,
    }));

    this.heroRig = createHeroRig(this.isSoftwareGl);
    this.scene.add(this.heroRig.root);
    this.scene.add(this.heroRig.contactShadow);

    const ropeGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 8);
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
      roughness: 0.2,
      metalness: 0.6,
    });
    this.ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this.ropeMesh.visible = false;
    this.scene.add(this.ropeMesh);

    const anchorGeo = new THREE.SphereGeometry(0.45, 12, 10);
    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
    });
    this.anchorMarker = new THREE.Mesh(anchorGeo, anchorMat);
    this.anchorMarker.visible = false;
    this.scene.add(this.anchorMarker);

    const reticleGeo = new THREE.RingGeometry(0.75, 1.1, 24);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.targetReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.targetReticle.visible = false;
    this.scene.add(this.targetReticle);

    const shockGeo = new THREE.RingGeometry(0.8, 1.4, 36);
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.shockwaveRing = new THREE.Mesh(shockGeo, shockMat);
    this.shockwaveRing.rotation.x = -Math.PI / 2;
    this.shockwaveRing.visible = false;
    this.scene.add(this.shockwaveRing);

    const beamGeo = new THREE.CylinderGeometry(0.55, 0.95, 140, 14, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waypointBeam = new THREE.Mesh(beamGeo, beamMat);
    this.waypointBeam.visible = false;
    this.scene.add(this.waypointBeam);

    this.shellGeo = new THREE.SphereGeometry(0.32, 10, 8);
    this.shellMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 2.4,
    });

    this.physics = {
      position: new THREE.Vector3(0, 0.28, 0),
      velocity: new THREE.Vector3(0, 0, 0),
      yaw: Math.PI,
      grounded: true,
      groundY: 0.28,
      ropeActive: false,
      ropeAnchor: new THREE.Vector3(),
      ropeRestLength: 20,
      ropeTension: 0,
      ropeShotFlashTimer: 0,
      ropeShotTarget: new THREE.Vector3(),
      candidateHit: null,
      candidateNormal: null,
      coresCollected: 0,
      totalCores: this.city.cores.length,
      slamPendingImpact: false,
      shockwaveJustTriggered: null,
      justLatched: false,
      justJumped: false,
      justSwingReleased: false,
      justPickedCore: false,
      justFiredCannon: false,
      activeVehicle: null,
      nearbyVehicle: null,
      shells: [],
      waypoint: null,
    };

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.tick();
  }

  public unlockAudio() {
    this.audio.unlock();
  }

  public setMuted(muted: boolean) {
    this.audio.setMuted(muted);
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta();
    } else {
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.input.ropeHeld = false;
      this.input.reelHeld = false;
      this.input.jumpQueued = false;
      this.input.slamQueued = false;
      this.input.ascendHeld = false;
      this.input.descendHeld = false;
    }
  }

  public setWaypoint(x: number, z: number) {
    const cx = THREE.MathUtils.clamp(x, -MAP_HALF_EXTENT + 5, MAP_HALF_EXTENT - 5);
    const cz = THREE.MathUtils.clamp(z, -MAP_HALF_EXTENT + 5, MAP_HALF_EXTENT - 5);
    this.physics.waypoint = { x: cx, z: cz };
    this.waypointBeam.position.set(cx, 70, cz);
    this.waypointBeam.visible = true;
  }

  public clearWaypoint() {
    this.physics.waypoint = null;
    this.waypointBeam.visible = false;
  }

  public teleportTo(x: number, z: number) {
    const cx = THREE.MathUtils.clamp(x, -MAP_HALF_EXTENT + 5, MAP_HALF_EXTENT - 5);
    const cz = THREE.MathUtils.clamp(z, -MAP_HALF_EXTENT + 5, MAP_HALF_EXTENT - 5);
    const safeY = findSafeTeleportY(cx, cz, this.city.colliders);

    if (this.physics.activeVehicle) {
      const av = this.physics.activeVehicle;
      if (av.type === 'car') {
        const car = this.city.cars[av.index];
        car.position.set(cx, 0.04, cz);
        car.velocity.set(0, 0, 0);
        car.forwardSpeed = 0;
        car.group.position.copy(car.position);
      } else if (av.type === 'helicopter') {
        const heli = this.city.helicopters[av.index];
        heli.position.set(cx, Math.max(safeY + 12, 16), cz);
        heli.velocity.set(0, 0, 0);
        heli.group.position.copy(heli.position);
      } else if (av.type === 'tank') {
        const tank = this.city.tanks[av.index];
        tank.position.set(cx, 0.24, cz);
        tank.velocity.set(0, 0, 0);
        tank.forwardSpeed = 0;
        tank.group.position.copy(tank.position);
      }
    }

    this.physics.position.set(cx, safeY, cz);
    this.physics.velocity.set(0, 0, 0);
    this.physics.ropeActive = false;
    this.physics.ropeTension = 0;
    this.physics.slamPendingImpact = false;
    this.physics.waypoint = null;
    this.waypointBeam.visible = false;
  }

  public resetHeroPosition() {
    if (this.physics.activeVehicle) {
      this.input.vehicleToggleQueued = true;
    }
    this.physics.position.set(0, 0.28, 0);
    this.physics.velocity.set(0, 0, 0);
    this.physics.ropeActive = false;
    this.physics.ropeTension = 0;
    this.physics.ropeShotFlashTimer = 0;
    this.physics.slamPendingImpact = false;
    this.input.jumpQueued = false;
    this.input.slamQueued = false;
    this.camYaw = 0;
    this.camPitch = -0.14;
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.onContextLost(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private drawRopeBeam(target: THREE.Vector3, showAnchor: boolean) {
    this.heroRig.gauntletTip.getWorldPosition(this._ropeStart);
    this._ropeDir.subVectors(target, this._ropeStart);
    const len = this._ropeDir.length();
    this._ropeMid.copy(this._ropeStart).addScaledVector(this._ropeDir, 0.5);
    this.ropeMesh.position.copy(this._ropeMid);
    this.ropeMesh.scale.set(1, Math.max(0.01, len), 1);
    if (len > 0.001) {
      this._ropeDir.divideScalar(len);
      this._lookQuat.setFromUnitVectors(this._up, this._ropeDir);
      this.ropeMesh.quaternion.copy(this._lookQuat);
    }
    this.ropeMesh.visible = true;
    if (showAnchor) {
      this.anchorMarker.position.copy(target);
      this.anchorMarker.visible = true;
    } else {
      this.anchorMarker.visible = false;
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    if (!this.paused) {
      this.camYaw -= this.input.lookDeltaX * 0.0052;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch - this.input.lookDeltaY * 0.0042,
        -1.05,
        0.58
      );
      this.input.lookDeltaX = 0;
      this.input.lookDeltaY = 0;

      stepSimulation(
        this.physics,
        this.input,
        this.camYaw,
        this.camPitch,
        this.city.colliders,
        this.city.props,
        this.city.cars,
        this.city.helicopters,
        this.city.tanks,
        this.city.cores,
        dt
      );

      if (this.physics.justLatched) this.audio.playGrappleLatch();
      if (this.physics.justJumped) this.audio.playJump(false);
      if (this.physics.justSwingReleased) this.audio.playJump(true);
      if (this.physics.justPickedCore) this.audio.playCorePickup();
      if (this.physics.justFiredCannon) this.audio.playShockwave();
      if (this.physics.shockwaveJustTriggered) {
        this.audio.playShockwave();
        this.shockwaveTimer = 0.45;
        this.shockwaveRing.position.copy(this.physics.shockwaveJustTriggered);
        this.shockwaveRing.position.y += 0.15;
        this.shockwaveRing.scale.set(1, 1, 1);
        this.shockwaveRing.visible = true;
      }

      const speed = this.physics.velocity.length();
      this.audio.updateWind(speed, this.physics.ropeActive || this.physics.activeVehicle?.type === 'helicopter');

      const inVehicle = this.physics.activeVehicle !== null;
      this.heroRig.root.visible = !inVehicle;
      this.heroRig.contactShadow.visible = !inVehicle;

      if (!inVehicle) {
        this.heroRig.root.position.copy(this.physics.position);
        this.heroRig.root.rotation.y = this.physics.yaw;
        animateHeroRig(
          this.heroRig,
          elapsed,
          Math.hypot(this.physics.velocity.x, this.physics.velocity.z),
          this.physics.velocity.y,
          this.physics.grounded,
          this.physics.ropeActive,
          this.physics.ropeActive ? this.physics.ropeAnchor : null,
          dt
        );

        const heightAboveGround = Math.max(0, this.physics.position.y - this.physics.groundY);
        this.heroRig.contactShadow.position.set(
          this.physics.position.x,
          this.physics.groundY + 0.03,
          this.physics.position.z
        );
        const shadowScale = THREE.MathUtils.clamp(1 + heightAboveGround * 0.04, 1, 2.2);
        this.heroRig.contactShadow.scale.set(shadowScale, shadowScale, 1);
        (this.heroRig.contactShadow.material as THREE.MeshBasicMaterial).opacity =
          THREE.MathUtils.clamp(0.62 - heightAboveGround * 0.025, 0.08, 0.62);
      }

      // Sync tank shell visuals
      while (this.shellMeshes.length < this.physics.shells.length) {
        const m = new THREE.Mesh(this.shellGeo, this.shellMat);
        this.scene.add(m);
        this.shellMeshes.push(m);
      }
      for (let i = 0; i < this.shellMeshes.length; i++) {
        if (i < this.physics.shells.length) {
          this.shellMeshes[i].visible = true;
          this.shellMeshes[i].position.copy(this.physics.shells[i].position);
        } else {
          this.shellMeshes[i].visible = false;
        }
      }

      // Sync waypoint beam visibility
      if (this.physics.waypoint) {
        this.waypointBeam.position.set(this.physics.waypoint.x, 70, this.physics.waypoint.z);
        this.waypointBeam.visible = true;
      } else {
        this.waypointBeam.visible = false;
      }

      if (!inVehicle && this.physics.ropeActive) {
        this.drawRopeBeam(this.physics.ropeAnchor, true);
        this.targetReticle.visible = false;
      } else if (!inVehicle && this.physics.ropeShotFlashTimer > 0) {
        this.drawRopeBeam(this.physics.ropeShotTarget, false);
        this.targetReticle.visible = false;
      } else {
        this.ropeMesh.visible = false;
        this.anchorMarker.visible = false;
        if (!inVehicle && this.physics.candidateHit && this.physics.candidateNormal) {
          this.targetReticle.position
            .copy(this.physics.candidateHit)
            .addScaledVector(this.physics.candidateNormal, 0.25);
          this.targetReticle.lookAt(
            this.targetReticle.position.x + this.physics.candidateNormal.x,
            this.targetReticle.position.y + this.physics.candidateNormal.y,
            this.targetReticle.position.z + this.physics.candidateNormal.z
          );
          const pulse = 1 + Math.sin(elapsed * 6) * 0.12;
          this.targetReticle.scale.set(pulse, pulse, 1);
          this.targetReticle.visible = true;
        } else {
          this.targetReticle.visible = false;
        }
      }

      if (this.shockwaveTimer > 0) {
        this.shockwaveTimer -= dt;
        const progress = 1 - Math.max(0, this.shockwaveTimer / 0.45);
        const s = 1 + progress * 16;
        this.shockwaveRing.scale.set(s, s, 1);
        (this.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - progress);
        if (this.shockwaveTimer <= 0) {
          this.shockwaveRing.visible = false;
        }
      }

      const cp = Math.cos(this.camPitch);
      const sp = Math.sin(this.camPitch);
      const sy = Math.sin(this.camYaw);
      const cy = Math.cos(this.camYaw);

      const camDist =
        this.physics.activeVehicle?.type === 'helicopter'
          ? 16.5
          : this.physics.activeVehicle?.type === 'tank'
            ? 14.5
            : this.physics.activeVehicle?.type === 'car'
              ? 12.0
              : this.physics.ropeActive
                ? 11.5
                : 9.2;

      const targetHeight =
        this.physics.activeVehicle?.type === 'helicopter'
          ? 2.2
          : this.physics.activeVehicle?.type === 'tank'
            ? 2.4
            : 1.85;

      this._camDesiredTarget.set(
        this.physics.position.x,
        this.physics.position.y + targetHeight,
        this.physics.position.z
      );
      this._camDesiredPos.set(
        this._camDesiredTarget.x + sy * cp * camDist,
        Math.max(1.4, this._camDesiredTarget.y - sp * camDist + 1.5),
        this._camDesiredTarget.z + cy * cp * camDist
      );

      const camAlpha = 1 - Math.exp(-14 * dt);
      this.camTarget.lerp(this._camDesiredTarget, camAlpha);
      this.camPos.lerp(this._camDesiredPos, camAlpha);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);

      const targetFov = 66 + Math.min(22, speed * 0.5);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, camAlpha);
        this.camera.updateProjectionMatrix();
      }

      if (!this.isSoftwareGl) {
        this.keyLight.position.set(
          this.physics.position.x + this._keyLightOffset.x,
          this.physics.position.y + this._keyLightOffset.y,
          this.physics.position.z + this._keyLightOffset.z
        );
        this.keyLight.target.position.copy(this.physics.position);
      }

      this.telemetryTimer += dt;
      if (this.telemetryTimer >= 0.07) {
        this.telemetryTimer = 0;
        this.onTelemetry({
          speed: Math.round(speed * 10) / 10,
          altitude: Math.max(0, Math.round(this.physics.position.y * 10) / 10),
          coresCollected: this.physics.coresCollected,
          totalCores: this.physics.totalCores,
          ropeActive: this.physics.ropeActive,
          hasGrappleTarget: this.physics.candidateHit !== null,
          ropeTension: this.physics.ropeTension,
          activeVehicle: this.physics.activeVehicle,
          nearbyVehicle: this.physics.nearbyVehicle,
          minimap: {
            heroX: this.physics.position.x,
            heroZ: this.physics.position.z,
            heroYaw: this.physics.yaw,
            camYaw: this.camYaw,
            ropeAnchor: this.physics.ropeActive
              ? { x: this.physics.ropeAnchor.x, z: this.physics.ropeAnchor.z }
              : null,
            waypoint: this.physics.waypoint,
            buildings: this.buildingFootprints,
            cars: this.city.cars.map((c) => ({
              x: c.position.x,
              z: c.position.z,
              isPolice: c.isPolice,
            })),
            helicopters: this.city.helicopters.map((h) => ({
              x: h.position.x,
              z: h.position.z,
            })),
            tanks: this.city.tanks.map((t) => ({
              x: t.position.x,
              z: t.position.z,
            })),
            cores: this.city.cores
              .filter((c) => !c.collected)
              .map((c) => ({ x: c.position.x, z: c.position.z })),
          },
        });
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.envRT.dispose();
    this.city.disposables.forEach((d) => d.dispose());
    this.heroRig.disposables.forEach((d) => d.dispose());

    this.ropeMesh.geometry.dispose();
    (this.ropeMesh.material as THREE.Material).dispose();
    this.anchorMarker.geometry.dispose();
    (this.anchorMarker.material as THREE.Material).dispose();
    this.targetReticle.geometry.dispose();
    (this.targetReticle.material as THREE.Material).dispose();
    this.shockwaveRing.geometry.dispose();
    (this.shockwaveRing.material as THREE.Material).dispose();
    this.waypointBeam.geometry.dispose();
    (this.waypointBeam.material as THREE.Material).dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
