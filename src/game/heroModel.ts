import * as THREE from 'three';
import type { CharacterId, CharacterProfile, WeaponId } from './gameConfig';
import {
  cloneSkinnedGlb,
  cloneStaticGlb,
  findAnimAction,
  GLB_MODELS,
  type LoadedAnimatedGlb,
} from './glbLoader';
import { createContactShadowTexture, createMuzzleFlashTexture } from './textures';

type HeroAnimKey = 'idle' | 'walk' | 'sprint' | 'jump';

interface HeroBones {
  spine1: THREE.Object3D | null;
  spine2: THREE.Object3D | null;
  head: THREE.Object3D | null;
  rightShoulder: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  rightForeArm: THREE.Object3D | null;
  rightHand: THREE.Object3D | null;
  leftShoulder: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForeArm: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
}

export interface FireAnimSample {
  muzzleWorld: THREE.Vector3;
  ejectWorld: THREE.Vector3;
  rightWorld: THREE.Vector3;
}

export interface HeroRig {
  root: THREE.Group;
  fallbackGroup: THREE.Group;
  glbHolder: THREE.Group;
  weaponMount: THREE.Group;
  weaponRecoilPivot: THREE.Group;
  muzzleTip: THREE.Object3D;
  ejectPort: THREE.Object3D;
  muzzleFlashGroup: THREE.Group;
  muzzleLight: THREE.PointLight;
  adsLaser: THREE.Line;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Mesh;
  gauntletTip: THREE.Object3D;
  weaponMesh: THREE.Mesh;
  contactShadow: THREE.Mesh;
  materials: {
    suitMat: THREE.MeshStandardMaterial;
    armorMat: THREE.MeshStandardMaterial;
    accentMat: THREE.MeshStandardMaterial;
    capeMat: THREE.MeshStandardMaterial;
  };
  isSoftwareGl: boolean;
  activeGlb: LoadedAnimatedGlb | null;
  bones: HeroBones;
  activeAnimKey: HeroAnimKey;
  activeCharId: CharacterId | null;
  activeWeaponId: WeaponId;
  glbWeaponMeshes: Partial<Record<WeaponId, THREE.Object3D>>;
  loadToken: number;
  weaponToken: number;
  // Procedural aiming, recoil & muzzle flash state
  aimBlend: number;
  recoilPosZ: number;
  recoilPitch: number;
  recoilRoll: number;
  recoilVelZ: number;
  recoilVelPitch: number;
  muzzleFlashTimer: number;
  muzzleFlashDuration: number;
  disposables: Array<{ dispose: () => void }>;
}

const _qOffset = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpRight = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _handWorld = new THREE.Vector3();
const _handLocal = new THREE.Vector3();

function characterGlbUrl(id: CharacterId): string {
  switch (id) {
    case 'kira':
      return GLB_MODELS.characters.heroKira;
    case 'brutus':
      return GLB_MODELS.characters.heroBrutus;
    case 'nova':
      return GLB_MODELS.characters.heroNova;
    default:
      return GLB_MODELS.characters.hero;
  }
}

function emptyBones(): HeroBones {
  return {
    spine1: null,
    spine2: null,
    head: null,
    rightShoulder: null,
    rightArm: null,
    rightForeArm: null,
    rightHand: null,
    leftShoulder: null,
    leftArm: null,
    leftForeArm: null,
    leftHand: null,
  };
}

function extractMixamoBones(root: THREE.Object3D): HeroBones {
  const bones = emptyBones();
  root.traverse((obj) => {
    const n = obj.name;
    if (!n) return;
    if (n.endsWith('Spine1')) bones.spine1 = obj;
    else if (n.endsWith('Spine2')) bones.spine2 = obj;
    else if (n.endsWith('Head') && !n.includes('Top_End')) bones.head = obj;
    else if (n.endsWith('RightShoulder')) bones.rightShoulder = obj;
    else if (n.endsWith('RightArm')) bones.rightArm = obj;
    else if (n.endsWith('RightForeArm')) bones.rightForeArm = obj;
    else if (n.endsWith('RightHand')) bones.rightHand = obj;
    else if (n.endsWith('LeftShoulder')) bones.leftShoulder = obj;
    else if (n.endsWith('LeftArm')) bones.leftArm = obj;
    else if (n.endsWith('LeftForeArm')) bones.leftForeArm = obj;
    else if (n.endsWith('LeftHand')) bones.leftHand = obj;
  });
  return bones;
}

