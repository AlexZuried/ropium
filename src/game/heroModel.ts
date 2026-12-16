import * as THREE from 'three';
import { createContactShadowTexture } from './textures';

export interface HeroRig {
  root: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Mesh;
  gauntletTip: THREE.Object3D;
  contactShadow: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

export function createHeroRig(isSoftwareGl: boolean): HeroRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  // Materials with clear roughness/metalness contrast
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
    metalness: 0.18,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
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
  const visorMat = new THREE.MeshStandardMaterial({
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
  disposables.push(suitMat, armorMat, goldTrimMat, visorMat, capeMat);

  // Pelvis / Hips (bottom-center pivot at y=0, legs extend down from y=0.88)
  const pelvisGeo = new THREE.BoxGeometry(0.48, 0.22, 0.3);
  const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
  pelvis.position.y = 0.88;
  root.add(pelvis);
  disposables.push(pelvisGeo);

  // Legs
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
  root.add(leftLeg, rightLeg);

  // Torso group
  const torso = new THREE.Group();
  torso.position.y = 0.96;
  root.add(torso);

  const chestGeo = new THREE.BoxGeometry(0.56, 0.62, 0.34);
  const chest = new THREE.Mesh(chestGeo, armorMat);
  chest.position.y = 0.32;
  chest.castShadow = !isSoftwareGl;
  torso.add(chest);

  const reactorGeo = new THREE.OctahedronGeometry(0.1, 0);
  const reactor = new THREE.Mesh(reactorGeo, visorMat);
  reactor.position.set(0, 0.36, 0.18);
  torso.add(reactor);

  const pauldronGeo = new THREE.BoxGeometry(0.22, 0.18, 0.32);
  const pLeft = new THREE.Mesh(pauldronGeo, goldTrimMat);
  pLeft.position.set(-0.36, 0.56, 0);
  const pRight = new THREE.Mesh(pauldronGeo, goldTrimMat);
  pRight.position.set(0.36, 0.56, 0);
  torso.add(pLeft, pRight);

  // Head + Visor
  const headGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const head = new THREE.Mesh(headGeo, armorMat);
  head.position.set(0, 0.82, 0);
  head.castShadow = !isSoftwareGl;
  const visorGeo = new THREE.BoxGeometry(0.3, 0.09, 0.16);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.84, 0.14);
  torso.add(head, visor);

  disposables.push(chestGeo, reactorGeo, pauldronGeo, headGeo, visorGeo);

  // Arms + Rope Launcher Gauntlet on right wrist
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.46, 4, 8);
  const gauntletGeo = new THREE.CylinderGeometry(0.11, 0.095, 0.24, 10);
  disposables.push(armGeo, gauntletGeo);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.54, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, suitMat);
  leftArmMesh.position.y = -0.26;
  leftArm.add(leftArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.54, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, suitMat);
  rightArmMesh.position.y = -0.26;
  const gauntlet = new THREE.Mesh(gauntletGeo, goldTrimMat);
  gauntlet.position.y = -0.46;
  const gauntletTip = new THREE.Object3D();
  gauntletTip.position.set(0, -0.58, 0.08);
  rightArm.add(rightArmMesh, gauntlet, gauntletTip);
  torso.add(leftArm, rightArm);

  // Dynamic Hero Cape
  const capeGeo = new THREE.PlaneGeometry(0.56, 1.05, 2, 4);
  capeGeo.translate(0, -0.52, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 0.58, -0.19);
  torso.add(cape);
  disposables.push(capeGeo);

  // Soft Ground Contact Shadow (follows ground beneath hero)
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
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    gauntletTip,
    contactShadow,
    disposables,
  };
}

export function animateHeroRig(
  rig: HeroRig,
  time: number,
  speed: number,
  verticalVel: number,
  grounded: boolean,
  swinging: boolean,
  ropeDirLocal: THREE.Vector3 | null,
  dt: number
) {
  const lerpAlpha = 1 - Math.exp(-14 * dt);

  if (swinging && ropeDirLocal) {
    // Hero raises grappling arm toward rope anchor and tucks legs dynamically
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -Math.PI * 0.82, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0.45, lerpAlpha);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0.42, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -0.28, lerpAlpha);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.25, lerpAlpha);
  } else if (!grounded) {
    // Airborne leap / dive pose
    const dive = THREE.MathUtils.clamp(-verticalVel * 0.03, -0.35, 0.45);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, dive, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.65, lerpAlpha);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.65, lerpAlpha);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -0.35, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0.3, lerpAlpha);
  } else if (speed > 0.8) {
    // Sprint / Run cycle
    const strideFreq = 7.5 + speed * 0.45;
    const swingAmp = Math.min(0.85, 0.25 + speed * 0.035);
    const phase = time * strideFreq;
    rig.leftLeg.rotation.x = Math.sin(phase) * swingAmp;
    rig.rightLeg.rotation.x = -Math.sin(phase) * swingAmp;
    rig.leftArm.rotation.x = -Math.sin(phase) * swingAmp * 0.8;
    rig.rightArm.rotation.x = Math.sin(phase) * swingAmp * 0.8;
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, Math.min(0.28, speed * 0.015), lerpAlpha);
  } else {
    // Idle breathing
    const breath = Math.sin(time * 2.2) * 0.04;
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, lerpAlpha);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, lerpAlpha);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, breath, lerpAlpha);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -breath, lerpAlpha);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0, lerpAlpha);
  }

  // Cape billow physics approximation
  const capeLift = Math.min(1.15, 0.14 + speed * 0.032 + Math.abs(verticalVel) * 0.015);
  const capeFlutter = Math.sin(time * (6 + speed * 0.4)) * (0.06 + speed * 0.004);
  rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, capeLift + capeFlutter, lerpAlpha);
}
