export type UiTheme = 'dark' | 'light';
export type DrivingMode = 'pedals' | 'joystick';
export type CharacterId = 'vex' | 'kira' | 'brutus' | 'nova';
export type WeaponId = 'rope' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'railgun';
export type StorylineId = 'shadow_protocol' | 'street_king' | 'city_guardian';
export type VehicleStyle = 'sedan' | 'supercar' | 'muscle' | 'bike' | 'police' | 'heavy';

export type GraphicsQuality = 'performance' | 'balanced' | 'high';

export interface RopiumSettings {
  theme: UiTheme;
  drivingMode: DrivingMode;
  soundEnabled: boolean;
  volume: number;
  musicEnabled: boolean;
  musicVolume: number;
  graphicsQuality: GraphicsQuality;
  sensitivity: number;
  aimAssist: boolean;
}

export const DEFAULT_SETTINGS: RopiumSettings = {
  theme: 'dark',
  drivingMode: 'pedals',
  soundEnabled: true,
  volume: 0.8,
  musicEnabled: true,
  musicVolume: 0.4,
  graphicsQuality: 'balanced',
  sensitivity: 1.0,
  aimAssist: true,
};

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  codename: string;
  perk: string;
  speedMult: number;
  vehicleMult: number;
  maxHealth: number;
  maxArmor: number;
  armorColor: number;
  suitColor: number;
  accentColor: number;
  capeColor: number;
  swatch: string;
}

export const CHARACTERS: CharacterProfile[] = [
  {
    id: 'vex',
    name: 'VEX',
    codename: 'Rope Tactician',
    perk: 'Balanced mobility & precision grapple',
    speedMult: 1.0,
    vehicleMult: 1.0,
    maxHealth: 100,
    maxArmor: 100,
    armorColor: 0x1d4ed8,
    suitColor: 0x0f172a,
    accentColor: 0x38bdf8,
    capeColor: 0xb91c1c,
    swatch: '#2563eb',
  },
  {
    id: 'kira',
    name: 'KIRA',
    codename: 'Neon Ghost',
    perk: '+22% sprint & parkour agility',
    speedMult: 1.22,
    vehicleMult: 1.06,
    maxHealth: 95,
    maxArmor: 85,
    armorColor: 0x059669,
    suitColor: 0x061317,
    accentColor: 0x34d399,
    capeColor: 0x064e3b,
    swatch: '#10b981',
  },
  {
    id: 'brutus',
    name: 'BRUTUS',
    codename: 'Iron Enforcer',
    perk: '150 HP / 140 Armor heavy juggernaut',
    speedMult: 0.92,
    vehicleMult: 1.0,
    maxHealth: 150,
    maxArmor: 140,
    armorColor: 0x475569,
    suitColor: 0x18181b,
    accentColor: 0xf59e0b,
    capeColor: 0x451a03,
    swatch: '#f59e0b',
  },
  {
    id: 'nova',
    name: 'NOVA',
    codename: 'Street Racer',
    perk: '+25% supercar & moto top speed',
    speedMult: 1.12,
    vehicleMult: 1.25,
    maxHealth: 100,
    maxArmor: 90,
    armorColor: 0xdc2626,
    suitColor: 0xe2e8f0,
    accentColor: 0xfacc15,
    capeColor: 0x1e293b,
    swatch: '#ef4444',
  },
];

