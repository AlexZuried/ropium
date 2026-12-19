import avatarCrestImg from '../assets/images/avatar_crest_1797673501127.jpg';
import heroCityImg from '../assets/images/home_hero_city_1797673501575.jpg';
import modeCampaignImg from '../assets/images/mode_campaign_1797673505361.jpg';
import modeDesertImg from '../assets/images/mode_desert_1797673503050.jpg';
import modeNavalImg from '../assets/images/mode_naval_1797673502967.jpg';
import {
  STORYLINES,
  WEAPONS,
  type CharacterId,
  type StorylineId,
  type WeaponId,
} from './gameConfig';

export const GAME_ART = {
  heroCity: heroCityImg,
  modeCampaign: modeCampaignImg,
  modeNaval: modeNavalImg,
  modeDesert: modeDesertImg,
  avatarCrest: avatarCrestImg,
} as const;

export type AppScreen =
  | 'splash'
  | 'onboarding'
  | 'auth'
  | 'home'
  | 'world'
  | 'menu'
  | 'lobby'
  | 'games'
  | 'levels'
  | 'playing'
  | 'gameover'
  | 'victory'
  | 'rewards'
  | 'profile'
  | 'leaderboard'
  | 'inventory'
  | 'shop'
  | 'achievements'
  | 'daily'
  | 'missions'
  | 'settings'
  | 'notifications'
  | 'help';

export type AvatarStyleId = 'visor' | 'vex' | 'kira' | 'brutus' | 'nova' | 'pilot';

export interface PlayerAccount {
  id: string;
  username: string;
  displayName: string;
  email: string;
  passwordHash: string;
  isGuest: boolean;
  avatarId: AvatarStyleId;
  bio: string;
  createdAt: string;
}

export interface RewardItem {
  id: string;
  title: string;
  description: string;
  source: 'mission' | 'achievement' | 'daily' | 'level_up' | 'challenge';
  cash: number;
  gems: number;
  xp: number;
  createdAt: string;
  claimed: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'reward' | 'system' | 'achievement';
  timestamp: string;
  read: boolean;
}

export interface DailyChallengeProgress {
  id: string;
  title: string;
  description: string;
  metric: 'kills' | 'cores' | 'speed' | 'biomes' | 'missions';
  target: number;
  current: number;
  rewardCash: number;
  rewardGems: number;
  rewardXp: number;
  claimed: boolean;
}

export interface LeaderboardRun {
  id: string;
  accountId: string;
  displayName: string;
  avatarId: AvatarStyleId;
  level: number;
  xp: number;
  cash: number;
  kills: number;
  cores: number;
  missionsCompleted: number;
  bestSpeed: number;
  recordedAt: string;
}

export interface PlayerProgress {
  xp: number;
  level: number;
  cash: number;
  gems: number;
  kills: number;
  coresCollected: number;
  missionsCompleted: number;
  completedLevels: string[];
  levelStars: Record<string, number>;
  ownedWeapons: Record<WeaponId, boolean>;
  reserveAmmo: Record<WeaponId, number>;
  ownedItems: string[];
  activeCharacter: CharacterId;
  activeStoryline: StorylineId;
  bestSpeed: number;
  bestAltitude: number;
  visitedBiomes: string[];
  totalPlaySeconds: number;
  dailyStreak: number;
  lastDailyClaimDate: string | null;
  claimedAchievements: string[];
  dailyChallengeDate: string;
  dailyChallenges: DailyChallengeProgress[];
  pendingRewards: RewardItem[];
  notifications: AppNotification[];
  onboardingComplete: boolean;
  lastSavedAt: string;
}

export interface LocalStoreState {
  accounts: PlayerAccount[];
  activeAccountId: string | null;
  progressByAccount: Record<string, PlayerProgress>;
  leaderboardRuns: LeaderboardRun[];
}

export interface GameModeSpec {
  id: 'story' | 'freeroam' | 'survival' | 'timetrial' | 'naval';
  title: string;
  subtitle: string;
  description: string;
  difficulty: 'Standard' | 'Hard' | 'Open';
  spawn: { x: number; z: number; label: string };
  storylineId: StorylineId;
  image: string;
  xpBonus: number;
  cashBonus: number;
}

