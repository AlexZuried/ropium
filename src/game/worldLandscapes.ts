import * as THREE from 'three';
import type { BuildingCollider } from './city';
import { cloneStaticGlb, GLB_LANDMARKS, GLB_MODELS } from './glbLoader';
import {
  createBeachSandTextures,
  createConcreteTextures,
  createCorrugatedBumpTexture,
  createCountrysideTextures,
  createMountainRockTextures,
  createRunwayTexture,
  createTimberDeckTexture,
  createWaterTextures,
  tileFbm,
} from './textures';
import {
  AIRPORT_SPEC,
  DEL_VERANO_PIER,
  KRONOS_TUNNEL,
  MIRROR_LAKE,
  MOUNTAIN_PEAKS,
  RING_HIGHWAY_EAST_X,
  RING_HIGHWAY_NORTH_Z,
  RING_HIGHWAY_SOUTH_Z,
  RING_HIGHWAY_WEST_X,
  RIVER_BRIDGES,
  VERANO_RIVER_WIDTH,
  VERANO_RIVER_X,
  WORLD_HALF_EXTENT,
} from './worldMapData';

type AssetTracker = (stage: string, promise: Promise<unknown>) => void;

export interface LandscapeBuildContext {
  root: THREE.Group;
  colliders: BuildingCollider[];
  disposables: Array<{ dispose: () => void }>;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  isCancelled: () => boolean;
  trackAssetLoad: AssetTracker;
  roadMat: THREE.MeshStandardMaterial;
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

/**
 * Evaluates the sculpted Sierra Kronos & Bay County mountain heightfield at world (wx, wz).
 * Cleanly carves down to road grade along North Sierra Freeway (Z = -448), Mirror Lake,
 * Verano River, and the urban boundary (Z > -365) while lifting dramatic ridged alpine peaks
 * and forming natural rock overburden directly over the Kronos Mountain Tunnel.
 */
function sampleMountainHeight(wx: number, wz: number): number {
  if (wz > -355) return 0;

  let h = 0;
  for (const peak of MOUNTAIN_PEAKS) {
    const dx = (wx - peak.x) / (peak.radiusX * 1.18);
    const dz = (wz - peak.z) / (peak.radiusZ * 1.18);
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.35) {
      const falloff = Math.max(0, 1 - r2 / 1.35);
      const smooth = falloff * falloff * (3 - 2 * falloff);
      // Multi-octave ridged noise for sharp alpine crests and rocky gullies
      const u = (wx + 800) / 1600;
      const v = (wz + 800) / 1600;
      const n1 = 1 - Math.abs(tileFbm(u, v, 8, 4, 73) * 2 - 1);
      const n2 = tileFbm(u * 2.1, v * 2.1, 16, 3, 199);
      const ridge = 0.62 + n1 * 0.44 + (n2 - 0.5) * 0.24;
      h = Math.max(h, peak.height * smooth * ridge);
    }
  }

  // Rolling Bay County foothills outside the main peaks
  if (wz < -370 && Math.abs(wx) < 570) {
    const northFade = Math.min(1, (-370 - wz) / 90);
    const edgeFade = Math.max(0, 1 - Math.max(0, (Math.abs(wx) - 470) / 120));
    const hillNoise = tileFbm((wx + 720) / 1440, (wz + 720) / 1440, 6, 3, 313);
    const foothills = Math.max(0, hillNoise - 0.44) * 32 * northFade * edgeFade;
    h = Math.max(h, foothills);
  }

  // Carve flat basin around Mirror Lake
  const ldx = (wx - MIRROR_LAKE.x) / (MIRROR_LAKE.radiusX + 46);
  const ldz = (wz - MIRROR_LAKE.z) / (MIRROR_LAKE.radiusZ + 42);
  const lakeR = Math.hypot(ldx, ldz);
  if (lakeR < 1.0) {
    const blend = Math.max(0, (lakeR - 0.62) / 0.38);
    h *= blend * blend;
  }

  // Carve flat river gorge along Verano River (X = 348)
  const riverDist = Math.abs(wx - VERANO_RIVER_X);
  if (riverDist < 62) {
    const blend = Math.max(0, (riverDist - 34) / 28);
    h *= blend * blend;
  }

  // Carve North Sierra Freeway (Z = -448) EXCEPT inside Kronos Mountain Tunnel (X in [-335, -185])
  const inTunnelX = wx > KRONOS_TUNNEL.startX + 10 && wx < KRONOS_TUNNEL.endX - 10;
  const hwyDist = Math.abs(wz - RING_HIGHWAY_NORTH_Z);
  if (!inTunnelX && hwyDist < 34) {
    const blend = Math.max(0, (hwyDist - 18) / 16);
    h *= blend * blend;
  }
  // Gently shape overburden ridge cleanly above the Kronos Tunnel arch (clear of portal ends)
  if (inTunnelX && hwyDist < 24) {
    const tEdge = Math.min(
      (wx - (KRONOS_TUNNEL.startX + 10)) / 24,
      (KRONOS_TUNNEL.endX - 10 - wx) / 24,
      1
    );
    const archSpan = Math.max(0, 1 - hwyDist / 24);
    const minOverburden = KRONOS_TUNNEL.height + 4.5 + archSpan * 24 * tEdge;
    h = Math.max(h, minOverburden);
  }