function configureWeaponTipPositions(rig: HeroRig, weapon: WeaponId) {
  if (weapon === 'pistol') {
    rig.muzzleTip.position.set(0, 0.055, 0.28);
    rig.ejectPort.position.set(-0.04, 0.06, 0.1);
  } else if (weapon === 'smg') {
    rig.muzzleTip.position.set(0, 0.05, 0.46);
    rig.ejectPort.position.set(-0.05, 0.06, 0.14);
  } else if (weapon === 'shotgun') {
    rig.muzzleTip.position.set(0, 0.055, 0.66);
    rig.ejectPort.position.set(-0.05, 0.06, 0.16);
  } else if (weapon === 'rifle') {
    rig.muzzleTip.position.set(0, 0.058, 0.72);
    rig.ejectPort.position.set(-0.05, 0.062, 0.18);
  } else if (weapon === 'sniper') {
    rig.muzzleTip.position.set(0, 0.06, 0.94);
    rig.ejectPort.position.set(-0.05, 0.062, 0.22);
  } else if (weapon === 'railgun') {
    rig.muzzleTip.position.set(0, 0.06, 0.78);
    rig.ejectPort.position.set(-0.06, 0.06, 0.22);
  }
  rig.muzzleFlashGroup.position.copy(rig.muzzleTip.position);
  rig.muzzleLight.position.copy(rig.muzzleTip.position).add(new THREE.Vector3(0, 0.05, 0.18));
}

export function createHeroRig(isSoftwareGl: boolean): HeroRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const fallbackGroup = new THREE.Group();
  const glbHolder = new THREE.Group();
  root.add(fallbackGroup, glbHolder);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x161c26,
    roughness: 0.78,
    metalness: 0.12,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x2a3b52,
    roughness: 0.42,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.1,
    roughness: 0.2,
    metalness: 0.75,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x20262e,
    roughness: 0.28,
    metalness: 0.88,
  });
  disposables.push(suitMat, armorMat, accentMat, capeMat, gunMat);

  // Fallback articulated hero visible only during the brief initial GLB load
  const pelvisGeo = new THREE.BoxGeometry(0.46, 0.22, 0.28);
  const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
  pelvis.position.y = 0.88;
  fallbackGroup.add(pelvis);
  disposables.push(pelvisGeo);

  const legGeo = new THREE.CapsuleGeometry(0.105, 0.52, 4, 8);
  const bootGeo = new THREE.BoxGeometry(0.18, 0.22, 0.32);
  disposables.push(legGeo, bootGeo);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.82, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, suitMat);
  leftLegMesh.position.y = -0.36;
  leftLegMesh.castShadow = !isSoftwareGl;
  const leftBoot = new THREE.Mesh(bootGeo, armorMat);
  leftBoot.position.set(0, -0.71, 0.04);
  leftLeg.add(leftLegMesh, leftBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.82, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, suitMat);
  rightLegMesh.position.y = -0.36;
  rightLegMesh.castShadow = !isSoftwareGl;
  const rightBoot = new THREE.Mesh(bootGeo, armorMat);
  rightBoot.position.set(0, -0.71, 0.04);
  rightLeg.add(rightLegMesh, rightBoot);
  fallbackGroup.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = 0.96;
  fallbackGroup.add(torso);

  const chestGeo = new THREE.BoxGeometry(0.54, 0.62, 0.32);
  const chest = new THREE.Mesh(chestGeo, armorMat);
  chest.position.y = 0.32;
  chest.castShadow = !isSoftwareGl;
  torso.add(chest);

  const headGeo = new THREE.SphereGeometry(0.19, 12, 10);
  const head = new THREE.Mesh(headGeo, armorMat);
  head.position.set(0, 0.82, 0);
  head.castShadow = !isSoftwareGl;
  const visorGeo = new THREE.BoxGeometry(0.28, 0.08, 0.16);
  const visor = new THREE.Mesh(visorGeo, accentMat);
  visor.position.set(0, 0.84, 0.14);
  torso.add(head, visor);
  disposables.push(chestGeo, headGeo, visorGeo);

  const armGeo = new THREE.CapsuleGeometry(0.082, 0.46, 4, 8);
  const gunGeo = new THREE.BoxGeometry(0.08, 0.12, 0.48);
  disposables.push(armGeo, gunGeo);

  const leftArm = new THREE.Group();
  leftArm.position.set(0.35, 0.54, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, suitMat);
  leftArmMesh.position.y = -0.26;
  leftArm.add(leftArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(-0.35, 0.54, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, suitMat);
  rightArmMesh.position.y = -0.26;
  rightArm.add(rightArmMesh);
  torso.add(leftArm, rightArm);

  // Grapple gauntlet origin (right arm is -X in +Z facing character space)
  const gauntletTip = new THREE.Object3D();
  gauntletTip.position.set(-0.32, 1.32, 0.36);
  root.add(gauntletTip);

  // 3D Tactical Weapon Mount with dedicated Recoil Pivot, Muzzle Tip, Eject Port, Muzzle Flash & ADS Laser
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.24, 1.26, 0.42);
  root.add(weaponMount);

  const weaponRecoilPivot = new THREE.Group();
  weaponMount.add(weaponRecoilPivot);

  const weaponMesh = new THREE.Mesh(gunGeo, gunMat);
  weaponMesh.position.set(0, 0, 0.12);
  weaponRecoilPivot.add(weaponMesh);

  const muzzleTip = new THREE.Object3D();
  muzzleTip.position.set(0, 0.055, 0.32);
  weaponRecoilPivot.add(muzzleTip);

  const ejectPort = new THREE.Object3D();
  ejectPort.position.set(-0.04, 0.06, 0.12);
  weaponRecoilPivot.add(ejectPort);

  // Multi-plane volumetric additive muzzle flash (cross + forward star)
  const flashTex = createMuzzleFlashTexture();
  const flashMat = new THREE.MeshBasicMaterial({
    map: flashTex,
    color: 0xffd27d,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flashPlaneGeo = new THREE.PlaneGeometry(0.46, 0.46);
  const flashSideGeo = new THREE.PlaneGeometry(0.56, 0.28);
  const muzzleFlashGroup = new THREE.Group();
  const f1 = new THREE.Mesh(flashPlaneGeo, flashMat);
  f1.position.z = 0.04;
  const f2 = new THREE.Mesh(flashSideGeo, flashMat);
  f2.rotation.y = Math.PI / 2;
  f2.position.z = 0.22;
  const f3 = new THREE.Mesh(flashSideGeo, flashMat);
  f3.rotation.y = Math.PI / 2;
  f3.rotation.x = Math.PI / 2;
  f3.position.z = 0.22;
  muzzleFlashGroup.add(f1, f2, f3);
  muzzleFlashGroup.visible = false;
  weaponRecoilPivot.add(muzzleFlashGroup);
  disposables.push(flashTex, flashMat, flashPlaneGeo, flashSideGeo);

  const muzzleLight = new THREE.PointLight(0xffb44c, 0, 14, 2);
  muzzleLight.position.set(0, 0.08, 0.48);
  weaponRecoilPivot.add(muzzleLight);

  // Subtle ADS Tactical Sight Laser Beam (visible while aiming)
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 1),
  ]);
  const laserMat = new THREE.LineBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const adsLaser = new THREE.Line(laserGeo, laserMat);
  adsLaser.visible = false;
  muzzleTip.add(adsLaser);
  disposables.push(laserGeo, laserMat);

  const capeGeo = new THREE.PlaneGeometry(0.54, 1.0, 2, 4);
  capeGeo.translate(0, -0.5, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 0.58, -0.19);
  torso.add(cape);
  disposables.push(capeGeo);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(2.0, 2.0);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  disposables.push(shadowTex, shadowGeo, shadowMat);

  const rig: HeroRig = {
    root,
    fallbackGroup,
    glbHolder,
    weaponMount,
    weaponRecoilPivot,
    muzzleTip,
    ejectPort,
    muzzleFlashGroup,
    muzzleLight,
    adsLaser,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    gauntletTip,
    weaponMesh,
    contactShadow,
    materials: { suitMat, armorMat, accentMat, capeMat },
    isSoftwareGl,
    activeGlb: null,
    bones: emptyBones(),
    activeAnimKey: 'idle',
    activeCharId: null,
    activeWeaponId: 'pistol',
    glbWeaponMeshes: {},
    loadToken: 0,
    weaponToken: 0,
    aimBlend: 0,
    recoilPosZ: 0,
    recoilPitch: 0,
    recoilRoll: 0,
    recoilVelZ: 0,
    recoilVelPitch: 0,
    muzzleFlashTimer: 0,
    muzzleFlashDuration: 0.055,
    disposables,
  };

  configureWeaponTipPositions(rig, 'pistol');
  return rig;
}