export interface LevelSpec {
  id: string;
  storylineId: StorylineId;
  stageIndex: number;
  number: number;
  title: string;
  district: string;
  objective: string;
  target: { x: number; z: number };
  rewardCash: number;
  rewardGems: number;
  rewardXp: number;
  unlockCostGems: number;
}

export interface AchievementSpec {
  id: string;
  title: string;
  description: string;
  metric:
    | 'kills'
    | 'cores'
    | 'missions'
    | 'level'
    | 'cash'
    | 'speed'
    | 'altitude'
    | 'biomes'
    | 'weapons'
    | 'streak';
  target: number;
  rewardCash: number;
  rewardGems: number;
  rewardXp: number;
}

export interface DailyRewardSpec {
  day: number;
  label: string;
  cash: number;
  gems: number;
  xp: number;
  bonus?: string;
}

export interface ShopGearSpec {
  id: string;
  title: string;
  description: string;
  category: 'gear' | 'upgrades' | 'vehicles' | 'currency';
  costCash?: number;
  costGems?: number;
  grantCash?: number;
  grantGems?: number;
  oneTime?: boolean;
}

export const AVATAR_OPTIONS: {
  id: AvatarStyleId;
  label: string;
  color: string;
  initials: string;
}[] = [
  { id: 'visor', label: 'Tactical Visor', color: '#10b981', initials: 'OP' },
  { id: 'vex', label: 'VEX Blue', color: '#2563eb', initials: 'VX' },
  { id: 'kira', label: 'KIRA Emerald', color: '#059669', initials: 'KR' },
  { id: 'brutus', label: 'BRUTUS Amber', color: '#d97706', initials: 'BR' },
  { id: 'nova', label: 'NOVA Crimson', color: '#dc2626', initials: 'NV' },
  { id: 'pilot', label: 'Coastal Pilot', color: '#0891b2', initials: 'PL' },
];

export const DROP_ZONES: {
  id: string;
  label: string;
  region: string;
  x: number;
  z: number;
  note: string;
}[] = [
  {
    id: 'plaza',
    label: 'Central Plaza',
    region: 'San Verano Downtown',
    x: 0,
    z: 0,
    note: 'Bank district, rooftop helipad & street traffic',
  },
  {
    id: 'marina',
    label: 'Pacific Marina',
    region: 'Golden Palm Beach',
    x: -610,
    z: 42,
    note: 'Wooden jetty with sailable boats & yachts',
  },
  {
    id: 'airport',
    label: 'SVIA Airport',
    region: 'South Coast',
    x: -250,
    z: 412,
    note: 'Runways, parked jet airliners & helipad',
  },
  {
    id: 'dustwater',
    label: 'Dustwater Junction',
    region: 'Redrock Mojave Desert',
    x: 2450,
    z: -35,
    note: 'Desert highway town, motel & solar array',
  },
  {
    id: 'pinecrest',
    label: 'Pinecrest Summit',
    region: 'Northern Sierra Peaks',
    x: -320,
    z: -2450,
    note: 'Alpine ski lodge, radio tower & lookout',
  },
  {
    id: 'fort',
    label: 'Fort Bastion',
    region: 'Outer Ocean Island',
    x: -1450,
    z: -1650,
    note: 'Coastal island base & radar bunker',
  },
];

