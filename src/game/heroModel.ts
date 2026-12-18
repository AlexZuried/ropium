import * as THREE from 'three';
import type { CharacterId, CharacterProfile, WeaponId } from './gameConfig';
import {
  cloneSkinnedGlb,
  cloneStaticGlb,
  findAnimAction,
  GLB_MODELS,
  type LoadedAnimatedGlb,
} from './glbLoader';
import { createContactShadowTexture } from './textures';

type HeroAnimKey = 'idle' | 'walk' | 'sprint' | 'jump';

export interface HeroRig {
  root: THREE.Group;
  fallbackGroup: THREE.Group;
  glbHolder: THREE.Group;
  weaponMount: THREE.Group;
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
  activeAnimKey: HeroAnimKey;
  activeCharId: CharacterId | null;
  activeWeaponId: WeaponId;
  glbWeaponMeshes: Partial<Record<WeaponId, THREE.Object3D>>;
  loadToken: number;
  weaponToken: number;
  disposables: Array<{ dispose: () => void }>;
}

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

export function createHeroRig(isSoftwareGl: boolean): HeroRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const fallbackGroup = new THREE.Group();
  const glbHolder = new THREE.Group();
  root.add(fallbackGroup, glbHolder);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
    metalness: 0.18,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.28,
    metalness: 0.65,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.7,
    roughness: 0.1,
    metalness: 0.9,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.8,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.3,
    metalness: 0.85,
  });
  disposables.push(suitMat, armorMat, goldTrimMat, accentMat, capeMat, gunMat);

  // Fallback articulated hero visible only during the brief initial GLB load
  const pelvisGeo = new THREE.BoxGeometry(0.48, 0.22, 0.3);
  const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
  pelvis.position.y = 0.88;
  fallbackGroup.add(pelvis);
  disposables.push(pelvisGeo);

  const legGeo = new THREE.CapsuleGeometry(0.11, 0.52, 4, 8);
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

  const chestGeo = new THREE.BoxGeometry(0.56, 0.62, 0.34);
  const chest = new THREE.Mesh(chestGeo, armorMat);
  chest.position.y = 0.32;
  chest.castShadow = !isSoftwareGl;
  torso.add(chest);

  const headGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const head = new THREE.Mesh(headGeo, armorMat);
  head.position.set(0, 0.82, 0);
  head.castShadow = !isSoftwareGl;
  const visorGeo = new THREE.BoxGeometry(0.3, 0.09, 0.16);
  const visor = new THREE.Mesh(visorGeo, accentMat);
  visor.position.set(0, 0.84, 0.14);
  torso.add(head, visor);

  disposables.push(chestGeo, headGeo, visorGeo);

  const armGeo = new THREE.CapsuleGeometry(0.085, 0.46, 4, 8);
  const gunGeo = new THREE.BoxGeometry(0.1, 0.14, 0.55);
  disposables.push(armGeo, gunGeo);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.54, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, suitMat);
  leftArmMesh.position.y = -0.26;
  leftArm.add(leftArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.54, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, suitMat);
  rightArmMesh.position.y = -0.26;
  rightArm.add(rightArmMesh);
  torso.add(leftArm, rightArm);

  // Grapple gauntlet origin & 3D GTA weapon mount live directly on hero root so they work with rigged GLB characters
  const gauntletTip = new THREE.Object3D();
  gauntletTip.position.set(0.36, 1.32, 0.34);
  root.add(gauntletTip);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.32, 1.24, 0.44);
  root.add(weaponMount);

  const weaponMesh = new THREE.Mesh(gunGeo, gunMat);
  weaponMesh.position.set(0, 0, 0.12);
  weaponMount.add(weaponMesh);

  const capeGeo = new THREE.PlaneGeometry(0.56, 1.05, 2, 4);
  capeGeo.translate(0, -0.52, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 0.58, -0.19);
  torso.add(cape);
  disposables.push(capeGeo);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  disposables.push(shadowTex, shadowGeo, shadowMat);

  return {
    root,
    fallbackGroup,
    glbHolder,
    weaponMount,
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
    activeAnimKey: 'idle',
    activeCharId: null,
    activeWeaponId: 'pistol',
    glbWeaponMeshes: {},
    loadToken: 0,
    weaponToken: 0,
    disposables,
  };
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

  void cloneSkinnedGlb(url, 'idle', !rig.isSoftwareGl)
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
      rig.glbHolder.add(loaded.root);
      rig.activeGlb = loaded;
      rig.activeAnimKey = 'idle';
      rig.fallbackGroup.visible = false;
    })
    .catch(() => {
      // Keep procedural fallback if offline
    });
}

