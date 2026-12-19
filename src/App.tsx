import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Code2,
  Lock,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Sliders,
  Star,
  Sun,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BevyDrawer } from './components/BevyDrawer';
import { GameMenuModal, type GameMenuTab } from './components/GameMenuModal';
import { InventoryModal } from './components/InventoryModal';
import { Minimap } from './components/Minimap';
import { TouchControls } from './components/TouchControls';
import {
  CHARACTERS,
  DEFAULT_SETTINGS,
  getCharacterProfile,
  STORYLINES,
  WEAPON_ORDER,
  WEAPONS,
  type CharacterId,
  type RopiumSettings,
  type StorylineId,
  type WeaponId,
} from './game/gameConfig';
import type { AssetLoadProgress } from './game/glbLoader';
import type { InputControls } from './game/physics';
import { RopeHeroEngine, type TelemetrySnapshot } from './game/RopeHeroEngine';
import { getBiomeAt } from './game/worldMapData';

type GamePhase = 'loading' | 'menu' | 'playing';

const SETTINGS_KEY = 'ropium_settings_v1';

function loadSavedSettings(): RopiumSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<RopiumSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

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
    steerLeftHeld: false,
    steerRightHeld: false,
    gasHeld: false,
    brakeHeld: false,
    fireHeld: false,
    aimHeld: false,
    weaponSwitchQueued: false,
    reloadQueued: false,
    hornQueued: false,
  });

  const [phase, setPhase] = useState<GamePhase>('loading');
  const [assetLoad, setAssetLoad] = useState<AssetLoadProgress>({
    loaded: 0,
    total: 1,
    percent: 0,
    stage: 'INIT // STREAMING 24×24 KM OPEN WORLD...',
    done: false,
  });
  const [settings, setSettings] = useState<RopiumSettings>(loadSavedSettings);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('vex');
  const [selectedStory, setSelectedStory] = useState<StorylineId>('shadow_protocol');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [gameMenuOpen, setGameMenuOpen] = useState(false);
  const [gameMenuTab, setGameMenuTab] = useState<GameMenuTab>('menu');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    speed: 0,
    altitude: 0,
    coresCollected: 0,
    totalCores: 24,
    ropeActive: false,
    hasGrappleTarget: false,
    ropeTension: 0,
    isSwimming: false,
    activeVehicle: null,
    nearbyVehicle: null,
    health: 100,
    maxHealth: 100,
    armor: 100,
    maxArmor: 100,
    cash: 500,
    wantedStars: 0,
    kills: 0,
    damageFlash: 0,
    wasted: false,
    activeWeapon: 'pistol',
    ownedWeapons: {
      rope: WEAPONS.rope.startingOwned,
      pistol: WEAPONS.pistol.startingOwned,
      smg: WEAPONS.smg.startingOwned,
      shotgun: WEAPONS.shotgun.startingOwned,
      rifle: WEAPONS.rifle.startingOwned,
      sniper: WEAPONS.sniper.startingOwned,
      railgun: WEAPONS.railgun.startingOwned,
    },
    ammo: WEAPONS.pistol.magSize,
    maxAmmo: WEAPONS.pistol.magSize,
    reserveAmmo: {
      rope: WEAPONS.rope.startingReserve,
      pistol: WEAPONS.pistol.startingReserve,
      smg: WEAPONS.smg.startingReserve,
      shotgun: WEAPONS.shotgun.startingReserve,
      rifle: WEAPONS.rifle.startingReserve,
      sniper: WEAPONS.sniper.startingReserve,
      railgun: WEAPONS.railgun.startingReserve,
    },
    reloading: false,
    reloadProgress: 0,
    aimActive: false,
    aimTargetKind: 'none',
    aimBloom: 0.012,
    hitMarker: false,
    headshotMarker: false,
    characterId: 'vex',
    storylineId: 'shadow_protocol',
    missionStage: 0,
    missionLabel: STORYLINES[0].stages[0].label,
    bannerText: '',
    minimap: {
      heroX: 0,
      heroZ: 0,
      heroYaw: Math.PI,
      camYaw: 0,
      ropeAnchor: null,
      waypoint: null,
      missionTarget: STORYLINES[0].stages[0].target,
      buildings: [],
      cars: [],
      helicopters: [],
      tanks: [],
      boats: [],
      cores: [],
      hostiles: [],
      serviceZones: [],
    },
  });

  const isDark = settings.theme === 'dark';

  // Sync Tailwind dark class + localStorage + engine audio/controls settings
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
    engineRef.current?.applySettings(settings);
  }, [settings]);

  // Hold loading overlay until all map, vehicle, and character .glb models finish loading (with 12s offline failsafe)
  useEffect(() => {
    if (phase !== 'loading') return;
    if (assetLoad.done) {
      const finishTimer = window.setTimeout(() => setPhase('menu'), 220);
      return () => window.clearTimeout(finishTimer);
    }
    const failsafeTimer = window.setTimeout(() => {
      setAssetLoad((prev) => ({
        ...prev,
        percent: 100,
        stage: 'READY // METROPOLIS ONLINE',
        done: true,
      }));
    }, 12000);
    return () => window.clearTimeout(failsafeTimer);
  }, [phase, assetLoad.done]);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const enterFullscreen = useCallback(() => {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        void el.requestFullscreen().catch(() => {
          // Sandbox iframes may restrict fullscreen; ignore cleanly
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      } else {
        enterFullscreen();
      }
    } catch {
      // ignore
    }
  }, [enterFullscreen]);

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
      (lost) => setContextLost(lost),
      (progress) => setAssetLoad(progress)
    );
    engine.applySettings(settings);
    engine.setMenuMode(true);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setMenuMode(phase !== 'playing');
  }, [phase]);

  useEffect(() => {
    engineRef.current?.setPaused(
      drawerOpen || mapOpen || settingsOpen || inventoryOpen || gameMenuOpen
    );
  }, [drawerOpen, mapOpen, settingsOpen, inventoryOpen, gameMenuOpen]);

  const selectCharacter = useCallback((id: CharacterId) => {
    setSelectedChar(id);
    engineRef.current?.setCharacter(id);
  }, []);

  const selectStoryline = useCallback((id: StorylineId) => {
    setSelectedStory(id);
    engineRef.current?.selectStoryline(id);
  }, []);

  const launchSandbox = useCallback(() => {
    engineRef.current?.unlockAudio();
    engineRef.current?.setCharacter(selectedChar);
    engineRef.current?.selectStoryline(selectedStory);
    enterFullscreen();
    setPhase('playing');
    setSettingsOpen(false);
  }, [selectedChar, selectedStory, enterFullscreen]);

  const cycleWeapon = useCallback(() => {
    engineRef.current?.unlockAudio();
    inputRef.current.weaponSwitchQueued = true;
  }, []);

  const triggerReload = useCallback(() => {
    engineRef.current?.unlockAudio();
    engineRef.current?.triggerReload();
  }, []);

  const openGameMenu = useCallback((tab: GameMenuTab = 'menu') => {
    setGameMenuTab(tab);
    setInventoryOpen(false);
    setMapOpen(false);
    setSettingsOpen(false);
    setGameMenuOpen(true);
  }, []);

  const handleEquipWeapon = useCallback(
    (id: WeaponId) => {
      engineRef.current?.unlockAudio();
      if (telemetry.ownedWeapons[id]) {
        engineRef.current?.setWeapon(id);
      } else {
        setInventoryOpen(true);
      }
    },
    [telemetry.ownedWeapons]
  );

  const inVehicleRef = useRef(false);
  inVehicleRef.current = Boolean(telemetry.activeVehicle);

  // Desktop keyboard controls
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
      inputRef.current.gasHeld = my > 0;
      inputRef.current.brakeHeld = my < 0;
      inputRef.current.steerRightHeld = mx > 0;
      inputRef.current.steerLeftHeld = mx < 0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'playing' || drawerOpen) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (inventoryOpen) {
          setInventoryOpen(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (mapOpen) {
          setMapOpen(false);
        } else if (gameMenuOpen) {
          setGameMenuOpen(false);
        } else {
          setGameMenuTab('menu');
          setGameMenuOpen(true);
        }
        return;
      }
      if (e.code === 'KeyI' || e.code === 'Tab') {
        if (!settingsOpen && !mapOpen && !gameMenuOpen && !pressed.has(e.code)) {
          e.preventDefault();
          setInventoryOpen((prev) => !prev);
          pressed.add(e.code);
        }
        return;
      }
      if (settingsOpen || inventoryOpen || gameMenuOpen) return;
      if (e.code === 'KeyM' && !pressed.has('KeyM')) {
        e.preventDefault();
        setMapOpen((prev) => !prev);
        pressed.add(e.code);
        return;
      }
      if (mapOpen) return;
      if (e.code === 'KeyC' && !inVehicleRef.current && !pressed.has('KeyC')) {
        e.preventDefault();
        setGameMenuTab('characters');
        setGameMenuOpen(true);
        pressed.add(e.code);
        return;
      }

      engineRef.current?.unlockAudio();
      if (!pressed.has(e.code)) {
        if (e.code === 'Space') {
          e.preventDefault();
          inputRef.current.jumpQueued = true;
        }
        if (e.code === 'KeyF') inputRef.current.slamQueued = true;
        if (e.code === 'KeyV') inputRef.current.vehicleToggleQueued = true;
        if (e.code === 'KeyR') inputRef.current.reloadQueued = true;
        if (e.code === 'KeyH') inputRef.current.hornQueued = true;
        if (e.code === 'KeyQ') inputRef.current.aimHeld = !inputRef.current.aimHeld;
        if (e.code === 'Digit1') engineRef.current?.setWeapon(WEAPON_ORDER[0]);
        if (e.code === 'Digit2') engineRef.current?.setWeapon(WEAPON_ORDER[1]);
        if (e.code === 'Digit3') engineRef.current?.setWeapon(WEAPON_ORDER[2]);
        if (e.code === 'Digit4') engineRef.current?.setWeapon(WEAPON_ORDER[3]);
        if (e.code === 'Digit5') engineRef.current?.setWeapon(WEAPON_ORDER[4]);
        if (e.code === 'Digit6') engineRef.current?.setWeapon(WEAPON_ORDER[5]);
        if (e.code === 'Digit7') engineRef.current?.setWeapon(WEAPON_ORDER[6]);
      }
      pressed.add(e.code);
      if (e.code === 'KeyE') inputRef.current.ropeHeld = true;
      if (e.code === 'KeyJ') inputRef.current.fireHeld = true;
      if (e.code === 'Space') inputRef.current.ascendHeld = true;
      if (e.code === 'KeyF' || (e.code === 'KeyC' && inVehicleRef.current)) {
        inputRef.current.descendHeld = true;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        inputRef.current.reelHeld = true;
      }
      syncMove();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressed.delete(e.code);
      if (e.code === 'KeyE') inputRef.current.ropeHeld = false;
      if (e.code === 'KeyJ') inputRef.current.fireHeld = false;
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
      inputRef.current.gasHeld = false;
      inputRef.current.brakeHeld = false;
      inputRef.current.steerLeftHeld = false;
      inputRef.current.steerRightHeld = false;
      inputRef.current.fireHeld = false;
      inputRef.current.aimHeld = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (
        phase === 'playing' &&
        !drawerOpen &&
        !mapOpen &&
        !settingsOpen &&
        !inventoryOpen &&
        !gameMenuOpen
      ) {
        e.preventDefault();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (
        phase !== 'playing' ||
        drawerOpen ||
        mapOpen ||
        settingsOpen ||
        inventoryOpen ||
        gameMenuOpen
      ) {
        return;
      }
      if (e.button === 2) {
        engineRef.current?.unlockAudio();
        inputRef.current.aimHeld = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        inputRef.current.aimHeld = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [phase, drawerOpen, mapOpen, settingsOpen, inventoryOpen, gameMenuOpen]);

  const toggleSound = () => {
    engineRef.current?.unlockAudio();
    setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const toggleTheme = () => {
    setSettings((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  };

  const resetHero = () => {
    engineRef.current?.unlockAudio();
    engineRef.current?.resetHeroPosition();
  };

  const activeCharProfile = getCharacterProfile(telemetry.characterId);
  const hpPct = Math.max(0, Math.min(100, (telemetry.health / Math.max(1, telemetry.maxHealth)) * 100));
  const arPct = Math.max(0, Math.min(100, (telemetry.armor / Math.max(1, telemetry.maxArmor)) * 100));
  const overlayBlocking = drawerOpen || mapOpen || settingsOpen || inventoryOpen || gameMenuOpen;
  const activeBiome = getBiomeAt(telemetry.minimap.heroX, telemetry.minimap.heroZ);
  const biomeLabel =
    activeBiome === 'urban'
      ? 'SAN VERANO'
      : activeBiome === 'beach'
        ? 'GOLDEN PALM BEACH'
        : activeBiome === 'countryside'
          ? 'BAY COUNTRYSIDE'
          : activeBiome === 'desert'
            ? 'REDROCK DESERT'
            : activeBiome === 'mountains'
              ? 'SIERRA PEAKS'
              : activeBiome === 'island'
                ? 'OUTER ISLAND'
                : 'OPEN OCEAN';

  const loadProgress = assetLoad.percent;
  const bootLog = assetLoad.stage;

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      {/* Live 3D WebGL Metropolis Viewport */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* ROPIUM Hacker Loading Screen */}
      {phase === 'loading' && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 transition-colors ${
            isDark
              ? 'bg-[#05080f] text-emerald-400 ropium-grid-dark'
              : 'bg-[#f4f7f5] text-emerald-950 ropium-grid-light'
          }`}
        >
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark or light interface theme"
            className={`absolute right-5 top-5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-mono font-bold tracking-wider ${
              isDark
                ? 'border-emerald-500/40 bg-slate-950 text-emerald-300 hover:bg-slate-900'
                : 'border-emerald-800/30 bg-white text-emerald-900 hover:bg-emerald-50'
            }`}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{isDark ? 'LIGHT' : 'DARK'}</span>
          </button>

          <div
            className={`w-full max-w-md rounded-xl border-2 p-7 font-mono shadow-2xl ${
              isDark
                ? 'border-emerald-500/45 bg-[#070d17]'
                : 'border-emerald-700/35 bg-white'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] tracking-widest opacity-80">
              <span className="flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" />
                SYS://ROPIUM.OS
              </span>
              <span>BUILD v2.4</span>
            </div>

            <h1
              className={`mt-4 font-display text-5xl font-black tracking-[0.18em] ${
                isDark ? 'text-white' : 'text-slate-950'
              }`}
            >
              ROPIUM
            </h1>
            <p className={`mt-1 text-xs tracking-wider ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              OPEN-WORLD ROPE &amp; TACTICAL SANDBOX
            </p>

            <div className="mt-6">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="truncate">{bootLog}</span>
                <span className="shrink-0 font-mono-tabular">{loadProgress}%</span>
              </div>
              <div
                className={`mt-2 h-2.5 w-full overflow-hidden rounded-sm border ${
                  isDark
                    ? 'border-emerald-500/40 bg-slate-900'
                    : 'border-emerald-800/25 bg-emerald-100'
                }`}
              >
                <div
                  style={{ width: `${loadProgress}%` }}
                  className={`h-full transition-all duration-150 ${
                    isDark ? 'bg-emerald-400' : 'bg-emerald-600'
                  }`}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] opacity-75">
                <span>STREAMING 3D MAP, VEHICLES &amp; CHARACTERS</span>
                <span className="font-mono-tabular">
                  {assetLoad.loaded} / {assetLoad.total} ASSETS
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROPIUM Hacker Main Menu over Live Orbiting 3D Hero */}
      {phase === 'menu' && (
        <div className="fixed inset-0 z-30 flex items-center justify-start p-4 sm:p-8 pointer-events-none">
          <div
            className={`pointer-events-auto flex max-h-[92vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-xl border-2 p-5 shadow-2xl ${
              isDark
                ? 'border-emerald-500/45 bg-[#060b14]/92 text-slate-100'
                : 'border-emerald-700/35 bg-[#f7faf8]/95 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <div
                  className={`flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-widest ${
                    isDark ? 'text-emerald-400' : 'text-emerald-700'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  TERMINAL READY // LIVE 3D CITY
                </div>
                <h1 className="font-display text-3xl font-black tracking-[0.14em] sm:text-4xl">
                  ROPIUM
                </h1>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle dark or light theme"
                  title="Toggle Dark / Light Mode"
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                    isDark
                      ? 'border-emerald-500/35 bg-slate-900 text-emerald-300 hover:bg-slate-800'
                      : 'border-emerald-800/25 bg-white text-emerald-800 hover:bg-emerald-50'
                  }`}
                >
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open settings"
                  title="Settings"
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                    isDark
                      ? 'border-white/20 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Operative Selector (updates live 3D Hero behind menu) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider opacity-75">
                <span>Select Operative</span>
                <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>
                  {getCharacterProfile(selectedChar).codename}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CHARACTERS.map((char) => {
                  const active = selectedChar === char.id;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => selectCharacter(char.id)}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? isDark
                            ? 'border-emerald-400 bg-emerald-950/75 text-white'
                            : 'border-emerald-700 bg-emerald-100 text-slate-950'
                          : isDark
                            ? 'border-white/15 bg-slate-900/80 text-slate-300 hover:border-white/35'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-mono text-xs font-bold tracking-wider">
                          {char.name}
                        </span>
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/40"
                          style={{ backgroundColor: char.swatch }}
                        />
                      </div>
                      <span className="mt-0.5 text-[10px] leading-tight opacity-80">
                        {char.perk}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Storyline Selector */}
            <div>
              <div className="mb-1.5 font-mono text-[11px] font-bold uppercase tracking-wider opacity-75">
                Select Storyline
              </div>
              <div className="flex flex-col gap-1.5">
                {STORYLINES.map((story) => {
                  const active = selectedStory === story.id;
                  return (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => selectStoryline(story.id)}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? isDark
                            ? 'border-amber-400 bg-amber-950/50 text-white'
                            : 'border-amber-600 bg-amber-50 text-slate-950'
                          : isDark
                            ? 'border-white/15 bg-slate-900/75 text-slate-300 hover:border-white/30'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold tracking-wider">
                        {story.title}
                      </span>
                      <span className="text-[11px] opacity-80">{story.tagline}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={launchSandbox}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 font-mono text-sm font-black tracking-widest text-slate-950 transition-colors hover:bg-emerald-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>START GAME</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs font-bold ${
                    isDark
                      ? 'border-white/20 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>SETTINGS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 font-mono text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>BEVY + APK</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Damage Flash Vignette */}
      {phase === 'playing' && telemetry.damageFlash > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 border-[10px] border-rose-500/70"
          style={{ opacity: Math.min(1, telemetry.damageFlash * 2.5) }}
        />
      )}

      {/* Sniper Scope Vignette Overlay */}
      {phase === 'playing' &&
        !overlayBlocking &&
        !telemetry.activeVehicle &&
        !telemetry.isSwimming &&
        telemetry.aimActive &&
        telemetry.activeWeapon === 'sniper' && (
          <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center bg-slate-950/65">
            <div className="relative h-[min(78vw,78vh)] w-[min(78vw,78vh)] rounded-full border-4 border-slate-900 shadow-[0_0_0_9999px_rgba(2,6,23,0.92)]">
              <div className="absolute inset-x-0 top-1/2 h-[1px] -translate-y-1/2 bg-emerald-400/75" />
              <div className="absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 bg-emerald-400/75" />
              <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-emerald-400 bg-rose-500/80" />
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest text-emerald-300">
                LR-308 · 4.0×
              </div>
            </div>
          </div>
        )}

      {/* Center Dynamic Tactical GTA Crosshair, Bloom, Reload Ring & Headshot Hit Marker */}
      {phase === 'playing' && !overlayBlocking && (() => {
        const isGunEquipped =
          !telemetry.activeVehicle && !telemetry.isSwimming && WEAPONS[telemetry.activeWeapon].isGun;
        const gapPx = Math.round(
          Math.max(4, Math.min(28, (telemetry.aimActive ? 3.5 : 6.5) + telemetry.aimBloom * 220))
        );
        const tickLen = telemetry.aimActive ? 8 : 6;
        const reticleColor =
          telemetry.aimTargetKind === 'headshot'
            ? '#fbbf24'
            : telemetry.aimTargetKind === 'hostile' || telemetry.aimTargetKind === 'barrel'
              ? '#f43f5e'
              : telemetry.aimTargetKind === 'vehicle'
                ? '#fb923c'
                : '#ffffff';
        const reloadCircumference = 2 * Math.PI * 16;
        const reloadOffset = reloadCircumference * (1 - telemetry.reloadProgress);

        return (
          <div className="pointer-events-none fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
            {isGunEquipped ? (
              <div className="relative flex h-20 w-20 items-center justify-center">
                {telemetry.activeWeapon === 'shotgun' ? (
                  <div
                    className="rounded-full border-2 transition-all duration-75"
                    style={{
                      width: `${Math.max(20, gapPx * 2.2)}px`,
                      height: `${Math.max(20, gapPx * 2.2)}px`,
                      borderColor: reticleColor,
                      boxShadow: '0 0 3px rgba(0,0,0,0.85)',
                    }}
                  />
                ) : (
                  <>
                    {/* Left, Right, Top, Bottom dynamic bloom ticks */}
                    <div
                      className="absolute h-[2px] rounded-full transition-all duration-75"
                      style={{
                        width: `${tickLen}px`,
                        right: `calc(50% + ${gapPx}px)`,
                        backgroundColor: reticleColor,
                        boxShadow: '0 0 3px rgba(0,0,0,0.9)',
                      }}
                    />
                    <div
                      className="absolute h-[2px] rounded-full transition-all duration-75"
                      style={{
                        width: `${tickLen}px`,
                        left: `calc(50% + ${gapPx}px)`,
                        backgroundColor: reticleColor,
                        boxShadow: '0 0 3px rgba(0,0,0,0.9)',
                      }}
                    />
                    <div
                      className="absolute w-[2px] rounded-full transition-all duration-75"
                      style={{
                        height: `${tickLen}px`,
                        bottom: `calc(50% + ${gapPx}px)`,
                        backgroundColor: reticleColor,
                        boxShadow: '0 0 3px rgba(0,0,0,0.9)',
                      }}
                    />
                    <div
                      className="absolute w-[2px] rounded-full transition-all duration-75"
                      style={{
                        height: `${tickLen}px`,
                        top: `calc(50% + ${gapPx}px)`,
                        backgroundColor: reticleColor,
                        boxShadow: '0 0 3px rgba(0,0,0,0.9)',
                      }}
                    />
                  </>
                )}

                {/* Precision Center Dot */}
                <div
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: reticleColor,
                    boxShadow: '0 0 3px rgba(0,0,0,0.95)',
                  }}
                />

                {/* Headshot Lock Inner Ring */}
                {telemetry.aimTargetKind === 'headshot' && (
                  <div className="absolute h-4 w-4 rounded-full border border-amber-300/90" />
                )}

                {/* Reload Progress SVG Ring */}
                {telemetry.reloading && (
                  <svg className="absolute h-10 w-10 -rotate-90" viewBox="0 0 40 40">
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      fill="none"
                      stroke="rgba(15,23,42,0.65)"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r="16"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="2.5"
                      strokeDasharray={reloadCircumference}
                      strokeDashoffset={reloadOffset}
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>
            ) : (
              <div
                className={`h-2.5 w-2.5 rounded-full border transition-colors ${
                  telemetry.activeVehicle?.type === 'tank'
                    ? 'border-orange-300 bg-orange-500/80'
                    : telemetry.ropeActive
                      ? 'border-amber-300 bg-amber-400'
                      : telemetry.hasGrappleTarget
                        ? 'border-cyan-300 bg-cyan-400/75'
                        : 'border-white/75 bg-black/25'
                }`}
              />
            )}

            {/* Dynamic Hitmarker + Headshot Critical Indicator */}
            {(telemetry.hitMarker || telemetry.headshotMarker) && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <span
                  className={`font-black leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] ${
                    telemetry.headshotMarker
                      ? 'text-xl text-amber-400'
                      : 'text-base text-rose-400'
                  }`}
                >
                  ✕
                </span>
                {telemetry.headshotMarker && (
                  <span className="mt-3 rounded bg-amber-500/90 px-1.5 py-0.5 font-mono text-[9px] font-black tracking-widest text-slate-950 shadow">
                    HEADSHOT
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* In-Game ROPIUM Top HUD */}
      {phase === 'playing' && (
        <header className="pointer-events-none fixed left-0 right-0 top-0 z-20 flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
          {/* Top-Left Vitals, Cash, Wanted Stars & Story Mission Box */}
          <div
            className={`pointer-events-auto flex w-[235px] sm:w-[270px] flex-col gap-1.5 rounded-lg border px-3 py-2 font-mono shadow-lg ${
              isDark
                ? 'border-emerald-500/35 bg-[#060b14]/90 text-slate-100'
                : 'border-emerald-700/35 bg-white/95 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <div className="flex items-center gap-1.5 truncate">
                <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>ROPIUM</span>
                <span className="opacity-50">/</span>
                <span>{activeCharProfile.name}</span>
              </div>
              <span className="font-mono-tabular text-emerald-400 dark:text-emerald-400 text-emerald-700">
                ${telemetry.cash}
              </span>
            </div>

            {/* HP & Armor Bars */}
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <div className="mb-0.5 flex justify-between text-[9px] font-bold opacity-80">
                  <span>HP</span>
                  <span className="font-mono-tabular">{telemetry.health}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div
                    style={{ width: `${hpPct}%` }}
                    className={`h-full transition-all ${
                      hpPct < 30 ? 'bg-rose-500' : 'bg-emerald-400'
                    }`}
                  />
                </div>
              </div>
              <div>
                <div className="mb-0.5 flex justify-between text-[9px] font-bold opacity-80">
                  <span className="flex items-center gap-0.5">
                    <Shield className="h-2.5 w-2.5 text-sky-400" />
                    ARM
                  </span>
                  <span className="font-mono-tabular">{telemetry.armor}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div style={{ width: `${arPct}%` }} className="h-full bg-sky-400 transition-all" />
                </div>
              </div>
            </div>

            {/* Wanted Stars + Story Mission Objective */}
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span
                className={`truncate font-semibold ${
                  isDark ? 'text-amber-300' : 'text-amber-700'
                }`}
              >
                {telemetry.missionLabel}
              </span>
              {telemetry.wantedStars > 0 && (
                <div className="flex shrink-0 items-center gap-0.5 text-amber-400">
                  {Array.from({ length: telemetry.wantedStars }).map((_, idx) => (
                    <Star key={idx} className="h-3 w-3 fill-amber-400" />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center Telemetry Strip (Desktop) */}
          <div
            className={`hidden items-center gap-3 rounded-lg border px-3.5 py-1.5 text-xs font-mono-tabular lg:flex ${
              isDark
                ? 'border-white/15 bg-slate-950/85 text-slate-200'
                : 'border-slate-300 bg-white/95 text-slate-800'
            }`}
          >
            <span>{telemetry.speed.toFixed(1)} m/s</span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span>Alt {telemetry.altitude.toFixed(0)}m</span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className={isDark ? 'text-cyan-300' : 'text-cyan-700'}>
              {telemetry.coresCollected}/{telemetry.totalCores} Cores
            </span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className={isDark ? 'text-emerald-300 font-semibold' : 'text-emerald-700 font-semibold'}>
              {telemetry.activeVehicle
                ? telemetry.activeVehicle.label
                : telemetry.isSwimming
                  ? 'Swimming'
                  : `${WEAPONS[telemetry.activeWeapon].label}${
                      WEAPONS[telemetry.activeWeapon].isGun
                        ? ` ${telemetry.ammo}/${telemetry.reserveAmmo[telemetry.activeWeapon] ?? 0}`
                        : ''
                    }`}
            </span>
          </div>

          {/* Top-Right Action Bar */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setInventoryOpen(true)}
              aria-label="Open inventory and armory"
              title="Inventory & Shop (I / Tab)"
              className="flex h-10 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-slate-950/90 px-2.5 text-xs font-mono font-bold text-emerald-300 transition-colors hover:bg-emerald-950/80"
            >
              <Backpack className="h-4 w-4" />
              <span className="hidden sm:inline">ARMORY</span>
            </button>
            <button
              type="button"
              onClick={() => openGameMenu('menu')}
              aria-label="Open game menu"
              title="Game Menu / Switch Character (Esc)"
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/25 bg-slate-950/90 px-2.5 text-xs font-mono font-bold text-slate-100 transition-colors hover:bg-slate-800"
            >
              <Menu className="h-4 w-4" />
              <span className="hidden sm:inline">MENU</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              title="Settings"
              className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800 sm:flex"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title="Fullscreen"
              className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800 sm:flex"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={resetHero}
              aria-label="Reset hero to central plaza"
              title="Reset position"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={settings.soundEnabled ? 'Mute audio' : 'Unmute audio'}
              title={settings.soundEnabled ? 'Mute' : 'Unmute'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800"
            >
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Code2 className="h-4 w-4" />
              <span className="hidden sm:inline">Bevy + CI/CD</span>
            </button>
          </div>
        </header>
      )}

      {/* Mission Complete / Storyline Banner */}
      {phase === 'playing' && telemetry.bannerText && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-lg border-2 border-emerald-400 bg-slate-950/92 px-5 py-2 font-mono text-xs font-black tracking-widest text-emerald-300 shadow-xl sm:text-sm">
          {telemetry.bannerText}
        </div>
      )}

      {/* WASTED Overlay */}
      {phase === 'playing' && telemetry.wasted && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-rose-950/70">
          <div className="rounded-xl border-2 border-rose-500 bg-slate-950/95 px-10 py-6 text-center shadow-2xl">
            <div className="font-display text-5xl font-black tracking-[0.22em] text-rose-500">
              WASTED
            </div>
            <div className="mt-2 font-mono text-xs tracking-widest text-slate-300">
              REDEPLOYING OPERATIVE TO CENTRAL PLAZA...
            </div>
          </div>
        </div>
      )}

      {/* Clickable City Radar Minimap + Full-Screen Interactive City Map */}
      {phase === 'playing' && !drawerOpen && !settingsOpen && !inventoryOpen && !gameMenuOpen && (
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

      {/* Desktop Weapon Strip (owned & locked prices) */}
      {phase === 'playing' && !overlayBlocking && !telemetry.activeVehicle && (
        <div className="pointer-events-auto fixed bottom-12 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-1 rounded-lg border border-white/15 bg-slate-950/85 p-1 font-mono text-[10px] xl:flex">
          {WEAPON_ORDER.map((id, idx) => {
            const spec = WEAPONS[id];
            const owned = telemetry.ownedWeapons[id] ?? spec.startingOwned;
            const active = telemetry.activeWeapon === id;
            const reserve = telemetry.reserveAmmo[id] ?? 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleEquipWeapon(id)}
                className={`flex items-center gap-1 rounded px-2 py-1 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500 font-black text-slate-950'
                    : owned
                      ? 'text-slate-200 hover:bg-slate-800'
                      : 'text-amber-300/80 hover:bg-slate-900'
                }`}
              >
                <span className="opacity-65">{idx + 1}</span>
                <span>{spec.label}</span>
                {owned ? (
                  spec.isGun && (
                    <span className="font-mono-tabular opacity-80">
                      {active ? `${telemetry.ammo}/${reserve}` : reserve}
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-[9px]">
                    <Lock className="h-2.5 w-2.5" />${spec.price}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Desktop Controls Hint */}
      {phase === 'playing' && !overlayBlocking && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-10 hidden -translate-x-1/2 rounded-lg border border-white/10 bg-slate-950/80 px-3.5 py-1.5 font-mono text-[11px] text-slate-300 xl:block whitespace-nowrap">
          WASD move/drive · J fire · RMB/Q aim · 1-7 weapon · I/Tab armory · C character · R reload · E rope · V vehicle · M map · Esc menu
        </div>
      )}

      {/* Touch Controls (On-Foot Guns/Rope + GTA Pedals / Joystick Driving) */}
      {phase === 'playing' && !overlayBlocking && (
        <TouchControls
          inputRef={inputRef}
          ropeActive={telemetry.ropeActive}
          hasGrappleTarget={telemetry.hasGrappleTarget}
          activeVehicle={telemetry.activeVehicle}
          nearbyVehicle={telemetry.nearbyVehicle}
          drivingMode={settings.drivingMode}
          activeWeapon={telemetry.activeWeapon}
          ammo={telemetry.ammo}
          maxAmmo={telemetry.maxAmmo}
          reloading={telemetry.reloading}
          aimActive={telemetry.aimActive}
          onCycleWeapon={cycleWeapon}
          onReload={triggerReload}
          onUserInteract={handleUserInteract}
        />
      )}

      {/* ROPIUM Settings Modal (Dark & Light Hacker Theme) */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ROPIUM Settings"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
        >
          <div
            className={`flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-xl border-2 p-5 font-mono shadow-2xl ${
              isDark
                ? 'border-emerald-500/45 bg-[#070d17] text-slate-100'
                : 'border-emerald-700/35 bg-[#f7faf8] text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between border-b border-current/15 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className={`h-5 w-5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                <h2 className="font-display text-lg font-black tracking-widest">
                  ROPIUM // SETTINGS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-current/20 hover:opacity-80"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Interface Theme */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold tracking-wider">INTERFACE THEME</div>
                <div className="text-[11px] opacity-70">Hacker Dark or Light terminal mode</div>
              </div>
              <div className="flex rounded-lg border border-current/20 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, theme: 'dark' }))}
                  className={`rounded-md px-3 py-1.5 font-bold ${
                    isDark ? 'bg-emerald-500 text-slate-950' : 'opacity-70'
                  }`}
                >
                  DARK
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, theme: 'light' }))}
                  className={`rounded-md px-3 py-1.5 font-bold ${
                    !isDark ? 'bg-emerald-600 text-white' : 'opacity-70'
                  }`}
                >
                  LIGHT
                </button>
              </div>
            </div>

            {/* Vehicle Driving Controls */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold tracking-wider">DRIVING CONTROLS</div>
                <div className="text-[11px] opacity-70">GTA steering paddles + gas/brake pedals</div>
              </div>
              <div className="flex rounded-lg border border-current/20 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, drivingMode: 'pedals' }))}
                  className={`rounded-md px-2.5 py-1.5 font-bold ${
                    settings.drivingMode === 'pedals'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'opacity-70'
                  }`}
                >
                  GTA PEDALS
                </button>
                <button
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, drivingMode: 'joystick' }))}
                  className={`rounded-md px-2.5 py-1.5 font-bold ${
                    settings.drivingMode === 'joystick'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'opacity-70'
                  }`}
                >
                  JOYSTICK
                </button>
              </div>
            </div>

            {/* Audio Volume */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>SOUND &amp; SFX VOLUME</span>
                <span>{settings.soundEnabled ? `${Math.round(settings.volume * 100)}%` : 'MUTED'}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggleSound}
                  className="rounded-md border border-current/20 px-2.5 py-1 text-[11px] font-bold"
                >
                  {settings.soundEnabled ? 'ON' : 'OFF'}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      soundEnabled: true,
                      volume: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>

            {/* Camera Sensitivity */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>LOOK SENSITIVITY</span>
                <span>{settings.sensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.sensitivity}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, sensitivity: Number(e.target.value) }))
                }
                className="w-full accent-emerald-500"
              />
            </div>

            {/* Quick Character Switcher inside Settings */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold tracking-wider">ACTIVE OPERATIVE</div>
              <div className="grid grid-cols-4 gap-1.5">
                {CHARACTERS.map((char) => (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => selectCharacter(char.id)}
                    className={`rounded-md border py-1.5 text-[11px] font-bold ${
                      selectedChar === char.id
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-current/20 opacity-80'
                    }`}
                  >
                    {char.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Fullscreen & Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-current/15 pt-3">
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex items-center gap-1.5 rounded-lg border border-current/25 px-3 py-2 text-xs font-bold"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                <span>{isFullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}</span>
              </button>

              <div className="flex items-center gap-2">
                {phase === 'playing' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setPhase('menu');
                    }}
                    className="rounded-lg border border-amber-500/50 px-3 py-2 text-xs font-bold text-amber-400"
                  >
                    MAIN MENU
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
                >
                  RESUME
                </button>
              </div>
            </div>
          </div>
        </div>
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

      <InventoryModal
        open={phase === 'playing' && inventoryOpen}
        isDark={isDark}
        cash={telemetry.cash}
        health={telemetry.health}
        maxHealth={telemetry.maxHealth}
        armor={telemetry.armor}
        maxArmor={telemetry.maxArmor}
        activeWeapon={telemetry.activeWeapon}
        ownedWeapons={telemetry.ownedWeapons}
        ammo={telemetry.ammo}
        reserveAmmo={telemetry.reserveAmmo}
        onEquip={(id) => engineRef.current?.setWeapon(id)}
        onBuyWeapon={(id) => {
          engineRef.current?.unlockAudio();
          engineRef.current?.buyWeapon(id);
        }}
        onBuyAmmo={(id) => {
          engineRef.current?.unlockAudio();
          engineRef.current?.buyAmmo(id);
        }}
        onBuyArmor={() => {
          engineRef.current?.unlockAudio();
          engineRef.current?.buyArmorVest();
        }}
        onBuyMedkit={() => {
          engineRef.current?.unlockAudio();
          engineRef.current?.buyMedkit();
        }}
        onClose={() => setInventoryOpen(false)}
      />

      <GameMenuModal
        open={phase === 'playing' && gameMenuOpen}
        initialTab={gameMenuTab}
        isDark={isDark}
        characterId={telemetry.characterId}
        cash={telemetry.cash}
        kills={telemetry.kills}
        wantedStars={telemetry.wantedStars}
        biomeLabel={biomeLabel}
        onResume={() => setGameMenuOpen(false)}
        onSelectCharacter={selectCharacter}
        onOpenInventory={() => {
          setGameMenuOpen(false);
          setInventoryOpen(true);
        }}
        onOpenMap={() => {
          setGameMenuOpen(false);
          setMapOpen(true);
        }}
        onOpenSettings={() => {
          setGameMenuOpen(false);
          setSettingsOpen(true);
        }}
        onRespawn={() => {
          setGameMenuOpen(false);
          resetHero();
        }}
        onExitToMenu={() => {
          setGameMenuOpen(false);
          setInventoryOpen(false);
          setMapOpen(false);
          setPhase('menu');
        }}
        onClose={() => setGameMenuOpen(false)}
      />

      <BevyDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
