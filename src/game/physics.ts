import * as THREE from 'three';
import {
  MAP_HALF_EXTENT,
  type BoatVehicle,
  type BuildingCollider,
  type DynamicPropBody,
  type EnergyCore,
  type ExplosiveBarrel,
  type HelicopterVehicle,
  type NpcCitizen,
  type ServiceZone,
  type SupplyPickup,
  type TankVehicle,
  type TrafficCar,
} from './city';
import {
  getCharacterProfile,
  getStorylineSpec,
  STORYLINES,
  WEAPON_ORDER,
  WEAPONS,
  type CharacterId,
  type DrivingMode,
  type StorylineId,
  type VehicleStyle,
  type WeaponId,
} from './gameConfig';
import { findNearestDryPoint, getSurfaceInfo } from './worldMapData';

export type VehicleType = 'car' | 'helicopter' | 'tank' | 'boat';

export interface ActiveVehicleRef {
  type: VehicleType;
  index: number;
  label: string;
  style?: VehicleStyle;
}

export interface TankShell {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
}

export type AimTargetKind = 'none' | 'world' | 'vehicle' | 'barrel' | 'hostile' | 'headshot';

export interface BulletImpact {
  pos: THREE.Vector3;
  kind: 'flesh' | 'metal' | 'concrete';
}

export interface BulletTracer {
  start: THREE.Vector3;
  end: THREE.Vector3;
  color: number;
  timer: number;
}

export interface InputControls {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  ropeHeld: boolean;
  reelHeld: boolean;
  jumpQueued: boolean;
  slamQueued: boolean;
  vehicleToggleQueued: boolean;
  ascendHeld: boolean;
  descendHeld: boolean;
  steerLeftHeld: boolean;
  steerRightHeld: boolean;
  gasHeld: boolean;
  brakeHeld: boolean;
  fireHeld: boolean;
  aimHeld: boolean;
  weaponSwitchQueued: boolean;
  reloadQueued: boolean;
  hornQueued: boolean;
}

export interface HeroPhysicsState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  grounded: boolean;
  isSwimming: boolean;
  groundY: number;
  ropeActive: boolean;
  ropeAnchor: THREE.Vector3;
  ropeRestLength: number;
  ropeTension: number;
  ropeShotFlashTimer: number;
  ropeShotTarget: THREE.Vector3;
  candidateHit: THREE.Vector3 | null;
  candidateNormal: THREE.Vector3 | null;
  coresCollected: number;
  totalCores: number;
  slamPendingImpact: boolean;
  shockwaveJustTriggered: THREE.Vector3 | null;
  explosions: Array<{ pos: THREE.Vector3; scale: number; kind: 'fire' | 'plasma' | 'slam' | 'splash' }>;
  waterSplashQueue: Array<{ pos: THREE.Vector3; scale: number }>;
  wakeFoamQueue: Array<{ pos: THREE.Vector3; scale: number }>;
  wreckSmokeQueue: Array<{ pos: THREE.Vector3; burning: boolean }>;
  justLatched: boolean;
  justJumped: boolean;
  justSwingReleased: boolean;
  justPickedCore: boolean;
  justFiredCannon: boolean;
  justFiredGun: WeaponId | null;
  justHitTarget: boolean;
  justReloaded: boolean;
  justHonked: boolean;
  justCompletedMission: boolean;
  justEnteredVehicle: boolean;
  justWasted: boolean;
  justRespawned: boolean;
  justCrashed: boolean;
  justScreeched: boolean;
  activeVehicle: ActiveVehicleRef | null;
  nearbyVehicle: ActiveVehicleRef | null;
  shells: TankShell[];
  waypoint: { x: number; z: number } | null;
  // ROPIUM RPG / Combat / Storyline state
  characterId: CharacterId;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  cash: number;
  wantedStars: number;
  wantedHeat: number;
  kills: number;
  damageFlash: number;
  wastedTimer: number;
  activeWeapon: WeaponId;
  ownedWeapons: Record<WeaponId, boolean>;
  ammo: Record<WeaponId, number>;
  reserveAmmo: Record<WeaponId, number>;
  fireCooldown: number;
  reloadTimer: number;
  reloadDuration: number;
  aimActive: boolean;
  aimPoint: THREE.Vector3;
  aimTargetKind: AimTargetKind;
  aimTargetDist: number;
  weaponBloom: number;
  recoilKickPitch: number;
  recoilKickYaw: number;
  aimAssistYaw: number;
  aimAssistPitch: number;
  hitMarkerTimer: number;
  headshotMarkerTimer: number;
  justHeadshot: boolean;
  bulletImpacts: BulletImpact[];
  tracers: BulletTracer[];
  storylineId: StorylineId;
  missionStage: number;
  killsAtStageStart: number;
  coresAtStageStart: number;
  bannerText: string;
  bannerTimer: number;
}

const GRAVITY = 24.0;
const HERO_RADIUS = 0.55;
const HERO_HEIGHT = 1.85;
const MAX_ROPE_RANGE = 175.0;

const _dir = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toAnchor = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _hitPt = new THREE.Vector3();
const _hitNormal = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _carQuatMat = new THREE.Matrix4();

function raycastBuildings(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  colliders: BuildingCollider[],
  outPoint: THREE.Vector3,
  outNormal: THREE.Vector3,
  minDist = 3.0
): number | null {
  let closestT = maxDist;
  let hitFound = false;

  const invX = dir.x !== 0 ? 1 / dir.x : 1e9;
  const invY = dir.y !== 0 ? 1 / dir.y : 1e9;
  const invZ = dir.z !== 0 ? 1 / dir.z : 1e9;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const tx1 = (b.minX - origin.x) * invX;
    const tx2 = (b.maxX - origin.x) * invX;
    let tmin = Math.min(tx1, tx2);
    let tmax = Math.max(tx1, tx2);
    let hitAxis = 0;
    let hitSign = tx1 < tx2 ? -1 : 1;

    const ty1 = (b.minY - origin.y) * invY;
    const ty2 = (b.maxY - origin.y) * invY;
    const tyMin = Math.min(ty1, ty2);
    const tyMax = Math.max(ty1, ty2);
    if (tyMin > tmin) {
      tmin = tyMin;
      hitAxis = 1;
      hitSign = ty1 < ty2 ? -1 : 1;
    }
    tmax = Math.min(tmax, tyMax);

    const tz1 = (b.minZ - origin.z) * invZ;
    const tz2 = (b.maxZ - origin.z) * invZ;
    const tzMin = Math.min(tz1, tz2);
    const tzMax = Math.max(tz1, tz2);
    if (tzMin > tmin) {
      tmin = tzMin;
      hitAxis = 2;
      hitSign = tz1 < tz2 ? -1 : 1;
    }
    tmax = Math.min(tmax, tzMax);

    if (tmax >= Math.max(0, tmin) && tmin > minDist && tmin < closestT) {
      closestT = tmin;
      hitFound = true;
      outPoint.copy(origin).addScaledVector(dir, tmin);
      outNormal.set(
        hitAxis === 0 ? hitSign : 0,
        hitAxis === 1 ? hitSign : 0,
        hitAxis === 2 ? hitSign : 0
      );
    }
  }

  return hitFound ? closestT : null;
}

export function findGrappleTarget(
  heroPos: THREE.Vector3,
  camYaw: number,
  camPitch: number,
  colliders: BuildingCollider[],
  outPoint: THREE.Vector3,
  outNormal: THREE.Vector3,
  cameraPos?: THREE.Vector3,
  cameraForward?: THREE.Vector3
): number | null {
  // ZERO-PARALLAX: cast strictly along the exact live camera crosshair ray!
  if (cameraPos && cameraForward) {
    _origin.copy(cameraPos);
    _dir.copy(cameraForward).normalize();
  } else {
    _origin.set(heroPos.x, heroPos.y + 1.55, heroPos.z);
    const cp = Math.cos(camPitch);
    _dir.set(-Math.sin(camYaw) * cp, Math.sin(camPitch), -Math.cos(camYaw) * cp).normalize();
  }

  const heroDistAlongRay =
    (heroPos.x - _origin.x) * _dir.x +
    (heroPos.y + 1.3 - _origin.y) * _dir.y +
    (heroPos.z - _origin.z) * _dir.z;
  const minT = Math.max(1.5, heroDistAlongRay + 1.2);

  const direct = raycastBuildings(_origin, _dir, MAX_ROPE_RANGE, colliders, outPoint, outNormal, minT);
  if (direct !== null) {
    return heroPos.distanceTo(outPoint);
  }

  // Tiny precision edge tolerance (< 2 deg) so roof corners remain responsive without latching off-screen!
  const rightX = Math.cos(camYaw);
  const rightZ = -Math.sin(camYaw);
  const microOffsets: Array<[number, number]> = [
    [0, 0.032],
    [0, -0.024],
    [0.028, 0.01],
    [-0.028, 0.01],
  ];
  for (let i = 0; i < microOffsets.length; i++) {
    const [rx, ry] = microOffsets[i];
    _camRight.set(_dir.x + rightX * rx, _dir.y + ry, _dir.z + rightZ * rx).normalize();
    const hit = raycastBuildings(_origin, _camRight, MAX_ROPE_RANGE, colliders, outPoint, outNormal, minT);
    if (hit !== null) {
      return heroPos.distanceTo(outPoint);
    }
  }

  return null;
}

function resolveAABBEntityCollision(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  radius: number,
  colliders: BuildingCollider[],
  bounce = 0.45
): boolean {
  let hitAny = false;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const exMinX = b.minX - radius;
    const exMaxX = b.maxX + radius;
    const exMinZ = b.minZ - radius;
    const exMaxZ = b.maxZ + radius;

    if (
      pos.x > exMinX &&
      pos.x < exMaxX &&
      pos.z > exMinZ &&
      pos.z < exMaxZ &&
      pos.y < b.maxY
    ) {
      hitAny = true;
      const penLeft = pos.x - exMinX;
      const penRight = exMaxX - pos.x;
      const penBack = pos.z - exMinZ;
      const penFront = exMaxZ - pos.z;

      const minPen = Math.min(penLeft, penRight, penBack, penFront);
      if (minPen === penLeft) {
        pos.x = exMinX;
        vel.x = -Math.abs(vel.x) * bounce;
      } else if (minPen === penRight) {
        pos.x = exMaxX;
        vel.x = Math.abs(vel.x) * bounce;
      } else if (minPen === penBack) {
        pos.z = exMinZ;
        vel.z = -Math.abs(vel.z) * bounce;
      } else {
        pos.z = exMaxZ;
        vel.z = Math.abs(vel.z) * bounce;
      }
    }
  }
  return hitAny;
}

export function findSafeTeleportY(
  x: number,
  z: number,
  colliders: BuildingCollider[]
): number {
  const surf = getSurfaceInfo(x, z);
  let maxY = surf.isWater ? surf.waterY - 0.8 : surf.groundY + 0.1;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (x >= b.minX - 1.5 && x <= b.maxX + 1.5 && z >= b.minZ - 1.5 && z <= b.maxZ + 1.5) {
      maxY = Math.max(maxY, b.maxY + 0.2);
    }
  }
  return maxY;
}

function isInsideBuildingSide(
  x: number,
  y: number,
  z: number,
  radius: number,
  colliders: BuildingCollider[]
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (
      x > b.minX - radius &&
      x < b.maxX + radius &&
      z > b.minZ - radius &&
      z < b.maxZ + radius &&
      y < b.maxY - 0.35
    ) {
      return true;
    }
  }
  return false;
}

function findSafeExitPosition(
  vehPos: THREE.Vector3,
  vehYaw: number,
  sideDist: number,
  minY: number,
  colliders: BuildingCollider[],
  out: THREE.Vector3
) {
  const cosY = Math.cos(vehYaw);
  const sinY = Math.sin(vehYaw);
  const baseY = Math.max(minY, vehPos.y + 0.35);
  const candidates: Array<[number, number, number]> = [
    [vehPos.x + cosY * sideDist, baseY, vehPos.z - sinY * sideDist],
    [vehPos.x - cosY * sideDist, baseY, vehPos.z + sinY * sideDist],
    [vehPos.x - sinY * sideDist, baseY, vehPos.z - cosY * sideDist],
    [vehPos.x, vehPos.y + 2.4, vehPos.z],
  ];
  for (let i = 0; i < candidates.length; i++) {
    const [cx, cy, cz] = candidates[i];
    if (!isInsideBuildingSide(cx, cy, cz, HERO_RADIUS + 0.2, colliders)) {
      out.set(cx, cy, cz);
      return;
    }
  }
  out.set(vehPos.x, vehPos.y + 2.6, vehPos.z);
}

function findNearestVehicle(
  heroPos: THREE.Vector3,
  cars: TrafficCar[],
  helicopters: HelicopterVehicle[],
  tanks: TankVehicle[],
  boats: BoatVehicle[]
): ActiveVehicleRef | null {
  let bestDistSq = 8.0 * 8.0;
  let best: ActiveVehicleRef | null = null;

  for (let i = 0; i < boats.length; i++) {
    if (boats[i].destroyed) continue;
    const d2 = heroPos.distanceToSquared(boats[i].position);
    const boardRange = boats[i].style === 'yacht' ? 14.5 : 10.5;
    if (d2 < boardRange * boardRange && d2 < bestDistSq + 110) {
      bestDistSq = d2;
      best = { type: 'boat', index: i, label: boats[i].label };
    }
  }

  for (let i = 0; i < helicopters.length; i++) {
    if (helicopters[i].destroyed) continue;
    const d2 = heroPos.distanceToSquared(helicopters[i].position);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = { type: 'helicopter', index: i, label: 'Fly Heli' };
    }
  }

  for (let i = 0; i < tanks.length; i++) {
    if (tanks[i].destroyed) continue;
    const d2 = heroPos.distanceToSquared(tanks[i].position);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = { type: 'tank', index: i, label: 'Drive Tank' };
    }
  }

  for (let i = 0; i < cars.length; i++) {
    if (cars[i].destroyed) continue;
    const d2 = heroPos.distanceToSquared(cars[i].position);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      const st = cars[i].style;
      const label =
        st === 'supercar'
          ? 'Supercar'
          : st === 'muscle'
            ? 'Muscle Car'
            : st === 'bike'
              ? 'Street Bike'
              : st === 'heavy'
                ? 'Heavy Utility'
                : st === 'police'
                  ? 'Police Car'
                  : 'Sedan';
      best = {
        type: 'car',
        index: i,
        label,
        style: st,
      };
    }
  }

  return best;
}

function applyPlayerDamage(state: HeroPhysicsState, amount: number) {
  if (amount <= 0 || state.health <= 0 || state.wastedTimer > 0) return;
  state.damageFlash = 0.35;
  const absorb = Math.min(state.armor, amount * 0.65);
  state.armor = Math.max(0, state.armor - absorb);
  state.health = Math.max(0, state.health - (amount - absorb));
  if (state.health <= 0) {
    state.wastedTimer = 2.6;
    state.justWasted = true;
  }
}

