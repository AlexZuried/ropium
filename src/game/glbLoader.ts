import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface LoadedAnimatedGlb {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
}

const sharedLoader = new GLTFLoader();

/**
 * Load a .glb car, police car, character, or city map placed inside `/public/models/...`.
 * Example: `loadGlbModel('/models/cars/police.glb')`
 */
export async function loadGlbModel(url: string): Promise<LoadedAnimatedGlb> {
  const gltf = await sharedLoader.loadAsync(url);
  const root = gltf.scene;
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<string, THREE.AnimationAction>();

  for (const clip of gltf.animations) {
    actions.set(clip.name, mixer.clipAction(clip));
  }

  return { root, mixer, actions };
}
