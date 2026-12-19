import React, { useState } from 'react';
import {
  Award,
  Backpack,
  Bell,
  Calendar,
  Compass,
  Flag,
  Gamepad2,
  Gift,
  HelpCircle,
  Map as MapIcon,
  MapPin,
  Settings,
  ShoppingBag,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import {
  CHARACTERS,
  getCharacterProfile,
  STORYLINES,
  WEAPON_ORDER,
  WEAPONS,
  type CharacterId,
  type StorylineId,
} from '../../game/gameConfig';
import {
  ALL_LEVELS,
  DROP_ZONES,
  GAME_ART,
  GAME_MODES,
  getLevelUnlocked,
  todayIsoDate,
  xpForLevel,
  type AppScreen,
  type GameModeSpec,
  type LevelSpec,
  type PlayerAccount,
  type PlayerProgress,
} from '../../game/playerStore';
import { LevelCard, PlayNowButton, ProgressBar, SafeImage } from '../GameUI';

export function HomeScreen({
  account,
  progress,
  onNavigate,
  onPlayNow,
  onLaunchMode,
}: {
  account: PlayerAccount | null;
  progress: PlayerProgress;
  onNavigate: (screen: AppScreen) => void;
  onPlayNow: () => void;
  onLaunchMode: (mode: GameModeSpec) => void;
}) {
  const dailyReady = progress.lastDailyClaimDate !== todayIsoDate();
  const pendingCount = progress.pendingRewards.filter((r) => !r.claimed).length;
  const activeChar = getCharacterProfile(progress.activeCharacter);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative min-h-[260px] sm:min-h-[310px]">
          <SafeImage
            src={GAME_ART.heroCity}
            alt="San Verano open-world skyline"
            className="absolute inset-0 h-full w-full object-cover"
            fallbackLabel="San Verano"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/20" />
          <div className="relative z-10 flex min-h-[260px] flex-col justify-end gap-4 p-6 sm:min-h-[310px] sm:p-8">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-medium text-emerald-300">
                Welcome back, {account?.displayName ?? 'Operator'} · {activeChar.name}
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                Build a world of your own
              </h1>
              <p className="text-sm text-slate-200">
                A 24 km world blueprint spanning the city, desert, alpine ranges, open water, and island chains. Explore first, then make it yours.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <PlayNowButton label="Play Now" onClick={onPlayNow} size="lg" />
              <button
                type="button"
                onClick={() => onNavigate('world')}
                className="h-12 rounded-xl border border-cyan-300/50 bg-cyan-400/15 px-5 text-sm font-semibold text-cyan-100 hover:bg-cyan-400/25 cursor-pointer whitespace-nowrap"
              >
                World Atlas &amp; Explorer
              </button>
              <button
                type="button"
                onClick={() => onNavigate('lobby')}
                className="h-12 rounded-xl border border-white/30 bg-slate-950/60 px-5 text-sm font-semibold text-white hover:bg-slate-900 cursor-pointer whitespace-nowrap"
              >
                Open Lobby
              </button>
              <button
                type="button"
                onClick={() => onNavigate('levels')}
                className="h-12 rounded-xl border border-white/25 bg-slate-950/40 px-5 text-sm font-medium text-slate-100 hover:bg-slate-900 cursor-pointer whitespace-nowrap"
              >
                Select Level
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Player Status Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Operator Level</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
              {progress.level}
            </span>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {progress.xp} / {xpForLevel(progress.level)} XP
            </span>
          </div>
          <div className="mt-2">
            <ProgressBar value={progress.xp} max={xpForLevel(progress.level)} height="xs" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('daily')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-400/60 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Daily Login Streak</span>
            <Calendar className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {progress.dailyStreak} days
          </div>
          <div className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {dailyReady ? 'Day reward ready to claim' : 'Claimed for today'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('rewards')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-emerald-400/60 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rewards Vault</span>
            <Gift className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {pendingCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {pendingCount > 0 ? 'Unclaimed chests waiting' : 'All rewards claimed'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('missions')}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-cyan-400/60 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Stages Cleared</span>
            <Flag className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-1 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
            {progress.completedLevels.length} / {ALL_LEVELS.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {progress.kills} KOs · {progress.coresCollected} Cores
          </div>
        </button>
      </section>

      {/* Featured Modes */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Featured Modes</h2>
          <button
            type="button"
            onClick={() => onNavigate('games')}
            className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
          >
            View all modes
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {GAME_MODES.slice(0, 3).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onLaunchMode(mode)}
              className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-colors hover:border-emerald-500/60 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
            >
              <div className="relative h-40 overflow-hidden">
                <SafeImage
                  src={mode.image}
                  alt={mode.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  fallbackLabel={mode.title}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <span className="absolute bottom-2.5 left-3 text-xs font-medium text-white">
                  {mode.subtitle} · {mode.difficulty}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {mode.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                    {mode.description}
                  </p>
                </div>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Launch · +{mode.xpBonus} XP
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Active Daily Challenges Preview */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Daily Challenges</h2>
          <button
            type="button"
            onClick={() => onNavigate('missions')}
            className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
          >
            All missions
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {progress.dailyChallenges.slice(0, 3).map((ch) => (
            <div
              key={ch.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {ch.title}
                </span>
                <span className="font-mono-tabular text-xs text-emerald-700 dark:text-emerald-400">
                  ${ch.rewardCash}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{ch.description}</p>
              <div className="mt-3">
                <ProgressBar value={ch.current} max={ch.target} height="xs" label="Progress" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const MENU_DIRECTORY: {
  id: AppScreen;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'world', label: 'World Atlas', desc: 'Explore regions and choose an entry point', icon: MapIcon },
  { id: 'lobby', label: 'Game Lobby', desc: 'Pick operative, drop zone & loadout', icon: Users },
  { id: 'games', label: 'Game Modes', desc: 'Campaign, Sandbox, Naval & Desert', icon: Gamepad2 },
  { id: 'levels', label: 'Level Select', desc: '9 storyline stages with star ratings', icon: Flag },
  { id: 'missions', label: 'Missions', desc: 'Story arcs & daily challenges', icon: Compass },
  { id: 'inventory', label: 'Inventory', desc: 'Weapons, ammo & unlocked gear', icon: Backpack },
  { id: 'shop', label: 'In-Game Shop', desc: 'Buy weapons, ammo, armor & gems', icon: ShoppingBag },
  { id: 'rewards', label: 'Rewards', desc: 'Claim pending chests & bonuses', icon: Gift },
  { id: 'daily', label: 'Daily Rewards', desc: '7-day login streak calendar', icon: Calendar },
  { id: 'achievements', label: 'Achievements', desc: '14 badges & milestone payouts', icon: Award },
  { id: 'leaderboard', label: 'Leaderboard', desc: 'Local device rankings & records', icon: Trophy },
  { id: 'profile', label: 'Player Profile', desc: 'Avatar, stats & account switch', icon: User },
  { id: 'notifications', label: 'Notifications', desc: 'Reward alerts & event log', icon: Bell },
  { id: 'settings', label: 'Settings', desc: 'Audio, graphics, controls & saves', icon: Settings },
  { id: 'help', label: 'Help & Support', desc: 'Controls guide, FAQ & diagnostics', icon: HelpCircle },
];

export function MainMenuScreen({
  selectedChar,
  selectedStory,
  onSelectChar,
  onSelectStory,
  onPlayNow,
  onNavigate,
}: {
  selectedChar: CharacterId;
  selectedStory: StorylineId;
  onSelectChar: (id: CharacterId) => void;
  onSelectStory: (id: StorylineId) => void;
  onPlayNow: () => void;
  onNavigate: (screen: AppScreen) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Main Menu
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure your operative and jump directly into any screen or mission.
          </p>
        </div>
        <PlayNowButton label="Start Game" onClick={onPlayNow} size="lg" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Active Operative</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {CHARACTERS.map((char) => {
              const active = selectedChar === char.id;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => onSelectChar(char.id)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {char.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {char.codename}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {char.perk}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Active Storyline</h2>
          <div className="mt-3 space-y-2">
            {STORYLINES.map((story) => {
              const active = selectedStory === story.id;
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onSelectStory(story.id)}
                  className={`flex w-full flex-col items-start rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {story.title}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {story.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">All Sections</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MENU_DIRECTORY.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-emerald-500/60 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-emerald-400">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function LobbyScreen({
  account,
  progress,
  selectedChar,
  selectedStory,
  onSelectChar,
  onSelectStory,
  onDeploy,
  onOpenInventory,
}: {
  account: PlayerAccount | null;
  progress: PlayerProgress;
  selectedChar: CharacterId;
  selectedStory: StorylineId;
  onSelectChar: (id: CharacterId) => void;
  onSelectStory: (id: StorylineId) => void;
  onDeploy: (zone: { x: number; z: number; label: string }) => void;
  onOpenInventory: () => void;
}) {
  const [zoneId, setZoneId] = useState(DROP_ZONES[0].id);
  const selectedZone = DROP_ZONES.find((z) => z.id === zoneId) ?? DROP_ZONES[0];
  const ownedList = WEAPON_ORDER.filter((id) => progress.ownedWeapons[id]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Game Lobby
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stage your operative, starting region, and active weapon kit before dropping in.
          </p>
        </div>
        <PlayNowButton
          label={`Deploy to ${selectedZone.label}`}
          onClick={() => onDeploy(selectedZone)}
          size="lg"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Squad / Local Slot Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Session Mode</h2>
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
            Solo Local Session · Online multiplayer is disabled while running in local-only mode.
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Slot 1</div>
            <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/5 px-3 py-2.5">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {account?.displayName ?? 'Guest Player'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {getCharacterProfile(selectedChar).name} · Level {progress.level}
                </div>
              </div>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Ready
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Equipped Arsenal ({ownedList.length})
              </span>
              <button
                type="button"
                onClick={onOpenInventory}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
              >
                Manage
              </button>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
              {ownedList.map((id) => (
                <span key={id}>{WEAPONS[id].label}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Operative & Storyline */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Operative</h2>
          <div className="grid grid-cols-2 gap-2">
            {CHARACTERS.map((char) => (
              <button
                key={char.id}
                type="button"
                onClick={() => onSelectChar(char.id)}
                className={`rounded-lg border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                  selectedChar === char.id
                    ? 'border-emerald-500 bg-emerald-500/10 font-semibold text-slate-900 dark:text-white'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <div>{char.name}</div>
                <div className="mt-0.5 text-[11px] font-normal opacity-75">{char.codename}</div>
              </button>
            ))}
          </div>

          <div className="pt-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Story Arc</h3>
            <div className="mt-2 space-y-1.5">
              {STORYLINES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectStory(st.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs cursor-pointer ${
                    selectedStory === st.id
                      ? 'border-amber-500 bg-amber-500/10 font-semibold text-slate-900 dark:text-white'
                      : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                  }`}
                >
                  <span>{st.title}</span>
                  <span className="opacity-70">3 Stages</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Starting Drop Zone */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Drop Zone</h2>
          <div className="space-y-2">
            {DROP_ZONES.map((z) => {
              const active = z.id === zoneId;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setZoneId(z.id)}
                  className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {z.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {z.region} · {z.note}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function GameSelectionScreen({
  onLaunchMode,
}: {
  onLaunchMode: (mode: GameModeSpec) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
          Select Game Mode
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Every mode launches straight into the 24 km world with tailored starting coordinates and objectives.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {GAME_MODES.map((mode) => (
          <div
            key={mode.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="relative h-44">
              <SafeImage
                src={mode.image}
                alt={mode.title}
                className="h-full w-full object-cover"
                fallbackLabel={mode.title}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <div className="absolute bottom-3 left-4 text-xs font-medium text-white">
                {mode.subtitle} · {mode.difficulty}
              </div>
            </div>
            <div className="flex flex-1 flex-col justify-between gap-4 p-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {mode.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {mode.description}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                  ${mode.cashBonus} · {mode.xpBonus} XP
                </span>
                <PlayNowButton label="Launch" onClick={() => onLaunchMode(mode)} size="sm" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LevelSelectionScreen({
  progress,
  onPlayLevel,
  onUnlockLevel,
}: {
  progress: PlayerProgress;
  onPlayLevel: (level: LevelSpec) => void;
  onUnlockLevel: (level: LevelSpec) => void;
}) {
  const [filterStory, setFilterStory] = useState<'all' | StorylineId>('all');
  const visible =
    filterStory === 'all'
      ? ALL_LEVELS
      : ALL_LEVELS.filter((l) => l.storylineId === filterStory);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Level Selection
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Progress through 9 stages across 3 storylines. Clear a stage or spend Gems to unlock the next.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'shadow_protocol', label: 'Bank Heist' },
              { id: 'street_king', label: 'Street King' },
              { id: 'city_guardian', label: 'Guardian' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStory(tab.id)}
              className={`h-8 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filterStory === tab.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((level) => {
          const unlocked = getLevelUnlocked(level, progress);
          const completed = progress.completedLevels.includes(level.id);
          const stars = progress.levelStars[level.id] ?? 0;
          return (
            <LevelCard
              key={level.id}
              number={level.number}
              title={level.title}
              district={level.district}
              objective={level.objective}
              stars={stars}
              unlocked={unlocked}
              completed={completed}
              rewardCash={level.rewardCash}
              rewardGems={level.rewardGems}
              unlockCostGems={level.unlockCostGems}
              canAffordUnlock={progress.gems >= level.unlockCostGems}
              onPlay={() => onPlayLevel(level)}
              onUnlock={() => onUnlockLevel(level)}
            />
          );
        })}
      </div>
    </div>
  );
}
