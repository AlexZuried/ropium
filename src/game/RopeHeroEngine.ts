import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { buildCityWorld, type CityWorld } from './city';
import { animateHeroRig, createHeroRig, type HeroRig } from './heroModel';
import { stepSimulation, type HeroPhysicsState, type InputControls } from './physics';

export interface TelemetrySnapshot {
  speed: number;
  altitude: number;
  coresCollected: number;
  totalCores: number;
  ropeActive: boolean;
  hasGrappleTarget: boolean;
  ropeTension: number;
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
  private shockwaveTimer = 0;

  private physics: HeroPhysicsState;
  private input: InputControls;
  private camYaw = 0;
  private camPitch = -0.18;
  private camPos = new THREE.Vector3(0, 5, 11);
  private camTarget = new THREE.Vector3(0, 1.8, 0);

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private paused = false;
  private telemetryTimer = 0;
  private onTelemetry: (snap: TelemetrySnapshot) => void;
  private onContextLost: (lost: boolean) => void;

  // Pre-allocated render-loop helpers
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

    // Hardware vs Software WebGL probe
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
    this.renderer.toneMappingExposure = 1.15;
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
    const skyColor = 0x0b1528;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0052);

    this.camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      480
    );

    // Mandatory Studio IBL Environment Map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // Warm Key + Cool Hemisphere Fill + Rim Lighting
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.75);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.keyLight.position.copy(this._keyLightOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 55;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 210;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.7);
    rimLight.position.set(-50, 40, -60);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.city = buildCityWorld(maxAniso, this.isSoftwareGl);
    this.scene.add(this.city.root);

    this.heroRig = createHeroRig(this.isSoftwareGl);
    this.scene.add(this.heroRig.root);
    this.scene.add(this.heroRig.contactShadow);

    // Energy Rope Cylinder Mesh (scaled dynamically between wrist and anchor)
    const ropeGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 8);
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.6,
    });
    this.ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    this.ropeMesh.visible = false;
    this.scene.add(this.ropeMesh);

    const anchorGeo = new THREE.SphereGeometry(0.42, 12, 10);
    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
    });
    this.anchorMarker = new THREE.Mesh(anchorGeo, anchorMat);
    this.anchorMarker.visible = false;
    this.scene.add(this.anchorMarker);

    // Grapple Target Reticle Ring on building surface
    const reticleGeo = new THREE.RingGeometry(0.65, 0.95, 24);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    this.targetReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.targetReticle.visible = false;
    this.scene.add(this.targetReticle);

    // Expanding Shockwave Ring
    const shockGeo = new THREE.RingGeometry(0.8, 1.35, 36);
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

    this.physics = {
      position: new THREE.Vector3(0, 0.25, 8),
      velocity: new THREE.Vector3(0, 0, 0),
      yaw: Math.PI,
      grounded: true,
      groundY: 0.25,
      ropeActive: false,
      ropeAnchor: new THREE.Vector3(),
      ropeRestLength: 20,
      ropeTension: 0,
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
    }
  }

  public resetHeroPosition() {
    this.physics.position.set(0, 0.25, 8);
    this.physics.velocity.set(0, 0, 0);
    this.physics.ropeActive = false;
    this.camYaw = 0;
    this.camPitch = -0.18;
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

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    if (!this.paused) {
      // Apply look delta from touch drag / mouse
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
        this.city.cores,
        dt
      );

      // Trigger procedural Web Audio events
      if (this.physics.justLatched) this.audio.playGrappleLatch();
      if (this.physics.justJumped) this.audio.playJump(false);
      if (this.physics.justSwingReleased) this.audio.playJump(true);
      if (this.physics.justPickedCore) this.audio.playCorePickup();
      if (this.physics.shockwaveJustTriggered) {
        this.audio.playShockwave();
        this.shockwaveTimer = 0.45;
        this.shockwaveRing.position.copy(this.physics.shockwaveJustTriggered);
        this.shockwaveRing.position.y += 0.15;
        this.shockwaveRing.scale.set(1, 1, 1);
        this.shockwaveRing.visible = true;
      }

      const speed = this.physics.velocity.length();
      this.audio.updateWind(speed, this.physics.ropeActive);

      // Sync hero visual rig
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

      // Ground contact shadow beneath hero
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

      // Update Energy Rope visual mesh
      if (this.physics.ropeActive) {
        this.heroRig.gauntletTip.getWorldPosition(this._ropeStart);
        this._ropeDir.subVectors(this.physics.ropeAnchor, this._ropeStart);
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
        this.anchorMarker.position.copy(this.physics.ropeAnchor);
        this.anchorMarker.visible = true;
        this.targetReticle.visible = false;
      } else {
        this.ropeMesh.visible = false;
        this.anchorMarker.visible = false;
        if (this.physics.candidateHit && this.physics.candidateNormal) {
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

      // Animate Shockwave Ring
      if (this.shockwaveTimer > 0) {
        this.shockwaveTimer -= dt;
        const progress = 1 - Math.max(0, this.shockwaveTimer / 0.45);
        const s = 1 + progress * 15;
        this.shockwaveRing.scale.set(s, s, 1);
        (this.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - progress);
        if (this.shockwaveTimer <= 0) {
          this.shockwaveRing.visible = false;
        }
      }

      // Update Third-Person Spring-Arm Chase Camera + Dynamic FOV
      const cp = Math.cos(this.camPitch);
      const sp = Math.sin(this.camPitch);
      const sy = Math.sin(this.camYaw);
      const cy = Math.cos(this.camYaw);

      const camDist = this.physics.ropeActive ? 11.5 : 9.2;
      this._camDesiredTarget.set(
        this.physics.position.x,
        this.physics.position.y + 1.85,
        this.physics.position.z
      );
      this._camDesiredPos.set(
        this._camDesiredTarget.x + sy * cp * camDist,
        Math.max(1.2, this._camDesiredTarget.y - sp * camDist + 1.1),
        this._camDesiredTarget.z + cy * cp * camDist
      );

      const camAlpha = 1 - Math.exp(-15 * dt);
      this.camTarget.lerp(this._camDesiredTarget, camAlpha);
      this.camPos.lerp(this._camDesiredPos, camAlpha);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);

      const targetFov = 66 + Math.min(22, speed * 0.55);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, camAlpha);
        this.camera.updateProjectionMatrix();
      }

      // Keep directional key shadow frustum centered near hero
      if (!this.isSoftwareGl) {
        this.keyLight.position.set(
          this.physics.position.x + this._keyLightOffset.x,
          this.physics.position.y + this._keyLightOffset.y,
          this.physics.position.z + this._keyLightOffset.z
        );
        this.keyLight.target.position.copy(this.physics.position);
      }

      // Throttled HUD telemetry snapshot (~15 Hz)
      this.telemetryTimer += dt;
      if (this.telemetryTimer >= 0.065) {
        this.telemetryTimer = 0;
        this.onTelemetry({
          speed: Math.round(speed * 10) / 10,
          altitude: Math.max(0, Math.round(this.physics.position.y * 10) / 10),
          coresCollected: this.physics.coresCollected,
          totalCores: this.physics.totalCores,
          ropeActive: this.physics.ropeActive,
          hasGrappleTarget: this.physics.candidateHit !== null,
          ropeTension: this.physics.ropeTension,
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

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
