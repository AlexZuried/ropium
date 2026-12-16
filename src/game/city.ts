import * as THREE from 'three';
import { createAsphaltTexture, createFacadeTexture } from './textures';

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  center: THREE.Vector3;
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
  baseSpeed: number;
  stunTimer: number;
}

export interface EnergyCore {
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
  phase: number;
}

export interface CityWorld {
  root: THREE.Group;
  colliders: BuildingCollider[];
  raycastTargets: THREE.Object3D[];
  props: DynamicPropBody[];
  cars: TrafficCar[];
  cores: EnergyCore[];
  disposables: Array<{ dispose: () => void }>;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildCityWorld(maxAnisotropy: number, isSoftwareGl: boolean): CityWorld {
  const root = new THREE.Group();
  const colliders: BuildingCollider[] = [];
  const raycastTargets: THREE.Object3D[] = [];
  const props: DynamicPropBody[] = [];
  const cars: TrafficCar[] = [];
  const cores: EnergyCore[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const rand = seededRand(42026);

  // Extended urban ground plane so outdoor perimeter fades naturally into horizon fog
  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  disposables.push(asphaltTex);
  const groundGeo = new THREE.PlaneGeometry(900, 900);
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.85,
    metalness: 0.08,
  });
  disposables.push(groundGeo, groundMat);

  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = !isSoftwareGl;
  root.add(ground);