function addWantedHeat(state: HeroPhysicsState, heat: number) {
  state.wantedHeat = THREE.MathUtils.clamp(state.wantedHeat + heat, 0, 100);
  state.wantedStars =
    state.wantedHeat >= 90
      ? 5
      : state.wantedHeat >= 72
        ? 4
        : state.wantedHeat >= 52
          ? 3
          : state.wantedHeat >= 32
            ? 2
            : state.wantedHeat >= 15
              ? 1
              : 0;
}

export function stepSimulation(
  state: HeroPhysicsState,
  input: InputControls,
  camYaw: number,
  camPitch: number,
  colliders: BuildingCollider[],
  props: DynamicPropBody[],
  cars: TrafficCar[],
  helicopters: HelicopterVehicle[],
  tanks: TankVehicle[],
  boats: BoatVehicle[],
  cores: EnergyCore[],
  npcs: NpcCitizen[],
  pickups: SupplyPickup[],
  barrels: ExplosiveBarrel[],
  serviceZones: ServiceZone[],
  drivingMode: DrivingMode,
  dt: number,
  cameraPos?: THREE.Vector3,
  cameraForward?: THREE.Vector3,
  muzzleWorldPos?: THREE.Vector3
) {
  state.justLatched = false;
  state.justJumped = false;
  state.justSwingReleased = false;
  state.justPickedCore = false;
  state.justFiredCannon = false;
  state.justFiredGun = null;
  state.justHitTarget = false;
  state.justHeadshot = false;
  state.justReloaded = false;
  state.justHonked = false;
  state.justCompletedMission = false;
  state.justEnteredVehicle = false;
  state.justWasted = false;
  state.justRespawned = false;
  state.justCrashed = false;
  state.justScreeched = false;
  state.shockwaveJustTriggered = null;
  state.recoilKickPitch = 0;
  state.recoilKickYaw = 0;
  state.aimAssistYaw = 0;
  state.aimAssistPitch = 0;
  state.explosions.length = 0;
  state.bulletImpacts.length = 0;
  state.waterSplashQueue.length = 0;
  state.wakeFoamQueue.length = 0;
  state.wreckSmokeQueue.length = 0;

  if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - dt);
  if (state.hitMarkerTimer > 0) state.hitMarkerTimer = Math.max(0, state.hitMarkerTimer - dt);
  if (state.headshotMarkerTimer > 0) {
    state.headshotMarkerTimer = Math.max(0, state.headshotMarkerTimer - dt);
  }
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.fireCooldown > 0) state.fireCooldown = Math.max(0, state.fireCooldown - dt);

  for (let i = state.tracers.length - 1; i >= 0; i--) {
    state.tracers[i].timer -= dt;
    if (state.tracers[i].timer <= 0) state.tracers.splice(i, 1);
  }

  // Slow wanted heat cooldown
  if (state.wantedHeat > 0) {
    state.wantedHeat = Math.max(0, state.wantedHeat - dt * 1.15);
    addWantedHeat(state, 0);
  }

  // WASTED recovery respawn back to Starting Point Plaza (0, 0.28, 0)
  if (state.wastedTimer > 0) {
    state.wastedTimer = Math.max(0, state.wastedTimer - dt);
    if (state.activeVehicle) {
      if (state.activeVehicle.type === 'car') {
        cars[state.activeVehicle.index].playerDriven = false;
      } else if (state.activeVehicle.type === 'helicopter') {
        helicopters[state.activeVehicle.index].playerDriven = false;
      } else if (state.activeVehicle.type === 'tank') {
        tanks[state.activeVehicle.index].playerDriven = false;
      } else if (state.activeVehicle.type === 'boat') {
        boats[state.activeVehicle.index].playerDriven = false;
      }
      state.activeVehicle = null;
    }
    if (state.wastedTimer <= 0) {
      const profile = getCharacterProfile(state.characterId);
      state.maxHealth = profile.maxHealth;
      state.maxArmor = profile.maxArmor;
      state.health = profile.maxHealth;
      state.armor = profile.maxArmor * 0.5;
      state.wantedHeat = 0;
      state.wantedStars = 0;
      state.position.set(0, 0.28, 0);
      state.velocity.set(0, 0, 0);
      state.yaw = Math.PI;
      state.grounded = true;
      state.isSwimming = false;
      state.groundY = 0.28;
      state.ropeActive = false;
      state.ropeTension = 0;
      state.slamPendingImpact = false;
      state.ammo.pistol = WEAPONS.pistol.magSize;
      state.ammo.smg = WEAPONS.smg.magSize;
      state.ammo.shotgun = WEAPONS.shotgun.magSize;
      state.ammo.railgun = WEAPONS.railgun.magSize;
      state.justRespawned = true;
      state.bannerText = 'RESPAWNED AT STARTING POINT';
      state.bannerTimer = 2.8;
    }
    return;
  }

  const charProfile = getCharacterProfile(state.characterId);

  // Weapon switching (cycles only owned weapons) & reserve-ammo reload handling
  if (input.weaponSwitchQueued) {
    input.weaponSwitchQueued = false;
    const ownedList = WEAPON_ORDER.filter((id) => state.ownedWeapons[id]);
    if (ownedList.length > 0) {
      const idx = ownedList.indexOf(state.activeWeapon);
      state.activeWeapon = ownedList[(idx + 1) % ownedList.length];
      state.reloadTimer = 0;
      state.justReloaded = true;
    }
  }

  if (state.reloadTimer > 0) {
    state.reloadTimer = Math.max(0, state.reloadTimer - dt);
    if (state.reloadTimer === 0) {
      const wId = state.activeWeapon;
      const spec = WEAPONS[wId];
      const need = Math.max(0, spec.magSize - state.ammo[wId]);
      const available = state.reserveAmmo[wId] ?? 0;
      const take = Math.min(need, available);
      state.ammo[wId] += take;
      state.reserveAmmo[wId] = Math.max(0, available - take);
    }
  }

  if (input.reloadQueued) {
    input.reloadQueued = false;
    const spec = WEAPONS[state.activeWeapon];
    if (spec.isGun && state.reloadTimer <= 0 && state.ammo[state.activeWeapon] < spec.magSize) {
      if ((state.reserveAmmo[state.activeWeapon] ?? 0) > 0) {
        state.reloadDuration =
          state.activeWeapon === 'shotgun' || state.activeWeapon === 'sniper' ? 1.25 : 0.92;
        state.reloadTimer = state.reloadDuration;
        state.justReloaded = true;
      } else {
        state.bannerText = `OUT OF ${spec.label} AMMO — OPEN ARMORY [I]`;
        state.bannerTimer = 2.0;
      }
    }
  }

  if (state.ropeShotFlashTimer > 0) {
    state.ropeShotFlashTimer = Math.max(0, state.ropeShotFlashTimer - dt);
  }

  // Clear waypoint if hero reaches within 12m
  if (state.waypoint) {
    const wx = state.position.x - state.waypoint.x;
    const wz = state.position.z - state.waypoint.z;
    if (wx * wx + wz * wz < 12 * 12) {
      state.waypoint = null;
    }
  }

  // Detect nearby vehicle / boat when on foot (or swimming!)
  state.nearbyVehicle = state.activeVehicle
    ? null
    : findNearestVehicle(state.position, cars, helicopters, tanks, boats);

  // Handle Enter / Exit Vehicle or Boat toggle
  if (input.vehicleToggleQueued) {
    input.vehicleToggleQueued = false;
    if (state.activeVehicle) {
      const av = state.activeVehicle;
      if (av.type === 'car') {
        const car = cars[av.index];
        car.playerDriven = false;
        car.forwardSpeed = 0;
        car.baseSpeed = 0;
        findSafeExitPosition(car.position, car.yaw, 2.7, getSurfaceInfo(car.position.x, car.position.z).groundY, colliders, state.position);
      } else if (av.type === 'helicopter') {
        const heli = helicopters[av.index];
        heli.playerDriven = false;
        heli.engineOn = false;
        findSafeExitPosition(heli.position, heli.yaw, 3.6, getSurfaceInfo(heli.position.x, heli.position.z).groundY, colliders, state.position);
      } else if (av.type === 'tank') {
        const tank = tanks[av.index];
        tank.playerDriven = false;
        tank.forwardSpeed = 0;
        findSafeExitPosition(tank.position, tank.yaw, 3.6, getSurfaceInfo(tank.position.x, tank.position.z).groundY, colliders, state.position);
      } else if (av.type === 'boat') {
        const boat = boats[av.index];
        boat.playerDriven = false;
        boat.forwardSpeed *= 0.25;
        // Prefer stepping onto nearby pier / dock / beach if close!
        const dry = findNearestDryPoint(boat.position.x, boat.position.z);
        const distToDry = Math.hypot(dry.x - boat.position.x, dry.z - boat.position.z);
        if (distToDry < 12.0) {
          const drySurf = getSurfaceInfo(dry.x, dry.z);
          state.position.set(dry.x, drySurf.groundY + 0.1, dry.z);
          state.isSwimming = false;
        } else {
          state.position.set(
            boat.position.x + Math.cos(boat.yaw) * 3.8,
            boat.waterBaseY - 1.1,
            boat.position.z - Math.sin(boat.yaw) * 3.8
          );
          state.isSwimming = true;
        }
      }
      state.velocity.set(0, 1.8, 0);
      state.activeVehicle = null;
      state.ropeActive = false;
    } else if (state.nearbyVehicle) {
      const nv = state.nearbyVehicle;
      state.activeVehicle = { ...nv };
      state.ropeActive = false;
      state.ropeTension = 0;
      state.isSwimming = false;
      state.slamPendingImpact = false;
      state.justEnteredVehicle = true;
      if (nv.type === 'car') {
        const car = cars[nv.index];
        car.playerDriven = true;
        car.stunTimer = 0;
        car.velocity.set(0, 0, 0);
        car.angularVelocity.set(0, 0, 0);
        car.group.rotation.set(0, car.yaw, 0);
      } else if (nv.type === 'helicopter') {
        const heli = helicopters[nv.index];
        heli.playerDriven = true;
        heli.engineOn = true;
      } else if (nv.type === 'tank') {
        const tank = tanks[nv.index];
        tank.playerDriven = true;
      } else if (nv.type === 'boat') {
        boats[nv.index].playerDriven = true;
      }
    }
  }

  // BRANCH A: Player is driving / flying a vehicle
  if (state.activeVehicle) {
    state.candidateHit = null;
    state.candidateNormal = null;
    state.ropeActive = false;
    state.ropeTension = 0;

    if (state.activeVehicle.type === 'car') {
      const car = cars[state.activeVehicle.index];
      if (input.hornQueued) {
        input.hornQueued = false;
        state.justHonked = true;
      }

      const paddleSteer =
        (input.steerRightHeld ? 1 : 0) - (input.steerLeftHeld ? 1 : 0);
      const steerInput = Math.abs(paddleSteer) > 0.01 ? paddleSteer : input.moveX;

      let throttleInput = input.moveY;
      let braking = false;
      if (input.gasHeld || input.brakeHeld) {
        if (input.brakeHeld && car.forwardSpeed > 2.2) {
          throttleInput = 0;
          braking = true;
        } else if (input.brakeHeld) {
          throttleInput = -0.6;
        } else {
          throttleInput = 1.0;
        }
      } else if (drivingMode === 'joystick' && input.ropeHeld) {
        braking = true;
      }

      const baseSpd =
        car.style === 'supercar'
          ? 38
          : car.style === 'muscle'
            ? 35
            : car.style === 'bike'
              ? 35
              : car.style === 'heavy'
                ? 24
                : car.style === 'police'
                  ? 33
                  : 29;
      const turboSpd =
        car.style === 'supercar'
          ? 56
          : car.style === 'muscle'
            ? 52
            : car.style === 'bike'
              ? 50
              : car.style === 'heavy'
                ? 34
                : car.style === 'police'
                  ? 47
                  : 43;
      const turnRate =
        car.style === 'bike'
          ? 2.95
          : car.style === 'supercar'
            ? 2.45
            : car.style === 'heavy'
              ? 1.75
              : 2.25;

      const maxSpd = (input.reelHeld ? turboSpd : baseSpd) * charProfile.vehicleMult;
      const accel = throttleInput * (input.reelHeld ? 48.0 : 32.0);
      if (braking) {
        car.forwardSpeed *= Math.max(0, 1 - 11.0 * dt);
      } else if (Math.abs(throttleInput) > 0.05) {
        car.forwardSpeed = THREE.MathUtils.clamp(
          car.forwardSpeed + accel * dt,
          -15.0,
          maxSpd
        );
      } else {
        car.forwardSpeed *= Math.max(0, 1 - 2.6 * dt);
      }

      if (input.jumpQueued) {
        input.jumpQueued = false;
        car.forwardSpeed *= 0.35;
      }

      const steerFactor = THREE.MathUtils.clamp(Math.abs(car.forwardSpeed) / 5.5, 0.35, 1.0);
      const steerDir = car.forwardSpeed >= -0.2 ? 1 : -1;
      if (Math.abs(car.forwardSpeed) > 0.3 || Math.abs(throttleInput) > 0.05) {
        car.yaw -= steerInput * turnRate * steerFactor * steerDir * dt;
      }

      const fx = Math.sin(car.yaw);
      const fz = Math.cos(car.yaw);
      car.velocity.set(fx * car.forwardSpeed, 0, fz * car.forwardSpeed);
      car.position.x = THREE.MathUtils.clamp(
        car.position.x + car.velocity.x * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      car.position.z = THREE.MathUtils.clamp(
        car.position.z + car.velocity.z * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      const carSurf = getSurfaceInfo(car.position.x, car.position.z);
      if (carSurf.isWater) {
        // Cars CANNOT drive across open ocean/river/lake! Splash, stall & eject driver to swim!
        state.waterSplashQueue.push({ pos: new THREE.Vector3(car.position.x, carSurf.waterY, car.position.z), scale: 1.65 });
        car.playerDriven = false;
        car.forwardSpeed = 0;
        car.baseSpeed = 0;
        car.position.y = carSurf.waterY - 1.3;
        car.group.position.copy(car.position);
        state.position.set(car.position.x, carSurf.waterY - 1.05, car.position.z);
        state.velocity.set(0, 0.5, 0);
        state.isSwimming = true;
        state.activeVehicle = null;
        state.bannerText = 'VEHICLE FLOODED IN WATER!';
        state.bannerTimer = 2.4;
      } else {
        car.position.y = carSurf.groundY;

        if (braking && Math.abs(car.forwardSpeed) > 10.5) {
          state.justScreeched = true;
        } else if (Math.abs(steerInput) > 0.6 && Math.abs(car.forwardSpeed) > 19.0) {
          state.justScreeched = true;
        }

        if (resolveAABBEntityCollision(car.position, car.velocity, 2.2, colliders, 0.25)) {
          if (Math.abs(car.forwardSpeed) > 12.0) {
            state.justCrashed = true;
            car.health -= Math.abs(car.forwardSpeed) * 0.65;
            if (car.health <= 0 && !car.destroyed) {
              destroyCar(state, car, props, cars, barrels, npcs, boats, helicopters, tanks);
            }
          }
          car.forwardSpeed *= -0.25;
        }
      }
      if (!state.activeVehicle) {
        // Ejected into water above
      } else {
      // Solid pushback against tanks and grounded helicopters
      for (let t = 0; t < tanks.length; t++) {
        const dx = car.position.x - tanks[t].position.x;
        const dz = car.position.z - tanks[t].position.z;
        const dSq = dx * dx + dz * dz;
        const minR = 4.6;
        if (dSq < minR * minR && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          car.position.x = tanks[t].position.x + (dx / d) * minR;
          car.position.z = tanks[t].position.z + (dz / d) * minR;
          car.forwardSpeed *= -0.25;
        }
      }
      for (let hIdx = 0; hIdx < helicopters.length; hIdx++) {
        const hh = helicopters[hIdx];
        if (hh.position.y > 2.5) continue;
        const dx = car.position.x - hh.position.x;
        const dz = car.position.z - hh.position.z;
        const dSq = dx * dx + dz * dz;
        const minR = 4.4;
        if (dSq < minR * minR && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          car.position.x = hh.position.x + (dx / d) * minR;
          car.position.z = hh.position.z + (dz / d) * minR;
          car.forwardSpeed *= -0.25;
        }
      }
      car.group.position.copy(car.position);
      car.group.rotation.set(0, car.yaw, 0);

        if (input.slamQueued) {
          input.slamQueued = false;
          triggerShockwave(state, car.position, props, cars, barrels, npcs, state.activeVehicle.index, 'slam', helicopters, tanks, boats);
        }

        state.position.copy(car.position);
        state.velocity.copy(car.velocity);
        state.yaw = car.yaw;
        state.grounded = true;
        state.groundY = car.position.y;
      }
    } else if (state.activeVehicle.type === 'helicopter') {
      const heli = helicopters[state.activeVehicle.index];
      heli.engineOn = true;
      heli.rotorSpeed = THREE.MathUtils.lerp(heli.rotorSpeed, 1.0, Math.min(1, dt * 2.4));

      // Align helicopter yaw smoothly with camera or steering input
      const targetYaw = camYaw + Math.PI;
      let diff = targetYaw - heli.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      heli.yaw += diff * Math.min(1, 5.5 * dt);

      const fwdX = Math.sin(heli.yaw);
      const fwdZ = Math.cos(heli.yaw);
      const rightX = -Math.cos(heli.yaw);
      const rightZ = Math.sin(heli.yaw);

      const cruiseSpeed = input.reelHeld || input.ropeHeld ? 44.0 : 28.0;
      const desiredVx = (fwdX * input.moveY + rightX * input.moveX) * cruiseSpeed;
      const desiredVz = (fwdZ * input.moveY + rightZ * input.moveX) * cruiseSpeed;

      let desiredVy = 0;
      if (input.ascendHeld || input.jumpQueued) {
        desiredVy = 17.5;
        input.jumpQueued = false;
      } else if (input.descendHeld || input.slamQueued) {
        desiredVy = -14.5;
        input.slamQueued = false;
      } else if (heli.position.y < 2.2 && heli.rotorSpeed > 0.65 && Math.abs(input.moveY) > 0.1) {
        desiredVy = 5.0; // Automatic takeoff lift when pushing forward
      }

      const liftReady = heli.rotorSpeed > 0.45 ? 1 : 0.25;
      heli.velocity.x = THREE.MathUtils.lerp(heli.velocity.x, desiredVx * liftReady, Math.min(1, dt * 3.8));
      heli.velocity.z = THREE.MathUtils.lerp(heli.velocity.z, desiredVz * liftReady, Math.min(1, dt * 3.8));
      heli.velocity.y = THREE.MathUtils.lerp(heli.velocity.y, desiredVy * liftReady, Math.min(1, dt * 4.5));

      const prevY = heli.position.y;
      heli.position.x = THREE.MathUtils.clamp(
        heli.position.x + heli.velocity.x * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      heli.position.z = THREE.MathUtils.clamp(
        heli.position.z + heli.velocity.z * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      heli.position.y = THREE.MathUtils.clamp(heli.position.y + heli.velocity.y * dt, 0.24, 150.0);

      // Rooftop landing & skyscraper side collision for helicopter
      let groundFloor = 0.24;
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (
          heli.position.x > b.minX - 2.4 &&
          heli.position.x < b.maxX + 2.4 &&
          heli.position.z > b.minZ - 2.4 &&
          heli.position.z < b.maxZ + 2.4
        ) {
          if (prevY >= b.maxY - 0.85 && heli.position.y <= b.maxY + 0.05) {
            groundFloor = Math.max(groundFloor, b.maxY);
          } else if (heli.position.y < b.maxY - 0.85) {
            resolveAABBEntityCollision(heli.position, heli.velocity, 2.8, [b], 0.2);
          }
        }
      }
      if (heli.position.y <= groundFloor) {
        heli.position.y = groundFloor;
        if (heli.velocity.y < 0) heli.velocity.y = 0;
      }

      heli.pitch = THREE.MathUtils.lerp(heli.pitch, input.moveY * 0.26, Math.min(1, dt * 6));
      heli.roll = THREE.MathUtils.lerp(heli.roll, -input.moveX * 0.32, Math.min(1, dt * 6));
      heli.group.position.copy(heli.position);
      heli.group.rotation.order = 'YXZ';
      heli.group.rotation.set(heli.pitch, heli.yaw, heli.roll);

      state.position.copy(heli.position);
      state.velocity.copy(heli.velocity);
      state.yaw = heli.yaw;
      state.grounded = heli.position.y <= groundFloor + 0.1;
      state.groundY = groundFloor;
    } else if (state.activeVehicle.type === 'tank') {
      const tank = tanks[state.activeVehicle.index];
      const maxSpd = input.reelHeld ? 21.0 : 14.5;
      const tThrottle = input.gasHeld ? 1.0 : input.brakeHeld ? -0.65 : input.moveY;
      const tPaddle = (input.steerRightHeld ? 1 : 0) - (input.steerLeftHeld ? 1 : 0);
      const tSteer = Math.abs(tPaddle) > 0.01 ? tPaddle : input.moveX;
      if (Math.abs(tThrottle) > 0.05) {
        tank.forwardSpeed = THREE.MathUtils.clamp(
          tank.forwardSpeed + tThrottle * 22.0 * dt,
          -9.0,
          maxSpd
        );
      } else {
        tank.forwardSpeed *= Math.max(0, 1 - 5.0 * dt);
      }

      tank.yaw -= tSteer * 1.65 * dt;
      const fx = Math.sin(tank.yaw);
      const fz = Math.cos(tank.yaw);
      tank.velocity.set(fx * tank.forwardSpeed, 0, fz * tank.forwardSpeed);
      tank.position.x = THREE.MathUtils.clamp(
        tank.position.x + tank.velocity.x * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      tank.position.z = THREE.MathUtils.clamp(
        tank.position.z + tank.velocity.z * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      const tankSurf = getSurfaceInfo(tank.position.x, tank.position.z);
      if (tankSurf.isWater) {
        state.waterSplashQueue.push({ pos: new THREE.Vector3(tank.position.x, tankSurf.waterY, tank.position.z), scale: 1.9 });
        tank.playerDriven = false;
        tank.forwardSpeed = 0;
        tank.position.y = tankSurf.waterY - 1.5;
        state.position.set(tank.position.x, tankSurf.waterY - 1.05, tank.position.z);
        state.velocity.set(0, 0.5, 0);
        state.isSwimming = true;
        state.activeVehicle = null;
        state.bannerText = 'TANK SUNK IN DEEP WATER!';
        state.bannerTimer = 2.4;
      } else {
        tank.position.y = tankSurf.groundY;
      }

      if (resolveAABBEntityCollision(tank.position, tank.velocity, 3.0, colliders, 0.1)) {
        tank.forwardSpeed *= -0.2;
      }

      // Smoothly rotate turret toward camera look direction
      const targetTurretWorldYaw = camYaw + Math.PI;
      const desiredLocalYaw = targetTurretWorldYaw - tank.yaw;
      let tDiff = desiredLocalYaw - tank.turretYaw;
      while (tDiff > Math.PI) tDiff -= Math.PI * 2;
      while (tDiff < -Math.PI) tDiff += Math.PI * 2;
      tank.turretYaw += tDiff * Math.min(1, 7.5 * dt);

      tank.group.position.copy(tank.position);
      tank.group.rotation.set(0, tank.yaw, 0);
      tank.turret.rotation.y = tank.turretYaw;
      tank.group.updateMatrixWorld(true);

      // Fire tank cannon on Slam / Fire button or Space (aligned to live camera aim!)
      if (tank.fireCooldown > 0) tank.fireCooldown = Math.max(0, tank.fireCooldown - dt);
      if ((input.slamQueued || input.jumpQueued || input.fireHeld) && tank.fireCooldown <= 0) {
        input.slamQueued = false;
        input.jumpQueued = false;
        tank.fireCooldown = 0.72;
        tank.muzzlePoint.getWorldPosition(_muzzleWorld);
        const aimDir = cameraForward
          ? cameraForward.clone().normalize()
          : new THREE.Vector3(
              -Math.sin(camYaw) * Math.cos(camPitch),
              Math.sin(camPitch),
              -Math.cos(camYaw) * Math.cos(camPitch)
            ).normalize();
        const shellVel = aimDir.multiplyScalar(92).add(new THREE.Vector3(0, 3.8, 0));
        state.shells.push({
          position: _muzzleWorld.clone(),
          velocity: shellVel,
          life: 2.6,
        });
        state.justFiredCannon = true;
      } else {
        input.slamQueued = false;
        input.jumpQueued = false;
      }

      if (state.activeVehicle) {
        state.position.copy(tank.position);
        state.velocity.copy(tank.velocity);
        state.yaw = tank.yaw;
        state.grounded = true;
        state.groundY = tank.position.y;
      }
    } else if (state.activeVehicle.type === 'boat') {
      // REAL SAILABLE BOAT / YACHT PHYSICS with wave bobbing, wake foam & strict water containment!
      const boat = boats[state.activeVehicle.index];
      const maxSpd =
        boat.style === 'speedboat'
          ? input.reelHeld ? 38 : 28
          : boat.style === 'cruiser'
            ? input.reelHeld ? 26 : 19
            : input.reelHeld ? 20 : 14;
      const throttle = input.gasHeld ? 1.0 : input.brakeHeld ? -0.55 : input.moveY;
      const paddle = (input.steerRightHeld ? 1 : 0) - (input.steerLeftHeld ? 1 : 0);
      const steer = Math.abs(paddle) > 0.01 ? paddle : input.moveX;
      const turnRate = boat.style === 'speedboat' ? 2.15 : boat.style === 'cruiser' ? 1.45 : 0.95;

      if (Math.abs(throttle) > 0.05) {
        boat.forwardSpeed = THREE.MathUtils.clamp(
          boat.forwardSpeed + throttle * (boat.style === 'speedboat' ? 24 : 13) * dt,
          -8.0,
          maxSpd
        );
      } else {
        boat.forwardSpeed *= Math.max(0, 1 - 1.45 * dt);
      }

      const steerFactor = THREE.MathUtils.clamp(Math.abs(boat.forwardSpeed) / 4.0, 0.35, 1.0);
      boat.yaw -= steer * turnRate * steerFactor * (boat.forwardSpeed >= -0.2 ? 1 : -1) * dt;

      const fx = Math.sin(boat.yaw);
      const fz = Math.cos(boat.yaw);
      const nextX = THREE.MathUtils.clamp(boat.position.x + fx * boat.forwardSpeed * dt, -MAP_HALF_EXTENT + 18, MAP_HALF_EXTENT - 18);
      const nextZ = THREE.MathUtils.clamp(boat.position.z + fz * boat.forwardSpeed * dt, -MAP_HALF_EXTENT + 18, MAP_HALF_EXTENT - 18);
      const nextSurf = getSurfaceInfo(nextX, nextZ);

      // Keep boat strictly inside water (prevent sailing onto concrete roads or dry beach!)
      if (nextSurf.isWater && !nextSurf.onDeck) {
        boat.position.x = nextX;
        boat.position.z = nextZ;
        boat.waterBaseY = nextSurf.waterY;
      } else {
        boat.forwardSpeed *= -0.18;
      }

      boat.bobPhase += dt * (1.8 + Math.abs(boat.forwardSpeed) * 0.08);
      const waveY = Math.sin(boat.bobPhase) * 0.14;
      boat.position.y = boat.waterBaseY + waveY;
      boat.pitch = THREE.MathUtils.lerp(boat.pitch, -Math.max(0, boat.forwardSpeed) * 0.0055, Math.min(1, dt * 5));
      boat.roll = THREE.MathUtils.lerp(boat.roll, -steer * Math.min(1, Math.abs(boat.forwardSpeed) / 14) * 0.18 + Math.cos(boat.bobPhase * 0.7) * 0.025, Math.min(1, dt * 5));

      boat.group.position.copy(boat.position);
      boat.group.rotation.order = 'YXZ';
      boat.group.rotation.set(boat.pitch, boat.yaw, boat.roll);

      if (Math.abs(boat.forwardSpeed) > 3.0) {
        boat.wakeTimer -= dt;
        if (boat.wakeTimer <= 0) {
          boat.wakeTimer = boat.style === 'speedboat' ? 0.08 : 0.14;
          const sternOff = boat.style === 'yacht' ? -8.5 : -4.4;
          state.wakeFoamQueue.push({
            pos: new THREE.Vector3(boat.position.x + fx * sternOff, boat.waterBaseY, boat.position.z + fz * sternOff),
            scale: boat.style === 'yacht' ? 1.8 : 1.0,
          });
        }
      }

      boat.velocity.set(fx * boat.forwardSpeed, 0, fz * boat.forwardSpeed);
      state.position.copy(boat.position);
      state.velocity.copy(boat.velocity);
      state.yaw = boat.yaw;
      state.grounded = false;
      state.isSwimming = false;
      state.groundY = boat.waterBaseY;
    }
  } else {
    // BRANCH B: Hero is ON FOOT (True Zero-Parallax TPS Aiming + Guns + Rope Swinging + Parkour + Slam)
    const spec = WEAPONS[state.activeWeapon];
    state.aimActive = spec.isGun && input.aimHeld && !state.ropeActive;

    // 1. Compute exact Camera-Ray Aim Convergence Point & Target Classification (Zero Parallax)
    const cpAim = Math.cos(camPitch);
    const rayOrig = cameraPos
      ? cameraPos
      : _origin.set(state.position.x, state.position.y + 1.65, state.position.z);
    const rayFwd = cameraForward
      ? cameraForward
      : _dir
          .set(-Math.sin(camYaw) * cpAim, Math.sin(camPitch), -Math.cos(camYaw) * cpAim)
          .normalize();

    // Minimum distance along camera ray so camera never locks onto targets behind the hero's back
    const heroRelDist =
      (state.position.x - rayOrig.x) * rayFwd.x +
      (state.position.y + 1.35 - rayOrig.y) * rayFwd.y +
      (state.position.z - rayOrig.z) * rayFwd.z;
    const minAimT = Math.max(1.2, heroRelDist + 0.5);
    const maxAimRange = spec.isGun ? Math.max(spec.range, 160) : 160;

    let aimDist = maxAimRange;
    let aimKind: AimTargetKind = 'none';

    // Ground / sidewalk / bridge / ocean intersection along camera ray
    if (rayFwd.y < -0.004) {
      const groundLevel = state.grounded ? state.groundY : 0.04;
      const groundT = (groundLevel - rayOrig.y) / rayFwd.y;
      if (groundT > minAimT && groundT < aimDist) {
        aimDist = groundT;
        aimKind = 'world';
      }
    }

    // Building AABB intersection
    const bldgAimT = raycastBuildings(
      rayOrig,
      rayFwd,
      aimDist,
      colliders,
      _hitPt,
      _hitNormal,
      minAimT
    );
    if (bldgAimT !== null && bldgAimT < aimDist) {
      aimDist = bldgAimT;
      aimKind = 'world';
    }

    // Vehicles (cars, helicopters, tanks, boats) — unified radii with gunfire hit loop!
    for (let ci = 0; ci < cars.length; ci++) {
      const c = cars[ci];
      const cx = c.position.x - rayOrig.x;
      const cy = c.position.y + 0.9 - rayOrig.y;
      const cz = c.position.z - rayOrig.z;
      const proj = cx * rayFwd.x + cy * rayFwd.y + cz * rayFwd.z;
      if (proj > minAimT && proj < aimDist) {
        const px = cx - rayFwd.x * proj;
        const py = cy - rayFwd.y * proj;
        const pz = cz - rayFwd.z * proj;
        if (px * px + py * py + pz * pz <= 2.2 * 2.2) {
          aimDist = proj;
          aimKind = 'vehicle';
        }
      }
    }
    for (let hi = 0; hi < helicopters.length; hi++) {
      const hh = helicopters[hi];
      const cx = hh.position.x - rayOrig.x;
      const cy = hh.position.y + 1.8 - rayOrig.y;
      const cz = hh.position.z - rayOrig.z;
      const proj = cx * rayFwd.x + cy * rayFwd.y + cz * rayFwd.z;
      if (proj > minAimT && proj < aimDist) {
        const px = cx - rayFwd.x * proj;
        const py = cy - rayFwd.y * proj;
        const pz = cz - rayFwd.z * proj;
        if (px * px + py * py + pz * pz <= 3.1 * 3.1) {
          aimDist = proj;
          aimKind = 'vehicle';
        }
      }
    }
    for (let ti = 0; ti < tanks.length; ti++) {
      const tk = tanks[ti];
      const cx = tk.position.x - rayOrig.x;
      const cy = tk.position.y + 1.4 - rayOrig.y;
      const cz = tk.position.z - rayOrig.z;
      const proj = cx * rayFwd.x + cy * rayFwd.y + cz * rayFwd.z;
      if (proj > minAimT && proj < aimDist) {
        const px = cx - rayFwd.x * proj;
        const py = cy - rayFwd.y * proj;
        const pz = cz - rayFwd.z * proj;
        if (px * px + py * py + pz * pz <= 3.0 * 3.0) {
          aimDist = proj;
          aimKind = 'vehicle';
        }
      }
    }

    // Explosive Barrels
    for (let bi = 0; bi < barrels.length; bi++) {
      const br = barrels[bi];
      if (br.respawnTimer > 0) continue;
      const cx = br.position.x - rayOrig.x;
      const cy = br.position.y + 0.62 - rayOrig.y;
      const cz = br.position.z - rayOrig.z;
      const proj = cx * rayFwd.x + cy * rayFwd.y + cz * rayFwd.z;
      if (proj > minAimT && proj < aimDist) {
        const px = cx - rayFwd.x * proj;
        const py = cy - rayFwd.y * proj;
        const pz = cz - rayFwd.z * proj;
        if (px * px + py * py + pz * pz <= 0.85 * 0.85) {
          aimDist = proj;
          aimKind = 'barrel';
        }
      }
    }

    // NPCs (Head Sphere + Body Capsule) + Soft GTA ADS Target Magnet
    let bestAssistDot = Math.cos(0.082); // ~4.7 deg cone
    let assistTargetX = 0;
    let assistTargetY = 0;
    let assistTargetZ = 0;
    let hasAssistTarget = false;

    for (let ni = 0; ni < npcs.length; ni++) {
      const npc = npcs[ni];
      if (npc.respawnTimer > 0) continue;

      // Head sphere test (Y = npc.y + 1.62, r = 0.28)
      const hx = npc.position.x - rayOrig.x;
      const hy = npc.position.y + 1.62 - rayOrig.y;
      const hz = npc.position.z - rayOrig.z;
      const hProj = hx * rayFwd.x + hy * rayFwd.y + hz * rayFwd.z;
      let hitThisHead = false;
      if (hProj > minAimT && hProj < aimDist) {
        const px = hx - rayFwd.x * hProj;
        const py = hy - rayFwd.y * hProj;
        const pz = hz - rayFwd.z * hProj;
        if (px * px + py * py + pz * pz <= 0.3 * 0.3) {
          aimDist = hProj;
          aimKind = 'headshot';
          hitThisHead = true;
        }
      }

      // Vertical torso capsule test (Y in [0.18, 1.56], r = 0.56)
      if (!hitThisHead) {
        const bx = npc.position.x - rayOrig.x;
        const by = npc.position.y + 0.96 - rayOrig.y;
        const bz = npc.position.z - rayOrig.z;
        const bProj = bx * rayFwd.x + by * rayFwd.y + bz * rayFwd.z;
        if (bProj > minAimT && bProj < aimDist) {
          const hitX = rayOrig.x + rayFwd.x * bProj;
          const hitY = rayOrig.y + rayFwd.y * bProj;
          const hitZ = rayOrig.z + rayFwd.z * bProj;
          const clampedY = THREE.MathUtils.clamp(hitY, npc.position.y + 0.18, npc.position.y + 1.56);
          const dx = hitX - npc.position.x;
          const dy = hitY - clampedY;
          const dz = hitZ - npc.position.z;
          if (dx * dx + dy * dy + dz * dz <= 0.56 * 0.56) {
            aimDist = bProj;
            aimKind = npc.hostile ? 'hostile' : 'world';
          }
        }
      }

      // Soft ADS target assist toward live hostiles within 85m
      if (state.aimActive && npc.hostile && hProj > minAimT && hProj < 85) {
        const tx = npc.position.x - rayOrig.x;
        const ty = npc.position.y + 1.38 - rayOrig.y;
        const tz = npc.position.z - rayOrig.z;
        const dist = Math.hypot(tx, ty, tz);
        if (dist > 1.5) {
          const dot = (tx * rayFwd.x + ty * rayFwd.y + tz * rayFwd.z) / dist;
          if (dot > bestAssistDot) {
            bestAssistDot = dot;
            assistTargetX = tx / dist;
            assistTargetY = ty / dist;
            assistTargetZ = tz / dist;
            hasAssistTarget = true;
          }
        }
      }
    }

    state.aimPoint.copy(rayOrig).addScaledVector(rayFwd, aimDist);
    state.aimTargetKind = spec.isGun ? aimKind : 'none';
    state.aimTargetDist = aimDist;

    if (hasAssistTarget) {
      const desiredYaw = Math.atan2(-assistTargetX, -assistTargetZ);
      let dYaw = desiredYaw - camYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const desiredPitch = Math.asin(THREE.MathUtils.clamp(assistTargetY, -0.95, 0.95));
      const dPitch = desiredPitch - camPitch;
      const pull = Math.min(1, 5.2 * dt);
      state.aimAssistYaw = dYaw * pull;
      state.aimAssistPitch = dPitch * pull;
    }

    // Dynamic Weapon Bloom (tightens on ADS, expands with movement & rapid fire, recovers smoothly)
    const horizSpd = Math.hypot(state.velocity.x, state.velocity.z);
    const baseBloom = spec.isGun ? spec.spread * (state.aimActive ? 0.35 : 0.95) : 0.01;
    const moveBloom = THREE.MathUtils.clamp(horizSpd * 0.0018, 0, 0.028) * (state.aimActive ? 0.5 : 1.0);
    const targetFloor = baseBloom + moveBloom;
    state.weaponBloom = THREE.MathUtils.lerp(
      Math.max(state.weaponBloom, targetFloor),
      targetFloor,
      1 - Math.exp(-9.5 * dt)
    );

    // 2. On-Foot Zero-Parallax Gunfire converging directly on state.aimPoint (disabled while swimming!)
    if (
      spec.isGun &&
      !state.isSwimming &&
      input.fireHeld &&
      state.fireCooldown <= 0 &&
      state.reloadTimer <= 0
    ) {
      if (state.ammo[state.activeWeapon] <= 0) {
        if ((state.reserveAmmo[state.activeWeapon] ?? 0) > 0) {
          state.reloadDuration =
            state.activeWeapon === 'shotgun' || state.activeWeapon === 'sniper' ? 1.25 : 0.92;
          state.reloadTimer = state.reloadDuration;
          state.justReloaded = true;
        } else {
          state.fireCooldown = 0.45;
          state.bannerText = `OUT OF ${spec.label} AMMO — BUY MORE IN [I]`;
          state.bannerTimer = 2.0;
        }
      } else {
        state.ammo[state.activeWeapon] -= 1;
        state.fireCooldown = spec.fireInterval;
        state.justFiredGun = state.activeWeapon;

        // Turn hero smoothly into over-the-shoulder firing direction
        state.yaw = camYaw + Math.PI;

        const camRight = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
        const muzzle = muzzleWorldPos
          ? muzzleWorldPos.clone()
          : new THREE.Vector3(
              state.position.x + camRight.x * 0.24 - Math.sin(camYaw) * 0.55,
              state.position.y + 1.42,
              state.position.z + camRight.z * 0.24 - Math.cos(camYaw) * 0.55
            );

        // Converge bullet direction from actual 3D gun muzzle -> exact camera aimPoint!
        const baseFwd = state.aimPoint.clone().sub(muzzle);
        if (baseFwd.lengthSq() < 0.04) {
          baseFwd.copy(rayFwd);
        } else {
          baseFwd.normalize();
        }
        const shotRight = new THREE.Vector3().crossVectors(baseFwd, new THREE.Vector3(0, 1, 0));
        if (shotRight.lengthSq() < 0.001) shotRight.copy(camRight);
        else shotRight.normalize();
        const shotUp = new THREE.Vector3().crossVectors(shotRight, baseFwd).normalize();

        // Weapon-specific camera recoil kick & bloom expansion
        const adsRecoilMult = state.aimActive ? 0.62 : 1.0;
        if (state.activeWeapon === 'pistol') {
          state.recoilKickPitch = 0.018 * adsRecoilMult;
          state.recoilKickYaw = (Math.random() - 0.5) * 0.008 * adsRecoilMult;
          state.weaponBloom = Math.min(0.08, state.weaponBloom + 0.011);
        } else if (state.activeWeapon === 'smg') {
          state.recoilKickPitch = 0.013 * adsRecoilMult;
          state.recoilKickYaw = (Math.random() - 0.5) * 0.012 * adsRecoilMult;
          state.weaponBloom = Math.min(0.095, state.weaponBloom + 0.013);
        } else if (state.activeWeapon === 'shotgun') {
          state.recoilKickPitch = 0.048 * adsRecoilMult;
          state.recoilKickYaw = (Math.random() - 0.5) * 0.022 * adsRecoilMult;
          state.weaponBloom = Math.min(0.14, state.weaponBloom + 0.032);
        } else if (state.activeWeapon === 'rifle') {
          state.recoilKickPitch = 0.017 * adsRecoilMult;
          state.recoilKickYaw = (Math.random() - 0.5) * 0.009 * adsRecoilMult;
          state.weaponBloom = Math.min(0.082, state.weaponBloom + 0.01);
        } else if (state.activeWeapon === 'sniper') {
          state.recoilKickPitch = 0.068 * adsRecoilMult;
          state.recoilKickYaw = (Math.random() - 0.5) * 0.006 * adsRecoilMult;
          state.weaponBloom = Math.min(0.06, state.weaponBloom + 0.025);
        } else if (state.activeWeapon === 'railgun') {
          state.recoilKickPitch = 0.036 * adsRecoilMult;
          state.recoilKickYaw = (Math.random() - 0.5) * 0.005 * adsRecoilMult;
          state.weaponBloom = Math.min(0.05, state.weaponBloom + 0.006);
        }

        const effectiveSpread =
          state.activeWeapon === 'shotgun'
            ? spec.spread * (state.aimActive ? 0.65 : 1.0)
            : state.weaponBloom;

        let hitSomething = false;
        let scoredHeadshot = false;
        for (let p = 0; p < spec.pellets; p++) {
          // First shot of precision weapons on ADS is dead-center accurate
          const spreadAmt = p === 0 && state.aimActive && state.activeWeapon !== 'shotgun'
            ? effectiveSpread * 0.35
            : effectiveSpread;
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.sqrt(Math.random()) * spreadAmt;
          const sx = Math.cos(angle) * radius;
          const sy = Math.sin(angle) * radius;
          const rayDir = baseFwd
            .clone()
            .addScaledVector(shotRight, sx)
            .addScaledVector(shotUp, sy)
            .normalize();

          let bestDist =
            raycastBuildings(muzzle, rayDir, spec.range, colliders, _hitPt, _hitNormal, 0.35) ??
            spec.range;
          let hitGround = false;
          if (rayDir.y < -0.005) {
            const gLevel = state.grounded ? state.groundY : 0.04;
            const gT = (gLevel - muzzle.y) / rayDir.y;
            if (gT > 0.35 && gT < bestDist) {
              bestDist = gT;
              hitGround = true;
            }
          }
          let hitNpcIdx = -1;
          let hitNpcHead = false;
          let hitCarIdx = -1;
          let hitPropIdx = -1;
          let hitBarrelIdx = -1;

          // Check Explosive Barrels
          for (let bi = 0; bi < barrels.length; bi++) {
            const br = barrels[bi];
            if (br.respawnTimer > 0) continue;
            const cx = br.position.x - muzzle.x;
            const cy = br.position.y + 0.6 - muzzle.y;
            const cz = br.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.4 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 0.88 * 0.88) {
                bestDist = proj;
                hitBarrelIdx = bi;
              }
            }
          }

          // Check NPCs (Precise Head Sphere + Torso Capsule!)
          for (let ni = 0; ni < npcs.length; ni++) {
            const npc = npcs[ni];
            if (npc.respawnTimer > 0) continue;

            // Head sphere check first (Y = npc.y + 1.62, r = 0.30)
            const hx = npc.position.x - muzzle.x;
            const hy = npc.position.y + 1.62 - muzzle.y;
            const hz = npc.position.z - muzzle.z;
            const hProj = hx * rayDir.x + hy * rayDir.y + hz * rayDir.z;
            if (hProj > 0.4 && hProj < bestDist) {
              const px = hx - rayDir.x * hProj;
              const py = hy - rayDir.y * hProj;
              const pz = hz - rayDir.z * hProj;
              if (px * px + py * py + pz * pz <= 0.32 * 0.32) {
                bestDist = hProj;
                hitBarrelIdx = -1;
                hitNpcIdx = ni;
                hitNpcHead = true;
                continue;
              }
            }

            // Torso/legs vertical capsule check
            const bx = npc.position.x - muzzle.x;
            const by = npc.position.y + 0.92 - muzzle.y;
            const bz = npc.position.z - muzzle.z;
            const bProj = bx * rayDir.x + by * rayDir.y + bz * rayDir.z;
            if (bProj > 0.4 && bProj < bestDist) {
              const hitX = muzzle.x + rayDir.x * bProj;
              const hitY = muzzle.y + rayDir.y * bProj;
              const hitZ = muzzle.z + rayDir.z * bProj;
              const clampedY = THREE.MathUtils.clamp(hitY, npc.position.y + 0.16, npc.position.y + 1.54);
              const dx = hitX - npc.position.x;
              const dy = hitY - clampedY;
              const dz = hitZ - npc.position.z;
              const hitR = state.aimActive ? 0.62 : 0.74;
              if (dx * dx + dy * dy + dz * dz <= hitR * hitR) {
                bestDist = bProj;
                hitBarrelIdx = -1;
                hitNpcIdx = ni;
                hitNpcHead = hitY >= npc.position.y + 1.42;
              }
            }
          }

          // Check Cars (unified 2.2m radius with aim reticle)
          for (let ci = 0; ci < cars.length; ci++) {
            const c = cars[ci];
            const cx = c.position.x - muzzle.x;
            const cy = c.position.y + 0.9 - muzzle.y;
            const cz = c.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.6 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 2.2 * 2.2) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = -1;
                hitNpcHead = false;
                hitCarIdx = ci;
              }
            }
          }

          // Check Helicopters & Tanks (gunfire can now genuinely damage & destroy them!)
          let hitHeliIdx = -1;
          let hitTankIdx = -1;
          for (let hi = 0; hi < helicopters.length; hi++) {
            const hh = helicopters[hi];
            const cx = hh.position.x - muzzle.x;
            const cy = hh.position.y + 1.8 - muzzle.y;
            const cz = hh.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.6 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 3.1 * 3.1) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = -1;
                hitCarIdx = -1;
                hitTankIdx = -1;
                hitHeliIdx = hi;
              }
            }
          }
          for (let ti = 0; ti < tanks.length; ti++) {
            const tk = tanks[ti];
            const cx = tk.position.x - muzzle.x;
            const cy = tk.position.y + 1.4 - muzzle.y;
            const cz = tk.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.6 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 3.0 * 3.0) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = -1;
                hitCarIdx = -1;
                hitHeliIdx = -1;
                hitTankIdx = ti;
              }
            }
          }

          // Check Dynamic Props
          for (let pi = 0; pi < props.length; pi++) {
            const pr = props[pi];
            const cx = pr.position.x - muzzle.x;
            const cy = pr.position.y - muzzle.y;
            const cz = pr.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.4 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 1.2 * 1.2) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = -1;
                hitNpcHead = false;
                hitCarIdx = -1;
                hitHeliIdx = -1;
                hitTankIdx = -1;
                hitPropIdx = pi;
              }
            }
          }

          const endPt = muzzle.clone().addScaledVector(rayDir, bestDist);
          if (state.tracers.length >= 24) state.tracers.shift();
          state.tracers.push({
            start: muzzle.clone(),
            end: endPt,
            color: spec.tracerColor,
            timer: state.activeWeapon === 'railgun' ? 0.22 : 0.075,
          });

          if (hitBarrelIdx >= 0) {
            const br = barrels[hitBarrelIdx];
            hitSomething = true;
            state.bulletImpacts.push({ pos: endPt.clone(), kind: 'metal' });
            br.health -= spec.damage;
            if (br.health <= 0 && br.respawnTimer <= 0) {
              detonateBarrel(state, br, props, cars, barrels, npcs, boats, helicopters, tanks);
            }
          } else if (hitNpcIdx >= 0) {
            const npc = npcs[hitNpcIdx];
            hitSomething = true;
            const dmg = hitNpcHead ? spec.damage * 2.2 : spec.damage;
            if (hitNpcHead) scoredHeadshot = true;
            state.bulletImpacts.push({ pos: endPt.clone(), kind: 'flesh' });
            npc.health -= dmg;
            npc.panicTimer = 6.0;
            if (npc.health <= 0) {
              npc.respawnTimer = 14.0;
              npc.group.visible = false;
              state.kills += 1;
              if (npc.hostile) {
                state.cash += hitNpcHead ? 225 : 150;
                addWantedHeat(state, 9);
              } else {
                const dropped = hitNpcHead ? 85 : 55;
                state.cash += dropped;
                addWantedHeat(state, 24);
                state.bannerText = `POLICE ALERTED! (+$${dropped})`;
                state.bannerTimer = 2.1;
              }
            }
          } else if (hitCarIdx >= 0) {
            const c = cars[hitCarIdx];
            hitSomething = true;
            state.bulletImpacts.push({ pos: endPt.clone(), kind: 'metal' });
            const imp =
              state.activeWeapon === 'railgun'
                ? 22
                : state.activeWeapon === 'shotgun'
                  ? 7.5
                  : 3.5;
            c.velocity.addScaledVector(rayDir, imp);
            c.velocity.y = Math.max(c.velocity.y, imp * 0.25);
            c.stunTimer = Math.max(c.stunTimer, 1.8);
            c.health -= spec.damage * 0.85;
            addWantedHeat(state, 4);
            if (state.activeWeapon === 'railgun') {
              state.explosions.push({ pos: endPt.clone(), scale: 0.95, kind: 'plasma' });
            }
            if (c.health <= 0 && !c.destroyed) {
              destroyCar(state, c, props, cars, barrels, npcs, boats, helicopters, tanks);
            }
          } else if (hitHeliIdx >= 0) {
            const hh = helicopters[hitHeliIdx];
            hitSomething = true;
            state.bulletImpacts.push({ pos: endPt.clone(), kind: 'metal' });
            hh.health -= spec.damage * 0.7;
            if (hh.health <= 0 && !hh.destroyed) {
              hh.destroyed = true;
              charVehicleMeshes(hh.group);
              triggerShockwave(state, hh.position, props, cars, barrels, npcs, -1, 'fire', helicopters, tanks, boats);
              addWantedHeat(state, 22);
              state.cash += 250;
            }
          } else if (hitTankIdx >= 0) {
            const tk = tanks[hitTankIdx];
            hitSomething = true;
            state.bulletImpacts.push({ pos: endPt.clone(), kind: 'metal' });
            tk.health -= spec.damage * 0.35;
            if (tk.health <= 0 && !tk.destroyed) {
              tk.destroyed = true;
              charVehicleMeshes(tk.group);
              triggerShockwave(state, tk.position, props, cars, barrels, npcs, -1, 'fire', helicopters, tanks, boats);
              addWantedHeat(state, 28);
              state.cash += 400;
            }
          } else if (hitPropIdx >= 0) {
            const pr = props[hitPropIdx];
            hitSomething = true;
            state.bulletImpacts.push({ pos: endPt.clone(), kind: 'metal' });
            const imp = state.activeWeapon === 'railgun' ? 28 : 11;
            pr.velocity.addScaledVector(rayDir, imp);
            pr.velocity.y = Math.max(pr.velocity.y, 4.5);
            if (state.activeWeapon === 'railgun') {
              state.explosions.push({ pos: endPt.clone(), scale: 0.85, kind: 'plasma' });
            }
          } else {
            const endSurf = getSurfaceInfo(endPt.x, endPt.z);
            if (endSurf.isWater && endPt.y <= endSurf.waterY + 0.6) {
              state.waterSplashQueue.push({ pos: new THREE.Vector3(endPt.x, endSurf.waterY, endPt.z), scale: 0.45 });
            } else if (hitGround || bestDist < spec.range - 0.1) {
              state.bulletImpacts.push({ pos: endPt.clone(), kind: 'concrete' });
            }
            if (state.activeWeapon === 'railgun') {
              state.explosions.push({ pos: endPt.clone(), scale: 0.75, kind: 'plasma' });
            }
          }
        }

        if (hitSomething) {
          state.hitMarkerTimer = 0.2;
          state.justHitTarget = true;
          if (scoredHeadshot) {
            state.headshotMarkerTimer = 0.36;
            state.justHeadshot = true;
          }
        }
        // Startle nearby citizens
        for (let ni = 0; ni < npcs.length; ni++) {
          const npc = npcs[ni];
          if (!npc.hostile && npc.position.distanceToSquared(state.position) < 30 * 30) {
            npc.panicTimer = Math.max(npc.panicTimer, 5.0);
          }
        }
      }
    }

    const candidateDist = state.isSwimming
      ? null
      : findGrappleTarget(
          state.position,
          camYaw,
          camPitch,
          colliders,
          _hitPt,
          _hitNormal,
          cameraPos,
          cameraForward
        );
    if (candidateDist !== null) {
      if (!state.candidateHit) state.candidateHit = new THREE.Vector3();
      if (!state.candidateNormal) state.candidateNormal = new THREE.Vector3();
      state.candidateHit.copy(_hitPt);
      state.candidateNormal.copy(_hitNormal);
    } else {
      state.candidateHit = null;
      state.candidateNormal = null;
    }

    if (input.ropeHeld && !state.ropeActive) {
      if (state.candidateHit && candidateDist !== null) {
        state.ropeActive = true;
        state.ropeAnchor.copy(state.candidateHit);
        state.ropeRestLength = THREE.MathUtils.clamp(candidateDist * 0.88, 5.5, 145.0);
        state.ropeTension = 0.25;
        state.justLatched = true;
        if (state.grounded) {
          state.velocity.y = Math.max(state.velocity.y, 9.0);
          state.grounded = false;
        }
      } else if (state.ropeShotFlashTimer <= 0) {
        const missDir = cameraForward
          ? cameraForward
          : _dir.set(-Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch)).normalize();
        const missOrig = cameraPos ? cameraPos : state.position;
        state.ropeShotTarget.copy(missOrig).addScaledVector(missDir, 55);
        state.ropeShotTarget.y = Math.max(0.5, state.ropeShotTarget.y);
        state.ropeShotFlashTimer = 0.14;
      }
    } else if (!input.ropeHeld && state.ropeActive) {
      state.ropeActive = false;
      state.ropeTension = 0;
    }

    if (input.slamQueued) {
      input.slamQueued = false;
      if (state.grounded) {
        triggerShockwave(state, state.position, props, cars, barrels, npcs, -1);
      } else {
        state.ropeActive = false;
        state.velocity.y = Math.min(state.velocity.y, -26.0);
        state.slamPendingImpact = true;
      }
    }

    if (input.jumpQueued) {
      input.jumpQueued = false;
      if (state.ropeActive) {
        state.ropeActive = false;
        state.ropeTension = 0;
        _camFwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
        state.velocity.y = Math.max(state.velocity.y, 5.0) + 13.0;
        state.velocity.addScaledVector(_camFwd, 10.5);
        state.justSwingReleased = true;
      } else if (state.grounded) {
        state.velocity.y = 14.5;
        state.grounded = false;
        state.justJumped = true;
      }
    }

    _camFwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    _camRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_camRight, input.moveX)
      .addScaledVector(_camFwd, input.moveY);
    if (_moveDir.lengthSq() > 1) _moveDir.normalize();

    const subStep = 1 / 120;
    const steps = Math.min(4, Math.max(1, Math.ceil(dt / subStep)));
    const h = dt / steps;

    for (let s = 0; s < steps; s++) {
      const preSurf = getSurfaceInfo(state.position.x, state.position.z);
      const inWater = preSurf.isWater && state.position.y <= preSurf.waterY + 0.15;
      state.isSwimming = inWater && !state.ropeActive;

      if (state.isSwimming) {
        // Real Swimming Buoyancy — Hero floats chest-deep and swims across ocean/river/lake!
        const swimTargetY = preSurf.waterY - 1.12;
        const bob = (swimTargetY - state.position.y) * 9.0;
        state.velocity.y += (bob - state.velocity.y * 4.5) * h;

        const swimSpd = input.reelHeld ? 10.5 : 7.0;
        state.velocity.x += (_moveDir.x * swimSpd - state.velocity.x) * Math.min(1, 5.5 * h);
        state.velocity.z += (_moveDir.z * swimSpd - state.velocity.z) * Math.min(1, 5.5 * h);

        if (input.ascendHeld && state.position.y > preSurf.waterY - 1.3) {
          state.velocity.y += 4.5 * h;
        }
      } else {
        state.velocity.y -= GRAVITY * h;

        if (state.grounded) {
          const baseSpd = input.reelHeld ? 25.0 : 15.0;
          const targetSpeed = baseSpd * charProfile.speedMult * (state.aimActive ? 0.65 : 1.0);
          const targetVx = _moveDir.x * targetSpeed;
          const targetVz = _moveDir.z * targetSpeed;
          const accelRate = _moveDir.lengthSq() > 0.01 ? 14.0 : 10.0;
          state.velocity.x += (targetVx - state.velocity.x) * Math.min(1, accelRate * h);
          state.velocity.z += (targetVz - state.velocity.z) * Math.min(1, accelRate * h);
        } else {
          const airForce = state.ropeActive ? 38.0 : 19.0;
          state.velocity.x += _moveDir.x * airForce * h;
          state.velocity.z += _moveDir.z * airForce * h;
        }
      }

      if (state.ropeActive) {
        if (input.reelHeld) {
          state.ropeRestLength = Math.max(3.5, state.ropeRestLength - 36.0 * h);
        }

        _toAnchor.set(
          state.ropeAnchor.x - state.position.x,
          state.ropeAnchor.y - (state.position.y + 1.35),
          state.ropeAnchor.z - state.position.z
        );
        const dist = _toAnchor.length();
        if (dist > 0.05) {
          _toAnchor.divideScalar(dist);

          if (input.reelHeld) {
            state.velocity.addScaledVector(_toAnchor, 52.0 * h);
          }

          if (state.position.y < 4.5 && state.velocity.y < 0 && state.ropeAnchor.y > 8.0) {
            state.velocity.y += 28.0 * h;
          }

          if (dist > state.ropeRestLength) {
            const stretch = dist - state.ropeRestLength;
            const radialVel = state.velocity.dot(_toAnchor);
            const springK = 110.0;
            const damperC = 11.0;
            const tensionAccel = Math.max(0, stretch * springK - radialVel * damperC);
            state.ropeTension = THREE.MathUtils.clamp(tensionAccel / 75, 0.18, 1.0);
            state.velocity.addScaledVector(_toAnchor, tensionAccel * h);

            if (radialVel < 0) {
              state.velocity.addScaledVector(_toAnchor, -radialVel * 0.88);
            }
            if (stretch > 1.4) {
              state.position.addScaledVector(_toAnchor, (stretch - 1.4) * 0.35);
            }
          } else {
            state.ropeTension = 0.14;
          }
        }
      }

      const speedSq = state.velocity.lengthSq();
      if (speedSq > 0.01) {
        const dragFactor = 1 - Math.min(0.4, 0.0025 * Math.sqrt(speedSq) * h);
        state.velocity.multiplyScalar(dragFactor);
      }

      const prevY = state.position.y;
      state.position.addScaledVector(state.velocity, h);

      if (state.position.x > MAP_HALF_EXTENT) {
        state.position.x = MAP_HALF_EXTENT;
        state.velocity.x = Math.min(0, state.velocity.x);
      } else if (state.position.x < -MAP_HALF_EXTENT) {
        state.position.x = -MAP_HALF_EXTENT;
        state.velocity.x = Math.max(0, state.velocity.x);
      }
      if (state.position.z > MAP_HALF_EXTENT) {
        state.position.z = MAP_HALF_EXTENT;
        state.velocity.z = Math.min(0, state.velocity.z);
      } else if (state.position.z < -MAP_HALF_EXTENT) {
        state.position.z = -MAP_HALF_EXTENT;
        state.velocity.z = Math.max(0, state.velocity.z);
      }

      // Authoritative surface height: plaza, sidewalks, bridges, Del Verano Pier, Marina Jetty, AND Sierra Kronos mountains!
      const surf = getSurfaceInfo(state.position.x, state.position.z);
      const floorY = surf.groundY;
      state.grounded = false;
      state.groundY = surf.isWater ? surf.waterY : floorY;

      if (!surf.isWater) {
        // Allow climbing straight out of water onto low shoreline / pier edge!
        const stepUpTol = state.isSwimming ? 1.75 : 0.0;
        if (state.position.y <= floorY && state.position.y >= floorY - stepUpTol - 2.0) {
          state.position.y = floorY;
          if (state.velocity.y < 0) state.velocity.y = 0;
          state.grounded = true;
          state.isSwimming = false;
          if (state.slamPendingImpact) {
            state.slamPendingImpact = false;
            triggerShockwave(state, state.position, props, cars, barrels, npcs, -1, 'slam', helicopters, tanks, boats);
          }
        }
      } else if (state.slamPendingImpact && state.position.y <= surf.waterY + 0.1) {
        state.slamPendingImpact = false;
        state.waterSplashQueue.push({ pos: new THREE.Vector3(state.position.x, surf.waterY, state.position.z), scale: 1.55 });
      }

      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        const exMinX = b.minX - HERO_RADIUS;
        const exMaxX = b.maxX + HERO_RADIUS;
        const exMinZ = b.minZ - HERO_RADIUS;
        const exMaxZ = b.maxZ + HERO_RADIUS;

        if (
          state.position.x > exMinX &&
          state.position.x < exMaxX &&
          state.position.z > exMinZ &&
          state.position.z < exMaxZ
        ) {
          if (prevY >= b.maxY - 0.55 && state.position.y <= b.maxY && state.velocity.y <= 0) {
            state.position.y = b.maxY;
            state.velocity.y = 0;
            state.grounded = true;
            state.groundY = b.maxY;
            if (state.slamPendingImpact) {
              state.slamPendingImpact = false;
              triggerShockwave(state, state.position, props, cars, barrels, npcs, -1);
            }
            continue;
          }

          if (state.position.y < b.maxY - 0.2 && state.position.y + HERO_HEIGHT > b.minY) {
            const penLeft = state.position.x - exMinX;
            const penRight = exMaxX - state.position.x;
            const penBack = state.position.z - exMinZ;
            const penFront = exMaxZ - state.position.z;

            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) {
              state.position.x = exMinX;
              state.velocity.x = Math.min(0, state.velocity.x);
            } else if (minPen === penRight) {
              state.position.x = exMaxX;
              state.velocity.x = Math.max(0, state.velocity.x);
            } else if (minPen === penBack) {
              state.position.z = exMinZ;
              state.velocity.z = Math.min(0, state.velocity.z);
            } else {
              state.position.z = exMaxZ;
              state.velocity.z = Math.max(0, state.velocity.z);
            }

            if (input.reelHeld || (_moveDir.lengthSq() > 0.2 && state.velocity.y > -5)) {
              state.velocity.y = Math.max(state.velocity.y, 9.5);
            }
          }
        }
      }
    }

    const horizSpeedSq = state.velocity.x * state.velocity.x + state.velocity.z * state.velocity.z;
    const combatAimFacing =
      WEAPONS[state.activeWeapon].isGun &&
      (state.aimActive || input.fireHeld || state.fireCooldown > 0.02);
    if (combatAimFacing) {
      const targetYaw = camYaw + Math.PI;
      let diff = targetYaw - state.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.yaw += diff * Math.min(1, 20 * dt);
    } else if (horizSpeedSq > 1.2) {
      const targetYaw = Math.atan2(state.velocity.x, state.velocity.z);
      let diff = targetYaw - state.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.yaw += diff * Math.min(1, 14 * dt);
    } else if (state.ropeActive) {
      const targetYaw = camYaw + Math.PI;
      let diff = targetYaw - state.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.yaw += diff * Math.min(1, 10 * dt);
    }
  }

  // Update passive/idle helicopters (spool down rotors + land SOLIDLY on rooftops or ground without clipping through buildings!)
  for (let i = 0; i < helicopters.length; i++) {
    const heli = helicopters[i];
    if (!heli.playerDriven) {
      heli.rotorSpeed = Math.max(0, heli.rotorSpeed - dt * 0.45);
      const prevY = heli.position.y;

      // Damp horizontal drift and block against skyscraper walls
      heli.velocity.x *= Math.max(0, 1 - 2.8 * dt);
      heli.velocity.z *= Math.max(0, 1 - 2.8 * dt);
      heli.position.x = THREE.MathUtils.clamp(
        heli.position.x + heli.velocity.x * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );
      heli.position.z = THREE.MathUtils.clamp(
        heli.position.z + heli.velocity.z * dt,
        -MAP_HALF_EXTENT,
        MAP_HALF_EXTENT
      );

      // Compute rooftop or ground support floor beneath helicopter
      let supportFloor = 0.24;
      for (let bIdx = 0; bIdx < colliders.length; bIdx++) {
        const b = colliders[bIdx];
        if (
          heli.position.x > b.minX - 2.4 &&
          heli.position.x < b.maxX + 2.4 &&
          heli.position.z > b.minZ - 2.4 &&
          heli.position.z < b.maxZ + 2.4
        ) {
          if (prevY >= b.maxY - 0.85) {
            supportFloor = Math.max(supportFloor, b.maxY);
          } else if (heli.position.y < b.maxY - 0.85) {
            resolveAABBEntityCollision(heli.position, heli.velocity, 2.8, [b], 0.15);
          }
        }
      }

      if (heli.position.y > supportFloor + 0.01) {
        heli.velocity.y = Math.max(heli.velocity.y - GRAVITY * 0.35 * dt, -10.0);
        heli.position.y = Math.max(supportFloor, heli.position.y + heli.velocity.y * dt);
      } else {
        heli.position.y = supportFloor;
        heli.velocity.set(0, 0, 0);
      }

      heli.pitch = THREE.MathUtils.lerp(heli.pitch, 0, Math.min(1, dt * 4));
      heli.roll = THREE.MathUtils.lerp(heli.roll, 0, Math.min(1, dt * 4));
      heli.group.position.copy(heli.position);
      heli.group.rotation.set(heli.pitch, heli.yaw, heli.roll);

      // Solid collision between on-foot hero and idle helicopter
      if (!state.activeVehicle) {
        resolveHeroSolidHull(state, heli.position, 2.35, 2.35, 2.4);
      }
    }
    heli.mainRotor.rotation.y += heli.rotorSpeed * 26.0 * dt;
    heli.tailRotor.rotation.x += heli.rotorSpeed * 32.0 * dt;
  }

  // Solid collision between on-foot hero and idle tanks
  if (!state.activeVehicle) {
    for (let i = 0; i < tanks.length; i++) {
      resolveHeroSolidHull(state, tanks[i].position, 2.2, 3.1, 2.25);
    }
  }

  // Idle Boat gentle buoyancy wave bobbing
  for (let i = 0; i < boats.length; i++) {
    const boat = boats[i];
    if (boat.playerDriven) continue;
    boat.bobPhase += dt * 1.45;
    boat.position.y = boat.waterBaseY + Math.sin(boat.bobPhase) * 0.14;
    boat.roll = Math.cos(boat.bobPhase * 0.72) * 0.025;
    boat.forwardSpeed *= Math.max(0, 1 - 1.2 * dt);
    boat.group.position.copy(boat.position);
    boat.group.rotation.order = 'YXZ';
    boat.group.rotation.set(0, boat.yaw, boat.roll);
  }

  // Persistent rising dark smoke / ember flame on destroyed cars & helicopters
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (!c.destroyed) continue;
    c.smokeTimer -= dt;
    if (c.smokeTimer <= 0) {
      c.smokeTimer = 0.22;
      state.wreckSmokeQueue.push({ pos: c.position.clone(), burning: true });
    }
  }
  for (let i = 0; i < helicopters.length; i++) {
    const hh = helicopters[i];
    if (!hh.destroyed) continue;
    hh.smokeTimer -= dt;
    if (hh.smokeTimer <= 0) {
      hh.smokeTimer = 0.26;
      state.wreckSmokeQueue.push({ pos: hh.position.clone(), burning: true });
    }
  }

  // Update Tank Cannon Shells (explosions on terrain, building, car, helicopter, tank, OR water splash!)
  for (let i = state.shells.length - 1; i >= 0; i--) {
    const shell = state.shells[i];
    shell.life -= dt;
    shell.velocity.y -= GRAVITY * 0.28 * dt;
    shell.position.addScaledVector(shell.velocity, dt);

    const shellSurf = getSurfaceInfo(shell.position.x, shell.position.z);
    let exploded = shell.life <= 0 || shell.position.y <= (shellSurf.isWater ? shellSurf.waterY : shellSurf.groundY + 0.15);
    let hitWater = shellSurf.isWater && shell.position.y <= shellSurf.waterY + 0.25;

    if (!exploded) {
      for (let bIdx = 0; bIdx < colliders.length; bIdx++) {
        const b = colliders[bIdx];
        if (
          shell.position.x > b.minX &&
          shell.position.x < b.maxX &&
          shell.position.z > b.minZ &&
          shell.position.z < b.maxZ &&
          shell.position.y < b.maxY
        ) {
          exploded = true;
          hitWater = false;
          break;
        }
      }
    }
    if (!exploded) {
      for (let cIdx = 0; cIdx < cars.length; cIdx++) {
        if (shell.position.distanceToSquared(cars[cIdx].position) < 10.5) {
          exploded = true;
          hitWater = false;
          break;
        }
      }
    }
    if (!exploded) {
      for (let hIdx = 0; hIdx < helicopters.length; hIdx++) {
        if (shell.position.distanceToSquared(helicopters[hIdx].position) < 14.0) {
          exploded = true;
          hitWater = false;
          break;
        }
      }
    }

    if (exploded) {
      if (hitWater) {
        state.waterSplashQueue.push({ pos: new THREE.Vector3(shell.position.x, shellSurf.waterY, shell.position.z), scale: 2.3 });
      } else {
        triggerShockwave(state, shell.position, props, cars, barrels, npcs, -1, 'fire', helicopters, tanks, boats);
      }
      state.shells.splice(i, 1);
    }
  }

  // Update traffic cars (skip AI movement for player-driven car)
  const horizSpeedSq = state.velocity.x * state.velocity.x + state.velocity.z * state.velocity.z;
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    if (car.playerDriven) continue;

    const prevCarX = car.position.x;
    const prevCarZ = car.position.z;

    if (car.stunTimer > 0) {
      car.stunTimer -= dt;
      car.velocity.y -= GRAVITY * dt;
      car.position.addScaledVector(car.velocity, dt);
      resolveAABBEntityCollision(car.position, car.velocity, 2.2, colliders);
      car.group.rotation.x += car.angularVelocity.x * dt;
      car.group.rotation.y += car.angularVelocity.y * dt;
      car.group.rotation.z += car.angularVelocity.z * dt;
      car.group.updateMatrix();

      const lowestLocalY = computeBoxLowestLocalY(
        car.group.quaternion,
        1.08,
        0.0,
        1.65,
        2.22
      );
      const minCenterY = 0.04 - lowestLocalY;
      if (car.position.y <= minCenterY) {
        car.position.y = minCenterY;
        car.velocity.y = car.velocity.y < -2.2 ? -car.velocity.y * 0.28 : 0;
        car.velocity.x *= Math.max(0, 1 - 4.5 * dt);
        car.velocity.z *= Math.max(0, 1 - 4.5 * dt);
        car.angularVelocity.multiplyScalar(Math.max(0, 1 - 6.5 * dt));
        car.group.rotation.x *= Math.max(0, 1 - 2.5 * dt);
        car.group.rotation.z *= Math.max(0, 1 - 2.5 * dt);
      }

      if (car.stunTimer <= 0) {
        if (!car.destroyed && car.baseSpeed > 0) {
          if (car.axis === 'z') {
            car.position.x = car.laneCoord;
            car.yaw = car.dir === 1 ? 0 : Math.PI;
          } else {
            car.position.z = car.laneCoord;
            car.yaw = car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
          }
          car.group.rotation.set(0, car.yaw, 0);
        }
        const restSurf = getSurfaceInfo(car.position.x, car.position.z);
        car.position.y = restSurf.isWater ? restSurf.waterY - 1.3 : restSurf.groundY;
        car.velocity.set(0, 0, 0);
        car.angularVelocity.set(0, 0, 0);
      }
    } else if (!car.destroyed && car.baseSpeed > 0) {
      if (car.axis === 'z') {
        car.position.z += car.dir * car.baseSpeed * dt;
        if (car.position.z > 340) car.position.z = -340;
        if (car.position.z < -340) car.position.z = 340;
      } else {
        car.position.x += car.dir * car.baseSpeed * dt;
        if (car.position.x > 420) car.position.x = -420;
        if (car.position.x < -420) car.position.x = 420;
      }
      const aiSurf = getSurfaceInfo(car.position.x, car.position.z);
      if (aiSurf.isWater) {
        // Turn traffic around instead of driving over open ocean!
        car.dir = car.dir === 1 ? -1 : 1;
        car.yaw = car.axis === 'z' ? (car.dir === 1 ? 0 : Math.PI) : car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        car.group.rotation.set(0, car.yaw, 0);
      } else {
        car.position.y = aiSurf.groundY;
      }
    }

    const carDx = car.position.x - prevCarX;
    const carDz = car.position.z - prevCarZ;

    if (!state.activeVehicle) {
      resolveHeroCarCollision(state, car, carDx, carDz, dt, horizSpeedSq, props, cars, barrels, npcs);
    } else if (state.activeVehicle.type === 'tank' || state.activeVehicle.type === 'car') {
      // Player-driven car/tank rams traffic cars!
      const dx = car.position.x - state.position.x;
      const dz = car.position.z - state.position.z;
      const distSq = dx * dx + dz * dz;
      const hitRad = state.activeVehicle.type === 'tank' ? 4.4 : 3.2;
      if (distSq < hitRad * hitRad && distSq > 0.01) {
        const d = Math.sqrt(distSq);
        const launch = state.activeVehicle.type === 'tank' ? 24 : 15;
        car.velocity.x += (dx / d) * launch;
        car.velocity.z += (dz / d) * launch;
        car.velocity.y = Math.max(car.velocity.y, 8.0);
        car.angularVelocity.set(2.5, 3.2, -2.0);
        car.stunTimer = 3.2;
      }
    }

    // AI traffic cars also bounce off tanks instead of ghosting through them
    if (car.stunTimer <= 0 && car.baseSpeed > 0) {
      for (let t = 0; t < tanks.length; t++) {
        const dx = car.position.x - tanks[t].position.x;
        const dz = car.position.z - tanks[t].position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 4.5 * 4.5 && dSq > 0.01) {
          const d = Math.sqrt(dSq);
          car.velocity.x = (dx / d) * 16.0;
          car.velocity.z = (dz / d) * 16.0;
          car.velocity.y = 6.5;
          car.angularVelocity.set(2.0, 2.8, -1.6);
          car.stunTimer = 2.8;
        }
      }
    }

    car.group.position.copy(car.position);
  }

  // Update dynamic physics crates
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    _offset.subVectors(p.position, state.position);
    const dist = _offset.length();
    const pushRad = state.activeVehicle ? p.radius + 2.4 : p.radius + HERO_RADIUS + 0.35;
    if (dist < pushRad && dist > 0.01) {
      _offset.divideScalar(dist);
      const pushSpeed = Math.max(8, Math.sqrt(horizSpeedSq) * 0.9);
      p.velocity.addScaledVector(_offset, pushSpeed);
      p.velocity.y = Math.max(p.velocity.y, 4.5);
      p.angularVelocity.set(
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8
      );
    }

    p.velocity.y -= GRAVITY * dt;
    p.position.addScaledVector(p.velocity, dt);
    resolveAABBEntityCollision(p.position, p.velocity, p.radius, colliders);
    p.mesh.rotation.x += p.angularVelocity.x * dt;
    p.mesh.rotation.y += p.angularVelocity.y * dt;
    p.mesh.rotation.z += p.angularVelocity.z * dt;

    const lowestCrateY = computeBoxLowestLocalY(p.mesh.quaternion, 0.8, 0.0, 1.6, 0.8);
    const minCrateY = 0.24 - lowestCrateY;
    if (p.position.y <= minCrateY) {
      p.position.y = minCrateY;
      p.velocity.y = p.velocity.y < -2 ? -p.velocity.y * 0.35 : 0;
      p.velocity.x *= Math.max(0, 1 - 5.5 * dt);
      p.velocity.z *= Math.max(0, 1 - 5.5 * dt);
      p.angularVelocity.multiplyScalar(Math.max(0, 1 - 6.0 * dt));
    }
    p.mesh.position.copy(p.position);
  }

  // Check Energy Core pickups (works on foot AND while flying/driving!)
  const pickupRadSq = state.activeVehicle ? 4.4 * 4.4 : 2.8 * 2.8;
  for (let i = 0; i < cores.length; i++) {
    const core = cores[i];
    if (core.collected) continue;
    core.phase += dt * 2.8;
    core.mesh.rotation.y = core.phase;
    core.mesh.position.y = core.position.y + Math.sin(core.phase) * 0.35;

    _offset.subVectors(core.position, state.position);
    _offset.y -= 1.0;
    if (_offset.lengthSq() < pickupRadSq) {
      core.collected = true;
      core.mesh.visible = false;
      state.coresCollected += 1;
      state.cash += 100;
      state.justPickedCore = true;
    }
  }

  // Update Strolling Citizens & Hostile Syndicate Guards
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    if (npc.respawnTimer > 0) {
      npc.respawnTimer = Math.max(0, npc.respawnTimer - dt);
      if (npc.respawnTimer <= 0) {
        npc.health = npc.maxHealth;
        npc.position.copy(npc.home);
        npc.group.position.copy(npc.position);
        npc.group.visible = true;
      }
      continue;
    }

    if (npc.panicTimer > 0) npc.panicTimer = Math.max(0, npc.panicTimer - dt);

    let dirX = npc.axis === 'x' ? npc.dir : 0;
    let dirZ = npc.axis === 'z' ? npc.dir : 0;
    let spd = npc.speed;

    const toHeroX = state.position.x - npc.position.x;
    const toHeroZ = state.position.z - npc.position.z;
    const dist = Math.hypot(toHeroX, toHeroZ);

    const policeAggroRange = state.wantedStars >= 1 ? 165 : 38;
    if (npc.hostile && dist < policeAggroRange && state.position.y < 24) {
      const aimX = dist > 0.1 ? toHeroX / dist : 0;
      const aimZ = dist > 0.1 ? toHeroZ / dist : 1;
      npc.group.rotation.y = Math.atan2(aimX, aimZ);

      // TRUE LINE-OF-SIGHT WALL CHECK: guards cannot shoot straight through skyscrapers!
      const npcEye = _origin.set(npc.position.x, npc.position.y + 1.45, npc.position.z);
      const losDir = _dir.set(toHeroX, state.position.y + 1.1 - npcEye.y, toHeroZ);
      const losDist = losDir.length();
      let hasLineOfSight = true;
      if (losDist > 0.5) {
        losDir.divideScalar(losDist);
        const wallT = raycastBuildings(npcEye, losDir, losDist - 0.5, colliders, _hitPt, _hitNormal, 0.4);
        if (wallT !== null) hasLineOfSight = false;
      }

      if (dist > 14 || !hasLineOfSight) {
        dirX = aimX;
        dirZ = aimZ;
        spd = state.wantedStars >= 2 ? 5.6 : 4.2;
      } else {
        spd = 0;
      }
      npc.fireCooldown -= dt;
      if (npc.fireCooldown <= 0 && hasLineOfSight && dist < 44) {
        npc.fireCooldown = state.wantedStars >= 3 ? 0.95 : 1.45;
        if (state.tracers.length < 24) {
          state.tracers.push({
            start: new THREE.Vector3(npc.position.x, npc.position.y + 1.35, npc.position.z),
            end: new THREE.Vector3(state.position.x, state.position.y + 1.1, state.position.z),
            color: 0xef4444,
            timer: 0.14,
          });
        }
        if (dist < 36 && !state.activeVehicle) {
          applyPlayerDamage(state, state.wantedStars >= 3 ? 9 : 6);
        }
      }
    } else if (!npc.hostile && npc.panicTimer > 0 && dist > 0.2 && dist < 42) {
      dirX = -toHeroX / dist;
      dirZ = -toHeroZ / dist;
      spd = 6.2;
    }

    if (spd > 0.1) {
      const nextNpcX = npc.position.x + dirX * spd * dt;
      const nextNpcZ = npc.position.z + dirZ * spd * dt;
      const npcSurf = getSurfaceInfo(nextNpcX, nextNpcZ);
      // Keep NPCs from walking into water or inside skyscraper walls!
      if (!npcSurf.isWater && !isInsideBuildingSide(nextNpcX, npcSurf.groundY, nextNpcZ, 0.55, colliders)) {
        npc.position.x = nextNpcX;
        npc.position.z = nextNpcZ;
        npc.position.y = npcSurf.groundY;
        npc.walkPhase += dt * spd * 2.4;
        npc.group.position.set(
          npc.position.x,
          npc.position.y + Math.abs(Math.sin(npc.walkPhase)) * 0.05,
          npc.position.z
        );
        if (!npc.hostile) {
          npc.group.rotation.y = Math.atan2(dirX, dirZ);
        }
      } else {
        npc.dir = npc.dir === 1 ? -1 : 1;
      }
      if (
        (!npc.hostile || state.wantedStars === 0) &&
        (Math.abs(npc.position.x - npc.home.x) > 26 ||
          Math.abs(npc.position.z - npc.home.z) > 26)
      ) {
        npc.dir = npc.dir === 1 ? -1 : 1;
      }
    }
  }

  // Dynamic Police Response: when Wanted Stars >= 1, deploy distant officers near player on dry land!
  if (state.wantedStars >= 1 && !state.isSwimming) {
    const desiredUnits = Math.min(4, 1 + state.wantedStars);
    let nearbyPolice = 0;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n.hostile || n.respawnTimer > 0) continue;
      if (Math.hypot(n.position.x - state.position.x, n.position.z - state.position.z) < 85) {
        nearbyPolice += 1;
      }
    }
    if (nearbyPolice < desiredUnits) {
      for (let i = 0; i < npcs.length && nearbyPolice < desiredUnits; i++) {
        const n = npcs[i];
        if (!n.hostile || n.respawnTimer > 0) continue;
        const distSq =
          (n.position.x - state.position.x) ** 2 + (n.position.z - state.position.z) ** 2;
        if (distSq > 95 * 95) {
          const angle = camYaw + Math.PI + (nearbyPolice - 1) * 0.9;
          const r = 38 + (i % 3) * 7;
          const sx = state.position.x + Math.sin(angle) * r;
          const sz = state.position.z + Math.cos(angle) * r;
          const surf = getSurfaceInfo(sx, sz);
          if (!surf.isWater && !isInsideBuildingSide(sx, surf.groundY, sz, 1.0, colliders)) {
            n.position.set(sx, surf.groundY, sz);
            n.group.position.copy(n.position);
            n.health = n.maxHealth;
            n.fireCooldown = 1.2;
            nearbyPolice += 1;
          }
        }
      }
    }
  }

  // Medkit & Armor Supply Pickups
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (pk.respawnTimer > 0) {
      pk.respawnTimer = Math.max(0, pk.respawnTimer - dt);
      if (pk.respawnTimer <= 0) pk.group.visible = true;
      continue;
    }
    pk.phase += dt * 2.4;
    pk.group.rotation.y = pk.phase;
    pk.group.position.y = pk.position.y + Math.sin(pk.phase) * 0.22;

    const dx = pk.position.x - state.position.x;
    const dz = pk.position.z - state.position.z;
    if (dx * dx + dz * dz < 6.25 && Math.abs(state.position.y - pk.position.y) < 2.5) {
      const needed = pk.isMedkit
        ? state.health < state.maxHealth - 0.5
        : state.armor < state.maxArmor - 0.5;
      if (needed) {
        if (pk.isMedkit) state.health = Math.min(state.maxHealth, state.health + 45);
        else state.armor = Math.min(state.maxArmor, state.armor + 50);
        pk.respawnTimer = 16;
        pk.group.visible = false;
        state.justPickedCore = true;
      }
    }
  }

  // Respawn detonated Explosive Barrels after 18s
  for (let i = 0; i < barrels.length; i++) {
    const br = barrels[i];
    if (br.respawnTimer > 0) {
      br.respawnTimer = Math.max(0, br.respawnTimer - dt);
      if (br.respawnTimer <= 0) {
        br.health = 20;
        br.group.visible = true;
      }
    }
  }

  // Interactive GTA Service Zones (Pay 'n' Spray & Ammu-Nation — painted floor stencil stays flat & unrotated)
  for (let i = 0; i < serviceZones.length; i++) {
    const z = serviceZones[i];
    if (z.cooldown > 0) {
      z.cooldown = Math.max(0, z.cooldown - dt);
      continue;
    }
    const dx = state.position.x - z.position.x;
    const dz = state.position.z - z.position.z;
    if (dx * dx + dz * dz < z.radius * z.radius && state.position.y < 6.0) {
      if (z.kind === 'pay_n_spray') {
        const needsService =
          state.wantedStars > 0 ||
          state.wantedHeat > 0 ||
          state.health < state.maxHealth - 1 ||
          (state.activeVehicle?.type === 'car' && cars[state.activeVehicle.index].health < 99);
        if (needsService) {
          const cost = state.cash >= 250 ? 250 : 0;
          state.cash -= cost;
          state.wantedHeat = 0;
          state.wantedStars = 0;
          state.health = state.maxHealth;
          if (state.activeVehicle?.type === 'car') {
            const c = cars[state.activeVehicle.index];
            c.health = c.style === 'heavy' ? 180 : 100;
          }
          z.cooldown = 4.5;
          state.justPickedCore = true;
          state.bannerText =
            cost > 0
              ? "PAY 'N' SPRAY: HEAT CLEARED & REPAIRED (-$250)"
              : "PAY 'N' SPRAY: FREE EMERGENCY RESPRAY!";
          state.bannerTimer = 3.0;
        }
      } else if (z.kind === 'ammu_nation') {
        const ownedGuns = WEAPON_ORDER.filter((id) => WEAPONS[id].isGun && state.ownedWeapons[id]);
        const needsRefill =
          state.armor < state.maxArmor - 1 ||
          ownedGuns.some(
            (id) =>
              state.ammo[id] < WEAPONS[id].magSize ||
              (state.reserveAmmo[id] ?? 0) < WEAPONS[id].magSize * 2
          );
        if (needsRefill) {
          const cost = state.cash >= 200 ? 200 : 0;
          state.cash -= cost;
          state.armor = state.maxArmor;
          for (const id of ownedGuns) {
            state.ammo[id] = WEAPONS[id].magSize;
            state.reserveAmmo[id] = Math.max(state.reserveAmmo[id] ?? 0, WEAPONS[id].magSize * 4);
          }
          z.cooldown = 4.5;
          state.justReloaded = true;
          state.bannerText =
            cost > 0
              ? 'AMMU-NATION: FULL ARSENAL & ARMOR (-$200)'
              : 'AMMU-NATION: TACTICAL RESUPPLY!';
          state.bannerTimer = 3.0;
        }
      }
    }
  }

  // Storyline Mission Progression
  const story = getStorylineSpec(state.storylineId);
  const stage = story.stages[Math.min(2, state.missionStage)];
  const mDist = Math.hypot(
    state.position.x - stage.target.x,
    state.position.z - stage.target.z
  );
  let completed = false;
  if (state.storylineId === 'shadow_protocol') {
    if (state.missionStage === 0) completed = state.kills >= state.killsAtStageStart + 2;
    else if (state.missionStage === 1) completed = mDist < 12.0;
    else completed = state.activeVehicle?.type === 'helicopter';
  } else if (state.storylineId === 'street_king') {
    if (state.missionStage === 0) completed = state.activeVehicle?.type === 'car';
    else if (state.missionStage === 1) completed = mDist < 16.0;
    else completed = state.activeVehicle?.type === 'tank' || mDist < 10.0;
  } else {
    if (state.missionStage === 0) completed = state.kills >= state.killsAtStageStart + 1;
    else if (state.missionStage === 1)
      completed = state.coresCollected >= state.coresAtStageStart + 3;
    else completed = mDist < 16.0;
  }

  if (completed) {
    state.cash += stage.reward;
    state.justCompletedMission = true;
    if (state.missionStage < 2) {
      state.missionStage += 1;
      state.bannerText = `MISSION COMPLETE +$${stage.reward}`;
    } else {
      const nextIdx = (STORYLINES.findIndex((s) => s.id === state.storylineId) + 1) % STORYLINES.length;
      state.storylineId = STORYLINES[nextIdx].id;
      state.missionStage = 0;
      state.bannerText = `STORY COMPLETE +$${stage.reward}! NEXT: ${STORYLINES[nextIdx].title}`;
    }
    state.killsAtStageStart = state.kills;
    state.coresAtStageStart = state.coresCollected;
    state.bannerTimer = 3.4;
  }
}

