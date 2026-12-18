import * as THREE from 'three';
import type { VehicleStyle } from './gameConfig';
import {
  cloneSkinnedGlb,
  cloneStaticGlb,
  GLB_DOWNTOWN_BUILDINGS,
  GLB_LANDMARKS,
  GLB_MODELS,
  GLB_OUTER_BUILDINGS,
  GLB_SUBURBAN_BUILDINGS,
  type AssetLoadProgress,
} from './glbLoader';
import {
  createAsphaltTexture,
  createFacadeTexture,
  createRoadStripTexture,
} from './textures';
import { buildGrandGtaLandscape } from './worldLandscapes';
import { URBAN_AVENUES_X, URBAN_AVENUES_Z, WORLD_HALF_EXTENT } from './worldMapData';

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  center: THREE.Vector3;
  width: number;
  depth: number;
}

export interface DynamicPropBody {
  mesh: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  radius: number;
  halfHeight: number;
}

export interface TrafficCar {
  group: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  baseSpeed: number;
  stunTimer: number;
  isPolice: boolean;
  style: VehicleStyle;
  playerDriven: boolean;
  yaw: number;
  forwardSpeed: number;
  health: number;
}

export interface NpcCitizen {
  group: THREE.Group;
  position: THREE.Vector3;
  home: THREE.Vector3;
  hostile: boolean;
  health: number;
  maxHealth: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  walkPhase: number;
  fireCooldown: number;
  panicTimer: number;
  respawnTimer: number;
}

export interface SupplyPickup {
  group: THREE.Group;
  position: THREE.Vector3;
  isMedkit: boolean;
  phase: number;
  respawnTimer: number;
}

export interface HelicopterVehicle {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  rotorSpeed: number;
  engineOn: boolean;
  playerDriven: boolean;
}

export interface TankVehicle {
  group: THREE.Group;
  turret: THREE.Group;
  muzzlePoint: THREE.Object3D;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  turretYaw: number;
  forwardSpeed: number;
  fireCooldown: number;
  playerDriven: boolean;
}

export interface EnergyCore {
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
  phase: number;
}

export interface ExplosiveBarrel {
  group: THREE.Group;
  position: THREE.Vector3;
  health: number;
  respawnTimer: number;
}

export interface ServiceZone {
  kind: 'pay_n_spray' | 'ammu_nation';
  label: string;
  position: THREE.Vector3;
  radius: number;
  ringMesh: THREE.Mesh;
  cooldown: number;
}

export const AVENUE_CENTERS = URBAN_AVENUES_X;
export const BLOCK_CENTERS_X = [-352, -288, -224, -160, -96, -32, 32, 96, 160, 224];
export const BLOCK_CENTERS_Z = [-288, -224, -160, -96, -32, 32, 96, 160, 224];
export const BLOCK_CENTERS = [-224, -160, -96, -32, 32, 96, 160, 224];
export const MAP_HALF_EXTENT = WORLD_HALF_EXTENT;

export interface CityWorld {
  root: THREE.Group;
  colliders: BuildingCollider[];
  props: DynamicPropBody[];
  cars: TrafficCar[];
  helicopters: HelicopterVehicle[];
  tanks: TankVehicle[];
  cores: EnergyCore[];
  npcs: NpcCitizen[];
  pickups: SupplyPickup[];
  barrels: ExplosiveBarrel[];
  serviceZones: ServiceZone[];
  mixers: THREE.AnimationMixer[];
  disposables: Array<{ dispose: () => void }>;
  cancelAsyncLoads: () => void;
}

