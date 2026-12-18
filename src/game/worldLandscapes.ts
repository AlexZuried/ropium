import * as THREE from 'three';
import type { BuildingCollider } from './city';
import { cloneStaticGlb, GLB_LANDMARKS, GLB_MODELS } from './glbLoader';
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
 * Builds the massive GTA-style macro-geography around San Verano & Bay County:
 * - Pacific Ocean & coastal shallows
 * - Golden Palm Beach & Del Verano Pier
 * - Verano River & alpine Mirror Lake
 * - 5 River Bridges (including flagship Central Bay Suspension Bridge)
 * - Mount Kronos, Eagle Peak & Sierra Ridge + Kronos Mountain Tunnel
 * - Interstate I-95 Ring Freeway & Eastside Industrial / Port Verano Docks
 * - San Verano International Airport (Runway 09L/27R, Terminal, ATC Tower & Hangars)
 * - Bay County Countryside forests, cabins & highway landmarks
 */
export function buildGrandGtaLandscape(ctx: LandscapeBuildContext) {
  const { root, colliders, disposables, isSoftwareGl, isCancelled, trackAssetLoad, roadMat } = ctx;

  // ── 1. PACIFIC OCEAN & COASTAL SHELF ──────────────────────────────────────
  const oceanGeo = new THREE.PlaneGeometry(3400, 3400);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x10436e,
    roughness: 0.22,
    metalness: 0.45,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.35;
  root.add(ocean);

  const shallowMat = new THREE.MeshStandardMaterial({
    color: 0x267ca6,
    roughness: 0.26,
    metalness: 0.35,
  });
  const westShallowGeo = new THREE.PlaneGeometry(95, 1180);
  const westShallow = new THREE.Mesh(westShallowGeo, shallowMat);
  westShallow.rotation.x = -Math.PI / 2;
  westShallow.position.set(-595, -0.24, -40);
  root.add(westShallow);
  disposables.push(oceanGeo, oceanMat, shallowMat, westShallowGeo);

  // ── 2. BIOME LANDMASSES (Countryside, City, Eastside Industrial, Airport) ──
  const countryMat = new THREE.MeshStandardMaterial({
    color: 0x4b6b40,
    roughness: 0.94,
    metalness: 0.02,
  });
  const hillsMat = new THREE.MeshStandardMaterial({
    color: 0x5c774d,
    roughness: 0.92,
    metalness: 0.03,
  });
  const industrialGroundMat = new THREE.MeshStandardMaterial({
    color: 0x2f3742,
    roughness: 0.86,
    metalness: 0.08,
  });
  const airportGroundMat = new THREE.MeshStandardMaterial({
    color: 0x262e39,
    roughness: 0.82,
    metalness: 0.08,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xdcc58f,
    roughness: 0.92,
    metalness: 0.02,
  });
  disposables.push(countryMat, hillsMat, industrialGroundMat, airportGroundMat, sandMat);

  // Northern Bay County Countryside landmass (Z in [-700, -355])
  const northCountryGeo = new THREE.PlaneGeometry(1260, 360);
  const northCountry = new THREE.Mesh(northCountryGeo, countryMat);
  northCountry.rotation.x = -Math.PI / 2;
  northCountry.position.set(0, -0.02, -525);
  northCountry.receiveShadow = !isSoftwareGl;
  root.add(northCountry);

  // Vinecrest & Oakwood green residential base (Z in [-375, -155])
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

  // San Verano International Airport peninsula (X in [-400, 315], Z in [355, 575])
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

  disposables.push(northCountryGeo, northSuburbGeo, eastIslandGeo, airportPadGeo, beachGeo);

  // ── 3. DEL VERANO PIER & BEACHFRONT PALMS ──────────────────────────────────
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8b623f,
    roughness: 0.85,
    metalness: 0.06,
  });
  const pierLen = Math.abs(DEL_VERANO_PIER.endX - DEL_VERANO_PIER.startX);
  const pierMidX = (DEL_VERANO_PIER.startX + DEL_VERANO_PIER.endX) / 2;
  const pierDeckGeo = new THREE.BoxGeometry(pierLen, 0.55, DEL_VERANO_PIER.width);
  const pierDeck = new THREE.Mesh(pierDeckGeo, woodMat);
  pierDeck.position.set(pierMidX, 0.55, DEL_VERANO_PIER.z);
  pierDeck.receiveShadow = !isSoftwareGl;
  root.add(pierDeck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const railGeo = new THREE.BoxGeometry(pierLen, 0.9, 0.35);
  const railN = new THREE.Mesh(railGeo, railMat);
  railN.position.set(pierMidX, 1.2, DEL_VERANO_PIER.z - DEL_VERANO_PIER.width / 2 + 0.3);
  const railS = new THREE.Mesh(railGeo, railMat);
  railS.position.set(pierMidX, 1.2, DEL_VERANO_PIER.z + DEL_VERANO_PIER.width / 2 - 0.3);
  root.add(railN, railS);
  disposables.push(woodMat, pierDeckGeo, railMat, railGeo);

  // Beachfront palm grove
  for (let pz = -120; pz <= 360; pz += 48) {
    const px = -486 + ((Math.abs(pz) % 96) === 0 ? -12 : 8);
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

  // ── 4. VERANO RIVER & MIRROR LAKE ──────────────────────────────────────────
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x1d6c99,
    roughness: 0.18,
    metalness: 0.42,
  });
  const riverGeo = new THREE.PlaneGeometry(VERANO_RIVER_WIDTH, 1080);
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(VERANO_RIVER_X, 0.02, 50);
  root.add(riverMesh);

  // Upper river tributary feeding from Mirror Lake to Verano River
  const tribGeo = new THREE.PlaneGeometry(315, 36);
  const tribMesh = new THREE.Mesh(tribGeo, riverMat);
  tribMesh.rotation.x = -Math.PI / 2;
  tribMesh.rotation.z = -0.18;
  tribMesh.position.set(195, 0.02, -482);
  root.add(tribMesh);

  // Mirror Lake
  const lakeGeo = new THREE.CircleGeometry(1, 36);
  const lakeMesh = new THREE.Mesh(lakeGeo, riverMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.scale.set(MIRROR_LAKE.radiusX, MIRROR_LAKE.radiusZ, 1);
  lakeMesh.position.set(MIRROR_LAKE.x, 0.03, MIRROR_LAKE.z);
  root.add(lakeMesh);

  // Mirror Lake wooden dock
  const dockGeo = new THREE.BoxGeometry(8, 0.4, 18);
  const dockMesh = new THREE.Mesh(dockGeo, woodMat);
  dockMesh.position.set(MIRROR_LAKE.x, 0.22, MIRROR_LAKE.z + MIRROR_LAKE.radiusZ - 4);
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
  disposables.push(riverMat, riverGeo, tribGeo, lakeGeo, dockGeo);

  // ── 5. INTERSTATE I-95 RING FREEWAY & CROSS-RIVER HIGHWAYS ─────────────────
  const hwyMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.72,
    metalness: 0.1,
  });
  const hwyStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });
  disposables.push(hwyMat, hwyStripeMat);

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

    // Golden interstate double centerline accent
    const lineGeo = new THREE.PlaneGeometry(0.9, len);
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

  // ── 6. FIVE VERANO RIVER BRIDGES (Suspension + Arch + Causeway) ────────────
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd94826,
    roughness: 0.42,
    metalness: 0.65,
  });
  const archSteelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.48,
    metalness: 0.68,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.85,
  });
  const concretePierMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.82,
    metalness: 0.12,
  });
  disposables.push(bridgeSteelMat, archSteelMat, cableMat, concretePierMat);

  for (const br of RIVER_BRIDGES) {
    const deckGeo = new THREE.BoxGeometry(br.length, 0.7, br.width + 2);
    const deck = new THREE.Mesh(deckGeo, concretePierMat);
    deck.position.set(br.x, -0.22, br.z);
    root.add(deck);

    // Side guardrails
    const guardGeo = new THREE.BoxGeometry(br.length, 1.35, 0.6);
    const gN = new THREE.Mesh(guardGeo, archSteelMat);
    gN.position.set(br.x, 0.75, br.z - br.width / 2 - 0.5);
    const gS = new THREE.Mesh(guardGeo, archSteelMat);
    gS.position.set(br.x, 0.75, br.z + br.width / 2 + 0.5);
    root.add(gN, gS);
    disposables.push(deckGeo, guardGeo);

    if (br.style === 'suspension') {
      // Flagship Central Bay Suspension Bridge: Twin 34m Golden-Crimson Pylons + Stay Cables
      const pylonGeo = new THREE.BoxGeometry(2.2, 34, 2.2);
      const crossGeo = new THREE.BoxGeometry(1.8, 2.0, br.width + 2.5);
      const cableGeo = new THREE.CylinderGeometry(0.14, 0.14, 34, 6);
      disposables.push(pylonGeo, crossGeo, cableGeo);

      for (const pxOff of [-22, 22]) {
        const px = br.x + pxOff;
        for (const pzOff of [-(br.width / 2 + 0.6), br.width / 2 + 0.6]) {
          const pylon = new THREE.Mesh(pylonGeo, bridgeSteelMat);
          pylon.position.set(px, 16.5, br.z + pzOff);
          pylon.castShadow = !isSoftwareGl;
          root.add(pylon);
          addBoxCollider(colliders, px, br.z + pzOff, 2.4, 34, 2.4);

          // Stay cables fanning down to deck
          for (const sign of [-1, 1]) {
            const c = new THREE.Mesh(cableGeo, cableMat);
            c.position.set(px + sign * 11, 17, br.z + pzOff);
            c.rotation.z = sign * 0.58;
            root.add(c);
          }
        }
        for (const cy of [18, 30]) {
          const beam = new THREE.Mesh(crossGeo, bridgeSteelMat);
          beam.position.set(px, cy, br.z);
          root.add(beam);
        }
      }
    } else if (br.style === 'arch') {
      // Twin Steel Arch Ribs spanning Verano River
      const archGeo = new THREE.TorusGeometry(br.length * 0.42, 0.85, 8, 24, Math.PI);
      disposables.push(archGeo);
      for (const pzOff of [-(br.width / 2 + 0.5), br.width / 2 + 0.5]) {
        const arch = new THREE.Mesh(archGeo, archSteelMat);
        arch.position.set(br.x, 0.5, br.z + pzOff);
        root.add(arch);
      }
    }
  }

  // ── 7. MOUNT KRONOS, EAGLE PEAK & SIERRA RIDGE ─────────────────────────────
  const foothillMat = new THREE.MeshStandardMaterial({
    color: 0x4c6841,
    roughness: 0.94,
    metalness: 0.02,
  });
  const cliffRockMat = new THREE.MeshStandardMaterial({
    color: 0x626962,
    roughness: 0.9,
    metalness: 0.06,
  });
  const summitRockMat = new THREE.MeshStandardMaterial({
    color: 0x9aa09a,
    roughness: 0.85,
    metalness: 0.08,
  });
  disposables.push(foothillMat, cliffRockMat, summitRockMat);

  for (const peak of MOUNTAIN_PEAKS) {
    // 3 stepped natural elevation strata per peak (wide forested base -> rugged rock crag -> granite crest)
    const layers = [
      { rScale: 1.0, hScale: 0.42, yOff: 0, mat: foothillMat, segs: 9 },
      { rScale: 0.66, hScale: 0.72, yOff: peak.height * 0.2, mat: cliffRockMat, segs: 8 },
      { rScale: 0.36, hScale: 0.54, yOff: peak.height * 0.5, mat: summitRockMat, segs: 7 },
    ];
    for (const layer of layers) {
      const coneGeo = new THREE.ConeGeometry(1, peak.height * layer.hScale, layer.segs);
      const mesh = new THREE.Mesh(coneGeo, layer.mat);
      mesh.scale.set(peak.radiusX * layer.rScale, 1, peak.radiusZ * layer.rScale);
      mesh.position.set(peak.x, layer.yOff + (peak.height * layer.hScale) / 2 - 1, peak.z);
      mesh.receiveShadow = !isSoftwareGl;
      root.add(mesh);
      disposables.push(coneGeo);
    }
    // Solid core collider at the heart of the peak (far enough back from the highway & tunnel)
    addBoxCollider(
      colliders,
      peak.x,
      peak.z - 16,
      peak.radiusX * 0.65,
      peak.height * 0.75,
      peak.radiusZ * 0.55
    );
  }

  // ── 8. KRONOS MOUNTAIN TUNNEL (Drivable Vaulted Highway Bore) ──────────────
  const tunLen = KRONOS_TUNNEL.endX - KRONOS_TUNNEL.startX;
  const tunMidX = (KRONOS_TUNNEL.startX + KRONOS_TUNNEL.endX) / 2;
  const tunConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.85,
    metalness: 0.12,
  });
  const tunInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const tunLightMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
  });
  disposables.push(tunConcreteMat, tunInteriorMat, tunLightMat);

  // Tunnel side walls + vaulted concrete roof + rocky mountain overburden shell
  const sideWallGeo = new THREE.BoxGeometry(tunLen, KRONOS_TUNNEL.height, 2.4);
  const wallN = new THREE.Mesh(sideWallGeo, tunConcreteMat);
  wallN.position.set(tunMidX, KRONOS_TUNNEL.height / 2, KRONOS_TUNNEL.z - KRONOS_TUNNEL.width / 2 - 1.2);
  const wallS = new THREE.Mesh(sideWallGeo, tunConcreteMat);
  wallS.position.set(tunMidX, KRONOS_TUNNEL.height / 2, KRONOS_TUNNEL.z + KRONOS_TUNNEL.width / 2 + 1.2);
  const roofGeo = new THREE.BoxGeometry(tunLen, 2.2, KRONOS_TUNNEL.width + 5);
  const roof = new THREE.Mesh(roofGeo, tunInteriorMat);
  roof.position.set(tunMidX, KRONOS_TUNNEL.height + 1.0, KRONOS_TUNNEL.z);
  // Mountain ridge cap over tunnel so it visibly bores through rock
  const rockCapGeo = new THREE.BoxGeometry(tunLen - 8, 16, KRONOS_TUNNEL.width + 18);
  const rockCap = new THREE.Mesh(rockCapGeo, cliffRockMat);
  rockCap.position.set(tunMidX, KRONOS_TUNNEL.height + 9.5, KRONOS_TUNNEL.z);
  root.add(wallN, wallS, roof, rockCap);

  // Solid side walls for tunnel (interior roadway stays completely open & drivable!)
  addBoxCollider(colliders, tunMidX, KRONOS_TUNNEL.z - KRONOS_TUNNEL.width / 2 - 1.2, tunLen, KRONOS_TUNNEL.height + 14, 2.6);
  addBoxCollider(colliders, tunMidX, KRONOS_TUNNEL.z + KRONOS_TUNNEL.width / 2 + 1.2, tunLen, KRONOS_TUNNEL.height + 14, 2.6);

  // Twin Concrete Tunnel Portals + Overhead Sodium Tunnel Lamps
  const portalHeaderGeo = new THREE.BoxGeometry(3.2, 4.2, KRONOS_TUNNEL.width + 8);
  const lampStripGeo = new THREE.BoxGeometry(5.5, 0.35, 1.4);
  for (const px of [KRONOS_TUNNEL.startX, KRONOS_TUNNEL.endX]) {
    const portal = new THREE.Mesh(portalHeaderGeo, tunConcreteMat);
    portal.position.set(px, KRONOS_TUNNEL.height + 1.6, KRONOS_TUNNEL.z);
    root.add(portal);
  }
  for (let lx = KRONOS_TUNNEL.startX + 18; lx <= KRONOS_TUNNEL.endX - 18; lx += 24) {
    const lamp = new THREE.Mesh(lampStripGeo, tunLightMat);
    lamp.position.set(lx, KRONOS_TUNNEL.height - 0.35, KRONOS_TUNNEL.z);
    root.add(lamp);
  }
  disposables.push(sideWallGeo, roofGeo, rockCapGeo, portalHeaderGeo, lampStripGeo);

  // ── 9. SAN VERANO INTERNATIONAL AIRPORT (SVIA — Runway 09L/27R) ────────────
  const runwayLen = AIRPORT_SPEC.runwayMaxX - AIRPORT_SPEC.runwayMinX;
  const runwayMidX = (AIRPORT_SPEC.runwayMinX + AIRPORT_SPEC.runwayMaxX) / 2;
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.78 });
  const paintWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const taxiYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const runwayLightMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.8,
  });
  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.85,
  });
  disposables.push(tarmacMat, paintWhiteMat, taxiYellowMat, runwayLightMat, towerGlassMat);

  // Main Runway 09L/27R & Parallel Taxiway
  const runwayGeo = new THREE.PlaneGeometry(runwayLen, AIRPORT_SPEC.runwayWidth);
  const runway = new THREE.Mesh(runwayGeo, tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(runwayMidX, 0.04, AIRPORT_SPEC.runwayZ);
  runway.receiveShadow = !isSoftwareGl;
  root.add(runway);

  const taxiGeo = new THREE.PlaneGeometry(runwayLen - 40, 16);
  const taxiway = new THREE.Mesh(taxiGeo, tarmacMat);
  taxiway.rotation.x = -Math.PI / 2;
  taxiway.position.set(runwayMidX, 0.035, AIRPORT_SPEC.taxiwayZ);
  root.add(taxiway);

  // Runway centerline dashes & threshold piano keys
  const dashGeo = new THREE.PlaneGeometry(14, 1.4);
  for (let rx = AIRPORT_SPEC.runwayMinX + 44; rx <= AIRPORT_SPEC.runwayMaxX - 44; rx += 28) {
    const dash = new THREE.Mesh(dashGeo, paintWhiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(rx, 0.06, AIRPORT_SPEC.runwayZ);
    root.add(dash);
  }
  const keyGeo = new THREE.PlaneGeometry(16, 2.1);
  for (const endX of [AIRPORT_SPEC.runwayMinX + 18, AIRPORT_SPEC.runwayMaxX - 18]) {
    for (let kz = -15; kz <= 15; kz += 5) {
      const k = new THREE.Mesh(keyGeo, paintWhiteMat);
      k.rotation.x = -Math.PI / 2;
      k.position.set(endX, 0.06, AIRPORT_SPEC.runwayZ + kz);
      root.add(k);
    }
  }
  // Runway edge beacon lights
  const edgeBulbGeo = new THREE.BoxGeometry(0.8, 0.5, 0.8);
  for (let rx = AIRPORT_SPEC.runwayMinX; rx <= AIRPORT_SPEC.runwayMaxX; rx += 55) {
    for (const sz of [-AIRPORT_SPEC.runwayWidth / 2 - 1.5, AIRPORT_SPEC.runwayWidth / 2 + 1.5]) {
      const b = new THREE.Mesh(edgeBulbGeo, runwayLightMat);
      b.position.set(rx, 0.25, AIRPORT_SPEC.runwayZ + sz);
      root.add(b);
    }
  }

  // SVIA Main Passenger Terminal (Realistic Mall/Terminal GLB) + 3 Steel Hangars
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

  // Airport Hangars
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

  // Tall Airport ATC Control Tower
  const atcShaftGeo = new THREE.CylinderGeometry(3.4, 4.8, 30, 8);
  const atcCabGeo = new THREE.CylinderGeometry(7.2, 5.2, 5.5, 8);
  const atcRoofGeo = new THREE.CylinderGeometry(7.8, 7.2, 1.4, 8);
  const atcShaft = new THREE.Mesh(atcShaftGeo, concretePierMat);
  atcShaft.position.set(AIRPORT_SPEC.towerX, 15, AIRPORT_SPEC.towerZ);
  const atcCab = new THREE.Mesh(atcCabGeo, towerGlassMat);
  atcCab.position.set(AIRPORT_SPEC.towerX, 32.5, AIRPORT_SPEC.towerZ);
  const atcRoof = new THREE.Mesh(atcRoofGeo, concretePierMat);
  atcRoof.position.set(AIRPORT_SPEC.towerX, 36, AIRPORT_SPEC.towerZ);
  root.add(atcShaft, atcCab, atcRoof);
  addBoxCollider(colliders, AIRPORT_SPEC.towerX, AIRPORT_SPEC.towerZ, 10, 36, 10);
  disposables.push(runwayGeo, taxiGeo, dashGeo, keyGeo, edgeBulbGeo, atcShaftGeo, atcCabGeo, atcRoofGeo);

  // ── 10. PORT VERANO CONTAINER DOCKS & HARBOR GANTRY CRANES ─────────────────
  const containerColors = [0xdc2626, 0x1d4ed8, 0xd97706, 0x0f766e, 0x15803d];
  const containerMats = containerColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, metalness: 0.35 })
  );
  const containerGeo = new THREE.BoxGeometry(3.2, 3.0, 12.0);
  const craneLegGeo = new THREE.BoxGeometry(1.4, 24, 1.4);
  const craneBoomGeo = new THREE.BoxGeometry(34, 2.2, 3.2);
  disposables.push(...containerMats, containerGeo, craneLegGeo, craneBoomGeo);

  // Stacked Shipping Container Yards at Port Verano (X in [495..565], Z in [220..395])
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

  // 3 Towering Red Harbor Gantry Cranes overlooking East Harbor
  for (const cz of [245, 315, 385]) {
    const gx = 576;
    for (const lx of [-5, 5]) {
      for (const lz of [-6, 6]) {
        const leg = new THREE.Mesh(craneLegGeo, bridgeSteelMat);
        leg.position.set(gx + lx, 12, cz + lz);
        root.add(leg);
      }
    }
    const boom = new THREE.Mesh(craneBoomGeo, bridgeSteelMat);
    boom.position.set(gx + 6, 24.5, cz);
    root.add(boom);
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
    // Eastside Industrial warehouses, garages & fuel refinery
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 505, z: -290, w: 32, h: 14, d: 24 },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 505, z: -155, w: 34, h: 15, d: 26 },
    { url: '/assets/models/maps/gas_station.glb', rawW: 1.9245, rawH: 0.6724, rawD: 1.6715, x: 495, z: -96, w: 26, h: 12, d: 24 },
    { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, x: 495, z: 32, w: 26, h: 12, d: 26, rotY: -Math.PI / 2 },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 505, z: 96, w: 34, h: 14, d: 24 },
    { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, x: 495, z: 185, w: 30, h: 14, d: 24 },
    // Golden Palm Beach Mod Garage & Resort Houses
    { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, x: -416, z: 64, w: 22, h: 11, d: 22, rotY: Math.PI / 2 },
    // Bay County Countryside: Sierra Truck Stop & Lakeside Cabins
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

  // Keep subtle safety boundary reference so world half extent stays synced
  void WORLD_HALF_EXTENT;
}
