use bevy::asset::LoadState;
use bevy::prelude::*;

use crate::assets_loader::TrackedGlbAssets;
use crate::audio::{SfxEvent, SfxQueue};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum GamePhase {
    #[default]
    Loading,
    MainMenu,
    Hub,
    Playing,
    Settings,
    Victory,
    Wasted,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum GraphicsQuality {
    Performance,
    #[default]
    Balanced,
    High,
}

impl GraphicsQuality {
    pub fn next(self) -> Self {
        match self {
            GraphicsQuality::Performance => GraphicsQuality::Balanced,
            GraphicsQuality::Balanced => GraphicsQuality::High,
            GraphicsQuality::High => GraphicsQuality::Performance,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            GraphicsQuality::Performance => "PERF",
            GraphicsQuality::Balanced => "BALANCED",
            GraphicsQuality::High => "HIGH",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum GameModeKind {
    #[default]
    Story,
    Sandbox,
    Naval,
    Desert,
    Survival,
}

impl GameModeKind {
    pub fn next(self) -> Self {
        match self {
            GameModeKind::Story => GameModeKind::Sandbox,
            GameModeKind::Sandbox => GameModeKind::Naval,
            GameModeKind::Naval => GameModeKind::Desert,
            GameModeKind::Desert => GameModeKind::Survival,
            GameModeKind::Survival => GameModeKind::Story,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            GameModeKind::Story => "STORY",
            GameModeKind::Sandbox => "SANDBOX",
            GameModeKind::Naval => "NAVAL",
            GameModeKind::Desert => "DESERT",
            GameModeKind::Survival => "SURVIVAL",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum HubTab {
    #[default]
    Lobby,
    Levels,
    Rewards,
    Shop,
    Profile,
}

pub const DROP_ZONES: [(&str, Vec2); 6] = [
    ("Central Plaza", Vec2::new(0.0, 0.0)),
    ("Pacific Marina", Vec2::new(-610.0, 42.0)),
    ("SVIA Airport", Vec2::new(-250.0, 412.0)),
    ("Dustwater", Vec2::new(2450.0, -35.0)),
    ("Pinecrest Peak", Vec2::new(-320.0, -2450.0)),
    ("Fort Bastion", Vec2::new(-1450.0, -1650.0)),
];

pub const GEM_CASH_EXCHANGE_GEMS: u32 = 20;
pub const GEM_CASH_EXCHANGE_CASH: u32 = 600;
pub const TOTAL_ACHIEVEMENTS: u32 = 14;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum UiTheme {
    #[default]
    Dark,
    Light,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum DrivingControlMode {
    #[default]
    Pedals,
    Joystick,
}

#[derive(Resource)]
pub struct GameSession {
    pub phase: GamePhase,
    pub load_progress: f32,
    pub load_status: String,
    pub return_to_playing: bool,
    pub respawn_pending: bool,
}

impl Default for GameSession {
    fn default() -> Self {
        Self {
            phase: GamePhase::Loading,
            load_progress: 0.0,
            load_status: "LOADING 24KM OPEN WORLD, VEHICLES & CHARACTERS...".into(),
            return_to_playing: false,
            respawn_pending: false,
        }
    }
}

#[derive(Resource)]
pub struct GameSettings {
    pub theme: UiTheme,
    pub driving_mode: DrivingControlMode,
    pub sound_enabled: bool,
    pub master_volume: f32,
    pub music_enabled: bool,
    pub music_volume: f32,
    pub graphics_quality: GraphicsQuality,
    pub look_sensitivity: f32,
    pub aim_assist: bool,
}

impl Default for GameSettings {
    fn default() -> Self {
        Self {
            theme: UiTheme::Dark,
            driving_mode: DrivingControlMode::Pedals,
            sound_enabled: true,
            master_volume: 0.8,
            music_enabled: true,
            music_volume: 0.4,
            graphics_quality: GraphicsQuality::Balanced,
            look_sensitivity: 1.0,
            aim_assist: true,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum CharacterId {
    #[default]
    Vex,
    Kira,
    Brutus,
    Nova,
}

#[derive(Clone, Copy)]
pub struct CharacterProfile {
    pub name: &'static str,
    pub codename: &'static str,
    pub speed_mult: f32,
    pub max_health: f32,
    pub max_armor: f32,
    pub vehicle_mult: f32,
}

impl CharacterId {
    pub fn next(self) -> Self {
        match self {
            CharacterId::Vex => CharacterId::Kira,
            CharacterId::Kira => CharacterId::Brutus,
            CharacterId::Brutus => CharacterId::Nova,
            CharacterId::Nova => CharacterId::Vex,
        }
    }

    pub fn profile(self) -> CharacterProfile {
        match self {
            CharacterId::Vex => CharacterProfile {
                name: "VEX",
                codename: "Rope Tactician",
                speed_mult: 1.0,
                max_health: 100.0,
                max_armor: 100.0,
                vehicle_mult: 1.0,
            },
            CharacterId::Kira => CharacterProfile {
                name: "KIRA",
                codename: "Neon Ghost",
                speed_mult: 1.22,
                max_health: 95.0,
                max_armor: 85.0,
                vehicle_mult: 1.05,
            },
            CharacterId::Brutus => CharacterProfile {
                name: "BRUTUS",
                codename: "Iron Enforcer",
                speed_mult: 0.92,
                max_health: 150.0,
                max_armor: 140.0,
                vehicle_mult: 1.0,
            },
            CharacterId::Nova => CharacterProfile {
                name: "NOVA",
                codename: "Street Racer",
                speed_mult: 1.12,
                max_health: 100.0,
                max_armor: 90.0,
                vehicle_mult: 1.25,
            },
        }
    }
}

#[derive(Resource)]
pub struct SelectedCharacter {
    pub id: CharacterId,
    pub dirty: bool,
}

impl Default for SelectedCharacter {
    fn default() -> Self {
        Self {
            id: CharacterId::Vex,
            dirty: false,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum WeaponKind {
    #[default]
    Rope,
    Pistol,
    Smg,
    Shotgun,
    Rifle,
    Sniper,
    Railgun,
}

impl WeaponKind {
    pub const ALL: [WeaponKind; 7] = [
        WeaponKind::Rope,
        WeaponKind::Pistol,
        WeaponKind::Smg,
        WeaponKind::Shotgun,
        WeaponKind::Rifle,
        WeaponKind::Sniper,
        WeaponKind::Railgun,
    ];

    pub fn index(self) -> usize {
        match self {
            WeaponKind::Rope => 0,
            WeaponKind::Pistol => 1,
            WeaponKind::Smg => 2,
            WeaponKind::Shotgun => 3,
            WeaponKind::Rifle => 4,
            WeaponKind::Sniper => 5,
            WeaponKind::Railgun => 6,
        }
    }

    pub fn next(self) -> Self {
        match self {
            WeaponKind::Rope => WeaponKind::Pistol,
            WeaponKind::Pistol => WeaponKind::Smg,
            WeaponKind::Smg => WeaponKind::Shotgun,
            WeaponKind::Shotgun => WeaponKind::Rifle,
            WeaponKind::Rifle => WeaponKind::Sniper,
            WeaponKind::Sniper => WeaponKind::Railgun,
            WeaponKind::Railgun => WeaponKind::Rope,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            WeaponKind::Rope => "ROPE",
            WeaponKind::Pistol => "9MM",
            WeaponKind::Smg => "SMG",
            WeaponKind::Shotgun => "SHOTGUN",
            WeaponKind::Rifle => "M4 RIFLE",
            WeaponKind::Sniper => "SNIPER",
            WeaponKind::Railgun => "RAILGUN",
        }
    }

    pub fn is_gun(self) -> bool {
        self != WeaponKind::Rope
    }

    pub fn fire_interval(self) -> f32 {
        match self {
            WeaponKind::Rope => 0.2,
            WeaponKind::Pistol => 0.24,
            WeaponKind::Smg => 0.095,
            WeaponKind::Shotgun => 0.68,
            WeaponKind::Rifle => 0.115,
            WeaponKind::Sniper => 1.05,
            WeaponKind::Railgun => 0.90,
        }
    }

    pub fn damage(self) -> f32 {
        match self {
            WeaponKind::Rope => 0.0,
            WeaponKind::Pistol => 34.0,
            WeaponKind::Smg => 20.0,
            WeaponKind::Shotgun => 24.0, // per pellet (5 pellets)
            WeaponKind::Rifle => 32.0,
            WeaponKind::Sniper => 140.0,
            WeaponKind::Railgun => 115.0,
        }
    }

    pub fn pellets(self) -> usize {
        match self {
            WeaponKind::Shotgun => 5,
            _ => 1,
        }
    }

    pub fn spread(self) -> f32 {
        match self {
            WeaponKind::Pistol => 0.012,
            WeaponKind::Smg => 0.036,
            WeaponKind::Shotgun => 0.085,
            WeaponKind::Rifle => 0.018,
            WeaponKind::Sniper => 0.001,
            WeaponKind::Railgun => 0.002,
            WeaponKind::Rope => 0.0,
        }
    }

    pub fn range(self) -> f32 {
        match self {
            WeaponKind::Pistol => 85.0,
            WeaponKind::Smg => 70.0,
            WeaponKind::Shotgun => 36.0,
            WeaponKind::Rifle => 145.0,
            WeaponKind::Sniper => 320.0,
            WeaponKind::Railgun => 195.0,
            WeaponKind::Rope => 175.0,
        }
    }

    pub fn mag_size(self) -> u32 {
        match self {
            WeaponKind::Rope => 0,
            WeaponKind::Pistol => 15,
            WeaponKind::Smg => 32,
            WeaponKind::Shotgun => 8,
            WeaponKind::Rifle => 30,
            WeaponKind::Sniper => 5,
            WeaponKind::Railgun => 6,
        }
    }

    pub fn price(self) -> u32 {
        match self {
            WeaponKind::Rope | WeaponKind::Pistol => 0,
            WeaponKind::Smg => 350,
            WeaponKind::Shotgun => 650,
            WeaponKind::Rifle => 950,
            WeaponKind::Sniper => 1400,
            WeaponKind::Railgun => 2200,
        }
    }

    pub fn ammo_pack_size(self) -> u32 {
        match self {
            WeaponKind::Rope => 0,
            WeaponKind::Pistol => 30,
            WeaponKind::Smg => 64,
            WeaponKind::Shotgun => 16,
            WeaponKind::Rifle => 60,
            WeaponKind::Sniper => 10,
            WeaponKind::Railgun => 12,
        }
    }

    pub fn ammo_pack_price(self) -> u32 {
        match self {
            WeaponKind::Rope => 0,
            WeaponKind::Pistol => 60,
            WeaponKind::Smg => 95,
            WeaponKind::Shotgun => 110,
            WeaponKind::Rifle => 140,
            WeaponKind::Sniper => 165,
            WeaponKind::Railgun => 240,
        }
    }

    pub fn starting_owned(self) -> bool {
        matches!(self, WeaponKind::Rope | WeaponKind::Pistol | WeaponKind::Smg)
    }

    pub fn starting_reserve(self) -> u32 {
        match self {
            WeaponKind::Rope => 0,
            WeaponKind::Pistol => 90,
            WeaponKind::Smg => 128,
            WeaponKind::Shotgun => 24,
            WeaponKind::Rifle => 90,
            WeaponKind::Sniper => 15,
            WeaponKind::Railgun => 12,
        }
    }

    pub fn tracer_color(self) -> Color {
        match self {
            WeaponKind::Pistol => Color::srgb(1.0, 0.86, 0.35),
            WeaponKind::Smg => Color::srgb(1.0, 0.65, 0.20),
            WeaponKind::Shotgun => Color::srgb(1.0, 0.40, 0.14),
            WeaponKind::Rifle => Color::srgb(1.0, 0.94, 0.54),
            WeaponKind::Sniper => Color::srgb(0.97, 0.98, 0.99),
            WeaponKind::Railgun => Color::srgb(0.16, 0.96, 1.0),
            WeaponKind::Rope => Color::srgb(0.98, 0.68, 0.14),
        }
    }
}

pub const SHOP_ARMOR_VEST_PRICE: u32 = 150;
pub const SHOP_MEDKIT_PRICE: u32 = 100;

#[derive(Clone, Copy)]
pub struct BulletTracer {
    pub start: Vec3,
    pub end: Vec3,
    pub color: Color,
    pub timer: f32,
}

#[derive(Resource)]
pub struct WeaponLoadout {
    pub active: WeaponKind,
    pub owned: [bool; 7],
    pub ammo: [u32; 7],
    pub reserve_ammo: [u32; 7],
    pub fire_cooldown: f32,
    pub reload_timer: f32,
    pub aim_held: bool,
    pub muzzle_flash_timer: f32,
    pub hit_marker_timer: f32,
    pub tracers: Vec<BulletTracer>,
}

impl Default for WeaponLoadout {
    fn default() -> Self {
        Self {
            active: WeaponKind::Pistol,
            owned: [true, true, true, false, false, false, false],
            ammo: [0, 15, 32, 8, 30, 5, 6],
            reserve_ammo: [0, 90, 128, 24, 90, 15, 12],
            fire_cooldown: 0.0,
            reload_timer: 0.0,
            aim_held: false,
            muzzle_flash_timer: 0.0,
            hit_marker_timer: 0.0,
            tracers: Vec::with_capacity(24),
        }
    }
}

impl WeaponLoadout {
    pub fn current_ammo(&self) -> u32 {
        self.ammo[self.active.index()]
    }

    pub fn current_reserve(&self) -> u32 {
        self.reserve_ammo[self.active.index()]
    }

    pub fn next_owned(&self) -> WeaponKind {
        let mut candidate = self.active.next();
        for _ in 0..WeaponKind::ALL.len() {
            if self.owned[candidate.index()] {
                return candidate;
            }
            candidate = candidate.next();
        }
        self.active
    }

    pub fn buy_weapon(&mut self, kind: WeaponKind, cash: &mut u32) -> bool {
        let idx = kind.index();
        if self.owned[idx] || *cash < kind.price() {
            return false;
        }
        *cash -= kind.price();
        self.owned[idx] = true;
        self.ammo[idx] = kind.mag_size();
        self.reserve_ammo[idx] = self.reserve_ammo[idx].max(kind.starting_reserve());
        self.active = kind;
        self.reload_timer = 0.0;
        true
    }

    pub fn buy_ammo(&mut self, kind: WeaponKind, cash: &mut u32) -> bool {
        let idx = kind.index();
        if !kind.is_gun() || !self.owned[idx] || *cash < kind.ammo_pack_price() {
            return false;
        }
        *cash -= kind.ammo_pack_price();
        self.reserve_ammo[idx] += kind.ammo_pack_size();
        true
    }

    pub fn refill_all(&mut self) {
        for w in WeaponKind::ALL {
            let idx = w.index();
            if self.owned[idx] {
                self.ammo[idx] = w.mag_size();
                if w.is_gun() {
                    self.reserve_ammo[idx] =
                        self.reserve_ammo[idx].max(w.starting_reserve().saturating_mul(2));
                }
            }
        }
        self.reload_timer = 0.0;
    }
}

#[derive(Resource)]
pub struct PlayerVitals {
    pub health: f32,
    pub max_health: f32,
    pub armor: f32,
    pub max_armor: f32,
    pub cash: u32,
    pub wanted_stars: u8,
    pub wanted_heat: f32,
    pub damage_flash: f32,
    pub wasted_timer: f32,
    pub kills: u32,
}

impl Default for PlayerVitals {
    fn default() -> Self {
        Self {
            health: 100.0,
            max_health: 100.0,
            armor: 100.0,
            max_armor: 100.0,
            cash: 500,
            wanted_stars: 0,
            wanted_heat: 0.0,
            damage_flash: 0.0,
            wasted_timer: 0.0,
            kills: 0,
        }
    }
}

impl PlayerVitals {
    pub fn apply_damage(&mut self, amount: f32) {
        if amount <= 0.0 || self.health <= 0.0 {
            return;
        }
        self.damage_flash = 0.35;
        let armor_absorb = (amount * 0.65).min(self.armor);
        self.armor = (self.armor - armor_absorb).max(0.0);
        let hp_loss = (amount - armor_absorb).max(0.0);
        self.health = (self.health - hp_loss).max(0.0);
    }

    pub fn add_wanted_heat(&mut self, heat: f32) {
        self.wanted_heat = (self.wanted_heat + heat).clamp(0.0, 100.0);
        self.wanted_stars = match self.wanted_heat as u32 {
            0..=14 => 0,
            15..=34 => 1,
            35..=54 => 2,
            55..=74 => 3,
            75..=91 => 4,
            _ => 5,
        };
    }

    pub fn sync_for_character(&mut self, profile: CharacterProfile) {
        self.max_health = profile.max_health;
        self.max_armor = profile.max_armor;
        self.health = self.health.min(self.max_health);
        self.armor = self.armor.min(self.max_armor);
    }

    pub fn respawn(&mut self, profile: CharacterProfile) {
        self.max_health = profile.max_health;
        self.max_armor = profile.max_armor;
        self.health = profile.max_health;
        self.armor = profile.max_armor * 0.5;
        self.wanted_heat = 0.0;
        self.wanted_stars = 0;
        self.damage_flash = 0.0;
        self.wasted_timer = 0.0;
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum StorylineId {
    #[default]
    ShadowProtocol,
    StreetKing,
    CityGuardian,
}

impl StorylineId {
    pub fn next(self) -> Self {
        match self {
            StorylineId::ShadowProtocol => StorylineId::StreetKing,
            StorylineId::StreetKing => StorylineId::CityGuardian,
            StorylineId::CityGuardian => StorylineId::ShadowProtocol,
        }
    }

    pub fn title(self) -> &'static str {
        match self {
            StorylineId::ShadowProtocol => "SHADOW PROTOCOL",
            StorylineId::StreetKing => "STREET KING",
            StorylineId::CityGuardian => "CITY GUARDIAN",
        }
    }

    pub fn stage_info(self, stage: u8) -> (&'static str, Vec2, u32) {
        match (self, stage) {
            (StorylineId::ShadowProtocol, 0) => (
                "M1: Raid the Central City Bank",
                Vec2::new(32.0, -96.0),
                600,
            ),
            (StorylineId::ShadowProtocol, 1) => (
                "M2: Eliminate 2 Armed SWAT Guards",
                Vec2::new(36.0, 28.0),
                900,
            ),
            (StorylineId::ShadowProtocol, _) => (
                "M3: Seize the Police Maverick Heli",
                Vec2::new(32.0, -32.0),
                1400,
            ),
            (StorylineId::StreetKing, 0) => (
                "M1: Hijack a Street Supercar",
                Vec2::new(16.0, 12.0),
                500,
            ),
            (StorylineId::StreetKing, 1) => (
                "M2: Hit the Gas Station Pay 'n' Spray",
                Vec2::new(-32.0, 96.0),
                850,
            ),
            (StorylineId::StreetKing, _) => (
                "M3: Capture the Armor Tank Yard",
                Vec2::new(-32.0, -32.0),
                1500,
            ),
            (StorylineId::CityGuardian, 0) => (
                "M1: Clear Rogue Syndicate Patrol",
                Vec2::new(-34.0, 30.0),
                550,
            ),
            (StorylineId::CityGuardian, 1) => (
                "M2: Collect 3 City Energy Cores",
                Vec2::new(0.0, 0.0),
                950,
            ),
            (StorylineId::CityGuardian, _) => (
                "M3: Reach Vice Hotel Extraction",
                Vec2::new(-96.0, 32.0),
                1600,
            ),
        }
    }
}

#[derive(Resource)]
pub struct StoryMissionState {
    pub storyline: StorylineId,
    pub stage: u8,
    pub kills_at_stage_start: u32,
    pub cores_at_stage_start: u32,
    pub completed_missions: u32,
    pub banner_text: String,
    pub banner_timer: f32,
}

impl Default for StoryMissionState {
    fn default() -> Self {
        Self {
            storyline: StorylineId::ShadowProtocol,
            stage: 0,
            kills_at_stage_start: 0,
            cores_at_stage_start: 0,
            completed_missions: 0,
            banner_text: String::new(),
            banner_timer: 0.0,
        }
    }
}

impl StoryMissionState {
    pub fn current_objective(&self) -> (&'static str, Vec2, u32) {
        self.storyline.stage_info(self.stage)
    }

    pub fn select_storyline(&mut self, storyline: StorylineId, kills: u32, cores: u32) {
        self.storyline = storyline;
        self.stage = 0;
        self.kills_at_stage_start = kills;
        self.cores_at_stage_start = cores;
        self.banner_text = format!("STORY: {}", storyline.title());
        self.banner_timer = 2.6;
    }

    pub fn advance_stage(&mut self, vitals: &mut PlayerVitals, kills: u32, cores: u32) {
        let (_, _, reward) = self.current_objective();
        vitals.cash += reward;
        self.completed_missions += 1;
        if self.stage < 2 {
            self.stage += 1;
            self.banner_text = format!("MISSION COMPLETE +${reward}");
        } else {
            self.storyline = self.storyline.next();
            self.stage = 0;
            self.banner_text = format!("STORY COMPLETE +${reward}! NEXT: {}", self.storyline.title());
        }
        self.kills_at_stage_start = kills;
        self.cores_at_stage_start = cores;
        self.banner_timer = 3.2;
    }
}

#[derive(Resource)]
pub struct PlayerProfileState {
    pub display_name: String,
    pub xp: u32,
    pub level: u32,
    pub gems: u32,
    pub daily_streak: u32,
    pub daily_claimed_today: bool,
    pub completed_levels: [bool; 9],
    pub level_stars: [u8; 9],
    pub claimed_achievements: u32,
    pub pending_cash: u32,
    pub pending_gems: u32,
    pub pending_xp: u32,
    pub pending_rewards_count: u32,
    pub unread_notifications: u32,
    pub active_mode: GameModeKind,
    pub drop_zone_index: usize,
    pub hub_tab: HubTab,
    pub level_page: u8,
    pub best_speed: u32,
    pub status_line: String,
    pub victory_title: String,
    pub victory_cash: u32,
    pub victory_gems: u32,
    pub victory_xp: u32,
    pub victory_leveled_up: bool,
    pub auto_victory_overlay: bool,
}

impl Default for PlayerProfileState {
    fn default() -> Self {
        Self {
            display_name: "Operative".into(),
            xp: 0,
            level: 1,
            gems: 65,
            daily_streak: 1,
            daily_claimed_today: false,
            completed_levels: [false; 9],
            level_stars: [0; 9],
            claimed_achievements: 0,
            pending_cash: 250,
            pending_gems: 15,
            pending_xp: 120,
            pending_rewards_count: 1,
            unread_notifications: 2,
            active_mode: GameModeKind::Story,
            drop_zone_index: 0,
            hub_tab: HubTab::Lobby,
            level_page: 0,
            best_speed: 0,
            status_line: "Local save ready".into(),
            victory_title: String::new(),
            victory_cash: 0,
            victory_gems: 0,
            victory_xp: 0,
            victory_leveled_up: false,
            auto_victory_overlay: false,
        }
    }
}

impl PlayerProfileState {
    pub fn xp_for_level(level: u32) -> u32 {
        220 + level.saturating_sub(1) * 140
    }

    pub fn add_xp(&mut self, amount: u32) -> bool {
        let prev = self.level;
        self.xp = self.xp.saturating_add(amount);
        loop {
            let need = Self::xp_for_level(self.level);
            if self.xp >= need {
                self.xp -= need;
                self.level = self.level.saturating_add(1);
            } else {
                break;
            }
        }
        self.level > prev
    }

    pub fn story_level_index(storyline: StorylineId, stage: u8) -> usize {
        let arc = match storyline {
            StorylineId::ShadowProtocol => 0,
            StorylineId::StreetKing => 1,
            StorylineId::CityGuardian => 2,
        };
        (arc * 3 + (stage.min(2) as usize)).min(8)
    }

    pub fn storyline_and_stage_for_level(idx: usize) -> (StorylineId, u8) {
        let clamped = idx.min(8);
        let storyline = match clamped / 3 {
            0 => StorylineId::ShadowProtocol,
            1 => StorylineId::StreetKing,
            _ => StorylineId::CityGuardian,
        };
        (storyline, (clamped % 3) as u8)
    }

    pub fn completed_level_count(&self) -> usize {
        self.completed_levels.iter().filter(|&&done| done).count()
    }

    pub fn claimed_achievement_count(&self) -> u32 {
        self.claimed_achievements.count_ones().min(TOTAL_ACHIEVEMENTS)
    }

    pub fn claim_daily(&mut self, vitals: &mut PlayerVitals) -> bool {
        if self.daily_claimed_today {
            self.status_line = "Daily reward already claimed".into();
            return false;
        }
        let day = ((self.daily_streak.saturating_sub(1)) % 7) + 1;
        let cash = 200 + day * 125;
        let gems = 5 + day * 4;
        let xp = 100 + day * 45;
        vitals.cash = vitals.cash.saturating_add(cash);
        self.gems = self.gems.saturating_add(gems);
        let leveled = self.add_xp(xp);
        self.daily_claimed_today = true;
        self.daily_streak = (day % 7) + 1;
        self.unread_notifications = self.unread_notifications.saturating_sub(1);
        self.status_line = if leveled {
            format!("Day {day}: +${cash} +{gems}G LV{}", self.level)
        } else {
            format!("Day {day}: +${cash} +{gems}G +{xp}XP")
        };
        true
    }

    pub fn claim_pending_rewards(&mut self, vitals: &mut PlayerVitals) -> bool {
        if self.pending_rewards_count == 0 {
            self.status_line = "Vault empty".into();
            return false;
        }
        let c = self.pending_cash;
        let g = self.pending_gems;
        let x = self.pending_xp;
        vitals.cash = vitals.cash.saturating_add(c);
        self.gems = self.gems.saturating_add(g);
        let leveled = self.add_xp(x);
        self.pending_cash = 0;
        self.pending_gems = 0;
        self.pending_xp = 0;
        self.pending_rewards_count = 0;
        self.unread_notifications = self.unread_notifications.saturating_sub(1);
        self.status_line = if leveled {
            format!("Claimed +${c} +{g}G LV{}", self.level)
        } else {
            format!("Claimed +${c} +{g}G +{x}XP")
        };
        true
    }

    pub fn claim_next_achievement(&mut self, vitals: &mut PlayerVitals, owned_guns: usize) -> bool {
        let checks: [(u32, bool, u32, u32, &str); 6] = [
            (0, self.completed_level_count() >= 1, 250, 10, "First Mission"),
            (1, vitals.kills >= 1, 200, 8, "First Contact"),
            (2, vitals.kills >= 5, 450, 15, "Enforcer"),
            (3, owned_guns >= 4, 350, 12, "Arsenal"),
            (4, self.level >= 2, 300, 12, "Level Up"),
            (5, self.completed_level_count() >= 3, 700, 25, "Arc Clear"),
        ];
        for (bit, unlocked, cash, gems, label) in checks {
            let mask = 1_u32 << bit;
            if unlocked && (self.claimed_achievements & mask) == 0 {
                self.claimed_achievements |= mask;
                vitals.cash = vitals.cash.saturating_add(cash);
                self.gems = self.gems.saturating_add(gems);
                self.status_line = format!("{label}: +${cash} +{gems}G");
                return true;
            }
        }
        self.status_line = format!(
            "Badges: {}/{}",
            self.claimed_achievement_count(),
            TOTAL_ACHIEVEMENTS
        );
        false
    }

    pub fn record_mission_completion(
        &mut self,
        storyline: StorylineId,
        stage: u8,
        title: &str,
        cash_reward: u32,
        was_full_arc: bool,
    ) {
        let idx = Self::story_level_index(storyline, stage);
        self.completed_levels[idx] = true;
        self.level_stars[idx] = self.level_stars[idx].max(if was_full_arc { 3 } else { 2 });
        let gem_reward = if was_full_arc { 35 } else { 12 };
        let xp_reward = if was_full_arc { 260 } else { 140 };
        self.gems = self.gems.saturating_add(gem_reward);
        let leveled = self.add_xp(xp_reward);
        self.pending_cash = self.pending_cash.saturating_add(cash_reward / 4);
        self.pending_gems = self.pending_gems.saturating_add(4);
        self.pending_xp = self.pending_xp.saturating_add(45);
        self.pending_rewards_count = self.pending_rewards_count.saturating_add(1);
        self.unread_notifications = self.unread_notifications.saturating_add(1);
        self.victory_title = title.to_string();
        self.victory_cash = cash_reward;
        self.victory_gems = gem_reward;
        self.victory_xp = xp_reward;
        self.victory_leveled_up = leveled;
        self.status_line = format!("Cleared {title}");
    }

    pub fn save_local_snapshot(&mut self, vitals: &PlayerVitals, settings: &GameSettings) -> bool {
        #[cfg(not(any(target_arch = "wasm32", target_os = "android")))]
        {
            let completed_mask: u32 = self
                .completed_levels
                .iter()
                .enumerate()
                .fold(0_u32, |acc, (i, &d)| if d { acc | (1 << i) } else { acc });
            let theme_id = match settings.theme {
                UiTheme::Dark => 0,
                UiTheme::Light => 1,
            };
            let gfx_id = match settings.graphics_quality {
                GraphicsQuality::Performance => 0,
                GraphicsQuality::Balanced => 1,
                GraphicsQuality::High => 2,
            };
            let data = format!(
                "level={}\nxp={}\ngems={}\ncash={}\nkills={}\nstreak={}\ndaily={}\nach={}\ncomp={}\np_cash={}\np_gems={}\np_xp={}\np_cnt={}\ntheme={}\ngfx={}\nmusic={}\n",
                self.level,
                self.xp,
                self.gems,
                vitals.cash,
                vitals.kills,
                self.daily_streak,
                u8::from(self.daily_claimed_today),
                self.claimed_achievements,
                completed_mask,
                self.pending_cash,
                self.pending_gems,
                self.pending_xp,
                self.pending_rewards_count,
                theme_id,
                gfx_id,
                u8::from(settings.music_enabled),
            );
            if std::fs::write("ropium_save.txt", data).is_ok() {
                self.status_line = "Saved to ropium_save.txt".into();
                return true;
            }
            self.status_line = "Local save failed".into();
            return false;
        }
        #[cfg(any(target_arch = "wasm32", target_os = "android"))]
        {
            let _ = (vitals, settings);
            self.status_line = "Local save unavailable on this target".into();
            false
        }
    }

    pub fn load_local_snapshot(&mut self, vitals: &mut PlayerVitals, settings: &mut GameSettings) {
        #[cfg(not(any(target_arch = "wasm32", target_os = "android")))]
        {
            let Ok(text) = std::fs::read_to_string("ropium_save.txt") else {
                return;
            };
            for line in text.lines() {
                let Some((k, v)) = line.split_once('=') else {
                    continue;
                };
                match k.trim() {
                    "level" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.level = n.max(1);
                        }
                    }
                    "xp" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.xp = n;
                        }
                    }
                    "gems" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.gems = n;
                        }
                    }
                    "cash" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            vitals.cash = n;
                        }
                    }
                    "kills" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            vitals.kills = n;
                        }
                    }
                    "streak" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.daily_streak = n.clamp(1, 7);
                        }
                    }
                    "daily" => self.daily_claimed_today = v.trim() == "1",
                    "ach" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.claimed_achievements = n;
                        }
                    }
                    "comp" => {
                        if let Ok(mask) = v.trim().parse::<u32>() {
                            for i in 0..9 {
                                self.completed_levels[i] = (mask & (1 << i)) != 0;
                                if self.completed_levels[i] && self.level_stars[i] == 0 {
                                    self.level_stars[i] = 2;
                                }
                            }
                        }
                    }
                    "p_cash" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.pending_cash = n;
                        }
                    }
                    "p_gems" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.pending_gems = n;
                        }
                    }
                    "p_xp" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.pending_xp = n;
                        }
                    }
                    "p_cnt" => {
                        if let Ok(n) = v.trim().parse::<u32>() {
                            self.pending_rewards_count = n;
                        }
                    }
                    "theme" => {
                        settings.theme = if v.trim() == "1" {
                            UiTheme::Light
                        } else {
                            UiTheme::Dark
                        };
                    }
                    "gfx" => {
                        settings.graphics_quality = match v.trim() {
                            "0" => GraphicsQuality::Performance,
                            "2" => GraphicsQuality::High,
                            _ => GraphicsQuality::Balanced,
                        };
                    }
                    "music" => settings.music_enabled = v.trim() != "0",
                    _ => {}
                }
            }
            self.status_line = "Loaded local save".into();
        }
        #[cfg(any(target_arch = "wasm32", target_os = "android"))]
        {
            let _ = (vitals, settings);
        }
    }
}

