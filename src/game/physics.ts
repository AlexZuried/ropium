import * as THREE from 'three';
import type { BuildingCollider, DynamicPropBody, EnergyCore, TrafficCar } from './city';

export interface InputControls {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  ropeHeld: boolean;
  reelHeld: boolean;
  jumpQueued: boolean;
  slamQueued: boolean;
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
  justLatched: boolean;
  justJumped: boolean;
  justSwingReleased: boolean;
  justPickedCore: boolean;
}

const GRAVITY = 24.0;
const HERO_RADIUS = 0.55;
const HERO_HEIGHT = 1.85;
const MAX_ROPE_RANGE = 165.0;

const _dir = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toAnchor = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _hitPt = new THREE.Vector3();
const _hitNormal = new THREE.Vector3();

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

  // Bias aim upward slightly so swinging down avenues naturally hooks building upper stories
  const aimPitch = THREE.MathUtils.clamp(camPitch + 0.22, -0.2, 1.05);
  const cp = Math.cos(aimPitch);
  _dir.set(-Math.sin(camYaw) * cp, Math.sin(aimPitch), -Math.cos(camYaw) * cp).normalize();

  const direct = raycastBuildings(_origin, _dir, MAX_ROPE_RANGE, colliders, outPoint, outNormal);
  if (direct !== null) return direct;

  // Smart wide-cone grapple assist for mobile thumb ergonomics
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
  colliders: BuildingCollider[]
) {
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
      const penLeft = pos.x - exMinX;
      const penRight = exMaxX - pos.x;
      const penBack = pos.z - exMinZ;
      const penFront = exMaxZ - pos.z;

      const minPen = Math.min(penLeft, penRight, penBack, penFront);
      if (minPen === penLeft) {
        pos.x = exMinX;
        vel.x = -Math.abs(vel.x) * 0.45;
      } else if (minPen === penRight) {
        pos.x = exMaxX;
        vel.x = Math.abs(vel.x) * 0.45;
      } else if (minPen === penBack) {
        pos.z = exMinZ;
        vel.z = -Math.abs(vel.z) * 0.45;
      } else {
        pos.z = exMaxZ;
        vel.z = Math.abs(vel.z) * 0.45;
      }
    }
  }
}