export function getCharacterProfile(id: CharacterId): CharacterProfile {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export interface WeaponSpec {
  id: WeaponId;
  label: string;
  fullName: string;
  isGun: boolean;
  magSize: number;
  fireInterval: number;
  damage: number;
  pellets: number;
  spread: number;
  range: number;
  tracerColor: number;
  price: number;
  ammoPackSize: number;
  ammoPackPrice: number;
  startingOwned: boolean;
  startingReserve: number;
}

export const WEAPON_ORDER: WeaponId[] = [
  'pistol',
  'smg',
  'shotgun',
  'rifle',
  'sniper',
  'railgun',
  'rope',
];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  rope: {
    id: 'rope',
    label: 'ROPE',
    fullName: 'Grapple Launcher',
    isGun: false,
    magSize: 0,
    fireInterval: 0.2,
    damage: 0,
    pellets: 0,
    spread: 0,
    range: 175,
    tracerColor: 0xf59e0b,
    price: 0,
    ammoPackSize: 0,
    ammoPackPrice: 0,
    startingOwned: true,
    startingReserve: 0,
  },
  pistol: {
    id: 'pistol',
    label: '9MM',
    fullName: '9mm Tactical Pistol',
    isGun: true,
    magSize: 15,
    fireInterval: 0.24,
    damage: 34,
    pellets: 1,
    spread: 0.012,
    range: 85,
    tracerColor: 0xfde047,
    price: 0,
    ammoPackSize: 30,
    ammoPackPrice: 60,
    startingOwned: true,
    startingReserve: 90,
  },
  smg: {
    id: 'smg',
    label: 'SMG',
    fullName: 'Vector Rapid SMG',
    isGun: true,
    magSize: 32,
    fireInterval: 0.095,
    damage: 20,
    pellets: 1,
    spread: 0.036,
    range: 70,
    tracerColor: 0xfb923c,
    price: 350,
    ammoPackSize: 64,
    ammoPackPrice: 95,
    startingOwned: true,
    startingReserve: 128,
  },
  shotgun: {
    id: 'shotgun',
    label: 'SHOTGUN',
    fullName: 'Combat Breacher',
    isGun: true,
    magSize: 8,
    fireInterval: 0.68,
    damage: 24,
    pellets: 5,
    spread: 0.085,
    range: 36,
    tracerColor: 0xf97316,
    price: 650,
    ammoPackSize: 16,
    ammoPackPrice: 110,
    startingOwned: false,
    startingReserve: 24,
  },
  rifle: {
    id: 'rifle',
    label: 'M4 RIFLE',
    fullName: 'M4 Tactical Carbine',
    isGun: true,
    magSize: 30,
    fireInterval: 0.115,
    damage: 32,
    pellets: 1,
    spread: 0.018,
    range: 145,
    tracerColor: 0xfef08a,
    price: 950,
    ammoPackSize: 60,
    ammoPackPrice: 140,
    startingOwned: false,
    startingReserve: 90,
  },
  sniper: {
    id: 'sniper',
    label: 'SNIPER',
    fullName: 'LR-308 Marksman Rifle',
    isGun: true,
    magSize: 5,
    fireInterval: 1.05,
    damage: 140,
    pellets: 1,
    spread: 0.001,
    range: 320,
    tracerColor: 0xf8fafc,
    price: 1400,
    ammoPackSize: 10,
    ammoPackPrice: 165,
    startingOwned: false,
    startingReserve: 15,
  },
  railgun: {
    id: 'railgun',
    label: 'RAILGUN',
    fullName: 'Pulse Railgun',
    isGun: true,
    magSize: 6,
    fireInterval: 0.9,
    damage: 115,
    pellets: 1,
    spread: 0.002,
    range: 195,
    tracerColor: 0x22d3ee,
    price: 2200,
    ammoPackSize: 12,
    ammoPackPrice: 240,
    startingOwned: false,
    startingReserve: 12,
  },
};

export const SHOP_PRICES = {
  armorVest: 150,
  medkit: 100,
};

export interface MissionStage {
  label: string;
  target: { x: number; z: number };
  reward: number;
}

export interface StorylineSpec {
  id: StorylineId;
  title: string;
  tagline: string;
  stages: [MissionStage, MissionStage, MissionStage];
}

export const STORYLINES: StorylineSpec[] = [
  {
    id: 'shadow_protocol',
    title: 'CENTRAL BANK HEIST',
    tagline: 'Eliminate SWAT at Central Bank, lose heat at Pay-n-Spray & escape by chopper',
    stages: [
      { label: 'M1: Eliminate 2 Bank Heist Guards', target: { x: 32, z: -96 }, reward: 500 },
      { label: "M2: Lose Heat at Pay 'n' Spray", target: { x: -16, z: 96 }, reward: 800 },
      { label: 'M3: Seize the Police Maverick', target: { x: 32, z: -32 }, reward: 1400 },
    ],
  },
  {
    id: 'street_king',
    title: 'STREET KING',
    tagline: 'Boost a muscle car or supercar, race to Vice Hotel & command the Tank Yard',
    stages: [
      { label: 'M1: Hijack a Street Car or Bike', target: { x: 6, z: 14 }, reward: 450 },
      { label: 'M2: Race to Vice Grand Hotel', target: { x: -96, z: 32 }, reward: 850 },
      { label: 'M3: Capture the Armor Tank Yard', target: { x: -32, z: -32 }, reward: 1500 },
    ],
  },
  {
    id: 'city_guardian',
    title: 'CITY GUARDIAN',
    tagline: 'Intercept rogue SWAT patrols, recover Energy Cores & extract at Fire HQ',
    stages: [
      { label: 'M1: Stop Rogue Syndicate Patrol', target: { x: -34, z: 30 }, reward: 500 },
      { label: 'M2: Collect 3 City Energy Cores', target: { x: 0, z: 0 }, reward: 900 },
      { label: 'M3: Extract at Fire Station HQ', target: { x: 96, z: -32 }, reward: 1400 },
    ],
  },
];

export function getStorylineSpec(id: StorylineId): StorylineSpec {
  return STORYLINES.find((s) => s.id === id) ?? STORYLINES[0];
}
