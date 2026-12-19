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
    muscle: '/assets/models/cars/muscle.glb',
    bike: '/assets/models/cars/bike.glb',
    ambulance: '/assets/models/cars/ambulance.glb',
    firetruck: '/assets/models/cars/firetruck.glb',
    bus: '/assets/models/cars/bus.glb',
    helicopter: '/assets/models/cars/helicopter.glb',
    tank: '/assets/models/cars/tank.glb',
  },
  characters: {
    hero: '/assets/models/characters/hero.glb',
    heroKira: '/assets/models/characters/hero_kira.glb',
    heroBrutus: '/assets/models/characters/hero_brutus.glb',
    heroNova: '/assets/models/characters/hero_nova.glb',
    npc: '/assets/models/characters/npc.glb',
    npcFemale: '/assets/models/characters/npc_female.glb',
    guard: '/assets/models/characters/guard.glb',
  },
  weapons: {
    pistol: '/assets/models/weapons/pistol.glb',
    smg: '/assets/models/weapons/smg.glb',
    shotgun: '/assets/models/weapons/shotgun.glb',
    railgun: '/assets/models/weapons/railgun.glb',
  },
  maps: {
    fountain: '/assets/models/maps/fountain.glb',
    palmTree: '/assets/models/maps/palm_tree.glb',
    parkTrees: '/assets/models/maps/suburban/park_trees.glb',
    pineTree: '/assets/models/maps/pine_tree.glb',
    airliner: '/assets/models/maps/airliner.glb',
    atcTower: '/assets/models/maps/atc_tower.glb',
    cargoShip: '/assets/models/maps/cargo_ship.glb',
    yacht: '/assets/models/maps/yacht.glb',
    lifeguardTower: '/assets/models/maps/lifeguard_tower.glb',
    barn: '/assets/models/maps/barn.glb',
    policeStation: '/assets/models/maps/police_station.glb',
    hospital: '/assets/models/maps/hospital.glb',
    cinema: '/assets/models/maps/cinema.glb',
    bank: '/assets/models/maps/bank.glb',
    gasStation: '/assets/models/maps/gas_station.glb',
    hotel: '/assets/models/maps/hotel.glb',
    fireStation: '/assets/models/maps/fire_station.glb',
    shoppingMall: '/assets/models/maps/shopping_mall.glb',
    stadium: '/assets/models/maps/stadium.glb',
  },
  props: {
    barrel: '/assets/models/props/barrel.glb',
    semaforo: '/assets/models/props/semaforo.glb',
    posteLuz: '/assets/models/props/poste_luz.glb',
    hydrant: '/assets/models/props/hydrant.glb',
    busStop: '/assets/models/props/bus_stop.glb',
    bench: '/assets/models/props/bench.glb',
    shippingContainer: '/assets/models/props/shipping_container.glb',
    woodenCrate: '/assets/models/props/wooden_crate.glb',
    roadBarrier: '/assets/models/props/road_barrier.glb',
    medicalBox: '/assets/models/props/medical_box.glb',
  },
} as const;

export type LandmarkKey =
  | 'policeStation'
  | 'hospital'
  | 'cinema'
  | 'bank'
  | 'gasStation'
  | 'hotel'
  | 'fireStation'
  | 'shoppingMall'
  | 'stadium';

export const GLB_LANDMARKS: Record<LandmarkKey, GlbBuildingSpec> = {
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
  bank: {
    url: GLB_MODELS.maps.bank,
    rawW: 1.9326,
    rawH: 1.5923,
    rawD: 1.6506,
    minY: 0.0,
  },
  gasStation: {
    url: GLB_MODELS.maps.gasStation,
    rawW: 1.9245,
    rawH: 0.6724,
    rawD: 1.6715,
    minY: 0.0,
  },
  hotel: {
    url: GLB_MODELS.maps.hotel,
    rawW: 1.401,
    rawH: 1.9057,
    rawD: 1.2078,
    minY: 0.0,
  },
  fireStation: {
    url: GLB_MODELS.maps.fireStation,
    rawW: 1.2683,
    rawH: 1.9048,
    rawD: 0.7542,
    minY: 0.0,
  },
  shoppingMall: {
    url: GLB_MODELS.maps.shoppingMall,
    rawW: 1.9075,
    rawH: 0.9799,
    rawD: 1.439,
    minY: 0.0,
  },
  stadium: {
    url: GLB_MODELS.maps.stadium,
    rawW: 1.9008,
    rawH: 0.4803,
    rawD: 1.8987,
    minY: 0.0,
  },
};