export function syncHeroWeaponVisual(rig: HeroRig, weapon: WeaponId) {
  rig.activeWeaponId = weapon;
  if (weapon === 'rope') {
    rig.weaponMount.visible = false;
    return;
  }
  rig.weaponMount.visible = true;

  // Hide any previously attached GLB weapons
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

  // Fallback scale while GLB gun loads
  rig.weaponMesh.visible = true;
  if (weapon === 'pistol') {
    rig.weaponMesh.scale.set(0.85, 0.9, 0.65);
  } else if (weapon === 'smg') {
    rig.weaponMesh.scale.set(1.0, 1.05, 1.05);
  } else if (weapon === 'shotgun') {
    rig.weaponMesh.scale.set(1.15, 1.15, 1.45);
  } else {
    rig.weaponMesh.scale.set(1.25, 1.25, 1.85);
  }

  const urlMap: Record<Exclude<WeaponId, 'rope'>, { url: string; scale: number }> = {
    pistol: { url: GLB_MODELS.weapons.pistol, scale: 0.16 },
    smg: { url: GLB_MODELS.weapons.smg, scale: 0.15 },
    shotgun: { url: GLB_MODELS.weapons.shotgun, scale: 0.16 },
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
      rig.weaponMount.add(gunObj);
      if (gunObj.visible) {
        rig.weaponMesh.visible = false;
      }
    })
    .catch(() => {
      // Keep fallback weapon mesh if offline
    });
}

function switchHeroGlbAnim(rig: HeroRig, next: HeroAnimKey) {
  if (!rig.activeGlb || rig.activeAnimKey === next) return;
  const preferred: Record<HeroAnimKey, string[]> = {
    idle: ['idle', 'Idle'],
    walk: ['walk', 'Walk'],
    sprint: ['run', 'Run', 'sprint'],
    jump: ['sneak_pose', 'jump', 'Jump', 'run'],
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

export function animateHeroRig(
  rig: HeroRig,
  time: number,
  speed: number,
  verticalVel: number,
  grounded: boolean,
  swinging: boolean,
  ropeDirLocal: THREE.Vector3 | null,
  aimingGun: boolean,
  dt: number
) {
  // Drive rigged GTA GLB character animation mixer
  if (rig.activeGlb) {
    const desired: HeroAnimKey =
      !grounded || swinging
        ? 'jump'
        : speed > 8.5
          ? 'sprint'
          : speed > 0.7
            ? 'walk'
            : 'idle';
    switchHeroGlbAnim(rig, desired);
    rig.activeGlb.mixer.update(dt);

    // Subtle dynamic lean & raised weapon stance while aiming/firing
    const targetPitch = aimingGun ? 0 : swinging ? 0.18 : Math.min(0.14, speed * 0.008);
    rig.glbHolder.rotation.x = THREE.MathUtils.lerp(rig.glbHolder.rotation.x, targetPitch, 1 - Math.exp(-10 * dt));
    rig.weaponMount.position.set(
      0.32,
      aimingGun ? 1.36 : 1.18 + Math.sin(time * 5.0) * (speed > 0.8 ? 0.04 : 0.01),
      aimingGun ? 0.56 : 0.42
    );
    rig.weaponMount.rotation.x = THREE.MathUtils.lerp(
      rig.weaponMount.rotation.x,
      aimingGun ? 0.0 : 0.18,
      1 - Math.exp(-12 * dt)
    );
    return;
  }

  // Fallback animation while initial GLB streams
  const lerpAlpha = 1 - Math.exp(-14 * dt);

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
      aimingGun ? -Math.PI / 2 : -0.65,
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
      ? THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.15, lerpAlpha)
      : -Math.sin(phase) * swingAmp * 0.8;
    rig.rightArm.rotation.x = aimingGun
      ? THREE.MathUtils.lerp(rig.rightArm.rotation.x, -Math.PI / 2, lerpAlpha)
      : Math.sin(phase) * swingAmp * 0.8;
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, Math.min(0.28, speed * 0.015), lerpAlpha);
  } else {
    const breath = Math.sin(time * 2.2) * 0.04;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(
      rig.leftArm.rotation.x,
      aimingGun ? -1.15 : breath,
      lerpAlpha
    );
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(
      rig.rightArm.rotation.x,
      aimingGun ? -Math.PI / 2 : -breath,
      lerpAlpha
    );
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0, lerpAlpha);
  }

  const capeLift = Math.min(1.15, 0.14 + speed * 0.032 + Math.abs(verticalVel) * 0.015);
  const capeFlutter = Math.sin(time * (6 + speed * 0.4)) * (0.06 + speed * 0.004);
  rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, capeLift + capeFlutter, lerpAlpha);
}
