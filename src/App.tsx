import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Code2, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { BevyDrawer } from './components/BevyDrawer';
import { Minimap } from './components/Minimap';
import { TouchControls } from './components/TouchControls';
import type { InputControls } from './game/physics';
import { RopeHeroEngine, type TelemetrySnapshot } from './game/RopeHeroEngine';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RopeHeroEngine | null>(null);

  const inputRef = useRef<InputControls>({
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    ropeHeld: false,
    reelHeld: false,
    jumpQueued: false,
    slamQueued: false,
    vehicleToggleQueued: false,
    ascendHeld: false,
    descendHeld: false,
  });

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    speed: 0,
    altitude: 0,
    coresCollected: 0,
    totalCores: 24,
    ropeActive: false,
    hasGrappleTarget: false,
    ropeTension: 0,
    activeVehicle: null,
    nearbyVehicle: null,
    minimap: {
      heroX: 0,
      heroZ: 0,
      heroYaw: Math.PI,
      camYaw: 0,
      ropeAnchor: null,
      waypoint: null,
      buildings: [],
      cars: [],
      helicopters: [],
      tanks: [],
      cores: [],
    },
  });

  const [muted, setMuted] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const handleUserInteract = useCallback(() => {
    engineRef.current?.unlockAudio();
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new RopeHeroEngine(
      container,
      inputRef.current,
      (snap) => setTelemetry(snap),
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(drawerOpen || mapOpen);
  }, [drawerOpen, mapOpen]);

  useEffect(() => {
    const pressed = new Set<string>();

    const syncMove = () => {
      let mx = 0;
      let my = 0;
      if (pressed.has('KeyW') || pressed.has('ArrowUp')) my += 1;
      if (pressed.has('KeyS') || pressed.has('ArrowDown')) my -= 1;
      if (pressed.has('KeyD') || pressed.has('ArrowRight')) mx += 1;
      if (pressed.has('KeyA') || pressed.has('ArrowLeft')) mx -= 1;
      inputRef.current.moveX = mx;
      inputRef.current.moveY = my;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (drawerOpen) return;
      if (e.code === 'KeyM' && !pressed.has('KeyM')) {
        e.preventDefault();
        setMapOpen((prev) => !prev);
        pressed.add(e.code);
        return;
      }
      if (e.code === 'Escape' && mapOpen) {
        setMapOpen(false);
        return;
      }
      if (mapOpen) return;

      engineRef.current?.unlockAudio();
      if (!pressed.has(e.code)) {
        if (e.code === 'Space') {
          e.preventDefault();
          inputRef.current.jumpQueued = true;
        }
        if (e.code === 'KeyF') {
          inputRef.current.slamQueued = true;
        }
        if (e.code === 'KeyV') {
          inputRef.current.vehicleToggleQueued = true;
        }
      }
      pressed.add(e.code);
      if (e.code === 'KeyE') inputRef.current.ropeHeld = true;
      if (e.code === 'Space') inputRef.current.ascendHeld = true;
      if (e.code === 'KeyF' || e.code === 'KeyC') inputRef.current.descendHeld = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        inputRef.current.reelHeld = true;
      }
      syncMove();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressed.delete(e.code);
      if (e.code === 'KeyE') inputRef.current.ropeHeld = false;
      if (e.code === 'Space') inputRef.current.ascendHeld = false;
      if (e.code === 'KeyF' || e.code === 'KeyC') inputRef.current.descendHeld = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        inputRef.current.reelHeld = false;
      }
      syncMove();
    };

    const onBlur = () => {
      pressed.clear();
      inputRef.current.moveX = 0;
      inputRef.current.moveY = 0;
      inputRef.current.ropeHeld = false;
      inputRef.current.reelHeld = false;
      inputRef.current.ascendHeld = false;
      inputRef.current.descendHeld = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [drawerOpen, mapOpen]);

  const toggleMute = () => {
    engineRef.current?.unlockAudio();
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const resetHero = () => {
    engineRef.current?.unlockAudio();
    engineRef.current?.resetHeroPosition();
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {!drawerOpen && !mapOpen && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <div
            className={`h-2.5 w-2.5 rounded-full border transition-colors ${
              telemetry.activeVehicle?.type === 'tank'
                ? 'border-orange-300 bg-orange-500/80'
                : telemetry.ropeActive
                ? 'border-amber-300 bg-amber-400'
                : telemetry.hasGrappleTarget
                ? 'border-cyan-300 bg-cyan-400/75'
                : 'border-white/50 bg-transparent'
            }`}
          />
        </div>
      )}

      <header className="pointer-events-none fixed left-0 right-0 top-0 z-20 flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="pointer-events-auto flex items-center gap-4">
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 sm:text-lg">
            Apex Rope Hero
          </span>
        </div>

        <div className="hidden items-center gap-3 rounded-lg border border-white/10 bg-slate-950/75 px-3.5 py-1.5 text-xs text-slate-300 font-mono-tabular md:flex">
          <span>{telemetry.speed.toFixed(1)} m/s</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Alt {telemetry.altitude.toFixed(1)} m</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-cyan-300">
            {telemetry.coresCollected}/{telemetry.totalCores} Cores
          </span>
          {telemetry.activeVehicle && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-400 font-semibold">
                {telemetry.activeVehicle.label}
              </span>
            </>
          )}
          {telemetry.ropeActive && !telemetry.activeVehicle && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-amber-400">
                Tension {Math.round(telemetry.ropeTension * 100)}%
              </span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={resetHero}
            aria-label="Reset hero to central plaza"
            title="Reset position"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 transition-colors hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute' : 'Mute'}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-slate-950/75 text-slate-200 transition-colors hover:bg-slate-800"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Code2 className="h-4 w-4" />
            <span>Bevy + CI/CD</span>
          </button>
        </div>
      </header>

      {/* Clickable City Radar Minimap + Full-Screen Interactive City Map */}
      {!drawerOpen && (
        <Minimap
          data={telemetry.minimap}
          expanded={mapOpen}
          onExpand={() => setMapOpen(true)}
          onClose={() => setMapOpen(false)}
          onSetWaypoint={(x, z) => engineRef.current?.setWaypoint(x, z)}
          onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          onTeleport={(x, z) => engineRef.current?.teleportTo(x, z)}
        />
      )}

      {/* Mobile Compact Telemetry Strip */}
      <div className="pointer-events-none fixed left-32 top-16 z-20 flex items-center gap-2 text-[11px] font-mono-tabular text-slate-300 md:hidden">
        <span>{telemetry.speed.toFixed(0)} m/s</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>{telemetry.altitude.toFixed(0)}m</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span className="text-cyan-300">
          {telemetry.coresCollected}/{telemetry.totalCores}
        </span>
      </div>

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-10 hidden -translate-x-1/2 rounded-lg border border-white/10 bg-slate-950/70 px-3.5 py-1.5 text-[11px] text-slate-400 lg:block whitespace-nowrap">
        Drag aim · WASD move/drive · E rope · V enter/exit car/heli/tank · Space jump/up · F slam/fire/down · M map
      </div>

      {!drawerOpen && !mapOpen && (
        <TouchControls
          inputRef={inputRef}
          ropeActive={telemetry.ropeActive}
          hasGrappleTarget={telemetry.hasGrappleTarget}
          activeVehicle={telemetry.activeVehicle}
          nearbyVehicle={telemetry.nearbyVehicle}
          onUserInteract={handleUserInteract}
        />
      )}

      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-xl font-bold text-white">
              Graphics Context Paused
            </h2>
            <p className="text-sm text-slate-400">
              WebGL context was interrupted by the browser. Tap reload or wait a moment for restoration.
            </p>
          </div>
        </div>
      )}

      <BevyDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
