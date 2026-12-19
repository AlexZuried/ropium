import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Car,
  ChevronsUp,
  Crosshair,
  Flame,
  LogOut,
  Move,
  Plane,
  RefreshCw,
  Shield,
  Volume2,
  Zap,
} from 'lucide-react';
import { WEAPONS, type DrivingMode, type WeaponId } from '../game/gameConfig';
import type { ActiveVehicleRef, InputControls } from '../game/physics';

interface TouchControlsProps {
  inputRef: React.MutableRefObject<InputControls>;
  ropeActive: boolean;
  hasGrappleTarget: boolean;
  activeVehicle: ActiveVehicleRef | null;
  nearbyVehicle: ActiveVehicleRef | null;
  drivingMode: DrivingMode;
  activeWeapon: WeaponId;
  ammo: number;
  reserveAmmo: number;
  maxAmmo: number;
  reloading: boolean;
  aimActive: boolean;
  isSwimming?: boolean;
  onCycleWeapon: () => void;
  onReload: () => void;
  onUserInteract: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  inputRef,
  ropeActive,
  hasGrappleTarget,
  activeVehicle,
  nearbyVehicle,
  drivingMode,
  activeWeapon,
  ammo,
  reserveAmmo,
  maxAmmo,
  reloading,
  aimActive,
  isSwimming = false,
  onCycleWeapon,
  onReload,
  onUserInteract,
}) => {
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [activeButtons, setActiveButtons] = useState({
    rope: false,
    reel: false,
    jump: false,
    slam: false,
    ascend: false,
    descend: false,
    steerLeft: false,
    steerRight: false,
    gas: false,
    brake: false,
    fire: false,
    horn: false,
  });

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  const maxRadius = 46;

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - joyOrigin.current.x;
    const dy = clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setStickOffset({ x: ox, y: oy });
    inputRef.current.moveX = ox / maxRadius;
    inputRef.current.moveY = -oy / maxRadius;
  };

  // Left Thumbstick Handlers
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onUserInteract();
    if (joyPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setStickActive(true);
    updateStick(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    joyPointerId.current = null;
    setStickActive(false);
    setStickOffset({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
  };

  // Full-canvas Touch/Mouse Drag Look Pad
  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onUserInteract();
    if (lookPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    inputRef.current.lookDeltaX += dx;
    inputRef.current.lookDeltaY += dy;
  };

  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const setHoldAction = (
    key:
      | 'rope'
      | 'reel'
      | 'ascend'
      | 'descend'
      | 'steerLeft'
      | 'steerRight'
      | 'gas'
      | 'brake'
      | 'fire',
    held: boolean,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onUserInteract();
    if (held) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (key === 'rope') inputRef.current.ropeHeld = held;
    if (key === 'reel') inputRef.current.reelHeld = held;
    if (key === 'ascend') inputRef.current.ascendHeld = held;
    if (key === 'descend') inputRef.current.descendHeld = held;
    if (key === 'steerLeft') inputRef.current.steerLeftHeld = held;
    if (key === 'steerRight') inputRef.current.steerRightHeld = held;
    if (key === 'gas') inputRef.current.gasHeld = held;
    if (key === 'brake') inputRef.current.brakeHeld = held;
    if (key === 'fire') inputRef.current.fireHeld = held;
    setActiveButtons((prev) => ({ ...prev, [key]: held }));
  };

  const triggerPulseAction = (
    key: 'jump' | 'slam' | 'vehicle' | 'horn',
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onUserInteract();
    if (key === 'jump') inputRef.current.jumpQueued = true;
    if (key === 'slam') inputRef.current.slamQueued = true;
    if (key === 'vehicle') inputRef.current.vehicleToggleQueued = true;
    if (key === 'horn') inputRef.current.hornQueued = true;
    if (key === 'jump' || key === 'slam' || key === 'horn') {
      setActiveButtons((prev) => ({ ...prev, [key]: true }));
      const id = window.setTimeout(() => {
        setActiveButtons((prev) => ({ ...prev, [key]: false }));
      }, 150);
      timersRef.current.push(id);
    }
  };

  const toggleAimTouch = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onUserInteract();
    inputRef.current.aimHeld = !inputRef.current.aimHeld;
  };

  const vehicleMode = activeVehicle?.type ?? null;
  const useGtaPedals =
    (vehicleMode === 'car' || vehicleMode === 'tank' || vehicleMode === 'boat') &&
    drivingMode === 'pedals';
  const showVehicleBtn = activeVehicle !== null || nearbyVehicle !== null;
  const weaponSpec = WEAPONS[activeWeapon];
  const isGunEquipped = weaponSpec.isGun;

  const renderVehicleIcon = () => {
    if (activeVehicle) return <LogOut className="h-4 w-4" />;
    if (nearbyVehicle?.type === 'helicopter') return <Plane className="h-4 w-4" />;
    if (nearbyVehicle?.type === 'tank') return <Shield className="h-4 w-4" />;
    if (nearbyVehicle?.type === 'boat') return <Anchor className="h-4 w-4" />;
    return <Car className="h-4 w-4" />;
  };

  const vehicleBtnText = activeVehicle
    ? `Exit ${activeVehicle.label}`
    : nearbyVehicle?.type === 'helicopter'
      ? 'Fly Helicopter'
      : nearbyVehicle?.type === 'tank'
        ? 'Drive Tank'
        : nearbyVehicle?.type === 'boat'
          ? `Sail ${nearbyVehicle.label}`
          : `Drive ${nearbyVehicle?.label ?? 'Vehicle'}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Touch-drag camera orbit surface */}
      <div
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        className="pointer-events-auto absolute inset-0 touch-none-canvas"
        aria-label="Drag to orbit camera and aim"
      />

      {/* Left Thumb Zone: GTA Steering Paddles (when driving in Pedals mode) OR Analog Thumbstick */}
      {useGtaPedals ? (
        <div className="pointer-events-none absolute bottom-6 left-4 z-20 flex items-center gap-3 sm:bottom-8 sm:left-8">
          <button
            type="button"
            onPointerDown={(e) => setHoldAction('steerLeft', true, e)}
            onPointerUp={(e) => setHoldAction('steerLeft', false, e)}
            onPointerCancel={(e) => setHoldAction('steerLeft', false, e)}
            aria-label="Steer left"
            className={`pointer-events-auto flex h-[68px] w-[74px] flex-col items-center justify-center rounded-xl border-2 font-bold transition-transform active:scale-95 touch-none-canvas ${
              activeButtons.steerLeft
                ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                : 'border-white/30 bg-slate-950/85 text-slate-100'
            }`}
          >
            <ArrowLeft className="h-6 w-6" />
            <span className="text-[10px] tracking-wider">LEFT</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => setHoldAction('steerRight', true, e)}
            onPointerUp={(e) => setHoldAction('steerRight', false, e)}
            onPointerCancel={(e) => setHoldAction('steerRight', false, e)}
            aria-label="Steer right"
            className={`pointer-events-auto flex h-[68px] w-[74px] flex-col items-center justify-center rounded-xl border-2 font-bold transition-transform active:scale-95 touch-none-canvas ${
              activeButtons.steerRight
                ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                : 'border-white/30 bg-slate-950/85 text-slate-100'
            }`}
          >
            <ArrowRight className="h-6 w-6" />
            <span className="text-[10px] tracking-wider">RIGHT</span>
          </button>
        </div>
      ) : (
        <div
          onPointerDown={onJoyDown}
          onPointerMove={onJoyMove}
          onPointerUp={onJoyUp}
          onPointerCancel={onJoyUp}
          role="application"
          aria-label="Movement and steering virtual thumbstick"
          className="pointer-events-auto absolute bottom-5 left-4 z-20 flex h-36 w-36 items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/70 touch-none-canvas sm:bottom-8 sm:left-8"
        >
          <div className="pointer-events-none h-24 w-24 rounded-full border border-white/10" />
          <div
            style={{
              transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
            }}
            className={`pointer-events-none absolute flex h-14 w-14 items-center justify-center rounded-full border-2 transition-colors ${
              stickActive
                ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                : 'border-white/45 bg-slate-800/90 text-slate-300'
            }`}
          >
            <Move className="h-5 w-5" />
          </div>
          {isSwimming && (
            <span className="pointer-events-none absolute -top-6 rounded-md bg-sky-950/90 px-2 py-0.5 text-[10px] font-bold tracking-wider text-sky-300 border border-sky-400/50">
              SWIM
            </span>
          )}
        </div>
      )}

      {/* Contextual Enter / Exit Vehicle Button */}
      {showVehicleBtn && (
        <button
          type="button"
          onPointerDown={(e) => triggerPulseAction('vehicle', e)}
          aria-label={vehicleBtnText}
          className={`pointer-events-auto absolute bottom-[244px] right-4 z-20 flex min-h-[42px] items-center gap-2 rounded-lg border-2 px-3.5 py-1.5 text-xs font-bold tracking-wide shadow-lg transition-transform active:scale-95 touch-none-canvas sm:bottom-[256px] sm:right-8 ${
            activeVehicle
              ? 'border-rose-300 bg-rose-500 text-slate-950'
              : 'border-emerald-300 bg-emerald-500 text-slate-950'
          }`}
        >
          {renderVehicleIcon()}
          <span>{vehicleBtnText}</span>
        </button>
      )}

      {/* On-Foot Compact Weapon Cycle + Reload Strip (44px touch targets) */}
      {vehicleMode === null && !isSwimming && (
        <div className="pointer-events-none absolute bottom-[198px] right-4 z-20 flex items-center gap-2 sm:bottom-[210px] sm:right-8">
          {isGunEquipped && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onUserInteract();
                onReload();
              }}
              aria-label="Reload weapon"
              className="pointer-events-auto flex h-11 min-w-[44px] items-center gap-1.5 rounded-xl border border-amber-400/55 bg-slate-950/92 px-3 text-xs font-bold text-amber-300 transition-transform active:scale-95 touch-none-canvas"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`} />
              <span>{reloading ? 'RLD' : 'RLD'}</span>
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onUserInteract();
              onCycleWeapon();
            }}
            aria-label="Switch weapon"
            className="pointer-events-auto flex h-11 items-center gap-2 rounded-xl border border-emerald-400/55 bg-slate-950/92 px-3.5 text-xs font-bold text-emerald-300 transition-transform active:scale-95 touch-none-canvas tabular-nums"
          >
            <span>{weaponSpec.label}</span>
            {isGunEquipped && (
              <span className="text-slate-200">
                {ammo}/{maxAmmo} · {reserveAmmo}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Right Thumb Zone: Ergonomic Action Cluster (adapts to On-Foot Gun/Rope, GTA Car, Tank, Helicopter) */}
      <div className="pointer-events-none absolute bottom-5 right-4 z-20 h-44 w-44 sm:bottom-8 sm:right-8">
        {vehicleMode === 'helicopter' ? (
          <>
            <button
              type="button"
              onPointerDown={(e) => setHoldAction('ascend', true, e)}
              onPointerUp={(e) => setHoldAction('ascend', false, e)}
              onPointerCancel={(e) => setHoldAction('ascend', false, e)}
              aria-label="Hold to climb altitude"
              className={`pointer-events-auto absolute right-0 top-0 flex h-[64px] w-[64px] flex-col items-center justify-center rounded-full border-2 text-[11px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.ascend
                  ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                  : 'border-emerald-400/70 bg-slate-950/90 text-emerald-300'
              }`}
            >
              <ArrowUp className="h-5 w-5" />
              <span>UP</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('reel', true, e)}
              onPointerUp={(e) => setHoldAction('reel', false, e)}
              onPointerCancel={(e) => setHoldAction('reel', false, e)}
              aria-label="Hold for helicopter turbo speed"
              className={`pointer-events-auto absolute left-2 top-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.reel
                  ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100'
              }`}
            >
              <ChevronsUp className="h-4 w-4" />
              <span>BOOST</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('descend', true, e)}
              onPointerUp={(e) => setHoldAction('descend', false, e)}
              onPointerCancel={(e) => setHoldAction('descend', false, e)}
              aria-label="Hold to descend and land"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[64px] w-[64px] flex-col items-center justify-center rounded-full border-2 text-[11px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.descend
                  ? 'border-amber-200 bg-amber-400 text-slate-950'
                  : 'border-amber-400/70 bg-slate-950/90 text-amber-300'
              }`}
            >
              <ArrowDown className="h-5 w-5" />
              <span>DOWN</span>
            </button>
          </>
        ) : vehicleMode === 'tank' && useGtaPedals ? (
          <>
            <button
              type="button"
              onPointerDown={(e) => triggerPulseAction('slam', e)}
              aria-label="Fire tank cannon"
              className={`pointer-events-auto absolute right-0 top-0 flex h-[64px] w-[64px] flex-col items-center justify-center rounded-full border-2 text-[11px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.slam
                  ? 'border-orange-200 bg-orange-400 text-slate-950'
                  : 'border-amber-300 bg-orange-600 text-white'
              }`}
            >
              <Crosshair className="h-5 w-5" />
              <span>FIRE</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('reel', true, e)}
              onPointerUp={(e) => setHoldAction('reel', false, e)}
              onPointerCancel={(e) => setHoldAction('reel', false, e)}
              aria-label="Hold for tank boost"
              className={`pointer-events-auto absolute left-2 top-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.reel
                  ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100'
              }`}
            >
              <ChevronsUp className="h-4 w-4" />
              <span>NITRO</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('brake', true, e)}
              onPointerUp={(e) => setHoldAction('brake', false, e)}
              onPointerCancel={(e) => setHoldAction('brake', false, e)}
              aria-label="Hold to brake or reverse"
              className={`pointer-events-auto absolute bottom-2 left-0 flex h-[58px] w-[62px] flex-col items-center justify-center rounded-xl border-2 text-[11px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.brake
                  ? 'border-rose-200 bg-rose-500 text-slate-950'
                  : 'border-rose-400/70 bg-slate-950/90 text-rose-300'
              }`}
            >
              <ArrowDown className="h-4 w-4" />
              <span>BRK</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('gas', true, e)}
              onPointerUp={(e) => setHoldAction('gas', false, e)}
              onPointerCancel={(e) => setHoldAction('gas', false, e)}
              aria-label="Hold to accelerate"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[76px] w-[72px] flex-col items-center justify-center rounded-xl border-2 text-xs font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.gas
                  ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                  : 'border-emerald-400 bg-slate-950/90 text-emerald-300'
              }`}
            >
              <ArrowUp className="h-5 w-5" />
              <span>GAS</span>
            </button>
          </>
        ) : vehicleMode === 'tank' ? (
          <>
            <button
              type="button"
              onPointerDown={(e) => setHoldAction('reel', true, e)}
              onPointerUp={(e) => setHoldAction('reel', false, e)}
              onPointerCancel={(e) => setHoldAction('reel', false, e)}
              aria-label="Hold for tank overdrive"
              className={`pointer-events-auto absolute left-2 top-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.reel
                  ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100'
              }`}
            >
              <ChevronsUp className="h-4 w-4" />
              <span>BOOST</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => triggerPulseAction('slam', e)}
              aria-label="Fire tank cannon"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full border-2 text-xs font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.slam
                  ? 'border-orange-200 bg-orange-400 text-slate-950'
                  : 'border-amber-300 bg-orange-600 text-white'
              }`}
            >
              <Crosshair className="h-5 w-5" />
              <span className="mt-0.5">FIRE</span>
            </button>
          </>
        ) : (vehicleMode === 'car' || vehicleMode === 'boat') && useGtaPedals ? (
          <>
            <button
              type="button"
              onPointerDown={(e) => triggerPulseAction('horn', e)}
              aria-label="Honk horn"
              className={`pointer-events-auto absolute right-1 top-0 flex h-13 w-13 flex-col items-center justify-center rounded-full border text-[10px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.horn
                  ? 'border-amber-200 bg-amber-400 text-slate-950'
                  : 'border-amber-400/60 bg-slate-950/90 text-amber-300'
              }`}
            >
              <Volume2 className="h-4 w-4" />
              <span>HORN</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('reel', true, e)}
              onPointerUp={(e) => setHoldAction('reel', false, e)}
              onPointerCancel={(e) => setHoldAction('reel', false, e)}
              aria-label="Hold for nitro boost"
              className={`pointer-events-auto absolute left-2 top-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[10px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.reel
                  ? 'border-cyan-200 bg-cyan-400 text-slate-950'
                  : 'border-cyan-400/70 bg-slate-950/90 text-cyan-300'
              }`}
            >
              <ChevronsUp className="h-4 w-4" />
              <span>NITRO</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('brake', true, e)}
              onPointerUp={(e) => setHoldAction('brake', false, e)}
              onPointerCancel={(e) => setHoldAction('brake', false, e)}
              aria-label="Hold to brake or reverse"
              className={`pointer-events-auto absolute bottom-2 left-0 flex h-[60px] w-[62px] flex-col items-center justify-center rounded-xl border-2 text-[11px] font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.brake
                  ? 'border-rose-200 bg-rose-500 text-slate-950'
                  : 'border-rose-400/75 bg-slate-950/90 text-rose-300'
              }`}
            >
              <ArrowDown className="h-4 w-4" />
              <span>BRK</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('gas', true, e)}
              onPointerUp={(e) => setHoldAction('gas', false, e)}
              onPointerCancel={(e) => setHoldAction('gas', false, e)}
              aria-label="Hold to accelerate"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[78px] w-[72px] flex-col items-center justify-center rounded-xl border-2 text-xs font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.gas
                  ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                  : 'border-emerald-400 bg-slate-950/90 text-emerald-300'
              }`}
            >
              <ArrowUp className="h-5 w-5" />
              <span>GAS</span>
            </button>
          </>
        ) : vehicleMode === 'car' || vehicleMode === 'boat' ? (
          <>
            <button
              type="button"
              onPointerDown={(e) => setHoldAction('rope', true, e)}
              onPointerUp={(e) => setHoldAction('rope', false, e)}
              onPointerCancel={(e) => setHoldAction('rope', false, e)}
              aria-label="Hold to brake"
              className={`pointer-events-auto absolute bottom-2 left-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.rope
                  ? 'border-rose-300 bg-rose-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100'
              }`}
            >
              <ArrowDown className="h-4 w-4" />
              <span>BRAKE</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('reel', true, e)}
              onPointerUp={(e) => setHoldAction('reel', false, e)}
              onPointerCancel={(e) => setHoldAction('reel', false, e)}
              aria-label="Hold for car nitro turbo"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 text-xs font-bold transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.reel
                  ? 'border-cyan-200 bg-cyan-400 text-slate-950'
                  : 'border-cyan-400 bg-slate-950/90 text-cyan-300'
              }`}
            >
              <ChevronsUp className="h-5 w-5" />
              <span className="mt-0.5">TURBO</span>
            </button>
          </>
        ) : isGunEquipped ? (
          <>
            <button
              type="button"
              onPointerDown={(e) => triggerPulseAction('jump', e)}
              aria-label="Jump"
              className={`pointer-events-auto absolute right-1 top-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.jump
                  ? 'border-sky-300 bg-sky-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100 hover:border-white/45'
              }`}
            >
              <ArrowUp className="h-4 w-4" />
              <span>JUMP</span>
            </button>

            <button
              type="button"
              onPointerDown={toggleAimTouch}
              aria-label="Toggle aim down sights"
              className={`pointer-events-auto absolute left-2 top-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-bold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                aimActive
                  ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                  : 'border-emerald-400/60 bg-slate-950/85 text-emerald-300'
              }`}
            >
              <Crosshair className="h-4 w-4" />
              <span>AIM</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('rope', true, e)}
              onPointerUp={(e) => setHoldAction('rope', false, e)}
              onPointerCancel={(e) => setHoldAction('rope', false, e)}
              aria-label="Quick rope grapple"
              className={`pointer-events-auto absolute bottom-2 left-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                ropeActive || activeButtons.rope
                  ? 'border-amber-200 bg-amber-500 text-slate-950'
                  : hasGrappleTarget
                    ? 'border-cyan-400 bg-slate-900/95 text-cyan-300'
                    : 'border-white/25 bg-slate-950/85 text-slate-100'
              }`}
            >
              <Anchor className="h-4 w-4" />
              <span>ROPE</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('fire', true, e)}
              onPointerUp={(e) => setHoldAction('fire', false, e)}
              onPointerCancel={(e) => setHoldAction('fire', false, e)}
              aria-label="Hold to fire gun"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 text-xs font-bold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.fire
                  ? 'border-rose-200 bg-rose-500 text-slate-950'
                  : 'border-rose-400 bg-rose-950/90 text-rose-200'
              }`}
            >
              <Flame className="h-5 w-5" />
              <span className="mt-0.5">FIRE</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onPointerDown={(e) => triggerPulseAction('jump', e)}
              aria-label="Jump or release swing boost"
              className={`pointer-events-auto absolute right-1 top-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.jump
                  ? 'border-sky-300 bg-sky-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100 hover:border-white/45'
              }`}
            >
              <ArrowUp className="h-4 w-4" />
              <span>JUMP</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('reel', true, e)}
              onPointerUp={(e) => setHoldAction('reel', false, e)}
              onPointerCancel={(e) => setHoldAction('reel', false, e)}
              aria-label="Hold to reel rope or sprint"
              className={`pointer-events-auto absolute left-2 top-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.reel
                  ? 'border-cyan-300 bg-cyan-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100 hover:border-white/45'
              }`}
            >
              <ChevronsUp className="h-4 w-4" />
              <span>REEL</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => triggerPulseAction('slam', e)}
              aria-label="Shockwave slam"
              className={`pointer-events-auto absolute bottom-2 left-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border text-[11px] font-semibold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                activeButtons.slam
                  ? 'border-orange-300 bg-orange-500 text-slate-950'
                  : 'border-white/25 bg-slate-950/85 text-slate-100 hover:border-white/45'
              }`}
            >
              <Zap className="h-4 w-4" />
              <span>SLAM</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => setHoldAction('rope', true, e)}
              onPointerUp={(e) => setHoldAction('rope', false, e)}
              onPointerCancel={(e) => setHoldAction('rope', false, e)}
              aria-label="Hold to grapple and swing"
              className={`pointer-events-auto absolute bottom-0 right-0 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 text-xs font-bold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
                ropeActive || activeButtons.rope
                  ? 'border-amber-200 bg-amber-500 text-slate-950'
                  : hasGrappleTarget
                    ? 'border-cyan-400 bg-slate-900/95 text-cyan-300'
                    : 'border-white/35 bg-slate-950/85 text-slate-200'
              }`}
            >
              <Anchor className="h-5 w-5" />
              <span className="mt-0.5">ROPE</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