export function applyCharacterToRig(rig: HeroRig, profile: CharacterProfile) {
  rig.materials.armorMat.color.setHex(profile.armorColor);
  rig.materials.suitMat.color.setHex(profile.suitColor);
  rig.materials.accentMat.color.setHex(profile.accentColor);
  rig.materials.accentMat.emissive.setHex(profile.accentColor);
  rig.materials.capeMat.color.setHex(profile.capeColor);

  if (rig.activeCharId === profile.id) return;
  rig.activeCharId = profile.id;
  const token = ++rig.loadToken;
  const url = characterGlbUrl(profile.id);

  void cloneSkinnedGlb(url, 'Idle', !rig.isSoftwareGl)
    .then((loaded) => {
      if (rig.loadToken !== token) {
        loaded.mixer.stopAllAction();
        return;
      }
      if (rig.activeGlb) {
        rig.activeGlb.mixer.stopAllAction();
      }
      rig.glbHolder.clear();
      loaded.root.scale.setScalar(1.0);
      // PBR Soldier.glb operatives face -Z in source file; rotate PI around Y to face +Z forward
      loaded.root.rotation.y = Math.PI;
      rig.glbHolder.add(loaded.root);
      rig.activeGlb = loaded;
      rig.bones = extractMixamoBones(loaded.root);
      rig.activeAnimKey = 'idle';
      rig.fallbackGroup.visible = false;
    })
    .catch(() => {
      // Keep procedural fallback if offline
    });
}