export const GAME_MODES: GameModeSpec[] = [
  {
    id: 'story',
    title: 'Story Campaign',
    subtitle: '3 Arcs · 9 Stages',
    description:
      'Play Central Bank Heist, Street King, and City Guardian across San Verano with sequential stage unlocks.',
    difficulty: 'Standard',
    spawn: { x: 0, z: 0, label: 'Central Plaza' },
    storylineId: 'shadow_protocol',
    image: GAME_ART.modeCampaign,
    xpBonus: 180,
    cashBonus: 500,
  },
  {
    id: 'freeroam',
    title: 'Open-World Sandbox',
    subtitle: '24 km × 24 km',
    description:
      'Explore the full city, Mojave Desert, Sierra Mountains, and 5 outer islands at your own pace with floating-origin streaming.',
    difficulty: 'Open',
    spawn: { x: 0, z: 0, label: 'Central Plaza' },
    storylineId: 'city_guardian',
    image: GAME_ART.heroCity,
    xpBonus: 100,
    cashBonus: 250,
  },
  {
    id: 'naval',
    title: 'Naval & Island Patrol',
    subtitle: 'Boats & Outer Isles',
    description:
      'Launch at Pacific Boat Marina to sail yachts toward Lighthouse Cay, Palm Atoll, and Obsidian Isle.',
    difficulty: 'Standard',
    spawn: { x: -610, z: 42, label: 'Pacific Marina' },
    storylineId: 'city_guardian',
    image: GAME_ART.modeNaval,
    xpBonus: 150,
    cashBonus: 400,
  },
  {
    id: 'timetrial',
    title: 'Desert Canyon Run',
    subtitle: 'Redrock Highway',
    description:
      'Drop directly into Dustwater Junction in the Mojave Desert. Drive across the canyon bridge and solar array.',
    difficulty: 'Standard',
    spawn: { x: 2450, z: -35, label: 'Dustwater Junction' },
    storylineId: 'street_king',
    image: GAME_ART.modeDesert,
    xpBonus: 140,
    cashBonus: 350,
  },
  {
    id: 'survival',
    title: 'High-Heat Survival',
    subtitle: 'SWAT & Police Pursuit',
    description:
      'Face escalating city patrols from Central Bank to Pay-n-Spray. Hold out, drop targets, and build your payout streak.',
    difficulty: 'Hard',
    spawn: { x: 32, z: -80, label: 'Bank Plaza' },
    storylineId: 'shadow_protocol',
    image: GAME_ART.modeCampaign,
    xpBonus: 260,
    cashBonus: 700,
  },
];

export const ALL_LEVELS: LevelSpec[] = STORYLINES.flatMap((story, sIdx) =>
  story.stages.map((st, stageIndex) => ({
    id: `${story.id}_${stageIndex}`,
    storylineId: story.id,
    stageIndex,
    number: sIdx * 3 + stageIndex + 1,
    title: st.label.replace(/^M\d:\s*/, ''),
    district:
      sIdx === 0
        ? stageIndex === 0
          ? 'Central Bank'
          : stageIndex === 1
            ? "Pay 'n' Spray"
            : 'Downtown Helipad'
        : sIdx === 1
          ? stageIndex === 0
            ? 'Market Street'
            : stageIndex === 1
              ? 'Vice Grand Hotel'
              : 'Armor Tank Yard'
          : stageIndex === 0
            ? 'West Precinct'
            : stageIndex === 1
              ? 'Central Plaza'
              : 'Fire Station HQ',
    objective: st.label,
    target: st.target,
    rewardCash: st.reward,
    rewardGems: 10 + stageIndex * 8,
    rewardXp: 160 + stageIndex * 90,
    unlockCostGems: stageIndex === 0 ? 0 : 15 + stageIndex * 10,
  }))
);

