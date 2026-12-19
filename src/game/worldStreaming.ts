import * as THREE from 'three';

export const FLOATING_ORIGIN_REBASE_DISTANCE = 2048;

export interface FloatingOriginState {
  offsetX: number;
  offsetZ: number;
  rebaseCount: number;
}

export function createFloatingOrigin(): FloatingOriginState {
  return {
    offsetX: 0,
    offsetZ: 0,
    rebaseCount: 0,
  };
}

/**
 * Rebases the render-space origin whenever the player drifts farther than
 * FLOATING_ORIGIN_REBASE_DISTANCE from the current GPU origin. Physics, AI,
 * terrain queries, and map telemetry remain in 64-bit global coordinates while
 * WebGL render matrices, vertex buffers, and shadow cascades stay centered near (0,0,0).
 */
export function maybeRebaseFloatingOrigin(
  origin: FloatingOriginState,
  globalX: number,
  globalZ: number,
  worldRoot: THREE.Group
): boolean {
  const dx = globalX - origin.offsetX;
  const dz = globalZ - origin.offsetZ;
  if (Math.hypot(dx, dz) <= FLOATING_ORIGIN_REBASE_DISTANCE) {
    return false;
  }
  origin.offsetX = Math.round(globalX / 256) * 256;
  origin.offsetZ = Math.round(globalZ / 256) * 256;
  origin.rebaseCount += 1;
  worldRoot.position.set(-origin.offsetX, 0, -origin.offsetZ);
  worldRoot.updateMatrixWorld(true);
  return true;
}

export interface WorldChunkEntry {
  id: string;
  label: string;
  x: number;
  z: number;
  streamRadius: number;
  detailGroup: THREE.Group;
  lodGroup: THREE.Group;
  isDetailed: boolean;
}

/**
 * Updates streamed regional chunk visibility with hysteresis so distant HLOD
 * silhouettes seamlessly swap to full composite settlements as the player nears.
 */
export function updateWorldChunks(
  chunks: WorldChunkEntry[],
  playerX: number,
  playerZ: number
): number {
  let activeDetailed = 0;
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    const dist = Math.hypot(playerX - ch.x, playerZ - ch.z);
    const enterRadius = ch.streamRadius;
    const exitRadius = ch.streamRadius * 1.14;
    if (ch.isDetailed) {
      if (dist > exitRadius) {
        ch.isDetailed = false;
        ch.detailGroup.visible = false;
        ch.lodGroup.visible = true;
      }
    } else if (dist <= enterRadius) {
      ch.isDetailed = true;
      ch.detailGroup.visible = true;
      ch.lodGroup.visible = false;
    }
    if (ch.isDetailed) activeDetailed += 1;
  }
  return activeDetailed;
}

export function createChunkPair(
  parent: THREE.Group,
  id: string,
  label: string,
  x: number,
  z: number,
  streamRadius: number,
  lodColor: number,
  lodSizeX: number,
  lodSizeY: number,
  lodSizeZ: number,
  baseY: number,
  disposables: Array<{ dispose: () => void }>
): WorldChunkEntry {
  const detailGroup = new THREE.Group();
  detailGroup.name = `chunk_detail_${id}`;

  const lodGroup = new THREE.Group();
  lodGroup.name = `chunk_hlod_${id}`;
  const lodGeo = new THREE.BoxGeometry(lodSizeX, lodSizeY, lodSizeZ);
  const lodMat = new THREE.MeshStandardMaterial({
    color: lodColor,
    roughness: 0.92,
    metalness: 0.08,
  });
  const lodMesh = new THREE.Mesh(lodGeo, lodMat);
  lodMesh.position.set(x, baseY + lodSizeY * 0.5, z);
  lodGroup.add(lodMesh);
  disposables.push(lodGeo, lodMat);

  detailGroup.visible = false;
  lodGroup.visible = true;
  parent.add(detailGroup, lodGroup);

  return {
    id,
    label,
    x,
    z,
    streamRadius,
    detailGroup,
    lodGroup,
    isDetailed: false,
  };
}
