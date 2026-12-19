import * as THREE from 'three';
import {
  buildIndustrialWarehouse,
  type ArchitecturePalette,
} from './architecture';
import type { BuildingCollider } from './city';
import { cloneStaticGlb, GLB_LANDMARKS, GLB_MODELS } from './glbLoader';
import {
  createRoadMarkingsOverlayTexture,
  createRunwayTexture,
  loadPhotogrammetryPbrSet,
} from './textures';
import { createRealisticWaterMaterial } from './waterShader';
import { createChunkPair, type WorldChunkEntry } from './worldStreaming';
import {
  AIRPORT_SPEC,
  DEL_VERANO_PIER,
  KRONOS_TUNNEL,
  MARINA_JETTY,
  MIRROR_LAKE,
  MIRROR_LAKE_DOCK,
  OUTER_ISLANDS,
  RING_HIGHWAY_EAST_X,
  RING_HIGHWAY_NORTH_Z,
  RING_HIGHWAY_SOUTH_Z,
  RING_HIGHWAY_WEST_X,
  RIVER_BRIDGES,
  sampleTerrainHeight,
  VERANO_RIVER_WIDTH,
  VERANO_RIVER_X,
  WATER_LEVEL_LAKE,
  WATER_LEVEL_OCEAN,
  WATER_LEVEL_RIVER,
  WORLD_HALF_EXTENT,
} from './worldMapData';

type AssetTracker = (stage: string, promise: Promise<unknown>) => void;

export interface LandscapeBuildContext {
  root: THREE.Group;
  colliders: BuildingCollider[];
  palette: ArchitecturePalette;
  disposables: Array<{ dispose: () => void }>;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  isCancelled: () => boolean;
  trackAssetLoad: AssetTracker;
  roadMat: THREE.MeshStandardMaterial;
  roadOverlayMat: THREE.MeshStandardMaterial;
  asphaltPbr: { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture };
}

export interface LandscapeResult {
  waterMaterials: THREE.ShaderMaterial[];
  chunks: WorldChunkEntry[];
}

function addBoxCollider(
  colliders: BuildingCollider[],
  cx: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  baseY = 0
) {
  colliders.push({
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minY: baseY,
    maxY: baseY + h,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    center: new THREE.Vector3(cx, baseY + h / 2, cz),
    width: w,
    depth: d,
  });
}