export const ACHIEVEMENTS: AchievementSpec[] = [
  {
    id: 'first_blood',
    title: 'First Contact',
    description: 'Eliminate your first hostile target.',
    metric: 'kills',
    target: 1,
    rewardCash: 150,
    rewardGems: 10,
    rewardXp: 120,
  },
  {
    id: 'enforcer_10',
    title: 'Street Enforcer',
    description: 'Eliminate 10 hostile targets.',
    metric: 'kills',
    target: 10,
    rewardCash: 600,
    rewardGems: 25,
    rewardXp: 300,
  },
  {
    id: 'veteran_25',
    title: 'City Legend',
    description: 'Eliminate 25 hostile targets.',
    metric: 'kills',
    target: 25,
    rewardCash: 1500,
    rewardGems: 50,
    rewardXp: 600,
  },
  {
    id: 'core_starter',
    title: 'Energy Scavenger',
    description: 'Collect 3 City Energy Cores.',
    metric: 'cores',
    target: 3,
    rewardCash: 300,
    rewardGems: 15,
    rewardXp: 180,
  },
  {
    id: 'core_hunter',
    title: 'Core Hunter',
    description: 'Collect 12 City Energy Cores.',
    metric: 'cores',
    target: 12,
    rewardCash: 1000,
    rewardGems: 40,
    rewardXp: 450,
  },
  {
    id: 'mission_first',
    title: 'Contract Cleared',
    description: 'Complete 1 storyline stage.',
    metric: 'missions',
    target: 1,
    rewardCash: 400,
    rewardGems: 20,
    rewardXp: 220,
  },
  {
    id: 'mission_five',
    title: 'Field Commander',
    description: 'Complete 5 storyline stages.',
    metric: 'missions',
    target: 5,
    rewardCash: 1400,
    rewardGems: 45,
    rewardXp: 500,
  },
  {
    id: 'high_speed',
    title: 'Redline Driver',
    description: 'Reach 28 m/s in a vehicle or dive.',
    metric: 'speed',
    target: 28,
    rewardCash: 350,
    rewardGems: 15,
    rewardXp: 180,
  },
  {
    id: 'high_altitude',
    title: 'Skyline Climber',
    description: 'Climb or fly above 80 m altitude.',
    metric: 'altitude',
    target: 80,
    rewardCash: 400,
    rewardGems: 20,
    rewardXp: 200,
  },
  {
    id: 'explorer_3',
    title: 'Regional Explorer',
    description: 'Visit 3 distinct biomes across the 24 km map.',
    metric: 'biomes',
    target: 3,
    rewardCash: 500,
    rewardGems: 25,
    rewardXp: 250,
  },
  {
    id: 'explorer_5',
    title: 'Archipelago Nomad',
    description: 'Visit 5 distinct biomes including ocean or islands.',
    metric: 'biomes',
    target: 5,
    rewardCash: 1200,
    rewardGems: 50,
    rewardXp: 500,
  },
  {
    id: 'arsenal_5',
    title: 'Armory Collector',
    description: 'Own 5 weapons in your inventory.',
    metric: 'weapons',
    target: 5,
    rewardCash: 750,
    rewardGems: 30,
    rewardXp: 300,
  },
  {
    id: 'bankroll',
    title: 'Big Earner',
    description: 'Hold $3,000 in Cash at once.',
    metric: 'cash',
    target: 3000,
    rewardCash: 500,
    rewardGems: 35,
    rewardXp: 280,
  },
  {
    id: 'level_5',
    title: 'Rank 5 Operator',
    description: 'Reach Player Level 5.',
    metric: 'level',
    target: 5,
    rewardCash: 1000,
    rewardGems: 40,
    rewardXp: 350,
  },
];

export const DAILY_REWARDS: DailyRewardSpec[] = [
  { day: 1, label: 'Day 1', cash: 250, gems: 10, xp: 100 },
  { day: 2, label: 'Day 2', cash: 400, gems: 15, xp: 150 },
  { day: 3, label: 'Day 3', cash: 550, gems: 20, xp: 200, bonus: 'Ammo Pack' },
  { day: 4, label: 'Day 4', cash: 750, gems: 25, xp: 250 },
  { day: 5, label: 'Day 5', cash: 1000, gems: 35, xp: 320, bonus: 'Armor Refill' },
  { day: 6, label: 'Day 6', cash: 1300, gems: 45, xp: 400 },
  { day: 7, label: 'Day 7', cash: 2200, gems: 80, xp: 650, bonus: 'Supply Chest' },
];

export const SHOP_CATALOG: ShopGearSpec[] = [
  {
    id: 'item_armor_plate',
    title: 'Tactical Armor Vest',
    description: 'Instantly restores full ballistic armor in gameplay.',
    category: 'gear',
    costCash: 150,
  },
  {
    id: 'item_medkit_pro',
    title: 'Field Trauma Medkit',
    description: 'Restores full HP and clears light combat wounds.',
    category: 'gear',
    costCash: 100,
  },
  {
    id: 'upgrade_ammo_belt',
    title: 'Extended Ammo Bandolier',
    description: 'Adds +30% extra reserve ammunition grant to every owned firearm.',
    category: 'upgrades',
    costCash: 1200,
    oneTime: true,
  },
  {
    id: 'upgrade_grapple_winch',
    title: 'Carbon Grapple Winch',
    description: 'Permanent inventory badge unlocking high-tier tactical loadout profile.',
    category: 'upgrades',
    costGems: 45,
    oneTime: true,
  },
  {
    id: 'upgrade_pilot_license',
    title: 'Coastal Charter License',
    description: 'Records marina yacht & Maverick helicopter clearance in your profile.',
    category: 'vehicles',
    costCash: 900,
    oneTime: true,
  },
  {
    id: 'vehicle_desert_rover_key',
    title: 'Mojave Rover Key',
    description: 'Collector key for Dustwater Junction highway garage.',
    category: 'vehicles',
    costGems: 60,
    oneTime: true,
  },
  {
    id: 'exchange_gems_to_cash_sm',
    title: 'Cash Bundle ($600)',
    description: 'Convert 20 Gems into $600 in-game Cash.',
    category: 'currency',
    costGems: 20,
    grantCash: 600,
  },
  {
    id: 'exchange_gems_to_cash_lg',
    title: 'Vault Cash Crate ($2,000)',
    description: 'Convert 55 Gems into $2,000 in-game Cash.',
    category: 'currency',
    costGems: 55,
    grantCash: 2000,
  },
  {
    id: 'exchange_cash_to_gems',
    title: 'Gem Mint Pack (25 Gems)',
    description: 'Convert $1,000 Cash into 25 Gems for rare unlocks.',
    category: 'currency',
    costCash: 1000,
    grantGems: 25,
  },
];

