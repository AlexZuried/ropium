import * as THREE from 'three';
import {
  MAP_HALF_EXTENT,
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

export type VehicleType = 'car' | 'helicopter' | 'tank';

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
  explosions: Array<{ pos: THREE.Vector3; scale: number; kind: 'fire' | 'plasma' | 'slam' }>;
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
  ammo: Record<WeaponId, number>;
  fireCooldown: number;
  reloadTimer: number;
  aimActive: boolean;
  hitMarkerTimer: number;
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
  outNormal: THREE.Vector3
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

    if (tmax >= Math.max(0, tmin) && tmin > 3.0 && tmin < closestT) {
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
  outNormal: THREE.Vector3
): number | null {
  _origin.set(heroPos.x, heroPos.y + 1.5, heroPos.z);

  const aimPitch = THREE.MathUtils.clamp(camPitch + 0.22, -0.2, 1.05);
  const cp = Math.cos(aimPitch);
  _dir.set(-Math.sin(camYaw) * cp, Math.sin(aimPitch), -Math.cos(camYaw) * cp).normalize();

  const direct = raycastBuildings(_origin, _dir, MAX_ROPE_RANGE, colliders, outPoint, outNormal);
  if (direct !== null) return direct;

  const offsets: Array<[number, number]> = [
    [0, 0.24],
    [0.18, 0.2],
    [-0.18, 0.2],
    [0.34, 0.28],
    [-0.34, 0.28],
    [0.5, 0.34],
    [-0.5, 0.34],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const yawOff = camYaw + offsets[i][0];
    const pitchOff = Math.min(aimPitch + offsets[i][1], 1.15);
    const cpo = Math.cos(pitchOff);
    _dir.set(-Math.sin(yawOff) * cpo, Math.sin(pitchOff), -Math.cos(yawOff) * cpo).normalize();
    const hit = raycastBuildings(_origin, _dir, MAX_ROPE_RANGE, colliders, outPoint, outNormal);
    if (hit !== null) return hit;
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
  let maxY = 0.28;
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
  tanks: TankVehicle[]
): ActiveVehicleRef | null {
  let bestDistSq = 7.5 * 7.5;
  let best: ActiveVehicleRef | null = null;

  for (let i = 0; i < helicopters.length; i++) {
    const d2 = heroPos.distanceToSquared(helicopters[i].position);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = { type: 'helicopter', index: i, label: 'Fly Heli' };
    }
  }

  for (let i = 0; i < tanks.length; i++) {
    const d2 = heroPos.distanceToSquared(tanks[i].position);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = { type: 'tank', index: i, label: 'Drive Tank' };
    }
  }

  for (let i = 0; i < cars.length; i++) {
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
  cores: EnergyCore[],
  npcs: NpcCitizen[],
  pickups: SupplyPickup[],
  barrels: ExplosiveBarrel[],
  serviceZones: ServiceZone[],
  drivingMode: DrivingMode,
  dt: number
) {
  state.justLatched = false;
  state.justJumped = false;
  state.justSwingReleased = false;
  state.justPickedCore = false;
  state.justFiredCannon = false;
  state.justFiredGun = null;
  state.justHitTarget = false;
  state.justReloaded = false;
  state.justHonked = false;
  state.justCompletedMission = false;
  state.justEnteredVehicle = false;
  state.justWasted = false;
  state.justRespawned = false;
  state.justCrashed = false;
  state.justScreeched = false;
  state.shockwaveJustTriggered = null;
  state.explosions.length = 0;

  if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - dt);
  if (state.hitMarkerTimer > 0) state.hitMarkerTimer = Math.max(0, state.hitMarkerTimer - dt);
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

  // Weapon switching & reload handling
  if (input.weaponSwitchQueued) {
    input.weaponSwitchQueued = false;
    const idx = WEAPON_ORDER.indexOf(state.activeWeapon);
    state.activeWeapon = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
    state.reloadTimer = 0;
    state.justReloaded = true;
  }

  if (state.reloadTimer > 0) {
    state.reloadTimer = Math.max(0, state.reloadTimer - dt);
    if (state.reloadTimer === 0) {
      state.ammo[state.activeWeapon] = WEAPONS[state.activeWeapon].magSize;
    }
  }

  if (input.reloadQueued) {
    input.reloadQueued = false;
    const spec = WEAPONS[state.activeWeapon];
    if (spec.isGun && state.reloadTimer <= 0 && state.ammo[state.activeWeapon] < spec.magSize) {
      state.reloadTimer = 0.95;
      state.justReloaded = true;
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

  // Detect nearby vehicle when on foot
  state.nearbyVehicle = state.activeVehicle
    ? null
    : findNearestVehicle(state.position, cars, helicopters, tanks);

  // Handle Enter / Exit Vehicle toggle
  if (input.vehicleToggleQueued) {
    input.vehicleToggleQueued = false;
    if (state.activeVehicle) {
      const av = state.activeVehicle;
      if (av.type === 'car') {
        const car = cars[av.index];
        car.playerDriven = false;
        car.forwardSpeed = 0;
        car.baseSpeed = 0; // Stays parked where player left it
        findSafeExitPosition(car.position, car.yaw, 2.7, 0.25, colliders, state.position);
      } else if (av.type === 'helicopter') {
        const heli = helicopters[av.index];
        heli.playerDriven = false;
        heli.engineOn = false;
        findSafeExitPosition(heli.position, heli.yaw, 3.6, 0.25, colliders, state.position);
      } else if (av.type === 'tank') {
        const tank = tanks[av.index];
        tank.playerDriven = false;
        tank.forwardSpeed = 0;
        findSafeExitPosition(tank.position, tank.yaw, 3.6, 0.25, colliders, state.position);
      }
      state.velocity.set(0, 2.5, 0);
      state.activeVehicle = null;
      state.ropeActive = false;
    } else if (state.nearbyVehicle) {
      const nv = state.nearbyVehicle;
      state.activeVehicle = { ...nv };
      state.ropeActive = false;
      state.ropeTension = 0;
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
      car.position.y = 0.04;

      if (braking && Math.abs(car.forwardSpeed) > 10.5) {
        state.justScreeched = true;
      } else if (Math.abs(steerInput) > 0.6 && Math.abs(car.forwardSpeed) > 19.0) {
        state.justScreeched = true;
      }

      if (resolveAABBEntityCollision(car.position, car.velocity, 2.2, colliders, 0.25)) {
        if (Math.abs(car.forwardSpeed) > 12.0) {
          state.justCrashed = true;
        }
        car.forwardSpeed *= -0.25;
      }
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
        triggerShockwave(state, car.position, props, cars, barrels, npcs, state.activeVehicle.index);
      }

      state.position.copy(car.position);
      state.velocity.copy(car.velocity);
      state.yaw = car.yaw;
      state.grounded = true;
      state.groundY = 0.04;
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
      tank.position.y = 0.24;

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

      // Fire tank cannon on Slam / Fire button or Space
      if (tank.fireCooldown > 0) tank.fireCooldown = Math.max(0, tank.fireCooldown - dt);
      if ((input.slamQueued || input.jumpQueued) && tank.fireCooldown <= 0) {
        input.slamQueued = false;
        input.jumpQueued = false;
        tank.fireCooldown = 0.65;
        tank.muzzlePoint.getWorldPosition(_muzzleWorld);
        const worldTurretYaw = tank.yaw + tank.turretYaw;
        const aimPitch = THREE.MathUtils.clamp(camPitch + 0.08, -0.15, 0.45);
        const cp = Math.cos(aimPitch);
        const shellVel = new THREE.Vector3(
          Math.sin(worldTurretYaw) * cp * 88,
          Math.sin(aimPitch) * 88 + 2.5,
          Math.cos(worldTurretYaw) * cp * 88
        );
        state.shells.push({
          position: _muzzleWorld.clone(),
          velocity: shellVel,
          life: 2.5,
        });
        state.justFiredCannon = true;
      } else {
        input.slamQueued = false;
        input.jumpQueued = false;
      }

      state.position.copy(tank.position);
      state.velocity.copy(tank.velocity);
      state.yaw = tank.yaw;
      state.grounded = true;
      state.groundY = 0.24;
    }
  } else {
    // BRANCH B: Hero is ON FOOT (Guns + Aiming + Rope Swinging + Parkour + Slam)
    const spec = WEAPONS[state.activeWeapon];
    state.aimActive = spec.isGun && input.aimHeld;

    // On-foot gunfire with raycast against buildings, NPCs, cars, and dynamic props
    if (
      spec.isGun &&
      input.fireHeld &&
      state.fireCooldown <= 0 &&
      state.reloadTimer <= 0
    ) {
      if (state.ammo[state.activeWeapon] <= 0) {
        state.reloadTimer = 0.95;
        state.justReloaded = true;
      } else {
        state.ammo[state.activeWeapon] -= 1;
        state.fireCooldown = spec.fireInterval;
        state.justFiredGun = state.activeWeapon;

        // Turn hero to face aim direction when shooting
        state.yaw = camYaw + Math.PI;

        const cp = Math.cos(camPitch);
        const baseFwd = new THREE.Vector3(
          -Math.sin(camYaw) * cp,
          Math.sin(camPitch),
          -Math.cos(camYaw) * cp
        ).normalize();
        const camRight = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
        const camUp = new THREE.Vector3().crossVectors(camRight, baseFwd).normalize();

        const muzzle = new THREE.Vector3(
          state.position.x + camRight.x * 0.38 + baseFwd.x * 0.5,
          state.position.y + 1.42,
          state.position.z + camRight.z * 0.38 + baseFwd.z * 0.5
        );
        const spreadScale = state.aimActive ? 0.42 : 1.0;

        let hitSomething = false;
        for (let p = 0; p < spec.pellets; p++) {
          const sx = (Math.random() - 0.5) * 2 * spec.spread * spreadScale;
          const sy = (Math.random() - 0.5) * 2 * spec.spread * spreadScale;
          const rayDir = baseFwd
            .clone()
            .addScaledVector(camRight, sx)
            .addScaledVector(camUp, sy)
            .normalize();

          let bestDist =
            raycastBuildings(muzzle, rayDir, spec.range, colliders, _hitPt, _hitNormal) ??
            spec.range;
          let hitNpcIdx = -1;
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
            if (proj > 0.5 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 0.95 * 0.95) {
                bestDist = proj;
                hitBarrelIdx = bi;
              }
            }
          }

          // Check NPCs
          for (let ni = 0; ni < npcs.length; ni++) {
            const npc = npcs[ni];
            if (npc.respawnTimer > 0) continue;
            const cx = npc.position.x - muzzle.x;
            const cy = npc.position.y + 0.95 - muzzle.y;
            const cz = npc.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.5 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              const hitR = state.aimActive ? 0.92 : 1.12;
              if (px * px + py * py + pz * pz <= hitR * hitR) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = ni;
              }
            }
          }

          // Check Cars
          for (let ci = 0; ci < cars.length; ci++) {
            const c = cars[ci];
            const cx = c.position.x - muzzle.x;
            const cy = c.position.y + 0.9 - muzzle.y;
            const cz = c.position.z - muzzle.z;
            const proj = cx * rayDir.x + cy * rayDir.y + cz * rayDir.z;
            if (proj > 0.8 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 2.3 * 2.3) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = -1;
                hitCarIdx = ci;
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
            if (proj > 0.5 && proj < bestDist) {
              const px = cx - rayDir.x * proj;
              const py = cy - rayDir.y * proj;
              const pz = cz - rayDir.z * proj;
              if (px * px + py * py + pz * pz <= 1.25 * 1.25) {
                bestDist = proj;
                hitBarrelIdx = -1;
                hitNpcIdx = -1;
                hitCarIdx = -1;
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
            timer: state.activeWeapon === 'railgun' ? 0.22 : 0.085,
          });

          if (hitBarrelIdx >= 0) {
            const br = barrels[hitBarrelIdx];
            hitSomething = true;
            br.health -= spec.damage;
            if (br.health <= 0 && br.respawnTimer <= 0) {
              detonateBarrel(state, br, props, cars, barrels, npcs);
            }
          } else if (hitNpcIdx >= 0) {
            const npc = npcs[hitNpcIdx];
            hitSomething = true;
            npc.health -= spec.damage;
            npc.panicTimer = 6.0;
            if (npc.health <= 0) {
              npc.respawnTimer = 14.0;
              npc.group.visible = false;
              state.kills += 1;
              if (npc.hostile) {
                state.cash += 150;
                addWantedHeat(state, 7);
              } else {
                addWantedHeat(state, 24);
              }
            }
          } else if (hitCarIdx >= 0) {
            const c = cars[hitCarIdx];
            hitSomething = true;
            const imp =
              state.activeWeapon === 'railgun'
                ? 22
                : state.activeWeapon === 'shotgun'
                  ? 7.5
                  : 3.5;
            c.velocity.addScaledVector(rayDir, imp);
            c.velocity.y = Math.max(c.velocity.y, imp * 0.25);
            c.stunTimer = Math.max(c.stunTimer, 1.8);
            c.health -= spec.damage * 0.72;
            addWantedHeat(state, 4);
            if (state.activeWeapon === 'railgun') {
              state.explosions.push({ pos: endPt.clone(), scale: 0.95, kind: 'plasma' });
            }
            if (c.health <= 0) {
              c.health = c.style === 'heavy' ? 180 : 100;
              state.explosions.push({ pos: c.position.clone(), scale: 1.45, kind: 'fire' });
              triggerShockwave(state, c.position, props, cars, barrels, npcs, -1, 'fire');
              addWantedHeat(state, 18);
              state.cash += 120;
            }
          } else if (hitPropIdx >= 0) {
            const pr = props[hitPropIdx];
            hitSomething = true;
            const imp = state.activeWeapon === 'railgun' ? 28 : 11;
            pr.velocity.addScaledVector(rayDir, imp);
            pr.velocity.y = Math.max(pr.velocity.y, 4.5);
            if (state.activeWeapon === 'railgun') {
              state.explosions.push({ pos: endPt.clone(), scale: 0.85, kind: 'plasma' });
            }
          } else if (state.activeWeapon === 'railgun') {
            state.explosions.push({ pos: endPt.clone(), scale: 0.75, kind: 'plasma' });
          }
        }

        if (hitSomething) {
          state.hitMarkerTimer = 0.18;
          state.justHitTarget = true;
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

    const candidateDist = findGrappleTarget(
      state.position,
      camYaw,
      camPitch,
      colliders,
      _hitPt,
      _hitNormal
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
        state.ropeRestLength = THREE.MathUtils.clamp(candidateDist * 0.86, 5.5, 135.0);
        state.ropeTension = 0.25;
        state.justLatched = true;
        if (state.grounded) {
          state.velocity.y = Math.max(state.velocity.y, 9.0);
          state.grounded = false;
        }
      } else if (state.ropeShotFlashTimer <= 0) {
        const aimPitch = THREE.MathUtils.clamp(camPitch + 0.22, -0.2, 1.0);
        const cp = Math.cos(aimPitch);
        _dir.set(-Math.sin(camYaw) * cp, Math.sin(aimPitch), -Math.cos(camYaw) * cp).normalize();
        state.ropeShotTarget.copy(state.position).addScaledVector(_dir, 55);
        state.ropeShotTarget.y = Math.max(1.5, state.ropeShotTarget.y);
        state.ropeShotFlashTimer = 0.16;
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

      const onPlaza = state.position.x * state.position.x + state.position.z * state.position.z < 8.6 * 8.6;
      const floorY = onPlaza ? 0.28 : 0.04;
      state.grounded = false;
      state.groundY = floorY;

      if (state.position.y <= floorY) {
        state.position.y = floorY;
        if (state.velocity.y < 0) state.velocity.y = 0;
        state.grounded = true;
        if (state.slamPendingImpact) {
          state.slamPendingImpact = false;
          triggerShockwave(state, state.position, props, cars, barrels, npcs, -1);
        }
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
    if (horizSpeedSq > 1.2) {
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

  // Update Tank Cannon Shells (explosions on ground, building, or car hit!)
  for (let i = state.shells.length - 1; i >= 0; i--) {
    const shell = state.shells[i];
    shell.life -= dt;
    shell.velocity.y -= GRAVITY * 0.25 * dt;
    shell.position.addScaledVector(shell.velocity, dt);

    let exploded = shell.life <= 0 || shell.position.y <= 0.2;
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
          break;
        }
      }
    }
    if (!exploded) {
      for (let cIdx = 0; cIdx < cars.length; cIdx++) {
        if (shell.position.distanceToSquared(cars[cIdx].position) < 9.0) {
          exploded = true;
          break;
        }
      }
    }

    if (exploded) {
      triggerShockwave(state, shell.position, props, cars, barrels, npcs, -1, 'fire');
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
        if (car.baseSpeed > 0) {
          if (car.axis === 'z') {
            car.position.x = car.laneCoord;
            car.yaw = car.dir === 1 ? 0 : Math.PI;
          } else {
            car.position.z = car.laneCoord;
            car.yaw = car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
          }
        }
        car.group.rotation.set(0, car.yaw, 0);
        car.position.y = 0.04;
        car.velocity.set(0, 0, 0);
        car.angularVelocity.set(0, 0, 0);
      }
    } else if (car.baseSpeed > 0) {
      car.position.y = 0.04;
      if (car.axis === 'z') {
        car.position.z += car.dir * car.baseSpeed * dt;
        if (car.position.z > 210) car.position.z = -210;
        if (car.position.z < -210) car.position.z = 210;
      } else {
        car.position.x += car.dir * car.baseSpeed * dt;
        if (car.position.x > 210) car.position.x = -210;
        if (car.position.x < -210) car.position.x = 210;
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

    if (npc.hostile && dist < 36 && state.position.y < 14) {
      const aimX = dist > 0.1 ? toHeroX / dist : 0;
      const aimZ = dist > 0.1 ? toHeroZ / dist : 1;
      npc.group.rotation.y = Math.atan2(aimX, aimZ);
      if (dist > 14) {
        dirX = aimX;
        dirZ = aimZ;
        spd = 3.8;
      } else {
        spd = 0;
      }
      npc.fireCooldown -= dt;
      if (npc.fireCooldown <= 0) {
        npc.fireCooldown = 1.5;
        if (state.tracers.length < 24) {
          state.tracers.push({
            start: new THREE.Vector3(npc.position.x, npc.position.y + 1.35, npc.position.z),
            end: new THREE.Vector3(state.position.x, state.position.y + 1.1, state.position.z),
            color: 0xef4444,
            timer: 0.14,
          });
        }
        if (dist < 30 && !state.activeVehicle) {
          applyPlayerDamage(state, 6);
        }
      }
    } else if (!npc.hostile && npc.panicTimer > 0 && dist > 0.2 && dist < 42) {
      dirX = -toHeroX / dist;
      dirZ = -toHeroZ / dist;
      spd = 6.2;
    }

    if (spd > 0.1) {
      npc.position.x += dirX * spd * dt;
      npc.position.z += dirZ * spd * dt;
      npc.walkPhase += dt * spd * 2.4;
      npc.group.position.set(
        npc.position.x,
        0.04 + Math.abs(Math.sin(npc.walkPhase)) * 0.06,
        npc.position.z
      );
      if (!npc.hostile) {
        npc.group.rotation.y = Math.atan2(dirX, dirZ);
      }
      if (
        Math.abs(npc.position.x - npc.home.x) > 26 ||
        Math.abs(npc.position.z - npc.home.z) > 26
      ) {
        npc.dir = npc.dir === 1 ? -1 : 1;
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

  // Interactive GTA Service Zones (Pay 'n' Spray & Ammu-Nation)
  for (let i = 0; i < serviceZones.length; i++) {
    const z = serviceZones[i];
    z.ringMesh.rotation.z += dt * 1.1;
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
        const needsRefill =
          state.armor < state.maxArmor - 1 ||
          state.ammo.pistol < WEAPONS.pistol.magSize ||
          state.ammo.smg < WEAPONS.smg.magSize ||
          state.ammo.shotgun < WEAPONS.shotgun.magSize ||
          state.ammo.railgun < WEAPONS.railgun.magSize;
        if (needsRefill) {
          const cost = state.cash >= 200 ? 200 : 0;
          state.cash -= cost;
          state.armor = state.maxArmor;
          state.ammo.pistol = WEAPONS.pistol.magSize;
          state.ammo.smg = WEAPONS.smg.magSize;
          state.ammo.shotgun = WEAPONS.shotgun.magSize;
          state.ammo.railgun = WEAPONS.railgun.magSize;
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

function detonateBarrel(
  state: HeroPhysicsState,
  barrel: ExplosiveBarrel,
  props: DynamicPropBody[],
  cars: TrafficCar[],
  barrels: ExplosiveBarrel[],
  npcs: NpcCitizen[]
) {
  barrel.respawnTimer = 18.0;
  barrel.group.visible = false;
  state.cash += 50;
  addWantedHeat(state, 10);
  triggerShockwave(state, barrel.position, props, cars, barrels, npcs, -1, 'fire');
}

function triggerShockwave(
  state: HeroPhysicsState,
  origin: THREE.Vector3,
  props: DynamicPropBody[],
  cars: TrafficCar[],
  barrels: ExplosiveBarrel[],
  npcs: NpcCitizen[],
  excludeCarIndex: number,
  explosionKind: 'fire' | 'plasma' | 'slam' = 'slam'
) {
  state.shockwaveJustTriggered = origin.clone();
  state.explosions.push({
    pos: origin.clone(),
    scale: explosionKind === 'fire' ? 1.55 : 1.15,
    kind: explosionKind,
  });
  const radius = 21.0;

  // Chain-detonate nearby explosive barrels
  for (let i = 0; i < barrels.length; i++) {
    const br = barrels[i];
    if (br.respawnTimer > 0) continue;
    if (br.position.distanceToSquared(origin) < 11.5 * 11.5) {
      detonateBarrel(state, br, props, cars, barrels, npcs);
    }
  }

  // Blast damage to nearby NPCs / SWAT guards
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    if (npc.respawnTimer > 0) continue;
    const dSq = npc.position.distanceToSquared(origin);
    if (dSq < 15 * 15) {
      npc.health -= explosionKind === 'fire' ? 95 : 55;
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

  for (let i = 0; i < cars.length; i++) {
    if (i === excludeCarIndex || cars[i].playerDriven) continue;
    const car = cars[i];
    const dx = car.position.x - origin.x;
    const dz = car.position.z - origin.z;
    const horizDist = Math.hypot(dx, dz);
    const totalDist = Math.hypot(dx, car.position.y - origin.y, dz);
    if (totalDist < radius) {
      const falloff = Math.max(0.25, 1 - totalDist / radius);
      const nx = horizDist > 0.05 ? dx / horizDist : car.dir;
      const nz = horizDist > 0.05 ? dz / horizDist : 0;
      car.velocity.x += nx * 22 * falloff;
      car.velocity.z += nz * 22 * falloff;
      car.velocity.y = Math.max(car.velocity.y, 11.5 * falloff);
      car.angularVelocity.set(
        (Math.random() - 0.5) * 4.5,
        (Math.random() - 0.5) * 5.0,
        (Math.random() - 0.5) * 4.5
      );
      car.stunTimer = 3.2;
    }
  }
}
