import * as THREE from 'three';
import type { BuildingCollider, DynamicPropBody, EnergyCore, TrafficCar } from './city';

export interface InputControls {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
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
const MAX_ROPE_RANGE = 145.0;

// Pre-allocated math helpers (zero GC in physics loop)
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

    if (tmax >= Math.max(0, tmin) && tmin > 3.5 && tmin < closestT) {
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
  _origin.set(heroPos.x, heroPos.y + 1.45, heroPos.z);

  // Primary aim ray (slightly elevated above horizon for natural skyscraper swings)
  const aimPitch = Math.max(camPitch + 0.14, -0.25);
  const cp = Math.cos(aimPitch);
  _dir.set(-Math.sin(camYaw) * cp, Math.sin(aimPitch), -Math.cos(camYaw) * cp).normalize();

  const direct = raycastBuildings(_origin, _dir, MAX_ROPE_RANGE, colliders, outPoint, outNormal);
  if (direct !== null) return direct;

  // Smart mobile grapple-assist cone probes
  const offsets: Array<[number, number]> = [
    [0, 0.22],
    [0.18, 0.18],
    [-0.18, 0.18],
    [0.32, 0.25],
    [-0.32, 0.25],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const yawOff = camYaw + offsets[i][0];
    const pitchOff = Math.min(aimPitch + offsets[i][1], 1.1);
    const cpo = Math.cos(pitchOff);
    _dir.set(-Math.sin(yawOff) * cpo, Math.sin(pitchOff), -Math.cos(yawOff) * cpo).normalize();
    const hit = raycastBuildings(_origin, _dir, MAX_ROPE_RANGE, colliders, outPoint, outNormal);
    if (hit !== null) return hit;
  }

  return null;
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

  // Find candidate grapple target every frame for crisp UI reticle feedback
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

  // Handle Rope Latch / Release
  if (input.ropeHeld && !state.ropeActive) {
    if (state.candidateHit && candidateDist !== null) {
      state.ropeActive = true;
      state.ropeAnchor.copy(state.candidateHit);
      state.ropeRestLength = THREE.MathUtils.clamp(candidateDist * 0.88, 5.5, 125.0);
      state.ropeTension = 0.25;
      state.justLatched = true;
      // Give slight initial upward pop if latching from the street
      if (state.grounded) {
        state.velocity.y = Math.max(state.velocity.y, 7.5);
        state.grounded = false;
      }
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
      state.velocity.y = Math.max(state.velocity.y, 4.0) + 12.5;
      state.velocity.addScaledVector(_camFwd, 9.5);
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
    // Gravity
    state.velocity.y -= GRAVITY * h;

    // Planar movement force
    if (state.grounded) {
      const targetSpeed = input.reelHeld ? 25.0 : 14.5;
      const targetVx = _moveDir.x * targetSpeed;
      const targetVz = _moveDir.z * targetSpeed;
      const accelRate = _moveDir.lengthSq() > 0.01 ? 14.0 : 10.0;
      state.velocity.x += (targetVx - state.velocity.x) * Math.min(1, accelRate * h);
      state.velocity.z += (targetVz - state.velocity.z) * Math.min(1, accelRate * h);
    } else {
      const airForce = state.ropeActive ? 34.0 : 18.0;
      state.velocity.x += _moveDir.x * airForce * h;
      state.velocity.z += _moveDir.z * airForce * h;
    }

    // Realistic Rope Pendulum Constraint + Spring-Damper + Winch Reel
    if (state.ropeActive) {
      if (input.reelHeld) {
        state.ropeRestLength = Math.max(3.5, state.ropeRestLength - 34.0 * h);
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
          state.velocity.addScaledVector(_toAnchor, 48.0 * h);
        }

        if (dist > state.ropeRestLength) {
          const stretch = dist - state.ropeRestLength;
          const radialVel = state.velocity.dot(_toAnchor);
          const springK = 105.0;
          const damperC = 11.0;
          const tensionAccel = Math.max(0, stretch * springK - radialVel * damperC);
          state.ropeTension = THREE.MathUtils.clamp(tensionAccel / 75, 0.15, 1.0);
          state.velocity.addScaledVector(_toAnchor, tensionAccel * h);

          // Enforce inextensible arc feel by cancelling outward radial velocity
          if (radialVel < 0) {
            state.velocity.addScaledVector(_toAnchor, -radialVel * 0.85);
          }
          // Gently project position back inside max stretch envelope
          if (stretch > 1.5) {
            state.position.addScaledVector(_toAnchor, (stretch - 1.5) * 0.35);
          }
        } else {
          state.ropeTension = 0.12;
        }
      }
    }

    // Subtle aerodynamic drag
    const speedSq = state.velocity.lengthSq();
    if (speedSq > 0.01) {
      const dragFactor = 1 - Math.min(0.4, 0.0028 * Math.sqrt(speedSq) * h);
      state.velocity.multiplyScalar(dragFactor);
    }

    const prevY = state.position.y;
    state.position.addScaledVector(state.velocity, h);

    // Arena soft perimeter boundary (keeps player inside metropolis)
    const maxBound = 180;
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

    // Ground & Central Plaza collision
    const onPlaza = state.position.x * state.position.x + state.position.z * state.position.z < 16.5 * 16.5;
    const floorY = onPlaza ? 0.25 : 0.0;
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

    // Building AABB Collisions (rooftop landings + sliding wall collisions)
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
        // Check rooftop landing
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

        // Side wall push-out if overlapping vertically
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

          // Wall-run upward assist when pushing into a skyscraper while airborne or holding reel
          if (input.reelHeld || (_moveDir.lengthSq() > 0.2 && state.velocity.y > -4)) {
            state.velocity.y = Math.max(state.velocity.y, 8.5);
          }
        }
      }
    }
  }

  // Smooth hero facing yaw along horizontal velocity or camera look while swinging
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

  // Update dynamic physics crates
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    // Hero-crate knock collision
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
    p.mesh.rotation.x += p.angularVelocity.x * dt;
    p.mesh.rotation.y += p.angularVelocity.y * dt;
    p.mesh.rotation.z += p.angularVelocity.z * dt;

    if (p.position.y <= 0) {
      p.position.y = 0;
      if (p.velocity.y < -2) {
        p.velocity.y = -p.velocity.y * 0.35;
      } else {
        p.velocity.y = 0;
      }
      p.velocity.x *= Math.max(0, 1 - 5.5 * dt);
      p.velocity.z *= Math.max(0, 1 - 5.5 * dt);
      p.angularVelocity.multiplyScalar(Math.max(0, 1 - 6.0 * dt));
    }
    p.mesh.position.copy(p.position);
  }

  // Update moving urban traffic cars (cruise + physics launch recovery)
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];

    // Hero collision with car
    _offset.subVectors(car.position, state.position);
    if (_offset.lengthSq() < 2.8 * 2.8) {
      const heroSpd = Math.sqrt(horizSpeedSq);
      if (heroSpd > 10 || state.slamPendingImpact) {
        _offset.y = 0.4;
        _offset.normalize();
        car.velocity.addScaledVector(_offset, Math.max(14, heroSpd * 0.9));
        car.velocity.y = 9.0;
        car.angularVelocity.set(3.5, 4.0, -2.5);
        car.stunTimer = 3.5;
      }
    }

    if (car.stunTimer > 0) {
      car.stunTimer -= dt;
      car.velocity.y -= GRAVITY * dt;
      car.position.addScaledVector(car.velocity, dt);
      car.group.rotation.x += car.angularVelocity.x * dt;
      car.group.rotation.y += car.angularVelocity.y * dt;
      car.group.rotation.z += car.angularVelocity.z * dt;
      if (car.position.y <= 0) {
        car.position.y = 0;
        car.velocity.y = Math.max(0, -car.velocity.y * 0.3);
        car.velocity.x *= Math.max(0, 1 - 4 * dt);
        car.velocity.z *= Math.max(0, 1 - 4 * dt);
      }
      if (car.stunTimer <= 0) {
        car.group.rotation.set(
          0,
          car.axis === 'z' ? (car.dir === 1 ? 0 : Math.PI) : car.dir === 1 ? Math.PI / 2 : -Math.PI / 2,
          0
        );
        car.velocity.set(0, 0, 0);
        car.angularVelocity.set(0, 0, 0);
      }
    } else {
      if (car.axis === 'z') {
        car.position.z += car.dir * car.baseSpeed * dt;
        if (car.position.z > 135) car.position.z = -135;
        if (car.position.z < -135) car.position.z = 135;
      } else {
        car.position.x += car.dir * car.baseSpeed * dt;
        if (car.position.x > 135) car.position.x = -135;
        if (car.position.x < -135) car.position.x = 135;
      }
    }
    car.group.position.copy(car.position);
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
    if (_offset.lengthSq() < 2.6 * 2.6) {
      core.collected = true;
      core.mesh.visible = false;
      state.coresCollected += 1;
      state.justPickedCore = true;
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
    _offset.subVectors(p.position, origin);
    const d = _offset.length();
    if (d < radius && d > 0.05) {
      const falloff = 1 - d / radius;
      _offset.divideScalar(d);
      p.velocity.addScaledVector(_offset, 24 * falloff);
      p.velocity.y += 14 * falloff;
      p.angularVelocity.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
    }
  }

  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    _offset.subVectors(car.position, origin);
    const d = _offset.length();
    if (d < radius && d > 0.05) {
      const falloff = 1 - d / radius;
      _offset.divideScalar(d);
      car.velocity.addScaledVector(_offset, 22 * falloff);
      car.velocity.y += 12 * falloff;
      car.angularVelocity.set(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6
      );
      car.stunTimer = 3.5;
    }
  }
}