export const GLB_DOWNTOWN_BUILDINGS: GlbBuildingSpec[] = [
  { url: '/assets/models/maps/skyscraper_a.glb', rawW: 0.4745, rawH: 1.8906, rawD: 0.4805, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_b.glb', rawW: 0.7561, rawH: 1.8966, rawD: 0.766, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_c.glb', rawW: 0.3592, rawH: 1.8972, rawD: 0.3164, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_d.glb', rawW: 0.8283, rawH: 1.901, rawD: 0.6591, minY: 0.0 },
  { url: '/assets/models/maps/skyscraper_e.glb', rawW: 1.2124, rawH: 1.9016, rawD: 1.1225, minY: 0.0 },
  { url: '/assets/models/maps/downtown_highrise.glb', rawW: 0.4752, rawH: 1.8879, rawD: 0.458, minY: 0.0 },
  { url: '/assets/models/maps/seafront_apt.glb', rawW: 1.0613, rawH: 1.9263, rawD: 1.2987, minY: 0.0 },
];

export const GLB_SUBURBAN_BUILDINGS: GlbBuildingSpec[] = [
  { url: '/assets/models/maps/suburban/building_small_a.glb', rawW: 1.9034, rawH: 1.257, rawD: 1.7982, minY: 0.0 },
  { url: '/assets/models/maps/suburban/building_small_b.glb', rawW: 1.4961, rawH: 1.893, rawD: 1.153, minY: 0.0 },
  { url: '/assets/models/maps/suburban/building_small_c.glb', rawW: 1.5193, rawH: 1.9068, rawD: 1.6017, minY: 0.0 },
  { url: '/assets/models/maps/suburban/building_garage.glb', rawW: 1.9047, rawH: 0.9183, rawD: 1.9097, minY: 0.0 },
];

export const GLB_OUTER_BUILDINGS: GlbBuildingSpec[] = [
  { url: '/assets/models/maps/downtown_office.glb', rawW: 1.4086, rawH: 1.9026, rawD: 1.5765, minY: 0.0 },
  { url: '/assets/models/maps/street_shop.glb', rawW: 1.9029, rawH: 0.6603, rawD: 0.894, minY: 0.0 },
  { url: '/assets/models/maps/warehouse.glb', rawW: 1.909, rawH: 0.8144, rawD: 1.4019, minY: 0.0 },
  { url: '/assets/models/maps/seafront_apt.glb', rawW: 1.0613, rawH: 1.9263, rawD: 1.2987, minY: 0.0 },
];

const sharedLoader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF>>();
let globalMaxAnisotropy = 8;

export function setGlbMaxAnisotropy(aniso: number) {
  globalMaxAnisotropy = Math.max(1, Math.min(16, aniso));
}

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

let sharedWeaponMetalTex: {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
} | null = null;

function getWeaponMetalTextures() {
  if (!sharedWeaponMetalTex) {
    const loader = new THREE.TextureLoader();
    const prep = (url: string, isColor: boolean) => {
      const t = loader.load(url);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 3);
      t.anisotropy = globalMaxAnisotropy;
      return t;
    };
    sharedWeaponMetalTex = {
      map: prep('/assets/textures/metal_diff.jpg', true),
      normalMap: prep('/assets/textures/metal_nor.jpg', false),
      roughnessMap: prep('/assets/textures/metal_rough.jpg', false),
    };
  }
  return sharedWeaponMetalTex;
}

