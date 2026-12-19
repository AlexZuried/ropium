import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Gem,
  Lock,
  Play,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import {
  GAME_ART,
  getAvatarMeta,
  type AvatarStyleId,
} from '../game/playerStore';

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-emerald-950/60 text-xs font-medium text-slate-300 ${className}`}
        aria-label={alt}
      >
        <span className="px-3 text-center">{fallbackLabel ?? alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function PlayNowButton({
  label = 'Play Now',
  onClick,
  size = 'md',
  className = '',
}: {
  label?: string;
  onClick: () => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dims =
    size === 'sm'
      ? 'h-10 px-4 text-xs'
      : size === 'lg'
        ? 'h-12 px-7 text-sm'
        : 'h-11 px-5 text-sm';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 font-semibold text-slate-950 transition-all duration-150 hover:bg-emerald-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 whitespace-nowrap shrink-0 cursor-pointer ${dims} ${className}`}
    >
      <Play className="h-4 w-4 fill-current shrink-0" />
      <span>{label}</span>
    </button>
  );
}

export function ProfileAvatar({
  avatarId,
  name,
  size = 'md',
}: {
  avatarId: AvatarStyleId;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const meta = getAvatarMeta(avatarId);
  const dim =
    size === 'sm'
      ? 'h-8 w-8 text-[11px]'
      : size === 'lg'
        ? 'h-14 w-14 text-base'
        : size === 'xl'
          ? 'h-20 w-20 text-xl'
          : 'h-10 w-10 text-xs';

  if (avatarId === 'visor') {
    return (
      <div
        className={`${dim} shrink-0 overflow-hidden rounded-full border border-emerald-500/40 bg-slate-900`}
        title={name ?? meta.label}
      >
        <SafeImage
          src={GAME_ART.avatarCrest}
          alt={name ?? meta.label}
          className="h-full w-full object-cover"
          fallbackLabel={meta.initials}
        />
      </div>
    );
  }

  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center rounded-full border border-white/20 font-display font-bold text-white`}
      style={{ backgroundColor: meta.color }}
      title={name ?? meta.label}
    >
      {name ? name.slice(0, 2).toUpperCase() : meta.initials}
    </div>
  );
}

export function CurrencyBar({
  cash,
  gems,
  level,
  compact = false,
}: {
  cash: number;
  gems: number;
  level?: number;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 text-xs font-mono-tabular whitespace-nowrap shrink-0">
      <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
        <Coins className="h-3.5 w-3.5 shrink-0" />
        <span className="font-semibold">${cash.toLocaleString()}</span>
      </div>
      <div className="flex items-center gap-1 text-cyan-700 dark:text-cyan-400">
        <Gem className="h-3.5 w-3.5 shrink-0" />
        <span className="font-semibold">{gems.toLocaleString()}</span>
      </div>
      {!compact && typeof level === 'number' && (
        <span className="hidden text-slate-600 dark:text-slate-300 sm:inline">
          Lv. {level}
        </span>
      )}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  tone = 'emerald',
  height = 'sm',
  label,
}: {
  value: number;
  max: number;
  tone?: 'emerald' | 'amber' | 'cyan' | 'rose';
  height?: 'xs' | 'sm' | 'md';
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const barColor =
    tone === 'amber'
      ? 'bg-amber-500'
      : tone === 'cyan'
        ? 'bg-cyan-500'
        : tone === 'rose'
          ? 'bg-rose-500'
          : 'bg-emerald-500';
  const hClass = height === 'xs' ? 'h-1.5' : height === 'md' ? 'h-3' : 'h-2';

  return (
    <div className="w-full">
      {label && (
        <div className="mb-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>{label}</span>
          <span className="font-mono-tabular">
            {Math.min(value, max).toLocaleString()} / {max.toLocaleString()}
          </span>
        </div>
      )}
      <div className={`${hClass} w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800`}>
        <div
          className={`h-full rounded-full transition-transform duration-300 origin-left ${barColor}`}
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
    </div>
  );
}

export function LevelCard({
  number,
  title,
  district,
  objective,
  stars,
  unlocked,
  completed,
  rewardCash,
  rewardGems,
  unlockCostGems,
  canAffordUnlock,
  onPlay,
  onUnlock,
}: {
  number: number;
  title: string;
  district: string;
  objective: string;
  stars: number;
  unlocked: boolean;
  completed: boolean;
  rewardCash: number;
  rewardGems: number;
  unlockCostGems: number;
  canAffordUnlock: boolean;
  onPlay: () => void;
  onUnlock?: () => void;
}) {
  return (
    <div
      className={`flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors ${
        unlocked
          ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90'
          : 'border-slate-200/70 bg-slate-100/70 dark:border-slate-800/60 dark:bg-slate-950/60 opacity-90'
      }`}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono-tabular">Stage {number} · {district}</span>
          <div className="flex items-center gap-0.5" aria-label={`${stars} of 3 stars`}>
            {[1, 2, 3].map((i) => (
              <Star
                key={i}
                className={`h-3.5 w-3.5 ${
                  i <= stars
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{objective}</p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
          ${rewardCash} · {rewardGems} Gems
        </div>
        {unlocked ? (
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {completed ? 'Replay' : 'Play Level'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onUnlock}
            disabled={!canAffordUnlock || !onUnlock}
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap shrink-0 ${
              canAffordUnlock && onUnlock
                ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300 cursor-pointer'
                : 'border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-600 cursor-not-allowed'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{unlockCostGems} Gems</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function RewardCard({
  title,
  description,
  cash,
  gems,
  xp,
  claimed,
  ready = true,
  actionLabel = 'Claim Reward',
  onClaim,
}: {
  title: string;
  description: string;
  cash: number;
  gems: number;
  xp: number;
  claimed: boolean;
  ready?: boolean;
  actionLabel?: string;
  onClaim: () => void;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="space-y-1">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{description}</p>
        <div className="pt-1 text-xs font-mono-tabular text-slate-700 dark:text-slate-300">
          {cash > 0 && <span className="text-emerald-700 dark:text-emerald-400">${cash}</span>}
          {cash > 0 && (gems > 0 || xp > 0) && ' · '}
          {gems > 0 && <span className="text-cyan-700 dark:text-cyan-400">{gems} Gems</span>}
          {gems > 0 && xp > 0 && ' · '}
          {xp > 0 && <span className="text-amber-700 dark:text-amber-400">{xp} XP</span>}
        </div>
      </div>

      {claimed ? (
        <div className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Check className="h-3.5 w-3.5" />
          <span>Claimed</span>
        </div>
      ) : (
        <button
          type="button"
          onClick={onClaim}
          disabled={!ready}
          className={`inline-flex h-11 items-center justify-center rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
            ready
              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
              : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
          }`}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function AchievementBadge({
  title,
  description,
  current,
  target,
  rewardCash,
  rewardGems,
  claimed,
  onClaim,
}: {
  title: string;
  description: string;
  current: number;
  target: number;
  rewardCash: number;
  rewardGems: number;
  claimed: boolean;
  onClaim: () => void;
}) {
  const unlocked = current >= target;
  return (
    <div
      className={`flex flex-col gap-3 rounded-xl border p-4 ${
        unlocked
          ? 'border-amber-400/50 bg-white dark:bg-slate-900'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
            unlocked
              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
          }`}
        >
          <Award className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{description}</p>
        </div>
      </div>

      <ProgressBar
        value={current}
        max={target}
        tone={unlocked ? 'amber' : 'emerald'}
        height="xs"
        label={unlocked ? 'Completed' : 'Progress'}
      />

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
          ${rewardCash} · {rewardGems} Gems
        </span>
        {claimed ? (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Claimed
          </span>
        ) : unlocked ? (
          <button
            type="button"
            onClick={onClaim}
            className="h-9 rounded-lg bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
          >
            Claim
          </button>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500">Locked</span>
        )}
      </div>
    </div>
  );
}

export function RankingCard({
  rank,
  displayName,
  avatarId,
  level,
  metricLabel,
  metricValue,
  isSelf,
}: {
  rank: number;
  displayName: string;
  avatarId: AvatarStyleId;
  level: number;
  metricLabel: string;
  metricValue: string;
  isSelf?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
        isSelf
          ? 'border-emerald-500/55 bg-emerald-50/70 dark:bg-emerald-950/30'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center font-mono-tabular text-sm font-bold text-slate-700 dark:text-slate-200">
        {rank === 1 ? <Trophy className="h-4 w-4 text-amber-500" /> : `#${rank}`}
      </div>
      <ProfileAvatar avatarId={avatarId} name={displayName} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
          {displayName}
          {isSelf && (
            <span className="ml-2 text-xs font-normal text-emerald-700 dark:text-emerald-400">
              You
            </span>
          )}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">Level {level}</div>
      </div>
      <div className="text-right font-mono-tabular shrink-0">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{metricValue}</div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400">{metricLabel}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{message}</p>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-10 rounded-lg px-4 text-xs font-semibold cursor-pointer ${
              destructive
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-600 dark:text-slate-400">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 h-10 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { id: string; title: string; message: string; tone?: 'emerald' | 'amber' | 'rose' } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const border =
    toast.tone === 'amber'
      ? 'border-amber-500/60'
      : toast.tone === 'rose'
        ? 'border-rose-500/60'
        : 'border-emerald-500/60';
  return (
    <div className="fixed left-1/2 top-4 z-[80] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
      <div
        className={`flex items-start gap-3 rounded-xl border bg-white px-4 py-3 shadow-xl dark:bg-slate-900 ${border}`}
      >
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {toast.title}
          </div>
          <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{toast.message}</div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