export function stepSimulation(
  state: HeroPhysicsState,
  input: InputControls,
  camYaw: number,
  camPitch: number,
  colliders: BuildingCollider[],
  props: DynamicPropBody[],
  cars: TrafficCar[],
  cores: EnergyCore[],
  dt: number
) {
  state.justLatched = false;
  state.justJumped = false;
  state.justSwingReleased = false;
  state.justPickedCore = false;
  state.shockwaveJustTriggered = null;

  if (state.ropeShotFlashTimer > 0) {
    state.ropeShotFlashTimer = Math.max(0, state.ropeShotFlashTimer - dt);
  }

  // Find candidate grapple target every frame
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

  // Handle Rope Latch / Miss Beam / Release
  if (input.ropeHeld && !state.ropeActive) {
    if (state.candidateHit && candidateDist !== null) {
      state.ropeActive = true;
      state.ropeAnchor.copy(state.candidateHit);
      state.ropeRestLength = THREE.MathUtils.clamp(candidateDist * 0.86, 5.5, 130.0);
      state.ropeTension = 0.25;
      state.justLatched = true;
      if (state.grounded) {
        state.velocity.y = Math.max(state.velocity.y, 9.0);
        state.grounded = false;
      }
    } else if (state.ropeShotFlashTimer <= 0) {
      // Show a crisp energy tether shot outward even if out of range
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

  // Handle Slam input
  if (input.slamQueued) {
    input.slamQueued = false;
    if (state.grounded) {
      triggerShockwave(state, state.position, props, cars);
    } else {
      state.ropeActive = false;
      state.velocity.y = Math.min(state.velocity.y, -26.0);
      state.slamPendingImpact = true;
    }
  }

  // Handle Jump / Swing-Release Launch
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

  // Camera-relative planar movement vector
  _camFwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  _camRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
  _moveDir
    .set(0, 0, 0)
    .addScaledVector(_camRight, input.moveX)
    .addScaledVector(_camFwd, input.moveY);
  if (_moveDir.lengthSq() > 1) _moveDir.normalize();

  // Sub-step physics at 120Hz for rock-solid pendulum stability
  const subStep = 1 / 120;
  const steps = Math.min(4, Math.max(1, Math.ceil(dt / subStep)));
  const h = dt / steps;

  for (let s = 0; s < steps; s++) {
    state.velocity.y -= GRAVITY * h;

    if (state.grounded) {
      const targetSpeed = input.reelHeld ? 25.0 : 15.0;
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

    // Realistic Pendulum Constraint + Spring-Damper + Anti-Scrape Lift + Winch Reel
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

        // Gentle arc clearance so low street swings arc gracefully upward instead of scraping asphalt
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

    // Arena soft perimeter boundary
    const maxBound = 165;
    if (state.position.x > maxBound) {
      state.position.x = maxBound;
      state.velocity.x = Math.min(0, state.velocity.x);
    } else if (state.position.x < -maxBound) {
      state.position.x = -maxBound;
      state.velocity.x = Math.max(0, state.velocity.x);
    }
    if (state.position.z > maxBound) {
      state.position.z = maxBound;
      state.velocity.z = Math.min(0, state.velocity.z);
    } else if (state.position.z < -maxBound) {
      state.position.z = -maxBound;
      state.velocity.z = Math.max(0, state.velocity.z);
    }

    // Ground & Sidewalk / Plaza surface height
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
        triggerShockwave(state, state.position, props, cars);
      }
    }

    // Building AABB Collisions (rooftop landings + sliding wall collisions + wall run)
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
            triggerShockwave(state, state.position, props, cars);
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

  // Smooth hero facing yaw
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

  // Update moving urban traffic cars & resolve car-vs-hero + car-vs-road collisions
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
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

      // Guarantee NO rotated bumper/roof/corner of the car clips below the road surface (y = 0.04)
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
        // Gradually level pitch/roll once resting on asphalt
        car.group.rotation.x *= Math.max(0, 1 - 2.5 * dt);
        car.group.rotation.z *= Math.max(0, 1 - 2.5 * dt);
      }

      if (car.stunTimer <= 0) {
        // Snap smoothly back onto its open lane
        if (car.axis === 'z') {
          car.position.x = car.laneCoord;
          car.group.rotation.set(0, car.dir === 1 ? 0 : Math.PI, 0);
        } else {
          car.position.z = car.laneCoord;
          car.group.rotation.set(0, car.dir === 1 ? Math.PI / 2 : -Math.PI / 2, 0);
        }
        car.position.y = 0.04;
        car.velocity.set(0, 0, 0);
        car.angularVelocity.set(0, 0, 0);
      }
    } else {
      car.position.y = 0.04;
      if (car.axis === 'z') {
        car.position.z += car.dir * car.baseSpeed * dt;
        if (car.position.z > 145) car.position.z = -145;
        if (car.position.z < -145) car.position.z = 145;
      } else {
        car.position.x += car.dir * car.baseSpeed * dt;
        if (car.position.x > 145) car.position.x = -145;
        if (car.position.x < -145) car.position.x = 145;
      }
    }

    const carDx = car.position.x - prevCarX;
    const carDz = car.position.z - prevCarZ;

    // Oriented Bounding Box (OBB) collision between Hero and Car so cars NEVER pass through a standing hero
    resolveHeroCarCollision(
      state,
      car,
      carDx,
      carDz,
      dt,
      horizSpeedSq,
      props,
      cars
    );

    car.group.position.copy(car.position);
  }

  // Update dynamic physics crates (with building collision & tilted road clearance)
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    _offset.subVectors(p.position, state.position);
    const dist = _offset.length();
    if (dist < p.radius + HERO_RADIUS + 0.35 && dist > 0.01) {
      _offset.divideScalar(dist);
      const pushSpeed = Math.max(7, Math.sqrt(horizSpeedSq) * 0.85);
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

    const lowestCrateY = computeBoxLowestLocalY(
      p.mesh.quaternion,
      0.8,
      0.0,
      1.6,
      0.8
    );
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

  // Check Energy Core pickups
  for (let i = 0; i < cores.length; i++) {
    const core = cores[i];
    if (core.collected) continue;
    core.phase += dt * 2.8;
    core.mesh.rotation.y = core.phase;
    core.mesh.position.y = core.position.y + Math.sin(core.phase) * 0.35;

    _offset.subVectors(core.position, state.position);
    _offset.y -= 0.9;
    if (_offset.lengthSq() < 2.8 * 2.8) {
      core.collected = true;
      core.mesh.visible = false;
      state.coresCollected += 1;
      state.justPickedCore = true;
    }
  }
}

const _carQuatMat = new THREE.Matrix4();

function computeBoxLowestLocalY(
  quat: THREE.Quaternion,
  hx: number,
  minY: number,
  maxY: number,
  hz: number
): number {
  _carQuatMat.makeRotationFromQuaternion(quat);
  const e = _carQuatMat.elements;
  // Row 1 of rotation matrix gives world Y contribution of local X, Y, Z axes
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
  cars: TrafficCar[]
) {
  const carYaw =
    car.stunTimer > 0
      ? car.group.rotation.y
      : car.axis === 'z'
        ? car.dir === 1
          ? 0
          : Math.PI
        : car.dir === 1
          ? Math.PI / 2
          : -Math.PI / 2;

  const cosY = Math.cos(carYaw);
  const sinY = Math.sin(carYaw);

  // Transform hero relative position into car local XZ coordinates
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

  // Hero landing or standing on the car roof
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
      triggerShockwave(state, state.position, props, cars);
    }
    return;
  }

  // Side / front bumper overlap with standing or moving hero
  if (state.position.y < carTop - 0.15 && state.position.y + HERO_HEIGHT > carBottom) {
    const heroSpd = Math.sqrt(horizSpeedSq);

    // Push hero cleanly outside the car's OBB along shortest axis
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
      // High-speed hero or air-slam launches the car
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
        triggerShockwave(state, state.position, props, cars);
      }
    } else {
      // Moving car hits a standing/walking hero -> knock/shove hero out of its lane
      const carVx = dt > 0 ? carDx / dt : 0;
      const carVz = dt > 0 ? carDz / dt : 0;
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

function triggerShockwave(
  state: HeroPhysicsState,
  origin: THREE.Vector3,
  props: DynamicPropBody[],
  cars: TrafficCar[]
) {
  state.shockwaveJustTriggered = origin.clone();
  const radius = 19.0;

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
      // Strictly upward bounce so slamming above/beside a car never drives it through the road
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
