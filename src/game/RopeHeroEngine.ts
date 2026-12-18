import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { buildCityWorld, MAP_HALF_EXTENT, type CityWorld } from './city';
import { ExplosionManager } from './explosions';
import type { AssetLoadProgress } from './glbLoader';
import {
  DEFAULT_SETTINGS,
  getCharacterProfile,
  getStorylineSpec,
  WEAPONS,
  type CharacterId,
  type RopiumSettings,
  type StorylineId,
  type WeaponId,
} from './gameConfig';
import {
  animateHeroRig,
  applyCharacterToRig,
  createHeroRig,
  syncHeroWeaponVisual,
  type HeroRig,
} from './heroModel';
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
  missionTarget: { x: number; z: number } | null;
  buildings: Array<{ x: number; z: number; w: number; d: number }>;
  cars: Array<{ x: number; z: number; isPolice: boolean }>;
  helicopters: Array<{ x: number; z: number }>;
  tanks: Array<{ x: number; z: number }>;
  cores: Array<{ x: number; z: number }>;
  hostiles: Array<{ x: number; z: number }>;
  serviceZones: Array<{ x: number; z: number; kind: 'pay_n_spray' | 'ammu_nation' }>;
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
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  cash: number;
  wantedStars: number;
  kills: number;
  damageFlash: number;
  wasted: boolean;
  activeWeapon: WeaponId;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  aimActive: boolean;
  hitMarker: boolean;
  characterId: CharacterId;
  storylineId: StorylineId;
  missionStage: number;
  missionLabel: string;
  bannerText: string;
  minimap: MinimapSnapshot;
}

