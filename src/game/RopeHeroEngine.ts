import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GameAudio } from './audio';
import { buildCityWorld, MAP_HALF_EXTENT, type CityWorld } from './city';
import { ExplosionManager } from './explosions';
import { setGlbMaxAnisotropy, type AssetLoadProgress } from './glbLoader';
import {
  DEFAULT_SETTINGS,
  getCharacterProfile,
  getStorylineSpec,
  SHOP_PRICES,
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
  getHeroMuzzleWorldPosition,
  syncHeroWeaponVisual,
  triggerHeroFireAnimation,
  type HeroRig,
} from './heroModel';
import {
  findSafeTeleportY,
  stepSimulation,
  type ActiveVehicleRef,
  type AimTargetKind,
  type HeroPhysicsState,
  type InputControls,
} from './physics';
import { findNearestDryPoint, isWaterAt, WATER_LEVEL_OCEAN } from './worldMapData';
import {
  createFloatingOrigin,
  maybeRebaseFloatingOrigin,
  updateWorldChunks,
  type FloatingOriginState,
} from './worldStreaming';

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
  boats?: Array<{ x: number; z: number; style: 'yacht' | 'speedboat' | 'cruiser' }>;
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
  isSwimming: boolean;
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
  ownedWeapons: Record<WeaponId, boolean>;
  ammo: number;
  reserveAmmo: Record<WeaponId, number>;
  maxAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  aimActive: boolean;
  aimTargetKind: AimTargetKind;
  aimBloom: number;
  hitMarker: boolean;
  headshotMarker: boolean;
  characterId: CharacterId;
  storylineId: StorylineId;
  missionStage: number;
  missionLabel: string;
  bannerText: string;
  originRebases: number;
  streamedChunks: number;
  totalChunks: number;
  minimap: MinimapSnapshot;
}

