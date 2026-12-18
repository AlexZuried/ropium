import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface LoadedAnimatedGlb {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
}

export interface GlbBuildingSpec {
  url: string;
  rawW: number;
  rawH: number;
  rawD: number;
  minY: number;
}

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  percent: number;
  stage: string;
  done: boolean;
}

export const GLB_MODELS = {
  cars: {
    sedan: '/assets/models/cars/sedan.glb',
    taxi: '/assets/models/cars/taxi.glb',
    police: '/assets/models/cars/police.glb',
    supercar: '/assets/models/cars/supercar.glb',
    bike: '/assets/models/cars/bike.glb',
    helicopter: '/assets/models/cars/helicopter.glb',
    tank: '/assets/models/cars/tank.glb',
  },
  characters: {
    hero: '/assets/models/characters/hero.glb',
    npc: '/assets/models/characters/npc.glb',
    guard: '/assets/models/characters/guard.glb',
  },
  maps: {
    fountain: '/assets/models/maps/fountain.glb',
    palmTree: '/assets/models/maps/palm_tree.glb',
    parkTrees: '/assets/models/maps/suburban/park_trees.glb',
    policeStation: '/assets/models/maps/police_station.glb',
    hospital: '/assets/models/maps/hospital.glb',
    cinema: '/assets/models/maps/cinema.glb',
  },
} as const;

export const GLB_LANDMARKS: Record<'policeStation' | 'hospital' | 'cinema', GlbBuildingSpec> = {
  policeStation: {
    url: GLB_MODELS.maps.policeStation,
    rawW: 1.681,
    rawH: 1.881,
    rawD: 1.646,
    minY: -0.941,
  },
  hospital: {
    url: GLB_MODELS.maps.hospital,
    rawW: 1.92,
    rawH: 1.082,
    rawD: 1.926,
    minY: -0.548,
  },
  cinema: {
    url: GLB_MODELS.maps.cinema,
    rawW: 1.901,
    rawH: 1.187,
    rawD: 1.416,
    minY: -0.599,
  },
};

export const GLB_DOWNTOWN_BUILDINGS: GlbBuildingSpec[] = [
  { url: '/assets/models/maps/skyscraper_a.glb', rawW: 1.36, rawH: 2.88, rawD: 1.36, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_b.glb', rawW: 1.36, rawH: 4.48, rawD: 1.36, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_c.glb', rawW: 1.28, rawH: 4.08, rawD: 1.39, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_d.glb', rawW: 1.28, rawH: 5.47, rawD: 1.39, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_e.glb', rawW: 1.29, rawH: 4.08, rawD: 1.24, minY: 0.0 },
  { url: '/assets/models/maps/downtown_highrise.glb', rawW: 20.0, rawH: 33.16, rawD: 26.87, minY: -0.3 },
  { url: '/assets/models/maps/seafront_apt.glb', rawW: 20.0, rawH: 34.39, rawD: 26.0, minY: -0.3 },
];

export const GLB_SUBURBAN_BUILDINGS: GlbBuildingSpec[] = [
  { url: '/assets/models/maps/suburban/building_small_a.glb', rawW: 1.0, rawH: 0.95, rawD: 1.0, minY: 0.0 },
  { url: '/assets/models/maps/suburban/building_small_b.glb', rawW: 1.0, rawH: 1.626, rawD: 1.0, minY: 0.0 },
  { url: '/assets/models/maps/suburban/building_small_c.glb', rawW: 1.0, rawH: 1.75, rawD: 1.0, minY: 0.0 },
  { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.0, rawH: 0.55, rawD: 1.0, minY: 0.0 },
];

export const GLB_OUTER_BUILDINGS: GlbBuildingSpec[] = [
  { url: '/assets/models/maps/downtown_office.glb', rawW: 18.0, rawH: 12.5, rawD: 23.11, minY: -0.3 },
  { url: '/assets/models/maps/street_shop.glb', rawW: 14.0, rawH: 7.5, rawD: 18.0, minY: -0.3 },
  { url: '/assets/models/maps/warehouse.glb', rawW: 30.0, rawH: 10.52, rawD: 36.0, minY: -0.3 },
  { url: '/assets/models/maps/seafront_apt.glb', rawW: 20.0, rawH: 34.39, rawD: 26.0, minY: -0.3 },
];

const sharedLoader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF>>();

function getCachedGltf(url: string): Promise<GLTF> {
  let cached = gltfCache.get(url);
  if (!cached) {
    cached = sharedLoader.loadAsync(url).catch((err) => {
      gltfCache.delete(url);
      throw err;
    });
    gltfCache.set(url, cached);
  }
  return cached;
}

function configureMeshes(root: THREE.Object3D, castShadow: boolean, receiveShadow: boolean) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;
    }
  });
}

/**
 * Load & clone a cached static `.glb` asset (buildings, cars, street props).
 */
export async function cloneStaticGlb(
  url: string,
  castShadow = false,
  receiveShadow = false
): Promise<THREE.Object3D> {
  const gltf = await getCachedGltf(url);
  const cloned = gltf.scene.clone(true);
  configureMeshes(cloned, castShadow, receiveShadow);
  return cloned;
}

/**
 * Load & clone a cached rigged/animated `.glb` character using `SkeletonUtils.clone`.
 */
export async function cloneSkinnedGlb(
  url: string,
  defaultClip = 'walk',
  castShadow = false
): Promise<LoadedAnimatedGlb> {
  const gltf = await getCachedGltf(url);
  const root = SkeletonUtils.clone(gltf.scene);
  configureMeshes(root, castShadow, false);
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<string, THREE.AnimationAction>();

  for (const clip of gltf.animations) {
    actions.set(clip.name, mixer.clipAction(clip));
  }

  const startAction =
    actions.get(defaultClip) ??
    actions.get('idle') ??
    (gltf.animations.length > 0 ? actions.get(gltf.animations[0].name) : undefined);
  if (startAction) {
    startAction.play();
  }

  return { root, mixer, actions };
}

/**
 * Convenience loader for a single `.glb` model placed inside `/public/assets/models/...`.
 */
export async function loadGlbModel(url: string): Promise<LoadedAnimatedGlb> {
  return cloneSkinnedGlb(url, 'idle', false);
}
