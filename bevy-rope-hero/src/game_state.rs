use bevy::asset::LoadState;
use bevy::prelude::*;

use crate::assets_loader::TrackedGlbAssets;
use crate::audio::{SfxEvent, SfxQueue};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum GamePhase {
    #[default]
    Loading,
    MainMenu,
    Playing,
    Settings,
    Wasted,
}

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

pub struct GameStatePlugin;

impl Plugin for GameStatePlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<GameSession>()
            .init_resource::<GameSettings>()
            .init_resource::<SelectedCharacter>()
            .init_resource::<WeaponLoadout>()
            .init_resource::<PlayerVitals>()
            .init_resource::<StoryMissionState>()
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
