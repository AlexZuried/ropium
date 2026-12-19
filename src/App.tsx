import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  Code2,
  Lock,
  Maximize2,
  Menu,
  Minimize2,
  RotateCcw,
  Settings,
  Shield,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BevyDrawer } from './components/BevyDrawer';
import { GameMenuModal, type GameMenuTab } from './components/GameMenuModal';
import { GameShell } from './components/GameShell';
import { ToastBanner } from './components/GameUI';
import { InventoryModal } from './components/InventoryModal';
import { Minimap } from './components/Minimap';
import {
  AuthScreen,
  GameOverScreen,
  OnboardingScreen,
  SplashScreen,
  VictoryScreen,
} from './components/screens/EntryScreens';
import {
  AchievementsScreen,
  DailyRewardsScreen,
  InventoryScreen,
  LeaderboardScreen,
  MissionsScreen,
  RewardsScreen,
  ShopScreen,
} from './components/screens/MetaProgressionScreens';
import {
  HelpSupportScreen,
  NotificationsScreen,
  ProfileScreen,
  SettingsScreen,
} from './components/screens/MetaSystemScreens';
import {
  GameSelectionScreen,
  HomeScreen,
  LevelSelectionScreen,
  LobbyScreen,
  MainMenuScreen,
} from './components/screens/PlayScreens';
import { TouchControls } from './components/TouchControls';
import { WorldAtlasScreen } from './components/screens/WorldAtlasScreen';
import {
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
import {
  ACHIEVEMENTS,
  ALL_LEVELS,
  applyXp,
  buildDailyChallenges,
  createDefaultProgress,
  createEmptyStore,
  DAILY_REWARDS,
  hashPasswordLocal,
  loadLocalStore,
  saveLocalStore,
  todayIsoDate,
  yesterdayIsoDate,
  type AppScreen,
  type AvatarStyleId,
  type DailyChallengeProgress,
  type GameModeSpec,
  type LevelSpec,
  type LocalStoreState,
  type PlayerAccount,
  type PlayerProgress,
  type ShopGearSpec,
} from './game/playerStore';
import type { RopeHeroEngine as RopeHeroEngineType, TelemetrySnapshot } from './game/RopeHeroEngine';
import { getBiomeAt } from './game/worldMapData';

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

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RopeHeroEngineType | null>(null);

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

  const [store, setStore] = useState<LocalStoreState>(() => {
    const loaded = loadLocalStore();
    if (loaded.activeAccountId && !loaded.progressByAccount[loaded.activeAccountId]) {
      loaded.progressByAccount[loaded.activeAccountId] = createDefaultProgress();
    }
    return loaded;
  });

  const [screen, setScreen] = useState<AppScreen>('splash');
  const [guestProgress, setGuestProgress] = useState<PlayerProgress>(createDefaultProgress);

  const [assetLoad, setAssetLoad] = useState<AssetLoadProgress>({
    loaded: 0,
    total: 1,
    percent: 0,
    stage: 'Streaming 24 km open world...',
    done: false,
  });
  const [settings, setSettings] = useState<RopiumSettings>(loadSavedSettings);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('vex');
  const [selectedStory, setSelectedStory] = useState<StorylineId>('shadow_protocol');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [gameMenuOpen, setGameMenuOpen] = useState(false);
  const [gameMenuTab, setGameMenuTab] = useState<GameMenuTab>('menu');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [toast, setToast] = useState<{
    id: string;
    title: string;
    message: string;
    tone?: 'emerald' | 'amber' | 'rose';
  } | null>(null);
  const [victoryInfo, setVictoryInfo] = useState<{
    title: string;
    stars: number;
    rewardCash: number;
    rewardGems: number;
    rewardXp: number;
    leveledUp: boolean;
    newLevel: number;
  } | null>(null);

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
    originRebases: 0,
    streamedChunks: 0,
    totalChunks: 0,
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

  const activeAccount = useMemo<PlayerAccount | null>(() => {
    if (!store.activeAccountId) return null;
    return store.accounts.find((a) => a.id === store.activeAccountId) ?? null;
  }, [store.accounts, store.activeAccountId]);

  const progress = useMemo<PlayerProgress>(() => {
    if (activeAccount && store.progressByAccount[activeAccount.id]) {
      return store.progressByAccount[activeAccount.id];
    }
    return guestProgress;
  }, [activeAccount, store.progressByAccount, guestProgress]);

  const showToast = useCallback(
    (title: string, message: string, tone: 'emerald' | 'amber' | 'rose' = 'emerald') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToast({ id, title, message, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  // Persist local store automatically on changes
  useEffect(() => {
    saveLocalStore(store);
  }, [store]);

  const updateProgress = useCallback(
    (updater: (prev: PlayerProgress) => PlayerProgress) => {
      if (store.activeAccountId) {
        const accId = store.activeAccountId;
        setStore((prev) => {
          const current = prev.progressByAccount[accId] ?? createDefaultProgress();
          const next = { ...updater(current), lastSavedAt: new Date().toISOString() };
          return {
            ...prev,
            progressByAccount: {
              ...prev.progressByAccount,
              [accId]: next,
            },
          };
        });
      } else {
        setGuestProgress((prev) => ({
          ...updater(prev),
          lastSavedAt: new Date().toISOString(),
        }));
      }
    },
    [store.activeAccountId]
  );

  // Reset daily challenges when the calendar day rolls over
  useEffect(() => {
    const today = todayIsoDate();
    if (progress.dailyChallengeDate !== today) {
      updateProgress((prev) => ({
        ...prev,
        dailyChallengeDate: today,
        dailyChallenges: buildDailyChallenges(today),
      }));
    }
  }, [progress.dailyChallengeDate, updateProgress]);

  const isDark = settings.theme === 'dark';

  // Sync Tailwind dark class + localStorage + engine audio/controls/graphics settings
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
    engineRef.current?.applySettings(settings);
  }, [settings]);

  // Splash Screen -> Onboarding or Home once assets finish (with offline failsafe)
  useEffect(() => {
    if (screen !== 'splash') return;
    if (assetLoad.done) {
      const finishTimer = window.setTimeout(() => {
        if (!progress.onboardingComplete) {
          setScreen('onboarding');
        } else if (!store.activeAccountId && store.accounts.length > 0) {
          setScreen('auth');
        } else {
          setScreen('home');
        }
      }, 250);
      return () => window.clearTimeout(finishTimer);
    }
    const failsafeTimer = window.setTimeout(() => {
      setAssetLoad((prev) => ({
        ...prev,
        percent: 100,
        stage: 'Ready',
        done: true,
      }));
    }, 12000);
    return () => window.clearTimeout(failsafeTimer);
  }, [screen, assetLoad.done, progress.onboardingComplete, store.activeAccountId, store.accounts.length]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const enterFullscreen = useCallback(() => {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        void el.requestFullscreen().catch(() => {});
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
    let cancelled = false;
    let engine: RopeHeroEngineType | null = null;

    const initializeEngine = async () => {
      try {
        // Keep Three.js, post-processing, and simulation out of the initial UI
        // bundle; let the menus render before the sizeable game chunk is fetched.
        const { RopeHeroEngine } = await import('./game/RopeHeroEngine');
        const container = mountRef.current;
        if (cancelled || !container) return;

        engine = new RopeHeroEngine(
          container,
          inputRef.current,
          (snap) => setTelemetry(snap),
          (lost) => setContextLost(lost),
          (prog) => setAssetLoad(prog)
        );
        engine.applySettings(settings);
        engine.setMenuMode(true);
        engineRef.current = engine;
      } catch {
        if (!cancelled) {
          setAssetLoad({
            loaded: 0,
            total: 0,
            percent: 100,
            stage: '3D preview unavailable',
            done: true,
          });
        }
      }
    };

    void initializeEngine();

    return () => {
      cancelled = true;
      engine?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isPlaying = screen === 'playing';
  const overlayBlocking =
    drawerOpen || mapOpen || inventoryOpen || gameMenuOpen || Boolean(victoryInfo) || telemetry.wasted;

  useEffect(() => {
    engineRef.current?.setMenuMode(!isPlaying);
  }, [isPlaying]);

  useEffect(() => {
    // The character card has its own low-resolution GLB renderer. Stop the larger
    // world renderer behind that menu so mobile devices do not run two scenes at once.
    engineRef.current?.setRenderSuspended(screen === 'world');
  }, [screen]);

  useEffect(() => {
    engineRef.current?.setPaused(overlayBlocking);
  }, [overlayBlocking]);

  // Sync gameplay events (kills, cores, biomes, stage completions, wasted) into persistent PlayerProgress
  const lastSyncRef = useRef({
    kills: 0,
    cores: 0,
    stage: 0,
    story: 'shadow_protocol' as StorylineId,
    wasted: false,
    tickTime: Date.now(),
  });

  useEffect(() => {
    if (!isPlaying) {
      lastSyncRef.current.tickTime = Date.now();
      return;
    }

    const now = Date.now();
    const dtSec = Math.max(0, Math.min(5, (now - lastSyncRef.current.tickTime) / 1000));
    const killsDelta = Math.max(0, telemetry.kills - lastSyncRef.current.kills);
    const coresDelta = Math.max(0, telemetry.coresCollected - lastSyncRef.current.cores);
    const biome = getBiomeAt(telemetry.minimap.heroX, telemetry.minimap.heroZ);

    const stageAdvanced =
      telemetry.storylineId === lastSyncRef.current.story &&
      telemetry.missionStage > lastSyncRef.current.stage;

    const shouldSync =
      killsDelta > 0 ||
      coresDelta > 0 ||
      stageAdvanced ||
      dtSec >= 2.0 ||
      telemetry.speed > progress.bestSpeed + 0.5 ||
      telemetry.altitude > progress.bestAltitude + 2;

    if (stageAdvanced) {
      const completedIdx = lastSyncRef.current.stage;
      const lv = ALL_LEVELS.find(
        (l) => l.storylineId === telemetry.storylineId && l.stageIndex === completedIdx
      );
      if (lv) {
        let leveled = false;
        let nextLvl = progress.level;
        updateProgress((prev) => {
          const xpRes = applyXp(prev, lv.rewardXp);
          leveled = xpRes.leveledUp;
          nextLvl = xpRes.newLevel;
          const already = prev.completedLevels.includes(lv.id);
          return {
            ...xpRes.next,
            cash: prev.cash + lv.rewardCash,
            gems: prev.gems + lv.rewardGems,
            missionsCompleted: prev.missionsCompleted + 1,
            completedLevels: already ? prev.completedLevels : [...prev.completedLevels, lv.id],
            levelStars: {
              ...prev.levelStars,
              [lv.id]: Math.max(prev.levelStars[lv.id] ?? 0, 3),
            },
            dailyChallenges: prev.dailyChallenges.map((ch) =>
              ch.metric === 'missions'
                ? { ...ch, current: Math.min(ch.target, ch.current + 1) }
                : ch
            ),
            notifications: [
              {
                id: `note_lv_${Date.now()}`,
                title: `Stage Cleared: ${lv.title}`,
                message: `Earned $${lv.rewardCash}, ${lv.rewardGems} Gems, and ${lv.rewardXp} XP.`,
                category: 'reward' as const,
                timestamp: new Date().toISOString(),
                read: false,
              },
              ...xpRes.next.notifications,
            ].slice(0, 40),
          };
        });
        setVictoryInfo({
          title: lv.title,
          stars: 3,
          rewardCash: lv.rewardCash,
          rewardGems: lv.rewardGems,
          rewardXp: lv.rewardXp,
          leveledUp: leveled,
          newLevel: nextLvl,
        });
      }
    }

    if (shouldSync) {
      lastSyncRef.current.tickTime = now;
      lastSyncRef.current.kills = telemetry.kills;
      lastSyncRef.current.cores = telemetry.coresCollected;
      lastSyncRef.current.stage = telemetry.missionStage;
      lastSyncRef.current.story = telemetry.storylineId;

      updateProgress((prev) => {
        const xpGain = killsDelta * 25 + coresDelta * 40;
        const base = xpGain > 0 ? applyXp(prev, xpGain).next : prev;
        const visited = base.visitedBiomes.includes(biome)
          ? base.visitedBiomes
          : [...base.visitedBiomes, biome];
        const nextOwned = { ...base.ownedWeapons, ...telemetry.ownedWeapons };
        const nextReserve = { ...base.reserveAmmo, ...telemetry.reserveAmmo };
        return {
          ...base,
          cash: telemetry.cash,
          kills: base.kills + killsDelta,
          coresCollected: Math.max(base.coresCollected, base.coresCollected + coresDelta),
          ownedWeapons: nextOwned,
          reserveAmmo: nextReserve,
          bestSpeed: Math.max(base.bestSpeed, telemetry.speed),
          bestAltitude: Math.max(base.bestAltitude, telemetry.altitude),
          visitedBiomes: visited,
          totalPlaySeconds: base.totalPlaySeconds + dtSec,
          dailyChallenges: base.dailyChallenges.map((ch) => {
            if (ch.metric === 'kills' && killsDelta > 0) {
              return { ...ch, current: Math.min(ch.target, ch.current + killsDelta) };
            }
            if (ch.metric === 'cores' && coresDelta > 0) {
              return { ...ch, current: Math.min(ch.target, ch.current + coresDelta) };
            }
            if (ch.metric === 'speed') {
              return { ...ch, current: Math.min(ch.target, Math.max(ch.current, Math.floor(telemetry.speed))) };
            }
            if (ch.metric === 'biomes') {
              return { ...ch, current: Math.min(ch.target, visited.length) };
            }
            return ch;
          }),
        };
      });
    } else {
      lastSyncRef.current.stage = telemetry.missionStage;
      lastSyncRef.current.story = telemetry.storylineId;
    }
  }, [
    isPlaying,
    telemetry.kills,
    telemetry.coresCollected,
    telemetry.cash,
    telemetry.speed,
    telemetry.altitude,
    telemetry.missionStage,
    telemetry.storylineId,
    telemetry.minimap.heroX,
    telemetry.minimap.heroZ,
    telemetry.ownedWeapons,
    telemetry.reserveAmmo,
    progress.bestSpeed,
    progress.bestAltitude,
    progress.level,
    updateProgress,
  ]);

  const selectCharacter = useCallback(
    (id: CharacterId) => {
      setSelectedChar(id);
      engineRef.current?.setCharacter(id);
      updateProgress((prev) => ({ ...prev, activeCharacter: id }));
    },
    [updateProgress]
  );

  const selectStoryline = useCallback(
    (id: StorylineId) => {
      setSelectedStory(id);
      engineRef.current?.selectStoryline(id);
      updateProgress((prev) => ({ ...prev, activeStoryline: id }));
    },
    [updateProgress]
  );

  const hydrateEngineFromProgress = useCallback(() => {
    engineRef.current?.hydrateProgress({
      cash: progress.cash,
      ownedWeapons: progress.ownedWeapons,
      reserveAmmo: progress.reserveAmmo,
      characterId: selectedChar,
      storylineId: selectedStory,
    });
  }, [progress.cash, progress.ownedWeapons, progress.reserveAmmo, selectedChar, selectedStory]);

  const launchSandbox = useCallback(
    (spawn?: { x: number; z: number }, storyId?: StorylineId, stageIndex?: number) => {
      engineRef.current?.unlockAudio();
      hydrateEngineFromProgress();
      if (storyId !== undefined && stageIndex !== undefined) {
        setSelectedStory(storyId);
        engineRef.current?.setMissionStage(storyId, stageIndex);
      } else if (storyId) {
        setSelectedStory(storyId);
        engineRef.current?.selectStoryline(storyId);
      }
      if (spawn) {
        engineRef.current?.teleportTo(spawn.x, spawn.z);
      }
      lastSyncRef.current.kills = telemetry.kills;
      lastSyncRef.current.cores = telemetry.coresCollected;
      lastSyncRef.current.stage = stageIndex ?? 0;
      lastSyncRef.current.story = storyId ?? selectedStory;
      lastSyncRef.current.tickTime = Date.now();
      setVictoryInfo(null);
      setGameMenuOpen(false);
      setInventoryOpen(false);
      setMapOpen(false);
      enterFullscreen();
      setScreen('playing');
    },
    [hydrateEngineFromProgress, telemetry.kills, telemetry.coresCollected, selectedStory, enterFullscreen]
  );

  const handleLaunchMode = useCallback(
    (mode: GameModeSpec) => {
      launchSandbox(mode.spawn, mode.storylineId, 0);
      showToast(mode.title, `Deployed to ${mode.spawn.label}.`);
    },
    [launchSandbox, showToast]
  );

  const handlePlayLevel = useCallback(
    (lv: LevelSpec) => {
      launchSandbox(lv.target, lv.storylineId, lv.stageIndex);
      showToast(`Stage ${lv.number}`, lv.title);
    },
    [launchSandbox, showToast]
  );

  const handleUnlockLevel = useCallback(
    (lv: LevelSpec) => {
      if (progress.gems < lv.unlockCostGems) {
        showToast('Not enough Gems', `Need ${lv.unlockCostGems} Gems to unlock ${lv.title}.`, 'rose');
        return;
      }
      updateProgress((prev) => ({
        ...prev,
        gems: prev.gems - lv.unlockCostGems,
        completedLevels: prev.completedLevels.includes(`${lv.storylineId}_${Math.max(0, lv.stageIndex - 1)}`)
          ? prev.completedLevels
          : [...prev.completedLevels, `${lv.storylineId}_${Math.max(0, lv.stageIndex - 1)}`],
      }));
      showToast('Stage Unlocked', `${lv.title} is ready to play.`);
    },
    [progress.gems, updateProgress, showToast]
  );

  const handleClaimReward = useCallback(
    (id: string) => {
      const item = progress.pendingRewards.find((r) => r.id === id && !r.claimed);
      if (!item) return;
      updateProgress((prev) => {
        const res = applyXp(
          {
            ...prev,
            cash: prev.cash + item.cash,
            gems: prev.gems + item.gems,
            pendingRewards: prev.pendingRewards.map((r) =>
              r.id === id ? { ...r, claimed: true } : r
            ),
          },
          item.xp
        );
        return res.next;
      });
      engineRef.current?.grantCash(item.cash);
      showToast('Reward Claimed', `+$${item.cash} · +${item.gems} Gems · +${item.xp} XP`);
    },
    [progress.pendingRewards, updateProgress, showToast]
  );

  const handleClaimAllRewards = useCallback(() => {
    const unclaimed = progress.pendingRewards.filter((r) => !r.claimed);
    if (unclaimed.length === 0) return;
    const totalCash = unclaimed.reduce((s, r) => s + r.cash, 0);
    const totalGems = unclaimed.reduce((s, r) => s + r.gems, 0);
    const totalXp = unclaimed.reduce((s, r) => s + r.xp, 0);
    updateProgress((prev) => {
      const res = applyXp(
        {
          ...prev,
          cash: prev.cash + totalCash,
          gems: prev.gems + totalGems,
          pendingRewards: prev.pendingRewards.map((r) => ({ ...r, claimed: true })),
        },
        totalXp
      );
      return res.next;
    });
    engineRef.current?.grantCash(totalCash);
    showToast('All Rewards Claimed', `+$${totalCash} · +${totalGems} Gems · +${totalXp} XP`);
  }, [progress.pendingRewards, updateProgress, showToast]);

  const handleClaimDaily = useCallback(() => {
    const today = todayIsoDate();
    if (progress.lastDailyClaimDate === today) return;
    const continued = progress.lastDailyClaimDate === yesterdayIsoDate();
    const nextStreak = continued ? progress.dailyStreak + 1 : 1;
    const slot = DAILY_REWARDS[(nextStreak - 1) % DAILY_REWARDS.length];
    updateProgress((prev) => {
      const res = applyXp(
        {
          ...prev,
          cash: prev.cash + slot.cash,
          gems: prev.gems + slot.gems,
          dailyStreak: nextStreak,
          lastDailyClaimDate: today,
          notifications: [
            {
              id: `note_daily_${Date.now()}`,
              title: `${slot.label} Reward Claimed`,
              message: `Collected $${slot.cash}, ${slot.gems} Gems, and ${slot.xp} XP.`,
              category: 'reward' as const,
              timestamp: new Date().toISOString(),
              read: false,
            },
            ...prev.notifications,
          ].slice(0, 40),
        },
        slot.xp
      );
      return res.next;
    });
    engineRef.current?.grantCash(slot.cash);
    showToast(`${slot.label} Claimed`, `+$${slot.cash} · +${slot.gems} Gems · +${slot.xp} XP`);
  }, [progress.lastDailyClaimDate, progress.dailyStreak, updateProgress, showToast]);

  const handleClaimAchievement = useCallback(
    (id: string) => {
      const ach = ACHIEVEMENTS.find((a) => a.id === id);
      if (!ach || progress.claimedAchievements.includes(id)) return;
      updateProgress((prev) => {
        const res = applyXp(
          {
            ...prev,
            cash: prev.cash + ach.rewardCash,
            gems: prev.gems + ach.rewardGems,
            claimedAchievements: [...prev.claimedAchievements, id],
            notifications: [
              {
                id: `note_ach_${Date.now()}`,
                title: `Badge Earned: ${ach.title}`,
                message: `Claimed $${ach.rewardCash}, ${ach.rewardGems} Gems, and ${ach.rewardXp} XP.`,
                category: 'achievement' as const,
                timestamp: new Date().toISOString(),
                read: false,
              },
              ...prev.notifications,
            ].slice(0, 40),
          },
          ach.rewardXp
        );
        return res.next;
      });
      engineRef.current?.grantCash(ach.rewardCash);
      showToast(`Badge Claimed: ${ach.title}`, `+$${ach.rewardCash} · +${ach.rewardGems} Gems`, 'amber');
    },
    [progress.claimedAchievements, updateProgress, showToast]
  );

  const handleClaimChallenge = useCallback(
    (ch: DailyChallengeProgress) => {
      if (ch.claimed || ch.current < ch.target) return;
      updateProgress((prev) => {
        const res = applyXp(
          {
            ...prev,
            cash: prev.cash + ch.rewardCash,
            gems: prev.gems + ch.rewardGems,
            dailyChallenges: prev.dailyChallenges.map((item) =>
              item.id === ch.id ? { ...item, claimed: true } : item
            ),
          },
          ch.rewardXp
        );
        return res.next;
      });
      engineRef.current?.grantCash(ch.rewardCash);
      showToast('Challenge Complete', `+$${ch.rewardCash} · +${ch.rewardGems} Gems`);
    },
    [updateProgress, showToast]
  );

  const handleBuyWeaponFromApp = useCallback(
    (id: WeaponId) => {
      const spec = WEAPONS[id];
      if (progress.ownedWeapons[id] || progress.cash < spec.price) {
        showToast('Insufficient Cash', `Need $${spec.price} for ${spec.fullName}.`, 'rose');
        return;
      }
      updateProgress((prev) => ({
        ...prev,
        cash: prev.cash - spec.price,
        ownedWeapons: { ...prev.ownedWeapons, [id]: true },
        reserveAmmo: {
          ...prev.reserveAmmo,
          [id]: Math.max(prev.reserveAmmo[id] ?? 0, spec.startingReserve),
        },
      }));
      engineRef.current?.addOwnedWeapon(id);
      showToast('Weapon Unlocked', `${spec.fullName} added to your inventory.`);
    },
    [progress.ownedWeapons, progress.cash, updateProgress, showToast]
  );

  const handleBuyAmmoFromApp = useCallback(
    (id: WeaponId) => {
      const spec = WEAPONS[id];
      if (!spec.isGun || !progress.ownedWeapons[id] || progress.cash < spec.ammoPackPrice) {
        showToast('Cannot Buy Ammo', `Need $${spec.ammoPackPrice} Cash.`, 'rose');
        return;
      }
      updateProgress((prev) => ({
        ...prev,
        cash: prev.cash - spec.ammoPackPrice,
        reserveAmmo: {
          ...prev.reserveAmmo,
          [id]: (prev.reserveAmmo[id] ?? 0) + spec.ammoPackSize,
        },
      }));
      showToast('Ammo Purchased', `+${spec.ammoPackSize} ${spec.label} rounds.`);
    },
    [progress.ownedWeapons, progress.cash, updateProgress, showToast]
  );

  const handleBuyShopItem = useCallback(
    (item: ShopGearSpec) => {
      if (item.costCash && progress.cash < item.costCash) {
        showToast('Insufficient Cash', `Need $${item.costCash} Cash.`, 'rose');
        return;
      }
      if (item.costGems && progress.gems < item.costGems) {
        showToast('Insufficient Gems', `Need ${item.costGems} Gems.`, 'rose');
        return;
      }
      updateProgress((prev) => {
        const nextReserve = { ...prev.reserveAmmo };
        if (item.id === 'upgrade_ammo_belt') {
          (Object.keys(WEAPONS) as WeaponId[]).forEach((wid) => {
            if (prev.ownedWeapons[wid] && WEAPONS[wid].isGun) {
              nextReserve[wid] = Math.round((nextReserve[wid] ?? 0) * 1.3);
            }
          });
        }
        return {
          ...prev,
          cash: prev.cash - (item.costCash ?? 0) + (item.grantCash ?? 0),
          gems: prev.gems - (item.costGems ?? 0) + (item.grantGems ?? 0),
          reserveAmmo: nextReserve,
          ownedItems:
            item.oneTime && !prev.ownedItems.includes(item.id)
              ? [...prev.ownedItems, item.id]
              : prev.ownedItems,
        };
      });
      if (item.id === 'item_armor_plate' || item.id === 'item_medkit_pro') {
        engineRef.current?.restoreFullVitals();
      }
      if (item.grantCash) {
        engineRef.current?.grantCash(item.grantCash);
      }
      showToast('Purchase Complete', item.title);
    },
    [progress.cash, progress.gems, updateProgress, showToast]
  );

  const handleSignUp = useCallback(
    async (payload: {
      displayName: string;
      username: string;
      email: string;
      password: string;
      avatarId: AvatarStyleId;
    }): Promise<string | null> => {
      const normalized = payload.username.toLowerCase();
      if (normalized.length < 3) return 'Username must be at least 3 characters.';
      if (payload.password.length < 4) return 'Password must be at least 4 characters.';
      if (store.accounts.some((a) => a.username.toLowerCase() === normalized)) {
        return 'That username already exists on this device.';
      }
      const id = `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const passwordHash = await hashPasswordLocal(payload.password, id);
      const account: PlayerAccount = {
        id,
        username: payload.username,
        displayName: payload.displayName || payload.username,
        email: payload.email,
        passwordHash,
        isGuest: false,
        avatarId: payload.avatarId,
        bio: 'San Verano operator',
        createdAt: new Date().toISOString(),
      };
      const initialProgress = { ...guestProgress, onboardingComplete: true };
      setStore((prev) => ({
        ...prev,
        accounts: [account, ...prev.accounts],
        activeAccountId: id,
        progressByAccount: {
          ...prev.progressByAccount,
          [id]: initialProgress,
        },
      }));
      setScreen('home');
      showToast('Profile Created', `Signed in as ${account.displayName}.`);
      return null;
    },
    [store.accounts, guestProgress, showToast]
  );

  const handleSignIn = useCallback(
    async (username: string, password: string): Promise<string | null> => {
      const acc = store.accounts.find((a) => a.username.toLowerCase() === username.toLowerCase());
      if (!acc) return 'No local profile found with that username.';
      const hash = await hashPasswordLocal(password, acc.id);
      if (hash !== acc.passwordHash) return 'Incorrect password for this profile.';
      setStore((prev) => ({ ...prev, activeAccountId: acc.id }));
      setScreen('home');
      showToast('Welcome Back', `Signed in as ${acc.displayName}.`);
      return null;
    },
    [store.accounts, showToast]
  );

  const handleExportBackup = useCallback(() => {
    downloadJson('ropium_save_backup.json', {
      exportedAt: new Date().toISOString(),
      settings,
      store,
      activeProgress: progress,
    });
    showToast('Backup Exported', 'Saved ropium_save_backup.json to your device.');
  }, [settings, store, progress, showToast]);

  const handleImportBackup = useCallback(
    (json: string) => {
      try {
        const parsed = JSON.parse(json) as { store?: LocalStoreState; settings?: RopiumSettings };
        if (!parsed.store || !Array.isArray(parsed.store.accounts)) {
          showToast('Invalid Backup', 'Selected file is not a valid ROPIUM backup.', 'rose');
          return;
        }
        setStore(parsed.store);
        if (parsed.settings) setSettings({ ...DEFAULT_SETTINGS, ...parsed.settings });
        showToast('Backup Restored', 'Local profiles and progress have been loaded.');
      } catch {
        showToast('Import Failed', 'Could not parse the selected JSON file.', 'rose');
      }
    },
    [showToast]
  );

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

  // Desktop keyboard controls (preserved intact)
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
      if (!isPlaying || drawerOpen || victoryInfo || telemetry.wasted) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (inventoryOpen) {
          setInventoryOpen(false);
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
        if (!mapOpen && !gameMenuOpen && !pressed.has(e.code)) {
          e.preventDefault();
          setInventoryOpen((prev) => !prev);
          pressed.add(e.code);
        }
        return;
      }
      if (inventoryOpen || gameMenuOpen) return;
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
      if (isPlaying && !overlayBlocking) e.preventDefault();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!isPlaying || overlayBlocking) return;
      if (e.button === 2) {
        engineRef.current?.unlockAudio();
        inputRef.current.aimHeld = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) inputRef.current.aimHeld = false;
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
  }, [isPlaying, drawerOpen, mapOpen, inventoryOpen, gameMenuOpen, victoryInfo, telemetry.wasted, overlayBlocking]);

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
  const activeBiome = getBiomeAt(telemetry.minimap.heroX, telemetry.minimap.heroZ);
  const biomeLabel =
    activeBiome === 'urban'
      ? 'San Verano'
      : activeBiome === 'beach'
        ? 'Golden Palm Beach'
        : activeBiome === 'countryside'
          ? 'Bay Countryside'
          : activeBiome === 'desert'
            ? 'Redrock Desert'
            : activeBiome === 'mountains'
              ? 'Sierra Peaks'
              : activeBiome === 'island'
                ? 'Outer Island'
                : 'Open Ocean';

  const unreadCount = progress.notifications.filter((n) => !n.read).length;
  const pendingRewardsCount = progress.pendingRewards.filter((r) => !r.claimed).length;

  const shellScreens: AppScreen[] = [
    'home',
    'world',
    'menu',
    'lobby',
    'games',
    'levels',
    'rewards',
    'profile',
    'leaderboard',
    'inventory',
    'shop',
    'achievements',
    'daily',
    'missions',
    'settings',
    'notifications',
    'help',
  ];

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      {/* Live 3D WebGL Metropolis Viewport (always mounted & preserved) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* 1. Splash Screen */}
      {screen === 'splash' && (
        <SplashScreen assetLoad={assetLoad} isDark={isDark} onToggleTheme={toggleTheme} />
      )}

      {/* 2. Welcome / Onboarding Screen */}
      {screen === 'onboarding' && (
        <OnboardingScreen
          onFinish={() => {
            updateProgress((prev) => ({ ...prev, onboardingComplete: true }));
            setScreen(store.accounts.length > 0 || store.activeAccountId ? 'home' : 'auth');
          }}
          onSkip={() => {
            updateProgress((prev) => ({ ...prev, onboardingComplete: true }));
            setScreen('home');
          }}
        />
      )}

      {/* 3. Local Login / Signup / Guest Screen */}
      {screen === 'auth' && (
        <AuthScreen
          accounts={store.accounts}
          onSignIn={handleSignIn}
          onSignUp={handleSignUp}
          onContinueGuest={() => {
            setStore((prev) => ({ ...prev, activeAccountId: null }));
            setScreen('home');
          }}
          onSelectExisting={(accId) => {
            setStore((prev) => ({ ...prev, activeAccountId: accId }));
            setScreen('home');
          }}
          onBack={store.activeAccountId ? () => setScreen('profile') : undefined}
        />
      )}

      {/* 4–20. Full Professional Game App Shell */}
      {shellScreens.includes(screen) && (
        <GameShell
          activeScreen={screen}
          onNavigate={setScreen}
          onPlayNow={() => launchSandbox()}
          account={activeAccount}
          progress={progress}
          unreadCount={unreadCount}
          pendingRewardsCount={pendingRewardsCount}
        >
          {screen === 'home' && (
            <HomeScreen
              account={activeAccount}
              progress={progress}
              onNavigate={setScreen}
              onPlayNow={() => launchSandbox()}
              onLaunchMode={handleLaunchMode}
            />
          )}

          {screen === 'world' && (
            <WorldAtlasScreen
              selectedCharacter={selectedChar}
              onSelectCharacter={selectCharacter}
              onEnterWorld={(spawn) => launchSandbox(spawn)}
            />
          )}

          {screen === 'menu' && (
            <MainMenuScreen
              selectedChar={selectedChar}
              selectedStory={selectedStory}
              onSelectChar={selectCharacter}
              onSelectStory={selectStoryline}
              onPlayNow={() => launchSandbox()}
              onNavigate={setScreen}
            />
          )}

          {screen === 'lobby' && (
            <LobbyScreen
              account={activeAccount}
              progress={progress}
              selectedChar={selectedChar}
              selectedStory={selectedStory}
              onSelectChar={selectCharacter}
              onSelectStory={selectStoryline}
              onDeploy={(zone) => launchSandbox({ x: zone.x, z: zone.z }, selectedStory, 0)}
              onOpenInventory={() => setScreen('inventory')}
            />
          )}

          {screen === 'games' && <GameSelectionScreen onLaunchMode={handleLaunchMode} />}

          {screen === 'levels' && (
            <LevelSelectionScreen
              progress={progress}
              onPlayLevel={handlePlayLevel}
              onUnlockLevel={handleUnlockLevel}
            />
          )}

          {screen === 'rewards' && (
            <RewardsScreen
              rewards={progress.pendingRewards}
              onClaim={handleClaimReward}
              onClaimAll={handleClaimAllRewards}
            />
          )}

          {screen === 'daily' && (
            <DailyRewardsScreen progress={progress} onClaimToday={handleClaimDaily} />
          )}

          {screen === 'achievements' && (
            <AchievementsScreen
              progress={progress}
              onClaimAchievement={handleClaimAchievement}
            />
          )}

          {screen === 'missions' && (
            <MissionsScreen
              progress={progress}
              onClaimChallenge={handleClaimChallenge}
              onLaunchStory={(storyId, stageIdx) => {
                const lv = ALL_LEVELS.find(
                  (l) => l.storylineId === storyId && l.stageIndex === stageIdx
                );
                launchSandbox(lv?.target, storyId, stageIdx);
              }}
            />
          )}

          {screen === 'leaderboard' && (
            <LeaderboardScreen
              accounts={store.accounts}
              progressByAccount={store.progressByAccount}
              currentAccountId={store.activeAccountId}
              runs={store.leaderboardRuns}
              onCreateAccount={() => setScreen('auth')}
            />
          )}

          {screen === 'inventory' && (
            <InventoryScreen
              progress={progress}
              activeWeapon={telemetry.activeWeapon}
              onEquipWeapon={(id) => {
                engineRef.current?.setWeapon(id);
                showToast('Weapon Equipped', WEAPONS[id].fullName);
              }}
              onBuyAmmo={handleBuyAmmoFromApp}
              onGoShop={() => setScreen('shop')}
            />
          )}

          {screen === 'shop' && (
            <ShopScreen
              progress={progress}
              onBuyWeapon={handleBuyWeaponFromApp}
              onBuyAmmo={handleBuyAmmoFromApp}
              onBuyShopItem={handleBuyShopItem}
            />
          )}

          {screen === 'profile' && (
            <ProfileScreen
              account={activeAccount}
              progress={progress}
              onUpdateProfile={({ displayName, bio, avatarId }) => {
                if (!store.activeAccountId) {
                  showToast('Guest Profile', 'Create a local account to customize profile details.', 'amber');
                  return;
                }
                setStore((prev) => ({
                  ...prev,
                  accounts: prev.accounts.map((a) =>
                    a.id === prev.activeAccountId ? { ...a, displayName, bio, avatarId } : a
                  ),
                }));
                showToast('Profile Updated', `Saved changes for ${displayName}.`);
              }}
              onSaveProgress={() => {
                saveLocalStore(store);
                showToast('Progress Saved', 'Saved locally to this browser.');
              }}
              onExportBackup={handleExportBackup}
              onSwitchAccount={() => setScreen('auth')}
              onSignOut={() => {
                setStore((prev) => ({ ...prev, activeAccountId: null }));
                setScreen('auth');
              }}
              onResetProgress={() => {
                updateProgress(() => ({ ...createDefaultProgress(), onboardingComplete: true }));
                showToast('Progress Reset', 'Active profile progress has been reset.', 'amber');
              }}
            />
          )}

          {screen === 'settings' && (
            <SettingsScreen
              settings={settings}
              onChange={setSettings}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              onSaveNow={() => {
                saveLocalStore(store);
                showToast('Settings Saved', 'All preferences saved locally.');
              }}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetAll={() => {
                const empty = createEmptyStore();
                setStore(empty);
                setGuestProgress(createDefaultProgress());
                setSettings({ ...DEFAULT_SETTINGS });
                saveLocalStore(empty);
                setScreen('onboarding');
                showToast('Local Data Cleared', 'Restarted with a fresh local state.', 'amber');
              }}
            />
          )}

          {screen === 'notifications' && (
            <NotificationsScreen
              notifications={progress.notifications}
              onMarkAllRead={() => {
                updateProgress((prev) => ({
                  ...prev,
                  notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                }));
              }}
              onClearAll={() => {
                updateProgress((prev) => ({ ...prev, notifications: [] }));
              }}
            />
          )}

          {screen === 'help' && (
            <HelpSupportScreen
              onExportDiagnostics={() => {
                downloadJson('ropium_diagnostics.json', {
                  timestamp: new Date().toISOString(),
                  userAgent: navigator.userAgent,
                  screen: `${window.innerWidth}x${window.innerHeight}`,
                  graphicsQuality: settings.graphicsQuality,
                  worldChunks: `${telemetry.streamedChunks}/${telemetry.totalChunks}`,
                  originRebases: telemetry.originRebases,
                  level: progress.level,
                  missionsCompleted: progress.missionsCompleted,
                });
                showToast('Diagnostics Exported', 'Downloaded ropium_diagnostics.json.');
              }}
            />
          )}
        </GameShell>
      )}

      {/* Gameplay Screen Overlays (preserved verbatim) */}
      {isPlaying && telemetry.damageFlash > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 border-[10px] border-rose-500/70"
          style={{ opacity: Math.min(1, telemetry.damageFlash * 2.5) }}
        />
      )}

      {isPlaying &&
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

      {isPlaying && !overlayBlocking && (() => {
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

                <div
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: reticleColor,
                    boxShadow: '0 0 3px rgba(0,0,0,0.95)',
                  }}
                />

                {telemetry.aimTargetKind === 'headshot' && (
                  <div className="absolute h-4 w-4 rounded-full border border-amber-300/90" />
                )}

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

            {(telemetry.hitMarker || telemetry.headshotMarker) && (
              <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
                <span
                  className={`font-black leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] ${
                    telemetry.headshotMarker ? 'text-xl text-amber-400' : 'text-base text-rose-400'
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

      {/* In-Game Top HUD */}
      {isPlaying && (
        <header className="pointer-events-none fixed left-0 right-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-3 sm:px-5 sm:pt-3">
          <div
            className={`pointer-events-auto flex w-[235px] flex-col gap-1.5 rounded-xl border px-3 py-2 font-mono shadow-lg sm:w-[270px] ${
              isDark
                ? 'border-emerald-500/35 bg-[#060b14]/90 text-slate-100'
                : 'border-emerald-700/35 bg-white/95 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <div className="flex items-center gap-1.5 truncate">
                <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>
                  {activeCharProfile.name}
                </span>
                <span className="opacity-50">·</span>
                <span>Lv.{progress.level}</span>
              </div>
              <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                ${telemetry.cash.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <div className="mb-0.5 flex justify-between text-[9px] font-bold opacity-80">
                  <span>HP</span>
                  <span className="font-mono-tabular">{telemetry.health}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                  <div
                    style={{ width: `${hpPct}%` }}
                    className={`h-full transition-all ${hpPct < 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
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

            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span
                className={`truncate font-semibold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}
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

          <div
            className={`hidden items-center gap-3 rounded-xl border px-3.5 py-1.5 text-xs font-mono-tabular lg:flex ${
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
            <span className={isDark ? 'font-semibold text-emerald-300' : 'font-semibold text-emerald-700'}>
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

          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInventoryOpen(true)}
              aria-label="Open inventory and armory"
              title="Armory & Inventory (I / Tab)"
              className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/45 bg-slate-950/92 px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-950/80 cursor-pointer"
            >
              <Backpack className="h-4 w-4" />
              <span className="hidden sm:inline">Armory</span>
            </button>
            <button
              type="button"
              onClick={() => openGameMenu('menu')}
              aria-label="Open pause menu"
              title="Pause & Game Menu (Esc)"
              className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/92 px-3 text-xs font-bold text-slate-100 transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            <button
              type="button"
              onClick={() => setScreen('settings')}
              aria-label="Open settings"
              title="Settings"
              className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800 sm:flex cursor-pointer"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800 sm:flex cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={resetHero}
              aria-label="Reset hero to central plaza"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={settings.soundEnabled ? 'Mute audio' : 'Unmute audio'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
            >
              {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <Code2 className="h-4 w-4" />
              <span className="hidden sm:inline">Bevy + CI/CD</span>
            </button>
          </div>
        </header>
      )}

      {isPlaying && telemetry.bannerText && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-lg border border-emerald-400/70 bg-slate-950/92 px-5 py-2 font-mono text-xs font-bold tracking-wider text-emerald-300 shadow-xl sm:text-sm">
          {telemetry.bannerText}
        </div>
      )}

      {/* Game Over Screen */}
      {isPlaying && telemetry.wasted && (
        <GameOverScreen
          kills={telemetry.kills}
          cash={telemetry.cash}
          cores={telemetry.coresCollected}
          level={progress.level}
          onRetry={() => {
            engineRef.current?.restoreFullVitals();
            resetHero();
          }}
          onNavigate={(dest) => {
            engineRef.current?.restoreFullVitals();
            setScreen(dest);
          }}
        />
      )}

      {/* Victory Screen */}
      {isPlaying && victoryInfo && (
        <VictoryScreen
          {...victoryInfo}
          onContinue={() => setVictoryInfo(null)}
          onOpenRewards={() => {
            setVictoryInfo(null);
            setScreen('rewards');
          }}
          onHome={() => {
            setVictoryInfo(null);
            setScreen('home');
          }}
        />
      )}

      {isPlaying && !drawerOpen && !inventoryOpen && !gameMenuOpen && !victoryInfo && (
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

      {isPlaying && !overlayBlocking && !telemetry.activeVehicle && (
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
                className={`flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 transition-colors cursor-pointer ${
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

      {isPlaying && !overlayBlocking && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-slate-950/80 px-3.5 py-1.5 font-mono text-[11px] text-slate-300 xl:block">
          WASD move/drive · J fire · RMB/Q aim · 1-7 weapon · I/Tab armory · C character · R reload · E rope · V vehicle · M map · Esc pause
        </div>
      )}

      {isPlaying && !overlayBlocking && (
        <TouchControls
          inputRef={inputRef}
          ropeActive={telemetry.ropeActive}
          hasGrappleTarget={telemetry.hasGrappleTarget}
          activeVehicle={telemetry.activeVehicle}
          nearbyVehicle={telemetry.nearbyVehicle}
          drivingMode={settings.drivingMode}
          activeWeapon={telemetry.activeWeapon}
          ammo={telemetry.ammo}
          reserveAmmo={telemetry.reserveAmmo[telemetry.activeWeapon] ?? 0}
          maxAmmo={telemetry.maxAmmo}
          reloading={telemetry.reloading}
          aimActive={telemetry.aimActive}
          isSwimming={telemetry.isSwimming}
          onCycleWeapon={cycleWeapon}
          onReload={triggerReload}
          onUserInteract={handleUserInteract}
        />
      )}

      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Paused</h2>
            <p className="text-sm text-slate-400">
              WebGL context was interrupted by the browser. Tap reload or wait a moment for restoration.
            </p>
          </div>
        </div>
      )}

      <InventoryModal
        open={isPlaying && inventoryOpen}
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
        open={isPlaying && gameMenuOpen}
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
          setScreen('settings');
        }}
        onTeleport={(x, z) => engineRef.current?.teleportTo(x, z)}
        onRespawn={() => {
          setGameMenuOpen(false);
          resetHero();
        }}
        onExitToMenu={() => {
          setGameMenuOpen(false);
          setInventoryOpen(false);
          setMapOpen(false);
          setScreen('home');
        }}
        onClose={() => setGameMenuOpen(false)}
      />

      <BevyDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