  // Central Plaza raised deck (offset >= 0.03 on Y to avoid Z-fighting)
  const plazaGeo = new THREE.CylinderGeometry(16, 17, 0.25, 32);
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.25,
  });
  const plazaRingGeo = new THREE.RingGeometry(13.8, 14.3, 48);
  const plazaRingMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
    side: THREE.DoubleSide,
  });
  disposables.push(plazaGeo, plazaMat, plazaRingGeo, plazaRingMat);

  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0, 0.125, 0);
  plaza.receiveShadow = !isSoftwareGl;
  root.add(plaza);

  const plazaRing = new THREE.Mesh(plazaRingGeo, plazaRingMat);
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(0, 0.27, 0);
  root.add(plazaRing);

  // Shared materials for composite skyscrapers
  const facadeCoolTex = createFacadeTexture('#172030', 0.45, maxAnisotropy);
  const facadeWarmTex = createFacadeTexture('#1f2433', 0.8, maxAnisotropy);
  disposables.push(facadeCoolTex, facadeWarmTex);

  const towerMatCool = new THREE.MeshStandardMaterial({
    map: facadeCoolTex,
    roughness: 0.35,
    metalness: 0.55,
  });
  const towerMatWarm = new THREE.MeshStandardMaterial({
    map: facadeWarmTex,
    roughness: 0.38,
    metalness: 0.5,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.2,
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
    emissiveIntensity: 1.2,
    roughness: 0.25,
    metalness: 0.6,
  });
  disposables.push(towerMatCool, towerMatWarm, trimMat, beaconMat, cyanAccentMat);

  // Build 4x4 city blocks with avenues in between (avenues at multiples of 48m)
  const blockCoords = [-108, -60, 60, 108];
  const innerCoords = [-36, 36];
  const gridPositions: Array<[number, number]> = [];
  for (const x of [...blockCoords, ...innerCoords]) {
    for (const z of [...blockCoords, ...innerCoords]) {
      gridPositions.push([x, z]);
    }
  }

  for (let i = 0; i < gridPositions.length; i++) {
    const [bx, bz] = gridPositions[i];
    const distFromCenter = Math.hypot(bx, bz);
    if (distFromCenter < 28) continue;

    const w = 18 + Math.floor(rand() * 10);
    const d = 18 + Math.floor(rand() * 10);
    const h = 30 + Math.floor(rand() * 58);

    const towerGroup = new THREE.Group();
    towerGroup.position.set(bx, 0, bz);

    // 1. Podium base
    const podiumH = 4.5;
    const podiumGeo = new THREE.BoxGeometry(w + 2.2, podiumH, d + 2.2);
    const podium = new THREE.Mesh(podiumGeo, trimMat);
    podium.position.y = podiumH / 2;
    podium.castShadow = !isSoftwareGl;
    podium.receiveShadow = !isSoftwareGl;
    towerGroup.add(podium);
    disposables.push(podiumGeo);

    // 2. Main curtain-wall shaft
    const shaftH = h - podiumH;
    const shaftGeo = new THREE.BoxGeometry(w, shaftH, d);
    const useWarm = rand() > 0.48;
    const shaft = new THREE.Mesh(shaftGeo, useWarm ? towerMatWarm : towerMatCool);
    shaft.position.y = podiumH + shaftH / 2;
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = !isSoftwareGl;
    towerGroup.add(shaft);
    raycastTargets.push(shaft, podium);
    disposables.push(shaftGeo);

    // 3. Stepped crown + rooftop parapet
    const crownW = w * 0.68;
    const crownD = d * 0.68;
    const crownH = 5.0;
    const crownGeo = new THREE.BoxGeometry(crownW, crownH, crownD);
    const crown = new THREE.Mesh(crownGeo, trimMat);
    crown.position.y = h + crownH / 2;
    towerGroup.add(crown);
    raycastTargets.push(crown);
    disposables.push(crownGeo);

    // 4. Rooftop beacon trim + spire
    const spireGeo = new THREE.CylinderGeometry(0.18, 0.42, 8.5, 8);
    const spire = new THREE.Mesh(spireGeo, useWarm ? beaconMat : cyanAccentMat);
    spire.position.y = h + crownH + 4.25;
    towerGroup.add(spire);
    disposables.push(spireGeo);

    // 5. Roof ledge strip for clear silhouette readability
    const ledgeGeo = new THREE.BoxGeometry(w + 0.7, 0.75, d + 0.7);
    const ledge = new THREE.Mesh(ledgeGeo, useWarm ? beaconMat : cyanAccentMat);
    ledge.position.y = h - 0.35;
    towerGroup.add(ledge);
    disposables.push(ledgeGeo);

    root.add(towerGroup);

    colliders.push({
      minX: bx - w / 2,
      maxX: bx + w / 2,
      minY: 0,
      maxY: h,
      minZ: bz - d / 2,
      maxZ: bz + d / 2,
      center: new THREE.Vector3(bx, h / 2, bz),
    });

    // Place collectible Energy Cores on selected rooftops and mid-air swing corridors
    if (i % 3 === 0 && cores.length < 12) {
      const corePos = new THREE.Vector3(bx, h + crownH + 2.2, bz);
      cores.push(createEnergyCore(root, corePos, disposables));
    }
  }

  // Mid-air street corridor Energy Cores to reward rope swinging
  const aerialCorridors: Array<[number, number, number]> = [
    [0, 18, -36],
    [0, 22, 36],
    [-36, 20, 0],
    [36, 24, 0],
    [-60, 28, -12],
    [60, 30, 12],
  ];
  for (const [cx, cy, cz] of aerialCorridors) {
    cores.push(createEnergyCore(root, new THREE.Vector3(cx, cy, cz), disposables));
  }

  // Dynamic Physics Crates around Central Plaza & Intersections
  const crateGeo = new THREE.BoxGeometry(1.7, 1.7, 1.7);
  const crateBandGeo = new THREE.BoxGeometry(1.76, 0.32, 1.76);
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

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const rad = 11 + (i % 3) * 4.5;
    const crateGroup = new THREE.Group();
    const box = new THREE.Mesh(crateGeo, crateMat);
    box.position.y = 0.85;
    box.castShadow = !isSoftwareGl;
    const band = new THREE.Mesh(crateBandGeo, crateBandMat);
    band.position.y = 0.85;
    crateGroup.add(box, band);
    const pos = new THREE.Vector3(Math.cos(angle) * rad, 0.25, Math.sin(angle) * rad);
    crateGroup.position.copy(pos);
    root.add(crateGroup);

    props.push({
      mesh: crateGroup,
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      radius: 1.0,
      halfHeight: 0.85,
    });
  }

  // Moving Multi-Part Urban Traffic Vehicles along avenues
  const carColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xe2e8f0];
  const chassisGeo = new THREE.BoxGeometry(2.1, 0.72, 4.4);
  const cabinGeo = new THREE.BoxGeometry(1.75, 0.65, 2.2);
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.32, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.15, metalness: 0.85 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.2 });
  disposables.push(chassisGeo, cabinGeo, wheelGeo, wheelMat, glassMat, headlightMat);

  const lanes: Array<{ axis: 'x' | 'z'; offset: number; dir: 1 | -1; start: number }> = [
    { axis: 'z', offset: 15, dir: 1, start: -80 },
    { axis: 'z', offset: -15, dir: -1, start: 85 },
    { axis: 'x', offset: 15, dir: -1, start: 70 },
    { axis: 'x', offset: -15, dir: 1, start: -70 },
    { axis: 'z', offset: 48, dir: 1, start: -40 },
    { axis: 'x', offset: -48, dir: -1, start: 50 },
  ];

  lanes.forEach((lane, idx) => {
    const carGroup = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: carColors[idx % carColors.length],
      roughness: 0.25,
      metalness: 0.7,
    });
    disposables.push(paintMat);

    const chassis = new THREE.Mesh(chassisGeo, paintMat);
    chassis.position.y = 0.68;
    chassis.castShadow = !isSoftwareGl;
    carGroup.add(chassis);

    const cabin = new THREE.Mesh(cabinGeo, glassMat);
    cabin.position.set(0, 1.32, -0.15);
    carGroup.add(cabin);

    const wheelOffsets: Array<[number, number]> = [
      [-1.05, 1.35],
      [1.05, 1.35],
      [-1.05, -1.35],
      [1.05, -1.35],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, 0.4, wz);
      carGroup.add(wheel);
    }

    const hlGeo = new THREE.BoxGeometry(0.4, 0.2, 0.1);
    disposables.push(hlGeo);
    const hlL = new THREE.Mesh(hlGeo, headlightMat);
    hlL.position.set(-0.68, 0.72, 2.2);
    const hlR = new THREE.Mesh(hlGeo, headlightMat);
    hlR.position.set(0.68, 0.72, 2.2);
    carGroup.add(hlL, hlR);

    const pos =
      lane.axis === 'z'
        ? new THREE.Vector3(lane.offset, 0, lane.start)
        : new THREE.Vector3(lane.start, 0, lane.offset);
    carGroup.position.copy(pos);
    if (lane.axis === 'z') {
      carGroup.rotation.y = lane.dir === 1 ? 0 : Math.PI;
    } else {
      carGroup.rotation.y = lane.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }

    root.add(carGroup);
    cars.push({
      group: carGroup,
      position: pos,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(),
      axis: lane.axis,
      dir: lane.dir,
      baseSpeed: 11 + (idx % 3) * 3,
      stunTimer: 0,
    });
  });

  return {
    root,
    colliders,
    raycastTargets,
    props,
    cars,
    cores,
    disposables,
  };
}

function createEnergyCore(
  root: THREE.Group,
  pos: THREE.Vector3,
  disposables: Array<{ dispose: () => void }>
): EnergyCore {
  const group = new THREE.Group();
  const octGeo = new THREE.OctahedronGeometry(0.85, 0);
  const ringGeo = new THREE.TorusGeometry(1.25, 0.08, 8, 24);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    metalness: 0.8,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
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