const STORE_KEY = 'ropium_app_store_v1';

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function yesterdayIsoDate(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function xpForLevel(level: number): number {
  return 250 + Math.max(0, level - 1) * 180;
}

export function applyXp(progress: PlayerProgress, amount: number): {
  next: PlayerProgress;
  leveledUp: boolean;
  newLevel: number;
} {
  let xp = progress.xp + Math.max(0, Math.round(amount));
  let level = progress.level;
  let leveledUp = false;
  let nextRewards = progress.pendingRewards;
  let nextNotes = progress.notifications;

  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
    leveledUp = true;
    const reward: RewardItem = {
      id: `lvl_${level}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `Level ${level} Promotion`,
      description: `Reached Operator Level ${level}. Bonus cash and gems ready to claim.`,
      source: 'level_up',
      cash: 200 + level * 100,
      gems: 15 + level * 5,
      xp: 0,
      createdAt: new Date().toISOString(),
      claimed: false,
    };
    nextRewards = [reward, ...nextRewards];
    nextNotes = [
      {
        id: `note_lvl_${level}_${Date.now()}`,
        title: `Level Up: Level ${level}`,
        message: `Your promotion chest ($${reward.cash} · ${reward.gems} Gems) is ready in Rewards.`,
        category: 'reward' as const,
        timestamp: new Date().toISOString(),
        read: false,
      },
      ...nextNotes,
    ].slice(0, 40);
  }

  return {
    next: {
      ...progress,
      xp,
      level,
      pendingRewards: nextRewards,
      notifications: nextNotes,
    },
    leveledUp,
    newLevel: level,
  };
}

export function buildDailyChallenges(dateStr: string): DailyChallengeProgress[] {
  return [
    {
      id: `dc_kills_${dateStr}`,
      title: 'Tactical Sweep',
      description: 'Eliminate 3 hostile targets in any mode.',
      metric: 'kills',
      target: 3,
      current: 0,
      rewardCash: 350,
      rewardGems: 15,
      rewardXp: 160,
      claimed: false,
    },
    {
      id: `dc_cores_${dateStr}`,
      title: 'Core Collection',
      description: 'Pick up 2 City Energy Cores.',
      metric: 'cores',
      target: 2,
      current: 0,
      rewardCash: 300,
      rewardGems: 12,
      rewardXp: 140,
      claimed: false,
    },
    {
      id: `dc_biomes_${dateStr}`,
      title: 'Across San Verano',
      description: 'Explore 2 distinct biomes across the 24 km map.',
      metric: 'biomes',
      target: 2,
      current: 0,
      rewardCash: 400,
      rewardGems: 18,
      rewardXp: 190,
      claimed: false,
    },
    {
      id: `dc_speed_${dateStr}`,
      title: 'Highway Blitz',
      description: 'Hit 22 m/s top speed on road, sea, or air.',
      metric: 'speed',
      target: 22,
      current: 0,
      rewardCash: 250,
      rewardGems: 10,
      rewardXp: 120,
      claimed: false,
    },
    {
      id: `dc_mission_${dateStr}`,
      title: 'Field Contract',
      description: 'Complete 1 mission stage.',
      metric: 'missions',
      target: 1,
      current: 0,
      rewardCash: 500,
      rewardGems: 25,
      rewardXp: 240,
      claimed: false,
    },
  ];
}

export function createDefaultProgress(): PlayerProgress {
  const today = todayIsoDate();
  const ownedWeapons = {} as Record<WeaponId, boolean>;
  const reserveAmmo = {} as Record<WeaponId, number>;
  (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
    ownedWeapons[id] = WEAPONS[id].startingOwned;
    reserveAmmo[id] = WEAPONS[id].startingReserve;
  });

  return {
    xp: 0,
    level: 1,
    cash: 500,
    gems: 40,
    kills: 0,
    coresCollected: 0,
    missionsCompleted: 0,
    completedLevels: [],
    levelStars: {},
    ownedWeapons,
    reserveAmmo,
    ownedItems: [],
    activeCharacter: 'vex',
    activeStoryline: 'shadow_protocol',
    bestSpeed: 0,
    bestAltitude: 0,
    visitedBiomes: ['urban'],
    totalPlaySeconds: 0,
    dailyStreak: 0,
    lastDailyClaimDate: null,
    claimedAchievements: [],
    dailyChallengeDate: today,
    dailyChallenges: buildDailyChallenges(today),
    pendingRewards: [
      {
        id: 'welcome_starter_pack',
        title: 'Starter Supply Crate',
        description: 'Welcome bonus ready to claim for your first mission.',
        source: 'daily',
        cash: 300,
        gems: 20,
        xp: 100,
        createdAt: new Date().toISOString(),
        claimed: false,
      },
    ],
    notifications: [
      {
        id: 'note_welcome',
        title: 'Welcome to ROPIUM',
        message: 'Your Starter Supply Crate and Day 1 login reward are ready to claim.',
        category: 'reward',
        timestamp: new Date().toISOString(),
        read: false,
      },
      {
        id: 'note_local_save',
        title: 'Local Device Save Active',
        message: 'All accounts, progress, and leaderboard records are stored locally on this device.',
        category: 'system',
        timestamp: new Date().toISOString(),
        read: false,
      },
    ],
    onboardingComplete: false,
    lastSavedAt: new Date().toISOString(),
  };
}

export async function hashPasswordLocal(password: string, salt: string): Promise<string> {
  const raw = `${salt}:${password}`;
  try {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(raw);
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if Web Crypto is unavailable
  }
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

export function createEmptyStore(): LocalStoreState {
  return {
    accounts: [],
    activeAccountId: null,
    progressByAccount: {},
    leaderboardRuns: [],
  };
}

export function loadLocalStore(): LocalStoreState {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      activeAccountId: parsed.activeAccountId ?? null,
      progressByAccount: parsed.progressByAccount ?? {},
      leaderboardRuns: Array.isArray(parsed.leaderboardRuns) ? parsed.leaderboardRuns : [],
    };
  } catch {
    return createEmptyStore();
  }
}

export function saveLocalStore(store: LocalStoreState): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function getAchievementMetric(progress: PlayerProgress, metric: AchievementSpec['metric']): number {
  switch (metric) {
    case 'kills':
      return progress.kills;
    case 'cores':
      return progress.coresCollected;
    case 'missions':
      return progress.missionsCompleted;
    case 'level':
      return progress.level;
    case 'cash':
      return progress.cash;
    case 'speed':
      return Math.floor(progress.bestSpeed);
    case 'altitude':
      return Math.floor(progress.bestAltitude);
    case 'biomes':
      return progress.visitedBiomes.length;
    case 'weapons':
      return (Object.keys(progress.ownedWeapons) as WeaponId[]).filter(
        (id) => progress.ownedWeapons[id]
      ).length;
    case 'streak':
      return progress.dailyStreak;
  }
}

export function getLevelUnlocked(level: LevelSpec, progress: PlayerProgress): boolean {
  if (level.stageIndex === 0) return true;
  const prevId = `${level.storylineId}_${level.stageIndex - 1}`;
  return progress.completedLevels.includes(prevId) || progress.completedLevels.includes(level.id);
}

export function getAvatarMeta(id: AvatarStyleId) {
  return AVATAR_OPTIONS.find((a) => a.id === id) ?? AVATAR_OPTIONS[0];
}
