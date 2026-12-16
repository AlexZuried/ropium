import React, { useEffect, useRef, useState } from 'react';
import { Anchor, ArrowUp, ChevronsUp, Move, Zap } from 'lucide-react';
import type { InputControls } from '../game/physics';

interface TouchControlsProps {
  inputRef: React.MutableRefObject<InputControls>;
  ropeActive: boolean;
  hasGrappleTarget: boolean;
  onUserInteract: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  inputRef,
  ropeActive,
  hasGrappleTarget,
  onUserInteract,
}) => {
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [activeButtons, setActiveButtons] = useState({
    rope: false,
    reel: false,
    jump: false,
    slam: false,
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

  // Left Thumbstick Handlers (tracks smoothly anywhere in bottom-left pad)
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
    key: 'rope' | 'reel',
    held: boolean,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onUserInteract();
    if (held) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (key === 'rope') {
      inputRef.current.ropeHeld = held;
    } else {
      inputRef.current.reelHeld = held;
    }
    setActiveButtons((prev) => ({ ...prev, [key]: held }));
  };

  const triggerPulseAction = (
    key: 'jump' | 'slam',
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onUserInteract();
    if (key === 'jump') inputRef.current.jumpQueued = true;
    if (key === 'slam') inputRef.current.slamQueued = true;
    setActiveButtons((prev) => ({ ...prev, [key]: true }));
    const id = window.setTimeout(() => {
      setActiveButtons((prev) => ({ ...prev, [key]: false }));
    }, 150);
    timersRef.current.push(id);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Touch-drag camera orbit surface */}
      <div
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        className="pointer-events-auto absolute inset-0 touch-none-canvas"
        aria-label="Drag to orbit camera and aim rope"
      />

      {/* Left Thumb Zone: Virtual Analog Joystick */}
      <div
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        role="application"
        aria-label="Movement virtual thumbstick"
        className="pointer-events-auto absolute bottom-5 left-4 z-20 flex h-36 w-36 items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/65 touch-none-canvas sm:bottom-8 sm:left-8"
      >
        <div className="pointer-events-none h-24 w-24 rounded-full border border-white/10" />
        <div
          style={{
            transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
          }}
          className={`pointer-events-none absolute flex h-14 w-14 items-center justify-center rounded-full border-2 transition-colors ${
            stickActive
              ? 'border-amber-300 bg-amber-500 text-slate-950'
              : 'border-white/45 bg-slate-800/90 text-slate-300'
          }`}
        >
          <Move className="h-5 w-5" />
        </div>
      </div>

      {/* Right Thumb Zone: Ergonomic Action Cluster */}
      <div className="pointer-events-none absolute bottom-5 right-4 z-20 h-44 w-44 sm:bottom-8 sm:right-8">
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
          <span>Jump</span>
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
          <span>Reel</span>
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
          <span>Slam</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => setHoldAction('rope', true, e)}
          onPointerUp={(e) => setHoldAction('rope', false, e)}
          onPointerCancel={(e) => setHoldAction('rope', false, e)}
          aria-label="Hold to grapple and swing"
          className={`pointer-events-auto absolute bottom-0 right-0 flex h-[72px] w-[72px] flex-col items-center justify-center rounded-full border-2 text-xs font-bold tracking-tight transition-transform active:scale-95 touch-none-canvas ${
            ropeActive || activeButtons.rope
              ? 'border-amber-200 bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30'
              : hasGrappleTarget
              ? 'border-cyan-400 bg-slate-900/95 text-cyan-300'
              : 'border-white/35 bg-slate-950/85 text-slate-200'
          }`}
        >
          <Anchor className="h-5 w-5" />
          <span className="mt-0.5">Rope</span>
        </button>
      </div>
    </div>
  );
};