export function buildGrandGtaLandscape(ctx: LandscapeBuildContext): LandscapeResult {
  const {
    root,
    colliders,
    palette,
    disposables,
    isSoftwareGl,
    maxAnisotropy,
    isCancelled,
    trackAssetLoad,
    roadMat,
    roadOverlayMat,
    asphaltPbr,
  } = ctx;

  const waterMaterials: THREE.ShaderMaterial[] = [];

  // ── 1. REALISTIC ANIMATED FRESNEL GLSL PACIFIC OCEAN & COASTAL SURF ────────
  const oceanGeo = new THREE.PlaneGeometry(34000, 34000, 1, 1);
  const oceanMat = createRealisticWaterMaterial({
    deepColor: 0x082a42,
    shallowColor: 0x135a6e,
    waveScale: 0.95,
    waveStrength: 1.55,
    specularPower: 280.0,
  });
  waterMaterials.push(oceanMat);
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = WATER_LEVEL_OCEAN;
  root.add(ocean);

  const shallowGeo = new THREE.PlaneGeometry(98, 1180);
  const shallowMat = createRealisticWaterMaterial({
    deepColor: 0x126072,
    shallowColor: 0x268996,
    waveScale: 1.35,
    waveStrength: 1.05,
    specularPower: 220.0,
  });
  waterMaterials.push(shallowMat);
  const westShallow = new THREE.Mesh(shallowGeo, shallowMat);
  westShallow.rotation.x = -Math.PI / 2;
  westShallow.position.set(-596, -0.22, -40);
  root.add(westShallow);

  const surfMat = new THREE.MeshStandardMaterial({
    color: 0xe6eff5,
    roughness: 0.85,
    metalness: 0.02,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const surfGeo = new THREE.PlaneGeometry(7.5, 560);
  const surfStrip = new THREE.Mesh(surfGeo, surfMat);
  surfStrip.rotation.x = -Math.PI / 2;
  surfStrip.position.set(-572, -0.08, 125);
  root.add(surfStrip);
  disposables.push(
    oceanGeo,
    oceanMat,
    shallowGeo,
    shallowMat,
    surfMat,
    surfGeo
  );

  // ── 2. POLY HAVEN PHOTOGRAMMETRY PBR BIOME TERRAINS ────────────────────────
  const grassPbr = loadPhotogrammetryPbrSet('grass', 38, 12, maxAnisotropy);
  const hillsPbr = loadPhotogrammetryPbrSet('grass', 24, 8, maxAnisotropy);
  const concreteIndPbr = loadPhotogrammetryPbrSet('concrete', 12, 46, maxAnisotropy);
  const concreteAirPbr = loadPhotogrammetryPbrSet('concrete', 36, 12, maxAnisotropy);
  const sandPbr = loadPhotogrammetryPbrSet('sand', 8, 34, maxAnisotropy);
  const woodPbr = loadPhotogrammetryPbrSet('wood', 14, 3, maxAnisotropy);
  const rockPbr = loadPhotogrammetryPbrSet('rock', 32, 14, maxAnisotropy);
  disposables.push(grassPbr, hillsPbr, concreteIndPbr, concreteAirPbr, sandPbr, woodPbr, rockPbr);

  const countryMat = new THREE.MeshStandardMaterial({
    map: grassPbr.map,
    normalMap: grassPbr.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: grassPbr.roughnessMap,
    roughness: 0.96,
    metalness: 0.02,
  });
  const hillsMat = new THREE.MeshStandardMaterial({
    map: hillsPbr.map,
    normalMap: hillsPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: hillsPbr.roughnessMap,
    color: 0xdbe2d4,
    roughness: 0.94,
    metalness: 0.02,
  });
  const industrialGroundMat = new THREE.MeshStandardMaterial({
    map: concreteIndPbr.map,
    normalMap: concreteIndPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: concreteIndPbr.roughnessMap,
    color: 0xbac0c8,
    roughness: 0.9,
    metalness: 0.05,
  });
  const airportGroundMat = new THREE.MeshStandardMaterial({
    map: concreteAirPbr.map,
    normalMap: concreteAirPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: concreteAirPbr.roughnessMap,
    color: 0xc2c7ce,
    roughness: 0.88,
    metalness: 0.05,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandPbr.map,
    normalMap: sandPbr.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: sandPbr.roughnessMap,
    roughness: 0.95,
    metalness: 0.01,
  });
  disposables.push(countryMat, hillsMat, industrialGroundMat, airportGroundMat, sandMat);

  const northCountryGeo = new THREE.PlaneGeometry(1260, 360);
  const northCountry = new THREE.Mesh(northCountryGeo, countryMat);
  northCountry.rotation.x = -Math.PI / 2;
  northCountry.position.set(0, -0.02, -525);
  northCountry.receiveShadow = !isSoftwareGl;
  root.add(northCountry);

  const northSuburbGeo = new THREE.PlaneGeometry(760, 230);
  const northSuburb = new THREE.Mesh(northSuburbGeo, hillsMat);
  northSuburb.rotation.x = -Math.PI / 2;
  northSuburb.position.set(-70, -0.015, -265);
  northSuburb.receiveShadow = !isSoftwareGl;
  root.add(northSuburb);

  const eastIslandGeo = new THREE.PlaneGeometry(224, 920);
  const eastIsland = new THREE.Mesh(eastIslandGeo, industrialGroundMat);
  eastIsland.rotation.x = -Math.PI / 2;
  eastIsland.position.set(490, -0.01, 80);
  eastIsland.receiveShadow = !isSoftwareGl;
  root.add(eastIsland);

  const airportPadGeo = new THREE.PlaneGeometry(715, 220);
  const airportPad = new THREE.Mesh(airportPadGeo, airportGroundMat);
  airportPad.rotation.x = -Math.PI / 2;
  airportPad.position.set(-42, -0.01, 465);
  airportPad.receiveShadow = !isSoftwareGl;
  root.add(airportPad);

  const beachGeo = new THREE.PlaneGeometry(118, 560);
  const beach = new THREE.Mesh(beachGeo, sandMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-514, 0.01, 125);
  beach.receiveShadow = !isSoftwareGl;
  root.add(beach);

  const seawallGeo = new THREE.BoxGeometry(2.2, 0.65, 560);
  const seawall = new THREE.Mesh(seawallGeo, industrialGroundMat);
  seawall.position.set(-456, 0.25, 125);
  seawall.receiveShadow = !isSoftwareGl;
  root.add(seawall);

  disposables.push(
    northCountryGeo,
    northSuburbGeo,
    eastIslandGeo,
    airportPadGeo,
    beachGeo,
    seawallGeo
  );

  // ── 3. DEL VERANO PIER, LIFEGUARD TOWERS, LUXURY YACHTS & BEACH PALMS ──────
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: woodPbr.roughnessMap,
    roughness: 0.9,
    metalness: 0.03,
  });
  const pilingMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c20,
    roughness: 0.92,
    metalness: 0.05,
  });
  const pierLen = Math.abs(DEL_VERANO_PIER.endX - DEL_VERANO_PIER.startX);
  const pierMidX = (DEL_VERANO_PIER.startX + DEL_VERANO_PIER.endX) / 2;
  const pierDeckGeo = new THREE.BoxGeometry(pierLen, 0.55, DEL_VERANO_PIER.width);
  const pierDeck = new THREE.Mesh(pierDeckGeo, woodMat);
  pierDeck.position.set(pierMidX, 0.95, DEL_VERANO_PIER.z);
  pierDeck.receiveShadow = !isSoftwareGl;
  root.add(pierDeck);

  const pilingGeo = new THREE.CylinderGeometry(0.42, 0.48, 3.6, 8);
  for (let px = DEL_VERANO_PIER.endX + 6; px <= DEL_VERANO_PIER.startX - 4; px += 14) {
    for (const pzOff of [-DEL_VERANO_PIER.width * 0.42, 0, DEL_VERANO_PIER.width * 0.42]) {
      const piling = new THREE.Mesh(pilingGeo, pilingMat);
      piling.position.set(px, -0.7, DEL_VERANO_PIER.z + pzOff);
      root.add(piling);
    }
  }

  const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.55, metalness: 0.15 });
  const railGeo = new THREE.BoxGeometry(pierLen, 0.22, 0.26);
  for (const ry of [1.45, 1.95]) {
    const railN = new THREE.Mesh(railGeo, railMat);
    railN.position.set(pierMidX, ry, DEL_VERANO_PIER.z - DEL_VERANO_PIER.width / 2 + 0.35);
    const railS = new THREE.Mesh(railGeo, railMat);
    railS.position.set(pierMidX, ry, DEL_VERANO_PIER.z + DEL_VERANO_PIER.width / 2 - 0.35);
    root.add(railN, railS);
  }
  disposables.push(woodMat, pilingMat, pierDeckGeo, pilingGeo, railMat, railGeo);

  // Vespucci-style Lifeguard Towers along Golden Palm Beach (CC0 PBR GLB)
  for (const lz of [-75, 165, 295]) {
    addBoxCollider(colliders, -534, lz, 5.5, 7.5, 5.5);
    trackAssetLoad(
      'MAP // PLACING GOLDEN PALM LIFEGUARD TOWERS',
      cloneStaticGlb(GLB_MODELS.maps.lifeguardTower, !isSoftwareGl, !isSoftwareGl)
        .then((tower) => {
          if (isCancelled()) return;
          const s = 4.2;
          tower.scale.setScalar(s);
          tower.position.set(-534, 0.02 + 0.9523 * s, lz);
          tower.rotation.y = -Math.PI / 2;
          root.add(tower);
        })
        .catch(() => {})
    );
  }

  // Marina Wooden Jetty leading out to the sailable yachts & speedboat
  const jettyLen = Math.abs(MARINA_JETTY.endX - MARINA_JETTY.startX);
  const jettyMidX = (MARINA_JETTY.startX + MARINA_JETTY.endX) / 2;
  const jettyGeo = new THREE.BoxGeometry(jettyLen, 0.36, MARINA_JETTY.width);
  const jettyDeck = new THREE.Mesh(jettyGeo, woodMat);
  jettyDeck.position.set(jettyMidX, MARINA_JETTY.deckY - 0.18, MARINA_JETTY.z);
  jettyDeck.receiveShadow = !isSoftwareGl;
  root.add(jettyDeck);
  for (let px = MARINA_JETTY.endX + 4; px <= MARINA_JETTY.startX - 4; px += 12) {
    for (const pzOff of [-MARINA_JETTY.width * 0.42, MARINA_JETTY.width * 0.42]) {
      const piling = new THREE.Mesh(pilingGeo, pilingMat);
      piling.position.set(px, -0.7, MARINA_JETTY.z + pzOff);
      root.add(piling);
    }
  }
  disposables.push(jettyGeo);

  // Subtle realistic canvas beach umbrellas along Golden Palm Beach
  const umbrellaPoleMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.65 });
  const umbrellaMats = [
    new THREE.MeshStandardMaterial({ color: 0x1d4e68, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x9b4d38, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.9 }),
  ];
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6);
  const canopyGeo = new THREE.ConeGeometry(2.1, 0.72, 8);
  disposables.push(umbrellaPoleMat, poleGeo, canopyGeo, ...umbrellaMats);
  for (let uz = -60; uz <= 320; uz += 34) {
    if (Math.abs(uz - DEL_VERANO_PIER.z) < 22 || Math.abs(uz - MARINA_JETTY.z) < 18) continue;
    const ux = -522 - ((Math.abs(uz * 7) % 18));
    const pole = new THREE.Mesh(poleGeo, umbrellaPoleMat);
    pole.position.set(ux, 1.35, uz);
    const canopy = new THREE.Mesh(canopyGeo, umbrellaMats[Math.abs(uz) % umbrellaMats.length]);
    canopy.position.set(ux, 2.55, uz);
    canopy.castShadow = !isSoftwareGl;
    root.add(pole, canopy);
  }

  // Beachfront palm grove
  for (let pz = -120; pz <= 360; pz += 48) {
    const px = -486 + (Math.abs(pz) % 96 === 0 ? -12 : 8);
    trackAssetLoad(
      'MAP // PLANTING GOLDEN PALM BEACH',
      cloneStaticGlb(GLB_MODELS.maps.palmTree, !isSoftwareGl, false)
        .then((palm) => {
          if (isCancelled()) return;
          palm.position.set(px, 0.05, pz);
          palm.rotation.y = pz * 0.13;
          root.add(palm);
        })
        .catch(() => {})
    );
  }

  // ── 4. VERANO RIVER, MIRROR LAKE, ALPINE PINES & COUNTRYSIDE BARNS ─────────
  const riverMat = createRealisticWaterMaterial({
    deepColor: 0x0f3b52,
    shallowColor: 0x1c6978,
    waveScale: 1.45,
    waveStrength: 0.92,
    specularPower: 220.0,
  });
  waterMaterials.push(riverMat);
  const riverGeo = new THREE.PlaneGeometry(VERANO_RIVER_WIDTH, 1080);
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(VERANO_RIVER_X, WATER_LEVEL_RIVER, 50);
  root.add(riverMesh);

  const bankGeo = new THREE.BoxGeometry(2.6, 0.8, 1040);
  const bankW = new THREE.Mesh(bankGeo, industrialGroundMat);
  bankW.position.set(VERANO_RIVER_X - VERANO_RIVER_WIDTH / 2 - 1.2, 0.25, 50);
  const bankE = new THREE.Mesh(bankGeo, industrialGroundMat);
  bankE.position.set(VERANO_RIVER_X + VERANO_RIVER_WIDTH / 2 + 1.2, 0.25, 50);
  root.add(bankW, bankE);

  const tribGeo = new THREE.PlaneGeometry(315, 36);
  const tribMesh = new THREE.Mesh(tribGeo, riverMat);
  tribMesh.rotation.x = -Math.PI / 2;
  tribMesh.rotation.z = -0.18;
  tribMesh.position.set(195, WATER_LEVEL_RIVER, -482);
  root.add(tribMesh);

  const lakeGeo = new THREE.CircleGeometry(1, 44);
  const lakeMesh = new THREE.Mesh(lakeGeo, riverMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.scale.set(MIRROR_LAKE.radiusX, MIRROR_LAKE.radiusZ, 1);
  lakeMesh.position.set(MIRROR_LAKE.x, WATER_LEVEL_LAKE, MIRROR_LAKE.z);
  root.add(lakeMesh);

  const dockLen = MIRROR_LAKE_DOCK.maxZ - MIRROR_LAKE_DOCK.minZ;
  const dockGeo = new THREE.BoxGeometry(MIRROR_LAKE_DOCK.halfWidth * 2, 0.36, dockLen);
  const dockMesh = new THREE.Mesh(dockGeo, woodMat);
  dockMesh.position.set(
    MIRROR_LAKE_DOCK.x,
    MIRROR_LAKE_DOCK.deckY - 0.18,
    (MIRROR_LAKE_DOCK.minZ + MIRROR_LAKE_DOCK.maxZ) * 0.5
  );
  dockMesh.receiveShadow = !isSoftwareGl;
  root.add(dockMesh);

  // Realistic Alpine Scots Pine Forest around Mirror Lake & Sierra Kronos Foothills (CC0 PBR GLB)
  const pineSpots: Array<[number, number, number]> = [
    [-165, -495, 7.8], [-142, -558, 8.6], [-55, -592, 9.2], [45, -580, 8.4],
    [95, -525, 7.6], [140, -405, 8.0], [-18, -412, 7.5], [-210, -405, 8.8],
    [270, -410, 8.2], [312, -525, 9.0], [-335, -405, 8.5], [410, -410, 7.8],
    [515, -422, 8.2], [-485, -415, 8.4], [-98, -468, 7.2], [18, -462, 7.9],
  ];
  pineSpots.forEach(([tx, tz, sc], idx) => {
    trackAssetLoad(
      'MAP // PLANTING SIERRA KRONOS PINES',
      cloneStaticGlb(GLB_MODELS.maps.pineTree, !isSoftwareGl, false)
        .then((tree) => {
          if (isCancelled()) return;
          tree.scale.setScalar(sc);
          tree.position.set(tx, 0.9565 * sc - 0.15, tz);
          tree.rotation.y = idx * 1.15;
          root.add(tree);
        })
        .catch(() => {})
    );
  });

  // Bay County Countryside Wooden Ranch Barns (CC0 PBR GLB)
  const barnSpots: Array<[number, number, number]> = [
    [-85, -395, 0.2],
    [138, -518, -0.45],
  ];
  for (const [bx, bz, bRot] of barnSpots) {
    addBoxCollider(colliders, bx, bz, 18, 14, 20);
    trackAssetLoad(
      'MAP // BUILDING BAY COUNTY RANCHES',
      cloneStaticGlb(GLB_MODELS.maps.barn, !isSoftwareGl, !isSoftwareGl)
        .then((barn) => {
          if (isCancelled()) return;
          const s = 10.5;
          barn.scale.setScalar(s);
          barn.position.set(bx, 0.8581 * s, bz);
          barn.rotation.y = bRot;
          root.add(barn);
        })
        .catch(() => {})
    );
  }
  disposables.push(riverMat, riverGeo, bankGeo, tribGeo, lakeGeo, dockGeo);

  // ── 5. INTERSTATE I-95 RING FREEWAY & CROSS-RIVER HIGHWAYS ─────────────────
  const addHighwaySegment = (x1: number, z1: number, x2: number, z2: number, width = 24, y = 0.05) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rotZ = Math.atan2(dx, dz);
    const geo = new THREE.PlaneGeometry(width, len);
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotZ;
    mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);

    const markTex = createRoadMarkingsOverlayTexture(maxAnisotropy, Math.max(2, Math.round(len / 22)));
    const markMat = roadOverlayMat.clone();
    markMat.map = markTex;
    const markMesh = new THREE.Mesh(geo, markMat);
    markMesh.rotation.x = -Math.PI / 2;
    markMesh.rotation.z = rotZ;
    markMesh.position.set((x1 + x2) / 2, y + 0.012, (z1 + z2) / 2);
    markMesh.receiveShadow = !isSoftwareGl;
    root.add(markMesh);
    disposables.push(geo, markTex, markMat);
  };

  addHighwaySegment(RING_HIGHWAY_WEST_X, -448, RING_HIGHWAY_WEST_X, 352, 24, 0.055);
  addHighwaySegment(RING_HIGHWAY_EAST_X, -448, RING_HIGHWAY_EAST_X, 460, 24, 0.055);
  addHighwaySegment(-448, RING_HIGHWAY_NORTH_Z, 448, RING_HIGHWAY_NORTH_Z, 24, 0.06);
  addHighwaySegment(-448, RING_HIGHWAY_SOUTH_Z, 448, RING_HIGHWAY_SOUTH_Z, 24, 0.06);
  addHighwaySegment(-448, 0, 560, 0, 22, 0.058);
  addHighwaySegment(0, -448, 0, 390, 22, 0.058);
  addHighwaySegment(256, -256, 560, -256, 20, 0.052);
  addHighwaySegment(256, 256, 560, 256, 20, 0.052);
  addHighwaySegment(544, -320, 544, 460, 18, 0.048);
  addHighwaySegment(448, -128, 560, -128, 18, 0.048);
  addHighwaySegment(448, 128, 560, 128, 18, 0.048);

  // ── 6. FIVE VERANO RIVER BRIDGES (Catenary Suspension + Truss Arch) ────────
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xa63a28,
    roughness: 0.48,
    metalness: 0.58,
  });
  const archSteelMat = new THREE.MeshStandardMaterial({
    color: 0x525d6b,
    roughness: 0.52,
    metalness: 0.62,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.32,
    metalness: 0.82,
  });
  const concretePierMat = new THREE.MeshStandardMaterial({
    map: concreteIndPbr.map,
    normalMap: concreteIndPbr.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: concreteIndPbr.roughnessMap,
    color: 0xc8cdd4,
    roughness: 0.88,
    metalness: 0.06,
  });
  disposables.push(bridgeSteelMat, archSteelMat, cableMat, concretePierMat);

  for (const br of RIVER_BRIDGES) {
    const deckGeo = new THREE.BoxGeometry(br.length, 0.9, br.width + 2.6);
    const deck = new THREE.Mesh(deckGeo, concretePierMat);
    deck.position.set(br.x, -0.3, br.z);
    deck.receiveShadow = !isSoftwareGl;
    root.add(deck);

    const pierFootGeo = new THREE.BoxGeometry(4.2, 6.0, br.width + 3.2);
    for (const pxOff of [-22, 22]) {
      const foot = new THREE.Mesh(pierFootGeo, concretePierMat);
      foot.position.set(br.x + pxOff, -3.2, br.z);
      root.add(foot);
    }

    const guardGeo = new THREE.BoxGeometry(br.length, 1.15, 0.75);
    const gN = new THREE.Mesh(guardGeo, concretePierMat);
    gN.position.set(br.x, 0.62, br.z - br.width / 2 - 0.65);
    const gS = new THREE.Mesh(guardGeo, concretePierMat);
    gS.position.set(br.x, 0.62, br.z + br.width / 2 + 0.65);
    root.add(gN, gS);
    disposables.push(deckGeo, pierFootGeo, guardGeo);

    if (br.style === 'suspension') {
      const pylonGeo = new THREE.BoxGeometry(2.4, 35, 2.4);
      const crossGeo = new THREE.BoxGeometry(2.0, 2.2, br.width + 3.0);
      const hangerGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 6);
      disposables.push(pylonGeo, crossGeo, hangerGeo);

      for (const pxOff of [-22, 22]) {
        const px = br.x + pxOff;
        for (const pzOff of [-(br.width / 2 + 0.7), br.width / 2 + 0.7]) {
          const pylon = new THREE.Mesh(pylonGeo, bridgeSteelMat);
          pylon.position.set(px, 17, br.z + pzOff);
          pylon.castShadow = !isSoftwareGl;
          root.add(pylon);
          addBoxCollider(colliders, px, br.z + pzOff, 2.6, 35, 2.6);
        }
        for (const cy of [12, 22, 32]) {
          const beam = new THREE.Mesh(crossGeo, bridgeSteelMat);
          beam.position.set(px, cy, br.z);
          root.add(beam);
        }
      }

      for (const pzOff of [-(br.width / 2 + 0.7), br.width / 2 + 0.7]) {
        const z = br.z + pzOff;
        const catenaryPts = [
          new THREE.Vector3(br.x - br.length * 0.48, 2.2, z),
          new THREE.Vector3(br.x - 22, 33.5, z),
          new THREE.Vector3(br.x - 11, 19.5, z),
          new THREE.Vector3(br.x, 14.5, z),
          new THREE.Vector3(br.x + 11, 19.5, z),
          new THREE.Vector3(br.x + 22, 33.5, z),
          new THREE.Vector3(br.x + br.length * 0.48, 2.2, z),
        ];
        const curve = new THREE.CatmullRomCurve3(catenaryPts);
        const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.34, 8, false);
        const cableMesh = new THREE.Mesh(tubeGeo, cableMat);
        root.add(cableMesh);
        disposables.push(tubeGeo);

        for (let t = 0.08; t <= 0.92; t += 0.06) {
          const pt = curve.getPoint(t);
          const hLen = Math.max(1.2, pt.y - 0.8);
          const hanger = new THREE.Mesh(hangerGeo, cableMat);
          hanger.scale.set(1, hLen, 1);
          hanger.position.set(pt.x, 0.8 + hLen * 0.5, z);
          root.add(hanger);
        }
      }
    } else if (br.style === 'arch') {
      const archGeo = new THREE.TorusGeometry(br.length * 0.42, 0.85, 8, 28, Math.PI);
      const tieGeo = new THREE.CylinderGeometry(0.14, 0.14, 1, 6);
      disposables.push(archGeo, tieGeo);
      const archR = br.length * 0.42;
      for (const pzOff of [-(br.width / 2 + 0.65), br.width / 2 + 0.65]) {
        const arch = new THREE.Mesh(archGeo, archSteelMat);
        arch.position.set(br.x, 0.5, br.z + pzOff);
        root.add(arch);
        for (let ang = 0.35; ang <= Math.PI - 0.35; ang += 0.32) {
          const hx = br.x + Math.cos(ang) * archR;
          const hy = Math.sin(ang) * archR;
          const tie = new THREE.Mesh(tieGeo, cableMat);
          tie.scale.set(1, hy, 1);
          tie.position.set(hx, 0.5 + hy * 0.5, br.z + pzOff);
          root.add(tie);
        }
      }
    }
  }

  // ── 7. SCULPTED RIDGED-FBM SIERRA KRONOS MOUNTAIN RANGE (PHOTOGRAMMETRY ROCK)
  const mountainMat = new THREE.MeshStandardMaterial({
    map: rockPbr.map,
    normalMap: rockPbr.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: rockPbr.roughnessMap,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.03,
  });

  const mWidth = 1280;
  const mDepth = 360;
  const segX = 88;
  const segZ = 34;
  const mountainGeo = new THREE.PlaneGeometry(mWidth, mDepth, segX, segZ);
  mountainGeo.rotateX(-Math.PI / 2);

  const posAttr = mountainGeo.attributes.position as THREE.BufferAttribute;
  const centerX = 0;
  const centerZ = -530;
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i) + centerX;
    const wz = posAttr.getZ(i) + centerZ;
    const wy = sampleTerrainHeight(wx, wz);
    posAttr.setY(i, wy > 0.2 ? wy : -0.35);
  }
  mountainGeo.computeVertexNormals();

  const normAttr = mountainGeo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const colGrass = new THREE.Color(0x6e7e56);
  const colScrub = new THREE.Color(0x82846c);
  const colCliff = new THREE.Color(0x8c877e);
  const colGranite = new THREE.Color(0xa8a59e);
  const colSnow = new THREE.Color(0xeef2f6);
  const tmpC = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const ny = normAttr.getY(i);
    const slope = 1 - Math.max(0, Math.min(1, ny));

    if (y < 18) {
      tmpC.copy(colGrass).lerp(colScrub, Math.min(1, y / 18));
    } else if (y < 68) {
      tmpC.copy(colScrub).lerp(colGranite, (y - 18) / 50);
    } else {
      tmpC.copy(colGranite).lerp(colSnow, Math.min(1, (y - 68) / 48));
    }
    if (slope > 0.24) {
      const rockBlend = Math.min(1, (slope - 0.24) / 0.32);
      tmpC.lerp(colCliff, rockBlend * 0.85);
    }
    colors[i * 3] = tmpC.r;
    colors[i * 3 + 1] = tmpC.g;
    colors[i * 3 + 2] = tmpC.b;
  }
  mountainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mountainMesh = new THREE.Mesh(mountainGeo, mountainMat);
  mountainMesh.position.set(centerX, 0, centerZ);
  mountainMesh.receiveShadow = !isSoftwareGl;
  root.add(mountainMesh);
  disposables.push(mountainMat, mountainGeo);

  // Continuous terrain elevation collision is now handled via sampleTerrainHeight() in physics.ts

  // ── 8. VAULTED ARCHED KRONOS MOUNTAIN TUNNEL (ExtrudeGeometry Bore) ────────
  const tunLen = KRONOS_TUNNEL.endX - KRONOS_TUNNEL.startX;
  const tunMidX = (KRONOS_TUNNEL.startX + KRONOS_TUNNEL.endX) / 2;
  const tunInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const tunLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xd9a21b,
    roughness: 0.55,
  });

  const halfW = KRONOS_TUNNEL.width * 0.5 + 1.0;
  const wallH = KRONOS_TUNNEL.height * 0.55;
  const archR = halfW;
  const outerR = archR + 2.4;
  const archShape = new THREE.Shape();
  archShape.moveTo(-outerR, 0);
  archShape.lineTo(-outerR, wallH);
  archShape.absarc(0, wallH, outerR, Math.PI, 0, true);
  archShape.lineTo(outerR, 0);
  archShape.lineTo(archR, 0);
  archShape.lineTo(archR, wallH);
  archShape.absarc(0, wallH, archR, 0, Math.PI, false);
  archShape.lineTo(-archR, 0);
  archShape.closePath();

  const tunnelArchGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: tunLen,
    bevelEnabled: false,
    curveSegments: 16,
  });
  tunnelArchGeo.rotateY(Math.PI / 2);
  const tunnelArch = new THREE.Mesh(tunnelArchGeo, tunInteriorMat);
  tunnelArch.position.set(KRONOS_TUNNEL.startX, 0, KRONOS_TUNNEL.z);
  root.add(tunnelArch);

  const portalWallGeo = new THREE.BoxGeometry(3.4, KRONOS_TUNNEL.height + 7.5, 4.2);
  const portalHeaderGeo = new THREE.BoxGeometry(3.8, 4.6, KRONOS_TUNNEL.width + 11);
  const hazardStripGeo = new THREE.BoxGeometry(4.0, 0.75, KRONOS_TUNNEL.width + 3);
  const lampStripGeo = new THREE.BoxGeometry(5.5, 0.35, 1.4);

  for (const px of [KRONOS_TUNNEL.startX, KRONOS_TUNNEL.endX]) {
    const header = new THREE.Mesh(portalHeaderGeo, concretePierMat);
    header.position.set(px, KRONOS_TUNNEL.height + 5.8, KRONOS_TUNNEL.z);
    const haz = new THREE.Mesh(hazardStripGeo, hazardMat);
    haz.position.set(px, KRONOS_TUNNEL.height + 3.4, KRONOS_TUNNEL.z);
    const wingN = new THREE.Mesh(portalWallGeo, concretePierMat);
    wingN.position.set(px, (KRONOS_TUNNEL.height + 7.5) * 0.5, KRONOS_TUNNEL.z - halfW - 2.2);
    const wingS = new THREE.Mesh(portalWallGeo, concretePierMat);
    wingS.position.set(px, (KRONOS_TUNNEL.height + 7.5) * 0.5, KRONOS_TUNNEL.z + halfW + 2.2);
    root.add(header, haz, wingN, wingS);
  }
  for (let lx = KRONOS_TUNNEL.startX + 18; lx <= KRONOS_TUNNEL.endX - 18; lx += 24) {
    const lamp = new THREE.Mesh(lampStripGeo, tunLightMat);
    lamp.position.set(lx, wallH + archR - 0.65, KRONOS_TUNNEL.z);
    root.add(lamp);
  }

  addBoxCollider(colliders, tunMidX, KRONOS_TUNNEL.z - halfW - 1.2, tunLen, KRONOS_TUNNEL.height + 14, 2.6);
  addBoxCollider(colliders, tunMidX, KRONOS_TUNNEL.z + halfW + 1.2, tunLen, KRONOS_TUNNEL.height + 14, 2.6);
  disposables.push(
    tunInteriorMat,
    tunLightMat,
    hazardMat,
    tunnelArchGeo,
    portalWallGeo,
    portalHeaderGeo,
    hazardStripGeo,
    lampStripGeo
  );

  // ── 9. SAN VERANO INTERNATIONAL AIRPORT (Runway 09L/27R, Airliners & Real ATC Tower)
  const runwayLen = AIRPORT_SPEC.runwayMaxX - AIRPORT_SPEC.runwayMinX;
  const runwayMidX = (AIRPORT_SPEC.runwayMinX + AIRPORT_SPEC.runwayMaxX) / 2;
  const runwayTex = createRunwayTexture(maxAnisotropy);
  const runwayMat = new THREE.MeshStandardMaterial({
    map: runwayTex,
    normalMap: asphaltPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: asphaltPbr.roughnessMap,
    roughness: 0.94,
    metalness: 0.03,
  });
  const taxiMat = new THREE.MeshStandardMaterial({
    map: concreteAirPbr.map,
    normalMap: concreteAirPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: concreteAirPbr.roughnessMap,
    color: 0x767c84,
    roughness: 0.92,
  });
  const taxiYellowMat = new THREE.MeshStandardMaterial({ color: 0xdca420, roughness: 0.68 });
  const runwayLightMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 1.2,
  });
  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: 0x26465c,
    roughness: 0.12,
    metalness: 0.85,
  });
  disposables.push(runwayTex, runwayMat, taxiMat, taxiYellowMat, runwayLightMat, towerGlassMat);

  const runwayGeo = new THREE.PlaneGeometry(runwayLen, AIRPORT_SPEC.runwayWidth);
  const runway = new THREE.Mesh(runwayGeo, runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(runwayMidX, 0.045, AIRPORT_SPEC.runwayZ);
  runway.receiveShadow = !isSoftwareGl;
  root.add(runway);

  const taxiGeo = new THREE.PlaneGeometry(runwayLen - 40, 16);
  const taxiway = new THREE.Mesh(taxiGeo, taxiMat);
  taxiway.rotation.x = -Math.PI / 2;
  taxiway.position.set(runwayMidX, 0.035, AIRPORT_SPEC.taxiwayZ);
  taxiway.receiveShadow = !isSoftwareGl;
  root.add(taxiway);

  const taxiLineGeo = new THREE.PlaneGeometry(runwayLen - 52, 0.65);
  const taxiLine = new THREE.Mesh(taxiLineGeo, taxiYellowMat);
  taxiLine.rotation.x = -Math.PI / 2;
  taxiLine.position.set(runwayMidX, 0.05, AIRPORT_SPEC.taxiwayZ);
  root.add(taxiLine);

  const edgeBulbGeo = new THREE.BoxGeometry(0.65, 0.35, 0.65);
  for (let rx = AIRPORT_SPEC.runwayMinX; rx <= AIRPORT_SPEC.runwayMaxX; rx += 55) {
    for (const sz of [-AIRPORT_SPEC.runwayWidth / 2 - 1.5, AIRPORT_SPEC.runwayWidth / 2 + 1.5]) {
      const b = new THREE.Mesh(edgeBulbGeo, runwayLightMat);
      b.position.set(rx, 0.18, AIRPORT_SPEC.runwayZ + sz);
      root.add(b);
    }
  }

  // SVIA Main Passenger Terminal + 3 Aviation Hangars
  const termW = 68, termH = 15, termD = 26;
  addBoxCollider(colliders, AIRPORT_SPEC.terminalX, AIRPORT_SPEC.terminalZ, termW, termH, termD);
  trackAssetLoad(
    'MAP // BUILDING SAN VERANO INTL AIRPORT',
    cloneStaticGlb(GLB_LANDMARKS.shoppingMall.url, !isSoftwareGl, !isSoftwareGl)
      .then((term) => {
        if (isCancelled()) return;
        const spec = GLB_LANDMARKS.shoppingMall;
        term.position.set(AIRPORT_SPEC.terminalX, 0.04, AIRPORT_SPEC.terminalZ);
        term.scale.set(termW / spec.rawW, termH / spec.rawH, termD / spec.rawD);
        root.add(term);
      })
      .catch(() => {})
  );

  // Crisp corrugated-steel aviation hangars replacing blurry low-res warehouse.glb
  for (const hx of [-185, 38, 215]) {
    buildIndustrialWarehouse(root, colliders, palette, hx, 395, 0.04, 36, 26, 13.5);
  }

  // Realistic 38m Airport ATC Control Tower (CC0 PBR GLB)
  addBoxCollider(colliders, AIRPORT_SPEC.towerX, AIRPORT_SPEC.towerZ, 12, 38, 12);
  trackAssetLoad(
    'MAP // BUILDING AIRPORT ATC TOWER',
    cloneStaticGlb(GLB_MODELS.maps.atcTower, !isSoftwareGl, !isSoftwareGl)
      .then((atc) => {
        if (isCancelled()) return;
        const s = 21.0;
        atc.scale.setScalar(s);
        atc.position.set(AIRPORT_SPEC.towerX, 0.9552 * s, AIRPORT_SPEC.towerZ);
        root.add(atc);
      })
      .catch(() => {})
  );

  // 2 Commercial Wide-Body Jet Airliners parked at San Verano International Airport (CC0 PBR GLB)
  const jetSpots: Array<[number, number, number]> = [
    [-112, 442, Math.PI * 0.18],
    [130, 442, -Math.PI * 0.22],
  ];
  for (const [jx, jz, jRot] of jetSpots) {
    addBoxCollider(colliders, jx, jz, 34, 12, 34);
    trackAssetLoad(
      'MAP // PARKING COMMERCIAL AIRLINERS',
      cloneStaticGlb(GLB_MODELS.maps.airliner, !isSoftwareGl, !isSoftwareGl)
        .then((jet) => {
          if (isCancelled()) return;
          const s = 21.5;
          jet.scale.setScalar(s);
          jet.position.set(jx, 0.3342 * s + 0.06, jz);
          jet.rotation.y = jRot;
          root.add(jet);
        })
        .catch(() => {})
    );
  }
  disposables.push(runwayGeo, taxiGeo, taxiLineGeo, edgeBulbGeo);

  // ── 10. PORT VERANO CARGO CONTAINER SHIP, REAL CONTAINERS & GANTRY CRANES ──
  // Massive Cargo Container Ship docked at Port Verano East Quay (CC0 PBR GLB)
  addBoxCollider(colliders, 628, 315, 28, 22, 118);
  trackAssetLoad(
    'MAP // DOCKING PORT VERANO CARGO FREIGHTER',
    cloneStaticGlb(GLB_MODELS.maps.cargoShip, !isSoftwareGl, !isSoftwareGl)
      .then((ship) => {
        if (isCancelled()) return;
        const s = 68.0;
        ship.scale.setScalar(s);
        ship.position.set(628, -0.35 + 0.3508 * s - 2.6, 315);
        root.add(ship);
      })
      .catch(() => {})
  );

  // Realistic Corrugated Maritime Shipping Container Stacks (CC0 PBR GLB)
  const containerGrid: Array<[number, number, number]> = [
    [504, 240, 2], [520, 240, 1], [546, 240, 2],
    [504, 272, 1], [520, 272, 2], [546, 272, 1],
    [504, 304, 2], [520, 304, 1], [546, 304, 2],
    [504, 336, 1], [520, 336, 2], [546, 336, 1],
    [504, 368, 2], [520, 368, 1], [546, 368, 2],
  ];
  for (const [cx, cz, stack] of containerGrid) {
    addBoxCollider(colliders, cx, cz, 4.2, stack * 3.1, 11.8);
    for (let lvl = 0; lvl < stack; lvl++) {
      trackAssetLoad(
        'MAP // LOADING PORT SHIPPING CONTAINERS',
        cloneStaticGlb(GLB_MODELS.props.shippingContainer, !isSoftwareGl, !isSoftwareGl)
          .then((cont) => {
            if (isCancelled()) return;
            const sy = 3.05 / 1.8802;
            cont.scale.set(3.6 / 1.6981, sy, 11.2 / 1.8493);
            cont.position.set(cx, 0.9401 * sy + lvl * 3.08, cz);
            root.add(cont);
          })
          .catch(() => {})
      );
    }
  }

  const craneLegGeo = new THREE.BoxGeometry(1.4, 24, 1.4);
  const craneBraceGeo = new THREE.BoxGeometry(10.5, 1.1, 1.1);
  const craneBoomGeo = new THREE.BoxGeometry(36, 2.2, 3.0);
  const craneCabGeo = new THREE.BoxGeometry(3.6, 2.8, 3.2);
  disposables.push(craneLegGeo, craneBraceGeo, craneBoomGeo, craneCabGeo);

  for (const cz of [245, 315, 385]) {
    const gx = 576;
    for (const lx of [-5, 5]) {
      for (const lz of [-6, 6]) {
        const leg = new THREE.Mesh(craneLegGeo, bridgeSteelMat);
        leg.position.set(gx + lx, 12, cz + lz);
        root.add(leg);
      }
    }
    for (const by of [9, 18]) {
      const bN = new THREE.Mesh(craneBraceGeo, bridgeSteelMat);
      bN.position.set(gx, by, cz - 6);
      const bS = new THREE.Mesh(craneBraceGeo, bridgeSteelMat);
      bS.position.set(gx, by, cz + 6);
      root.add(bN, bS);
    }
    const boom = new THREE.Mesh(craneBoomGeo, bridgeSteelMat);
    boom.position.set(gx + 6, 24.5, cz);
    const cab = new THREE.Mesh(craneCabGeo, towerGlassMat);
    cab.position.set(gx + 10, 21.8, cz);
    root.add(boom, cab);
    addBoxCollider(colliders, gx, cz, 12, 25, 14);
  }

  // ── 11. EASTSIDE INDUSTRIAL, REFINERY SILOS & PORT WAREHOUSES (Crisp PBR) ──
  buildIndustrialWarehouse(root, colliders, palette, 505, -290, 0.04, 34, 24, 14);
  buildIndustrialWarehouse(root, colliders, palette, 505, -155, 0.04, 36, 26, 15);
  buildIndustrialWarehouse(root, colliders, palette, 505, 96, 0.04, 36, 24, 14);
  buildIndustrialWarehouse(root, colliders, palette, 495, 185, 0.04, 32, 24, 14);
  buildIndustrialWarehouse(root, colliders, palette, 305, -412, 0.04, 26, 18, 11);

  // Cylindrical industrial refinery storage tanks (Eastside Industrial)
  const siloMat = new THREE.MeshStandardMaterial({
    color: 0xbac0c6,
    roughness: 0.42,
    metalness: 0.62,
  });
  const siloBandMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 });
  const siloGeo = new THREE.CylinderGeometry(6.8, 6.8, 15, 20);
  const siloBandGeo = new THREE.CylinderGeometry(6.92, 6.92, 1.4, 20);
  disposables.push(siloMat, siloBandMat, siloGeo, siloBandGeo);
  for (const [sx, sz] of [[548, -210], [548, -190], [528, -200]]) {
    const silo = new THREE.Mesh(siloGeo, siloMat);
    silo.position.set(sx, 7.5, sz);
    silo.castShadow = !isSoftwareGl;
    silo.receiveShadow = !isSoftwareGl;
    const band = new THREE.Mesh(siloBandGeo, siloBandMat);
    band.position.set(sx, 11.2, sz);
    root.add(silo, band);
    addBoxCollider(colliders, sx, sz, 13.6, 15, 13.6);
  }

  const outerStructures: Array<{
    url: string;
    rawW: number;
    rawH: number;
    rawD: number;
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY?: number;
  }> = [
    { url: '/assets/models/maps/gas_station.glb', rawW: 1.9245, rawH: 0.6724, rawD: 1.6715, x: 495, z: -96, w: 26, h: 12, d: 24 },
    { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, x: 495, z: 32, w: 26, h: 12, d: 26, rotY: -Math.PI / 2 },
    { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, x: -416, z: 64, w: 22, h: 11, d: 22, rotY: Math.PI / 2 },
    { url: '/assets/models/maps/gas_station.glb', rawW: 1.9245, rawH: 0.6724, rawD: 1.6715, x: 192, z: -412, w: 26, h: 11.5, d: 22 },
  ];

  for (const s of outerStructures) {
    addBoxCollider(colliders, s.x, s.z, s.w, s.h, s.d);
    trackAssetLoad(
      'MAP // POPULATING INDUSTRIAL, PORT & COUNTRYSIDE',
      cloneStaticGlb(s.url, !isSoftwareGl, !isSoftwareGl)
        .then((obj) => {
          if (isCancelled()) return;
          obj.position.set(s.x, 0.04, s.z);
          if (s.rotY) obj.rotation.y = s.rotY;
          obj.scale.set(s.w / s.rawW, s.h / s.rawH, s.d / s.rawD);
          root.add(obj);
        })
        .catch(() => {})
    );
  }

  // Photogrammetry Concrete Jersey Road Barriers along tunnel approaches & airport apron
  const barrierSpots: Array<[number, number, number]> = [
    [KRONOS_TUNNEL.startX - 8, KRONOS_TUNNEL.z - 13.5, Math.PI / 2],
    [KRONOS_TUNNEL.startX - 8, KRONOS_TUNNEL.z + 13.5, Math.PI / 2],
    [KRONOS_TUNNEL.endX + 8, KRONOS_TUNNEL.z - 13.5, Math.PI / 2],
    [KRONOS_TUNNEL.endX + 8, KRONOS_TUNNEL.z + 13.5, Math.PI / 2],
    [-198, 412, 0], [-192, 412, 0], [165, 412, 0], [171, 412, 0],
    [454, -224, Math.PI / 2], [454, -218, Math.PI / 2],
  ];
  for (const [bx, bz, bRot] of barrierSpots) {
    trackAssetLoad(
      'MAP // PLACING HIGHWAY JERSEY BARRIERS',
      cloneStaticGlb(GLB_MODELS.props.roadBarrier, !isSoftwareGl, !isSoftwareGl)
        .then((barrier) => {
          if (isCancelled()) return;
          const s = 1.65;
          barrier.scale.setScalar(s);
          barrier.position.set(bx, 0.04, bz);
          barrier.rotation.y = bRot;
          root.add(barrier);
        })
        .catch(() => {})
    );
  }

  // ── 8. 24 KM OUTER BIOMES: REDROCK DESERT, SIERRA MOUNTAINS & 5 ISLANDS ────
  const biomeTerrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  disposables.push(biomeTerrainMat);

  const buildDisplacedBiome = (
    cx: number,
    cz: number,
    width: number,
    depth: number,
    segX: number,
    segZ: number,
    colorFn: (wx: number, wz: number, h: number, slope: number, out: THREE.Color) => void,
    edgeSinkFn?: (wx: number, wz: number) => number
  ) => {
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = cx + lx;
      const wz = cz + lz;
      let h = sampleTerrainHeight(wx, wz);
      if (edgeSinkFn) {
        const mask = edgeSinkFn(wx, wz);
        if (mask <= 0) {
          h = -18;
        } else if (mask < 1) {
          h = THREE.MathUtils.lerp(-8, h, mask);
        }
      }
      pos.setY(i, h);
    }
    geo.computeVertexNormals();
    const norm = geo.attributes.normal as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      const wx = cx + pos.getX(i);
      const wz = cz + pos.getZ(i);
      const h = pos.getY(i);
      const slope = 1 - Math.max(0, norm.getY(i));
      colorFn(wx, wz, h, slope, c);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, biomeTerrainMat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);
    disposables.push(geo);
  };

  // A. Redrock Mojave Desert Peninsula (East: X 1020..8350, Z -2600..4000)
  buildDisplacedBiome(
    4680,
    700,
    7400,
    6600,
    80,
    72,
    (wx, wz, h, slope, out) => {
      if (h < 1.2) out.setHex(0xb89668);
      else if (slope > 0.22 || h > 42) out.setHex(0xa85f3c); // sandstone mesa cliffs
      else if (h > 10) out.setHex(0xc9965c); // ochre dune crests
      else out.setHex(0xd6af7c); // golden desert floor
      void wx;
      void wz;
    },
    (wx, wz) => {
      const nx = (wx - 4550) / 3650;
      const nz = (wz - 650) / 3150;
      const r = Math.hypot(nx, nz);
      return THREE.MathUtils.clamp((1.05 - r) / 0.16, 0, 1);
    }
  );

  // Great Redrock Causeway Bridge (links Port Verano east directly to Redrock Desert across the bay!)
  const causewayGeo = new THREE.BoxGeometry(580, 1.4, 24);
  const causeway = new THREE.Mesh(causewayGeo, roadMat);
  causeway.position.set(840, -0.46, 0);
  causeway.receiveShadow = !isSoftwareGl;
  root.add(causeway);
  disposables.push(causewayGeo);

  const mojaveHwyGeo = new THREE.PlaneGeometry(3300, 22);
  mojaveHwyGeo.rotateX(-Math.PI / 2);
  const mojaveHwy = new THREE.Mesh(mojaveHwyGeo, roadMat);
  mojaveHwy.position.set(2760, 0.28, 0);
  mojaveHwy.receiveShadow = !isSoftwareGl;
  root.add(mojaveHwy);
  disposables.push(mojaveHwyGeo);

  // Desert Causeway Bridge Deck Pillars & Side Guardrails
  const pillarGeo = new THREE.CylinderGeometry(1.6, 1.9, 14, 10);
  const causewayRailGeo = new THREE.BoxGeometry(580, 1.1, 0.7);
  const causewayRailMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7, metalness: 0.3 });
  for (let px = 600; px <= 1080; px += 60) {
    for (const pz of [-9, 9]) {
      const pil = new THREE.Mesh(pillarGeo, causewayRailMat);
      pil.position.set(px, -6.5, pz);
      root.add(pil);
    }
  }
  for (const rz of [-11.8, 11.8]) {
    const r = new THREE.Mesh(causewayRailGeo, causewayRailMat);
    r.position.set(840, 0.75, rz);
    root.add(r);
  }
  disposables.push(pillarGeo, causewayRailGeo, causewayRailMat);

  // Desert Oasis Airstrip & Outpost Shack at (2450, 0)
  const dRunwayGeo = new THREE.PlaneGeometry(520, 32);
  dRunwayGeo.rotateX(-Math.PI / 2);
  const dRunway = new THREE.Mesh(dRunwayGeo, roadMat);
  dRunway.position.set(2450, 0.32, 85);
  root.add(dRunway);
  disposables.push(dRunwayGeo);

  // Desert Hangar + Cacti instanced cluster
  buildIndustrialWarehouse(root, colliders, palette, 2380, 130, 0.25, 36, 22, 12);

  const cactusGeo = new THREE.CylinderGeometry(0.42, 0.5, 5.2, 7);
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.92 });
  const cacti = new THREE.InstancedMesh(cactusGeo, cactusMat, 90);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 90; i++) {
    const cx = 1380 + ((i * 7919) % 4400);
    const cz = -1500 + ((i * 4211) % 3400);
    const h = sampleTerrainHeight(cx, cz);
    if (h > 2 && h < 38 && Math.abs(cz) > 45) {
      const sc = 0.75 + ((i * 19) % 10) * 0.09;
      dummy.position.set(cx, h + 2.3 * sc, cz);
      dummy.scale.set(sc, sc, sc);
      dummy.rotation.y = (i * 1.7) % (Math.PI * 2);
      dummy.updateMatrix();
      cacti.setMatrixAt(i, dummy.matrix);
    } else {
      dummy.position.set(0, -100, 0);
      dummy.scale.setScalar(0.01);
      dummy.updateMatrix();
      cacti.setMatrixAt(i, dummy.matrix);
    }
  }
  cacti.instanceMatrix.needsUpdate = true;
  root.add(cacti);
  disposables.push(cactusGeo, cactusMat);

  // B. Northern Sierra Alpine Range (Z -8300..-700, peaks up to 460m!)
  buildDisplacedBiome(
    -450,
    -4500,
    8400,
    7600,
    84,
    76,
    (_wx, _wz, h, slope, out) => {
      if (h > 290) out.setHex(0xeaf0f5); // snow-capped summits
      else if (h > 170 || slope > 0.34) out.setHex(0x6e7278); // alpine granite
      else if (h > 35) out.setHex(0x4b6346); // pine highland forest
      else out.setHex(0x697f56); // foothill meadow
    },
    (wx, wz) => {
      const nx = (wx + 450) / 4150;
      const nz = (wz + 4500) / 3800;
      const r = Math.hypot(nx, nz);
      return THREE.MathUtils.clamp((1.04 - r) / 0.14, 0, 1);
    }
  );

  // Sierra Pass Alpine Highway north from San Verano into the mountains
  const sierraHwyGeo = new THREE.PlaneGeometry(18, 2200);
  sierraHwyGeo.rotateX(-Math.PI / 2);
  const sierraHwy = new THREE.Mesh(sierraHwyGeo, roadMat);
  sierraHwy.position.set(-320, 0.25, -1820);
  root.add(sierraHwy);
  disposables.push(sierraHwyGeo);

  // C. 5 Outer Pacific Ocean Islands (Palm Atoll, Lighthouse Cay, Obsidian Isle, Emerald Reef, Fort Bastion)
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfde047,
    emissiveIntensity: 1.8,
  });
  const lhStripeMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 });
  const lhWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 });
  const heliPadGeo = new THREE.CylinderGeometry(16, 16, 0.6, 20);
  const heliPadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  disposables.push(beaconMat, lhStripeMat, lhWhiteMat, heliPadGeo, heliPadMat);

  for (let idx = 0; idx < OUTER_ISLANDS.length; idx++) {
    const isl = OUTER_ISLANDS[idx];
    buildDisplacedBiome(
      isl.x,
      isl.z,
      isl.radiusX * 2.2,
      isl.radiusZ * 2.2,
      48,
      42,
      (_wx, _wz, h, slope, out) => {
        if (h < 3.0) out.setHex(0xdac596); // sandy shoreline
        else if (isl.style === 'volcanic') {
          if (h > 195) out.setHex(0x3a3638);
          else if (slope > 0.3) out.setHex(0x4c484b);
          else out.setHex(0x526149);
        } else if (isl.style === 'tropical') {
          out.setHex(h > 16 ? 0x5c8a52 : 0xdcc592);
        } else if (isl.style === 'rocky') {
          out.setHex(slope > 0.28 || h > 36 ? 0x737a80 : 0x5b6e52);
        } else if (isl.style === 'fort') {
          out.setHex(h > 25 ? 0x7b838c : 0x627858);
        } else {
          out.setHex(h > 55 ? 0x456b48 : 0x5f8f54);
        }
      },
      (wx, wz) => {
        const nx = (wx - isl.x) / isl.radiusX;
        const nz = (wz - isl.z) / isl.radiusZ;
        const r = Math.hypot(nx, nz);
        return THREE.MathUtils.clamp((1.03 - r) / 0.14, 0, 1);
      }
    );

    if (isl.hasLighthouse) {
      const lhY = sampleTerrainHeight(isl.x, isl.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.2, 28, 12), lhWhiteMat);
      base.position.set(isl.x, lhY + 13, isl.z);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 8, 12), lhStripeMat);
      band.position.set(isl.x, lhY + 18, isl.z);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 10), beaconMat);
      lamp.position.set(isl.x, lhY + 29, isl.z);
      root.add(base, band, lamp);
    }

    if (isl.hasHelipad) {
      const px = isl.x + isl.radiusX * 0.45;
      const pz = isl.z;
      const py = sampleTerrainHeight(px, pz);
      const pad = new THREE.Mesh(heliPadGeo, heliPadMat);
      pad.position.set(px, py + 0.35, pz);
      root.add(pad);
    }
  }

  // ── 12. PHASE 2 STAGE 2.2 & 2.3: STREAMED REGIONAL SETTLEMENTS & OUTPOSTS ───
  const chunks: WorldChunkEntry[] = [];

  // Reusable architectural materials for settlements (varied roughness & metalness)
  const stuccoDesertMat = new THREE.MeshStandardMaterial({ color: 0xd9c29f, roughness: 0.92, metalness: 0.02 });
  const roofTrimMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.65, metalness: 0.35 });
  const fuelCanopyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.25 });
  const steelTowerMat = new THREE.MeshStandardMaterial({ color: 0x7c8794, roughness: 0.44, metalness: 0.72 });
  const solarGlassMat = new THREE.MeshStandardMaterial({ color: 0x102a45, roughness: 0.14, metalness: 0.85 });
  const warmWindowMat = new THREE.MeshStandardMaterial({ color: 0xffe4a1, emissive: 0xd97706, emissiveIntensity: 0.65, roughness: 0.25 });
  const neonRedMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, emissive: 0xef4444, emissiveIntensity: 1.5, roughness: 0.2 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.88, metalness: 0.04 });
  const canvasTentMat = new THREE.MeshStandardMaterial({ color: 0xb59b71, roughness: 0.95, metalness: 0.0 });
  const bunkerConcreteMat = new THREE.MeshStandardMaterial({ color: 0x6e757d, roughness: 0.9, metalness: 0.08 });
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3522, roughness: 0.94 });
  const pineNeedleMat = new THREE.MeshStandardMaterial({ color: 0x2d4c32, roughness: 0.9 });
  disposables.push(
    stuccoDesertMat, roofTrimMat, fuelCanopyMat, steelTowerMat, solarGlassMat,
    warmWindowMat, neonRedMat, timberMat, canvasTentMat, bunkerConcreteMat,
    pineTrunkMat, pineNeedleMat
  );

  // A. Dustwater Junction — Redrock Desert Town (2450, 0)
  {
    const baseY = Math.max(0.2, sampleTerrainHeight(2450, -35));
    const chunk = createChunkPair(root, 'dustwater_town', 'Dustwater Junction', 2450, -35, 1950, 0xc2a882, 95, 12, 65, baseY, disposables);
    const g = chunk.detailGroup;

    // Gas Station (canopy + fascia + 4 columns + convenience store + 4 fuel pumps)
    const gsX = 2420, gsZ = -48;
    const gsY = Math.max(0.2, sampleTerrainHeight(gsX, gsZ));
    const gsPad = new THREE.Mesh(new THREE.BoxGeometry(34, 0.35, 22), concretePierMat);
    gsPad.position.set(gsX, gsY + 0.15, gsZ);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(24, 1.1, 14), stuccoDesertMat);
    canopy.position.set(gsX, gsY + 6.4, gsZ + 2);
    const canopyBand = new THREE.Mesh(new THREE.BoxGeometry(24.3, 0.55, 14.3), fuelCanopyMat);
    canopyBand.position.set(gsX, gsY + 6.9, gsZ + 2);
    g.add(gsPad, canopy, canopyBand);
    const colGeo = new THREE.CylinderGeometry(0.32, 0.36, 6.2, 8);
    for (const cx of [-9, 9]) {
      for (const cz of [-3.5, 7.5]) {
        const col = new THREE.Mesh(colGeo, steelTowerMat);
        col.position.set(gsX + cx, gsY + 3.1, gsZ + cz);
        g.add(col);
      }
    }
    const store = new THREE.Mesh(new THREE.BoxGeometry(16, 4.6, 8), stuccoDesertMat);
    store.position.set(gsX, gsY + 2.5, gsZ - 9.5);
    const storeWin = new THREE.Mesh(new THREE.BoxGeometry(11, 2.0, 0.25), warmWindowMat);
    storeWin.position.set(gsX, gsY + 2.4, gsZ - 5.4);
    const pumpGeo = new THREE.BoxGeometry(0.9, 1.7, 0.7);
    for (const px of [-5.5, 0, 5.5]) {
      const pump = new THREE.Mesh(pumpGeo, fuelCanopyMat);
      pump.position.set(gsX + px, gsY + 1.1, gsZ + 2);
      g.add(pump);
    }
    const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 13, 8), steelTowerMat);
    signPole.position.set(gsX - 16, gsY + 6.5, gsZ + 9);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 0.8), neonRedMat);
    signBox.position.set(gsX - 16, gsY + 13.5, gsZ + 9);
    g.add(store, storeWin, signPole, signBox);
    addBoxCollider(colliders, gsX, gsZ - 9.5, 16, 5, 8, gsY);

    // Desert Motel Strip (L-shape rooms + porch + AC units + neon sign)
    const mtX = 2505, mtZ = -46;
    const mtY = Math.max(0.2, sampleTerrainHeight(mtX, mtZ));
    const motelMain = new THREE.Mesh(new THREE.BoxGeometry(36, 4.8, 9), stuccoDesertMat);
    motelMain.position.set(mtX, mtY + 2.4, mtZ);
    const motelRoof = new THREE.Mesh(new THREE.BoxGeometry(37.4, 0.8, 12.2), roofTrimMat);
    motelRoof.position.set(mtX, mtY + 5.1, mtZ + 1.2);
    const motelWing = new THREE.Mesh(new THREE.BoxGeometry(9, 4.8, 22), stuccoDesertMat);
    motelWing.position.set(mtX + 14.5, mtY + 2.4, mtZ + 13);
    const motelWingRoof = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.8, 23.2), roofTrimMat);
    motelWingRoof.position.set(mtX + 14.5, mtY + 5.1, mtZ + 13);
    const acGeo = new THREE.BoxGeometry(1.6, 0.9, 1.4);
    for (let i = -2; i <= 2; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.2), warmWindowMat);
      win.position.set(mtX + i * 6.5, mtY + 2.3, mtZ + 4.55);
      const ac = new THREE.Mesh(acGeo, steelTowerMat);
      ac.position.set(mtX + i * 6.5, mtY + 5.9, mtZ);
      g.add(win, ac);
    }
    const motelSign = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.2, 0.65), warmWindowMat);
    motelSign.position.set(mtX - 18, mtY + 9.2, mtZ + 12);
    const motelPole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 9.2, 8), steelTowerMat);
    motelPole.position.set(mtX - 18, mtY + 4.6, mtZ + 12);
    g.add(motelMain, motelRoof, motelWing, motelWingRoof, motelSign, motelPole);
    addBoxCollider(colliders, mtX, mtZ, 36, 5.5, 9, mtY);
    addBoxCollider(colliders, mtX + 14.5, mtZ + 13, 9, 5.5, 22, mtY);

    // Elevated Steel Water Tower
    const wtX = 2472, wtZ = -84;
    const wtY = Math.max(0.2, sampleTerrainHeight(wtX, wtZ));
    const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 6.2, 12), steelTowerMat);
    tankBody.position.set(wtX, wtY + 15.5, wtZ);
    const tankRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.8, 12), roofTrimMat);
    tankRoof.position.set(wtX, wtY + 20.0, wtZ);
    const legGeo = new THREE.CylinderGeometry(0.22, 0.26, 13.5, 6);
    for (let li = 0; li < 4; li++) {
      const a = (li * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(legGeo, steelTowerMat);
      leg.position.set(wtX + Math.cos(a) * 3.1, wtY + 6.7, wtZ + Math.sin(a) * 3.1);
      g.add(leg);
    }
    g.add(tankBody, tankRoof);
    addBoxCollider(colliders, wtX, wtZ, 7, 19, 7, wtY);
    chunks.push(chunk);
  }

  // B. Mojave Solar Array & Canyon Arch Bridge (3100, -420) & (3650, 0)
  {
    const baseY = Math.max(0.2, sampleTerrainHeight(3100, -420));
    const chunk = createChunkPair(root, 'mojave_solar', 'Mojave Solar Array', 3100, -420, 2100, 0x1e3a5f, 120, 5, 84, baseY, disposables);
    const g = chunk.detailGroup;
    const panelGeo = new THREE.BoxGeometry(11.5, 0.25, 4.6);
    const postGeo = new THREE.CylinderGeometry(0.22, 0.26, 2.4, 6);
    const instPanels = new THREE.InstancedMesh(panelGeo, solarGlassMat, 36);
    const instPosts = new THREE.InstancedMesh(postGeo, steelTowerMat, 36);
    const dummyS = new THREE.Object3D();
    let idxS = 0;
    for (let rx = -2; rx <= 3; rx++) {
      for (let rz = -2; rz <= 3; rz++) {
        const px = 3100 + rx * 17;
        const pz = -420 + rz * 13;
        const py = Math.max(0.2, sampleTerrainHeight(px, pz));
        dummyS.position.set(px, py + 2.45, pz);
        dummyS.rotation.set(0.42, 0, 0);
        dummyS.scale.setScalar(1);
        dummyS.updateMatrix();
        instPanels.setMatrixAt(idxS, dummyS.matrix);

        dummyS.position.set(px, py + 1.2, pz);
        dummyS.rotation.set(0, 0, 0);
        dummyS.updateMatrix();
        instPosts.setMatrixAt(idxS, dummyS.matrix);
        idxS += 1;
      }
    }
    instPanels.instanceMatrix.needsUpdate = true;
    instPosts.instanceMatrix.needsUpdate = true;
    instPanels.computeBoundingSphere();
    instPosts.computeBoundingSphere();
    g.add(instPanels, instPosts);
    disposables.push(panelGeo, postGeo);
    chunks.push(chunk);

    // Canyon Arch Bridge spanning dry ravine east of Dustwater Junction
    const cbY = Math.max(0.2, sampleTerrainHeight(3650, 0));
    const cbChunk = createChunkPair(root, 'canyon_bridge', 'Redrock Canyon Arch Bridge', 3650, 0, 2200, 0x9a4b36, 118, 22, 24, cbY, disposables);
    const deckB = new THREE.Mesh(new THREE.BoxGeometry(118, 1.4, 24), concretePierMat);
    deckB.position.set(3650, cbY + 0.55, 0);
    const archB = new THREE.Mesh(new THREE.TorusGeometry(46, 1.15, 8, 24, Math.PI), bridgeSteelMat);
    archB.position.set(3650, cbY - 12, -11.5);
    const archB2 = archB.clone();
    archB2.position.z = 11.5;
    cbChunk.detailGroup.add(deckB, archB, archB2);
    chunks.push(cbChunk);
  }

  // C. Pinecrest Summit — Northern Sierra Alpine Ski Lodge, Radio Tower & Pine Grove (-320, -2450)
  {
    const baseY = Math.max(12, sampleTerrainHeight(-320, -2450));
    const chunk = createChunkPair(root, 'pinecrest_summit', 'Pinecrest Summit Outpost', -320, -2450, 2300, 0x5c4b3c, 70, 26, 70, baseY, disposables);
    const g = chunk.detailGroup;

    // A-Frame Alpine Ski Lodge
    const lodgeBase = new THREE.Mesh(new THREE.BoxGeometry(26, 6.2, 18), timberMat);
    lodgeBase.position.set(-345, baseY + 3.1, -2445);
    const roofPrism = new THREE.Mesh(new THREE.ConeGeometry(18.5, 11.5, 4), roofTrimMat);
    roofPrism.position.set(-345, baseY + 11.6, -2445);
    roofPrism.rotation.y = Math.PI / 4;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(2.6, 13.5, 2.6), bunkerConcreteMat);
    chimney.position.set(-335, baseY + 9.2, -2450);
    const lodgeWin = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 0.35), warmWindowMat);
    lodgeWin.position.set(-345, baseY + 3.4, -2435.9);
    g.add(lodgeBase, roofPrism, chimney, lodgeWin);
    addBoxCollider(colliders, -345, -2445, 26, 12, 18, baseY);

    // Tall Lattice Radio Transmission Tower + red aviation beacons
    const rtX = -290, rtZ = -2465;
    const rtY = Math.max(12, sampleTerrainHeight(rtX, rtZ));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 2.8, 54, 4), steelTowerMat);
    mast.position.set(rtX, rtY + 27, rtZ);
    const beaconTop = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 8), neonRedMat);
    beaconTop.position.set(rtX, rtY + 54.5, rtZ);
    const beaconMid = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), neonRedMat);
    beaconMid.position.set(rtX, rtY + 34, rtZ);
    const shed = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.8, 6.5), bunkerConcreteMat);
    shed.position.set(rtX + 7, rtY + 1.9, rtZ);
    g.add(mast, beaconTop, beaconMid, shed);
    addBoxCollider(colliders, rtX, rtZ, 5, 54, 5, rtY);
    addBoxCollider(colliders, rtX + 7, rtZ, 8.5, 4, 6.5, rtY);

    // 64 Instanced Alpine Pine Trees across Pinecrest foothills
    const trunkGeo = new THREE.CylinderGeometry(0.4, 0.58, 6.0, 6);
    const coneGeo = new THREE.ConeGeometry(3.8, 12.5, 7);
    const trunks = new THREE.InstancedMesh(trunkGeo, pineTrunkMat, 64);
    const crowns = new THREE.InstancedMesh(coneGeo, pineNeedleMat, 64);
    const dPine = new THREE.Object3D();
    for (let i = 0; i < 64; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 28 + ((i * 37) % 190);
      const tx = -320 + Math.cos(ang) * rad;
      const tz = -2450 + Math.sin(ang) * rad;
      const ty = Math.max(2, sampleTerrainHeight(tx, tz));
      const sc = 0.8 + ((i * 13) % 10) * 0.08;
      dPine.position.set(tx, ty + 3.0 * sc, tz);
      dPine.rotation.set(0, ang, 0);
      dPine.scale.setScalar(sc);
      dPine.updateMatrix();
      trunks.setMatrixAt(i, dPine.matrix);

      dPine.position.set(tx, ty + 9.2 * sc, tz);
      dPine.updateMatrix();
      crowns.setMatrixAt(i, dPine.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    g.add(trunks, crowns);
    disposables.push(trunkGeo, coneGeo);
    chunks.push(chunk);
  }

  // D. Port Verano Extended Container Watchtower & Quay Gantry (530, 415)
  {
    const chunk = createChunkPair(root, 'port_verano_ext', 'Port Verano Control Quay', 530, 415, 1400, 0x4b5563, 48, 18, 28, 0, disposables);
    const g = chunk.detailGroup;
    const dockPier = new THREE.Mesh(new THREE.BoxGeometry(52, 1.2, 22), concretePierMat);
    dockPier.position.set(530, 0.25, 422);
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(7.5, 18, 7.5), bunkerConcreteMat);
    towerBase.position.set(516, 9.0, 418);
    const towerCab = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.2, 10.5), towerGlassMat);
    towerCab.position.set(516, 19.6, 418);
    const gantry = new THREE.Mesh(new THREE.BoxGeometry(24, 1.8, 3.2), bridgeSteelMat);
    gantry.position.set(542, 15.5, 424);
    g.add(dockPier, towerBase, towerCab, gantry);
    addBoxCollider(colliders, 516, 418, 8, 21, 8, 0);
    chunks.push(chunk);
  }

  // E. Outer Island Settlements (Lighthouse Cay Dock, Obsidian Isle Bandit Camp, Palm Atoll Cabanas, Fort Bastion Radar Bunker)
  {
    // Lighthouse Cay Wooden Dock & Keeper Cottage (-2200, 5200)
    const lhIsl = OUTER_ISLANDS.find((i) => i.id === 'lighthouse_cay');
    if (lhIsl) {
      const ly = Math.max(0.4, sampleTerrainHeight(lhIsl.x, lhIsl.z));
      const ch = createChunkPair(root, 'lighthouse_cay', 'Lighthouse Cay Dock', lhIsl.x, lhIsl.z, 2200, 0xe2e8f0, 40, 20, 40, ly, disposables);
      const cottage = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2, 10), lhWhiteMat);
      cottage.position.set(lhIsl.x + 18, ly + 2.6, lhIsl.z + 10);
      const cRoof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 4.2, 4), lhStripeMat);
      cRoof.position.set(lhIsl.x + 18, ly + 7.2, lhIsl.z + 10);
      cRoof.rotation.y = Math.PI / 4;
      const dock = new THREE.Mesh(new THREE.BoxGeometry(46, 0.8, 8.5), woodMat);
      dock.position.set(lhIsl.x + lhIsl.radiusX * 0.88, 0.75, lhIsl.z);
      ch.detailGroup.add(cottage, cRoof, dock);
      addBoxCollider(colliders, lhIsl.x + 18, lhIsl.z + 10, 14, 6, 10, ly);
      chunks.push(ch);
    }

    // Obsidian Isle Bandit Camp (4900, 4800)
    const obs = OUTER_ISLANDS.find((i) => i.id === 'obsidian_isle');
    if (obs) {
      const oy = Math.max(1.0, sampleTerrainHeight(obs.x + 120, obs.z - 80));
      const ch = createChunkPair(root, 'obsidian_camp', 'Obsidian Bandit Camp', obs.x + 120, obs.z - 80, 2200, 0x5c4738, 52, 14, 48, oy, disposables);
      const wtBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 11, 4.6), timberMat);
      wtBase.position.set(obs.x + 120, oy + 5.5, obs.z - 80);
      const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 3.0, 4), roofTrimMat);
      wtRoof.position.set(obs.x + 120, oy + 12.5, obs.z - 80);
      wtRoof.rotation.y = Math.PI / 4;
      ch.detailGroup.add(wtBase, wtRoof);
      addBoxCollider(colliders, obs.x + 120, obs.z - 80, 4.8, 12, 4.8, oy);
      for (const [dx, dz] of [[-18, 12], [16, 14], [-10, -20]]) {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(4.8, 3.8, 4), canvasTentMat);
        tent.position.set(obs.x + 120 + dx, oy + 1.9, obs.z - 80 + dz);
        ch.detailGroup.add(tent);
      }
      const fire = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), neonRedMat);
      fire.position.set(obs.x + 120, oy + 0.8, obs.z - 66);
      ch.detailGroup.add(fire);
      chunks.push(ch);
    }

    // Palm Atoll Cabana Dock (-4600, 2600)
    const palm = OUTER_ISLANDS.find((i) => i.id === 'palm_atoll');
    if (palm) {
      const py = Math.max(0.5, sampleTerrainHeight(palm.x, palm.z));
      const ch = createChunkPair(root, 'palm_atoll', 'Palm Atoll Cabanas', palm.x, palm.z, 2100, 0xcab084, 52, 8, 38, py, disposables);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(44, 0.7, 7.5), woodMat);
      pier.position.set(palm.x + palm.radiusX * 0.86, 0.7, palm.z);
      ch.detailGroup.add(pier);
      for (let i = -1; i <= 1; i++) {
        const hut = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 3.6, 6), timberMat);
        hut.position.set(palm.x + i * 16, py + 1.8, palm.z + 18);
        const thatch = new THREE.Mesh(new THREE.ConeGeometry(5.2, 3.2, 6), canvasTentMat);
        thatch.position.set(palm.x + i * 16, py + 5.1, palm.z + 18);
        ch.detailGroup.add(hut, thatch);
      }
      chunks.push(ch);
    }

    // Fort Bastion Military Radar Bunker (1900, -6800)
    const fort = OUTER_ISLANDS.find((i) => i.id === 'fort_bastion');
    if (fort) {
      const fy = Math.max(1.5, sampleTerrainHeight(fort.x, fort.z));
      const ch = createChunkPair(root, 'fort_bastion', 'Fort Bastion Radar', fort.x, fort.z, 2300, 0x6b7280, 56, 18, 42, fy, disposables);
      const bunker = new THREE.Mesh(new THREE.BoxGeometry(28, 7.5, 22), bunkerConcreteMat);
      bunker.position.set(fort.x, fy + 3.75, fort.z);
      const mastB = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 11, 8), steelTowerMat);
      mastB.position.set(fort.x, fy + 13, fort.z);
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 1.4, 2.2, 16), lhWhiteMat);
      dish.position.set(fort.x, fy + 18.8, fort.z);
      dish.rotation.x = 0.72;
      const fortBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), neonRedMat);
      fortBeacon.position.set(fort.x + 12, fy + 8.5, fort.z - 9);
      ch.detailGroup.add(bunker, mastB, dish, fortBeacon);
      addBoxCollider(colliders, fort.x, fort.z, 28, 8, 22, fy);
      chunks.push(ch);
    }
  }

  void WORLD_HALF_EXTENT;
  return { waterMaterials, chunks };
}