type AssetTracker = (stage: string, promise: Promise<unknown>) => void;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildCityWorld(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  onLoadProgress?: (progress: AssetLoadProgress) => void
): CityWorld {
  const root = new THREE.Group();
  const colliders: BuildingCollider[] = [];
  const props: DynamicPropBody[] = [];
  const cars: TrafficCar[] = [];
  const helicopters: HelicopterVehicle[] = [];
  const tanks: TankVehicle[] = [];
  const cores: EnergyCore[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const serviceZones: ServiceZone[] = [];
  const mixers: THREE.AnimationMixer[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  let cancelled = false;
  const cancelAsyncLoads = () => {
    cancelled = true;
    mixers.forEach((m) => m.stopAllAction());
    mixers.length = 0;
  };

  let totalAssetTasks = 0;
  let completedAssetTasks = 0;
  let trackerFinalized = false;
  let lastStage = 'INIT // STREAMING 8×8 METROPOLIS...';

  const emitProgress = (stage: string) => {
    if (cancelled || !onLoadProgress) return;
    lastStage = stage;
    const total = Math.max(1, totalAssetTasks);
    const loaded = Math.min(completedAssetTasks, total);
    const done = trackerFinalized && loaded >= total;
    const percent = done ? 100 : Math.min(99, Math.round((loaded / total) * 100));
    onLoadProgress({
      loaded,
      total,
      percent,
      stage: done ? 'READY // METROPOLIS, VEHICLES & CHARACTERS ONLINE' : lastStage,
      done,
    });
  };

  const trackAssetLoad: AssetTracker = (stage, promise) => {
    totalAssetTasks += 1;
    void promise.finally(() => {
      completedAssetTasks += 1;
      emitProgress(stage);
    });
  };

  const rand = seededRand(42026);

  // Urban asphalt base slab cleanly bounded inside the San Verano urban landmass (West of Verano River)
  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  disposables.push(asphaltTex);
  const groundGeo = new THREE.PlaneGeometry(780, 720);
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.06,
  });
  disposables.push(groundGeo, groundMat);

  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-64, -0.005, -20);
  ground.receiveShadow = !isSoftwareGl;
  root.add(ground);

  // Paved 4-lane avenues across San Verano urban core (N-S: -384..256, E-W: -320..256)
  const roadTexZ = createRoadStripTexture(maxAnisotropy, 34);
  const roadGeoNS = new THREE.PlaneGeometry(20, 660);
  const roadGeoEW = new THREE.PlaneGeometry(20, 710);
  const roadMatZ = new THREE.MeshStandardMaterial({
    map: roadTexZ,
    roughness: 0.78,
    metalness: 0.08,
  });
  disposables.push(roadTexZ, roadGeoNS, roadGeoEW, roadMatZ);

  // Build massive GTA macro-landscape (Ocean, Golden Palm Beach, Pier, Verano River, Mirror Lake,
  // 5 Bridges, Mount Kronos & Tunnel, Airport Runway 09L/27R, Port Verano Docks, Interstate I-95)
  buildGrandGtaLandscape({
    root,
    colliders,
    disposables,
    isSoftwareGl,
    maxAnisotropy,
    isCancelled: () => cancelled,
    trackAssetLoad,
    roadMat: roadMatZ,
  });

  for (const ax of URBAN_AVENUES_X) {
    const roadZ = new THREE.Mesh(roadGeoNS, roadMatZ);
    roadZ.rotation.x = -Math.PI / 2;
    roadZ.position.set(ax, 0.025, -20);
    roadZ.receiveShadow = !isSoftwareGl;
    root.add(roadZ);
  }

  for (const az of URBAN_AVENUES_Z) {
    const roadX = new THREE.Mesh(roadGeoEW, roadMatZ);
    roadX.rotation.x = -Math.PI / 2;
    roadX.rotation.z = Math.PI / 2;
    roadX.position.set(-64, 0.035, az);
    roadX.receiveShadow = !isSoftwareGl;
    root.add(roadX);
  }

  // Intersection asphalt pads
  const interGeo = new THREE.PlaneGeometry(21.5, 21.5);
  const interMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.8,
    metalness: 0.08,
  });
  const stripeGeo = new THREE.PlaneGeometry(1.1, 3.2);
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.7,
  });
  disposables.push(interGeo, interMat, stripeGeo, stripeMat);

  for (const ax of URBAN_AVENUES_X) {
    for (const az of URBAN_AVENUES_Z) {
      const pad = new THREE.Mesh(interGeo, interMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(ax, 0.048, az);
      pad.receiveShadow = !isSoftwareGl;
      root.add(pad);

      if (Math.abs(ax) <= 128 && Math.abs(az) <= 128 && !(ax === 0 && az === 0)) {
        for (let s = -3; s <= 3; s += 2) {
          const zNorth = new THREE.Mesh(stripeGeo, stripeMat);
          zNorth.rotation.x = -Math.PI / 2;
          zNorth.position.set(ax + s * 2.2, 0.055, az - 10.5);
          root.add(zNorth);

          const zSouth = new THREE.Mesh(stripeGeo, stripeMat);
          zSouth.rotation.x = -Math.PI / 2;
          zSouth.position.set(ax + s * 2.2, 0.055, az + 10.5);
          root.add(zSouth);
        }
      }
    }
  }

  // Central Spawn Plaza Island at (0, 0)
  const plazaGeo = new THREE.CylinderGeometry(8.2, 8.8, 0.28, 32);
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.62,
    metalness: 0.28,
  });
  const plazaRingGeo = new THREE.RingGeometry(7.2, 7.65, 48);
  const plazaRingMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    side: THREE.DoubleSide,
  });
  disposables.push(plazaGeo, plazaMat, plazaRingGeo, plazaRingMat);

  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0, 0.14, 0);
  plaza.receiveShadow = !isSoftwareGl;
  root.add(plaza);

  const plazaRing = new THREE.Mesh(plazaRingGeo, plazaRingMat);
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(0, 0.295, 0);
  root.add(plazaRing);

  // Central GTA Plaza Fountain (CC0 GLB) right in front of Spawn Plaza
  colliders.push({
    minX: -2.2,
    maxX: 2.2,
    minY: 0,
    maxY: 2.6,
    minZ: -6.8,
    maxZ: -2.4,
    center: new THREE.Vector3(0, 1.3, -4.6),
    width: 4.4,
    depth: 4.4,
  });
  trackAssetLoad(
    'MAP // LOADING CENTRAL PLAZA & LANDMARKS',
    cloneStaticGlb(GLB_MODELS.maps.fountain, !isSoftwareGl, !isSoftwareGl)
      .then((fountainObj) => {
        if (cancelled) return;
        fountainObj.position.set(0, 0.28, -4.6);
        fountainObj.scale.setScalar(0.68);
        root.add(fountainObj);
      })
      .catch(() => {
        // Fallback safely if offline
      })
  );

  // 24 Vice-City Boulevard Palm Trees (CC0 GLB) across downtown avenues & parks
  const palmSpots: Array<[number, number]> = [
    [15.5, 46.5], [-15.5, 46.5], [15.5, -46.5], [-15.5, -46.5],
    [46.5, 15.5], [-46.5, 15.5], [46.5, -15.5], [-46.5, -15.5],
    [15.5, 78.5], [-15.5, 78.5], [15.5, -78.5], [-15.5, -78.5],
    [78.5, 15.5], [-78.5, 15.5], [78.5, -15.5], [-78.5, -15.5],
    [15.5, 142.5], [-15.5, 142.5], [15.5, -142.5], [-15.5, -142.5],
    [142.5, 15.5], [-142.5, 15.5], [142.5, -15.5], [-142.5, -15.5],
  ];
  palmSpots.forEach(([px, pz], pi) => {
    trackAssetLoad(
      'MAP // LOADING BOULEVARD PALM TREES',
      cloneStaticGlb(GLB_MODELS.maps.palmTree, !isSoftwareGl, false)
        .then((palmObj) => {
          if (cancelled) return;
          palmObj.position.set(px, 0.28, pz);
          palmObj.rotation.y = pi * 0.95;
          root.add(palmObj);
        })
        .catch(() => {
          // Ignore if asset unavailable
        })
    );
  });

  // Shared materials for city blocks, sidewalks, and skyscrapers
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
    metalness: 0.08,
  });
  const facadeCoolTex = createFacadeTexture('#172336', 0.4, maxAnisotropy);
  const facadeWarmTex = createFacadeTexture('#212738', 0.78, maxAnisotropy);
  disposables.push(sidewalkMat, facadeCoolTex, facadeWarmTex);

  const towerMatCool = new THREE.MeshStandardMaterial({
    map: facadeCoolTex,
    roughness: 0.34,
    metalness: 0.52,
  });
  const towerMatWarm = new THREE.MeshStandardMaterial({
    map: facadeWarmTex,
    roughness: 0.36,
    metalness: 0.48,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3b495e,
    roughness: 0.7,
    metalness: 0.22,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.6,
  });
  const cyanAccentMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.6,
  });
  const heliPadMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.4,
    metalness: 0.8,
  });
  disposables.push(
    towerMatCool,
    towerMatWarm,
    trimMat,
    beaconMat,
    cyanAccentMat,
    heliPadMat,
    poleMat
  );

  const parkGrassMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.92,
    metalness: 0.04,
  });
  const sidewalkGeo = new THREE.BoxGeometry(42, 0.24, 42);
  const parkLawnGeo = new THREE.BoxGeometry(36, 0.12, 36);
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.0, 6);
  const lampGeo = new THREE.BoxGeometry(0.9, 0.22, 0.4);
  disposables.push(parkGrassMat, sidewalkGeo, parkLawnGeo, poleGeo, lampGeo);

  // Regional Helipad & Tank Pads outside the urban core (Airport, Port Verano, Eastside Industrial, Kronos Base)
  const regionalHeliPads: Array<[number, number]> = [
    [-250, 412], // SVIA Airport Helipad
    [492, 455], // Port Verano Coastguard Helipad
  ];
  for (const [hx, hz] of regionalHeliPads) {
    const ringGeo = new THREE.RingGeometry(8.5, 9.5, 36);
    disposables.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, heliPadMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hx, 0.26, hz);
    root.add(ring);
    helicopters.push(
      createHelicopter(root, new THREE.Vector3(hx, 0.24, hz), disposables, isSoftwareGl, () => cancelled, trackAssetLoad)
    );
  }

  const regionalTankPads: Array<[number, number]> = [
    [480, -224], // Eastside Armor Depot
    [-160, -384], // Kronos Base Depot
  ];
  for (const [tx, tz] of regionalTankPads) {
    const padRingGeo = new THREE.RingGeometry(9.0, 10.0, 4);
    disposables.push(padRingGeo);
    const depotRing = new THREE.Mesh(padRingGeo, beaconMat);
    depotRing.rotation.x = -Math.PI / 2;
    depotRing.rotation.z = Math.PI / 4;
    depotRing.position.set(tx, 0.26, tz);
    root.add(depotRing);
    tanks.push(
      createTank(root, new THREE.Vector3(tx, 0.24, tz), disposables, isSoftwareGl, () => cancelled, trackAssetLoad)
    );
  }

  // Build all urban city blocks across Downtown, Neon Strip, Vinecrest Hills, and Oakwood
  let blockIdx = 0;
  for (const bx of BLOCK_CENTERS_X) {
    for (const bz of BLOCK_CENTERS_Z) {
      const pad = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      pad.position.set(bx, 0.12, bz);
      pad.receiveShadow = !isSoftwareGl;
      root.add(pad);

      const isHelipadBlock = bx === 32 && bz === -32;
      const isTankYardBlock = bx === -32 && bz === -32;
      const isParkBlock =
        (bx === -96 && bz === -32) ||
        (bx === 96 && bz === -224) ||
        (bx === -288 && bz === -96);

      if (isHelipadBlock) {
        const ringGeo = new THREE.RingGeometry(8.5, 9.5, 36);
        const hBarGeo = new THREE.PlaneGeometry(1.4, 7.5);
        const hMidGeo = new THREE.PlaneGeometry(5.2, 1.4);
        disposables.push(ringGeo, hBarGeo, hMidGeo);

        const ring = new THREE.Mesh(ringGeo, heliPadMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(bx, 0.26, bz);
        const hL = new THREE.Mesh(hBarGeo, heliPadMat);
        hL.rotation.x = -Math.PI / 2;
        hL.position.set(bx - 2.6, 0.265, bz);
        const hR = new THREE.Mesh(hBarGeo, heliPadMat);
        hR.rotation.x = -Math.PI / 2;
        hR.position.set(bx + 2.6, 0.265, bz);
        const hM = new THREE.Mesh(hMidGeo, heliPadMat);
        hM.rotation.x = -Math.PI / 2;
        hM.position.set(bx, 0.265, bz);
        root.add(ring, hL, hR, hM);

        helicopters.push(
          createHelicopter(
            root,
            new THREE.Vector3(bx, 0.24, bz),
            disposables,
            isSoftwareGl,
            () => cancelled,
            trackAssetLoad
          )
        );
        blockIdx++;
        continue;
      }

      if (isTankYardBlock) {
        const padRingGeo = new THREE.RingGeometry(9.0, 10.0, 4);
        disposables.push(padRingGeo);
        const depotRing = new THREE.Mesh(padRingGeo, beaconMat);
        depotRing.rotation.x = -Math.PI / 2;
        depotRing.rotation.z = Math.PI / 4;
        depotRing.position.set(bx, 0.26, bz);
        root.add(depotRing);

        tanks.push(
          createTank(
            root,
            new THREE.Vector3(bx, 0.24, bz),
            disposables,
            isSoftwareGl,
            () => cancelled,
            trackAssetLoad
          )
        );
        blockIdx++;
        continue;
      }

      if (isParkBlock) {
        const lawn = new THREE.Mesh(parkLawnGeo, parkGrassMat);
        lawn.position.set(bx, 0.24, bz);
        lawn.receiveShadow = !isSoftwareGl;
        root.add(lawn);

        const parkOffsets: Array<[number, number]> = [
          [-10, -10],
          [10, -10],
          [-10, 10],
          [10, 10],
        ];
        parkOffsets.forEach(([ox, oz], idx) => {
          trackAssetLoad(
            'MAP // PLANTING CITY PARKS',
            cloneStaticGlb(GLB_MODELS.maps.parkTrees, !isSoftwareGl, !isSoftwareGl)
              .then((treesObj) => {
                if (cancelled) return;
                treesObj.position.set(bx + ox, 0.24, bz + oz);
                treesObj.rotation.y = (idx * Math.PI) / 2;
                root.add(treesObj);
              })
              .catch(() => {
                // Keep green lawn fallback if offline
              })
          );
        });
        blockIdx++;
        continue;
      }

      if (Math.abs(bx) <= 128 && Math.abs(bz) <= 128) {
        const sx = bx > 0 ? bx - 19.5 : bx + 19.5;
        const sz = bz > 0 ? bz - 19.5 : bz + 19.5;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(sx, 3.12, sz);
        const lamp = new THREE.Mesh(lampGeo, beaconMat);
        lamp.position.set(sx, 6.1, sz);
        root.add(pole, lamp);
      }

      // Check Iconic GTA Landmarks across Downtown, Neon Strip, Oakwood & Vinecrest Hills
      const landmarkSpec =
        bx === 32 && bz === 32
          ? { spec: GLB_LANDMARKS.policeStation, w: 26, h: 22, d: 26, rotY: Math.PI }
          : bx === -32 && bz === 32
            ? { spec: GLB_LANDMARKS.hospital, w: 28, h: 18, d: 28, rotY: Math.PI }
            : bx === 96 && bz === 32
              ? { spec: GLB_LANDMARKS.cinema, w: 28, h: 18, d: 22, rotY: Math.PI }
              : bx === 32 && bz === -96
                ? { spec: GLB_LANDMARKS.bank, w: 28, h: 18, d: 28, rotY: 0 }
                : bx === -32 && bz === 96
                  ? { spec: GLB_LANDMARKS.gasStation, w: 26, h: 14, d: 26, rotY: Math.PI / 2 }
                  : bx === -96 && bz === 32
                    ? { spec: GLB_LANDMARKS.hotel, w: 24, h: 42, d: 24, rotY: Math.PI / 2 }
                    : bx === 96 && bz === -32
                      ? { spec: GLB_LANDMARKS.fireStation, w: 26, h: 20, d: 26, rotY: -Math.PI / 2 }
                      : bx === 96 && bz === 96
                        ? { spec: GLB_LANDMARKS.shoppingMall, w: 34, h: 16, d: 34, rotY: Math.PI }
                        : bx === -224 && bz === 160
                          ? { spec: GLB_LANDMARKS.stadium, w: 38, h: 20, d: 38, rotY: 0 }
                          : bx === 160 && bz === -288
                            ? { spec: GLB_LANDMARKS.policeStation, w: 26, h: 18, d: 26, rotY: 0 }
                            : bx === -224 && bz === -288
                              ? { spec: GLB_LANDMARKS.hospital, w: 26, h: 16, d: 26, rotY: 0 }
                              : null;

      // District-based architectural zoning
      const isVinecrest = bx <= -160 && bz <= -160;
      const isOakwood = bx > -160 && bz <= -160;
      const isNeonStrip = bx <= -160 && bz > -160;
      const isSuburban = !landmarkSpec && (isVinecrest || (isOakwood && blockIdx % 3 !== 0));
      const isOuterRing = !landmarkSpec && !isSuburban && (Math.abs(bx) >= 190 || Math.abs(bz) >= 190);

      const w = landmarkSpec ? landmarkSpec.w : isVinecrest ? 16 + Math.floor(rand() * 6) : 18 + Math.floor(rand() * 8);
      const d = landmarkSpec ? landmarkSpec.d : isVinecrest ? 16 + Math.floor(rand() * 6) : 18 + Math.floor(rand() * 8);
      const h = landmarkSpec
        ? landmarkSpec.h
        : isVinecrest
          ? 10 + Math.floor(rand() * 8)
          : isSuburban
            ? 14 + Math.floor(rand() * 12)
            : isNeonStrip
              ? 24 + Math.floor(rand() * 34)
              : isOuterRing
                ? 16 + Math.floor(rand() * 24)
                : 34 + Math.floor(rand() * 48);

      const towerGroup = new THREE.Group();
      towerGroup.position.set(bx, 0.24, bz);

      // Instant placeholder block visible until GLB resolves, replaced cleanly once GLB arrives
      const placeholderGroup = new THREE.Group();
      const shaftGeo = new THREE.BoxGeometry(w, h, d);
      const useWarm = rand() > 0.45;
      const shaft = new THREE.Mesh(shaftGeo, useWarm ? towerMatWarm : towerMatCool);
      shaft.position.y = h / 2;
      shaft.castShadow = !isSoftwareGl;
      shaft.receiveShadow = !isSoftwareGl;
      placeholderGroup.add(shaft);
      disposables.push(shaftGeo);

      towerGroup.add(placeholderGroup);
      root.add(towerGroup);

      // Upgrade block visual with CC0 GTA landmark / skyscraper / suburban / industrial .glb
      const quarterTurn = landmarkSpec ? 0 : blockIdx % 4;
      const rotY = landmarkSpec ? landmarkSpec.rotY : quarterTurn * (Math.PI / 2);
      const spec = landmarkSpec
        ? landmarkSpec.spec
        : isSuburban
          ? GLB_SUBURBAN_BUILDINGS[blockIdx % GLB_SUBURBAN_BUILDINGS.length]
          : isOuterRing
            ? GLB_OUTER_BUILDINGS[blockIdx % GLB_OUTER_BUILDINGS.length]
            : GLB_DOWNTOWN_BUILDINGS[blockIdx % GLB_DOWNTOWN_BUILDINGS.length];
      const fitW = quarterTurn % 2 === 1 ? d : w;
      const fitD = quarterTurn % 2 === 1 ? w : d;
      const scaleX = fitW / spec.rawW;
      const scaleY = h / spec.rawH;
      const scaleZ = fitD / spec.rawD;
      const baseOffsetY = -spec.minY * scaleY;

      trackAssetLoad(
        landmarkSpec
          ? 'MAP // LOADING BANK, PAY-N-SPRAY, HOTEL & LANDMARKS'
          : 'MAP // STREAMING 8×8 GTA METROPOLIS',
        cloneStaticGlb(spec.url, !isSoftwareGl, !isSoftwareGl)
          .then((glbBuilding) => {
            if (cancelled) return;
            glbBuilding.position.y = baseOffsetY;
            glbBuilding.rotation.y = rotY;
            glbBuilding.scale.set(scaleX, scaleY, scaleZ);
            towerGroup.remove(placeholderGroup);
            towerGroup.add(glbBuilding);
          })
          .catch(() => {
            // Keep procedural fallback tower if offline
          })
      );

      const roofWorldY = 0.24 + h;
      colliders.push({
        minX: bx - w / 2,
        maxX: bx + w / 2,
        minY: 0,
        maxY: roofWorldY,
        minZ: bz - d / 2,
        maxZ: bz + d / 2,
        center: new THREE.Vector3(bx, roofWorldY / 2, bz),
        width: w,
        depth: d,
      });

      if (blockIdx % 3 === 0 && cores.length < 18) {
        cores.push(
          createEnergyCore(
            root,
            new THREE.Vector3(bx + w * 0.34, roofWorldY + 1.6, bz + d * 0.34),
            disposables
          )
        );
      }
      blockIdx++;
    }
  }

  // Mid-air avenue corridor Energy Cores across the expanded 580m metropolis
  const aerialCorridors: Array<[number, number, number]> = [
    [0, 18, -32],
    [0, 22, 32],
    [-32, 20, 0],
    [32, 24, 0],
    [-64, 26, -32],
    [64, 28, 32],
    [128, 30, 0],
    [-128, 28, -64],
    [0, 32, -128],
    [0, 30, 128],
    [192, 32, 64],
    [-192, 30, -128],
  ];
  for (const [cx, cy, cz] of aerialCorridors) {
    cores.push(createEnergyCore(root, new THREE.Vector3(cx, cy, cz), disposables));
  }

  // Dynamic Physics Crates around corners
  const crateGeo = new THREE.BoxGeometry(1.6, 1.6, 1.6);
  const crateBandGeo = new THREE.BoxGeometry(1.66, 0.3, 1.66);
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.62,
    metalness: 0.25,
  });
  const crateBandMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.7,
  });
  disposables.push(crateGeo, crateBandGeo, crateMat, crateBandMat);

  const crateSpots: Array<[number, number]> = [
    [15, 15], [17, 15], [-15, 15], [-17, 15],
    [15, -15], [-15, -15], [15, 48], [-15, 48],
    [48, 15], [-48, 15], [48, -15], [-48, -15],
    [80, 15], [-80, 15], [15, 80], [-15, -80],
  ];
  for (const [cx, cz] of crateSpots) {
    const crateGroup = new THREE.Group();
    const box = new THREE.Mesh(crateGeo, crateMat);
    box.position.y = 0.8;
    box.castShadow = !isSoftwareGl;
    const band = new THREE.Mesh(crateBandGeo, crateBandMat);
    band.position.y = 0.8;
    crateGroup.add(box, band);
    const pos = new THREE.Vector3(cx, 0.24, cz);
    crateGroup.position.copy(pos);
    root.add(crateGroup);

    props.push({
      mesh: crateGroup,
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      radius: 0.95,
      halfHeight: 0.8,
    });
  }

  // GTA Street Furniture (Traffic Lights, Street Lamps, Bus Stops, Fire Hydrants, Benches)
  const trafficLightCorners: Array<[number, number, number]> = [
    [12.5, 12.5, 0], [-12.5, -12.5, Math.PI],
    [76.5, 12.5, 0], [-76.5, -12.5, Math.PI],
    [12.5, -51.5, Math.PI / 2], [-12.5, 51.5, -Math.PI / 2],
    [76.5, -51.5, Math.PI / 2], [-76.5, 51.5, -Math.PI / 2],
  ];
  trafficLightCorners.forEach(([tx, tz, ry]) => {
    trackAssetLoad(
      'MAP // PLACING GTA STREET PROPS',
      cloneStaticGlb(GLB_MODELS.props.semaforo, !isSoftwareGl, false)
        .then((obj) => {
          if (cancelled) return;
          obj.position.set(tx, 0.24, tz);
          obj.rotation.y = ry;
          root.add(obj);
        })
        .catch(() => {})
    );
  });

  const busStopSpots: Array<[number, number, number]> = [
    [14.0, -32.0, -Math.PI / 2],
    [-14.0, 32.0, Math.PI / 2],
    [14.0, -96.0, -Math.PI / 2],
    [-14.0, 96.0, Math.PI / 2],
  ];
  busStopSpots.forEach(([bx, bz, ry]) => {
    trackAssetLoad(
      'MAP // PLACING GTA STREET PROPS',
      cloneStaticGlb(GLB_MODELS.props.busStop, !isSoftwareGl, false)
        .then((obj) => {
          if (cancelled) return;
          obj.position.set(bx, 0.24, bz);
          obj.rotation.y = ry;
          root.add(obj);
        })
        .catch(() => {})
    );
  });

  const hydrantSpots: Array<[number, number]> = [
    [12.5, 22.0], [-12.5, -22.0], [52.0, 12.5], [-52.0, -12.5],
    [12.5, -84.0], [-12.5, 84.0],
  ];
  hydrantSpots.forEach(([hx, hz]) => {
    trackAssetLoad(
      'MAP // PLACING GTA STREET PROPS',
      cloneStaticGlb(GLB_MODELS.props.hydrant, !isSoftwareGl, false)
        .then((obj) => {
          if (cancelled) return;
          obj.position.set(hx, 0.24, hz);
          root.add(obj);
        })
        .catch(() => {})
    );
  });

  // 12 Shootable Explosive Hazard Barrels (detonate in fiery chain reactions!)
  const barrelFallbackGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12);
  const barrelFallbackMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.5,
  });
  const barrelGlowGeo = new THREE.RingGeometry(0.55, 0.72, 18);
  const barrelGlowMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.65,
  });
  disposables.push(barrelFallbackGeo, barrelFallbackMat, barrelGlowGeo, barrelGlowMat);

  const barrelSpots: Array<[number, number]> = [
    [22, -84], [25, -84], [42, -88], // Central Bank heist barrels
    [-19, 86], [-21, 88], // Gas Station Pay 'n' Spray
    [18, 22], [20, 22], // Police HQ corner
    [-18, 22], [-42, -22], // Hospital & Tank Yard
    [42, -22], [84, -22], [-84, 22], // Helipad, Fire HQ & Hotel
  ];
  barrelSpots.forEach(([bx, bz]) => {
    const group = new THREE.Group();
    const fallbackMesh = new THREE.Mesh(barrelFallbackGeo, barrelFallbackMat);
    fallbackMesh.position.y = 0.58;
    fallbackMesh.castShadow = !isSoftwareGl;
    const glowRing = new THREE.Mesh(barrelGlowGeo, barrelGlowMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.04;
    group.add(fallbackMesh, glowRing);

    trackAssetLoad(
      'MAP // PLACING EXPLOSIVE BARRELS',
      cloneStaticGlb(GLB_MODELS.props.barrel, !isSoftwareGl, false)
        .then((glbBarrel) => {
          if (cancelled) return;
          group.remove(fallbackMesh);
          group.add(glbBarrel);
        })
        .catch(() => {})
    );

    const pos = new THREE.Vector3(bx, 0.24, bz);
    group.position.copy(pos);
    root.add(group);
    barrels.push({
      group,
      position: pos,
      health: 20,
      respawnTimer: 0,
    });
  });

  // 2 Interactive GTA Service Zones: Pay 'n' Spray (-16, 96) & Ammu-Nation (16, -24)
  const serviceDefs: Array<{
    kind: 'pay_n_spray' | 'ammu_nation';
    label: string;
    x: number;
    z: number;
    color: number;
  }> = [
    { kind: 'pay_n_spray', label: "PAY 'N' SPRAY", x: -16, z: 96, color: 0x10b981 },
    { kind: 'ammu_nation', label: 'AMMU-NATION', x: 16, z: -24, color: 0xf43f5e },
  ];
  const zoneRingGeo = new THREE.RingGeometry(4.2, 5.1, 36);
  const zonePillarGeo = new THREE.CylinderGeometry(0.18, 0.24, 9.0, 12, 1, true);
  disposables.push(zoneRingGeo, zonePillarGeo);

  for (const zd of serviceDefs) {
    const zMat = new THREE.MeshBasicMaterial({
      color: zd.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    const zPillarMat = new THREE.MeshBasicMaterial({
      color: zd.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    disposables.push(zMat, zPillarMat);

    const ringMesh = new THREE.Mesh(zoneRingGeo, zMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(zd.x, 0.3, zd.z);
    const pillarMesh = new THREE.Mesh(zonePillarGeo, zPillarMat);
    pillarMesh.position.set(zd.x, 4.7, zd.z);
    root.add(ringMesh, pillarMesh);

    serviceZones.push({
      kind: zd.kind,
      label: zd.label,
      position: new THREE.Vector3(zd.x, 0.28, zd.z),
      radius: 5.5,
      ringMesh,
      cooldown: 0,
    });
  }

  // Moving Urban Traffic Vehicles + Police Cruisers (all drivable!) + 1 parked Hero Sports Car right next to Spawn Plaza
  const carColors = [0xef4444, 0x0f172a, 0xf59e0b, 0x10b981, 0x0f172a, 0x3b82f6, 0xa855f7];
  const chassisGeo = new THREE.BoxGeometry(2.1, 0.72, 4.4);
  const cabinGeo = new THREE.BoxGeometry(1.75, 0.65, 2.2);
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.32, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const sirenGeo = new THREE.BoxGeometry(0.65, 0.22, 0.44);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.15, metalness: 0.85 });
  const policeRoofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 });
  const sirenRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 });
  const sirenBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.2 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.2 });
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.1 });
  disposables.push(
    chassisGeo,
    cabinGeo,
    wheelGeo,
    sirenGeo,
    wheelMat,
    glassMat,
    policeRoofMat,
    sirenRedMat,
    sirenBlueMat,
    headlightMat,
    taillightMat
  );

  const lanes: Array<{
    axis: 'x' | 'z';
    offset: number;
    dir: 1 | -1;
    start: number;
    parked?: boolean;
    style?: VehicleStyle;
  }> = [
    { axis: 'z', offset: 5.8, dir: 1, start: 13.5, parked: true, style: 'supercar' },
    { axis: 'z', offset: -5.8, dir: 1, start: 12.0, parked: true, style: 'bike' },
    { axis: 'x', offset: 14.5, dir: 1, start: 16.0, parked: true, style: 'muscle' },
    { axis: 'x', offset: -16.0, dir: 1, start: -12.0, parked: true, style: 'police' },
    { axis: 'z', offset: 74.0, dir: 1, start: -32.0, parked: true, style: 'heavy' },
    { axis: 'z', offset: -14.0, dir: -1, start: 32.0, parked: true, style: 'heavy' },
    { axis: 'z', offset: -64 + 4.8, dir: 1, start: -180, style: 'police' },
    { axis: 'z', offset: -64 - 4.8, dir: -1, start: 165, style: 'supercar' },
    { axis: 'z', offset: 64 + 4.8, dir: 1, start: -70, style: 'sedan' },
    { axis: 'z', offset: 64 - 4.8, dir: -1, start: 185, style: 'police' },
    { axis: 'x', offset: -64 + 4.8, dir: 1, start: -140, style: 'muscle' },
    { axis: 'x', offset: -64 - 4.8, dir: -1, start: 130, style: 'bike' },
    { axis: 'x', offset: 64 + 4.8, dir: 1, start: -40, style: 'police' },
    { axis: 'x', offset: 64 - 4.8, dir: -1, start: 110, style: 'sedan' },
    { axis: 'z', offset: 128 - 4.8, dir: -1, start: 80, style: 'supercar' },
    { axis: 'z', offset: -128 + 4.8, dir: 1, start: -100, style: 'police' },
    { axis: 'x', offset: -128 + 4.8, dir: 1, start: -70, style: 'muscle' },
    { axis: 'x', offset: 128 - 4.8, dir: -1, start: 90, style: 'bike' },
    { axis: 'z', offset: 192 - 4.8, dir: -1, start: 120, style: 'heavy' },
    { axis: 'x', offset: -192 + 4.8, dir: 1, start: -120, style: 'police' },
    // Interstate I-95 Ring Freeway, Central Bay Bridge, Coastal Highway & Airport Ramp vehicles
    { axis: 'z', offset: -448 + 5.0, dir: 1, start: -240, style: 'supercar' },
    { axis: 'z', offset: -448 - 5.0, dir: -1, start: 220, style: 'muscle' },
    { axis: 'x', offset: -448 + 5.0, dir: 1, start: -360, style: 'police' },
    { axis: 'x', offset: 0 + 5.0, dir: 1, start: 310, style: 'supercar' },
    { axis: 'z', offset: 448 + 5.0, dir: 1, start: -180, style: 'heavy' },
    { axis: 'x', offset: 352 + 5.0, dir: 1, start: -220, style: 'sedan' },
    { axis: 'x', offset: 445, dir: 1, start: -100, parked: true, style: 'supercar' },
    { axis: 'z', offset: 438, dir: 1, start: 290, parked: true, style: 'heavy' },
  ];

  const spoilerGeo = new THREE.BoxGeometry(2.15, 0.14, 0.45);
  const bikeBodyGeo = new THREE.BoxGeometry(0.68, 0.62, 2.35);
  const bikeWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
  bikeWheelGeo.rotateZ(Math.PI / 2);
  const bikeShieldGeo = new THREE.BoxGeometry(0.55, 0.42, 0.55);
  disposables.push(spoilerGeo, bikeBodyGeo, bikeWheelGeo, bikeShieldGeo);

  lanes.forEach((lane, idx) => {
    const style: VehicleStyle = lane.style ?? 'sedan';
    const isPolice = style === 'police';
    const carGroup = new THREE.Group();
    const paintHex =
      style === 'supercar'
        ? idx === 0
          ? 0xef4444
          : 0xf59e0b
        : style === 'muscle'
          ? 0xf97316
          : style === 'bike'
            ? 0x06b6d4
            : style === 'heavy'
              ? 0xe11d48
              : isPolice
                ? 0x0f172a
                : carColors[idx % carColors.length];
    const paintMat = new THREE.MeshStandardMaterial({
      color: paintHex,
      roughness: style === 'supercar' || style === 'bike' || style === 'muscle' ? 0.18 : 0.28,
      metalness: 0.78,
    });
    disposables.push(paintMat);

    if (style === 'bike') {
      const placeholderBike = new THREE.Group();
      const frame = new THREE.Mesh(bikeBodyGeo, paintMat);
      frame.position.set(0, 0.66, 0);
      frame.castShadow = !isSoftwareGl;
      const shield = new THREE.Mesh(bikeShieldGeo, glassMat);
      shield.position.set(0, 1.02, 0.58);
      const wF = new THREE.Mesh(bikeWheelGeo, wheelMat);
      wF.position.set(0, 0.36, 0.92);
      const wR = new THREE.Mesh(bikeWheelGeo, wheelMat);
      wR.position.set(0, 0.36, -0.92);
      placeholderBike.add(frame, shield, wF, wR);
      carGroup.add(placeholderBike);

      // Normalized 1:1 meters GLB (minY=0, front +Z)
      trackAssetLoad(
        'VEHICLES // LOADING GTA SUPERBIKES',
        cloneStaticGlb(GLB_MODELS.cars.bike, !isSoftwareGl, false)
          .then((glbBike) => {
            if (cancelled) return;
            carGroup.remove(placeholderBike);
            carGroup.add(glbBike);
          })
          .catch(() => {})
      );
    } else {
      const placeholderCar = new THREE.Group();
      const chassis = new THREE.Mesh(chassisGeo, paintMat);
      chassis.position.y = style === 'supercar' ? 0.56 : 0.68;
      if (style === 'supercar') chassis.scale.set(1.06, 0.78, 1.06);
      chassis.castShadow = !isSoftwareGl;
      placeholderCar.add(chassis);

      const cabin = new THREE.Mesh(cabinGeo, isPolice ? policeRoofMat : glassMat);
      cabin.position.set(0, style === 'supercar' ? 1.06 : 1.32, -0.15);
      if (style === 'supercar') cabin.scale.set(0.95, 0.78, 0.92);
      placeholderCar.add(cabin);

      if (style === 'supercar' || style === 'muscle') {
        const spoiler = new THREE.Mesh(spoilerGeo, wheelMat);
        spoiler.position.set(0, 1.08, -2.12);
        placeholderCar.add(spoiler);
      }

      if (isPolice) {
        const barRed = new THREE.Mesh(sirenGeo, sirenRedMat);
        barRed.position.set(-0.34, 1.72, -0.15);
        const barBlue = new THREE.Mesh(sirenGeo, sirenBlueMat);
        barBlue.position.set(0.34, 1.72, -0.15);
        placeholderCar.add(barRed, barBlue);
      }

      const wheelOffsets: Array<[number, number]> = [
        [-1.05, 1.35],
        [1.05, 1.35],
        [-1.05, -1.35],
        [1.05, -1.35],
      ];
      for (const [wx, wz] of wheelOffsets) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(wx, 0.4, wz);
        placeholderCar.add(wheel);
      }
      carGroup.add(placeholderCar);

      const heavyModels = [
        GLB_MODELS.cars.firetruck,
        GLB_MODELS.cars.ambulance,
        GLB_MODELS.cars.bus,
      ];
      const carGlbUrl =
        style === 'supercar'
          ? GLB_MODELS.cars.supercar
          : style === 'muscle'
            ? GLB_MODELS.cars.muscle
            : style === 'heavy'
              ? heavyModels[idx % heavyModels.length]
              : isPolice
                ? GLB_MODELS.cars.police
                : idx % 2 === 1
                  ? GLB_MODELS.cars.taxi
                  : GLB_MODELS.cars.sedan;
      // All realistic mid-poly PBR vehicles (including ambulance, firetruck, bus) are normalized 1:1 meters
      trackAssetLoad(
        'VEHICLES // LOADING GTA FLEET & EMERGENCY UNITS',
        cloneStaticGlb(carGlbUrl, !isSoftwareGl, false)
          .then((glbCar) => {
            if (cancelled) return;
            carGroup.remove(placeholderCar);
            carGroup.add(glbCar);
          })
          .catch(() => {})
      );
    }

    const pos =
      lane.axis === 'z'
        ? new THREE.Vector3(lane.offset, 0.04, lane.start)
        : new THREE.Vector3(lane.start, 0.04, lane.offset);
    const initialYaw =
      lane.axis === 'z'
        ? lane.dir === 1
          ? 0
          : Math.PI
        : lane.dir === 1
          ? Math.PI / 2
          : -Math.PI / 2;

    carGroup.position.copy(pos);
    carGroup.rotation.y = initialYaw;

    root.add(carGroup);
    cars.push({
      group: carGroup,
      position: pos,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      axis: lane.axis,
      dir: lane.dir,
      laneCoord: lane.offset,
      baseSpeed: lane.parked
        ? 0
        : style === 'supercar'
          ? 21
          : style === 'muscle'
            ? 19
            : style === 'bike'
              ? 18
              : style === 'heavy'
                ? 12
                : isPolice
                  ? 18
                  : 13 + (idx % 3) * 2.2,
      stunTimer: 0,
      isPolice,
      style,
      playerDriven: false,
      yaw: initialYaw,
      forwardSpeed: 0,
      health: style === 'heavy' ? 180 : 100,
    });
  });

  // Strolling Citizens (10) & Armed Hostile Syndicate Guards (6)
  const npcs: NpcCitizen[] = [];
  const npcHeadGeo = new THREE.SphereGeometry(0.18, 10, 8);
  const npcTorsoGeo = new THREE.BoxGeometry(0.46, 0.62, 0.28);
  const npcLegGeo = new THREE.BoxGeometry(0.16, 0.66, 0.18);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b798, roughness: 0.7 });
  const hostileSuitMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.35 });
  const hostileVisorMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });
  const citizenColors = [0x38bdf8, 0xa855f7, 0x10b981, 0xf59e0b, 0xec4899, 0x6366f1];
  const citizenMats = citizenColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 })
  );
  disposables.push(npcHeadGeo, npcTorsoGeo, npcLegGeo, skinMat, hostileSuitMat, hostileVisorMat, ...citizenMats);

  const npcSpawns: Array<{ x: number; z: number; hostile: boolean; axis: 'x' | 'z'; dir: 1 | -1 }> = [
    { x: -12, z: -18, hostile: false, axis: 'z', dir: 1 },
    { x: 14, z: -22, hostile: false, axis: 'z', dir: -1 },
    { x: -18, z: 16, hostile: false, axis: 'x', dir: 1 },
    { x: 22, z: 12, hostile: false, axis: 'x', dir: -1 },
    { x: -50, z: -14, hostile: false, axis: 'z', dir: 1 },
    { x: 52, z: -48, hostile: false, axis: 'x', dir: 1 },
    { x: -46, z: 48, hostile: false, axis: 'x', dir: -1 },
    { x: 14, z: 54, hostile: false, axis: 'z', dir: 1 },
    { x: -14, z: -58, hostile: false, axis: 'z', dir: -1 },
    { x: 54, z: 18, hostile: false, axis: 'z', dir: 1 },
    // 8 Hostile SWAT / Syndicate Guards (including 2 guarding the Central Bank heist!)
    { x: 24, z: -86, hostile: true, axis: 'x', dir: 1 },
    { x: 40, z: -86, hostile: true, axis: 'x', dir: -1 },
    { x: 34, z: 26, hostile: true, axis: 'x', dir: 1 },
    { x: 40, z: 32, hostile: true, axis: 'z', dir: -1 },
    { x: -34, z: 30, hostile: true, axis: 'x', dir: -1 },
    { x: -38, z: 24, hostile: true, axis: 'z', dir: 1 },
    { x: 12, z: -46, hostile: true, axis: 'x', dir: 1 },
    { x: -24, z: -42, hostile: true, axis: 'z', dir: -1 },
  ];

  npcSpawns.forEach((sp, i) => {
    const group = new THREE.Group();
    const placeholderNpc = new THREE.Group();
    const torsoMat = sp.hostile ? hostileSuitMat : citizenMats[i % citizenMats.length];
    const head = new THREE.Mesh(npcHeadGeo, sp.hostile ? hostileSuitMat : skinMat);
    head.position.set(0, 1.56, 0);
    const torso = new THREE.Mesh(npcTorsoGeo, torsoMat);
    torso.position.set(0, 1.06, 0);
    const legL = new THREE.Mesh(npcLegGeo, wheelMat);
    legL.position.set(-0.12, 0.36, 0);
    const legR = new THREE.Mesh(npcLegGeo, wheelMat);
    legR.position.set(0.12, 0.36, 0);
    placeholderNpc.add(head, torso, legL, legR);
    group.add(placeholderNpc);

    if (sp.hostile) {
      const pipGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
      disposables.push(pipGeo);
      const pip = new THREE.Mesh(pipGeo, hostileVisorMat);
      pip.position.set(0, 2.15, 0);
      group.add(pip);
    }

    const charUrl = sp.hostile
      ? GLB_MODELS.characters.guard
      : i % 2 === 1
        ? GLB_MODELS.characters.npcFemale
        : GLB_MODELS.characters.npc;
    trackAssetLoad(
      'CHARACTERS // LOADING SWAT GUARDS & CITIZENS',
      cloneSkinnedGlb(charUrl, 'Walk', !isSoftwareGl)
        .then(({ root: charRoot, mixer }) => {
          if (cancelled) {
            mixer.stopAllAction();
            return;
          }
          // All NPCs & SWAT guards use realistic Soldier.glb PBR rigs (1.83m, faces -Z -> flip PI to +Z)
          charRoot.scale.setScalar(sp.hostile ? 1.02 : i % 2 === 1 ? 0.96 : 1.0);
          charRoot.rotation.y = Math.PI;
          group.remove(placeholderNpc);
          group.add(charRoot);
          mixers.push(mixer);
        })
        .catch(() => {
          // Keep procedural fallback character if offline
        })
    );

    const home = new THREE.Vector3(sp.x, 0.04, sp.z);
    group.position.copy(home);
    root.add(group);

    npcs.push({
      group,
      position: home.clone(),
      home,
      hostile: sp.hostile,
      health: sp.hostile ? 80 : 40,
      maxHealth: sp.hostile ? 80 : 40,
      axis: sp.axis,
      dir: sp.dir,
      speed: sp.hostile ? 2.4 : 2.1,
      walkPhase: i * 1.1,
      fireCooldown: 1.2 + (i % 3) * 0.4,
      panicTimer: 0,
      respawnTimer: 0,
    });
  });

  // 6 Floating Medkit & Armor Supply Pickups
  const pickups: SupplyPickup[] = [];
  const pickupGeo = new THREE.BoxGeometry(0.85, 0.58, 0.58);
  const medMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 1.4,
  });
  const armMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.4,
  });
  disposables.push(pickupGeo, medMat, armMat);

  const pickupSpawns: Array<[number, number, boolean]> = [
    [-16, -12, true],
    [18, -16, false],
    [28, 36, true],
    [-32, 34, false],
    [0, -68, true],
    [0, 68, false],
  ];
  pickupSpawns.forEach(([px, pz, isMedkit], idx) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(pickupGeo, isMedkit ? medMat : armMat);
    g.add(box);
    const pos = new THREE.Vector3(px, 1.15, pz);
    g.position.copy(pos);
    root.add(g);
    pickups.push({
      group: g,
      position: pos,
      isMedkit,
      phase: idx * 0.9,
      respawnTimer: 0,
    });
  });

  trackerFinalized = true;
  emitProgress(lastStage);

  return {
    root,
    colliders,
    props,
    cars,
    helicopters,
    tanks,
    cores,
    npcs,
    pickups,
    barrels,
    serviceZones,
    mixers,
    disposables,
    cancelAsyncLoads,
  };
}