function resolveHeroSolidHull(
  state: HeroPhysicsState,
  center: THREE.Vector3,
  halfX: number,
  halfZ: number,
  height: number
) {
  const dx = state.position.x - center.x;
  const dz = state.position.z - center.z;
  const exX = halfX + HERO_RADIUS;
  const exZ = halfZ + HERO_RADIUS;
  if (Math.abs(dx) >= exX || Math.abs(dz) >= exZ) return;

  const topY = center.y + height;
  if (state.position.y >= topY - 0.55 && state.position.y <= topY + 0.25 && state.velocity.y <= 1.0) {
    state.position.y = topY;
    if (state.velocity.y < 0) state.velocity.y = 0;
    state.grounded = true;
    state.groundY = topY;
    return;
  }

  if (state.position.y < topY - 0.2 && state.position.y + HERO_HEIGHT > center.y) {
    const penX = exX - Math.abs(dx);
    const penZ = exZ - Math.abs(dz);
    if (penX < penZ) {
      state.position.x += dx >= 0 ? penX : -penX;
      state.velocity.x = 0;
    } else {
      state.position.z += dz >= 0 ? penZ : -penZ;
      state.velocity.z = 0;
    }
  }
}

function computeBoxLowestLocalY(
  quat: THREE.Quaternion,
  hx: number,
  minY: number,
  maxY: number,
  hz: number
): number {
  _carQuatMat.makeRotationFromQuaternion(quat);
  const e = _carQuatMat.elements;
  const m10 = e[1];
  const m11 = e[5];
  const m12 = e[9];
  const centerY = (minY + maxY) * 0.5;
  const hy = (maxY - minY) * 0.5;
  return centerY * m11 - (Math.abs(m10) * hx + Math.abs(m11) * hy + Math.abs(m12) * hz);
}