  // Smoothly taper down to Y=0 near Z = -355 so it blends seamlessly with Oakwood/Vinecrest
  if (wz > -395) {
    const t = Math.max(0, (-355 - wz) / 40);
    h *= t * t * (3 - 2 * t);
  }

  return h;
}

/**
 * Builds the realistic GTA-style macro-geography around San Verano & Bay County:
 * - Wave-textured PBR Pacific Ocean, coastal surf foam, Verano River & Mirror Lake
 * - Textured Countryside chaparral, Golden Palm Beach sand, weathered Industrial/Port concrete
 * - Sculpted vertex-displaced FBM Sierra Kronos mountain range with slope-based rock/grass/snow shading
 * - Vaulted horseshoe-arched Kronos Mountain Tunnel with ribbed concrete portals & hazard chevrons
 * - 5 River Bridges including parabolic catenary Central Bay Suspension Bridge with river piers
 * - San Verano International Airport with rubber-skidded 1024px Runway 09L/27R, Terminal & ATC Tower
 * - Port Verano corrugated maritime shipping containers & trussed harbor gantry cranes
 */
export function buildGrandGtaLandscape(ctx: LandscapeBuildContext) {
  const {
    root,
    colliders,
    disposables,
    isSoftwareGl,
    maxAnisotropy,
    isCancelled,
    trackAssetLoad,
    roadMat,
  } = ctx;

  // ── 1. REALISTIC PBR PACIFIC OCEAN & COASTAL SURF ──────────────────────────
  const oceanTex = createWaterTextures(maxAnisotropy, 34, 34, [11, 43, 72]);
  const oceanGeo = new THREE.PlaneGeometry(3400, 3400);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: oceanTex.map,
    bumpMap: oceanTex.bumpMap,
    bumpScale: 0.55,
    roughness: 0.18,
    metalness: 0.42,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.35;
  root.add(ocean);

  const shallowTex = createWaterTextures(maxAnisotropy, 4, 24, [24, 96, 128]);
  const shallowMat = new THREE.MeshStandardMaterial({
    map: shallowTex.map,
    bumpMap: shallowTex.bumpMap,
    bumpScale: 0.35,
    roughness: 0.22,
    metalness: 0.32,
  });
  const westShallowGeo = new THREE.PlaneGeometry(98, 1180);
  const westShallow = new THREE.Mesh(westShallowGeo, shallowMat);
  westShallow.rotation.x = -Math.PI / 2;
  westShallow.position.set(-596, -0.24, -40);
  root.add(westShallow);

  // Subtle white coastal surf line breaking along Golden Palm Beach
  const surfMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.75,
    metalness: 0.05,
    transparent: true,
    opacity: 0.52,
  });
  const surfGeo = new THREE.PlaneGeometry(8.5, 560);
  const surfStrip = new THREE.Mesh(surfGeo, surfMat);
  surfStrip.rotation.x = -Math.PI / 2;
  surfStrip.position.set(-572, -0.08, 125);
  root.add(surfStrip);
  disposables.push(
    oceanTex.map,
    oceanTex.bumpMap,
    oceanGeo,
    oceanMat,
    shallowTex.map,
    shallowTex.bumpMap,
    shallowMat,
    westShallowGeo,
    surfMat,
    surfGeo
  );

  // ── 2. REALISTIC PBR TEXTURED BIOME TERRAINS ───────────────────────────────
  const countryTex = createCountrysideTextures(maxAnisotropy, 28, 9, false);
  const hillsTex = createCountrysideTextures(maxAnisotropy, 18, 6, true);
  const industrialTex = createConcreteTextures(maxAnisotropy, 8, 32, 82);
  const airportTex = createConcreteTextures(maxAnisotropy, 24, 8, 74);
  const sandTex = createBeachSandTextures(maxAnisotropy, 5, 22);

  const countryMat = new THREE.MeshStandardMaterial({
    map: countryTex.map,
    bumpMap: countryTex.bumpMap,
    bumpScale: 0.35,
    roughness: 0.94,
    metalness: 0.02,
  });
  const hillsMat = new THREE.MeshStandardMaterial({
    map: hillsTex.map,
    bumpMap: hillsTex.bumpMap,
    bumpScale: 0.28,
    roughness: 0.92,
    metalness: 0.02,
  });
  const industrialGroundMat = new THREE.MeshStandardMaterial({
    map: industrialTex.map,
    bumpMap: industrialTex.bumpMap,
    bumpScale: 0.22,
    roughness: 0.88,
    metalness: 0.06,
  });
  const airportGroundMat = new THREE.MeshStandardMaterial({
    map: airportTex.map,
    bumpMap: airportTex.bumpMap,
    bumpScale: 0.2,
    roughness: 0.85,
    metalness: 0.06,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex.map,
    bumpMap: sandTex.bumpMap,
    bumpScale: 0.32,
    roughness: 0.93,
    metalness: 0.02,
  });
  disposables.push(
    countryTex.map,
    countryTex.bumpMap,
    hillsTex.map,
    hillsTex.bumpMap,
    industrialTex.map,
    industrialTex.bumpMap,
    airportTex.map,
    airportTex.bumpMap,
    sandTex.map,
    sandTex.bumpMap,
    countryMat,
    hillsMat,
    industrialGroundMat,
    airportGroundMat,
    sandMat
  );

  // Northern Bay County Countryside landmass (Z in [-700, -355])
  const northCountryGeo = new THREE.PlaneGeometry(1260, 360);
  const northCountry = new THREE.Mesh(northCountryGeo, countryMat);
  northCountry.rotation.x = -Math.PI / 2;
  northCountry.position.set(0, -0.02, -525);
  northCountry.receiveShadow = !isSoftwareGl;
  root.add(northCountry);

  // Vinecrest & Oakwood residential parkland base (Z in [-375, -155])
  const northSuburbGeo = new THREE.PlaneGeometry(760, 230);
  const northSuburb = new THREE.Mesh(northSuburbGeo, hillsMat);
  northSuburb.rotation.x = -Math.PI / 2;
  northSuburb.position.set(-70, -0.015, -265);
  northSuburb.receiveShadow = !isSoftwareGl;
  root.add(northSuburb);

  // Eastside Industrial & Port Verano concrete peninsula (X in [378, 602], Z in [-380, 540])
  const eastIslandGeo = new THREE.PlaneGeometry(224, 920);
  const eastIsland = new THREE.Mesh(eastIslandGeo, industrialGroundMat);
  eastIsland.rotation.x = -Math.PI / 2;
  eastIsland.position.set(490, -0.01, 80);
  eastIsland.receiveShadow = !isSoftwareGl;
  root.add(eastIsland);

  // San Verano International Airport concrete peninsula (X in [-400, 315], Z in [355, 575])
  const airportPadGeo = new THREE.PlaneGeometry(715, 220);
  const airportPad = new THREE.Mesh(airportPadGeo, airportGroundMat);
  airportPad.rotation.x = -Math.PI / 2;
  airportPad.position.set(-42, -0.01, 465);
  airportPad.receiveShadow = !isSoftwareGl;
  root.add(airportPad);

  // Golden Palm Beach sand shore (X in [-570, -455], Z in [-155, 405])
  const beachGeo = new THREE.PlaneGeometry(118, 560);
  const beach = new THREE.Mesh(beachGeo, sandMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-514, 0.01, 125);
  beach.receiveShadow = !isSoftwareGl;
  root.add(beach);

  // Concrete coastal seawall retaining edge along the beach promenade
  const seawallGeo = new THREE.BoxGeometry(2.2, 0.65, 560);
  const seawall = new THREE.Mesh(seawallGeo, industrialGroundMat);
  seawall.position.set(-456, 0.25, 125);
  root.add(seawall);

  disposables.push(
    northCountryGeo,
    northSuburbGeo,
    eastIslandGeo,
    airportPadGeo,
    beachGeo,
    seawallGeo
  );

  // ── 3. WEATHERED TIMBER DEL VERANO PIER, PILINGS & BEACHFRONT PALMS ────────
  const timberTex = createTimberDeckTexture(maxAnisotropy);
  const woodMat = new THREE.MeshStandardMaterial({
    map: timberTex,
    roughness: 0.86,
    metalness: 0.04,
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

  // Pier wooden support pilings plunging into the Pacific Ocean
  const pilingGeo = new THREE.CylinderGeometry(0.42, 0.48, 3.6, 8);
  for (let px = DEL_VERANO_PIER.endX + 6; px <= DEL_VERANO_PIER.startX - 4; px += 14) {
    for (const pzOff of [-DEL_VERANO_PIER.width * 0.42, 0, DEL_VERANO_PIER.width * 0.42]) {
      const piling = new THREE.Mesh(pilingGeo, pilingMat);
      piling.position.set(px, -0.7, DEL_VERANO_PIER.z + pzOff);
      root.add(piling);
    }
  }

  const railMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.55, metalness: 0.15 });
  const railGeo = new THREE.BoxGeometry(pierLen, 0.22, 0.26);
  for (const ry of [1.45, 1.95]) {
    const railN = new THREE.Mesh(railGeo, railMat);
    railN.position.set(pierMidX, ry, DEL_VERANO_PIER.z - DEL_VERANO_PIER.width / 2 + 0.35);
    const railS = new THREE.Mesh(railGeo, railMat);
    railS.position.set(pierMidX, ry, DEL_VERANO_PIER.z + DEL_VERANO_PIER.width / 2 - 0.35);
    root.add(railN, railS);
  }
  disposables.push(timberTex, woodMat, pilingMat, pierDeckGeo, pilingGeo, railMat, railGeo);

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

  // ── 4. VERANO RIVER & ALPINE MIRROR LAKE (PBR WAVE TEXTURES) ───────────────
  const riverTex = createWaterTextures(maxAnisotropy, 3, 28, [18, 72, 102]);
  const riverMat = new THREE.MeshStandardMaterial({
    map: riverTex.map,
    bumpMap: riverTex.bumpMap,
    bumpScale: 0.38,
    roughness: 0.16,
    metalness: 0.38,
  });
  const riverGeo = new THREE.PlaneGeometry(VERANO_RIVER_WIDTH, 1080);
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(VERANO_RIVER_X, 0.02, 50);
  root.add(riverMesh);

  // Concrete embankment walls framing Verano River channel
  const bankGeo = new THREE.BoxGeometry(2.6, 0.8, 1040);
  const bankW = new THREE.Mesh(bankGeo, industrialGroundMat);
  bankW.position.set(VERANO_RIVER_X - VERANO_RIVER_WIDTH / 2 - 1.2, 0.25, 50);
  const bankE = new THREE.Mesh(bankGeo, industrialGroundMat);
  bankE.position.set(VERANO_RIVER_X + VERANO_RIVER_WIDTH / 2 + 1.2, 0.25, 50);
  root.add(bankW, bankE);

  // Upper river tributary feeding from Mirror Lake to Verano River
  const tribGeo = new THREE.PlaneGeometry(315, 36);
  const tribMesh = new THREE.Mesh(tribGeo, riverMat);
  tribMesh.rotation.x = -Math.PI / 2;
  tribMesh.rotation.z = -0.18;
  tribMesh.position.set(195, 0.02, -482);
  root.add(tribMesh);

  // Mirror Lake
  const lakeGeo = new THREE.CircleGeometry(1, 44);
  const lakeMesh = new THREE.Mesh(lakeGeo, riverMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.scale.set(MIRROR_LAKE.radiusX, MIRROR_LAKE.radiusZ, 1);
  lakeMesh.position.set(MIRROR_LAKE.x, 0.03, MIRROR_LAKE.z);
  root.add(lakeMesh);

  // Mirror Lake weathered wooden dock
  const dockGeo = new THREE.BoxGeometry(8, 0.4, 18);
  const dockMesh = new THREE.Mesh(dockGeo, woodMat);
  dockMesh.position.set(MIRROR_LAKE.x, 0.25, MIRROR_LAKE.z + MIRROR_LAKE.radiusZ - 4);
  root.add(dockMesh);

  // Lakeside & countryside oak forest groves
  const forestSpots: Array<[number, number]> = [
    [-165, -495], [-140, -560], [-55, -590], [45, -580], [95, -525],
    [140, -405], [-15, -415], [-210, -405], [270, -410], [310, -525],
    [-330, -405], [410, -410], [520, -420], [-485, -415],
  ];
  forestSpots.forEach(([tx, tz], idx) => {
    trackAssetLoad(
      'MAP // PLANTING BAY COUNTY FORESTS',
      cloneStaticGlb(GLB_MODELS.maps.parkTrees, !isSoftwareGl, false)
        .then((tree) => {
          if (isCancelled()) return;
          tree.position.set(tx, 0.0, tz);
          tree.rotation.y = idx * 1.1;
          root.add(tree);
        })
        .catch(() => {})
    );
  });
  disposables.push(riverTex.map, riverTex.bumpMap, riverMat, riverGeo, bankGeo, tribGeo, lakeGeo, dockGeo);

  // ── 5. INTERSTATE I-95 RING FREEWAY & CROSS-RIVER HIGHWAYS ─────────────────
  const hwyStripeMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.65,
    metalness: 0.05,
  });
  disposables.push(hwyStripeMat);

  const addHighwaySegment = (x1: number, z1: number, x2: number, z2: number, width = 24, y = 0.05) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const geo = new THREE.PlaneGeometry(width, len);
    const mesh = new THREE.Mesh(geo, roadMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(dx, dz);
    mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);

    // Subtle double interstate median line
    const lineGeo = new THREE.PlaneGeometry(0.75, len);
    const line = new THREE.Mesh(lineGeo, hwyStripeMat);
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.atan2(dx, dz);
    line.position.set((x1 + x2) / 2, y + 0.015, (z1 + z2) / 2);
    root.add(line);
    disposables.push(geo, lineGeo);
  };

  // I-95 Ring Freeway (West, North, East, South Airport Expressway)
  addHighwaySegment(RING_HIGHWAY_WEST_X, -448, RING_HIGHWAY_WEST_X, 352, 24, 0.055);
  addHighwaySegment(RING_HIGHWAY_EAST_X, -448, RING_HIGHWAY_EAST_X, 460, 24, 0.055);
  addHighwaySegment(-448, RING_HIGHWAY_NORTH_Z, 448, RING_HIGHWAY_NORTH_Z, 24, 0.06);
  addHighwaySegment(-448, RING_HIGHWAY_SOUTH_Z, 448, RING_HIGHWAY_SOUTH_Z, 24, 0.06);

  // Crosstown I-10 (Z=0) extended all the way to Golden Palm Beach & Eastside Industrial
  addHighwaySegment(-448, 0, 560, 0, 22, 0.058);
  // Verano Pkwy US-1 (X=0) extended north to Mirror Lake & south to Airport Terminal
  addHighwaySegment(0, -448, 0, 390, 22, 0.058);
  // East-West bridge connectors at Z=-256 and Z=256 across the river to Portside Expressway
  addHighwaySegment(256, -256, 560, -256, 20, 0.052);
  addHighwaySegment(256, 256, 560, 256, 20, 0.052);
  // Extra Eastside Industrial & Port avenues
  addHighwaySegment(544, -320, 544, 460, 18, 0.048);
  addHighwaySegment(448, -128, 560, -128, 18, 0.048);
  addHighwaySegment(448, 128, 560, 128, 18, 0.048);

  // ── 6. FIVE VERANO RIVER BRIDGES (Catenary Suspension + Truss Arch) ────────
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xa63a28, // Authentic Golden-Gate International Orange (desaturated, realistic)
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
  const concretePierTex = createConcreteTextures(maxAnisotropy, 4, 2, 102);
  const concretePierMat = new THREE.MeshStandardMaterial({
    map: concretePierTex.map,
    bumpMap: concretePierTex.bumpMap,
    bumpScale: 0.25,
    roughness: 0.86,
    metalness: 0.08,
  });
  disposables.push(
    bridgeSteelMat,
    archSteelMat,
    cableMat,
    concretePierTex.map,
    concretePierTex.bumpMap,
    concretePierMat
  );

  for (const br of RIVER_BRIDGES) {
    const deckGeo = new THREE.BoxGeometry(br.length, 0.9, br.width + 2.6);
    const deck = new THREE.Mesh(deckGeo, concretePierMat);
    deck.position.set(br.x, -0.3, br.z);
    root.add(deck);

    // Concrete support piers descending into Verano River
    const pierFootGeo = new THREE.BoxGeometry(4.2, 6.0, br.width + 3.2);
    for (const pxOff of [-22, 22]) {
      const foot = new THREE.Mesh(pierFootGeo, concretePierMat);
      foot.position.set(br.x + pxOff, -3.2, br.z);
      root.add(foot);
    }

    // Side concrete jersey barriers & steel handrails
    const guardGeo = new THREE.BoxGeometry(br.length, 1.15, 0.75);
    const gN = new THREE.Mesh(guardGeo, concretePierMat);
    gN.position.set(br.x, 0.62, br.z - br.width / 2 - 0.65);
    const gS = new THREE.Mesh(guardGeo, concretePierMat);
    gS.position.set(br.x, 0.62, br.z + br.width / 2 + 0.65);
    root.add(gN, gS);
    disposables.push(deckGeo, pierFootGeo, guardGeo);

    if (br.style === 'suspension') {
      // Flagship Central Bay Suspension Bridge: Twin 35m Steel Pylons + True Parabolic Catenary Cables + Vertical Hangers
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

      // True parabolic catenary suspension cables + vertical suspender cables on both sides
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

        // Vertical steel suspender cables dropping from main catenary to bridge deck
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
      // Twin Steel Arch Ribs + Vertical Tie Hangers spanning Verano River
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

  // ── 7. SCULPTED RIDGED-FBM SIERRA KRONOS MOUNTAIN RANGE (ZERO CONES!) ──────
  const rockTex = createMountainRockTextures(maxAnisotropy, 24, 12);
  const mountainMat = new THREE.MeshStandardMaterial({
    map: rockTex.map,
    bumpMap: rockTex.bumpMap,
    bumpScale: 1.5,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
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
    const wy = sampleMountainHeight(wx, wz);
    posAttr.setY(i, wy > 0.2 ? wy : -0.35);
  }
  mountainGeo.computeVertexNormals();

  // Compute realistic elevation + slope-based vertex colors (meadow -> chaparral -> granite cliffs -> alpine snow)
  const normAttr = mountainGeo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const colGrass = new THREE.Color(0x4a5d3b);
  const colScrub = new THREE.Color(0x5b6149);
  const colCliff = new THREE.Color(0x65625a);
  const colGranite = new THREE.Color(0x88867f);
  const colSnow = new THREE.Color(0xdce3ea);
  const tmpC = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const ny = normAttr.getY(i);
    const slope = 1 - Math.max(0, Math.min(1, ny)); // 0 = flat, 1 = sheer vertical cliff

    if (y < 18) {
      tmpC.copy(colGrass).lerp(colScrub, Math.min(1, y / 18));
    } else if (y < 68) {
      tmpC.copy(colScrub).lerp(colGranite, (y - 18) / 50);
    } else {
      tmpC.copy(colGranite).lerp(colSnow, Math.min(1, (y - 68) / 48));
    }
    // Exposed sheer cliffs always reveal weathered dark granite rock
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
  disposables.push(rockTex.map, rockTex.bumpMap, mountainMat, mountainGeo);

  // Solid mountain core colliders behind the highway & tunnel so hero/heli cannot clip into peaks
  for (const peak of MOUNTAIN_PEAKS) {
    addBoxCollider(
      colliders,
      peak.x,
      peak.z - 22,
      peak.radiusX * 0.58,
      peak.height * 0.72,
      peak.radiusZ * 0.5
    );
  }

  // ── 8. VAULTED ARCHED KRONOS MOUNTAIN TUNNEL (ExtrudeGeometry Bore) ────────
  const tunLen = KRONOS_TUNNEL.endX - KRONOS_TUNNEL.startX;
  const tunMidX = (KRONOS_TUNNEL.startX + KRONOS_TUNNEL.endX) / 2;
  const tunConcreteTex = createConcreteTextures(maxAnisotropy, 6, 3, 96);
  const tunConcreteMat = new THREE.MeshStandardMaterial({
    map: tunConcreteTex.map,
    bumpMap: tunConcreteTex.bumpMap,
    bumpScale: 0.28,
    roughness: 0.88,
    metalness: 0.08,
  });
  const tunInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x262c34,
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const tunLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.5,
  });

  // Horseshoe arched concrete shell (extruded along X)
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
  // Rotate so extrusion axis runs along +X from startX to endX
  tunnelArchGeo.rotateY(Math.PI / 2);
  const tunnelArch = new THREE.Mesh(tunnelArchGeo, tunInteriorMat);
  tunnelArch.position.set(KRONOS_TUNNEL.startX, 0, KRONOS_TUNNEL.z);
  root.add(tunnelArch);

  // Reinforced concrete tunnel portals + wing walls + clearance hazard beam at both ends
  const portalWallGeo = new THREE.BoxGeometry(3.4, KRONOS_TUNNEL.height + 7.5, 4.2);
  const portalHeaderGeo = new THREE.BoxGeometry(3.8, 4.6, KRONOS_TUNNEL.width + 11);
  const hazardStripGeo = new THREE.BoxGeometry(4.0, 0.75, KRONOS_TUNNEL.width + 3);
  const lampStripGeo = new THREE.BoxGeometry(5.5, 0.35, 1.4);

  for (const px of [KRONOS_TUNNEL.startX, KRONOS_TUNNEL.endX]) {
    const header = new THREE.Mesh(portalHeaderGeo, tunConcreteMat);
    header.position.set(px, KRONOS_TUNNEL.height + 5.8, KRONOS_TUNNEL.z);
    const haz = new THREE.Mesh(hazardStripGeo, hazardMat);
    haz.position.set(px, KRONOS_TUNNEL.height + 3.4, KRONOS_TUNNEL.z);
    const wingN = new THREE.Mesh(portalWallGeo, tunConcreteMat);
    wingN.position.set(px, (KRONOS_TUNNEL.height + 7.5) * 0.5, KRONOS_TUNNEL.z - halfW - 2.2);
    const wingS = new THREE.Mesh(portalWallGeo, tunConcreteMat);
    wingS.position.set(px, (KRONOS_TUNNEL.height + 7.5) * 0.5, KRONOS_TUNNEL.z + halfW + 2.2);
    root.add(header, haz, wingN, wingS);
  }
  for (let lx = KRONOS_TUNNEL.startX + 18; lx <= KRONOS_TUNNEL.endX - 18; lx += 24) {
    const lamp = new THREE.Mesh(lampStripGeo, tunLightMat);
    lamp.position.set(lx, wallH + archR - 0.65, KRONOS_TUNNEL.z);
    root.add(lamp);
  }

  // Solid side walls for tunnel (interior roadway stays completely open & drivable!)
  addBoxCollider(colliders, tunMidX, KRONOS_TUNNEL.z - halfW - 1.2, tunLen, KRONOS_TUNNEL.height + 14, 2.6);
  addBoxCollider(colliders, tunMidX, KRONOS_TUNNEL.z + halfW + 1.2, tunLen, KRONOS_TUNNEL.height + 14, 2.6);
  disposables.push(
    tunConcreteTex.map,
    tunConcreteTex.bumpMap,
    tunConcreteMat,
    tunInteriorMat,
    tunLightMat,
    hazardMat,
    tunnelArchGeo,
    portalWallGeo,
    portalHeaderGeo,
    hazardStripGeo,
    lampStripGeo
  );

  // ── 9. SAN VERANO INTERNATIONAL AIRPORT (Weathered Runway 09L/27R) ─────────
  const runwayLen = AIRPORT_SPEC.runwayMaxX - AIRPORT_SPEC.runwayMinX;
  const runwayMidX = (AIRPORT_SPEC.runwayMinX + AIRPORT_SPEC.runwayMaxX) / 2;
  const runwayTex = createRunwayTexture(maxAnisotropy);
  const runwayMat = new THREE.MeshStandardMaterial({
    map: runwayTex,
    roughness: 0.82,
    metalness: 0.05,
  });
  const taxiMat = new THREE.MeshStandardMaterial({
    map: airportTex.map,
    color: 0x4b5563,
    roughness: 0.84,
  });
  const taxiYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
  const runwayLightMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 1.6,
  });
  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: 0x26465c,
    roughness: 0.1,
    metalness: 0.88,
  });
  disposables.push(runwayTex, runwayMat, taxiMat, taxiYellowMat, runwayLightMat, towerGlassMat);

  // Main Weathered Runway 09L/27R with rubber touchdown skid marks
  const runwayGeo = new THREE.PlaneGeometry(runwayLen, AIRPORT_SPEC.runwayWidth);
  const runway = new THREE.Mesh(runwayGeo, runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(runwayMidX, 0.045, AIRPORT_SPEC.runwayZ);
  runway.receiveShadow = !isSoftwareGl;
  root.add(runway);

  // Parallel Taxiway + Yellow Centerline
  const taxiGeo = new THREE.PlaneGeometry(runwayLen - 40, 16);
  const taxiway = new THREE.Mesh(taxiGeo, taxiMat);
  taxiway.rotation.x = -Math.PI / 2;
  taxiway.position.set(runwayMidX, 0.035, AIRPORT_SPEC.taxiwayZ);
  root.add(taxiway);

  const taxiLineGeo = new THREE.PlaneGeometry(runwayLen - 52, 0.65);
  const taxiLine = new THREE.Mesh(taxiLineGeo, taxiYellowMat);
  taxiLine.rotation.x = -Math.PI / 2;
  taxiLine.position.set(runwayMidX, 0.05, AIRPORT_SPEC.taxiwayZ);
  root.add(taxiLine);

  // Runway edge beacon lights
  const edgeBulbGeo = new THREE.BoxGeometry(0.75, 0.45, 0.75);
  for (let rx = AIRPORT_SPEC.runwayMinX; rx <= AIRPORT_SPEC.runwayMaxX; rx += 55) {
    for (const sz of [-AIRPORT_SPEC.runwayWidth / 2 - 1.5, AIRPORT_SPEC.runwayWidth / 2 + 1.5]) {
      const b = new THREE.Mesh(edgeBulbGeo, runwayLightMat);
      b.position.set(rx, 0.22, AIRPORT_SPEC.runwayZ + sz);
      root.add(b);
    }
  }

  // SVIA Main Passenger Terminal + 3 Steel Hangars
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

  for (const hx of [-185, 38, 215]) {
    const hw = 34, hh = 13, hd = 26;
    addBoxCollider(colliders, hx, 395, hw, hh, hd);
    trackAssetLoad(
      'MAP // BUILDING AIRPORT HANGARS',
      cloneStaticGlb('/assets/models/maps/warehouse.glb', !isSoftwareGl, !isSoftwareGl)
        .then((hangar) => {
          if (isCancelled()) return;
          hangar.position.set(hx, 0.04, 395);
          hangar.scale.set(hw / 1.909, hh / 0.8144, hd / 1.4019);
          root.add(hangar);
        })
        .catch(() => {})
    );
  }

  // Realistic Octagonal Concrete & Reflective Glass ATC Control Tower + Radar Dome
  const atcShaftGeo = new THREE.CylinderGeometry(3.2, 4.8, 30, 10);
  const atcCabGeo = new THREE.CylinderGeometry(7.2, 5.2, 5.2, 10);
  const atcRoofGeo = new THREE.CylinderGeometry(7.8, 7.2, 1.3, 10);
  const atcDomeGeo = new THREE.SphereGeometry(2.0, 12, 8);
  const atcShaft = new THREE.Mesh(atcShaftGeo, concretePierMat);
  atcShaft.position.set(AIRPORT_SPEC.towerX, 15, AIRPORT_SPEC.towerZ);
  const atcCab = new THREE.Mesh(atcCabGeo, towerGlassMat);
  atcCab.position.set(AIRPORT_SPEC.towerX, 32.4, AIRPORT_SPEC.towerZ);
  const atcRoof = new THREE.Mesh(atcRoofGeo, concretePierMat);
  atcRoof.position.set(AIRPORT_SPEC.towerX, 35.6, AIRPORT_SPEC.towerZ);
  const atcDome = new THREE.Mesh(atcDomeGeo, railMat);
  atcDome.position.set(AIRPORT_SPEC.towerX, 37.6, AIRPORT_SPEC.towerZ);
  root.add(atcShaft, atcCab, atcRoof, atcDome);
  addBoxCollider(colliders, AIRPORT_SPEC.towerX, AIRPORT_SPEC.towerZ, 10, 38, 10);
  disposables.push(
    runwayGeo,
    taxiGeo,
    taxiLineGeo,
    edgeBulbGeo,
    atcShaftGeo,
    atcCabGeo,
    atcRoofGeo,
    atcDomeGeo
  );

  // ── 10. PORT VERANO CORRUGATED MARITIME CONTAINERS & GANTRY CRANES ─────────
  const corrugatedBump = createCorrugatedBumpTexture(maxAnisotropy);
  // Desaturated realistic maritime freight container colors (rust-red, navy, ochre, slate-green, weathered blue)
  const containerColors = [0x99332b, 0x264b73, 0xa86f28, 0x28594f, 0x3f5e3c];
  const containerMats = containerColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        bumpMap: corrugatedBump,
        bumpScale: 0.16,
        roughness: 0.68,
        metalness: 0.42,
      })
  );
  const containerGeo = new THREE.BoxGeometry(3.2, 3.0, 12.0);
  const craneLegGeo = new THREE.BoxGeometry(1.4, 24, 1.4);
  const craneBraceGeo = new THREE.BoxGeometry(10.5, 1.1, 1.1);
  const craneBoomGeo = new THREE.BoxGeometry(36, 2.2, 3.0);
  const craneCabGeo = new THREE.BoxGeometry(3.6, 2.8, 3.2);
  disposables.push(
    corrugatedBump,
    ...containerMats,
    containerGeo,
    craneLegGeo,
    craneBraceGeo,
    craneBoomGeo,
    craneCabGeo
  );

  let cIdx = 0;
  for (const cx of [502, 514, 526, 548, 560]) {
    for (const cz of [235, 265, 295, 330, 360, 390]) {
      const stack = 1 + ((cIdx * 7) % 3);
      for (let s = 0; s < stack; s++) {
        const box = new THREE.Mesh(containerGeo, containerMats[(cIdx + s) % containerMats.length]);
        box.position.set(cx, 1.5 + s * 3.05, cz);
        box.castShadow = !isSoftwareGl;
        root.add(box);
      }
      addBoxCollider(colliders, cx, cz, 3.4, stack * 3.05, 12.2);
      cIdx++;
    }
  }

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

  // ── 11. EASTSIDE INDUSTRIAL, PORT WAREHOUSES & COUNTRYSIDE LANDMARKS ──────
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
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 505, z: -290, w: 32, h: 14, d: 24 },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 505, z: -155, w: 34, h: 15, d: 26 },
    { url: '/assets/models/maps/gas_station.glb', rawW: 1.9245, rawH: 0.6724, rawD: 1.6715, x: 495, z: -96, w: 26, h: 12, d: 24 },
    { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, x: 495, z: 32, w: 26, h: 12, d: 26, rotY: -Math.PI / 2 },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 505, z: 96, w: 34, h: 14, d: 24 },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 495, z: 185, w: 30, h: 14, d: 24 },
    { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, x: -416, z: 64, w: 22, h: 11, d: 22, rotY: Math.PI / 2 },
    { url: '/assets/models/maps/gas_station.glb', rawW: 1.9245, rawH: 0.6724, rawD: 1.6715, x: 192, z: -412, w: 26, h: 11.5, d: 22 },
    { url: '/assets/models/maps/suburban/building_small_a.glb', rawW: 1.9034, rawH: 1.257, rawD: 1.7982, x: -135, z: -412, w: 18, h: 11, d: 18 },
    { url: '/assets/models/maps/suburban/building_small_a.glb', rawW: 1.9034, rawH: 1.257, rawD: 1.7982, x: 70, z: -412, w: 18, h: 11, d: 18, rotY: Math.PI },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 305, z: -412, w: 24, h: 11, d: 18 },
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

  void WORLD_HALF_EXTENT;
}