function createHelicopter(
  root: THREE.Group,
  pos: THREE.Vector3,
  disposables: Array<{ dispose: () => void }>,
  isSoftwareGl: boolean,
  isCancelled: () => boolean,
  trackAssetLoad: AssetTracker
): HelicopterVehicle {
  const group = new THREE.Group();
  const placeholderHull = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.32,
    metalness: 0.62,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.7,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.88,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.8,
  });
  disposables.push(bodyMat, accentMat, glassMat, metalMat);

  // Skids & placeholder hull (removed cleanly once helicopter.glb loads)
  const skidGeo = new THREE.BoxGeometry(0.18, 0.16, 4.6);
  const strutGeo = new THREE.BoxGeometry(0.12, 0.75, 0.16);
  const hullGeo = new THREE.BoxGeometry(2.3, 1.55, 4.8);
  const cockpitGeo = new THREE.BoxGeometry(2.05, 1.15, 1.8);
  const tailGeo = new THREE.BoxGeometry(0.55, 0.55, 4.6);
  const finGeo = new THREE.BoxGeometry(0.18, 1.65, 0.9);
  const mastGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.85, 10);
  const bladeGeo = new THREE.BoxGeometry(10.2, 0.08, 0.34);
  const tailBladeGeo = new THREE.BoxGeometry(0.08, 1.85, 0.2);
  const stripeGeo = new THREE.BoxGeometry(2.36, 0.25, 4.4);
  disposables.push(
    skidGeo,
    strutGeo,
    hullGeo,
    cockpitGeo,
    tailGeo,
    finGeo,
    mastGeo,
    bladeGeo,
    tailBladeGeo,
    stripeGeo
  );

  for (const sx of [-1.25, 1.25]) {
    const skid = new THREE.Mesh(skidGeo, metalMat);
    skid.position.set(sx, 0.08, 0);
    placeholderHull.add(skid);
    for (const sz of [-1.2, 1.2]) {
      const strut = new THREE.Mesh(strutGeo, metalMat);
      strut.position.set(sx * 0.88, 0.48, sz);
      placeholderHull.add(strut);
    }
  }

  const hull = new THREE.Mesh(hullGeo, bodyMat);
  hull.position.set(0, 1.45, -0.1);
  hull.castShadow = !isSoftwareGl;
  const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
  cockpit.position.set(0, 1.42, 2.25);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(0, 1.35, -0.1);
  const tail = new THREE.Mesh(tailGeo, bodyMat);
  tail.position.set(0, 1.65, -4.4);
  const fin = new THREE.Mesh(finGeo, accentMat);
  fin.position.set(0, 2.15, -6.45);
  const mast = new THREE.Mesh(mastGeo, metalMat);
  mast.position.set(0, 2.6, 0);
  placeholderHull.add(hull, cockpit, stripe, tail, fin, mast);
  group.add(placeholderHull);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.05, 0);
  const blade1 = new THREE.Mesh(bladeGeo, metalMat);
  const blade2 = new THREE.Mesh(bladeGeo, metalMat);
  blade2.rotation.y = Math.PI / 2;
  mainRotor.add(blade1, blade2);
  group.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.32, 2.15, -6.5);
  const tb1 = new THREE.Mesh(tailBladeGeo, accentMat);
  const tb2 = new THREE.Mesh(tailBladeGeo, accentMat);
  tb2.rotation.x = Math.PI / 2;
  tailRotor.add(tb1, tb2);
  group.add(tailRotor);

  trackAssetLoad(
    'VEHICLES // LOADING POLICE MAVERICK HELICOPTERS',
    cloneStaticGlb(GLB_MODELS.cars.helicopter, !isSoftwareGl, false)
      .then((glbHeli) => {
        if (isCancelled()) return;
        // Realistic mid-poly Police Helicopter (normalized 1:1 meters, minY=0, front -Z -> flip PI to +Z)
        glbHeli.position.set(0, 0, 0);
        glbHeli.rotation.y = Math.PI;
        glbHeli.scale.setScalar(0.84);
        group.remove(placeholderHull);
        group.add(glbHeli);
        mainRotor.position.set(0, 4.42, 0);
        tailRotor.position.set(0.42, 2.35, -4.4);
      })
      .catch(() => {
        // Keep procedural helicopter fallback if offline
      })
  );

  group.position.copy(pos);
  root.add(group);

  return {
    group,
    mainRotor,
    tailRotor,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: Math.PI,
    pitch: 0,
    roll: 0,
    rotorSpeed: 0,
    engineOn: false,
    playerDriven: false,
  };
}