function resolveHeroCarCollision(
  state: HeroPhysicsState,
  car: TrafficCar,
  carDx: number,
  carDz: number,
  dt: number,
  horizSpeedSq: number,
  props: DynamicPropBody[],
  cars: TrafficCar[],
  barrels: ExplosiveBarrel[],
  npcs: NpcCitizen[]
) {
  const carYaw = car.stunTimer > 0 ? car.group.rotation.y : car.yaw;
  const cosY = Math.cos(carYaw);
  const sinY = Math.sin(carYaw);

  const relX = state.position.x - car.position.x;
  const relZ = state.position.z - car.position.z;
  const localX = relX * cosY - relZ * sinY;
  const localZ = relX * sinY + relZ * cosY;

  const halfW = 1.08 + HERO_RADIUS;
  const halfL = 2.24 + HERO_RADIUS;
  const carBottom = car.position.y;
  const carTop = car.position.y + 1.65;

  if (Math.abs(localX) >= halfW || Math.abs(localZ) >= halfL) {
    return;
  }

  if (
    state.position.y >= carTop - 0.55 &&
    state.position.y <= carTop + 0.18 &&
    state.velocity.y <= 1.5
  ) {
    state.position.y = carTop;
    state.position.x += carDx;
    state.position.z += carDz;
    if (state.velocity.y < 0) state.velocity.y = 0;
    state.grounded = true;
    state.groundY = carTop;
    if (state.slamPendingImpact) {
      state.slamPendingImpact = false;
      triggerShockwave(state, state.position, props, cars, barrels, npcs, -1);
    }
    return;
  }

  if (state.position.y < carTop - 0.15 && state.position.y + HERO_HEIGHT > carBottom) {
    const heroSpd = Math.sqrt(horizSpeedSq);

    const penX = halfW - Math.abs(localX);
    const penZ = halfL - Math.abs(localZ);
    let pushLocalX = 0;
    let pushLocalZ = 0;
    if (penX < penZ) {
      pushLocalX = localX >= 0 ? penX : -penX;
    } else {
      pushLocalZ = localZ >= 0 ? penZ : -penZ;
    }

    const pushWorldX = pushLocalX * cosY + pushLocalZ * sinY;
    const pushWorldZ = -pushLocalX * sinY + pushLocalZ * cosY;
    state.position.x += pushWorldX;
    state.position.z += pushWorldZ;

    if (heroSpd > 11 || state.slamPendingImpact) {
      const dirX = car.position.x - state.position.x;
      const dirZ = car.position.z - state.position.z;
      const d = Math.hypot(dirX, dirZ) || 1;
      const launch = Math.max(15, heroSpd * 0.9);
      car.velocity.x += (dirX / d) * launch;
      car.velocity.z += (dirZ / d) * launch;
      car.velocity.y = Math.max(car.velocity.y, 9.5);
      car.angularVelocity.set(2.8, 3.6, -2.2);
      car.stunTimer = 3.2;
      if (state.slamPendingImpact) {
        state.slamPendingImpact = false;
        triggerShockwave(state, state.position, props, cars, barrels, npcs, -1);
      }
    } else {
      const carVx = dt > 0 ? carDx / dt : 0;
      const carVz = dt > 0 ? carDz / dt : 0;
      const carSpeedSq = carVx * carVx + carVz * carVz;
      if (carSpeedSq > 1.0) {
        const pushLen = Math.hypot(pushWorldX, pushWorldZ) || 1;
        const nx = pushWorldX / pushLen;
        const nz = pushWorldZ / pushLen;
        state.velocity.x = carVx * 0.85 + nx * 10.5;
        state.velocity.z = carVz * 0.85 + nz * 10.5;
        state.velocity.y = Math.max(state.velocity.y, 5.2);
        state.grounded = false;
      }
    }
  }
}

