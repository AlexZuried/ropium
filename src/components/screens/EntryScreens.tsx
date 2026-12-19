import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  Compass,
  Crosshair,
  Moon,
  RotateCcw,
  Shield,
  Star,
  Sun,
  Trophy,
  UserPlus,
} from 'lucide-react';
import type { AssetLoadProgress } from '../../game/glbLoader';
import {
  AVATAR_OPTIONS,
  GAME_ART,
  type AppScreen,
  type AvatarStyleId,
  type PlayerAccount,
} from '../../game/playerStore';
import { PlayNowButton, ProfileAvatar, ProgressBar, SafeImage } from '../GameUI';

export function SplashScreen({
  assetLoad,
  isDark,
  onToggleTheme,
}: {
  assetLoad: AssetLoadProgress;
  isDark: boolean;
  onToggleTheme: () => void;
}) {
  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 transition-colors ${
        isDark ? 'bg-[#060a12] text-slate-100' : 'bg-[#f3f6f4] text-slate-900'
      }`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
        <SafeImage
          src={GAME_ART.heroCity}
          alt="San Verano coastal skyline"
          className="h-full w-full object-cover"
          fallbackLabel=""
        />
        <div
          className={`absolute inset-0 ${
            isDark
              ? 'bg-gradient-to-t from-[#060a12] via-[#060a12]/80 to-[#060a12]/60'
              : 'bg-gradient-to-t from-[#f3f6f4] via-[#f3f6f4]/80 to-[#f3f6f4]/60'
          }`}
        />
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Toggle theme"
        className="absolute right-5 top-5 z-10 flex h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white/90 px-3.5 text-xs font-medium text-slate-800 hover:bg-white dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100 cursor-pointer"
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        <span>{isDark ? 'Light' : 'Dark'}</span>
      </button>

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 shadow-2xl dark:border-slate-800 dark:bg-[#0b1220]/95">
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          Open-World Action Sandbox
        </p>
        <h1 className="mt-2 font-display text-5xl font-bold tracking-[0.14em] text-slate-900 dark:text-white">
          ROPIUM
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          24 km coastal metropolis, Mojave desert, Sierra peaks, and outer islands.
        </p>

        <div className="mt-7 space-y-2">
          <ProgressBar
            value={assetLoad.percent}
            max={100}
            tone="emerald"
            height="sm"
            label={assetLoad.stage.replace(/^[A-Z]+\s*\/\/\s*/, '')}
          />
          <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            <span>Streaming world assets</span>
            <span>
              {assetLoad.loaded} / {assetLoad.total}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const ONBOARDING_STEPS = [
  {
    icon: Compass,
    title: 'Explore a 24 km Open World',
    description:
      'Roam San Verano downtown, sail yachts out of Pacific Marina, cross Dustwater Junction in the Mojave Desert, and climb Pinecrest Summit.',
    image: GAME_ART.heroCity,
  },
  {
    icon: Crosshair,
    title: 'Tactical Combat & Grapple Mobility',
    description:
      'Switch between 4 operatives, grapple across skyscrapers, swim through coastal waters, pilot helicopters, and equip 7 weapons.',
    image: GAME_ART.modeCampaign,
  },
  {
    icon: Shield,
    title: 'Progress Locally at Your Own Pace',
    description:
      'Earn XP, Cash, and Gems from missions, daily login streaks, and achievements. Accounts, inventory, and rankings are saved locally on your device.',
    image: GAME_ART.modeDesert,
  },
];

export function OnboardingScreen({
  onFinish,
  onSkip,
}: {
  onFinish: () => void;
  onSkip: () => void;
}) {
  const [step, setStep] = useState(0);
  const current = ONBOARDING_STEPS[step];
  const Icon = current.icon;
  const isLast = step === ONBOARDING_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#f3f6f4] p-4 dark:bg-[#060a12] sm:p-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0b1220] md:grid-cols-2 items-stretch">
        <div className="relative min-h-[220px] md:min-h-[420px]">
          <SafeImage
            src={current.image}
            alt={current.title}
            className="h-full w-full object-cover"
            fallbackLabel={current.title}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent md:bg-gradient-to-r md:from-transparent md:to-[#0b1220]/30" />
        </div>

        <div className="flex flex-col justify-between gap-6 p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-bold tracking-[0.12em] text-slate-900 dark:text-white">
              ROPIUM
            </span>
            <button
              type="button"
              onClick={onSkip}
              className="h-9 rounded-lg px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            >
              Skip
            </button>
          </div>

          <div className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              <Icon className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                Step {step + 1} of {ONBOARDING_STEPS.length}
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                {current.title}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {current.description}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {ONBOARDING_STEPS.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`Go to step ${idx + 1}`}
                  onClick={() => setStep(idx)}
                  className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                    idx === step
                      ? 'bg-emerald-500'
                      : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                className={`inline-flex h-11 items-center gap-1 rounded-xl border px-4 text-xs font-medium ${
                  step === 0
                    ? 'border-slate-200 text-slate-300 dark:border-slate-800 dark:text-slate-600 cursor-not-allowed'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer'
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => (isLast ? onFinish() : setStep((s) => s + 1))}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <span>{isLast ? 'Get Started' : 'Next'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthScreen({
  accounts,
  onSignIn,
  onSignUp,
  onContinueGuest,
  onSelectExisting,
  onBack,
}: {
  accounts: PlayerAccount[];
  onSignIn: (username: string, password: string) => Promise<string | null>;
  onSignUp: (payload: {
    displayName: string;
    username: string;
    email: string;
    password: string;
    avatarId: AvatarStyleId;
  }) => Promise<string | null>;
  onContinueGuest: () => void;
  onSelectExisting: (accountId: string) => void;
  onBack?: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'signup'>(accounts.length > 0 ? 'login' : 'signup');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [avatarId, setAvatarId] = useState<AvatarStyleId>('visor');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const err =
        mode === 'login'
          ? await onSignIn(username.trim(), password)
          : await onSignUp({
              displayName: displayName.trim(),
              username: username.trim(),
              email: email.trim(),
              password,
              avatarId,
            });
      if (err) setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#f3f6f4] p-4 dark:bg-[#060a12]">
      <div className="my-auto grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0b1220] md:grid-cols-2">
        <div className="relative hidden flex-col justify-between p-8 text-white md:flex">
          <SafeImage
            src={GAME_ART.heroCity}
            alt="ROPIUM skyline"
            className="absolute inset-0 h-full w-full object-cover"
            fallbackLabel=""
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/40" />
          <div className="relative z-10 flex items-center justify-between">
            <span className="font-display text-2xl font-bold tracking-[0.14em]">ROPIUM</span>
          </div>
          <div className="relative z-10 space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-balance">
              Local Player Profiles
            </h2>
            <p className="text-sm text-slate-200">
              Create one or more profiles stored directly on this device. No cloud account or external server is required.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {mode === 'login' ? 'Sign In' : 'Create Profile'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Stored securely in browser local storage
              </p>
            </div>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="h-9 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Back
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-9 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`h-9 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Username
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="operator_01"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 4 characters"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {mode === 'signup' && (
              <div className="space-y-1.5 pt-1">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Choose Avatar
                </span>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAvatarId(opt.id)}
                      className={`rounded-full p-0.5 transition-all cursor-pointer ${
                        avatarId === opt.id ? 'ring-2 ring-emerald-500' : 'opacity-70 hover:opacity-100'
                      }`}
                      title={opt.label}
                    >
                      <ProfileAvatar avatarId={opt.id} size="sm" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {busy ? 'Working...' : mode === 'login' ? 'Sign In' : 'Create Local Account'}
              </span>
            </button>
          </form>

          <button
            type="button"
            onClick={onContinueGuest}
            className="h-11 w-full rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Continue as Guest
          </button>

          {accounts.length > 0 && (
            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                Saved profiles on this device
              </div>
              <div className="flex flex-wrap gap-2">
                {accounts.slice(0, 4).map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onSelectExisting(acc.id)}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ProfileAvatar avatarId={acc.avatarId} name={acc.displayName} size="sm" />
                    <span>{acc.displayName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function GameOverScreen({
  kills,
  cash,
  cores,
  level,
  onRetry,
  onNavigate,
}: {
  kills: number;
  cash: number;
  cores: number;
  level: number;
  onRetry: () => void;
  onNavigate: (screen: AppScreen) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-white p-6 text-center shadow-2xl dark:bg-[#0b1220]">
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">Run Ended</p>
        <h2 className="mt-1 font-display text-4xl font-bold tracking-[0.16em] text-slate-900 dark:text-white">
          WASTED
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your operative went down. All earned XP, cash, and unlocked gear have been saved.
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3 border-y border-slate-200 py-4 dark:border-slate-800">
          <div>
            <div className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {kills}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">KOs</div>
          </div>
          <div>
            <div className="font-mono-tabular text-xl font-bold text-emerald-600 dark:text-emerald-400">
              ${cash.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Cash</div>
          </div>
          <div>
            <div className="font-mono-tabular text-xl font-bold text-cyan-600 dark:text-cyan-400">
              {cores}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Cores · Lv.{level}</div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Redeploy Now</span>
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="h-11 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Visit Shop
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="h-11 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VictoryScreen({
  title,
  stars,
  rewardCash,
  rewardGems,
  rewardXp,
  leveledUp,
  newLevel,
  onContinue,
  onOpenRewards,
  onHome,
}: {
  title: string;
  stars: number;
  rewardCash: number;
  rewardGems: number;
  rewardXp: number;
  leveledUp: boolean;
  newLevel: number;
  onContinue: () => void;
  onOpenRewards: () => void;
  onHome: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-white p-6 text-center shadow-2xl dark:bg-[#0b1220]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
          <Trophy className="h-6 w-6" />
        </div>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-wide text-slate-900 dark:text-white">
          Mission Complete
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{title}</p>

        <div className="mt-4 flex items-center justify-center gap-1.5">
          {[1, 2, 3].map((i) => (
            <Star
              key={i}
              className={`h-7 w-7 ${
                i <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-200 py-4 dark:border-slate-800">
          <div>
            <div className="font-mono-tabular text-lg font-bold text-emerald-600 dark:text-emerald-400">
              +${rewardCash}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Cash</div>
          </div>
          <div>
            <div className="font-mono-tabular text-lg font-bold text-cyan-600 dark:text-cyan-400">
              +{rewardGems}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Gems</div>
          </div>
          <div>
            <div className="font-mono-tabular text-lg font-bold text-amber-600 dark:text-amber-400">
              +{rewardXp}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">XP</div>
          </div>
        </div>

        {leveledUp && (
          <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Level Up! You are now Operator Level {newLevel}.
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <PlayNowButton label="Continue Playing" onClick={onContinue} size="lg" className="w-full" />
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenRewards}
              className="h-11 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Rewards Vault
            </button>
            <button
              type="button"
              onClick={onHome}
              className="h-11 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