function configureMeshes(
  root: THREE.Object3D,
  castShadow: boolean,
  receiveShadow: boolean,
  url: string
) {
  const isCar = url.includes('/cars/');
  const isWeapon = url.includes('/weapons/');
  const isChar = url.includes('/characters/');
  const isPolyHavenProp =
    url.includes('wooden_crate') || url.includes('road_barrier') || url.includes('medical_box');
  const isHiResLandmark =
    url.includes('airliner') ||
    url.includes('atc_tower') ||
    url.includes('cargo_ship') ||
    url.includes('yacht') ||
    url.includes('lifeguard_tower') ||
    url.includes('barn') ||
    url.includes('shipping_container');

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;
    const isArray = Array.isArray(obj.material);
    const mats = isArray ? (obj.material as THREE.Material[]) : [obj.material as THREE.Material];

    const upgraded = mats.map((mat) => {
      if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;

      if (mat.map) mat.map.anisotropy = globalMaxAnisotropy;
      if (mat.normalMap) mat.normalMap.anisotropy = globalMaxAnisotropy;
      if (mat.roughnessMap) mat.roughnessMap.anisotropy = globalMaxAnisotropy;
      if (mat.metalnessMap) mat.metalnessMap.anisotropy = globalMaxAnisotropy;

      // Upgrade vehicles with subtle automotive clearcoat sheen for realistic GTA V reflections
      if (isCar && !(mat instanceof THREE.MeshPhysicalMaterial)) {
        const phys = new THREE.MeshPhysicalMaterial({
          name: mat.name,
          color: mat.color.clone(),
          map: mat.map,
          normalMap: mat.normalMap,
          normalScale: mat.normalScale.clone(),
          roughnessMap: mat.roughnessMap,
          metalnessMap: mat.metalnessMap,
          roughness: mat.roughnessMap ? 1.0 : Math.min(mat.roughness, 0.34),
          metalness: mat.metalnessMap ? mat.metalness : 0.65,
          clearcoat: 0.72,
          clearcoatRoughness: 0.14,
          reflectivity: 0.85,
          envMapIntensity: 1.32,
        });
        return phys;
      }

      // Upgrade untextured weapons with real scanned Poly Haven gunmetal PBR grain
      if (isWeapon && !mat.normalMap) {
        const mName = (mat.name || '').toLowerCase();
        const isPolymer = mName.includes('black') || mName.includes('grip') || mName.includes('polymer');
        const metalTex = getWeaponMetalTextures();
        const cloned = mat.clone();
        cloned.normalMap = metalTex.normalMap;
        cloned.normalScale.set(isPolymer ? 0.35 : 0.55, isPolymer ? 0.35 : 0.55);
        cloned.roughnessMap = metalTex.roughnessMap;
        if (isPolymer) {
          cloned.roughness = 0.82;
          cloned.metalness = 0.08;
          cloned.envMapIntensity = 0.65;
        } else {
          cloned.map = cloned.map || metalTex.map;
          cloned.roughness = 0.52;
          cloned.metalness = 0.88;
          cloned.envMapIntensity = 1.28;
        }
        return cloned;
      }

      if (isChar) {
        const isVisor = (mat.name || '').toLowerCase().includes('visor');
        mat.envMapIntensity = isVisor ? 1.3 : 0.7;
        if (!isVisor) {
          mat.roughness = Math.max(mat.roughness, 0.74);
        }
        return mat;
      }

      if (isPolyHavenProp) {
        mat.roughness = 1.0;
        mat.envMapIntensity = 0.72;
        return mat;
      }

      if (isHiResLandmark) {
        mat.envMapIntensity = url.includes('yacht') || url.includes('airliner') ? 1.05 : 0.74;
        return mat;
      }

      // Calibrate city building GLBs so concrete/brick never looks like wet plastic or flat chrome
      mat.envMapIntensity = 0.56;
      if (!mat.metalnessMap && mat.metalness > 0.65) {
        mat.metalness = 0.16;
        mat.roughness = Math.max(mat.roughness, 0.76);
      } else if (!mat.roughnessMap) {
        mat.roughness = Math.max(mat.roughness, 0.62);
      }
      return mat;
    });

    obj.material = isArray ? upgraded : upgraded[0];
  });
}

export function findAnimAction(
  actions: Map<string, THREE.AnimationAction>,
  preferredNames: string[]
): THREE.AnimationAction | undefined {
  for (const name of preferredNames) {
    const direct = actions.get(name);
    if (direct) return direct;
    const lower = name.toLowerCase();
    for (const [k, v] of actions.entries()) {
      if (k.toLowerCase() === lower || k.toLowerCase().includes(lower)) {
        return v;
      }
    }
  }
  const first = actions.values().next();
  return first.done ? undefined : first.value;
}

/**
 * Load & clone a cached static `.glb` asset (buildings, cars, weapons, street props).
 */
export async function cloneStaticGlb(
  url: string,
  castShadow = false,
  receiveShadow = false
): Promise<THREE.Object3D> {
  const gltf = await getCachedGltf(url);
  const cloned = gltf.scene.clone(true);
  configureMeshes(cloned, castShadow, receiveShadow, url);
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
  configureMeshes(root, castShadow, true, url);
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<string, THREE.AnimationAction>();

  for (const clip of gltf.animations) {
    actions.set(clip.name, mixer.clipAction(clip));
  }

  const startAction = findAnimAction(actions, [defaultClip, 'idle', 'walk', 'run']);
  if (startAction) {
    startAction.play();
  }

  return { root, mixer, actions };
}

export async function loadGlbModel(url: string): Promise<LoadedAnimatedGlb> {
  return cloneSkinnedGlb(url, 'idle', false);
}