const MAX_TRACERS = 24;

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.2 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.06 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      // Subtle contrast & cool-shadow / warm-highlight California daylight film grade
      col = (col - 0.5) * uContrast + 0.5;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);
      col *= mix(vec3(0.96, 0.985, 1.02), vec3(1.03, 1.005, 0.965), smoothstep(0.18, 0.85, lum));
      // Soft natural camera lens vignette
      vec2 p = vUv - 0.5;
      float vig = 1.0 - dot(p, p) * (uVignette * 2.2);
      col *= clamp(vig, 0.72, 1.0);
      gl_FragColor = vec4(max(col, 0.0), tex.a);
    }
  `,
};

export class RopeHeroEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;

  private city: CityWorld;
  private worldRoot: THREE.Group;
  private origin: FloatingOriginState = createFloatingOrigin();
  private chunkStreamTimer = 0;
  private activeDetailedChunks = 0;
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
  // Pooled spinning brass shell casings & bullet impact spark/dust particles
  private brassPool: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    life: number;
  }> = [];
  private brassCursor = 0;
  private brassGeo: THREE.CylinderGeometry;
  private brassMat: THREE.MeshStandardMaterial;
  private impactPool: Array<{
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
    maxLife: number;
  }> = [];
  private impactCursor = 0;
  private impactGeo: THREE.BoxGeometry;
  private impactSparkMat: THREE.MeshBasicMaterial;
  private impactDustMat: THREE.MeshBasicMaterial;
  private impactFleshMat: THREE.MeshBasicMaterial;
  private hdriLoaded = false;
  private shockwaveTimer = 0;

  private physics: HeroPhysicsState;
  private input: InputControls;
  private settings: RopiumSettings = { ...DEFAULT_SETTINGS };
  private menuMode = true;
  private camYaw = 0;
  private camPitch = -0.09;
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
  private elapsedTime = 0;
  private disposed = false;
  private renderSuspended = false;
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
  private _camGlobalPos = new THREE.Vector3();
  private _renderTarget = new THREE.Vector3();
  private _camFwd = new THREE.Vector3(0, 0, -1);
  private _muzzlePos = new THREE.Vector3();
  private _lookQuat = new THREE.Quaternion();
  private _keyLightOffset = new THREE.Vector3(96, 78, 62);
  private _sunDir = new THREE.Vector3(96, 78, 62).normalize();
  private _tmpColor = new THREE.Color();

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private dayPhase = 0.22; // Late-afternoon golden California sun for long dramatic skyscraper shadows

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
    this.renderer.toneMappingExposure = 1.02;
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
    const horizonFogColor = 0xc2d2e0;
    this.scene.background = new THREE.Color(horizonFogColor);
    this.scene.fog = new THREE.FogExp2(horizonFogColor, 0.00018);

    // Fallback atmospheric sky dome (visible before Poly Haven HDRI loads & during night cycle)
    const skyGeo = new THREE.SphereGeometry(14500, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2e64a8) },
        uMidColor: { value: new THREE.Color(0x7fb0dc) },
        uHorizonColor: { value: new THREE.Color(0xd7e4ef) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.34).normalize() },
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
          col += vec3(1.0, 0.88, 0.68) * pow(sunDot, 16.0) * 0.35;
          col += vec3(1.0, 0.98, 0.92) * smoothstep(0.997, 0.9993, sunDot) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    this.camera = new THREE.PerspectiveCamera(
      66,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.45,
      16500
    );

    // Zero-frame fallback IBL, immediately upgraded with real Poly Haven CC0 Coastal Daylight HDRI
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();

    new RGBELoader().load(
      '/assets/hdri/coastal_day_1k.hdr',
      (hdrTex) => {
        if (this.disposed) {
          hdrTex.dispose();
          return;
        }
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        const hdriPmrem = new THREE.PMREMGenerator(this.renderer);
        hdriPmrem.compileEquirectangularShader();
        const nextRT = hdriPmrem.fromEquirectangular(hdrTex);
        hdriPmrem.dispose();
        hdrTex.dispose();

        const oldRT = this.envRT;
        this.envRT = nextRT;
        this.scene.environment = nextRT.texture;
        this.scene.environmentIntensity = 1.05;
        this.scene.background = nextRT.texture;
        this.scene.backgroundBlurriness = 0.012;
        this.scene.backgroundIntensity = 1.0;
        this.hdriLoaded = true;
        this.skyDome.visible = false;
        oldRT.dispose();
      },
      undefined,
      () => {
        // Keep procedural sky dome + RoomEnvironment fallback if offline
      }
    );

    // Calibrated Los Santos late-afternoon golden sun & cool Pacific sky hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0xc2dcf5, 0x52493f, 0.86);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffeacc, 2.95);
    this.keyLight.position.copy(this._keyLightOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowSize =
      !this.isSoftwareGl && this.renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.radius = 2.0;
    const d = 96;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 14;
    this.keyLight.shadow.camera.far = 310;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle cinematic GPU post-processing pipeline (bypassed on software WebGL for speed)
    if (!this.isSoftwareGl) {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      // Strictly high-threshold bloom so only muzzle flash, headlights, explosions & sun glitter glow
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.35, 1.25));
      this.composer.addPass(new ShaderPass(CinematicGradeShader));
      this.composer.addPass(new OutputPass());
    }

    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'floating_origin_world_root';
    this.scene.add(this.worldRoot);

    this.explosions = new ExplosionManager(this.worldRoot);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    setGlbMaxAnisotropy(maxAniso);
    this.city = buildCityWorld(maxAniso, this.isSoftwareGl, onAssetProgress);
    this.worldRoot.add(this.city.root);

    this.buildingFootprints = this.city.colliders.map((b) => ({
      x: b.center.x,
      z: b.center.z,
      w: b.width,
      d: b.depth,
    }));

    this.heroRig = createHeroRig(this.isSoftwareGl);
    this.worldRoot.add(this.heroRig.root);
    this.worldRoot.add(this.heroRig.contactShadow);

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
    this.worldRoot.add(this.ropeMesh);

    const anchorGeo = new THREE.SphereGeometry(0.45, 12, 10);
    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
    });
    this.anchorMarker = new THREE.Mesh(anchorGeo, anchorMat);
    this.anchorMarker.visible = false;
    this.worldRoot.add(this.anchorMarker);

    const reticleGeo = new THREE.RingGeometry(0.55, 0.78, 28);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    this.targetReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.targetReticle.visible = false;
    this.worldRoot.add(this.targetReticle);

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
    this.worldRoot.add(this.shockwaveRing);

    // Subtle realistic low-key waypoint & mission beacons (no garish opaque arcade laser pillars)
    const beamGeo = new THREE.CylinderGeometry(0.18, 0.35, 42, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waypointBeam = new THREE.Mesh(beamGeo, beamMat);
    this.waypointBeam.visible = false;
    this.worldRoot.add(this.waypointBeam);

    const mBeamGeo = new THREE.CylinderGeometry(0.28, 0.55, 36, 12, 1, true);
    const mBeamMat = new THREE.MeshBasicMaterial({
      color: 0xd9a441,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.missionBeam = new THREE.Mesh(mBeamGeo, mBeamMat);
    this.missionBeam.visible = true;
    this.worldRoot.add(this.missionBeam);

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
    this.worldRoot.add(this.tracerLines);

    this.shellGeo = new THREE.SphereGeometry(0.32, 10, 8);
    this.shellMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 2.4,
    });

    // Pooled 3D ejecting spinning brass shell casings (24 instances)
    this.brassGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.048, 6);
    this.brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      metalness: 0.92,
      roughness: 0.24,
    });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(this.brassGeo, this.brassMat);
      m.visible = false;
      this.worldRoot.add(m);
      this.brassPool.push({
        mesh: m,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        life: 0,
      });
    }

    // Pooled 3D bullet impact spark & concrete dust bursts (36 instances)
    this.impactGeo = new THREE.BoxGeometry(0.06, 0.06, 0.14);
    this.impactSparkMat = new THREE.MeshBasicMaterial({ color: 0xffd066 });
    this.impactDustMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
    this.impactFleshMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.impactGeo, this.impactSparkMat);
      m.visible = false;
      this.worldRoot.add(m);
      this.impactPool.push({
        mesh: m,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.25,
      });
    }

    const initialChar = getCharacterProfile('vex');
    this.physics = {
      position: new THREE.Vector3(0, 0.28, 0),
      velocity: new THREE.Vector3(0, 0, 0),
      yaw: Math.PI,
      grounded: true,
      groundY: 0.28,
      isSwimming: false,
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
      waterSplashQueue: [],
      wakeFoamQueue: [],
      wreckSmokeQueue: [],
      justLatched: false,
      justJumped: false,
      justSwingReleased: false,
      justPickedCore: false,
      justFiredCannon: false,
      justFiredGun: null,
      justHitTarget: false,
      justHeadshot: false,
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
      ownedWeapons: {
        rope: true,
        pistol: WEAPONS.pistol.startingOwned,
        smg: WEAPONS.smg.startingOwned,
        shotgun: WEAPONS.shotgun.startingOwned,
        rifle: WEAPONS.rifle.startingOwned,
        sniper: WEAPONS.sniper.startingOwned,
        railgun: WEAPONS.railgun.startingOwned,
      },
      ammo: {
        rope: 0,
        pistol: WEAPONS.pistol.magSize,
        smg: WEAPONS.smg.magSize,
        shotgun: WEAPONS.shotgun.magSize,
        rifle: WEAPONS.rifle.magSize,
        sniper: WEAPONS.sniper.magSize,
        railgun: WEAPONS.railgun.magSize,
      },
      reserveAmmo: {
        rope: 0,
        pistol: WEAPONS.pistol.startingReserve,
        smg: WEAPONS.smg.startingReserve,
        shotgun: WEAPONS.shotgun.startingReserve,
        rifle: WEAPONS.rifle.startingReserve,
        sniper: WEAPONS.sniper.startingReserve,
        railgun: WEAPONS.railgun.startingReserve,
      },
      fireCooldown: 0,
      reloadTimer: 0,
      reloadDuration: 0.95,
      aimActive: false,
      aimPoint: new THREE.Vector3(0, 1.5, -40),
      aimTargetKind: 'none',
      aimTargetDist: 40,
      weaponBloom: 0.012,
      recoilKickPitch: 0,
      recoilKickYaw: 0,
      aimAssistYaw: 0,
      aimAssistPitch: 0,
      hitMarkerTimer: 0,
      headshotMarkerTimer: 0,
      bulletImpacts: [],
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
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.tick();
  }

  private handleVisibilityChange = () => {
    if (document.hidden) {
      // Stop both the normal RAF loop and the software-renderer timeout loop while
      // the tab is backgrounded. Mobile browsers otherwise keep burning battery.
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.clock.stop();
      return;
    }

    if (!this.disposed) {
      // Restart the clock without counting background time as a giant simulation
      // step; elapsedTime is maintained separately for continuous visual effects.
      this.clock.start();
      this.tick();
    }
  };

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
    if (!this.isSoftwareGl) {
      const nativeDpr = window.devicePixelRatio || 1;
      const maxDpr =
        settings.graphicsQuality === 'performance'
          ? 1
          : settings.graphicsQuality === 'high'
            ? Math.min(nativeDpr, 2)
            : Math.min(nativeDpr, 1.5);
      this.renderer.setPixelRatio(maxDpr);
      this.composer?.setPixelRatio(maxDpr);
      this.keyLight.castShadow = settings.graphicsQuality !== 'performance';
    }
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

  public setMissionStage(id: StorylineId, stageIndex: number) {
    const spec = getStorylineSpec(id);
    const clamped = Math.max(0, Math.min(spec.stages.length - 1, stageIndex));
    this.physics.storylineId = id;
    this.physics.missionStage = clamped;
    this.physics.killsAtStageStart = this.physics.kills;
    this.physics.coresAtStageStart = this.physics.coresCollected;
    const stage = spec.stages[clamped];
    this.physics.waypoint = { x: stage.target.x, z: stage.target.z };
    this.physics.bannerText = `${spec.title} · STAGE ${clamped + 1}`;
    this.physics.bannerTimer = 2.6;
  }

  public grantCash(amount: number, reason?: string) {
    if (!Number.isFinite(amount) || amount === 0) return;
    this.physics.cash = Math.max(0, Math.round(this.physics.cash + amount));
    if (reason) {
      this.physics.bannerText = reason;
      this.physics.bannerTimer = 2.2;
    }
  }

  public addOwnedWeapon(id: WeaponId) {
    const spec = WEAPONS[id];
    this.physics.ownedWeapons[id] = true;
    this.physics.ammo[id] = Math.max(this.physics.ammo[id] ?? 0, spec.magSize);
    this.physics.reserveAmmo[id] = Math.max(this.physics.reserveAmmo[id] ?? 0, spec.startingReserve);
    this.physics.activeWeapon = id;
    syncHeroWeaponVisual(this.heroRig, id);
  }

  public hydrateProgress(snapshot: {
    cash?: number;
    ownedWeapons?: Partial<Record<WeaponId, boolean>>;
    reserveAmmo?: Partial<Record<WeaponId, number>>;
    characterId?: CharacterId;
    storylineId?: StorylineId;
  }) {
    if (typeof snapshot.cash === 'number' && Number.isFinite(snapshot.cash)) {
      this.physics.cash = Math.max(0, Math.round(snapshot.cash));
    }
    if (snapshot.ownedWeapons) {
      for (const key of Object.keys(WEAPONS) as WeaponId[]) {
        if (snapshot.ownedWeapons[key]) {
          this.physics.ownedWeapons[key] = true;
        }
      }
    }
    if (snapshot.reserveAmmo) {
      for (const key of Object.keys(WEAPONS) as WeaponId[]) {
        const val = snapshot.reserveAmmo[key];
        if (typeof val === 'number' && Number.isFinite(val)) {
          this.physics.reserveAmmo[key] = Math.max(0, Math.round(val));
        }
      }
    }
    if (snapshot.characterId) {
      this.setCharacter(snapshot.characterId);
    }
    if (snapshot.storylineId) {
      this.selectStoryline(snapshot.storylineId);
    }
    syncHeroWeaponVisual(this.heroRig, this.physics.activeWeapon);
  }

  public restoreFullVitals() {
    this.physics.health = this.physics.maxHealth;
    this.physics.armor = this.physics.maxArmor;
    this.physics.wantedStars = 0;
  }

  public setWeapon(id: WeaponId) {
    if (!this.physics.ownedWeapons[id]) return;
    this.physics.activeWeapon = id;
    this.physics.reloadTimer = 0;
    syncHeroWeaponVisual(this.heroRig, id);
    this.audio.playReload();
  }

  public buyWeapon(id: WeaponId): boolean {
    const spec = WEAPONS[id];
    if (this.physics.ownedWeapons[id]) {
      this.setWeapon(id);
      return true;
    }
    if (this.physics.cash < spec.price) {
      this.physics.bannerText = `NEED $${spec.price} FOR ${spec.label}`;
      this.physics.bannerTimer = 2.0;
      return false;
    }
    this.physics.cash -= spec.price;
    this.physics.ownedWeapons[id] = true;
    this.physics.ammo[id] = spec.magSize;
    this.physics.reserveAmmo[id] = Math.max(this.physics.reserveAmmo[id], spec.startingReserve);
    this.physics.activeWeapon = id;
    this.physics.reloadTimer = 0;
    syncHeroWeaponVisual(this.heroRig, id);
    this.audio.playCorePickup();
    this.physics.bannerText = `PURCHASED ${spec.fullName.toUpperCase()} (-$${spec.price})`;
    this.physics.bannerTimer = 2.4;
    return true;
  }

  public buyAmmo(id: WeaponId): boolean {
    const spec = WEAPONS[id];
    if (!spec.isGun || !this.physics.ownedWeapons[id]) return false;
    if (this.physics.cash < spec.ammoPackPrice) {
      this.physics.bannerText = `NEED $${spec.ammoPackPrice} FOR ${spec.label} AMMO`;
      this.physics.bannerTimer = 2.0;
      return false;
    }
    this.physics.cash -= spec.ammoPackPrice;
    this.physics.reserveAmmo[id] = (this.physics.reserveAmmo[id] ?? 0) + spec.ammoPackSize;
    this.audio.playReload();
    this.physics.bannerText = `+${spec.ammoPackSize} ${spec.label} ROUNDS (-$${spec.ammoPackPrice})`;
    this.physics.bannerTimer = 1.9;
    return true;
  }

  public buyArmorVest(): boolean {
    if (this.physics.armor >= this.physics.maxArmor) return false;
    if (this.physics.cash < SHOP_PRICES.armorVest) {
      this.physics.bannerText = `NEED $${SHOP_PRICES.armorVest} FOR ARMOR`;
      this.physics.bannerTimer = 2.0;
      return false;
    }
    this.physics.cash -= SHOP_PRICES.armorVest;
    this.physics.armor = this.physics.maxArmor;
    this.audio.playCorePickup();
    this.physics.bannerText = `ARMOR RESTORED (-$${SHOP_PRICES.armorVest})`;
    this.physics.bannerTimer = 2.0;
    return true;
  }

  public buyMedkit(): boolean {
    if (this.physics.health >= this.physics.maxHealth) return false;
    if (this.physics.cash < SHOP_PRICES.medkit) {
      this.physics.bannerText = `NEED $${SHOP_PRICES.medkit} FOR MEDKIT`;
      this.physics.bannerTimer = 2.0;
      return false;
    }
    this.physics.cash -= SHOP_PRICES.medkit;
    this.physics.health = this.physics.maxHealth;
    this.audio.playCorePickup();
    this.physics.bannerText = `HEALTH RESTORED (-$${SHOP_PRICES.medkit})`;
    this.physics.bannerTimer = 2.0;
    return true;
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

  public setRenderSuspended(suspended: boolean) {
    if (this.renderSuspended === suspended) return;
    this.renderSuspended = suspended;
    if (suspended) {
      if (this.isSoftwareGl) return; // let the pending GPU-fence poll release its sync object
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      return;
    }
    this.clock.getDelta();
    this.tick();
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
    this.waypointBeam.position.set(cx, 21, cz);
    this.waypointBeam.visible = true;
  }

  public clearWaypoint() {
    this.physics.waypoint = null;
    this.waypointBeam.visible = false;
  }

  public teleportTo(x: number, z: number) {
    let cx = THREE.MathUtils.clamp(x, -MAP_HALF_EXTENT + 5, MAP_HALF_EXTENT - 5);
    let cz = THREE.MathUtils.clamp(z, -MAP_HALF_EXTENT + 5, MAP_HALF_EXTENT - 5);
    const av = this.physics.activeVehicle;
    if (av?.type === 'boat') {
      const boat = this.city.boats[av.index];
      if (!isWaterAt(cx, cz)) {
        cx = boat.position.x;
        cz = boat.position.z;
      }
      boat.position.set(cx, WATER_LEVEL_OCEAN, cz);
      boat.velocity.set(0, 0, 0);
      boat.forwardSpeed = 0;
      boat.group.position.copy(boat.position);
      this.physics.position.set(cx, WATER_LEVEL_OCEAN + 1.2, cz);
    } else {
      if (av?.type !== 'helicopter' && isWaterAt(cx, cz)) {
        const dry = findNearestDryPoint(cx, cz);
        cx = dry.x;
        cz = dry.z;
      }
      const safeY = findSafeTeleportY(cx, cz, this.city.colliders);

      if (av) {
        if (av.type === 'car') {
          const car = this.city.cars[av.index];
          car.position.set(cx, safeY - 0.24, cz);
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
          tank.position.set(cx, safeY - 0.04, cz);
          tank.velocity.set(0, 0, 0);
          tank.forwardSpeed = 0;
          tank.group.position.copy(tank.position);
        }
      }

      this.physics.position.set(cx, safeY, cz);
    }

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
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pr);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.renderSuspended) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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
    this._ropeStart.x += this.origin.offsetX;
    this._ropeStart.z += this.origin.offsetZ;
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

  private spawnBrassCasing(origin: THREE.Vector3, rightDir: THREE.Vector3, weapon: WeaponId) {
    if (weapon === 'railgun' || weapon === 'rope') return;
    const item = this.brassPool[this.brassCursor];
    this.brassCursor = (this.brassCursor + 1) % this.brassPool.length;
    item.mesh.position.set(
      origin.x + this.origin.offsetX,
      origin.y,
      origin.z + this.origin.offsetZ
    );
    item.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    item.mesh.scale.setScalar(weapon === 'shotgun' ? 1.55 : 1.0);
    item.mesh.visible = true;
    item.vel
      .copy(rightDir)
      .multiplyScalar(2.4 + Math.random() * 1.4)
      .add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.9 + Math.random() * 1.1, (Math.random() - 0.5) * 0.6));
    item.spin.set(16 + Math.random() * 14, 12 + Math.random() * 14, 14 + Math.random() * 12);
    item.life = 1.65;
  }

  private spawnBulletImpact(pos: THREE.Vector3, kind: 'flesh' | 'metal' | 'concrete') {
    const count = kind === 'metal' ? 5 : 4;
    const mat =
      kind === 'metal'
        ? this.impactSparkMat
        : kind === 'flesh'
          ? this.impactFleshMat
          : this.impactDustMat;
    for (let i = 0; i < count; i++) {
      const p = this.impactPool[this.impactCursor];
      this.impactCursor = (this.impactCursor + 1) % this.impactPool.length;
      p.mesh.material = mat;
      p.mesh.position.copy(pos);
      p.mesh.visible = true;
      const spd = kind === 'metal' ? 7.5 : 4.2;
      p.vel.set(
        (Math.random() - 0.5) * spd * 2,
        1.2 + Math.random() * spd,
        (Math.random() - 0.5) * spd * 2
      );
      p.mesh.scale.setScalar(kind === 'metal' ? 0.85 : 1.15);
      p.maxLife = kind === 'metal' ? 0.22 : 0.3;
      p.life = p.maxLife;
    }
  }

  private updateBallisticVfx(dt: number) {
    for (let i = 0; i < this.brassPool.length; i++) {
      const b = this.brassPool[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.mesh.visible = false;
        continue;
      }
      b.vel.y -= 16.5 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.spin.x * dt;
      b.mesh.rotation.y += b.spin.y * dt;
      b.mesh.rotation.z += b.spin.z * dt;
      if (b.mesh.position.y < 0.07) {
        b.mesh.position.y = 0.07;
        b.vel.y = Math.abs(b.vel.y) * 0.36;
        b.vel.x *= 0.65;
        b.vel.z *= 0.65;
        b.spin.multiplyScalar(0.55);
      }
    }

    for (let i = 0; i < this.impactPool.length; i++) {
      const p = this.impactPool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 14.0 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }
  }

  private tick = () => {
    if (this.disposed || this.renderSuspended || document.hidden) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;
    const elapsed = this.elapsedTime;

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
      this.camera.position.set(
        this.camPos.x - this.origin.offsetX,
        this.camPos.y,
        this.camPos.z - this.origin.offsetZ
      );
      this._renderTarget.set(
        this.camTarget.x - this.origin.offsetX,
        this.camTarget.y,
        this.camTarget.z - this.origin.offsetZ
      );
      this.camera.lookAt(this._renderTarget);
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
        -0.95,
        0.58
      );
      this.input.lookDeltaX = 0;
      this.input.lookDeltaY = 0;

      // Sync hero facing to live camera before reading muzzle world position so frame-1 tracers match crosshair
      if (
        !this.physics.activeVehicle &&
        WEAPONS[this.physics.activeWeapon].isGun &&
        (this.input.fireHeld || this.physics.aimActive)
      ) {
        this.heroRig.root.rotation.y = this.camYaw + Math.PI;
        this.heroRig.root.updateMatrixWorld(true);
      }
      this.camera.getWorldDirection(this._camFwd);
      getHeroMuzzleWorldPosition(this.heroRig, this._muzzlePos);
      this._muzzlePos.x += this.origin.offsetX;
      this._muzzlePos.z += this.origin.offsetZ;
      this._camGlobalPos.set(
        this.camera.position.x + this.origin.offsetX,
        this.camera.position.y,
        this.camera.position.z + this.origin.offsetZ
      );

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
        this.city.boats,
        this.city.cores,
        this.city.npcs,
        this.city.pickups,
        this.city.barrels,
        this.city.serviceZones,
        this.settings.drivingMode,
        dt,
        this._camGlobalPos,
        this._camFwd,
        this._muzzlePos
      );

      // Phase 2 Stage 2.1: Floating-Origin Rebasing (> 2,048 m from current render origin)
      maybeRebaseFloatingOrigin(
        this.origin,
        this.physics.position.x,
        this.physics.position.z,
        this.worldRoot
      );

      // Phase 2 Stage 2.2: Regional Tile / Chunk Streaming with hysteresis
      this.chunkStreamTimer -= dt;
      if (this.chunkStreamTimer <= 0) {
        this.chunkStreamTimer = 0.3;
        this.activeDetailedChunks = updateWorldChunks(
          this.city.chunks,
          this.physics.position.x,
          this.physics.position.z
        );
      }

      // Apply per-shot tactical camera recoil climb + soft GTA ADS target assist
      if (this.physics.recoilKickPitch !== 0 || this.physics.recoilKickYaw !== 0) {
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + this.physics.recoilKickPitch,
          -0.95,
          0.58
        );
        this.camYaw += this.physics.recoilKickYaw;
      }
      if (!userLooked && (this.physics.aimAssistYaw !== 0 || this.physics.aimAssistPitch !== 0)) {
        this.camYaw += this.physics.aimAssistYaw;
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + this.physics.aimAssistPitch,
          -0.95,
          0.58
        );
      }

      // Dynamic California Coastal Daylight -> Golden Hour -> Clear Twilight cycle (~6 min)
      this.dayPhase = (this.dayPhase + dt / 360) % 1.0;
      const sunAngle = this.dayPhase * Math.PI * 2;
      const sunElev = Math.sin(sunAngle); // -1..+1
      const dayBlend = THREE.MathUtils.clamp((sunElev + 0.25) / 0.8, 0, 1);
      const sunsetGlow = Math.max(0, 1 - Math.abs(sunElev - 0.1) * 3.6);

      const skyMat = this.skyDome.material as THREE.ShaderMaterial;
      this._sunDir
        .set(Math.cos(sunAngle) * 0.78, Math.max(0.12, sunElev * 0.7 + 0.22), 0.38)
        .normalize();
      skyMat.uniforms.uSunDir.value.copy(this._sunDir);
      skyMat.uniforms.uTopColor.value.setRGB(
        0.04 + dayBlend * 0.16,
        0.08 + dayBlend * 0.33,
        0.18 + dayBlend * 0.52
      );
      skyMat.uniforms.uMidColor.value.setRGB(
        0.08 + dayBlend * 0.42 + sunsetGlow * 0.2,
        0.13 + dayBlend * 0.56 + sunsetGlow * 0.08,
        0.24 + dayBlend * 0.62
      );
      skyMat.uniforms.uHorizonColor.value.setRGB(
        0.14 + dayBlend * 0.68 + sunsetGlow * 0.28,
        0.16 + dayBlend * 0.71 + sunsetGlow * 0.12,
        0.26 + dayBlend * 0.68
      );

      if (this.hdriLoaded) {
        // Keep real Poly Haven daylight HDRI sky during day/sunset, fade smoothly into twilight dome at night
        const useHdriSky = dayBlend > 0.22;
        this.skyDome.visible = !useHdriSky;
        this.scene.background = useHdriSky ? this.envRT.texture : null;
        this.scene.backgroundIntensity = 0.44 + dayBlend * 0.58;
        this.scene.environmentIntensity = 0.42 + dayBlend * 0.58;
      }

      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setRGB(
          0.1 + dayBlend * 0.62 + sunsetGlow * 0.18,
          0.14 + dayBlend * 0.68 + sunsetGlow * 0.08,
          0.24 + dayBlend * 0.66
        );
      }
      this.keyLight.intensity = 0.8 + dayBlend * 2.2;
      this.keyLight.color.setRGB(1.0, 0.82 + dayBlend * 0.13, 0.62 + dayBlend * 0.24);
      this.hemiLight.intensity = 0.38 + dayBlend * 0.52;

      // Snap camera behind vehicle immediately upon entering, or reset behind Starting Point on respawn
      if (this.physics.justEnteredVehicle) {
        this.manualLookTimer = 0;
      }
      if (this.physics.justRespawned) {
        this.camYaw = 0;
        this.camPitch = -0.14;
        this.manualLookTimer = 0;
      }

      // GTA Auto-Follow Driving Camera for Cars, Bikes, Tanks & Boats
      const avRef = this.physics.activeVehicle;
      if (
        avRef &&
        (avRef.type === 'car' || avRef.type === 'tank' || avRef.type === 'boat') &&
        this.manualLookTimer <= 0
      ) {
        const vehYaw =
          avRef.type === 'car'
            ? this.city.cars[avRef.index].yaw
            : avRef.type === 'tank'
              ? this.city.tanks[avRef.index].yaw
              : this.city.boats[avRef.index].yaw;
        const vehFwdSpd =
          avRef.type === 'car'
            ? this.city.cars[avRef.index].forwardSpeed
            : avRef.type === 'tank'
              ? this.city.tanks[avRef.index].forwardSpeed
              : this.city.boats[avRef.index].forwardSpeed;
        const targetYaw = vehYaw + Math.PI;
        let diff = targetYaw - this.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const alignSpeed =
          vehFwdSpd > 1.0
            ? Math.min(7.5, 3.6 + vehFwdSpd * 0.14)
            : avRef.type === 'car' || avRef.type === 'boat'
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
      if (this.physics.justFiredGun) {
        this.audio.playGunshot(this.physics.justFiredGun);
        const fireSample = triggerHeroFireAnimation(this.heroRig, this.physics.justFiredGun);
        this.spawnBrassCasing(
          fireSample.ejectWorld,
          fireSample.rightWorld,
          this.physics.justFiredGun
        );
      }
      for (let bi = 0; bi < this.physics.bulletImpacts.length; bi++) {
        const imp = this.physics.bulletImpacts[bi];
        this.spawnBulletImpact(imp.pos, imp.kind);
      }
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
        this.explosions.spawn(exp.pos, exp.scale, exp.kind, this._camGlobalPos);
        if (exp.kind !== 'splash') {
          this.audio.playExplosion(exp.scale);
        }
      }

      // Water splashes, boat wake foam, and persistent charred wreck smoke plumes
      for (let si = 0; si < this.physics.waterSplashQueue.length; si++) {
        const sp = this.physics.waterSplashQueue[si];
        this.explosions.spawnWaterSplash(sp.pos, sp.scale);
      }
      for (let wi = 0; wi < this.physics.wakeFoamQueue.length; wi++) {
        const wk = this.physics.wakeFoamQueue[wi];
        this.explosions.spawnWakeFoam(wk.pos, wk.scale);
      }
      for (let sm = 0; sm < this.physics.wreckSmokeQueue.length; sm++) {
        const ws = this.physics.wreckSmokeQueue[sm];
        this.explosions.spawnWreckSmoke(ws.pos, ws.burning);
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
          (this.physics.aimActive || this.input.fireHeld || this.physics.fireCooldown > 0.02);
        const reloading = this.physics.reloadTimer > 0;
        const reloadProgress = reloading
          ? 1 - this.physics.reloadTimer / Math.max(0.01, this.physics.reloadDuration)
          : 0;
        animateHeroRig(
          this.heroRig,
          elapsed,
          horizSpeed,
          this.physics.velocity.y,
          this.physics.grounded,
          this.physics.ropeActive,
          this.physics.ropeActive ? this.physics.ropeAnchor : null,
          aimingGun,
          dt,
          this.camPitch,
          reloading,
          reloadProgress,
          this.physics.aimTargetDist,
          this.physics.aimActive,
          this.physics.isSwimming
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

      // Sync bullet tracers & ballistic shell/impact VFX
      this.syncTracers();
      this.updateBallisticVfx(dt);

      // Sync tank shell visuals
      while (this.shellMeshes.length < this.physics.shells.length) {
        const m = new THREE.Mesh(this.shellGeo, this.shellMat);
        this.worldRoot.add(m);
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

      // Sync Storyline Mission Beacon (subtle grounded amber marker)
      const story = getStorylineSpec(this.physics.storylineId);
      const stage = story.stages[Math.min(this.physics.missionStage, story.stages.length - 1)];
      if (stage) {
        this.missionBeam.position.set(stage.target.x, 18, stage.target.z);
        this.missionBeam.visible = true;
        (this.missionBeam.material as THREE.MeshBasicMaterial).opacity =
          0.08 + Math.sin(elapsed * 3.0) * 0.035;
      }

      // Sync waypoint beam visibility
      if (this.physics.waypoint) {
        this.waypointBeam.position.set(this.physics.waypoint.x, 21, this.physics.waypoint.z);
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

      const isYacht =
        this.physics.activeVehicle?.type === 'boat' &&
        this.city.boats[this.physics.activeVehicle.index]?.style === 'yacht';
      const camDist = adsOn
        ? 3.35
        : this.physics.activeVehicle?.type === 'boat'
          ? isYacht
            ? 18.5
            : 12.2
          : this.physics.activeVehicle?.type === 'helicopter'
            ? 16.5
            : this.physics.activeVehicle?.type === 'tank'
              ? 14.5
              : this.physics.activeVehicle?.type === 'car'
                ? 11.8
                : this.physics.ropeActive
                  ? 11.5
                  : 8.6;

      const targetHeight = adsOn
        ? 1.56
        : this.physics.activeVehicle?.type === 'boat'
          ? isYacht
            ? 3.2
            : 1.9
          : this.physics.activeVehicle?.type === 'helicopter'
            ? 2.2
            : this.physics.activeVehicle?.type === 'tank'
              ? 2.4
              : 1.78;

      const shoulderShift = adsOn ? 0.72 : 0;
      const rightX = Math.cos(this.camYaw) * shoulderShift;
      const rightZ = -Math.sin(this.camYaw) * shoulderShift;

      this._camDesiredTarget.set(
        this.physics.position.x + rightX,
        this.physics.position.y + targetHeight,
        this.physics.position.z + rightZ
      );
      this._camDesiredPos.set(
        this._camDesiredTarget.x + sy * cp * camDist,
        Math.max(0.85, this._camDesiredTarget.y - sp * camDist + (adsOn ? 0.0 : 1.15)),
        this._camDesiredTarget.z + cy * cp * camDist
      );

      const camAlpha = 1 - Math.exp(-(adsOn ? 20 : 14) * dt);
      this.camTarget.lerp(this._camDesiredTarget, camAlpha);
      this.camPos.lerp(this._camDesiredPos, camAlpha);
      const shake = this.explosions.getShakeOffset();
      this.camera.position.set(
        this.camPos.x - this.origin.offsetX + shake.x,
        this.camPos.y + shake.y,
        this.camPos.z - this.origin.offsetZ + shake.z
      );
      this._renderTarget.set(
        this.camTarget.x - this.origin.offsetX,
        this.camTarget.y,
        this.camTarget.z - this.origin.offsetZ
      );
      this.camera.lookAt(this._renderTarget);
      this.skyDome.position.copy(this.camera.position);

      const targetFov = adsOn
        ? this.physics.activeWeapon === 'sniper'
          ? 20
          : this.physics.activeWeapon === 'railgun'
            ? 34
            : 48
        : 66 + Math.min(22, speed * 0.5);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, camAlpha);
        this.camera.updateProjectionMatrix();
      }

      if (!this.isSoftwareGl) {
        const hx = this.physics.position.x - this.origin.offsetX;
        const hy = this.physics.position.y;
        const hz = this.physics.position.z - this.origin.offsetZ;
        this.keyLight.position.set(
          hx + this._keyLightOffset.x,
          hy + this._keyLightOffset.y,
          hz + this._keyLightOffset.z
        );
        this.keyLight.target.position.set(hx, hy, hz);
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
          isSwimming: this.physics.isSwimming,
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
          ownedWeapons: { ...this.physics.ownedWeapons },
          ammo: this.physics.ammo[this.physics.activeWeapon],
          reserveAmmo: { ...this.physics.reserveAmmo },
          maxAmmo: weaponSpec.magSize,
          reloading: this.physics.reloadTimer > 0,
          reloadProgress:
            this.physics.reloadTimer > 0
              ? 1 - this.physics.reloadTimer / Math.max(0.01, this.physics.reloadDuration)
              : 0,
          aimActive: this.physics.aimActive,
          aimTargetKind: this.physics.aimTargetKind,
          aimBloom: this.physics.weaponBloom,
          hitMarker: this.physics.hitMarkerTimer > 0,
          headshotMarker: this.physics.headshotMarkerTimer > 0,
          characterId: this.physics.characterId,
          storylineId: this.physics.storylineId,
          missionStage: this.physics.missionStage,
          missionLabel: stageInfo?.label ?? 'Free Roam',
          bannerText: this.physics.bannerTimer > 0 ? this.physics.bannerText : '',
          originRebases: this.origin.rebaseCount,
          streamedChunks: this.activeDetailedChunks,
          totalChunks: this.city.chunks.length,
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
            boats: this.city.boats.map((b) => ({
              x: b.position.x,
              z: b.position.z,
              style: b.style,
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

    // Animate Fresnel ocean, coastal shallows, river, and Mirror Lake in sync with live sun & fog
    const skyU = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
    const fogObj = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null;
    for (let wi = 0; wi < this.city.waterMaterials.length; wi++) {
      const wu = this.city.waterMaterials[wi].uniforms;
      wu.uTime.value = elapsed;
      wu.uSunDir.value.copy(this._sunDir);
      wu.uSunColor.value.copy(this.keyLight.color);
      wu.uSkyColor.value.copy(skyU.uMidColor.value);
      wu.uHorizonColor.value.copy(skyU.uHorizonColor.value);
      if (fogObj) {
        wu.uFogColor.value.copy(fogObj.color);
        wu.uFogDensity.value = fogObj.density;
      }
    }

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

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
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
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
    this.brassGeo.dispose();
    this.brassMat.dispose();
    this.impactGeo.dispose();
    this.impactSparkMat.dispose();
    this.impactDustMat.dispose();
    this.impactFleshMat.dispose();

    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
