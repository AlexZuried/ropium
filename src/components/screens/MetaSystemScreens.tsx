import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  LogOut,
  Maximize2,
  Minimize2,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { GraphicsQuality, RopiumSettings } from '../../game/gameConfig';
import {
  AVATAR_OPTIONS,
  xpForLevel,
  type AppNotification,
  type AvatarStyleId,
  type PlayerAccount,
  type PlayerProgress,
} from '../../game/playerStore';
import { ConfirmDialog, EmptyState, ProfileAvatar, ProgressBar } from '../GameUI';

export function ProfileScreen({
  account,
  progress,
  onUpdateProfile,
  onSaveProgress,
  onExportBackup,
  onSwitchAccount,
  onSignOut,
  onResetProgress,
}: {
  account: PlayerAccount | null;
  progress: PlayerProgress;
  onUpdateProfile: (updates: { displayName: string; bio: string; avatarId: AvatarStyleId }) => void;
  onSaveProgress: () => void;
  onExportBackup: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  onResetProgress: () => void;
}) {
  const [displayName, setDisplayName] = useState(account?.displayName ?? 'Guest Player');
  const [bio, setBio] = useState(account?.bio ?? '');
  const [avatarId, setAvatarId] = useState<AvatarStyleId>(account?.avatarId ?? 'visor');
  const [confirmReset, setConfirmReset] = useState(false);

  const playMinutes = Math.floor(progress.totalPlaySeconds / 60);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Player Profile
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Last saved {new Date(progress.lastSavedAt).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveProgress}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Progress</span>
          </button>
          <button
            type="button"
            onClick={onSwitchAccount}
            className="h-10 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Switch Account
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Identity Editor */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-4">
            <ProfileAvatar avatarId={avatarId} name={displayName} size="xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-lg font-bold text-slate-900 dark:text-white truncate">
                {displayName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                @{account?.username ?? 'guest'} · Level {progress.level}
              </div>
              <ProgressBar
                value={progress.xp}
                max={xpForLevel(progress.level)}
                height="sm"
                label="Experience"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Bio / Tagline
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Open-world explorer"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Profile Avatar
            </span>
            <div className="flex flex-wrap gap-2">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarId(opt.id)}
                  className={`rounded-full p-0.5 cursor-pointer ${
                    avatarId === opt.id ? 'ring-2 ring-emerald-500' : 'opacity-70 hover:opacity-100'
                  }`}
                  title={opt.label}
                >
                  <ProfileAvatar avatarId={opt.id} size="md" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() =>
                onUpdateProfile({
                  displayName: displayName.trim() || 'Operator',
                  bio: bio.trim(),
                  avatarId,
                })
              }
              className="h-10 rounded-lg bg-emerald-500 px-5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Update Profile
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Save</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>

        {/* Lifetime Stats */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Lifetime Stats</h2>
          <div className="space-y-2.5 text-sm font-mono-tabular">
            {[
              ['Cash', `$${progress.cash.toLocaleString()}`],
              ['Gems', progress.gems.toLocaleString()],
              ['Eliminations', progress.kills.toLocaleString()],
              ['Energy Cores', progress.coresCollected.toLocaleString()],
              ['Missions Cleared', progress.missionsCompleted.toLocaleString()],
              ['Best Speed', `${progress.bestSpeed.toFixed(1)} m/s`],
              ['Peak Altitude', `${Math.round(progress.bestAltitude)} m`],
              ['Biomes Visited', `${progress.visitedBiomes.length} / 7`],
              ['Playtime', `${playMinutes} min`],
            ].map(([label, val]) => (
              <div
                key={label}
                className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs last:border-0 dark:border-slate-800"
              >
                <span className="font-sans text-slate-500 dark:text-slate-400">{label}</span>
                <span className="font-semibold text-slate-900 dark:text-white">{val}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Reset Profile Progress</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset profile progress?"
        message="This resets XP, cash, gems, missions, and achievements for the active local profile. Export a backup first if you want to keep it."
        confirmLabel="Reset Progress"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          onResetProgress();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}

export function SettingsScreen({
  settings,
  onChange,
  isFullscreen,
  onToggleFullscreen,
  onSaveNow,
  onExportBackup,
  onImportBackup,
  onResetAll,
}: {
  settings: RopiumSettings;
  onChange: (next: RopiumSettings) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSaveNow: () => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => void;
  onResetAll: () => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const qualities: { id: GraphicsQuality; label: string; desc: string }[] = [
    { id: 'performance', label: 'Performance', desc: '1x scale, shadows off' },
    { id: 'balanced', label: 'Balanced', desc: 'Up to 1.5x scale' },
    { id: 'high', label: 'High', desc: 'Up to 2x crisp shadows' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Audio, graphics quality, controls, theme, and local save management.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Display &amp; Controls
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Theme</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Dark slate or daylight mode
              </div>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onChange({ ...settings, theme: t })}
                  className={`h-8 rounded-md px-3 text-xs font-semibold capitalize cursor-pointer ${
                    settings.theme === t
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Driving Layout
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Touch pedals or virtual thumbstick
              </div>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
              {(
                [
                  { id: 'pedals', label: 'Pedals' },
                  { id: 'joystick', label: 'Joystick' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ ...settings, drivingMode: m.id })}
                  className={`h-8 rounded-md px-3 text-xs font-semibold cursor-pointer ${
                    settings.drivingMode === m.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm font-medium text-slate-900 dark:text-white">
              <span>Look Sensitivity</span>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                {settings.sensitivity.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={settings.sensitivity}
              onChange={(e) => onChange({ ...settings, sensitivity: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Aim Assist</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Helps target lock on mobile touchscreens
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...settings, aimAssist: !settings.aimAssist })}
              className={`h-9 rounded-lg px-4 text-xs font-semibold cursor-pointer ${
                settings.aimAssist
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {settings.aimAssist ? 'On' : 'Off'}
            </button>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Audio &amp; Graphics
          </h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm font-medium text-slate-900 dark:text-white">
              <span>Sound Effects</span>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                {settings.soundEnabled ? `${Math.round(settings.volume * 100)}%` : 'Muted'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
                className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {settings.soundEnabled ? 'Mute' : 'Unmute'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) =>
                  onChange({ ...settings, soundEnabled: true, volume: Number(e.target.value) })
                }
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm font-medium text-slate-900 dark:text-white">
              <span>Ambient Music</span>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                {settings.musicEnabled ? `${Math.round(settings.musicVolume * 100)}%` : 'Off'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onChange({ ...settings, musicEnabled: !settings.musicEnabled })}
                className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {settings.musicEnabled ? 'Mute' : 'Enable'}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) =>
                  onChange({ ...settings, musicEnabled: true, musicVolume: Number(e.target.value) })
                }
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Graphics Quality
            </div>
            <div className="grid grid-cols-3 gap-2">
              {qualities.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onChange({ ...settings, graphicsQuality: q.id })}
                  className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    settings.graphicsQuality === q.id
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {q.label}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">{q.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Save &amp; Backup
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onSaveNow}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Now</span>
              </button>
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-rose-500/40 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Reset All</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset all saved data?"
        message="This clears local accounts, settings, and progress saved in this browser. This cannot be undone."
        confirmLabel="Erase Local Data"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          onResetAll();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}

export function NotificationsScreen({
  notifications,
  onMarkAllRead,
  onClearAll,
}: {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onClearAll: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'reward' | 'achievement' | 'system'>('all');
  const visible =
    filter === 'all' ? notifications : notifications.filter((n) => n.category === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reward alerts, level-up messages, achievement unlocks, and save confirmations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="h-10 rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Mark All Read
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="h-10 rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Clear All
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit dark:bg-slate-900">
        {(['all', 'reward', 'achievement', 'system'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`h-8 rounded-md px-3 text-xs font-medium capitalize cursor-pointer ${
              filter === tab
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No notifications"
          description="You are all caught up. New rewards and mission alerts will appear here."
        />
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {visible.map((note) => (
            <div
              key={note.id}
              className={`flex items-start justify-between gap-4 p-4 ${
                note.read ? 'opacity-75' : 'bg-emerald-500/[0.04]'
              }`}
            >
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {note.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{note.message}</p>
                <div className="pt-1 text-[11px] text-slate-400 dark:text-slate-500">
                  {note.category} · {new Date(note.timestamp).toLocaleString()}
                </div>
              </div>
              {!note.read && (
                <span className="shrink-0 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  New
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const FAQS = [
  {
    q: 'Where is my game progress saved?',
    a: 'All accounts, XP, cash, gems, unlocked weapons, daily streaks, and leaderboard rankings are stored locally in your browser. You can export a JSON backup anytime from Profile or Settings.',
  },
  {
    q: 'Can I sail boats or fly planes?',
    a: 'In the web preview you can board and sail yachts/boats near Pacific Marina and fly the Police Maverick helicopter from helipads. The large cargo ship at Port Verano and the wide-body airliners at SVIA Airport are static landmarks right now.',
  },
  {
    q: 'Why is multiplayer disabled?',
    a: 'Cloud services are turned off in this build. You can still create multiple local profiles on one device to compare progress on the Local Leaderboard.',
  },
  {
    q: 'How can I improve performance on mobile?',
    a: 'Open Settings and switch Graphics Quality to Performance. That lowers internal pixel scaling and turns off real-time shadow casting for smoother frame rates.',
  },
];

export function HelpSupportScreen({
  onExportDiagnostics,
}: {
  onExportDiagnostics: () => void;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Help &amp; Support
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Controls reference, common questions, and local diagnostic export.
          </p>
        </div>
        <button
          type="button"
          onClick={onExportDiagnostics}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download Diagnostics</span>
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Desktop Controls
          </h2>
          <div className="space-y-2 text-xs">
            {[
              ['WASD / Arrows', 'Move, drive cars, sail boats'],
              ['J / Left Click', 'Fire equipped weapon'],
              ['Q / Right Click', 'Aim down sights / Sniper scope'],
              ['E', 'Grapple rope attach / swing'],
              ['Shift', 'Reel rope inward'],
              ['Space / F', 'Jump / Slam (or Helicopter Ascend / Descend)'],
              ['V', 'Enter or exit vehicle / boat / helicopter'],
              ['1–7 / R', 'Switch weapons / Reload'],
              ['M / I / Esc', 'World Atlas / Inventory / Pause Menu'],
            ].map(([key, action]) => (
              <div
                key={key}
                className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 dark:border-slate-800"
              >
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {key}
                </span>
                <span className="text-slate-600 dark:text-slate-400">{action}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {FAQS.map((item, idx) => {
              const open = openIdx === idx;
              return (
                <div key={item.q} className="py-3">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(open ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