/** Darkens destroyed vehicle paint/trim into authentic burnt-out charred soot metal */
function charVehicleMeshes(group: THREE.Group) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const next = mats.map((m) => {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
          const cloned = m.clone();
          cloned.color.setHex(0x1f1d1b);
          cloned.roughness = 0.96;
          cloned.metalness = 0.14;
          cloned.emissive.setHex(0x000000);
          if ('clearcoat' in cloned) {
            (cloned as THREE.MeshPhysicalMaterial).clearcoat = 0;
          }
          return cloned;
        }
        return m;
      });
      child.material = Array.isArray(child.material) ? next : next[0];
    }
  });
}

function destroyCar(
  state: HeroPhysicsState,
  car: TrafficCar,
  props: DynamicPropBody[],
  cars: TrafficCar[],
  barrels: ExplosiveBarrel[],
  npcs: NpcCitizen[],
  boats?: BoatVehicle[],
  helicopters?: HelicopterVehicle[],
  tanks?: TankVehicle[]
) {
  if (car.destroyed) return;
  car.destroyed = true;
  car.health = 0;
  car.baseSpeed = 0;
  car.forwardSpeed = 0;
  car.smokeTimer = 0.05;
  charVehicleMeshes(car.group);

  // If player was inside the burning car, eject & inflict heavy blast damage!
  if (car.playerDriven) {
    car.playerDriven = false;
    state.activeVehicle = null;
    state.position.set(car.position.x + 2.8, car.position.y + 1.2, car.position.z);
    state.velocity.set(4.5, 8.5, 0);
    applyPlayerDamage(state, 42);
  }

  // Launch wreck upwards with violent spin
  car.velocity.y = Math.max(car.velocity.y, 11.5);
  car.angularVelocity.set(
    (Math.random() - 0.5) * 4.2,
    (Math.random() - 0.5) * 4.5,
    (Math.random() - 0.5) * 3.8
  );
  car.stunTimer = 4.5;

  addWantedHeat(state, 18);
  state.cash += 120;
  triggerShockwave(state, car.position, props, cars, barrels, npcs, -1, 'fire', helicopters, tanks, boats);
}

