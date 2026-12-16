import * as THREE from 'three';
import {
  createAsphaltTexture,
  createFacadeTexture,
  createRoadStripTexture,
} from './textures';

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
}

export interface EnergyCore {
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
  phase: number;
}

export const AVENUE_CENTERS = [-128, -64, 0, 64, 128];
export const BLOCK_CENTERS = [-96, -32, 32, 96];

export interface CityWorld {
  root: THREE.Group;
  colliders: BuildingCollider[];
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
  const props: DynamicPropBody[] = [];
  const cars: TrafficCar[] = [];
  const cores: EnergyCore[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const rand = seededRand(42026);

  // Extended urban base ground plane
  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  disposables.push(asphaltTex);
  const groundGeo = new THREE.PlaneGeometry(900, 900);
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.06,
  });
  disposables.push(groundGeo, groundMat);

  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = !isSoftwareGl;
  root.add(ground);

  // Proper paved 4-lane avenues at AVENUE_CENTERS (-128, -64, 0, 64, 128), width 20m
  const roadTexZ = createRoadStripTexture(maxAnisotropy, 16);
  const roadGeoZ = new THREE.PlaneGeometry(20, 340);
  const roadMatZ = new THREE.MeshStandardMaterial({
    map: roadTexZ,
    roughness: 0.78,
    metalness: 0.08,
  });
  disposables.push(roadTexZ, roadGeoZ, roadMatZ);

  for (const ax of AVENUE_CENTERS) {
    const roadZ = new THREE.Mesh(roadGeoZ, roadMatZ);
    roadZ.rotation.x = -Math.PI / 2;
    roadZ.position.set(ax, 0.025, 0);
    roadZ.receiveShadow = !isSoftwareGl;
    root.add(roadZ);
  }

  for (const az of AVENUE_CENTERS) {
    const roadX = new THREE.Mesh(roadGeoZ, roadMatZ);
    roadX.rotation.x = -Math.PI / 2;
    roadX.rotation.z = Math.PI / 2;
    roadX.position.set(0, 0.035, az);
    roadX.receiveShadow = !isSoftwareGl;
    root.add(roadX);
  }

  // Intersection asphalt pads + crosswalk stripes so overlapping roads never z-fight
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

  for (const ax of AVENUE_CENTERS) {
    for (const az of AVENUE_CENTERS) {
      const pad = new THREE.Mesh(interGeo, interMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(ax, 0.048, az);
      pad.receiveShadow = !isSoftwareGl;
      root.add(pad);

      // Crosswalk zebra markings on 4 sides of each inner intersection
      if (Math.abs(ax) <= 64 && Math.abs(az) <= 64 && !(ax === 0 && az === 0)) {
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

  // Central Spawn Plaza Island at (0, 0) (radius 8.5m, completely clear of outer avenues)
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
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.4,
    metalness: 0.8,
  });
  disposables.push(towerMatCool, towerMatWarm, trimMat, beaconMat, cyanAccentMat, poleMat);

  const sidewalkGeo = new THREE.BoxGeometry(42, 0.24, 42);
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.0, 6);
  const lampGeo = new THREE.BoxGeometry(0.9, 0.22, 0.4);
  disposables.push(sidewalkGeo, poleGeo, lampGeo);

  // Build 16 strictly aligned City Blocks (4x4 grid at ±32, ±96)
  // Every avenue is 20m wide (e.g. -10..10, 54..74), so block pads [11..53] (42m) NEVER touch roads!
  let blockIdx = 0;
  for (const bx of BLOCK_CENTERS) {
    for (const bz of BLOCK_CENTERS) {
      // Raised Concrete Sidewalk Pad (42m x 42m)
      const pad = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      pad.position.set(bx, 0.12, bz);
      pad.receiveShadow = !isSoftwareGl;
      root.add(pad);

      // Corner Streetlights on inner blocks
      if (Math.abs(bx) < 60 && Math.abs(bz) < 60) {
        const sx = bx > 0 ? bx - 19.5 : bx + 19.5;
        const sz = bz > 0 ? bz - 19.5 : bz + 19.5;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(sx, 3.12, sz);
        const lamp = new THREE.Mesh(lampGeo, beaconMat);
        lamp.position.set(sx, 6.1, sz);
        root.add(pole, lamp);
      }

      // Skyscraper strictly inside [bx - 13, bx + 13] -> max width/depth 26m, leaves 8m sidewalk margin!
      const w = 18 + Math.floor(rand() * 8);
      const d = 18 + Math.floor(rand() * 8);
      const h = 34 + Math.floor(rand() * 58);

      const towerGroup = new THREE.Group();
      towerGroup.position.set(bx, 0.24, bz);

      // 1. Podium base
      const podiumH = 4.5;
      const podiumGeo = new THREE.BoxGeometry(w + 2.4, podiumH, d + 2.4);
      const podium = new THREE.Mesh(podiumGeo, trimMat);
      podium.position.y = podiumH / 2;
      podium.castShadow = !isSoftwareGl;
      podium.receiveShadow = !isSoftwareGl;
      towerGroup.add(podium);
      disposables.push(podiumGeo);

      // 2. Main curtain-wall shaft
      const shaftH = h - podiumH;
      const shaftGeo = new THREE.BoxGeometry(w, shaftH, d);
      const useWarm = rand() > 0.45;
      const shaft = new THREE.Mesh(shaftGeo, useWarm ? towerMatWarm : towerMatCool);
      shaft.position.y = podiumH + shaftH / 2;
      shaft.castShadow = !isSoftwareGl;
      shaft.receiveShadow = !isSoftwareGl;
      towerGroup.add(shaft);
      disposables.push(shaftGeo);

      // 3. Stepped crown + rooftop parapet
      const crownW = w * 0.65;
      const crownD = d * 0.65;
      const crownH = 4.6;
      const crownGeo = new THREE.BoxGeometry(crownW, crownH, crownD);
      const crown = new THREE.Mesh(crownGeo, trimMat);
      crown.position.y = h + crownH / 2;
      towerGroup.add(crown);
      disposables.push(crownGeo);

      // 4. Rooftop antenna spire
      const spireGeo = new THREE.CylinderGeometry(0.16, 0.4, 7.5, 8);
      const spire = new THREE.Mesh(spireGeo, useWarm ? beaconMat : cyanAccentMat);
      spire.position.y = h + crownH + 3.75;
      towerGroup.add(spire);
      disposables.push(spireGeo);

      // 5. Roof ledge strip for strong silhouette readability
      const ledgeGeo = new THREE.BoxGeometry(w + 0.7, 0.75, d + 0.7);
      const ledge = new THREE.Mesh(ledgeGeo, useWarm ? beaconMat : cyanAccentMat);
      ledge.position.y = h - 0.35;
      towerGroup.add(ledge);
      disposables.push(ledgeGeo);

      root.add(towerGroup);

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

      // Place rooftop Energy Cores offset safely on the roof ledge (not inside crown)
      if (blockIdx % 2 === 0 && cores.length < 8) {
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

  // Mid-air avenue corridor Energy Cores to reward high-speed rope swings
  const aerialCorridors: Array<[number, number, number]> = [
    [0, 18, -32],
    [0, 22, 32],
    [-32, 20, 0],
    [32, 24, 0],
    [-64, 26, -32],
    [64, 28, 32],
  ];
  for (const [cx, cy, cz] of aerialCorridors) {
    cores.push(createEnergyCore(root, new THREE.Vector3(cx, cy, cz), disposables));
  }

  // Dynamic Physics Crates on block corners & plaza perimeter (away from road lanes)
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
    [15, -15], [17, -15], [-15, -15], [-17, -15],
    [15, 48], [-15, 48], [15, -48], [-15, -48],
    [48, 15], [-48, 15], [48, -15], [-48, -15],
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

  // Moving Multi-Part Urban Traffic Vehicles + Police Cruisers STRICTLY on clear avenue lanes (±64 ± 4.8, ±128 ± 4.8)
  const carColors = [0xef4444, 0x0f172a, 0xf59e0b, 0x10b981, 0x0f172a, 0x3b82f6];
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

  const lanes: Array<{ axis: 'x' | 'z'; offset: number; dir: 1 | -1; start: number }> = [
    { axis: 'z', offset: -64 + 4.8, dir: 1, start: -110 },
    { axis: 'z', offset: -64 - 4.8, dir: -1, start: 95 },
    { axis: 'z', offset: 64 + 4.8, dir: 1, start: -45 },
    { axis: 'z', offset: 64 - 4.8, dir: -1, start: 115 },
    { axis: 'x', offset: -64 + 4.8, dir: 1, start: -90 },
    { axis: 'x', offset: -64 - 4.8, dir: -1, start: 80 },
    { axis: 'x', offset: 64 + 4.8, dir: 1, start: -30 },
    { axis: 'x', offset: 64 - 4.8, dir: -1, start: 60 },
    { axis: 'z', offset: 128 - 4.8, dir: -1, start: 40 },
    { axis: 'x', offset: -128 + 4.8, dir: 1, start: -50 },
  ];

  lanes.forEach((lane, idx) => {
    const isPolice = idx === 1 || idx === 4 || idx === 7;
    const carGroup = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: isPolice ? 0x0f172a : carColors[idx % carColors.length],
      roughness: 0.25,
      metalness: 0.7,
    });
    disposables.push(paintMat);

    const chassis = new THREE.Mesh(chassisGeo, paintMat);
    chassis.position.y = 0.68;
    chassis.castShadow = !isSoftwareGl;
    carGroup.add(chassis);

    const cabin = new THREE.Mesh(cabinGeo, isPolice ? policeRoofMat : glassMat);
    cabin.position.set(0, 1.32, -0.15);
    carGroup.add(cabin);

    if (isPolice) {
      const barRed = new THREE.Mesh(sirenGeo, sirenRedMat);
      barRed.position.set(-0.34, 1.72, -0.15);
      const barBlue = new THREE.Mesh(sirenGeo, sirenBlueMat);
      barBlue.position.set(0.34, 1.72, -0.15);
      carGroup.add(barRed, barBlue);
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
      carGroup.add(wheel);
    }

    const hlGeo = new THREE.BoxGeometry(0.4, 0.2, 0.1);
    disposables.push(hlGeo);
    const hlL = new THREE.Mesh(hlGeo, headlightMat);
    hlL.position.set(-0.68, 0.72, 2.2);
    const hlR = new THREE.Mesh(hlGeo, headlightMat);
    hlR.position.set(0.68, 0.72, 2.2);
    const tlL = new THREE.Mesh(hlGeo, taillightMat);
    tlL.position.set(-0.68, 0.72, -2.2);
    const tlR = new THREE.Mesh(hlGeo, taillightMat);
    tlR.position.set(0.68, 0.72, -2.2);
    carGroup.add(hlL, hlR, tlL, tlR);

    const pos =
      lane.axis === 'z'
        ? new THREE.Vector3(lane.offset, 0.04, lane.start)
        : new THREE.Vector3(lane.start, 0.04, lane.offset);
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
      laneCoord: lane.offset,
      baseSpeed: isPolice ? 17 + (idx % 2) * 2 : 12 + (idx % 3) * 3,
      stunTimer: 0,
    });
  });

  return {
    root,
    colliders,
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