pub struct GameStatePlugin;

impl Plugin for GameStatePlugin {
    fn build(&self, app: &mut App) {
        let mut settings = GameSettings::default();
        let mut vitals = PlayerVitals::default();
        let mut profile = PlayerProfileState {
            auto_victory_overlay: true,
            ..default()
        };
        profile.load_local_snapshot(&mut vitals, &mut settings);

        app.init_resource::<GameSession>()
            .insert_resource(settings)
            .init_resource::<SelectedCharacter>()
            .init_resource::<WeaponLoadout>()
            .insert_resource(vitals)
            .init_resource::<StoryMissionState>()
            .insert_resource(profile)
            .add_systems(Update, tick_loading_and_vitals);
    }
}

pub(crate) fn tick_loading_and_vitals(
    time: Res<Time>,
    mut session: ResMut<GameSession>,
    mut vitals: ResMut<PlayerVitals>,
    mut mission: ResMut<StoryMissionState>,
    mut weapons: ResMut<WeaponLoadout>,
    selected_char: Res<SelectedCharacter>,
    mut sfx: Option<ResMut<SfxQueue>>,
    asset_server: Option<Res<AssetServer>>,
    tracked: Option<ResMut<TrackedGlbAssets>>,
) {
    let dt = time.delta_secs().min(0.05);

    if session.phase == GamePhase::Loading {
        let mut target_ratio = 1.0_f32;
        let mut all_ready = true;
        let mut loaded_count = 0_usize;
        let mut total_count = 0_usize;

        if let (Some(server), Some(mut tracker)) = (asset_server, tracked) {
            tracker.elapsed += dt;
            total_count = tracker.ids.len();
            if total_count > 0 {
                for &id in &tracker.ids {
                    let is_done = server.is_loaded_with_dependencies(id)
                        || matches!(server.get_load_state(id), Some(LoadState::Failed(_)));
                    if is_done {
                        loaded_count += 1;
                    }
                }
                let raw_ratio = loaded_count as f32 / total_count as f32;
                let timed_out = tracker.elapsed >= 12.0;
                all_ready = loaded_count >= total_count || timed_out;
                target_ratio = if all_ready { 1.0 } else { raw_ratio.min(0.96) };
            }
        }

        let step = if all_ready { dt * 1.8 } else { dt * 0.95 };
        if session.load_progress < target_ratio {
            session.load_progress = (session.load_progress + step).min(target_ratio);
        }

        if total_count > 0 {
            let stage = if session.load_progress < 0.35 {
                "LOADING 24KM OPEN WORLD & BIOMES"
            } else if session.load_progress < 0.72 {
                "LOADING VEHICLES, HELI & TANK"
            } else if !all_ready {
                "LOADING CHARACTERS & TEXTURES"
            } else {
                "WORLD READY"
            };
            session.load_status = format!("{stage} ({loaded_count}/{total_count})");
        }

        if all_ready && session.load_progress >= 0.995 {
            session.load_progress = 1.0;
            session.phase = GamePhase::MainMenu;
        }
    }

    if vitals.damage_flash > 0.0 {
        vitals.damage_flash = (vitals.damage_flash - dt).max(0.0);
    }
    if mission.banner_timer > 0.0 {
        mission.banner_timer = (mission.banner_timer - dt).max(0.0);
    }
    if weapons.muzzle_flash_timer > 0.0 {
        weapons.muzzle_flash_timer = (weapons.muzzle_flash_timer - dt).max(0.0);
    }
    if weapons.hit_marker_timer > 0.0 {
        weapons.hit_marker_timer = (weapons.hit_marker_timer - dt).max(0.0);
    }
    weapons.tracers.retain_mut(|t| {
        t.timer -= dt;
        t.timer > 0.0
    });

    if session.phase == GamePhase::Playing {
        // Slowly cool wanted heat over time when out of combat
        if vitals.wanted_heat > 0.0 {
            vitals.wanted_heat = (vitals.wanted_heat - dt * 1.15).max(0.0);
            let next_stars = match vitals.wanted_heat as u32 {
                0..=14 => 0,
                15..=34 => 1,
                35..=54 => 2,
                55..=74 => 3,
                75..=91 => 4,
                _ => 5,
            };
            vitals.wanted_stars = next_stars;
        }
        if vitals.health <= 0.0 {
            session.phase = GamePhase::Wasted;
            vitals.wasted_timer = 2.6;
            if let Some(ref mut sfx_q) = sfx {
                sfx_q.push(SfxEvent::Wasted);
            }
        }
    } else if session.phase == GamePhase::Wasted {
        vitals.wasted_timer = (vitals.wasted_timer - dt).max(0.0);
        if vitals.wasted_timer <= 0.0 {
            vitals.respawn(selected_char.id.profile());
            weapons.refill_all();
            session.respawn_pending = true;
            mission.banner_text = "RESPAWNED AT STARTING POINT".into();
            mission.banner_timer = 2.8;
            session.phase = GamePhase::Playing;
        }
    }
}