function detonateBarrel(
  state: HeroPhysicsState,
  barrel: ExplosiveBarrel,
  props: DynamicPropBody[],
  cars: TrafficCar[],
  barrels: ExplosiveBarrel[],
  npcs: NpcCitizen[],
  boats?: BoatVehicle[],
  helicopters?: HelicopterVehicle[],
  tanks?: TankVehicle[]
) {
  barrel.respawnTimer = 18.0;
  barrel.group.visible = false;
  state.cash += 50;
  addWantedHeat(state, 10);
  triggerShockwave(state, barrel.position, props, cars, barrels, npcs, -1, 'fire', helicopters, tanks, boats);
}

function triggerShockwave(
  state: HeroPhysicsState,
  origin: THREE.Vector3,
  props: DynamicPropBody[],
  cars: TrafficCar[],
  barrels: ExplosiveBarrel[],
  npcs: NpcCitizen[],
  excludeCarIndex: number,
  explosionKind: 'fire' | 'plasma' | 'slam' = 'slam',
  helicopters?: HelicopterVehicle[],
  tanks?: TankVehicle[],
  boats?: BoatVehicle[]
) {
  const surf = getSurfaceInfo(origin.x, origin.z);
  state.shockwaveJustTriggered = origin.clone();
  if (surf.isWater && origin.y < surf.waterY + 1.5) {
    state.explosions.push({ pos: new THREE.Vector3(origin.x, surf.waterY, origin.z), scale: 1.85, kind: 'splash' });
  } else {
    state.explosions.push({
      pos: origin.clone(),
      scale: explosionKind === 'fire' ? 1.65 : 1.15,
      kind: explosionKind,
    });
  }
  const radius = explosionKind === 'fire' ? 24.0 : 19.0;

  // Chain-detonate nearby explosive barrels
  for (let i = 0; i < barrels.length; i++) {
    const br = barrels[i];
    if (br.respawnTimer > 0) continue;
    if (br.position.distanceToSquared(origin) < 12.5 * 12.5) {
      detonateBarrel(state, br, props, cars, barrels, npcs, boats, helicopters, tanks);
    }
  }

  // Blast damage to nearby NPCs / SWAT guards
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    if (npc.respawnTimer > 0) continue;
    const dSq = npc.position.distanceToSquared(origin);
    if (dSq < 16 * 16) {
      npc.health -= explosionKind === 'fire' ? 115 : 55;
      npc.panicTimer = 6.0;
      if (npc.health <= 0) {
        npc.respawnTimer = 14.0;
        npc.group.visible = false;
        state.kills += 1;
        if (npc.hostile) {
          state.cash += 150;
          addWantedHeat(state, 7);
        } else {
          addWantedHeat(state, 20);
        }
      }
    }
  }

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const dx = p.position.x - origin.x;
    const dz = p.position.z - origin.z;
    const horizDist = Math.hypot(dx, dz);
    const totalDist = Math.hypot(dx, p.position.y - origin.y, dz);
    if (totalDist < radius) {
      const falloff = Math.max(0.2, 1 - totalDist / radius);
      const nx = horizDist > 0.05 ? dx / horizDist : 1;
      const nz = horizDist > 0.05 ? dz / horizDist : 0;
      p.velocity.x += nx * 24 * falloff;
      p.velocity.z += nz * 24 * falloff;
      p.velocity.y = Math.max(p.velocity.y, 13 * falloff);
      p.angularVelocity.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      );
    }
  }

  // REAL GTA VEHICLE BLAST DAMAGE & CHAIN-REACTION DESTRUCTION!
  for (let i = 0; i < cars.length; i++) {
    if (i === excludeCarIndex) continue;
    const car = cars[i];
    const dx = car.position.x - origin.x;
    const dz = car.position.z - origin.z;
    const horizDist = Math.hypot(dx, dz);
    const totalDist = Math.hypot(dx, car.position.y - origin.y, dz);
    if (totalDist < radius) {
      const falloff = Math.max(0.25, 1 - totalDist / radius);
      const nx = horizDist > 0.05 ? dx / horizDist : car.dir;
      const nz = horizDist > 0.05 ? dz / horizDist : 0;
      car.velocity.x += nx * 24 * falloff;
      car.velocity.z += nz * 24 * falloff;
      car.velocity.y = Math.max(car.velocity.y, 12.5 * falloff);
      car.angularVelocity.set(
        (Math.random() - 0.5) * 4.8,
        (Math.random() - 0.5) * 5.2,
        (Math.random() - 0.5) * 4.8
      );
      car.stunTimer = Math.max(car.stunTimer, 3.4);

      if (!car.destroyed && explosionKind !== 'slam') {
        const blastDmg = (explosionKind === 'fire' ? 145 : 75) * falloff;
        car.health -= blastDmg;
        if (car.health <= 0) {
          destroyCar(state, car, props, cars, barrels, npcs, boats, helicopters, tanks);
        }
      }
    }
  }

  // Blast damage to Helicopters & Tanks
  if (helicopters && explosionKind !== 'slam') {
    for (let i = 0; i < helicopters.length; i++) {
      const hh = helicopters[i];
      if (hh.destroyed) continue;
      const dist = hh.position.distanceTo(origin);
      if (dist < radius) {
        hh.health -= 120 * Math.max(0.25, 1 - dist / radius);
        if (hh.health <= 0) {
          hh.destroyed = true;
          charVehicleMeshes(hh.group);
          state.cash += 250;
          addWantedHeat(state, 20);
        }
      }
    }
  }
  if (tanks && explosionKind !== 'slam') {
    for (let i = 0; i < tanks.length; i++) {
      const tk = tanks[i];
      if (tk.destroyed) continue;
      const dist = tk.position.distanceTo(origin);
      if (dist < radius) {
        tk.health -= 95 * Math.max(0.25, 1 - dist / radius);
        if (tk.health <= 0) {
          tk.destroyed = true;
          charVehicleMeshes(tk.group);
          state.cash += 400;
          addWantedHeat(state, 25);
        }
      }
    }
  }
}