function createTank(
  root: THREE.Group,
  pos: THREE.Vector3,
  disposables: Array<{ dispose: () => void }>,
  isSoftwareGl: boolean,
  isCancelled: () => boolean,
  trackAssetLoad: AssetTracker
): TankVehicle {
  const group = new THREE.Group();
  const placeholderHull = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x3f6212,
    roughness: 0.62,
    metalness: 0.35,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.25,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.4,
    roughness: 0.35,
    metalness: 0.7,
  });
  disposables.push(armorMat, treadMat, trimMat);

  const hullGeo = new THREE.BoxGeometry(3.3, 1.25, 6.2);
  const treadGeo = new THREE.BoxGeometry(0.85, 1.05, 6.5);
  const turretGeo = new THREE.BoxGeometry(2.5, 0.95, 3.1);
  const barrelGeo = new THREE.CylinderGeometry(0.18, 0.22, 4.6, 10);
  const hatchGeo = new THREE.CylinderGeometry(0.45, 0.48, 0.22, 10);
  barrelGeo.rotateX(Math.PI / 2);
  disposables.push(hullGeo, treadGeo, turretGeo, barrelGeo, hatchGeo);

  const hull = new THREE.Mesh(hullGeo, armorMat);
  hull.position.set(0, 1.05, 0);
  hull.castShadow = !isSoftwareGl;
  const treadL = new THREE.Mesh(treadGeo, treadMat);
  treadL.position.set(-1.75, 0.56, 0);
  const treadR = new THREE.Mesh(treadGeo, treadMat);
  treadR.position.set(1.75, 0.56, 0);
  placeholderHull.add(hull, treadL, treadR);
  group.add(placeholderHull);

  const turret = new THREE.Group();
  turret.position.set(0, 1.75, -0.15);
  const placeholderTurretVisuals = new THREE.Group();
  const turretBody = new THREE.Mesh(turretGeo, armorMat);
  turretBody.position.y = 0.4;
  turretBody.castShadow = !isSoftwareGl;
  const hatch = new THREE.Mesh(hatchGeo, trimMat);
  hatch.position.set(0, 0.92, -0.35);
  const barrel = new THREE.Mesh(barrelGeo, treadMat);
  barrel.position.set(0, 0.45, 3.4);
  placeholderTurretVisuals.add(turretBody, hatch, barrel);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.45, 5.8);
  turret.add(placeholderTurretVisuals, muzzlePoint);
  group.add(turret);

  trackAssetLoad(
    'VEHICLES // LOADING ARMORED BATTLE TANKS',
    cloneStaticGlb(GLB_MODELS.cars.tank, !isSoftwareGl, false)
      .then((glbTank) => {
        if (isCancelled()) return;
        glbTank.position.set(0, 1.52, 0);
        glbTank.scale.set(4.2, 3.5, 3.4);
        group.remove(placeholderHull);
        turret.remove(placeholderTurretVisuals);
        group.add(glbTank);
        muzzlePoint.position.set(0, 0.45, 4.4);
      })
      .catch(() => {
        // Keep procedural tank fallback if offline
      })
  );

  group.position.copy(pos);
  root.add(group);

  return {
    group,
    turret,
    muzzlePoint,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    turretYaw: 0,
    forwardSpeed: 0,
    fireCooldown: 0,
    playerDriven: false,
  };
}

function createEnergyCore(
  root: THREE.Group,
  pos: THREE.Vector3,
  disposables: Array<{ dispose: () => void }>
): EnergyCore {
  const group = new THREE.Group();
  const octGeo = new THREE.OctahedronGeometry(0.9, 0);
  const ringGeo = new THREE.TorusGeometry(1.3, 0.09, 8, 24);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.7,
    roughness: 0.15,
    metalness: 0.8,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.25,
    metalness: 0.7,
  });
  disposables.push(octGeo, ringGeo, coreMat, ringMat);

  const oct = new THREE.Mesh(octGeo, coreMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  group.add(oct, ring);
  group.position.copy(pos);
  root.add(group);

  return {
    mesh: group,
    position: pos.clone(),
    collected: false,
    phase: Math.random() * Math.PI * 2,
  };
}