export function syncHeroWeaponVisual(rig: HeroRig, weapon: WeaponId) {
  if (rig.activeWeaponId !== weapon) {
    rig.activeWeaponId = weapon;
    configureWeaponTipPositions(rig, weapon);
    const lMat = rig.adsLaser.material as THREE.LineBasicMaterial;
    lMat.color.setHex(weapon === 'railgun' ? 0x38bdf8 : 0xef4444);
  }
  if (weapon === 'rope') {
    rig.weaponMount.visible = false;
    rig.muzzleFlashGroup.visible = false;
    rig.muzzleLight.intensity = 0;
    rig.adsLaser.visible = false;
    return;
  }
  rig.weaponMount.visible = true;

  for (const key of Object.keys(rig.glbWeaponMeshes) as WeaponId[]) {
    const obj = rig.glbWeaponMeshes[key];
    if (obj) obj.visible = false;
  }

  const cached = rig.glbWeaponMeshes[weapon];
  if (cached) {
    cached.visible = true;
    rig.weaponMesh.visible = false;
    return;
  }

  // Fallback scale while GLB gun streams
  rig.weaponMesh.visible = true;
  if (weapon === 'pistol') {
    rig.weaponMesh.scale.set(0.75, 0.85, 0.62);
  } else if (weapon === 'smg') {
    rig.weaponMesh.scale.set(0.95, 1.0, 1.0);
  } else if (weapon === 'shotgun') {
    rig.weaponMesh.scale.set(1.1, 1.1, 1.4);
  } else if (weapon === 'rifle') {
    rig.weaponMesh.scale.set(1.0, 1.15, 1.55);
  } else if (weapon === 'sniper') {
    rig.weaponMesh.scale.set(1.0, 1.1, 2.05);
  } else {
    rig.weaponMesh.scale.set(1.2, 1.2, 1.75);
  }

  const urlMap: Record<Exclude<WeaponId, 'rope'>, { url: string; scale: number }> = {
    pistol: { url: GLB_MODELS.weapons.pistol, scale: 0.16 },
    smg: { url: GLB_MODELS.weapons.smg, scale: 0.15 },
    shotgun: { url: GLB_MODELS.weapons.shotgun, scale: 0.16 },
    rifle: { url: GLB_MODELS.weapons.smg, scale: 0.21 },
    sniper: { url: GLB_MODELS.weapons.railgun, scale: 0.5 },
    railgun: { url: GLB_MODELS.weapons.railgun, scale: 0.44 },
  };
  const spec = urlMap[weapon];
  const token = ++rig.weaponToken;

  void cloneStaticGlb(spec.url, !rig.isSoftwareGl, false)
    .then((gunObj) => {
      // Long axis is +X; rotate -PI/2 around Y so muzzle points forward (+Z)
      gunObj.rotation.y = -Math.PI / 2;
      gunObj.scale.setScalar(spec.scale);
      gunObj.visible = rig.activeWeaponId === weapon && rig.weaponToken === token;
      rig.glbWeaponMeshes[weapon] = gunObj;
      rig.weaponRecoilPivot.add(gunObj);
      if (gunObj.visible) {
        rig.weaponMesh.visible = false;
      }
    })
    .catch(() => {
      // Keep fallback weapon mesh if offline
    });
}

export function getHeroMuzzleWorldPosition(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
  rig.root.updateMatrixWorld(true);
  if (rig.weaponMount.visible) {
    rig.muzzleTip.getWorldPosition(out);
  } else {
    rig.gauntletTip.getWorldPosition(out);
  }
  return out;
}

export function triggerHeroFireAnimation(rig: HeroRig, weapon: WeaponId): FireAnimSample {
  // Weapon-specific spring recoil impulse (backwards kick + upward muzzle climb + subtle twist)
  if (weapon === 'pistol') {
    rig.recoilVelZ -= 1.55;
    rig.recoilVelPitch -= 4.2;
    rig.recoilRoll = (Math.random() - 0.5) * 0.14;
    rig.muzzleFlashDuration = 0.048;
  } else if (weapon === 'smg') {
    rig.recoilVelZ -= 1.25;
    rig.recoilVelPitch -= 2.8;
    rig.recoilRoll = (Math.random() - 0.5) * 0.12;
    rig.muzzleFlashDuration = 0.042;
  } else if (weapon === 'shotgun') {
    rig.recoilVelZ -= 3.2;
    rig.recoilVelPitch -= 7.8;
    rig.recoilRoll = (Math.random() - 0.5) * 0.24;
    rig.muzzleFlashDuration = 0.075;
  } else if (weapon === 'rifle') {
    rig.recoilVelZ -= 1.65;
    rig.recoilVelPitch -= 3.6;
    rig.recoilRoll = (Math.random() - 0.5) * 0.1;
    rig.muzzleFlashDuration = 0.05;
  } else if (weapon === 'sniper') {
    rig.recoilVelZ -= 4.2;
    rig.recoilVelPitch -= 9.5;
    rig.recoilRoll = (Math.random() - 0.5) * 0.16;
    rig.muzzleFlashDuration = 0.088;
  } else if (weapon === 'railgun') {
    rig.recoilVelZ -= 3.6;
    rig.recoilVelPitch -= 6.5;
    rig.recoilRoll = 0;
    rig.muzzleFlashDuration = 0.095;
  }

  rig.muzzleFlashTimer = rig.muzzleFlashDuration;
  rig.muzzleFlashGroup.visible = true;
  const flashScale =
    weapon === 'shotgun'
      ? 1.55
      : weapon === 'railgun'
        ? 1.75
        : weapon === 'smg'
          ? 0.95
          : 0.85;
  rig.muzzleFlashGroup.scale.setScalar(flashScale * (0.85 + Math.random() * 0.35));
  rig.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
  const fMat = (rig.muzzleFlashGroup.children[0] as THREE.Mesh)
    .material as THREE.MeshBasicMaterial;
  fMat.color.setHex(weapon === 'railgun' ? 0x38bdf8 : 0xffd27d);
  rig.muzzleLight.color.setHex(weapon === 'railgun' ? 0x38bdf8 : 0xffb44c);
  rig.muzzleLight.intensity = weapon === 'shotgun' || weapon === 'railgun' ? 9.5 : 6.0;

  rig.root.updateMatrixWorld(true);
  const muzzleWorld = new THREE.Vector3();
  const ejectWorld = new THREE.Vector3();
  rig.muzzleTip.getWorldPosition(muzzleWorld);
  rig.ejectPort.getWorldPosition(ejectWorld);
  rig.root.getWorldQuaternion(_tmpQuat);
  // Hero faces +Z; hero's right side is -X in local space
  _tmpRight.set(-1, 0.25, -0.15).applyQuaternion(_tmpQuat).normalize();

  return {
    muzzleWorld,
    ejectWorld,
    rightWorld: _tmpRight.clone(),
  };
}

