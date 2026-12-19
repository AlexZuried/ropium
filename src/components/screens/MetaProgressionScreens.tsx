import React, { useState } from 'react';
import {
  Check,
  Coins,
  Gem,
  Lock,
  ShoppingBag,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  STORYLINES,
  WEAPON_ORDER,
  WEAPONS,
  type WeaponId,
} from '../../game/gameConfig';
import {
  ACHIEVEMENTS,
  ALL_LEVELS,
  DAILY_REWARDS,
  getAchievementMetric,
  SHOP_CATALOG,
  todayIsoDate,
  type DailyChallengeProgress,
  type LeaderboardRun,
  type PlayerAccount,
  type PlayerProgress,
  type RewardItem,
  type ShopGearSpec,
} from '../../game/playerStore';
import {
  AchievementBadge,
  ConfirmDialog,
  EmptyState,
  ProgressBar,
  RankingCard,
  RewardCard,
} from '../GameUI';

export function RewardsScreen({
  rewards,
  onClaim,
  onClaimAll,
}: {
  rewards: RewardItem[];
  onClaim: (id: string) => void;
  onClaimAll: () => void;
}) {
  const unclaimed = rewards.filter((r) => !r.claimed);
  const claimed = rewards.filter((r) => r.claimed);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Rewards Vault
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Claim bonus chests earned from level-ups, missions, achievements, and daily streaks.
          </p>
        </div>
        {unclaimed.length > 0 && (
          <button
            type="button"
            onClick={onClaimAll}
            className="h-11 rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
          >
            Claim All ({unclaimed.length})
          </button>
        )}
      </div>

      {unclaimed.length === 0 && claimed.length === 0 ? (
        <EmptyState
          title="No rewards yet"
          description="Complete missions, daily challenges, or achievements to fill your rewards vault."
        />
      ) : (
        <>
          {unclaimed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ready to Claim ({unclaimed.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {unclaimed.map((r) => (
                  <RewardCard
                    key={r.id}
                    title={r.title}
                    description={r.description}
                    cash={r.cash}
                    gems={r.gems}
                    xp={r.xp}
                    claimed={false}
                    onClaim={() => onClaim(r.id)}
                  />
                ))}
              </div>
            </section>
          )}

          {claimed.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                Claimed History ({claimed.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {claimed.slice(0, 9).map((r) => (
                  <RewardCard
                    key={r.id}
                    title={r.title}
                    description={r.description}
                    cash={r.cash}
                    gems={r.gems}
                    xp={r.xp}
                    claimed
                    onClaim={() => {}}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function DailyRewardsScreen({
  progress,
  onClaimToday,
}: {
  progress: PlayerProgress;
  onClaimToday: () => void;
}) {
  const today = todayIsoDate();
  const claimedToday = progress.lastDailyClaimDate === today;
  const activeDay = claimedToday
    ? ((progress.dailyStreak - 1) % 7) + 1
    : (progress.dailyStreak % 7) + 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Daily Login Rewards
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Current streak: {progress.dailyStreak} {progress.dailyStreak === 1 ? 'day' : 'days'}. Return daily to unlock the Day 7 Supply Chest.
          </p>
        </div>
        <button
          type="button"
          onClick={onClaimToday}
          disabled={claimedToday}
          className={`h-11 rounded-xl px-5 text-xs font-semibold whitespace-nowrap ${
            claimedToday
              ? 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed'
              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
          }`}
        >
          {claimedToday ? 'Claimed Today' : `Claim Day ${activeDay}`}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
        {DAILY_REWARDS.map((slot) => {
          const isClaimed =
            claimedToday ? slot.day <= activeDay : slot.day < activeDay;
          const isToday = slot.day === activeDay && !claimedToday;
          return (
            <div
              key={slot.day}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                isToday
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : isClaimed
                    ? 'border-slate-200 bg-slate-100/80 opacity-75 dark:border-slate-800 dark:bg-slate-900/50'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {slot.label}
                </span>
                {isClaimed && <Check className="h-4 w-4 text-emerald-500" />}
              </div>
              <div className="space-y-1 font-mono-tabular text-xs">
                <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <Coins className="h-3.5 w-3.5" />
                  <span>${slot.cash}</span>
                </div>
                <div className="flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-semibold">
                  <Gem className="h-3.5 w-3.5" />
                  <span>{slot.gems} Gems</span>
                </div>
                <div className="text-slate-500 dark:text-slate-400">+{slot.xp} XP</div>
                {slot.bonus && (
                  <div className="pt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    + {slot.bonus}
                  </div>
                )}
              </div>
              {isToday ? (
                <button
                  type="button"
                  onClick={onClaimToday}
                  className="h-9 w-full rounded-lg bg-emerald-500 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Claim
                </button>
              ) : (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isClaimed ? 'Claimed' : 'Upcoming'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AchievementsScreen({
  progress,
  onClaimAchievement,
}: {
  progress: PlayerProgress;
  onClaimAchievement: (id: string) => void;
}) {
  const completedCount = ACHIEVEMENTS.filter(
    (a) => getAchievementMetric(progress, a.metric) >= a.target
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Achievements &amp; Badges
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track combat, exploration, economy, and progression milestones across San Verano.
          </p>
        </div>
        <span className="font-mono-tabular text-sm font-semibold text-amber-600 dark:text-amber-400">
          {completedCount} / {ACHIEVEMENTS.length} Unlocked
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map((ach) => (
          <AchievementBadge
            key={ach.id}
            title={ach.title}
            description={ach.description}
            current={getAchievementMetric(progress, ach.metric)}
            target={ach.target}
            rewardCash={ach.rewardCash}
            rewardGems={ach.rewardGems}
            claimed={progress.claimedAchievements.includes(ach.id)}
            onClaim={() => onClaimAchievement(ach.id)}
          />
        ))}
      </div>
    </div>
  );
}

export function MissionsScreen({
  progress,
  onClaimChallenge,
  onLaunchStory,
}: {
  progress: PlayerProgress;
  onClaimChallenge: (ch: DailyChallengeProgress) => void;
  onLaunchStory: (storyId: (typeof STORYLINES)[number]['id'], stageIndex: number) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
          Missions &amp; Challenges
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Daily objectives reset each day. Storyline arcs unlock progressive stage rewards.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Daily Challenges ({progress.dailyChallengeDate})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {progress.dailyChallenges.map((ch) => {
            const done = ch.current >= ch.target;
            return (
              <div
                key={ch.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-1.5">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {ch.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{ch.description}</p>
                  <div className="pt-1">
                    <ProgressBar
                      value={ch.current}
                      max={ch.target}
                      tone={done ? 'amber' : 'emerald'}
                      height="xs"
                      label="Progress"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                    ${ch.rewardCash} · {ch.rewardGems} Gems
                  </span>
                  {ch.claimed ? (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      Claimed
                    </span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => onClaimChallenge(ch)}
                      className="h-9 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      Claim
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">In progress</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Storyline Arcs</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {STORYLINES.map((story) => {
            const levels = ALL_LEVELS.filter((l) => l.storylineId === story.id);
            const doneCount = levels.filter((l) =>
              progress.completedLevels.includes(l.id)
            ).length;
            return (
              <div
                key={story.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Storyline</span>
                    <span className="font-mono-tabular">
                      {doneCount} / {levels.length} cleared
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {story.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{story.tagline}</p>
                  <div className="space-y-1.5 pt-2">
                    {levels.map((lv) => {
                      const cleared = progress.completedLevels.includes(lv.id);
                      return (
                        <button
                          key={lv.id}
                          type="button"
                          onClick={() => onLaunchStory(story.id, lv.stageIndex)}
                          className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-left text-xs hover:bg-slate-100 dark:bg-slate-950/60 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            {lv.title}
                          </span>
                          <span className="ml-2 shrink-0 font-medium text-emerald-600 dark:text-emerald-400">
                            {cleared ? 'Done' : 'Play'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function LeaderboardScreen({
  accounts,
  progressByAccount,
  currentAccountId,
  runs,
  onCreateAccount,
}: {
  accounts: PlayerAccount[];
  progressByAccount: Record<string, PlayerProgress>;
  currentAccountId: string | null;
  runs: LeaderboardRun[];
  onCreateAccount: () => void;
}) {
  const [sortBy, setSortBy] = useState<'xp' | 'cash' | 'kills' | 'cores' | 'missions'>('xp');

  const combined: LeaderboardRun[] = accounts.map((acc) => {
    const p = progressByAccount[acc.id];
    const totalXp = p ? (p.level - 1) * 400 + p.xp : 0;
    return {
      id: `acc_${acc.id}`,
      accountId: acc.id,
      displayName: acc.displayName,
      avatarId: acc.avatarId,
      level: p?.level ?? 1,
      xp: totalXp,
      cash: p?.cash ?? 0,
      kills: p?.kills ?? 0,
      cores: p?.coresCollected ?? 0,
      missionsCompleted: p?.missionsCompleted ?? 0,
      bestSpeed: p?.bestSpeed ?? 0,
      recordedAt: p?.lastSavedAt ?? acc.createdAt,
    };
  });

  // Merge distinct recorded run snapshots if they belong to deleted/older sessions
  for (const r of runs) {
    if (!combined.some((c) => c.accountId === r.accountId && c.xp >= r.xp)) {
      combined.push(r);
    }
  }

  const sorted = [...combined].sort((a, b) => {
    if (sortBy === 'cash') return b.cash - a.cash;
    if (sortBy === 'kills') return b.kills - a.kills;
    if (sortBy === 'cores') return b.cores - a.cores;
    if (sortBy === 'missions') return b.missionsCompleted - a.missionsCompleted;
    return b.xp - a.xp;
  });

  const metricLabel =
    sortBy === 'cash'
      ? 'Cash'
      : sortBy === 'kills'
        ? 'Eliminations'
        : sortBy === 'cores'
          ? 'Cores'
          : sortBy === 'missions'
            ? 'Missions'
            : 'Score XP';

  const formatMetric = (row: LeaderboardRun) => {
    if (sortBy === 'cash') return `$${row.cash.toLocaleString()}`;
    if (sortBy === 'kills') return row.kills.toLocaleString();
    if (sortBy === 'cores') return row.cores.toLocaleString();
    if (sortBy === 'missions') return row.missionsCompleted.toLocaleString();
    return row.xp.toLocaleString();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Local Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Rankings across player profiles saved on this device. Cloud global rankings are disabled in local mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateAccount}
          className="h-10 rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          Add Player Profile
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit dark:bg-slate-900">
        {(
          [
            { id: 'xp', label: 'XP' },
            { id: 'cash', label: 'Cash' },
            { id: 'kills', label: 'KOs' },
            { id: 'cores', label: 'Cores' },
            { id: 'missions', label: 'Missions' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSortBy(tab.id)}
            className={`h-8 rounded-md px-3 text-xs font-medium cursor-pointer ${
              sortBy === tab.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          title="No rankings yet"
          description="Create a local profile or play a session to record your first ranking on this device."
          actionLabel="Create Profile"
          onAction={onCreateAccount}
        />
      ) : (
        <div className="space-y-2.5">
          {sorted.map((row, idx) => (
            <RankingCard
              key={row.id}
              rank={idx + 1}
              displayName={row.displayName}
              avatarId={row.avatarId}
              level={row.level}
              metricLabel={metricLabel}
              metricValue={formatMetric(row)}
              isSelf={row.accountId === currentAccountId}
            />
          ))}
          {sorted.length === 1 && (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <Trophy className="h-4 w-4 shrink-0 text-amber-500" />
              <span>
                Only one profile exists on this device. Add another local profile to compare high scores head-to-head.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function InventoryScreen({
  progress,
  activeWeapon,
  onEquipWeapon,
  onBuyAmmo,
  onGoShop,
}: {
  progress: PlayerProgress;
  activeWeapon: WeaponId;
  onEquipWeapon: (id: WeaponId) => void;
  onBuyAmmo: (id: WeaponId) => void;
  onGoShop: () => void;
}) {
  const ownedWeapons = WEAPON_ORDER.filter((id) => progress.ownedWeapons[id]);
  const ownedGear = SHOP_CATALOG.filter((item) => progress.ownedItems.includes(item.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage owned weapons, reserve ammunition, and permanent tactical upgrades.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoShop}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Open Shop</span>
        </button>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Weapons ({ownedWeapons.length} / {WEAPON_ORDER.length})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ownedWeapons.map((id) => {
            const spec = WEAPONS[id];
            const isEquipped = activeWeapon === id;
            const reserve = progress.reserveAmmo[id] ?? 0;
            return (
              <div
                key={id}
                className={`flex flex-col justify-between gap-4 rounded-xl border p-4 ${
                  isEquipped
                    ? 'border-emerald-500 bg-white dark:bg-slate-900'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {spec.fullName}
                    </h3>
                    {isEquipped && (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Equipped
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                    {spec.isGun
                      ? `DMG ${spec.damage}${spec.pellets > 1 ? `×${spec.pellets}` : ''} · Range ${spec.range}m · Reserve ${reserve}`
                      : `Range ${spec.range}m · Unlimited tether`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEquipWeapon(id)}
                    className={`h-10 flex-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      isEquipped
                        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    {isEquipped ? 'Equipped' : 'Equip'}
                  </button>
                  {spec.isGun && (
                    <button
                      type="button"
                      onClick={() => onBuyAmmo(id)}
                      disabled={progress.cash < spec.ammoPackPrice}
                      className="h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      +{spec.ammoPackSize} (${spec.ammoPackPrice})
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Upgrades &amp; Keys ({ownedGear.length})
        </h2>
        {ownedGear.length === 0 ? (
          <EmptyState
            title="No upgrades owned yet"
            description="Visit the In-Game Shop to purchase bandoliers, grapple upgrades, and vehicle keys."
            actionLabel="Browse Shop"
            onAction={onGoShop}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ownedGear.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  <span>{item.title}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function ShopScreen({
  progress,
  onBuyWeapon,
  onBuyAmmo,
  onBuyShopItem,
}: {
  progress: PlayerProgress;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyAmmo: (id: WeaponId) => void;
  onBuyShopItem: (item: ShopGearSpec) => void;
}) {
  const [category, setCategory] = useState<'all' | 'weapons' | 'gear' | 'upgrades' | 'vehicles' | 'currency'>('all');
  const [confirmItem, setConfirmItem] = useState<{
    title: string;
    message: string;
    action: () => void;
  } | null>(null);

  const triggerWeaponBuy = (id: WeaponId) => {
    const spec = WEAPONS[id];
    if (spec.price >= 900) {
      setConfirmItem({
        title: `Buy ${spec.fullName}?`,
        message: `Spend $${spec.price.toLocaleString()} Cash to permanently unlock ${spec.fullName} with ${spec.startingReserve} reserve rounds.`,
        action: () => onBuyWeapon(id),
      });
    } else {
      onBuyWeapon(id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            In-Game Shop
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Spend earned Cash and Gems on weapons, ammo packs, upgrades, vehicle keys, and currency bundles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'weapons', label: 'Weapons' },
              { id: 'gear', label: 'Gear' },
              { id: 'upgrades', label: 'Upgrades' },
              { id: 'vehicles', label: 'Vehicles' },
              { id: 'currency', label: 'Exchange' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`h-8 rounded-md px-3 text-xs font-medium cursor-pointer whitespace-nowrap ${
                category === tab.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {(category === 'all' || category === 'weapons') && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Weapons &amp; Ammunition
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WEAPON_ORDER.filter((id) => WEAPONS[id].isGun).map((id) => {
              const spec = WEAPONS[id];
              const owned = progress.ownedWeapons[id];
              return (
                <div
                  key={id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {spec.fullName}
                      </h3>
                      <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        {owned ? 'Owned' : `$${spec.price}`}
                      </span>
                    </div>
                    <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      DMG {spec.damage}{spec.pellets > 1 ? `×${spec.pellets}` : ''} · Mag {spec.magSize} · Reserve {progress.reserveAmmo[id] ?? 0}
                    </p>
                  </div>

                  {owned ? (
                    <button
                      type="button"
                      onClick={() => onBuyAmmo(id)}
                      disabled={progress.cash < spec.ammoPackPrice}
                      className="h-10 w-full rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Buy +{spec.ammoPackSize} Ammo (${spec.ammoPackPrice})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerWeaponBuy(id)}
                      disabled={progress.cash < spec.price}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 cursor-pointer"
                    >
                      {progress.cash < spec.price && <Lock className="h-3.5 w-3.5" />}
                      <span>Unlock · ${spec.price.toLocaleString()}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Gear, Upgrades &amp; Currency
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SHOP_CATALOG.filter((item) => category === 'all' || item.category === category).map(
            (item) => {
              const owned = item.oneTime && progress.ownedItems.includes(item.id);
              const canAfford =
                (item.costCash ? progress.cash >= item.costCash : true) &&
                (item.costGems ? progress.gems >= item.costGems : true);
              const priceLabel = item.costCash
                ? `$${item.costCash.toLocaleString()}`
                : `${item.costGems} Gems`;
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
                        {owned ? 'Owned' : priceLabel}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>

                  {owned ? (
                    <div className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Check className="h-3.5 w-3.5" />
                      <span>Owned</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onBuyShopItem(item)}
                      disabled={!canAfford}
                      className={`h-10 w-full rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                        item.costGems
                          ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                          : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      }`}
                    >
                      Buy · {priceLabel}
                    </button>
                  )}
                </div>
              );
            }
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(confirmItem)}
        title={confirmItem?.title ?? ''}
        message={confirmItem?.message ?? ''}
        confirmLabel="Confirm Purchase"
        onCancel={() => setConfirmItem(null)}
        onConfirm={() => {
          confirmItem?.action();
          setConfirmItem(null);
        }}
      />
    </div>
  );
}