const MAX_TRACERS = 24;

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
  private explosions: ExplosionManager;
  private skyDome: THREE.Mesh;

  private ropeMesh: THREE.Mesh;
  private anchorMarker: THREE.Mesh;
  private targetReticle: THREE.Mesh;
  private shockwaveRing: THREE.Mesh;
  private waypointBeam: THREE.Mesh;
  private missionBeam: THREE.Mesh;
  private tracerLines: THREE.LineSegments;
  private tracerPositions: Float32Array;
  private tracerColors: Float32Array;
  private shellMeshes: THREE.Mesh[] = [];
  private shellGeo: THREE.SphereGeometry;
  private shellMat: THREE.MeshStandardMaterial;
  private shockwaveTimer = 0;

  private physics: HeroPhysicsState;
  private input: InputControls;
  private settings: RopiumSettings = { ...DEFAULT_SETTINGS };
  private menuMode = true;
  private camYaw = 0;
  private camPitch = -0.14;
  private manualLookTimer = 0;
  private screechCooldown = 0;
  private crashCooldown = 0;
  private sirenTimer = 0;
  private camPos = new THREE.Vector3(0, 4, 8);
  private camTarget = new THREE.Vector3(0, 1.6, 0);

  private stepTimer = 0;
  private engineTimer = 0;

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
  private _tmpColor = new THREE.Color();

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private dayPhase = 0.22; // Starts at warm Vice-City golden hour -> full day -> sunset -> neon night

  constructor(
    container: HTMLElement,
    input: InputControls,
    onTelemetry: (snap: TelemetrySnapshot) => void,
    onContextLost: (lost: boolean) => void,
    onAssetProgress?: (progress: AssetLoadProgress) => void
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
    this.renderer.toneMappingExposure = 1.28;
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
    const horizonFogColor = 0x1b2d4b;
    this.scene.background = new THREE.Color(horizonFogColor);
    this.scene.fog = new THREE.FogExp2(horizonFogColor, 0.00068);

    // Procedural GTA Golden-Hour / Twilight Atmospheric Sky Dome with glowing sun disc
    const skyGeo = new THREE.SphereGeometry(1750, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x0b1730) },
        uMidColor: { value: new THREE.Color(0x1e3a66) },
        uHorizonColor: { value: new THREE.Color(0xd97a54) },
        uSunDir: { value: new THREE.Vector3(0.42, 0.56, 0.34).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
          float sunDot = max(dot(dir, uSunDir), 0.0);
          col += vec3(1.0, 0.72, 0.38) * pow(sunDot, 12.0) * 0.42;
          col += vec3(1.0, 0.96, 0.84) * smoothstep(0.9965, 0.9992, sunDot) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    this.camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      1950
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x263248, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe3b8, 2.65);
    this.keyLight.position.copy(this._keyLightOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.radius = 3;
    const d = 75;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 250;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.98);
    rimLight.position.set(-55, 45, -60);
    this.scene.add(rimLight);

    this.explosions = new ExplosionManager(this.scene);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.city = buildCityWorld(maxAniso, this.isSoftwareGl, onAssetProgress);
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

    const mBeamGeo = new THREE.CylinderGeometry(0.9, 1.6, 120, 16, 1, true);
    const mBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.missionBeam = new THREE.Mesh(mBeamGeo, mBeamMat);
    this.missionBeam.visible = true;
    this.scene.add(this.missionBeam);

    this.tracerPositions = new Float32Array(MAX_TRACERS * 2 * 3);
    this.tracerColors = new Float32Array(MAX_TRACERS * 2 * 3);
    const tracerGeo = new THREE.BufferGeometry();
    tracerGeo.setAttribute('position', new THREE.BufferAttribute(this.tracerPositions, 3));
    tracerGeo.setAttribute('color', new THREE.BufferAttribute(this.tracerColors, 3));
    tracerGeo.setDrawRange(0, 0);
    const tracerMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
    });
    this.tracerLines = new THREE.LineSegments(tracerGeo, tracerMat);
    this.tracerLines.frustumCulled = false;
    this.scene.add(this.tracerLines);

    this.shellGeo = new THREE.SphereGeometry(0.32, 10, 8);
    this.shellMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 2.4,
    });

    const initialChar = getCharacterProfile('vex');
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
      explosions: [],
      justLatched: false,
      justJumped: false,
      justSwingReleased: false,
      justPickedCore: false,
      justFiredCannon: false,
      justFiredGun: null,
      justHitTarget: false,
      justReloaded: false,
      justHonked: false,
      justCompletedMission: false,
      justEnteredVehicle: false,
      justWasted: false,
      justRespawned: false,
      justCrashed: false,
      justScreeched: false,
      activeVehicle: null,
      nearbyVehicle: null,
      shells: [],
      waypoint: null,
      characterId: initialChar.id,
      health: initialChar.maxHealth,
      maxHealth: initialChar.maxHealth,
      armor: initialChar.maxArmor,
      maxArmor: initialChar.maxArmor,
      cash: 500,
      wantedStars: 0,
      wantedHeat: 0,
      kills: 0,
      damageFlash: 0,
      wastedTimer: 0,
      activeWeapon: 'pistol',
      ammo: {
        rope: 0,
        pistol: WEAPONS.pistol.magSize,
        smg: WEAPONS.smg.magSize,
        shotgun: WEAPONS.shotgun.magSize,
        railgun: WEAPONS.railgun.magSize,
      },
      fireCooldown: 0,
      reloadTimer: 0,
      aimActive: false,
      hitMarkerTimer: 0,
      tracers: [],
      storylineId: 'shadow_protocol',
      missionStage: 0,
      killsAtStageStart: 0,
      coresAtStageStart: 0,
      bannerText: '',
      bannerTimer: 0,
    };

    applyCharacterToRig(this.heroRig, initialChar);
    syncHeroWeaponVisual(this.heroRig, this.physics.activeWeapon);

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

  public setMenuMode(active: boolean) {
    this.menuMode = active;
    if (active) {
      this.clearHeldInputs();
    } else {
      this.clock.getDelta();
    }
  }

  public applySettings(settings: RopiumSettings) {
    this.settings = { ...settings };
    this.audio.setMuted(!settings.soundEnabled);
    this.audio.setVolume(settings.volume);
  }

  public setCharacter(id: CharacterId) {
    const profile = getCharacterProfile(id);
    this.physics.characterId = profile.id;
    this.physics.maxHealth = profile.maxHealth;
    this.physics.maxArmor = profile.maxArmor;
    this.physics.health = profile.maxHealth;
    this.physics.armor = profile.maxArmor;
    applyCharacterToRig(this.heroRig, profile);
  }

  public selectStoryline(id: StorylineId) {
    this.physics.storylineId = id;
    this.physics.missionStage = 0;
    this.physics.killsAtStageStart = this.physics.kills;
    this.physics.coresAtStageStart = this.physics.coresCollected;
    const spec = getStorylineSpec(id);
    this.physics.bannerText = `${spec.title} ACTIVE`;
    this.physics.bannerTimer = 2.4;
  }

  public setWeapon(id: WeaponId) {
    this.physics.activeWeapon = id;
    this.physics.reloadTimer = 0;
    syncHeroWeaponVisual(this.heroRig, id);
    this.audio.playReload();
  }

  public triggerReload() {
    this.input.reloadQueued = true;
  }

  private clearHeldInputs() {
    this.input.moveX = 0;
    this.input.moveY = 0;
    this.input.ropeHeld = false;
    this.input.reelHeld = false;
    this.input.jumpQueued = false;
    this.input.slamQueued = false;
    this.input.ascendHeld = false;
    this.input.descendHeld = false;
    this.input.steerLeftHeld = false;
    this.input.steerRightHeld = false;
    this.input.gasHeld = false;
    this.input.brakeHeld = false;
    this.input.fireHeld = false;
    this.input.aimHeld = false;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta();
    } else {
      this.clearHeldInputs();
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
    this.physics.wantedHeat = 0;
    this.physics.wantedStars = 0;
    const profile = getCharacterProfile(this.physics.characterId);
    this.physics.health = profile.maxHealth;
    this.physics.armor = profile.maxArmor;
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

  private syncTracers() {
    const count = Math.min(this.physics.tracers.length, MAX_TRACERS);
    for (let i = 0; i < count; i++) {
      const tr = this.physics.tracers[i];
      const base = i * 6;
      this.tracerPositions[base] = tr.start.x;
      this.tracerPositions[base + 1] = tr.start.y;
      this.tracerPositions[base + 2] = tr.start.z;
      this.tracerPositions[base + 3] = tr.end.x;
      this.tracerPositions[base + 4] = tr.end.y;
      this.tracerPositions[base + 5] = tr.end.z;

      this._tmpColor.setHex(tr.color);
      this.tracerColors[base] = this._tmpColor.r;
      this.tracerColors[base + 1] = this._tmpColor.g;
      this.tracerColors[base + 2] = this._tmpColor.b;
      this.tracerColors[base + 3] = 1;
      this.tracerColors[base + 4] = 1;
      this.tracerColors[base + 5] = 1;
    }
    const geo = this.tracerLines.geometry;
    geo.setDrawRange(0, count * 2);
    if (count > 0) {
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    if (!this.paused && this.menuMode) {
      // Cinematic orbit around the live 3D Hero while on ROPIUM Loading / Main Menu
      this.camYaw += dt * 0.28;
      this.heroRig.root.visible = true;
      this.heroRig.contactShadow.visible = true;
      this.heroRig.root.position.copy(this.physics.position);
      this.heroRig.root.rotation.y = this.physics.yaw;
      syncHeroWeaponVisual(this.heroRig, this.physics.activeWeapon);
      animateHeroRig(this.heroRig, elapsed, 0, 0, true, false, null, false, dt);

      const camDist = 6.2;
      this._camDesiredTarget.set(
        this.physics.position.x,
        this.physics.position.y + 1.35,
        this.physics.position.z
      );
      this._camDesiredPos.set(
        this._camDesiredTarget.x + Math.sin(this.camYaw) * camDist,
        this._camDesiredTarget.y + 1.15,
        this._camDesiredTarget.z + Math.cos(this.camYaw) * camDist
      );
      const alpha = 1 - Math.exp(-6 * dt);
      this.camTarget.lerp(this._camDesiredTarget, alpha);
      this.camPos.lerp(this._camDesiredPos, alpha);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
    } else if (!this.paused) {
      const lookScale = this.settings.sensitivity * (this.physics.aimActive ? 0.56 : 1.0);
      const userLooked =
        Math.abs(this.input.lookDeltaX) > 0.01 || Math.abs(this.input.lookDeltaY) > 0.01;
      if (userLooked) {
        this.manualLookTimer = 1.45;
      } else if (this.manualLookTimer > 0) {
        this.manualLookTimer = Math.max(0, this.manualLookTimer - dt);
      }

      this.camYaw -= this.input.lookDeltaX * 0.0052 * lookScale;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch - this.input.lookDeltaY * 0.0042 * lookScale,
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
        this.city.npcs,
        this.city.pickups,
        this.city.barrels,
        this.city.serviceZones,
        this.settings.drivingMode,
        dt
      );

      // Dynamic GTA Day / Golden Sunset / Neon Night atmospheric cycle (~4 min full day)
      this.dayPhase = (this.dayPhase + dt / 240) % 1.0;
      const sunAngle = this.dayPhase * Math.PI * 2;
      const sunElev = Math.sin(sunAngle); // -1..+1
      const dayBlend = THREE.MathUtils.clamp((sunElev + 0.15) / 0.85, 0, 1);
      const sunsetGlow = Math.max(0, 1 - Math.abs(sunElev - 0.12) * 3.4);

      const skyMat = this.skyDome.material as THREE.ShaderMaterial;
      skyMat.uniforms.uSunDir.value
        .set(Math.cos(sunAngle) * 0.72, Math.max(0.06, sunElev * 0.8 + 0.12), 0.34)
        .normalize();
      skyMat.uniforms.uTopColor.value
        .setRGB(
          0.03 + dayBlend * 0.08,
          0.05 + dayBlend * 0.24,
          0.12 + dayBlend * 0.44
        );
      skyMat.uniforms.uMidColor.value
        .setRGB(
          0.07 + dayBlend * 0.16 + sunsetGlow * 0.22,
          0.12 + dayBlend * 0.32 + sunsetGlow * 0.06,
          0.24 + dayBlend * 0.42
        );
      skyMat.uniforms.uHorizonColor.value
        .setRGB(
          0.12 + dayBlend * 0.38 + sunsetGlow * 0.46,
          0.14 + dayBlend * 0.38 + sunsetGlow * 0.2,
          0.26 + dayBlend * 0.36
        );
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(skyMat.uniforms.uMidColor.value);
      }
      this.keyLight.intensity = 0.85 + dayBlend * 2.1;
      this.keyLight.color.setRGB(1.0, 0.76 + dayBlend * 0.2, 0.56 + dayBlend * 0.32);
      this.hemiLight.intensity = 0.55 + dayBlend * 0.75;

      // Snap camera behind vehicle immediately upon entering, or reset behind Starting Point on respawn
      if (this.physics.justEnteredVehicle) {
        this.manualLookTimer = 0;
      }
      if (this.physics.justRespawned) {
        this.camYaw = 0;
        this.camPitch = -0.14;
        this.manualLookTimer = 0;
      }

      // GTA Auto-Follow Driving Camera for Cars, Bikes, and Tanks
      const avRef = this.physics.activeVehicle;
      if (avRef && (avRef.type === 'car' || avRef.type === 'tank') && this.manualLookTimer <= 0) {
        const vehYaw =
          avRef.type === 'car'
            ? this.city.cars[avRef.index].yaw
            : this.city.tanks[avRef.index].yaw;
        const vehFwdSpd =
          avRef.type === 'car'
            ? this.city.cars[avRef.index].forwardSpeed
            : this.city.tanks[avRef.index].forwardSpeed;
        const targetYaw = vehYaw + Math.PI;
        let diff = targetYaw - this.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const alignSpeed =
          vehFwdSpd > 1.0
            ? Math.min(7.5, 3.6 + vehFwdSpd * 0.14)
            : avRef.type === 'car'
              ? 3.0
              : 1.8;
        this.camYaw += diff * (1 - Math.exp(-alignSpeed * dt));
        this.camPitch = THREE.MathUtils.lerp(this.camPitch, -0.18, 1 - Math.exp(-3.2 * dt));
      }

      // Trigger GTA audio & multi-stage 3D explosions
      if (this.physics.justLatched) this.audio.playGrappleLatch();
      if (this.physics.justJumped) this.audio.playJump(false);
      if (this.physics.justSwingReleased) this.audio.playJump(true);
      if (this.physics.justPickedCore) this.audio.playCorePickup();
      if (this.physics.justFiredCannon) this.audio.playExplosion(0.82);
      if (this.physics.justFiredGun) this.audio.playGunshot(this.physics.justFiredGun);
      if (this.physics.justHitTarget) this.audio.playHitMarker();
      if (this.physics.justReloaded) this.audio.playReload();
      if (this.physics.justHonked) this.audio.playHorn();
      if (this.physics.justCompletedMission) this.audio.playMissionComplete();
      if (this.physics.justWasted) this.audio.playWasted();

      if (this.screechCooldown > 0) this.screechCooldown = Math.max(0, this.screechCooldown - dt);
      if (this.physics.justScreeched && this.screechCooldown <= 0) {
        this.audio.playTireScreech();
        this.screechCooldown = 0.28;
      }

      if (this.crashCooldown > 0) this.crashCooldown = Math.max(0, this.crashCooldown - dt);
      if (this.physics.justCrashed && this.crashCooldown <= 0) {
        this.audio.playCarCrash(1.0);
        this.crashCooldown = 0.35;
      }

      if (this.physics.wantedStars >= 1 && this.physics.wastedTimer <= 0) {
        this.sirenTimer -= dt;
        if (this.sirenTimer <= 0) {
          this.audio.playSirenPulse();
          this.sirenTimer = this.physics.wantedStars >= 3 ? 0.85 : 1.35;
        }
      } else {
        this.sirenTimer = 0.3;
      }

      for (let ei = 0; ei < this.physics.explosions.length; ei++) {
        const exp = this.physics.explosions[ei];
        this.explosions.spawn(exp.pos, exp.scale, exp.kind, this.camera.position);
        this.audio.playExplosion(exp.scale);
      }

      if (this.physics.shockwaveJustTriggered) {
        this.shockwaveTimer = 0.45;
        this.shockwaveRing.position.copy(this.physics.shockwaveJustTriggered);
        this.shockwaveRing.position.y += 0.15;
        this.shockwaveRing.scale.set(1, 1, 1);
        this.shockwaveRing.visible = true;
      }

      this.explosions.update(dt);

      const speed = this.physics.velocity.length();
      const horizSpeed = Math.hypot(this.physics.velocity.x, this.physics.velocity.z);
      this.audio.updateWind(
        speed,
        this.physics.ropeActive || this.physics.activeVehicle?.type === 'helicopter'
      );

      // Rhythmic footsteps & driving engine pulses
      const inVehicle = this.physics.activeVehicle !== null;
      if (!inVehicle && this.physics.grounded && horizSpeed > 1.8) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          this.audio.playFootstep();
          this.stepTimer = THREE.MathUtils.clamp(0.46 - horizSpeed * 0.011, 0.2, 0.44);
        }
      } else {
        this.stepTimer = 0.08;
      }

      if (inVehicle && this.physics.activeVehicle) {
        this.engineTimer -= dt;
        if (this.engineTimer <= 0) {
          const av = this.physics.activeVehicle;
          const engineKind =
            av.type === 'helicopter'
              ? 'helicopter'
              : av.type === 'tank'
                ? 'tank'
                : av.style === 'supercar'
                  ? 'supercar'
                  : av.style === 'bike'
                    ? 'bike'
                    : 'car';
          this.audio.playEnginePulse(speed, engineKind);
          this.engineTimer =
            av.type === 'helicopter'
              ? 0.14
              : THREE.MathUtils.clamp(0.24 - speed * 0.003, 0.095, 0.24);
        }
      } else {
        this.engineTimer = 0.05;
      }

      this.heroRig.root.visible = !inVehicle;
      this.heroRig.contactShadow.visible = !inVehicle;

      if (!inVehicle) {
        this.heroRig.root.position.copy(this.physics.position);
        this.heroRig.root.rotation.y = this.physics.yaw;
        syncHeroWeaponVisual(this.heroRig, this.physics.activeWeapon);
        const aimingGun =
          WEAPONS[this.physics.activeWeapon].isGun &&
          (this.physics.aimActive || this.input.fireHeld);
        animateHeroRig(
          this.heroRig,
          elapsed,
          horizSpeed,
          this.physics.velocity.y,
          this.physics.grounded,
          this.physics.ropeActive,
          this.physics.ropeActive ? this.physics.ropeAnchor : null,
          aimingGun,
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

      // Update animated .glb citizens & guards
      for (let mi = 0; mi < this.city.mixers.length; mi++) {
        this.city.mixers[mi].update(dt);
      }

      // Sync bullet tracers
      this.syncTracers();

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

      // Sync Storyline Mission Beacon
      const story = getStorylineSpec(this.physics.storylineId);
      const stage = story.stages[Math.min(this.physics.missionStage, story.stages.length - 1)];
      if (stage) {
        this.missionBeam.position.set(stage.target.x, 60, stage.target.z);
        this.missionBeam.visible = true;
        (this.missionBeam.material as THREE.MeshBasicMaterial).opacity =
          0.22 + Math.sin(elapsed * 4.2) * 0.1;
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
        if (
          !inVehicle &&
          this.physics.activeWeapon === 'rope' &&
          this.physics.candidateHit &&
          this.physics.candidateNormal
        ) {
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
      const adsOn = !inVehicle && this.physics.aimActive;

      const camDist = adsOn
        ? 4.2
        : this.physics.activeVehicle?.type === 'helicopter'
          ? 16.5
          : this.physics.activeVehicle?.type === 'tank'
            ? 14.5
            : this.physics.activeVehicle?.type === 'car'
              ? 12.0
              : this.physics.ropeActive
                ? 11.5
                : 9.2;

      const targetHeight = adsOn
        ? 1.62
        : this.physics.activeVehicle?.type === 'helicopter'
          ? 2.2
          : this.physics.activeVehicle?.type === 'tank'
            ? 2.4
            : 1.85;

      const shoulderShift = adsOn ? 0.92 : 0;
      const rightX = Math.cos(this.camYaw) * shoulderShift;
      const rightZ = -Math.sin(this.camYaw) * shoulderShift;

      this._camDesiredTarget.set(
        this.physics.position.x + rightX,
        this.physics.position.y + targetHeight,
        this.physics.position.z + rightZ
      );
      this._camDesiredPos.set(
        this._camDesiredTarget.x + sy * cp * camDist,
        Math.max(1.3, this._camDesiredTarget.y - sp * camDist + (adsOn ? 0.45 : 1.5)),
        this._camDesiredTarget.z + cy * cp * camDist
      );

      const camAlpha = 1 - Math.exp(-(adsOn ? 20 : 14) * dt);
      this.camTarget.lerp(this._camDesiredTarget, camAlpha);
      this.camPos.lerp(this._camDesiredPos, camAlpha);
      const shake = this.explosions.getShakeOffset();
      this.camera.position.copy(this.camPos).add(shake);
      this.camera.lookAt(this.camTarget);
      this.skyDome.position.copy(this.camera.position);

      const targetFov = adsOn
        ? this.physics.activeWeapon === 'railgun'
          ? 36
          : 48
        : 66 + Math.min(22, speed * 0.5);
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
        const weaponSpec = WEAPONS[this.physics.activeWeapon];
        const stageInfo = story.stages[Math.min(this.physics.missionStage, story.stages.length - 1)];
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
          health: Math.ceil(this.physics.health),
          maxHealth: this.physics.maxHealth,
          armor: Math.ceil(this.physics.armor),
          maxArmor: this.physics.maxArmor,
          cash: this.physics.cash,
          wantedStars: this.physics.wantedStars,
          kills: this.physics.kills,
          damageFlash: this.physics.damageFlash,
          wasted: this.physics.wastedTimer > 0,
          activeWeapon: this.physics.activeWeapon,
          ammo: this.physics.ammo[this.physics.activeWeapon],
          maxAmmo: weaponSpec.magSize,
          reloading: this.physics.reloadTimer > 0,
          aimActive: this.physics.aimActive,
          hitMarker: this.physics.hitMarkerTimer > 0,
          characterId: this.physics.characterId,
          storylineId: this.physics.storylineId,
          missionStage: this.physics.missionStage,
          missionLabel: stageInfo?.label ?? 'Free Roam',
          bannerText: this.physics.bannerTimer > 0 ? this.physics.bannerText : '',
          minimap: {
            heroX: this.physics.position.x,
            heroZ: this.physics.position.z,
            heroYaw: this.physics.yaw,
            camYaw: this.camYaw,
            ropeAnchor: this.physics.ropeActive
              ? { x: this.physics.ropeAnchor.x, z: this.physics.ropeAnchor.z }
              : null,
            waypoint: this.physics.waypoint,
            missionTarget: stageInfo ? stageInfo.target : null,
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
            hostiles: this.city.npcs
              .filter((n) => n.hostile && n.respawnTimer <= 0)
              .map((n) => ({ x: n.position.x, z: n.position.z })),
            serviceZones: this.city.serviceZones.map((z) => ({
              x: z.position.x,
              z: z.position.z,
              kind: z.kind,
            })),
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
    this.explosions.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.city.cancelAsyncLoads();
    this.city.disposables.forEach((d) => d.dispose());
    this.heroRig.activeGlb?.mixer.stopAllAction();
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
    this.missionBeam.geometry.dispose();
    (this.missionBeam.material as THREE.Material).dispose();
    this.tracerLines.geometry.dispose();
    (this.tracerLines.material as THREE.Material).dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