function switchHeroGlbAnim(rig: HeroRig, next: HeroAnimKey) {
  if (!rig.activeGlb || rig.activeAnimKey === next) return;
  const preferred: Record<HeroAnimKey, string[]> = {
    idle: ['Idle', 'idle'],
    walk: ['Walk', 'walk'],
    sprint: ['Run', 'run', 'sprint'],
    jump: ['Run', 'run', 'Idle', 'idle'],
  };
  const nextAction = findAnimAction(rig.activeGlb.actions, preferred[next]);
  const prevAction = findAnimAction(rig.activeGlb.actions, preferred[rig.activeAnimKey]);
  if (nextAction && nextAction !== prevAction) {
    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prevAction) {
      prevAction.crossFadeTo(nextAction, 0.16, false);
    }
  }
  rig.activeAnimKey = next;
}

function applyBoneEulerDelta(
  bone: THREE.Object3D | null,
  rx: number,
  ry: number,
  rz: number,
  weight: number
) {
  if (!bone || weight <= 0.001) return;
  _euler.set(rx * weight, ry * weight, rz * weight, 'YXZ');
  _qOffset.setFromEuler(_euler);
  bone.quaternion.multiply(_qOffset);
}

export function animateHeroRig(
  rig: HeroRig,
  time: number,
  speed: number,
  verticalVel: number,
  grounded: boolean,
  swinging: boolean,
  ropeDirLocal: THREE.Vector3 | null,
  aimingGun: boolean,
  dt: number,
  aimPitch = 0,
  reloading = false,
  reloadProgress = 0,
  aimWorldDist = 45,
  adsActive = false,
  isSwimming = false
) {
  // Update spring-damped recoil kickback & recovery
  const springK = 185;
  const dampC = 22;
  const accelZ = -springK * rig.recoilPosZ - dampC * rig.recoilVelZ;
  rig.recoilVelZ += accelZ * dt;
  rig.recoilPosZ = THREE.MathUtils.clamp(rig.recoilPosZ + rig.recoilVelZ * dt, -0.22, 0.06);

  const accelPitch = -170 * rig.recoilPitch - 20 * rig.recoilVelPitch;
  rig.recoilVelPitch += accelPitch * dt;
  rig.recoilPitch = THREE.MathUtils.clamp(rig.recoilPitch + rig.recoilVelPitch * dt, -0.45, 0.12);
  rig.recoilRoll = THREE.MathUtils.lerp(rig.recoilRoll, 0, 1 - Math.exp(-16 * dt));

  // Decay volumetric muzzle flash & dynamic muzzle PointLight
  if (rig.muzzleFlashTimer > 0) {
    rig.muzzleFlashTimer = Math.max(0, rig.muzzleFlashTimer - dt);
    const t = rig.muzzleFlashTimer / Math.max(0.001, rig.muzzleFlashDuration);
    rig.muzzleFlashGroup.visible = t > 0.02;
    rig.muzzleLight.intensity = t * 7.5;
  } else {
    rig.muzzleFlashGroup.visible = false;
    rig.muzzleLight.intensity = 0;
  }

  // Smooth aiming stance blend (disable aiming/weapons while swimming!)
  const targetAim = aimingGun && !reloading && !swinging && !isSwimming ? 1 : 0;
  rig.aimBlend = THREE.MathUtils.lerp(rig.aimBlend, targetAim, 1 - Math.exp(-14 * dt));

  // Reload arc (sin wave dip & magazine tilt)
  const reloadArc = reloading && !isSwimming ? Math.sin(THREE.MathUtils.clamp(reloadProgress, 0, 1) * Math.PI) : 0;

  // Hide weapon completely while swimming in deep water
  if (isSwimming) {
    rig.weaponMount.visible = false;
    rig.muzzleFlashGroup.visible = false;
    rig.muzzleLight.intensity = 0;
    rig.adsLaser.visible = false;
  } else if (rig.activeWeaponId !== 'rope') {
    rig.weaponMount.visible = true;
  }

  // Drive rigged PBR GLB character animation mixer + procedural Mixamo upper-body aiming/firing/swimming pose
  if (rig.activeGlb) {
    const desired: HeroAnimKey = isSwimming
      ? speed > 0.6
        ? 'sprint'
        : 'idle'
      : !grounded || swinging
        ? 'jump'
        : speed > 8.5
          ? 'sprint'
          : speed > 0.7
            ? 'walk'
            : 'idle';
    switchHeroGlbAnim(rig, desired);
    rig.activeGlb.mixer.update(dt * (isSwimming ? 1.15 : 1.0));

    // Realistic Swimming Posture & Freestyle Crawl / Treading Water!
    if (isSwimming) {
      const swimMove = speed > 0.65;
      const targetPitchX = swimMove ? 1.24 : -0.14; // Horizontal freestyle crawl vs slight upright tread
      const targetRollZ = swimMove ? Math.sin(time * 4.4) * 0.16 : Math.sin(time * 1.9) * 0.04;
      const targetOffsetY = swimMove ? -0.22 + Math.sin(time * 4.4) * 0.06 : -0.35 + Math.sin(time * 2.2) * 0.07;

      rig.glbHolder.rotation.x = THREE.MathUtils.lerp(rig.glbHolder.rotation.x, targetPitchX, 1 - Math.exp(-8 * dt));
      rig.glbHolder.rotation.z = THREE.MathUtils.lerp(rig.glbHolder.rotation.z, targetRollZ, 1 - Math.exp(-8 * dt));
      rig.glbHolder.position.y = THREE.MathUtils.lerp(rig.glbHolder.position.y, targetOffsetY, 1 - Math.exp(-8 * dt));

      if (swimMove) {
        const stroke = time * 4.8;
        applyBoneEulerDelta(rig.bones.rightArm, Math.sin(stroke) * 1.15 + 0.65, 0.25, -0.55 - Math.cos(stroke) * 0.5, 1.0);
        applyBoneEulerDelta(rig.bones.leftArm, Math.sin(stroke + Math.PI) * 1.15 - 0.65, -0.25, 0.55 + Math.cos(stroke + Math.PI) * 0.5, 1.0);
        applyBoneEulerDelta(rig.bones.head, -0.95, Math.sin(stroke) * 0.28, 0, 1.0);
      } else {
        const scull = time * 2.8;
        applyBoneEulerDelta(rig.bones.rightArm, 0.3 + Math.sin(scull) * 0.25, 0.35, -0.45, 0.9);
        applyBoneEulerDelta(rig.bones.leftArm, -0.3 - Math.sin(scull) * 0.25, -0.35, 0.45, 0.9);
      }
      return;
    }

    // Reset swimming transform cleanly when climbing back on land
    rig.glbHolder.rotation.z = THREE.MathUtils.lerp(rig.glbHolder.rotation.z, 0, 1 - Math.exp(-12 * dt));
    rig.glbHolder.position.y = THREE.MathUtils.lerp(rig.glbHolder.position.y, 0, 1 - Math.exp(-12 * dt));

    const hasGun = rig.activeWeaponId !== 'rope';
    const isTwoHanded = rig.activeWeaponId !== 'pistol';
    const clampedPitch = THREE.MathUtils.clamp(aimPitch, -0.68, 0.58);
    const recoilSpine = rig.recoilPitch * 0.42;

    // Post-mixer procedural Mixamo skeletal aiming & firing animation:
    // Spine1/Spine2/Head axes: +X=left, +Y=up, +Z=forward -> -aimPitch pitches chest/head upward!
    if (hasGun) {
      const stanceW = Math.max(rig.aimBlend, reloadArc * 0.65);
      // Slight tactical Weaver torso twist & vertical aim tracking + firing shoulder recoil
      applyBoneEulerDelta(
        rig.bones.spine1,
        -clampedPitch * 0.25 + recoilSpine * 0.4,
        0.14 * rig.aimBlend,
        0,
        stanceW
      );
      applyBoneEulerDelta(
        rig.bones.spine2,
        -clampedPitch * 0.38 + recoilSpine * 0.85 + reloadArc * 0.14,
        0.24 * rig.aimBlend,
        0,
        stanceW
      );
      applyBoneEulerDelta(
        rig.bones.head,
        -clampedPitch * 0.35 + reloadArc * 0.2,
        -0.28 * rig.aimBlend,
        -0.06 * rig.aimBlend,
        stanceW
      );

      // RightArm axes: local +X=up, +Y=right(-1,0,0), +Z=forward -> +X swings arm forward, -Z lifts arm up
      const armPitchLift = -clampedPitch * 0.52 + rig.recoilPitch * 0.55;
      if (rig.aimBlend > 0.01) {
        applyBoneEulerDelta(
          rig.bones.rightArm,
          1.18,
          0.12,
          -0.68 + armPitchLift - reloadArc * 0.35,
          rig.aimBlend
        );
        applyBoneEulerDelta(
          rig.bones.rightForeArm,
          0.32 + rig.recoilPitch * 0.35,
          0.0,
          isTwoHanded ? -0.35 : -0.18,
          rig.aimBlend
        );

        // LeftArm axes: local +X=up, +Y=left(+1,0,0), +Z=backward -> -X swings arm forward, +Z lifts arm up
        applyBoneEulerDelta(
          rig.bones.leftArm,
          isTwoHanded ? -1.32 : -1.16,
          -0.22,
          (isTwoHanded ? 0.52 : 0.42) - armPitchLift * 0.85,
          rig.aimBlend
        );
        applyBoneEulerDelta(
          rig.bones.leftForeArm,
          isTwoHanded ? -0.82 : -0.68,
          0.0,
          isTwoHanded ? 0.35 : 0.25,
          rig.aimBlend
        );
      } else if (reloading) {
        // Reload arm tuck motion
        applyBoneEulerDelta(rig.bones.rightArm, 0.72, 0.1, -0.38, reloadArc);
        applyBoneEulerDelta(rig.bones.rightForeArm, 0.65, 0, -0.25, reloadArc);
        applyBoneEulerDelta(
          rig.bones.leftArm,
          -0.95,
          -0.18,
          0.25 + Math.sin(reloadProgress * Math.PI * 2) * 0.28,
          reloadArc
        );
        applyBoneEulerDelta(rig.bones.leftForeArm, -0.95, 0, 0.2, reloadArc);
      }
    }

    // Subtle sprint lean
    const targetLean = rig.aimBlend > 0.3 ? 0 : swinging ? 0.16 : Math.min(0.12, speed * 0.007);
    rig.glbHolder.rotation.x = THREE.MathUtils.lerp(
      rig.glbHolder.rotation.x,
      targetLean,
      1 - Math.exp(-10 * dt)
    );

    // Position tactical weapon firmly inside right hand bone (100% locked when idle — zero air gap!)
    const swayX = Math.sin(time * (speed > 0.8 ? 8.5 : 2.1)) * (adsActive ? 0.004 : 0.008);
    const swayY = Math.cos(time * (speed > 0.8 ? 17.0 : 4.2)) * (adsActive ? 0.004 : 0.007);

    let aimX = -0.17 + swayX;
    let aimY = 1.43 - reloadArc * 0.18 + swayY;
    let aimZ = 0.56 - reloadArc * 0.1;

    if (rig.bones.rightHand && !reloading) {
      rig.glbHolder.updateMatrixWorld(true);
      rig.bones.rightHand.getWorldPosition(_handWorld);
      _handLocal.copy(_handWorld);
      rig.root.worldToLocal(_handLocal);
      // Slight palm grip seat so gun handle sits solidly inside the closed right fist
      const handX = _handLocal.x;
      const handY = _handLocal.y - 0.03;
      const handZ = _handLocal.z + 0.03;
      rig.weaponMount.position.set(
        THREE.MathUtils.lerp(handX, aimX, rig.aimBlend),
        THREE.MathUtils.lerp(handY, aimY, rig.aimBlend),
        THREE.MathUtils.lerp(handZ, aimZ, rig.aimBlend)
      );
    } else {
      rig.weaponMount.position.set(
        THREE.MathUtils.lerp(-0.26, aimX, rig.aimBlend),
        THREE.MathUtils.lerp(0.95, aimY, rig.aimBlend),
        THREE.MathUtils.lerp(0.18, aimZ, rig.aimBlend)
      );
    }

    // Idle low-carry angle points slightly downward along relaxed wrist; aiming levels cleanly to aimPitch
    const desiredWeaponPitch = reloading
      ? 0.58 * reloadArc
      : THREE.MathUtils.lerp(0.62, -clampedPitch, rig.aimBlend);
    const desiredWeaponYaw = reloading ? 0.55 * reloadArc : THREE.MathUtils.lerp(0.1, 0.0, rig.aimBlend);
    const desiredWeaponRoll = reloading ? -0.48 * reloadArc : 0;

    rig.weaponMount.rotation.order = 'YXZ';
    rig.weaponMount.rotation.x = THREE.MathUtils.lerp(
      rig.weaponMount.rotation.x,
      desiredWeaponPitch,
      1 - Math.exp(-16 * dt)
    );
    rig.weaponMount.rotation.y = THREE.MathUtils.lerp(
      rig.weaponMount.rotation.y,
      desiredWeaponYaw,
      1 - Math.exp(-16 * dt)
    );
    rig.weaponMount.rotation.z = THREE.MathUtils.lerp(
      rig.weaponMount.rotation.z,
      desiredWeaponRoll,
      1 - Math.exp(-16 * dt)
    );

    // Apply crisp spring-damped firing recoil on inner pivot
    rig.weaponRecoilPivot.position.set(0, -rig.recoilPitch * 0.04, rig.recoilPosZ);
    rig.weaponRecoilPivot.rotation.set(rig.recoilPitch, 0, rig.recoilRoll);

    // Tactical ADS laser beam length scaled to actual aim target distance
    const showLaser = hasGun && adsActive && !reloading && !swinging;
    rig.adsLaser.visible = showLaser;
    if (showLaser) {
      rig.adsLaser.scale.set(1, 1, THREE.MathUtils.clamp(aimWorldDist, 1.5, 120));
    }
    return;
  }

  // Fallback animation while initial GLB streams (including realistic freestyle swimming & idle hand seating)
  const lerpAlpha = 1 - Math.exp(-14 * dt);

  if (isSwimming) {
    const swimMove = speed > 0.65;
    if (swimMove) {
      const stroke = time * 5.2;
      rig.fallbackGroup.rotation.x = THREE.MathUtils.lerp(rig.fallbackGroup.rotation.x, 1.32, lerpAlpha);
      rig.fallbackGroup.rotation.z = Math.sin(stroke) * 0.14;
      rig.rightArm.rotation.x = -Math.PI * 0.5 + Math.sin(stroke) * 1.4;
      rig.leftArm.rotation.x = -Math.PI * 0.5 + Math.sin(stroke + Math.PI) * 1.4;
      rig.leftLeg.rotation.x = Math.sin(stroke * 2.2) * 0.42;
      rig.rightLeg.rotation.x = -Math.sin(stroke * 2.2) * 0.42;
    } else {
      const scull = time * 2.8;
      rig.fallbackGroup.rotation.x = THREE.MathUtils.lerp(rig.fallbackGroup.rotation.x, -0.1, lerpAlpha);
      rig.fallbackGroup.rotation.z = 0;
      rig.rightArm.rotation.x = -0.35 + Math.sin(scull) * 0.35;
      rig.leftArm.rotation.x = -0.35 - Math.sin(scull) * 0.35;
      rig.leftLeg.rotation.x = Math.sin(scull * 1.6) * 0.25;
      rig.rightLeg.rotation.x = -Math.sin(scull * 1.6) * 0.25;
    }
    rig.adsLaser.visible = false;
    return;
  }
  rig.fallbackGroup.rotation.x = THREE.MathUtils.lerp(rig.fallbackGroup.rotation.x, 0, lerpAlpha);
  rig.fallbackGroup.rotation.z = THREE.MathUtils.lerp(rig.fallbackGroup.rotation.z, 0, lerpAlpha);

  if (swinging && ropeDirLocal) {
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -Math.PI * 0.82, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0.45, lerpAlpha);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0.42, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -0.28, lerpAlpha);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.25, lerpAlpha);
  } else if (!grounded) {
    const dive = THREE.MathUtils.clamp(-verticalVel * 0.03, -0.35, 0.45);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, dive, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.65, lerpAlpha);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(
      rig.rightArm.rotation.x,
      aimingGun ? -Math.PI / 2 - aimPitch : -0.65,
      lerpAlpha
    );
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -0.35, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0.3, lerpAlpha);
  } else if (speed > 0.8) {
    const strideFreq = 7.5 + speed * 0.45;
    const swingAmp = Math.min(0.85, 0.25 + speed * 0.035);
    const phase = time * strideFreq;
    rig.leftLeg.rotation.x = Math.sin(phase) * swingAmp;
    rig.rightLeg.rotation.x = -Math.sin(phase) * swingAmp;
    rig.leftArm.rotation.x = aimingGun
      ? THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.15 - aimPitch, lerpAlpha)
      : -Math.sin(phase) * swingAmp * 0.8;
    rig.rightArm.rotation.x = aimingGun
      ? THREE.MathUtils.lerp(rig.rightArm.rotation.x, -Math.PI / 2 - aimPitch, lerpAlpha)
      : Math.sin(phase) * swingAmp * 0.8;
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, Math.min(0.28, speed * 0.015), lerpAlpha);
  } else {
    const breath = Math.sin(time * 2.2) * 0.04;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(
      rig.leftArm.rotation.x,
      aimingGun ? -1.15 - aimPitch : breath,
      lerpAlpha
    );
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(
      rig.rightArm.rotation.x,
      aimingGun ? -Math.PI / 2 - aimPitch : -breath,
      lerpAlpha
    );
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0, lerpAlpha);
  }

  // Keep fallback gun seated directly at right hand tip
  rig.weaponMount.position.set(
    -0.35,
    aimingGun ? 1.48 : 0.94,
    aimingGun ? 0.52 : 0.08
  );
  rig.weaponMount.rotation.set(aimingGun ? -aimPitch : 1.1, 0, 0);
  rig.weaponRecoilPivot.position.set(0, -rig.recoilPitch * 0.04, rig.recoilPosZ);
  rig.weaponRecoilPivot.rotation.set(rig.recoilPitch, 0, rig.recoilRoll);
  rig.adsLaser.visible = false;

  const capeLift = Math.min(1.15, 0.14 + speed * 0.032 + Math.abs(verticalVel) * 0.015);
  const capeFlutter = Math.sin(time * (6 + speed * 0.4)) * (0.06 + speed * 0.004);
  rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, capeLift + capeFlutter, lerpAlpha);
}
