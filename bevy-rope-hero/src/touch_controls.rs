use avian3d::prelude::LinearVelocity;
use bevy::asset::RenderAssetUsages;
use bevy::input::mouse::MouseMotion;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

use crate::city::{CoreScore, MAP_HALF_EXTENT, RADAR_HALF_EXTENT};
use crate::game_state::{
    DROP_ZONES, DrivingControlMode, GEM_CASH_EXCHANGE_CASH, GEM_CASH_EXCHANGE_GEMS, GamePhase,
    GameSession, GameSettings, HubTab, PlayerProfileState, PlayerVitals, SHOP_ARMOR_VEST_PRICE,
    SHOP_MEDKIT_PRICE, SelectedCharacter, StoryMissionState, TOTAL_ACHIEVEMENTS, UiTheme,
    WeaponKind, WeaponLoadout,
};
use crate::hero::Hero;
use crate::physics::{ActiveVehicle, RopeState, VehicleKind, WaypointState};

#[derive(Resource, Default)]
pub struct TouchInputState {
    pub move_axis: Vec2,
    pub look_delta: Vec2,
    pub rope_held: bool,
    pub reel_held: bool,
    pub ascend_held: bool,
    pub descend_held: bool,
    pub fire_held: bool,
    pub aim_held: bool,
    pub gas_held: bool,
    pub brake_held: bool,
    pub steer_left_held: bool,
    pub steer_right_held: bool,
    pub jump_queued: bool,
    pub slam_queued: bool,
    pub vehicle_toggle_queued: bool,
    pub weapon_switch_queued: bool,
    pub reload_queued: bool,
    pub horn_queued: bool,
    pub map_open: bool,
    pub build_mode: bool,
    pub build_queued: bool,
    map_pin_mode: bool,
    joystick_touch_id: Option<u64>,
    joystick_mouse_drag: bool,
    joystick_origin: Vec2,
    look_touch_id: Option<u64>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TouchZoneHit {
    MapToggle,
    SettingsToggle,
    BuildToggle,
    VehicleToggle,
    WeaponCycle,
    Primary,
    Top,
    Mid,
    Low,
    SteerLeft,
    SteerRight,
    Joystick,
    Look,
}

#[derive(Component)]
pub(crate) enum MovingDotKind {
    JoystickKnob,
    MiniMapHero,
    MiniMapMission,
    FullMapHero,
}

#[derive(Component)]
pub(crate) struct CrosshairDot;

#[derive(Component)]
pub(crate) enum LeftControlKind {
    Joystick,
    SteerPads,
}

#[derive(Component)]
pub(crate) enum OverlayKind {
    Loading,
    MainMenu,
    Hub,
    Settings,
    Victory,
    Wasted,
    MapModal,
    VehicleBtn,
    WeaponBtn,
    BuildBtn,
    DamageVignette,
}

#[derive(Component)]
pub(crate) enum HudTextKind {
    TopStats,
    MissionLine,
    Banner,
    VehicleBtn,
    WeaponBtn,
    BuildBtn,
    MapMode,
    LoadingPct,
    MenuChar,
    MenuStory,
    MenuTheme,
    SettingsTheme,
    SettingsDriving,
    SettingsAudio,
    SettingsSens,
    SettingsChar,
    SettingsStory,
    SettingsArmory,
    SettingsSupply,
    SettingsExitMenu,
    HubHeader,
    HubStatus,
    HubTab0,
    HubTab1,
    HubTab2,
    HubTab3,
    HubTab4,
    HubSlot0,
    HubSlot1,
    HubSlot2,
    HubSlot3,
    HubSlot4,
    HubSlot5,
    VictoryTitle,
    VictoryReward,
}

#[derive(Component)]
pub(crate) enum BarFillKind {
    Health,
    Armor,
    Loading,
}

#[derive(Component)]
pub(crate) enum ActionButtonLabel {
    Primary,
    Top,
    Mid,
    Low,
}

pub struct TouchControlsPlugin;

impl Plugin for TouchControlsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<TouchInputState>()
            .add_systems(Startup, spawn_touch_hud)
            .add_systems(PreUpdate, gather_mobile_touch_and_keyboard_input)
            .add_systems(
                Update,
                (
                    update_joystick_and_minimap_hud,
                    update_buttons_and_map_hud,
                    update_vitals_and_menus_hud,
                ),
            );
    }
}

/// Shared non-overlapping touch hitbox classification used by runtime input and automated tests.
pub fn classify_hud_touch(
    pos: Vec2,
    w: f32,
    h: f32,
    vehicle_btn_visible: bool,
    pedals_active: bool,
    weapon_btn_visible: bool,
) -> TouchZoneHit {
    // Top-right Live Mini-Radar Map (92x92 at right: 22, top: 18)
    if pos.x >= w - 118.0 && pos.x <= w - 14.0 && pos.y >= 10.0 && pos.y <= 116.0 {
        return TouchZoneHit::MapToggle;
    }

    // Top-right Settings button (64x34 at right: 124, top: 18)
    if pos.x >= w - 192.0 && pos.x <= w - 120.0 && pos.y >= 10.0 && pos.y <= 58.0 {
        return TouchZoneHit::SettingsToggle;
    }
    // Construction toggle, separated from settings and the radar.
    if pos.x >= w - 264.0 && pos.x <= w - 198.0 && pos.y >= 10.0 && pos.y <= 58.0 {
        return TouchZoneHit::BuildToggle;
    }

    // Contextual DRIVE / FLY / EXIT button (118x38 at right: 22, bottom: 186)
    if vehicle_btn_visible
        && pos.x >= w - 146.0
        && pos.x <= w - 16.0
        && pos.y >= h - 230.0
        && pos.y <= h - 180.0
    {
        return TouchZoneHit::VehicleToggle;
    }

    // On-foot Weapon Cycle button (66x44 at right: 184, bottom: 26)
    if weapon_btn_visible
        && pos.x >= w - 254.0
        && pos.x <= w - 180.0
        && pos.y >= h - 76.0
        && pos.y <= h - 20.0
    {
        return TouchZoneHit::WeaponCycle;
    }

    let in_circle = |right: f32, bottom: f32, size: f32| -> bool {
        let cx = w - right - size * 0.5;
        let cy = h - bottom - size * 0.5;
        pos.distance(Vec2::new(cx, cy)) <= size * 0.5 + 5.0
    };

    if in_circle(24.0, 110.0, 58.0) {
        return TouchZoneHit::Top;
    }
    if in_circle(112.0, 18.0, 58.0) {
        return TouchZoneHit::Low;
    }
    if in_circle(18.0, 18.0, 74.0) {
        return TouchZoneHit::Primary;
    }
    if in_circle(112.0, 96.0, 58.0) {
        return TouchZoneHit::Mid;
    }

    if pedals_active {
        if pos.x >= 12.0 && pos.x <= 100.0 && pos.y >= h - 108.0 && pos.y <= h - 14.0 {
            return TouchZoneHit::SteerLeft;
        }
        if pos.x >= 104.0 && pos.x <= 194.0 && pos.y >= h - 108.0 && pos.y <= h - 14.0 {
            return TouchZoneHit::SteerRight;
        }
    } else if pos.x < w * 0.42 && pos.y > h * 0.40 {
        return TouchZoneHit::Joystick;
    }

    TouchZoneHit::Look
}

/// Evaluates continuous ridged mountain elevation at world (wx, wz) for hillshaded Bevy GTA atlas.
fn sample_bevy_atlas_elev(wx: f32, wz: f32) -> f32 {
    let peaks: [(f32, f32, f32, f32); 5] = [
        (-260.0, -525.0, 145.0, 136.0),
        (-425.0, -535.0, 112.0, 108.0),
        (220.0, -545.0, 106.0, 84.0),
        (465.0, -515.0, 92.0, 72.0),
        (-135.0, -575.0, 82.0, 64.0),
    ];
    let mut h = 0.0_f32;
    let ridge_n = 1.0 - ((wx * 0.022 + wz * 0.017).sin() * (wx * 0.015 - wz * 0.026).cos()).abs();
    let detail_n = ((wx * 0.045 - wz * 0.038).sin() * 0.5 + 0.5) * 0.25;
    for &(mx, mz, mr, mh) in &peaks {
        let r2 = ((wx - mx) / mr).powi(2) + ((wz - mz) / (mr * 0.85)).powi(2);
        if r2 < 1.25 {
            let f = (1.0 - r2 / 1.25).max(0.0);
            let s = f * f * (3.0 - 2.0 * f);
            h = h.max(mh * s * (0.64 + ridge_n * 0.34 + detail_n));
        }
    }
    if wz < -340.0 {
        let north_w = ((-340.0 - wz) / 140.0).clamp(0.0, 1.0);
        let hill = (((wx * 0.012).sin() * (wz * 0.014).cos() + 0.4).max(0.0)) * 22.0 * north_w;
        h = h.max(hill);
    }
    let lx = (wx + 55.0) / 96.0;
    let lz = (wz + 515.0) / 56.0;
    let lr = (lx * lx + lz * lz).sqrt();
    if lr < 1.0 {
        h *= ((lr - 0.72) / 0.28).max(0.0);
    }
    let rd = (wx - 348.0).abs();
    if rd < 44.0 {
        h *= ((rd - 26.0) / 18.0).max(0.0);
    }
    h
}

/// Generates a crisp 384x384 NW-lit hillshaded GTA bird's-eye cartographic atlas texture
/// (Pacific Ocean bathymetry, Golden Palm Beach, Del Verano Pier, hillshaded Sierra Kronos mountains,
/// Verano River & Mirror Lake, Airport Runway 09L/27R, Port Docks, I-95 Ring Freeway & Avenues).
fn create_gta_atlas_image() -> Image {
    let size = 384_u32;
    let mut data = vec![0_u8; (size * size * 4) as usize];
    let half = size as f32 * 0.5;
    let inv_half = (MAP_HALF_EXTENT * (98.0 / 88.0)) / half;
    let cell_w = inv_half * 2.0;

    let mut elev = vec![0.0_f32; (size * size) as usize];
    for py in 0..size {
        let wz = (py as f32 - half) * inv_half;
        for px in 0..size {
            let wx = (px as f32 - half) * inv_half;
            elev[(py * size + px) as usize] = sample_bevy_atlas_elev(wx, wz);
        }
    }

    for py in 0..size {
        let wz = (py as f32 - half) * inv_half;
        for px in 0..size {
            let wx = (px as f32 - half) * inv_half;
            let e_idx = (py * size + px) as usize;
            let h = elev[e_idx];

            // Default: deep Pacific Ocean bathymetry
            let dist_c = (wx * wx + wz * wz).sqrt() / 1020.0;
            let mut col: [u8; 3] = [
                (26.0 - dist_c * 10.0).clamp(12.0, 32.0) as u8,
                (68.0 - dist_c * 22.0).clamp(38.0, 76.0) as u8,
                (104.0 - dist_c * 28.0).clamp(64.0, 114.0) as u8,
            ];

            let coast_n = ((wx * 0.018).sin() + (wz * 0.021).cos()) * 12.0;
            let in_island = wx >= -555.0 + coast_n
                && wx <= 618.0 + coast_n * 0.6
                && wz >= -610.0 + coast_n * 0.6
                && wz <= 565.0 + coast_n * 0.5;
            let in_shallows = wx >= -592.0 + coast_n
                && wx <= 650.0 + coast_n * 0.6
                && wz >= -642.0 + coast_n * 0.6
                && wz <= 598.0 + coast_n * 0.5;
            if in_shallows && !in_island {
                col = [42, 102, 138];
            }

            if in_island {
                // NW-lit directional hillshading normal
                let hl = elev[(py * size + px.saturating_sub(1)) as usize];
                let hr = elev[(py * size + (px + 1).min(size - 1)) as usize];
                let hu = elev[(py.saturating_sub(1) * size + px) as usize];
                let hd = elev[((py + 1).min(size - 1) * size + px) as usize];
                let nx = -(hr - hl) / cell_w;
                let nz = -(hd - hu) / cell_w;
                let inv_len = 1.0 / (nx * nx + 1.0 + nz * nz).sqrt();
                let ndotl = ((nx * -0.62 + 0.56 + nz * -0.55) * inv_len).max(0.28);
                let shade = 0.64 + ndotl * 0.54;
                let grain = (((px.wrapping_mul(374761393) ^ py.wrapping_mul(668265263)) & 0x1f) as f32 - 16.0) * 0.45;

                // Desaturated realistic satellite/atlas biome base
                let (mut r, mut g, mut b) = if wz < -345.0 {
                    (104.0_f32, 122.0_f32, 88.0_f32)
                } else if wx < -455.0 && wz < 385.0 {
                    (206.0, 186.0, 140.0)
                } else if wx >= 374.0 && wz < 335.0 {
                    (112.0, 116.0, 122.0)
                } else if wz >= 375.0 && wx < 220.0 {
                    (102.0, 108.0, 116.0)
                } else if wx >= 385.0 && wz >= 335.0 {
                    (106.0, 110.0, 118.0)
                } else if (wx + 96.0).abs() < 22.0 && (wz + 32.0).abs() < 22.0
                    || (wx - 96.0).abs() < 22.0 && (wz + 96.0).abs() < 22.0
                {
                    (96.0, 134.0, 82.0)
                } else {
                    (132.0, 138.0, 146.0)
                };

                // Subtle downtown building block footprints
                if wx.abs() < 268.0 && wz.abs() < 268.0 {
                    let gx = ((wx + 320.0) % 64.0) - 32.0;
                    let gz = ((wz + 320.0) % 64.0) - 32.0;
                    if gx.abs() < 16.0 && gz.abs() < 16.0 {
                        r -= 16.0;
                        g -= 16.0;
                        b -= 14.0;
                    }
                }

                // Elevation strata (granite cliffs & alpine snow)
                if h > 16.0 {
                    if h > 88.0 {
                        let t = ((h - 88.0) / 36.0).clamp(0.0, 1.0);
                        r = r * (1.0 - t) + 212.0 * t;
                        g = g * (1.0 - t) + 216.0 * t;
                        b = b * (1.0 - t) + 220.0 * t;
                    } else {
                        let t = ((h - 16.0) / 52.0).clamp(0.0, 1.0);
                        r = r * (1.0 - t) + 138.0 * t;
                        g = g * (1.0 - t) + 134.0 * t;
                        b = b * (1.0 - t) + 126.0 * t;
                    }
                }

                r = r * shade + grain;
                g = g * shade + grain;
                b = b * shade + grain;

                // Subtle topographic contour isolines every 24m
                if h > 16.0 && (h % 24.0) < 1.5 {
                    r *= 0.84;
                    g *= 0.84;
                    b *= 0.84;
                }
                col = [
                    r.clamp(20.0, 240.0) as u8,
                    g.clamp(24.0, 242.0) as u8,
                    b.clamp(24.0, 244.0) as u8,
                ];

                // Mirror Lake (-55, -515)
                let lx = (wx + 55.0) / 82.0;
                let lz = (wz + 515.0) / 44.0;
                if lx * lx + lz * lz <= 1.0 {
                    col = [36, 102, 144];
                }

                // Verano River channel (X = 348, width 52m)
                if (wx - 348.0).abs() <= 26.0 {
                    col = [34, 98, 140];
                }

                // Airport Runway 09L/27R (Z = 488, X = -410..150)
                if wx >= -410.0 && wx <= 150.0 && (wz - 488.0).abs() <= 17.0 {
                    col = [36, 40, 46];
                    if (wz - 488.0).abs() <= 2.2 && (((wx + 410.0) as i32 / 18) % 2 == 0) {
                        col = [235, 240, 246];
                    }
                }
            }

            // Del Verano Pier jutting into Pacific
            if wx >= -658.0 && wx <= -525.0 && (wz - 64.0).abs() <= 8.5 {
                col = [152, 118, 80];
            }

            // Urban Avenue Grid (9x9 avenues at -256..256 step 64) with dark casing
            if wx.abs() <= 270.0 && wz.abs() <= 270.0 {
                let near_x = ((wx + 320.0) % 64.0).min(64.0 - ((wx + 320.0) % 64.0));
                let near_z = ((wz + 320.0) % 64.0).min(64.0 - ((wz + 320.0) % 64.0));
                if near_x < 4.2 || near_z < 4.2 {
                    col = [236, 240, 244];
                } else if near_x < 6.4 || near_z < 6.4 {
                    col = [68, 76, 86];
                }
            }

            // Interstate I-95 Ring Freeway, I-10 Liberty Blvd, US-1 Verano Pkwy & Connectors
            let on_i95_ns = ((wx + 448.0).abs() < 6.5 || (wx - 448.0).abs() < 6.5)
                && wz >= -454.0
                && wz <= 358.0;
            let on_i95_ew = ((wz + 448.0).abs() < 6.5 || (wz - 352.0).abs() < 6.5)
                && wx >= -454.0
                && wx <= 454.0;
            let on_main_arterial = (wx.abs() < 6.0 && wz >= -450.0 && wz <= 355.0)
                || (wz.abs() < 6.0 && wx >= -450.0 && wx <= 454.0);
            let on_bridge = (wx - 348.0).abs() <= 34.0
                && ((wz + 448.0).abs() < 7.5
                    || (wz + 192.0).abs() < 7.5
                    || wz.abs() < 8.5
                    || (wz - 192.0).abs() < 7.5
                    || (wz - 352.0).abs() < 7.5);
            let on_connector = ((wx + 192.0).abs() < 5.5 && wz >= 256.0 && wz <= 488.0)
                || ((wx - 448.0).abs() < 5.5 && wz >= 352.0 && wz <= 540.0);

            if on_i95_ns || on_i95_ew || on_main_arterial || on_connector {
                let in_tunnel = (wz + 448.0).abs() < 6.5 && wx >= -335.0 && wx <= -185.0;
                if in_tunnel {
                    if ((wx as i32).abs() / 12) % 2 == 0 {
                        col = [232, 186, 84];
                    } else {
                        col = [78, 76, 70];
                    }
                } else {
                    col = [228, 158, 48];
                }
            }
            if on_bridge {
                col = [244, 192, 74];
            }

            let idx = ((py * size + px) * 4) as usize;
            data[idx] = col[0];
            data[idx + 1] = col[1];
            data[idx + 2] = col[2];
            data[idx + 3] = 255;
        }
    }

    Image::new(
        Extent3d {
            width: size,
            height: size,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        data,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::RENDER_WORLD,
    )
}

fn spawn_touch_hud(mut commands: Commands, mut images: ResMut<Assets<Image>>) {
    let atlas_img = images.add(create_gta_atlas_image());
    // Red hit/damage flash vignette border
    commands.spawn((
        OverlayKind::DamageVignette,
        Visibility::Hidden,
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(0.0),
            right: Val::Px(0.0),
            top: Val::Px(0.0),
            bottom: Val::Px(0.0),
            border: UiRect::all(Val::Px(8.0)),
            ..default()
        },
        BorderColor::all(Color::srgba(0.95, 0.14, 0.18, 0.72)),
        BackgroundColor(Color::srgba(0.95, 0.12, 0.16, 0.12)),
    ));

    // Top-left ROPIUM status, HP/Armor bars, and active Mission objective
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(18.0),
                top: Val::Px(14.0),
                flex_direction: FlexDirection::Column,
                row_gap: Val::Px(4.0),
                padding: UiRect::axes(Val::Px(10.0), Val::Px(7.0)),
                border: UiRect::all(Val::Px(1.5)),
                border_radius: BorderRadius::all(Val::Px(8.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.10, 0.90, 0.62, 0.55)),
            BackgroundColor(Color::srgba(0.03, 0.06, 0.11, 0.80)),
        ))
        .with_children(|hud| {
            hud.spawn((
                HudTextKind::TopStats,
                Text::new("ROPIUM · VEX · $500 · 0 m/s"),
                TextFont::from_font_size(12.5),
                TextColor(Color::srgb(0.94, 0.98, 1.0)),
            ));

            // HP + Armor bars row
            hud.spawn(Node {
                flex_direction: FlexDirection::Row,
                column_gap: Val::Px(8.0),
                align_items: AlignItems::Center,
                ..default()
            })
            .with_children(|bars| {
                // Health Bar
                bars.spawn((
                    Node {
                        width: Val::Px(96.0),
                        height: Val::Px(7.0),
                        border_radius: BorderRadius::all(Val::Px(3.0)),
                        overflow: Overflow::clip(),
                        ..default()
                    },
                    BackgroundColor(Color::srgba(0.14, 0.20, 0.28, 0.9)),
                ))
                .with_child((
                    BarFillKind::Health,
                    Node {
                        width: Val::Percent(100.0),
                        height: Val::Percent(100.0),
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.10, 0.86, 0.48)),
                ));

                // Armor Bar
                bars.spawn((
                    Node {
                        width: Val::Px(76.0),
                        height: Val::Px(7.0),
                        border_radius: BorderRadius::all(Val::Px(3.0)),
                        overflow: Overflow::clip(),
                        ..default()
                    },
                    BackgroundColor(Color::srgba(0.14, 0.20, 0.28, 0.9)),
                ))
                .with_child((
                    BarFillKind::Armor,
                    Node {
                        width: Val::Percent(100.0),
                        height: Val::Percent(100.0),
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.16, 0.78, 0.98)),
                ));
            });

            hud.spawn((
                HudTextKind::MissionLine,
                Text::new("M1: Hack the Plaza Relay Beacon"),
                TextFont::from_font_size(11.0),
                TextColor(Color::srgb(0.98, 0.82, 0.24)),
            ));
        });

    // Top-center Mission Complete / Storyline Banner
    commands.spawn((
        HudTextKind::Banner,
        Text::new(""),
        TextFont::from_font_size(15.0),
        TextColor(Color::srgb(0.18, 1.0, 0.66)),
        Node {
            position_type: PositionType::Absolute,
            left: Val::Percent(50.0),
            top: Val::Px(18.0),
            margin: UiRect::left(Val::Px(-120.0)),
            ..default()
        },
    ));

    // Top-right Settings button (64x34 at right: 124, top: 18)
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(124.0),
                top: Val::Px(18.0),
                width: Val::Px(64.0),
                height: Val::Px(34.0),
                border: UiRect::all(Val::Px(1.5)),
                border_radius: BorderRadius::all(Val::Px(8.0)),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(0.16, 0.92, 0.64, 0.78)),
            BackgroundColor(Color::srgba(0.04, 0.08, 0.14, 0.88)),
        ))
        .with_child((
            Text::new("MENU"),
            TextFont::from_font_size(11.0),
            TextColor(Color::srgb(0.24, 0.96, 0.72)),
        ));

    // Top-right Always-Visible Live Mini-Radar Map (92x92 at right: 22, top: 18)
    let mini_size = 92.0_f32;
    let mini_half = mini_size * 0.5;
    let mini_scale = 40.0_f32;
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(22.0),
                top: Val::Px(18.0),
                width: Val::Px(mini_size),
                height: Val::Px(mini_size),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(12.0)),
                overflow: Overflow::clip(),
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.72, 0.14, 0.90)),
            BackgroundColor(Color::srgba(0.05, 0.09, 0.17, 0.90)),
        ))
        .with_children(|radar| {
            // Procedural 384x384 GTA San Verano & Bay County cartographic atlas backdrop
            radar.spawn((
                ImageNode::new(atlas_img.clone()),
                Node {
                    position_type: PositionType::Absolute,
                    left: Val::Px(0.0),
                    top: Val::Px(0.0),
                    width: Val::Px(mini_size),
                    height: Val::Px(mini_size),
                    ..default()
                },
            ));

            // Regional Helipads (Downtown, Airport, Port Verano)
            for &(px, pz) in &[(32.0_f32, -32.0_f32), (-250.0, 412.0), (492.0, 455.0)] {
                let hx = mini_half + (px / RADAR_HALF_EXTENT) * mini_scale;
                let hz = mini_half + (pz / RADAR_HALF_EXTENT) * mini_scale;
                radar.spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        left: Val::Px(hx - 3.0),
                        top: Val::Px(hz - 3.0),
                        width: Val::Px(6.0),
                        height: Val::Px(6.0),
                        border_radius: BorderRadius::MAX,
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.10, 0.90, 0.56)),
                ));
            }

            // Regional Armor Tank Depots (Downtown, Eastside Industrial, Kronos Base)
            for &(px, pz) in &[(-32.0_f32, -32.0_f32), (480.0, -224.0), (-160.0, -384.0)] {
                let tx = mini_half + (px / RADAR_HALF_EXTENT) * mini_scale;
                let tz = mini_half + (pz / RADAR_HALF_EXTENT) * mini_scale;
                radar.spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        left: Val::Px(tx - 3.0),
                        top: Val::Px(tz - 3.0),
                        width: Val::Px(6.0),
                        height: Val::Px(6.0),
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.98, 0.62, 0.08)),
                ));
            }

            // Live Mission gold beacon dot
            radar.spawn((
                MovingDotKind::MiniMapMission,
                Node {
                    position_type: PositionType::Absolute,
                    left: Val::Px(mini_half - 4.0),
                    top: Val::Px(mini_half - 4.0),
                    width: Val::Px(8.0),
                    height: Val::Px(8.0),
                    border_radius: BorderRadius::MAX,
                    ..default()
                },
                BackgroundColor(Color::srgb(1.0, 0.84, 0.16)),
            ));

            // Live cyan Hero dot
            radar.spawn((
                MovingDotKind::MiniMapHero,
                Node {
                    position_type: PositionType::Absolute,
                    left: Val::Px(mini_half - 4.0),
                    top: Val::Px(mini_half - 4.0),
                    width: Val::Px(8.0),
                    height: Val::Px(8.0),
                    border_radius: BorderRadius::MAX,
                    ..default()
                },
                BackgroundColor(Color::srgb(0.22, 0.92, 1.0)),
            ));

            radar
                .spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        left: Val::Px(0.0),
                        right: Val::Px(0.0),
                        bottom: Val::Px(0.0),
                        height: Val::Px(18.0),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BackgroundColor(Color::srgba(0.04, 0.06, 0.12, 0.85)),
                ))
                .with_child((
                    Text::new("MAP"),
                    TextFont::from_font_size(10.0),
                    TextColor(Color::srgb(0.98, 0.78, 0.25)),
                ));
        });

    // Center aim crosshair
    commands.spawn((
        CrosshairDot,
        Node {
            position_type: PositionType::Absolute,
            left: Val::Percent(50.0),
            top: Val::Percent(50.0),
            width: Val::Px(10.0),
            height: Val::Px(10.0),
            margin: UiRect {
                left: Val::Px(-5.0),
                top: Val::Px(-5.0),
                ..default()
            },
            border_radius: BorderRadius::MAX,
            border: UiRect::all(Val::Px(2.0)),
            ..default()
        },
        BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.72)),
        BackgroundColor::DEFAULT,
    ));

    // Bottom-left Virtual Analog Thumbstick (on foot / heli / Joystick driving mode)
    commands
        .spawn((
            LeftControlKind::Joystick,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(22.0),
                bottom: Val::Px(18.0),
                width: Val::Px(128.0),
                height: Val::Px(128.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::MAX,
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.34)),
            BackgroundColor(Color::srgba(0.05, 0.08, 0.14, 0.56)),
        ))
        .with_child((
            MovingDotKind::JoystickKnob,
            Node {
                width: Val::Px(48.0),
                height: Val::Px(48.0),
                border_radius: BorderRadius::MAX,
                border: UiRect::all(Val::Px(2.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.75, 0.25, 0.95)),
            BackgroundColor(Color::srgba(0.96, 0.62, 0.05, 0.88)),
        ));

    // Bottom-left True GTA Driving Steering Paddles (< / >)
    commands
        .spawn((
            LeftControlKind::SteerPads,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(20.0),
                bottom: Val::Px(24.0),
                flex_direction: FlexDirection::Row,
                column_gap: Val::Px(16.0),
                ..default()
            },
        ))
        .with_children(|row| {
            for label in ["<", ">"] {
                row.spawn((
                    Node {
                        width: Val::Px(74.0),
                        height: Val::Px(74.0),
                        border: UiRect::all(Val::Px(2.0)),
                        border_radius: BorderRadius::all(Val::Px(14.0)),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BorderColor::all(Color::srgba(0.18, 0.94, 0.68, 0.85)),
                    BackgroundColor(Color::srgba(0.05, 0.10, 0.18, 0.84)),
                ))
                .with_child((
                    Text::new(label),
                    TextFont::from_font_size(28.0),
                    TextColor(Color::srgb(0.92, 0.98, 1.0)),
                ));
            }
        });

    // Contextual DRIVE / FLY / EXIT Vehicle Button
    commands
        .spawn((
            OverlayKind::VehicleBtn,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(22.0),
                bottom: Val::Px(186.0),
                width: Val::Px(118.0),
                height: Val::Px(38.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(10.0)),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(0.65, 1.0, 0.82, 0.9)),
            BackgroundColor(Color::srgba(0.08, 0.78, 0.50, 0.92)),
        ))
        .with_child((
            HudTextKind::VehicleBtn,
            Text::new("DRIVE"),
            TextFont::from_font_size(12.0),
            TextColor(Color::srgb(0.03, 0.06, 0.10)),
        ));

    // On-foot Weapon Switch / Ammo button (right: 184, bottom: 26)
    commands
        .spawn((
            OverlayKind::WeaponBtn,
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(184.0),
                bottom: Val::Px(26.0),
                width: Val::Px(66.0),
                height: Val::Px(44.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(10.0)),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(0.18, 0.92, 0.98, 0.85)),
            BackgroundColor(Color::srgba(0.06, 0.11, 0.20, 0.88)),
        ))
        .with_child((
            HudTextKind::WeaponBtn,
            Text::new("9MM 15"),
            TextFont::from_font_size(11.0),
            TextColor(Color::srgb(0.92, 0.98, 1.0)),
        ));

    // Construction mode toggle, top-right beside settings.
    commands
        .spawn((
            OverlayKind::BuildBtn,
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(198.0),
                top: Val::Px(18.0),
                width: Val::Px(58.0),
                height: Val::Px(34.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(9.0)),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(0.94, 0.74, 0.25, 0.9)),
            BackgroundColor(Color::srgba(0.08, 0.14, 0.20, 0.92)),
        ))
        .with_child((
            HudTextKind::BuildBtn,
            Text::new("BUILD"),
            TextFont::from_font_size(11.0),
            TextColor(Color::srgb(0.96, 0.90, 0.70)),
        ));

    // Bottom-right non-overlapping thumb-zone action buttons
    let buttons = [
        (
            ActionButtonLabel::Primary,
            "FIRE",
            18.0,
            18.0,
            74.0,
            Color::srgba(0.96, 0.62, 0.05, 0.92),
        ),
        (
            ActionButtonLabel::Top,
            "JUMP",
            24.0,
            110.0,
            58.0,
            Color::srgba(0.14, 0.56, 0.92, 0.90),
        ),
        (
            ActionButtonLabel::Mid,
            "AIM",
            112.0,
            96.0,
            58.0,
            Color::srgba(0.06, 0.72, 0.84, 0.90),
        ),
        (
            ActionButtonLabel::Low,
            "SLAM",
            112.0,
            18.0,
            58.0,
            Color::srgba(0.94, 0.34, 0.12, 0.92),
        ),
    ];

    for (kind, label, right_px, bottom_px, size_px, bg) in buttons {
        commands
            .spawn((
                Node {
                    position_type: PositionType::Absolute,
                    right: Val::Px(right_px),
                    bottom: Val::Px(bottom_px),
                    width: Val::Px(size_px),
                    height: Val::Px(size_px),
                    border: UiRect::all(Val::Px(2.0)),
                    border_radius: BorderRadius::MAX,
                    justify_content: JustifyContent::Center,
                    align_items: AlignItems::Center,
                    ..default()
                },
                BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.48)),
                BackgroundColor(bg),
            ))
            .with_child((
                kind,
                Text::new(label),
                TextFont::from_font_size(12.0),
                TextColor(Color::srgb(0.04, 0.06, 0.1)),
            ));
    }

    // Compact Interactive 6x6 City Map Overlay (272x276)
    let box_size = 196.0_f32;
    let box_half = box_size * 0.5;
    let box_scale = 88.0_f32;
    commands
        .spawn((
            OverlayKind::MapModal,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(272.0),
                height: Val::Px(276.0),
                margin: UiRect {
                    left: Val::Px(-136.0),
                    top: Val::Px(-138.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                padding: UiRect::all(Val::Px(10.0)),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(12.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.72, 0.14, 0.85)),
            BackgroundColor(Color::srgba(0.04, 0.07, 0.14, 0.96)),
        ))
        .with_children(|panel| {
            panel
                .spawn(Node {
                    width: Val::Percent(100.0),
                    height: Val::Px(28.0),
                    justify_content: JustifyContent::SpaceBetween,
                    align_items: AlignItems::Center,
                    ..default()
                })
                .with_children(|hdr| {
                    hdr.spawn((
                        HudTextKind::MapMode,
                        Text::new("TAP MAP: TELEPORT (TAP: PIN)"),
                        TextFont::from_font_size(10.5),
                        TextColor(Color::srgb(0.95, 0.97, 1.0)),
                    ));
                    hdr.spawn((
                        Node {
                            width: Val::Px(26.0),
                            height: Val::Px(24.0),
                            border_radius: BorderRadius::all(Val::Px(6.0)),
                            justify_content: JustifyContent::Center,
                            align_items: AlignItems::Center,
                            ..default()
                        },
                        BackgroundColor(Color::srgb(0.88, 0.24, 0.28)),
                    ))
                    .with_child((
                        Text::new("X"),
                        TextFont::from_font_size(12.0),
                        TextColor(Color::WHITE),
                    ));
                });

            panel
                .spawn((
                    Node {
                        margin: UiRect::top(Val::Px(8.0)),
                        width: Val::Px(box_size),
                        height: Val::Px(box_size),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BorderColor::all(Color::srgba(0.5, 0.65, 0.82, 0.55)),
                    BackgroundColor(Color::srgb(0.07, 0.11, 0.20)),
                ))
                .with_children(|map_box| {
                    // Procedural 384x384 GTA bird's-eye cartographic atlas
                    map_box.spawn((
                        ImageNode::new(atlas_img),
                        Node {
                            position_type: PositionType::Absolute,
                            left: Val::Px(0.0),
                            top: Val::Px(0.0),
                            width: Val::Px(box_size),
                            height: Val::Px(box_size),
                            ..default()
                        },
                    ));

                    // Clean GTA Regional POI Badges (Helipads, Tank Depots, Police, Airport, Port, Kronos Tunnel)
                    let poi_badges: [(&str, f32, f32, Color); 8] = [
                        ("H", 32.0, -32.0, Color::srgb(0.08, 0.82, 0.52)),
                        ("H", -250.0, 412.0, Color::srgb(0.08, 0.82, 0.52)),
                        ("H", 492.0, 455.0, Color::srgb(0.08, 0.82, 0.52)),
                        ("T", -32.0, -32.0, Color::srgb(0.96, 0.62, 0.08)),
                        ("T", 480.0, -224.0, Color::srgb(0.96, 0.62, 0.08)),
                        ("P", 32.0, 32.0, Color::srgb(0.24, 0.56, 0.96)),
                        ("A", -130.0, 488.0, Color::srgb(0.22, 0.84, 0.94)),
                        ("M", -260.0, -525.0, Color::srgb(0.76, 0.78, 0.84)),
                    ];
                    for &(tag, wx, wz, bg) in &poi_badges {
                        let px = box_half + (wx / MAP_HALF_EXTENT) * box_scale;
                        let pz = box_half + (wz / MAP_HALF_EXTENT) * box_scale;
                        map_box
                            .spawn((
                                Node {
                                    position_type: PositionType::Absolute,
                                    left: Val::Px(px - 7.5),
                                    top: Val::Px(pz - 7.5),
                                    width: Val::Px(15.0),
                                    height: Val::Px(15.0),
                                    border_radius: BorderRadius::MAX,
                                    justify_content: JustifyContent::Center,
                                    align_items: AlignItems::Center,
                                    ..default()
                                },
                                BackgroundColor(bg),
                            ))
                            .with_child((
                                Text::new(tag),
                                TextFont::from_font_size(9.0),
                                TextColor(Color::srgb(0.02, 0.05, 0.08)),
                            ));
                    }

                    map_box.spawn((
                        MovingDotKind::FullMapHero,
                        Node {
                            position_type: PositionType::Absolute,
                            left: Val::Px(box_half - 5.0),
                            top: Val::Px(box_half - 5.0),
                            width: Val::Px(10.0),
                            height: Val::Px(10.0),
                            border_radius: BorderRadius::MAX,
                            ..default()
                        },
                        BackgroundColor(Color::srgb(0.22, 0.92, 1.0)),
                    ));
                });

            panel.spawn((
                Text::new("H=Heli  T=Tank  P=Police  A=Airport  M=Kronos"),
                TextFont::from_font_size(9.5),
                TextColor(Color::srgb(0.68, 0.78, 0.90)),
                Node {
                    margin: UiRect::top(Val::Px(6.0)),
                    ..default()
                },
            ));
        });

    // ROPIUM Hacker Loading Screen Overlay
    commands
        .spawn((
            OverlayKind::Loading,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(0.0),
                right: Val::Px(0.0),
                top: Val::Px(0.0),
                bottom: Val::Px(0.0),
                flex_direction: FlexDirection::Column,
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                row_gap: Val::Px(12.0),
                ..default()
            },
            BackgroundColor(Color::srgb(0.02, 0.04, 0.07)),
        ))
        .with_children(|root| {
            root.spawn((
                Text::new("ROPIUM"),
                TextFont::from_font_size(40.0),
                TextColor(Color::srgb(0.14, 0.98, 0.64)),
            ));
            root.spawn((
                Text::new("[ STREAMING 3D METROPOLIS, VEHICLES & CHARACTERS ]"),
                TextFont::from_font_size(12.0),
                TextColor(Color::srgb(0.58, 0.78, 0.74)),
            ));
            root.spawn((
                Node {
                    width: Val::Px(260.0),
                    height: Val::Px(10.0),
                    border: UiRect::all(Val::Px(1.5)),
                    border_radius: BorderRadius::all(Val::Px(4.0)),
                    overflow: Overflow::clip(),
                    ..default()
                },
                BorderColor::all(Color::srgba(0.14, 0.98, 0.64, 0.75)),
                BackgroundColor(Color::srgb(0.06, 0.10, 0.15)),
            ))
            .with_child((
                BarFillKind::Loading,
                Node {
                    width: Val::Percent(10.0),
                    height: Val::Percent(100.0),
                    ..default()
                },
                BackgroundColor(Color::srgb(0.14, 0.98, 0.64)),
            ));
            root.spawn((
                HudTextKind::LoadingPct,
                Text::new("LOADING 0%"),
                TextFont::from_font_size(12.0),
                TextColor(Color::srgb(0.82, 0.96, 0.90)),
            ));
        });

    // ROPIUM Hacker Main Menu Overlay (340x280 centered panel)
    commands
        .spawn((
            OverlayKind::MainMenu,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(340.0),
                height: Val::Px(280.0),
                margin: UiRect {
                    left: Val::Px(-170.0),
                    top: Val::Px(-140.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                justify_content: JustifyContent::SpaceBetween,
                padding: UiRect::all(Val::Px(16.0)),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(12.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.14, 0.98, 0.64, 0.85)),
            BackgroundColor(Color::srgba(0.03, 0.06, 0.10, 0.92)),
        ))
        .with_children(|panel| {
            panel.spawn((
                Text::new("ROPIUM"),
                TextFont::from_font_size(24.0),
                TextColor(Color::srgb(0.14, 0.98, 0.64)),
            ));

            // Row 1: PLAY
            panel
                .spawn((
                    Node {
                        width: Val::Percent(100.0),
                        height: Val::Px(42.0),
                        border_radius: BorderRadius::all(Val::Px(8.0)),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.08, 0.84, 0.54)),
                ))
                .with_child((
                    Text::new("PLAY NOW"),
                    TextFont::from_font_size(15.0),
                    TextColor(Color::srgb(0.02, 0.06, 0.08)),
                ));

            // Row 2: AGENT select
            panel
                .spawn((
                    Node {
                        width: Val::Percent(100.0),
                        height: Val::Px(38.0),
                        border: UiRect::all(Val::Px(1.5)),
                        border_radius: BorderRadius::all(Val::Px(8.0)),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BorderColor::all(Color::srgba(0.18, 0.84, 0.96, 0.7)),
                    BackgroundColor(Color::srgba(0.06, 0.12, 0.20, 0.9)),
                ))
                .with_child((
                    HudTextKind::MenuChar,
                    Text::new("AGENT: VEX — Rope Tactician"),
                    TextFont::from_font_size(12.5),
                    TextColor(Color::srgb(0.92, 0.97, 1.0)),
                ));

            // Row 3: STORY select
            panel
                .spawn((
                    Node {
                        width: Val::Percent(100.0),
                        height: Val::Px(38.0),
                        border: UiRect::all(Val::Px(1.5)),
                        border_radius: BorderRadius::all(Val::Px(8.0)),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BorderColor::all(Color::srgba(0.98, 0.76, 0.18, 0.7)),
                    BackgroundColor(Color::srgba(0.06, 0.12, 0.20, 0.9)),
                ))
                .with_child((
                    HudTextKind::MenuStory,
                    Text::new("STORY: SHADOW PROTOCOL"),
                    TextFont::from_font_size(12.5),
                    TextColor(Color::srgb(0.98, 0.86, 0.32)),
                ));

            // Row 4: THEME | GAME HUB
            panel
                .spawn(Node {
                    width: Val::Percent(100.0),
                    height: Val::Px(38.0),
                    flex_direction: FlexDirection::Row,
                    column_gap: Val::Px(10.0),
                    ..default()
                })
                .with_children(|row| {
                    row.spawn((
                        Node {
                            width: Val::Percent(50.0),
                            height: Val::Percent(100.0),
                            border: UiRect::all(Val::Px(1.5)),
                            border_radius: BorderRadius::all(Val::Px(8.0)),
                            justify_content: JustifyContent::Center,
                            align_items: AlignItems::Center,
                            ..default()
                        },
                        BorderColor::all(Color::srgba(0.55, 0.68, 0.82, 0.7)),
                        BackgroundColor(Color::srgba(0.08, 0.13, 0.20, 0.92)),
                    ))
                    .with_child((
                        HudTextKind::MenuTheme,
                        Text::new("THEME: DARK"),
                        TextFont::from_font_size(12.0),
                        TextColor(Color::srgb(0.92, 0.97, 1.0)),
                    ));

                    row.spawn((
                        Node {
                            width: Val::Percent(50.0),
                            height: Val::Percent(100.0),
                            border: UiRect::all(Val::Px(1.5)),
                            border_radius: BorderRadius::all(Val::Px(8.0)),
                            justify_content: JustifyContent::Center,
                            align_items: AlignItems::Center,
                            ..default()
                        },
                        BorderColor::all(Color::srgba(0.14, 0.98, 0.64, 0.7)),
                        BackgroundColor(Color::srgba(0.08, 0.13, 0.20, 0.92)),
                    ))
                    .with_child((
                        Text::new("GAME HUB"),
                        TextFont::from_font_size(12.0),
                        TextColor(Color::srgb(0.18, 0.98, 0.68)),
                    ));
                });
        });

    // ROPIUM Mobile Game Menu & Armory Hub (360x300 centered 2-column grid, 44px touch targets)
    commands
        .spawn((
            OverlayKind::Settings,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(360.0),
                height: Val::Px(300.0),
                margin: UiRect {
                    left: Val::Px(-180.0),
                    top: Val::Px(-150.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                justify_content: JustifyContent::SpaceBetween,
                padding: UiRect::all(Val::Px(12.0)),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(14.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.14, 0.98, 0.64, 0.85)),
            BackgroundColor(Color::srgba(0.03, 0.06, 0.10, 0.95)),
        ))
        .with_children(|panel| {
            panel.spawn((
                Text::new("ROPIUM GAME MENU"),
                TextFont::from_font_size(15.0),
                TextColor(Color::srgb(0.14, 0.98, 0.64)),
            ));

            let grid_rows: [[(HudTextKind, &str); 2]; 4] = [
                [
                    (HudTextKind::SettingsTheme, "THEME: DARK"),
                    (HudTextKind::SettingsDriving, "DRIVE: PEDALS"),
                ],
                [
                    (HudTextKind::SettingsAudio, "AUDIO: ON"),
                    (HudTextKind::SettingsSens, "LOOK: NORMAL"),
                ],
                [
                    (HudTextKind::SettingsChar, "AGENT: VEX"),
                    (HudTextKind::SettingsStory, "STORY: SHADOW"),
                ],
                [
                    (HudTextKind::SettingsArmory, "ARMORY: +AMMO"),
                    (HudTextKind::SettingsSupply, "SUPPLY: VEST $150"),
                ],
            ];

            for pair in grid_rows {
                panel
                    .spawn(Node {
                        width: Val::Percent(100.0),
                        height: Val::Px(44.0),
                        flex_direction: FlexDirection::Row,
                        column_gap: Val::Px(8.0),
                        ..default()
                    })
                    .with_children(|row| {
                        for (kind, initial) in pair {
                            let is_shop = matches!(
                                kind,
                                HudTextKind::SettingsArmory | HudTextKind::SettingsSupply
                            );
                            row.spawn((
                                Node {
                                    width: Val::Percent(50.0),
                                    height: Val::Px(44.0),
                                    border: UiRect::all(Val::Px(1.0)),
                                    border_radius: BorderRadius::all(Val::Px(8.0)),
                                    padding: UiRect::horizontal(Val::Px(6.0)),
                                    justify_content: JustifyContent::Center,
                                    align_items: AlignItems::Center,
                                    ..default()
                                },
                                BorderColor::all(if is_shop {
                                    Color::srgba(0.98, 0.72, 0.22, 0.75)
                                } else {
                                    Color::srgba(0.45, 0.62, 0.78, 0.55)
                                }),
                                BackgroundColor(if is_shop {
                                    Color::srgba(0.16, 0.12, 0.05, 0.92)
                                } else {
                                    Color::srgba(0.08, 0.13, 0.22, 0.90)
                                }),
                            ))
                            .with_child((
                                kind,
                                Text::new(initial),
                                TextFont::from_font_size(10.5),
                                TextColor(Color::srgb(0.92, 0.97, 1.0)),
                            ));
                        }
                    });
            }

            panel
                .spawn(Node {
                    width: Val::Percent(100.0),
                    height: Val::Px(44.0),
                    flex_direction: FlexDirection::Row,
                    column_gap: Val::Px(8.0),
                    ..default()
                })
                .with_children(|footer| {
                    footer
                        .spawn((
                            Node {
                                width: Val::Percent(50.0),
                                height: Val::Px(44.0),
                                border: UiRect::all(Val::Px(1.0)),
                                border_radius: BorderRadius::all(Val::Px(8.0)),
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BorderColor::all(Color::srgba(0.94, 0.34, 0.34, 0.75)),
                            BackgroundColor(Color::srgba(0.18, 0.05, 0.07, 0.92)),
                        ))
                        .with_child((
                            HudTextKind::SettingsExitMenu,
                            Text::new("EXIT TO MENU"),
                            TextFont::from_font_size(11.5),
                            TextColor(Color::srgb(1.0, 0.84, 0.84)),
                        ));

                    footer
                        .spawn((
                            Node {
                                width: Val::Percent(50.0),
                                height: Val::Px(44.0),
                                border_radius: BorderRadius::all(Val::Px(8.0)),
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BackgroundColor(Color::srgb(0.08, 0.84, 0.54)),
                        ))
                        .with_child((
                            Text::new("RESUME GAME"),
                            TextFont::from_font_size(12.5),
                            TextColor(Color::srgb(0.02, 0.06, 0.08)),
                        ));
                });
        });

    // ROPIUM Mobile Game App Hub (460x304 centered, fits 820x360 landscape)
    commands
        .spawn((
            OverlayKind::Hub,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(460.0),
                height: Val::Px(304.0),
                margin: UiRect {
                    left: Val::Px(-230.0),
                    top: Val::Px(-152.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                justify_content: JustifyContent::FlexStart,
                row_gap: Val::Px(6.0),
                padding: UiRect {
                    left: Val::Px(12.0),
                    right: Val::Px(12.0),
                    top: Val::Px(10.0),
                    bottom: Val::Px(10.0),
                },
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(14.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.14, 0.98, 0.64, 0.85)),
            BackgroundColor(Color::srgba(0.03, 0.06, 0.10, 0.96)),
        ))
        .with_children(|panel| {
            // Header (24px)
            panel.spawn((
                HudTextKind::HubHeader,
                Node {
                    height: Val::Px(24.0),
                    ..default()
                },
                Text::new("ROPIUM HUB · LV1 · $500 · 65G"),
                TextFont::from_font_size(13.5),
                TextColor(Color::srgb(0.14, 0.98, 0.64)),
            ));

            // 5 Tabs Row (34px)
            panel
                .spawn(Node {
                    width: Val::Percent(100.0),
                    height: Val::Px(34.0),
                    flex_direction: FlexDirection::Row,
                    column_gap: Val::Px(6.0),
                    ..default()
                })
                .with_children(|tabs| {
                    let tab_defs: [(HudTextKind, &str); 5] = [
                        (HudTextKind::HubTab0, "LOBBY"),
                        (HudTextKind::HubTab1, "LEVELS"),
                        (HudTextKind::HubTab2, "REWARDS"),
                        (HudTextKind::HubTab3, "SHOP"),
                        (HudTextKind::HubTab4, "PROFILE"),
                    ];
                    for (kind, label) in tab_defs {
                        tabs.spawn((
                            Node {
                                width: Val::Percent(20.0),
                                height: Val::Px(34.0),
                                border: UiRect::all(Val::Px(1.0)),
                                border_radius: BorderRadius::all(Val::Px(7.0)),
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BorderColor::all(Color::srgba(0.32, 0.56, 0.72, 0.65)),
                            BackgroundColor(Color::srgba(0.06, 0.11, 0.18, 0.92)),
                        ))
                        .with_child((
                            kind,
                            Text::new(label),
                            TextFont::from_font_size(10.0),
                            TextColor(Color::srgb(0.92, 0.97, 1.0)),
                        ));
                    }
                });

            // 3x2 Interactive Grid (44px per row)
            let slot_rows: [[HudTextKind; 2]; 3] = [
                [HudTextKind::HubSlot0, HudTextKind::HubSlot1],
                [HudTextKind::HubSlot2, HudTextKind::HubSlot3],
                [HudTextKind::HubSlot4, HudTextKind::HubSlot5],
            ];
            for pair in slot_rows {
                panel
                    .spawn(Node {
                        width: Val::Percent(100.0),
                        height: Val::Px(44.0),
                        flex_direction: FlexDirection::Row,
                        column_gap: Val::Px(8.0),
                        ..default()
                    })
                    .with_children(|row| {
                        for kind in pair {
                            row.spawn((
                                Node {
                                    width: Val::Percent(50.0),
                                    height: Val::Px(44.0),
                                    border: UiRect::all(Val::Px(1.0)),
                                    border_radius: BorderRadius::all(Val::Px(8.0)),
                                    padding: UiRect::horizontal(Val::Px(8.0)),
                                    justify_content: JustifyContent::Center,
                                    align_items: AlignItems::Center,
                                    ..default()
                                },
                                BorderColor::all(Color::srgba(0.45, 0.62, 0.78, 0.55)),
                                BackgroundColor(Color::srgba(0.08, 0.13, 0.22, 0.92)),
                            ))
                            .with_child((
                                kind,
                                Text::new("—"),
                                TextFont::from_font_size(10.5),
                                TextColor(Color::srgb(0.92, 0.97, 1.0)),
                            ));
                        }
                    });
            }

            // Status strip (18px)
            panel.spawn((
                HudTextKind::HubStatus,
                Node {
                    height: Val::Px(18.0),
                    ..default()
                },
                Text::new("Local save ready"),
                TextFont::from_font_size(10.5),
                TextColor(Color::srgb(0.98, 0.84, 0.36)),
            ));

            // Footer: BACK | PLAY NOW (40px)
            panel
                .spawn(Node {
                    width: Val::Percent(100.0),
                    height: Val::Px(40.0),
                    flex_direction: FlexDirection::Row,
                    column_gap: Val::Px(8.0),
                    ..default()
                })
                .with_children(|footer| {
                    footer
                        .spawn((
                            Node {
                                width: Val::Percent(40.0),
                                height: Val::Px(40.0),
                                border: UiRect::all(Val::Px(1.0)),
                                border_radius: BorderRadius::all(Val::Px(8.0)),
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BorderColor::all(Color::srgba(0.55, 0.68, 0.82, 0.65)),
                            BackgroundColor(Color::srgba(0.08, 0.12, 0.19, 0.92)),
                        ))
                        .with_child((
                            Text::new("BACK"),
                            TextFont::from_font_size(12.0),
                            TextColor(Color::srgb(0.90, 0.95, 1.0)),
                        ));
                    footer
                        .spawn((
                            Node {
                                width: Val::Percent(60.0),
                                height: Val::Px(40.0),
                                border_radius: BorderRadius::all(Val::Px(8.0)),
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BackgroundColor(Color::srgb(0.08, 0.84, 0.54)),
                        ))
                        .with_child((
                            Text::new("PLAY NOW"),
                            TextFont::from_font_size(13.0),
                            TextColor(Color::srgb(0.02, 0.06, 0.08)),
                        ));
                });
        });

    // Mission Arc Victory Overlay (340x206 centered)
    commands
        .spawn((
            OverlayKind::Victory,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(340.0),
                height: Val::Px(206.0),
                margin: UiRect {
                    left: Val::Px(-170.0),
                    top: Val::Px(-103.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                justify_content: JustifyContent::SpaceBetween,
                padding: UiRect::all(Val::Px(16.0)),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(14.0)),
                ..default()
            },
            BorderColor::all(Color::srgb(0.98, 0.78, 0.20)),
            BackgroundColor(Color::srgba(0.04, 0.07, 0.11, 0.96)),
        ))
        .with_children(|vic| {
            vic.spawn((
                Text::new("VICTORY"),
                TextFont::from_font_size(26.0),
                TextColor(Color::srgb(0.98, 0.80, 0.24)),
            ));
            vic.spawn((
                HudTextKind::VictoryTitle,
                Text::new("Mission Arc Complete"),
                TextFont::from_font_size(13.0),
                TextColor(Color::srgb(0.94, 0.98, 1.0)),
            ));
            vic.spawn((
                HudTextKind::VictoryReward,
                Text::new("+$1400 · +35 Gems · +260 XP"),
                TextFont::from_font_size(12.0),
                TextColor(Color::srgb(0.18, 0.98, 0.68)),
            ));
            vic.spawn(Node {
                width: Val::Percent(100.0),
                height: Val::Px(42.0),
                flex_direction: FlexDirection::Row,
                column_gap: Val::Px(10.0),
                ..default()
            })
            .with_children(|row| {
                row.spawn((
                    Node {
                        width: Val::Percent(45.0),
                        height: Val::Px(42.0),
                        border: UiRect::all(Val::Px(1.0)),
                        border_radius: BorderRadius::all(Val::Px(8.0)),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BorderColor::all(Color::srgba(0.55, 0.68, 0.82, 0.7)),
                    BackgroundColor(Color::srgba(0.08, 0.13, 0.20, 0.92)),
                ))
                .with_child((
                    Text::new("OPEN HUB"),
                    TextFont::from_font_size(12.0),
                    TextColor(Color::srgb(0.92, 0.97, 1.0)),
                ));
                row.spawn((
                    Node {
                        width: Val::Percent(55.0),
                        height: Val::Px(42.0),
                        border_radius: BorderRadius::all(Val::Px(8.0)),
                        justify_content: JustifyContent::Center,
                        align_items: AlignItems::Center,
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.08, 0.84, 0.54)),
                ))
                .with_child((
                    Text::new("CONTINUE"),
                    TextFont::from_font_size(12.5),
                    TextColor(Color::srgb(0.02, 0.06, 0.08)),
                ));
            });
        });

    // WASTED Recovery Banner Overlay
    commands
        .spawn((
            OverlayKind::Wasted,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(300.0),
                height: Val::Px(90.0),
                margin: UiRect {
                    left: Val::Px(-150.0),
                    top: Val::Px(-45.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(10.0)),
                ..default()
            },
            BorderColor::all(Color::srgb(0.98, 0.20, 0.24)),
            BackgroundColor(Color::srgba(0.10, 0.02, 0.03, 0.92)),
        ))
        .with_children(|wasted| {
            wasted.spawn((
                Text::new("WASTED"),
                TextFont::from_font_size(32.0),
                TextColor(Color::srgb(0.98, 0.24, 0.28)),
            ));
            wasted.spawn((
                Text::new("REBOOTING AGENT AT CENTRAL PLAZA..."),
                TextFont::from_font_size(11.0),
                TextColor(Color::srgb(0.92, 0.82, 0.84)),
            ));
        });
}

pub fn handle_map_tap(
    pos: Vec2,
    w: f32,
    h: f32,
    state: &mut TouchInputState,
    waypoint: &mut WaypointState,
) {
    let modal_left = w * 0.5 - 136.0;
    let modal_right = w * 0.5 + 136.0;
    let modal_top = h * 0.5 - 138.0;
    let modal_bottom = h * 0.5 + 138.0;

    if pos.x < modal_left || pos.x > modal_right || pos.y < modal_top || pos.y > modal_bottom {
        state.map_open = false;
        return;
    }

    let map_left = w * 0.5 - 98.0;
    let map_top = modal_top + 46.0;

    if pos.x >= modal_right - 44.0 && pos.y <= modal_top + 44.0 {
        state.map_open = false;
        return;
    }

    if pos.y < map_top {
        state.map_pin_mode = !state.map_pin_mode;
        return;
    }

    if pos.x >= map_left
        && pos.x <= map_left + 196.0
        && pos.y >= map_top
        && pos.y <= map_top + 196.0
    {
        let nx = ((pos.x - (map_left + 98.0)) / 88.0).clamp(-1.0, 1.0);
        let nz = ((pos.y - (map_top + 98.0)) / 88.0).clamp(-1.0, 1.0);
        let world_pt = Vec2::new(nx * MAP_HALF_EXTENT, nz * MAP_HALF_EXTENT);
        if state.map_pin_mode {
            waypoint.target = Some(world_pt);
        } else {
            waypoint.pending_teleport = Some(world_pt);
            waypoint.target = Some(world_pt);
            state.map_open = false;
        }
    }
}

fn handle_hub_slot_tap(
    slot: usize,
    profile: &mut PlayerProfileState,
    session: &mut GameSession,
    settings: &mut GameSettings,
    selected_char: &mut SelectedCharacter,
    mission: &mut StoryMissionState,
    vitals: &mut PlayerVitals,
    weapons: &mut WeaponLoadout,
    waypoint: &mut WaypointState,
) {
    match profile.hub_tab {
        HubTab::Lobby => match slot {
            0 => {
                profile.active_mode = profile.active_mode.next();
                profile.status_line = format!("Mode: {}", profile.active_mode.label());
            }
            1 => {
                selected_char.id = selected_char.id.next();
                selected_char.dirty = true;
                profile.status_line = format!("Operative: {}", selected_char.id.profile().name);
            }
            2 => {
                let next_story = mission.storyline.next();
                mission.select_storyline(next_story, vitals.kills, 0);
                profile.status_line = format!("Arc: {}", next_story.title());
            }
            3 => {
                profile.drop_zone_index = (profile.drop_zone_index + 1) % DROP_ZONES.len();
                let (name, _) = DROP_ZONES[profile.drop_zone_index];
                profile.status_line = format!("Drop zone: {name}");
            }
            4 => {
                profile.unread_notifications = 0;
                profile.status_line = "Notifications cleared".into();
            }
            _ => {
                session.return_to_playing = false;
                session.phase = GamePhase::Settings;
            }
        },
        HubTab::Levels => {
            if slot == 5 {
                profile.level_page = u8::from(profile.level_page == 0);
                profile.status_line = if profile.level_page == 0 {
                    "Levels 1-5"
                } else {
                    "Levels 6-9"
                }
                .into();
            } else {
                let base = if profile.level_page == 0 { 0 } else { 5 };
                let idx = base + slot;
                if idx < 9 {
                    let (arc, stage) = PlayerProfileState::storyline_and_stage_for_level(idx);
                    mission.select_storyline(arc, vitals.kills, 0);
                    mission.stage = stage;
                    let (_, coords) = DROP_ZONES[profile.drop_zone_index % DROP_ZONES.len()];
                    if profile.drop_zone_index != 0 {
                        waypoint.pending_teleport = Some(coords);
                    }
                    profile.status_line = format!("Deployed Level {}", idx + 1);
                    session.phase = GamePhase::Playing;
                }
            }
        }
        HubTab::Rewards => match slot {
            0 => {
                let _ = profile.claim_daily(vitals);
            }
            1 => {
                let _ = profile.claim_pending_rewards(vitals);
            }
            2 => {
                let owned_guns = weapons.owned.iter().filter(|&&o| o).count();
                let _ = profile.claim_next_achievement(vitals, owned_guns);
            }
            3 => {
                profile.unread_notifications = 0;
                profile.status_line = "Alerts marked read".into();
            }
            4 => {
                profile.status_line = format!(
                    "Cleared {}/9 · Streak D{}",
                    profile.completed_level_count(),
                    profile.daily_streak
                );
            }
            _ => {
                profile.status_line = format!(
                    "XP {}/{} to LV{}",
                    profile.xp,
                    PlayerProfileState::xp_for_level(profile.level),
                    profile.level + 1
                );
            }
        },
        HubTab::Shop => match slot {
            0 => {
                let next_unowned = WeaponKind::ALL
                    .into_iter()
                    .find(|wk| !weapons.owned[wk.index()]);
                let bought = if let Some(wk) = next_unowned {
                    if weapons.buy_weapon(wk, &mut vitals.cash) {
                        profile.status_line = format!("Unlocked {}", wk.label());
                        true
                    } else {
                        false
                    }
                } else {
                    false
                };
                if !bought {
                    let target = if weapons.active.is_gun() {
                        weapons.active
                    } else {
                        WeaponKind::Pistol
                    };
                    if weapons.buy_ammo(target, &mut vitals.cash) {
                        profile.status_line =
                            format!("+{} {} ammo", target.ammo_pack_size(), target.label());
                    } else {
                        profile.status_line = "Not enough cash".into();
                    }
                }
            }
            1 => {
                let target = if weapons.active.is_gun() {
                    weapons.active
                } else {
                    WeaponKind::Pistol
                };
                if weapons.buy_ammo(target, &mut vitals.cash) {
                    profile.status_line =
                        format!("+{} {} ammo", target.ammo_pack_size(), target.label());
                } else {
                    profile.status_line = format!("Need ${}", target.ammo_pack_price());
                }
            }
            2 => {
                if vitals.armor < vitals.max_armor && vitals.cash >= SHOP_ARMOR_VEST_PRICE {
                    vitals.cash -= SHOP_ARMOR_VEST_PRICE;
                    vitals.armor = vitals.max_armor;
                    profile.status_line = "Armor restored".into();
                } else {
                    profile.status_line = format!("Armor full or need ${SHOP_ARMOR_VEST_PRICE}");
                }
            }
            3 => {
                if vitals.health < vitals.max_health && vitals.cash >= SHOP_MEDKIT_PRICE {
                    vitals.cash -= SHOP_MEDKIT_PRICE;
                    vitals.health = vitals.max_health;
                    profile.status_line = "Health restored".into();
                } else {
                    profile.status_line = format!("Health full or need ${SHOP_MEDKIT_PRICE}");
                }
            }
            4 => {
                if profile.gems >= GEM_CASH_EXCHANGE_GEMS {
                    profile.gems -= GEM_CASH_EXCHANGE_GEMS;
                    vitals.cash = vitals.cash.saturating_add(GEM_CASH_EXCHANGE_CASH);
                    profile.status_line =
                        format!("Exchanged {GEM_CASH_EXCHANGE_GEMS}G -> +${GEM_CASH_EXCHANGE_CASH}");
                } else {
                    profile.status_line = format!("Need {GEM_CASH_EXCHANGE_GEMS}G");
                }
            }
            _ => {
                let owned_guns = weapons.owned.iter().filter(|&&o| o).count();
                profile.status_line = format!("Inventory: {owned_guns}/7 weapons");
            }
        },
        HubTab::Profile => match slot {
            0 => {
                profile.status_line = format!(
                    "{} · LV{} · KOs {}",
                    profile.display_name, profile.level, vitals.kills
                );
            }
            1 => {
                settings.graphics_quality = settings.graphics_quality.next();
                profile.status_line = format!("Graphics: {}", settings.graphics_quality.label());
            }
            2 => {
                settings.music_enabled = !settings.music_enabled;
                profile.status_line = format!(
                    "Music: {}",
                    if settings.music_enabled { "ON" } else { "MUTED" }
                );
            }
            3 => {
                let _ = profile.save_local_snapshot(vitals, settings);
            }
            4 => {
                settings.theme = match settings.theme {
                    UiTheme::Dark => UiTheme::Light,
                    UiTheme::Light => UiTheme::Dark,
                };
                profile.status_line = "Theme switched".into();
            }
            _ => {
                profile.status_line = "WASD/Joy Move · E Rope · J Fire · V Veh".into();
            }
        },
    }
}

fn handle_menu_or_settings_tap(
    pos: Vec2,
    w: f32,
    h: f32,
    session: &mut GameSession,
    settings: &mut GameSettings,
    selected_char: &mut SelectedCharacter,
    mission: &mut StoryMissionState,
    vitals: &mut PlayerVitals,
    weapons: &mut WeaponLoadout,
    waypoint: &mut WaypointState,
    profile: Option<&mut PlayerProfileState>,
) {
    let cx = w * 0.5;
    let cy = h * 0.5;

    if session.phase == GamePhase::MainMenu {
        let top = cy - 140.0;
        let rel_y = pos.y - top;
        if (pos.x - cx).abs() > 175.0 || rel_y < 0.0 || rel_y > 280.0 {
            return;
        }
        if rel_y >= 52.0 && rel_y <= 104.0 {
            session.phase = GamePhase::Playing;
        } else if rel_y > 104.0 && rel_y <= 152.0 {
            selected_char.id = selected_char.id.next();
            selected_char.dirty = true;
        } else if rel_y > 152.0 && rel_y <= 204.0 {
            let next_story = mission.storyline.next();
            mission.select_storyline(next_story, vitals.kills, 0);
        } else if rel_y > 204.0 {
            if pos.x < cx {
                settings.theme = match settings.theme {
                    UiTheme::Dark => UiTheme::Light,
                    UiTheme::Light => UiTheme::Dark,
                };
            } else {
                session.return_to_playing = false;
                session.phase = GamePhase::Hub;
            }
        }
    } else if session.phase == GamePhase::Hub {
        let left = cx - 230.0;
        let top = cy - 152.0;
        let rel_x = pos.x - left;
        let rel_y = pos.y - top;
        if rel_x < 0.0 || rel_x > 460.0 || rel_y < 0.0 || rel_y > 304.0 {
            session.phase = if session.return_to_playing {
                GamePhase::Playing
            } else {
                GamePhase::MainMenu
            };
            return;
        }
        if let Some(p) = profile {
            if rel_y >= 34.0 && rel_y < 78.0 {
                let inner_w = 436.0;
                let tab_idx = (((rel_x - 12.0) / inner_w) * 5.0).floor().clamp(0.0, 4.0) as usize;
                p.hub_tab = match tab_idx {
                    0 => HubTab::Lobby,
                    1 => HubTab::Levels,
                    2 => HubTab::Rewards,
                    3 => HubTab::Shop,
                    _ => HubTab::Profile,
                };
            } else if rel_y >= 78.0 && rel_y < 230.0 {
                let row = if rel_y < 127.0 {
                    0
                } else if rel_y < 177.0 {
                    1
                } else {
                    2
                };
                let col = usize::from(pos.x >= cx);
                handle_hub_slot_tap(
                    row * 2 + col,
                    p,
                    session,
                    settings,
                    selected_char,
                    mission,
                    vitals,
                    weapons,
                    waypoint,
                );
            } else if rel_y >= 248.0 {
                if rel_x < 12.0 + 436.0 * 0.40 {
                    session.phase = if session.return_to_playing {
                        GamePhase::Playing
                    } else {
                        GamePhase::MainMenu
                    };
                } else {
                    if p.drop_zone_index != 0 {
                        let (_, coords) = DROP_ZONES[p.drop_zone_index % DROP_ZONES.len()];
                        waypoint.pending_teleport = Some(coords);
                    }
                    session.phase = GamePhase::Playing;
                }
            }
        } else if rel_y >= 248.0 {
            session.phase = if rel_x < 12.0 + 436.0 * 0.40 {
                GamePhase::MainMenu
            } else {
                GamePhase::Playing
            };
        }
    } else if session.phase == GamePhase::Victory {
        let top = cy - 103.0;
        let rel_y = pos.y - top;
        if (pos.x - cx).abs() > 175.0 || rel_y < 0.0 || rel_y > 206.0 {
            return;
        }
        if rel_y >= 130.0 {
            if pos.x < cx - 12.0 {
                session.return_to_playing = true;
                session.phase = GamePhase::Hub;
            } else {
                session.phase = GamePhase::Playing;
            }
        }
    } else if session.phase == GamePhase::Settings {
        let top = cy - 150.0;
        let rel_y = pos.y - top;
        if (pos.x - cx).abs() > 184.0 || rel_y < 0.0 || rel_y > 300.0 {
            session.phase = if session.return_to_playing {
                GamePhase::Playing
            } else {
                GamePhase::MainMenu
            };
            return;
        }
        let is_left = pos.x < cx;
        if rel_y >= 34.0 && rel_y < 86.0 {
            if is_left {
                settings.theme = match settings.theme {
                    UiTheme::Dark => UiTheme::Light,
                    UiTheme::Light => UiTheme::Dark,
                };
            } else {
                settings.driving_mode = match settings.driving_mode {
                    DrivingControlMode::Pedals => DrivingControlMode::Joystick,
                    DrivingControlMode::Joystick => DrivingControlMode::Pedals,
                };
            }
        } else if rel_y >= 86.0 && rel_y < 138.0 {
            if is_left {
                settings.sound_enabled = !settings.sound_enabled;
            } else {
                settings.look_sensitivity = if settings.look_sensitivity < 0.8 {
                    1.0
                } else if settings.look_sensitivity < 1.25 {
                    1.45
                } else {
                    0.65
                };
            }
        } else if rel_y >= 138.0 && rel_y < 190.0 {
            if is_left {
                selected_char.id = selected_char.id.next();
                selected_char.dirty = true;
            } else {
                let next_story = mission.storyline.next();
                mission.select_storyline(next_story, vitals.kills, 0);
            }
        } else if rel_y >= 190.0 && rel_y < 242.0 {
            if is_left {
                // Buy next unowned weapon if affordable; otherwise buy ammo for active gun
                let next_unowned = WeaponKind::ALL
                    .into_iter()
                    .find(|wk| !weapons.owned[wk.index()]);
                let bought_weapon = if let Some(wk) = next_unowned {
                    weapons.buy_weapon(wk, &mut vitals.cash)
                } else {
                    false
                };
                if !bought_weapon {
                    let ammo_target = if weapons.active.is_gun() {
                        weapons.active
                    } else {
                        WeaponKind::Pistol
                    };
                    let _ = weapons.buy_ammo(ammo_target, &mut vitals.cash);
                }
            } else if vitals.armor < vitals.max_armor && vitals.cash >= SHOP_ARMOR_VEST_PRICE {
                vitals.cash -= SHOP_ARMOR_VEST_PRICE;
                vitals.armor = vitals.max_armor;
            } else if vitals.health < vitals.max_health && vitals.cash >= SHOP_MEDKIT_PRICE {
                vitals.cash -= SHOP_MEDKIT_PRICE;
                vitals.health = vitals.max_health;
            }
        } else if rel_y >= 242.0 {
            if is_left {
                session.return_to_playing = false;
                session.phase = GamePhase::MainMenu;
            } else {
                session.phase = GamePhase::Playing;
            }
        }
    }
}

fn gather_mobile_touch_and_keyboard_input(
    touches: Res<Touches>,
    keys: Res<ButtonInput<KeyCode>>,
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    mut mouse_motion: MessageReader<MouseMotion>,
    windows: Query<&Window>,
    mut session: ResMut<GameSession>,
    mut settings: ResMut<GameSettings>,
    mut selected_char: ResMut<SelectedCharacter>,
    mut mission: ResMut<StoryMissionState>,
    mut vitals: ResMut<PlayerVitals>,
    active_vehicle: Res<ActiveVehicle>,
    mut weapons: ResMut<WeaponLoadout>,
    mut waypoint: ResMut<WaypointState>,
    mut profile: Option<ResMut<PlayerProfileState>>,
    mut state: ResMut<TouchInputState>,
) {
    let Ok(window) = windows.single() else {
        return;
    };
    let w = window.width().max(1.0);
    let h = window.height().max(1.0);

    // Drain mouse motion every frame so event queue never builds up
    let mut raw_mouse_delta = Vec2::ZERO;
    for motion in mouse_motion.read() {
        raw_mouse_delta += motion.delta;
    }

    // Handle Loading / MainMenu / Hub / Settings / Victory / Wasted overlays before gameplay controls
    if session.phase != GamePhase::Playing {
        state.move_axis = Vec2::ZERO;
        state.look_delta = Vec2::ZERO;
        state.fire_held = false;
        state.rope_held = false;
        state.gas_held = false;
        state.brake_held = false;
        state.steer_left_held = false;
        state.steer_right_held = false;

        if session.phase == GamePhase::MainMenu
            && (keys.just_pressed(KeyCode::Enter) || keys.just_pressed(KeyCode::Space))
        {
            session.phase = GamePhase::Playing;
            return;
        }
        if (session.phase == GamePhase::Settings || session.phase == GamePhase::Hub)
            && keys.just_pressed(KeyCode::Escape)
        {
            session.phase = if session.return_to_playing {
                GamePhase::Playing
            } else {
                GamePhase::MainMenu
            };
            return;
        }
        if session.phase == GamePhase::Victory
            && (keys.just_pressed(KeyCode::Enter)
                || keys.just_pressed(KeyCode::Space)
                || keys.just_pressed(KeyCode::Escape))
        {
            session.phase = GamePhase::Playing;
            return;
        }

        for touch in touches.iter_just_pressed() {
            handle_menu_or_settings_tap(
                touch.position(),
                w,
                h,
                &mut session,
                &mut settings,
                &mut selected_char,
                &mut mission,
                &mut vitals,
                &mut weapons,
                &mut waypoint,
                profile.as_deref_mut(),
            );
        }
        if mouse_buttons.just_pressed(MouseButton::Left) {
            if let Some(cursor) = window.cursor_position() {
                handle_menu_or_settings_tap(
                    cursor,
                    w,
                    h,
                    &mut session,
                    &mut settings,
                    &mut selected_char,
                    &mut mission,
                    &mut vitals,
                    &mut weapons,
                    &mut waypoint,
                    profile.as_deref_mut(),
                );
            }
        }
        return;
    }

    let veh_btn_visible = active_vehicle.entity.is_some() || active_vehicle.nearby_entity.is_some();
    let pedals_active = settings.driving_mode == DrivingControlMode::Pedals
        && active_vehicle
            .kind
            .map(|k| k.uses_driving_pedals())
            .unwrap_or(false);
    let weapon_btn_visible = active_vehicle.entity.is_none();
    let on_foot_gun = active_vehicle.entity.is_none() && weapons.active.is_gun();

    if let Some(id) = state.joystick_touch_id {
        if touches.get_pressed(id).is_none() {
            state.joystick_touch_id = None;
        }
    }
    if let Some(id) = state.look_touch_id {
        if touches.get_pressed(id).is_none() {
            state.look_touch_id = None;
        }
    }

    state.look_delta = Vec2::ZERO;

    // Keyboard pulse shortcuts
    if keys.just_pressed(KeyCode::Space) {
        state.jump_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyF) {
        state.slam_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyV) {
        state.vehicle_toggle_queued = true;
    }
    if keys.just_pressed(KeyCode::Tab) {
        state.weapon_switch_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyR) {
        state.reload_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyH) {
        state.horn_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyC) {
        selected_char.id = selected_char.id.next();
        selected_char.dirty = true;
    }
    // Quick Armory hotkeys: I = buy ammo pack, B = buy next locked gun, U = buy armor/medkit
    if keys.just_pressed(KeyCode::KeyI) && weapons.active.is_gun() {
        let active = weapons.active;
        if weapons.buy_ammo(active, &mut vitals.cash) {
            mission.banner_text = format!(
                "BOUGHT +{} {} AMMO (-${})",
                active.ammo_pack_size(),
                active.label(),
                active.ammo_pack_price()
            );
            mission.banner_timer = 2.4;
        } else {
            mission.banner_text = format!("NEED ${} FOR {} AMMO", active.ammo_pack_price(), active.label());
            mission.banner_timer = 2.0;
        }
    }
    if keys.just_pressed(KeyCode::KeyB) {
        let mut bought = false;
        for kind in WeaponKind::ALL {
            if !weapons.owned[kind.index()] {
                if weapons.buy_weapon(kind, &mut vitals.cash) {
                    mission.banner_text = format!("PURCHASED {} (-${})", kind.label(), kind.price());
                    mission.banner_timer = 2.8;
                } else {
                    mission.banner_text = format!("NEED ${} FOR {}", kind.price(), kind.label());
                    mission.banner_timer = 2.2;
                }
                bought = true;
                break;
            }
        }
        if !bought {
            mission.banner_text = "ALL WEAPONS OWNED".into();
            mission.banner_timer = 1.8;
        }
    }
    if keys.just_pressed(KeyCode::KeyU) {
        if vitals.health < vitals.max_health - 5.0 && vitals.cash >= SHOP_MEDKIT_PRICE {
            vitals.cash -= SHOP_MEDKIT_PRICE;
            vitals.health = vitals.max_health;
            mission.banner_text = format!("MEDKIT USED (-${SHOP_MEDKIT_PRICE})");
            mission.banner_timer = 2.2;
        } else if vitals.armor < vitals.max_armor - 5.0 && vitals.cash >= SHOP_ARMOR_VEST_PRICE {
            vitals.cash -= SHOP_ARMOR_VEST_PRICE;
            vitals.armor = vitals.max_armor;
            mission.banner_text = format!("ARMOR VEST EQUIPPED (-${SHOP_ARMOR_VEST_PRICE})");
            mission.banner_timer = 2.2;
        }
    }
    let digit_keys: [(KeyCode, WeaponKind); 7] = [
        (KeyCode::Digit1, WeaponKind::Pistol),
        (KeyCode::Digit2, WeaponKind::Smg),
        (KeyCode::Digit3, WeaponKind::Shotgun),
        (KeyCode::Digit4, WeaponKind::Rifle),
        (KeyCode::Digit5, WeaponKind::Sniper),
        (KeyCode::Digit6, WeaponKind::Railgun),
        (KeyCode::Digit7, WeaponKind::Rope),
    ];
    for (code, kind) in digit_keys {
        if keys.just_pressed(code) && weapons.owned[kind.index()] {
            weapons.active = kind;
            weapons.reload_timer = 0.0;
        }
    }
    if keys.just_pressed(KeyCode::KeyP) {
        session.return_to_playing = true;
        session.phase = GamePhase::Settings;
        return;
    }
    if keys.just_pressed(KeyCode::KeyM) {
        state.map_open = !state.map_open;
    }
    if keys.just_pressed(KeyCode::KeyB) {
        state.build_mode = !state.build_mode;
    }
    if keys.just_pressed(KeyCode::Escape) {
        if state.map_open {
            state.map_open = false;
        } else {
            session.return_to_playing = true;
            session.phase = GamePhase::Settings;
            return;
        }
    }

    let mut touch_primary = false;
    let mut touch_mid = false;
    let mut touch_top = false;
    let mut touch_low = false;
    let mut touch_steer_left = false;
    let mut touch_steer_right = false;

    for touch in touches.iter_just_pressed() {
        let pos = touch.position();
        let zone = classify_hud_touch(
            pos,
            w,
            h,
            veh_btn_visible,
            pedals_active,
            weapon_btn_visible,
        );
        if zone == TouchZoneHit::SettingsToggle {
            session.return_to_playing = true;
            session.phase = GamePhase::Settings;
            return;
        }
        if zone == TouchZoneHit::MapToggle {
            state.map_open = !state.map_open;
            continue;
        }
        if zone == TouchZoneHit::BuildToggle {
            state.build_mode = !state.build_mode;
            continue;
        }
        if state.map_open {
            handle_map_tap(pos, w, h, &mut state, &mut waypoint);
            continue;
        }
        match zone {
            TouchZoneHit::VehicleToggle => state.vehicle_toggle_queued = true,
            TouchZoneHit::WeaponCycle => state.weapon_switch_queued = true,
            TouchZoneHit::Top => {
                if active_vehicle.kind == Some(VehicleKind::Tank) && pedals_active {
                    state.slam_queued = true;
                } else if active_vehicle
                    .kind
                    .map(|k| k.is_ground_car())
                    .unwrap_or(false)
                {
                    state.horn_queued = true;
                } else {
                    state.jump_queued = true;
                }
                touch_top = true;
            }
            TouchZoneHit::Low => {
                if !pedals_active {
                    state.slam_queued = true;
                }
                touch_low = true;
            }
            TouchZoneHit::Primary => {
                if state.build_mode && active_vehicle.entity.is_none() {
                    state.build_queued = true;
                } else {
                    if active_vehicle.kind == Some(VehicleKind::Tank) && !pedals_active {
                        state.slam_queued = true;
                    }
                    touch_primary = true;
                }
            }
            TouchZoneHit::Mid => {
                if on_foot_gun {
                    state.aim_held = !state.aim_held;
                }
                touch_mid = true;
            }
            TouchZoneHit::SteerLeft => touch_steer_left = true,
            TouchZoneHit::SteerRight => touch_steer_right = true,
            TouchZoneHit::Joystick => {
                if state.joystick_touch_id.is_none() {
                    state.joystick_touch_id = Some(touch.id());
                    state.joystick_origin = Vec2::new(86.0, h - 82.0);
                }
            }
            TouchZoneHit::Look => {
                if state.look_touch_id.is_none() {
                    state.look_touch_id = Some(touch.id());
                }
            }
            TouchZoneHit::MapToggle | TouchZoneHit::SettingsToggle | TouchZoneHit::BuildToggle => {}
        }
    }

    let mut joy_vec = Vec2::ZERO;
    if !state.map_open {
        for touch in touches.iter() {
            let pos = touch.position();
            if Some(touch.id()) == state.joystick_touch_id {
                let delta = pos - state.joystick_origin;
                joy_vec = (delta / 44.0).clamp_length_max(1.0);
                joy_vec.y = -joy_vec.y;
            } else if Some(touch.id()) == state.look_touch_id {
                state.look_delta += touch.delta();
            } else {
                match classify_hud_touch(
                    pos,
                    w,
                    h,
                    veh_btn_visible,
                    pedals_active,
                    weapon_btn_visible,
                ) {
                    TouchZoneHit::Primary if !state.build_mode => touch_primary = true,
                    TouchZoneHit::Primary => {}
                    TouchZoneHit::Mid => touch_mid = true,
                    TouchZoneHit::Top => touch_top = true,
                    TouchZoneHit::Low => touch_low = true,
                    TouchZoneHit::SteerLeft => touch_steer_left = true,
                    TouchZoneHit::SteerRight => touch_steer_right = true,
                    _ => {}
                }
            }
        }
    }

    // Desktop / Web mouse support for HUD buttons, Steering Paddles, Joystick & Map
    let mut mouse_on_hud = false;
    if let Some(cursor) = window.cursor_position() {
        let zone = classify_hud_touch(
            cursor,
            w,
            h,
            veh_btn_visible,
            pedals_active,
            weapon_btn_visible,
        );
        mouse_on_hud = zone != TouchZoneHit::Look;
        if mouse_buttons.just_pressed(MouseButton::Left) {
            if zone == TouchZoneHit::SettingsToggle {
                session.return_to_playing = true;
                session.phase = GamePhase::Settings;
                return;
            } else if zone == TouchZoneHit::MapToggle {
                state.map_open = !state.map_open;
            } else if zone == TouchZoneHit::BuildToggle {
                state.build_mode = !state.build_mode;
            } else if state.map_open {
                handle_map_tap(cursor, w, h, &mut state, &mut waypoint);
            } else {
                match zone {
                    TouchZoneHit::VehicleToggle => state.vehicle_toggle_queued = true,
                    TouchZoneHit::WeaponCycle => state.weapon_switch_queued = true,
                    TouchZoneHit::Top => {
                        if active_vehicle.kind == Some(VehicleKind::Tank) && pedals_active {
                            state.slam_queued = true;
                        } else if active_vehicle
                            .kind
                            .map(|k| k.is_ground_car())
                            .unwrap_or(false)
                        {
                            state.horn_queued = true;
                        } else {
                            state.jump_queued = true;
                        }
                    }
                    TouchZoneHit::Low => {
                        if !pedals_active {
                            state.slam_queued = true;
                        }
                    }
                    TouchZoneHit::Primary => {
                        if state.build_mode && active_vehicle.entity.is_none() {
                            state.build_queued = true;
                        } else if active_vehicle.kind == Some(VehicleKind::Tank) && !pedals_active {
                            state.slam_queued = true;
                        }
                    }
                    TouchZoneHit::Mid => {
                        if on_foot_gun {
                            state.aim_held = !state.aim_held;
                        }
                    }
                    TouchZoneHit::Joystick => {
                        if cursor.distance(Vec2::new(86.0, h - 82.0)) <= 76.0 {
                            state.joystick_mouse_drag = true;
                            state.joystick_origin = Vec2::new(86.0, h - 82.0);
                        }
                    }
                    _ => {}
                }
            }
        }
        if !state.map_open && mouse_buttons.pressed(MouseButton::Left) {
            if state.joystick_mouse_drag {
                let delta = cursor - state.joystick_origin;
                joy_vec = (delta / 44.0).clamp_length_max(1.0);
                joy_vec.y = -joy_vec.y;
            } else {
                match zone {
                    TouchZoneHit::Primary if !state.build_mode => touch_primary = true,
                    TouchZoneHit::Primary => {}
                    TouchZoneHit::Mid => touch_mid = true,
                    TouchZoneHit::Top => touch_top = true,
                    TouchZoneHit::Low => touch_low = true,
                    TouchZoneHit::SteerLeft => touch_steer_left = true,
                    TouchZoneHit::SteerRight => touch_steer_right = true,
                    _ => {}
                }
            }
        } else {
            state.joystick_mouse_drag = false;
        }
    } else {
        state.joystick_mouse_drag = false;
    }

    // Desktop keyboard movement fallback
    let mut kb_axis = Vec2::ZERO;
    if !state.map_open {
        if keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp) {
            kb_axis.y += 1.0;
        }
        if keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown) {
            kb_axis.y -= 1.0;
        }
        if keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight) {
            kb_axis.x += 1.0;
        }
        if keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft) {
            kb_axis.x -= 1.0;
        }
    }

    state.move_axis = if joy_vec.length_squared() > 0.01 {
        joy_vec
    } else {
        kb_axis.normalize_or_zero()
    };

    let allow_mouse_look = !state.map_open
        && !state.joystick_mouse_drag
        && (mouse_buttons.pressed(MouseButton::Right)
            || (mouse_buttons.pressed(MouseButton::Left) && !mouse_on_hud));
    if allow_mouse_look {
        state.look_delta += raw_mouse_delta;
    }

    // Driving pedals & steering paddles
    state.steer_left_held = touch_steer_left;
    state.steer_right_held = touch_steer_right;
    state.gas_held = pedals_active && touch_primary;
    state.brake_held = pedals_active && touch_low;

    // On-foot Aim (Q key or right-click hold when gun active, plus mobile AIM toggle)
    if keys.pressed(KeyCode::KeyQ) || (on_foot_gun && mouse_buttons.pressed(MouseButton::Right)) {
        state.aim_held = true;
    } else if keys.just_released(KeyCode::KeyQ)
        || (on_foot_gun && mouse_buttons.just_released(MouseButton::Right))
    {
        state.aim_held = false;
    }
    if !on_foot_gun {
        state.aim_held = false;
    }

    // Gun fire vs Grapple rope
    state.fire_held = on_foot_gun && (touch_primary || keys.pressed(KeyCode::KeyJ));
    state.rope_held = (!on_foot_gun && !pedals_active && touch_primary)
        || keys.pressed(KeyCode::KeyE);
    state.reel_held = (!on_foot_gun && touch_mid) || keys.pressed(KeyCode::ShiftLeft);
    state.ascend_held = touch_top || keys.pressed(KeyCode::Space);
    state.descend_held = (!pedals_active && touch_low)
        || (active_vehicle.kind == Some(VehicleKind::Helicopter) && touch_primary)
        || keys.pressed(KeyCode::KeyF);
}

#[derive(Default)]
pub(crate) struct HudVisualCache {
    hud_timer: f32,
    map_dot_timer: f32,
    last_knob_px: Vec2,
    last_mini_px: Vec2,
}

pub(crate) fn update_joystick_and_minimap_hud(
    time: Res<Time>,
    mut cache: Local<HudVisualCache>,
    state: Res<TouchInputState>,
    settings: Res<GameSettings>,
    selected_char: Res<SelectedCharacter>,
    vitals: Res<PlayerVitals>,
    mission: Res<StoryMissionState>,
    score: Res<CoreScore>,
    vehicle: Res<ActiveVehicle>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut left_ctrl_q: Query<(&LeftControlKind, &mut Visibility)>,
    mut dots_q: Query<(&MovingDotKind, &mut Node)>,
    mut hud_text_q: Query<(&HudTextKind, &mut Text)>,
) {
    // Toggle Joystick vs GTA Steering Paddles cleanly when entering/exiting cars/bikes/tanks
    let use_pedals = settings.driving_mode == DrivingControlMode::Pedals
        && vehicle
            .kind
            .map(|k| k.uses_driving_pedals())
            .unwrap_or(false);
    for (kind, mut vis) in &mut left_ctrl_q {
        let want = match kind {
            LeftControlKind::Joystick => !use_pedals,
            LeftControlKind::SteerPads => use_pedals,
        };
        let target_vis = if want {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        if *vis != target_vis {
            *vis = target_vis;
        }
    }

    let target_knob = Vec2::new(
        (state.move_axis.x * 36.0).round(),
        (-state.move_axis.y * 36.0).round(),
    );
    let knob_moved = (target_knob - cache.last_knob_px).length_squared() >= 4.0;
    if knob_moved {
        cache.last_knob_px = target_knob;
    }

    let dt = time.delta_secs();
    cache.hud_timer += dt;
    cache.map_dot_timer += dt;

    let mut update_dots = false;
    let mut mini_hero_px = cache.last_mini_px;
    let mut mini_mission_px = Vec2::new(42.0, 42.0);
    let mut full_map_px = Vec2::new(93.0, 93.0);

    if let Ok((tf, vel)) = hero_q.single() {
        if cache.hud_timer >= 0.2 {
            cache.hud_timer = 0.0;
            let mode_str = vehicle
                .kind
                .map(|k| k.label())
                .unwrap_or(selected_char.id.profile().name);
            let stars = match vitals.wanted_stars {
                0 => "",
                1 => " · *",
                2 => " · **",
                3 => " · ***",
                4 => " · ****",
                _ => " · *****",
            };
            let next_top = format!(
                "ROPIUM · {} · ${} · {:.0}m/s · C:{}/{}{}",
                mode_str,
                vitals.cash,
                vel.length(),
                score.collected,
                score.total,
                stars
            );
            let (obj_txt, _, _) = mission.current_objective();
            let banner_txt = if mission.banner_timer > 0.0 {
                mission.banner_text.as_str()
            } else {
                ""
            };
            for (kind, mut text) in &mut hud_text_q {
                match kind {
                    HudTextKind::TopStats => {
                        if **text != next_top {
                            **text = next_top.clone();
                        }
                    }
                    HudTextKind::MissionLine => {
                        if **text != obj_txt {
                            **text = obj_txt.into();
                        }
                    }
                    HudTextKind::Banner => {
                        if **text != banner_txt {
                            **text = banner_txt.into();
                        }
                    }
                    _ => {}
                }
            }
        }

        if cache.map_dot_timer >= 0.12 {
            cache.map_dot_timer = 0.0;
            update_dots = true;
            mini_hero_px = Vec2::new(
                (46.0 + (tf.translation.x / RADAR_HALF_EXTENT) * 40.0 - 4.0)
                    .clamp(4.0, 80.0)
                    .round(),
                (46.0 + (tf.translation.z / RADAR_HALF_EXTENT) * 40.0 - 4.0)
                    .clamp(4.0, 68.0)
                    .round(),
            );
            cache.last_mini_px = mini_hero_px;

            let (_, m_pt, _) = mission.current_objective();
            mini_mission_px = Vec2::new(
                (46.0 + (m_pt.x / RADAR_HALF_EXTENT) * 40.0 - 4.0)
                    .clamp(4.0, 80.0)
                    .round(),
                (46.0 + (m_pt.y / RADAR_HALF_EXTENT) * 40.0 - 4.0)
                    .clamp(4.0, 68.0)
                    .round(),
            );
            full_map_px = Vec2::new(
                (98.0 + (tf.translation.x / MAP_HALF_EXTENT) * 88.0 - 5.0)
                    .clamp(4.0, 182.0)
                    .round(),
                (98.0 + (tf.translation.z / MAP_HALF_EXTENT) * 88.0 - 5.0)
                    .clamp(4.0, 182.0)
                    .round(),
            );
        }
    }

    if knob_moved || update_dots {
        for (kind, mut node) in &mut dots_q {
            match kind {
                MovingDotKind::JoystickKnob if knob_moved => {
                    node.left = Val::Px(target_knob.x);
                    node.top = Val::Px(target_knob.y);
                }
                MovingDotKind::MiniMapHero if update_dots => {
                    node.left = Val::Px(mini_hero_px.x);
                    node.top = Val::Px(mini_hero_px.y);
                }
                MovingDotKind::MiniMapMission if update_dots => {
                    node.left = Val::Px(mini_mission_px.x);
                    node.top = Val::Px(mini_mission_px.y);
                }
                MovingDotKind::FullMapHero if update_dots && state.map_open => {
                    node.left = Val::Px(full_map_px.x);
                    node.top = Val::Px(full_map_px.y);
                }
                _ => {}
            }
        }
    }
}

pub(crate) fn update_buttons_and_map_hud(
    mut last_crosshair_mode: Local<u8>,
    state: Res<TouchInputState>,
    session: Res<GameSession>,
    settings: Res<GameSettings>,
    rope: Res<RopeState>,
    weapons: Res<WeaponLoadout>,
    vehicle: Res<ActiveVehicle>,
    mut crosshair_q: Query<&mut BorderColor, With<CrosshairDot>>,
    mut overlays_q: Query<(&OverlayKind, &mut Visibility, &mut BackgroundColor)>,
    mut hud_text_q: Query<(&HudTextKind, &mut Text), Without<ActionButtonLabel>>,
    mut action_labels_q: Query<(&ActionButtonLabel, &mut Text), Without<HudTextKind>>,
) {
    let pedals_active = settings.driving_mode == DrivingControlMode::Pedals
        && vehicle
            .kind
            .map(|k| k.uses_driving_pedals())
            .unwrap_or(false);
    let on_foot_gun = vehicle.entity.is_none() && weapons.active.is_gun();

    for (kind, mut vis, mut bg) in &mut overlays_q {
        match kind {
            OverlayKind::VehicleBtn => {
                if vehicle.kind.is_some() {
                    if *vis != Visibility::Visible {
                        *vis = Visibility::Visible;
                    }
                    let exit_col = Color::srgba(0.92, 0.25, 0.32, 0.92);
                    if bg.0 != exit_col {
                        bg.0 = exit_col;
                    }
                } else if vehicle.nearby_kind.is_some() {
                    if *vis != Visibility::Visible {
                        *vis = Visibility::Visible;
                    }
                    let enter_col = Color::srgba(0.08, 0.78, 0.50, 0.92);
                    if bg.0 != enter_col {
                        bg.0 = enter_col;
                    }
                } else if *vis != Visibility::Hidden {
                    *vis = Visibility::Hidden;
                }
            }
            OverlayKind::BuildBtn => {
                let target = if state.build_mode {
                    Color::srgba(0.18, 0.72, 0.48, 0.96)
                } else {
                    Color::srgba(0.08, 0.14, 0.20, 0.92)
                };
                if bg.0 != target {
                    bg.0 = target;
                }
                let target_vis = if session.phase == GamePhase::Playing {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target_vis {
                    *vis = target_vis;
                }
            }
            OverlayKind::WeaponBtn => {
                let target = if vehicle.entity.is_none() {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
            }
            OverlayKind::MapModal => {
                let target = if state.map_open {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
            }
            _ => {}
        }
    }

    for (kind, mut text) in &mut hud_text_q {
        match kind {
            HudTextKind::VehicleBtn => {
                let next_lbl = if let Some(vk) = vehicle.kind {
                    format!("EXIT {}", vk.label())
                } else if let Some(nk) = vehicle.nearby_kind {
                    match nk {
                        VehicleKind::Helicopter => "FLY HELI".into(),
                        VehicleKind::Tank => "DRIVE TANK".into(),
                        VehicleKind::Police => "DRIVE COP".into(),
                        VehicleKind::Supercar => "DRIVE GT".into(),
                        VehicleKind::Bike => "RIDE BIKE".into(),
                        VehicleKind::Car => "DRIVE CAR".into(),
                    }
                } else {
                    String::new()
                };
                if !next_lbl.is_empty() && **text != next_lbl {
                    **text = next_lbl;
                }
            }
            HudTextKind::BuildBtn => {
                let next_lbl = if state.build_mode { "BUILD ON" } else { "BUILD" };
                if **text != next_lbl {
                    **text = next_lbl.into();
                }
            }
            HudTextKind::WeaponBtn => {
                let next_lbl = if weapons.active == WeaponKind::Rope {
                    "ROPE".into()
                } else if weapons.reload_timer > 0.0 {
                    "RLD...".into()
                } else {
                    format!(
                        "{} {}/{}",
                        weapons.active.label(),
                        weapons.current_ammo(),
                        weapons.current_reserve()
                    )
                };
                if **text != next_lbl {
                    **text = next_lbl;
                }
            }
            HudTextKind::MapMode if state.map_open => {
                let next_mode = if state.map_pin_mode {
                    "TAP MAP: SET PIN (TAP: TELEPORT)"
                } else {
                    "TAP MAP: TELEPORT (TAP: PIN)"
                };
                if **text != next_mode {
                    **text = next_mode.into();
                }
            }
            _ => {}
        }
    }

    for (slot, mut text) in &mut action_labels_q {
        let next = match (vehicle.kind, pedals_active, on_foot_gun, slot) {
            (Some(VehicleKind::Helicopter), _, _, ActionButtonLabel::Top) => "UP",
            (Some(VehicleKind::Helicopter), _, _, ActionButtonLabel::Primary) => "DOWN",
            (Some(VehicleKind::Helicopter), _, _, ActionButtonLabel::Mid) => "BOOST",
            (Some(VehicleKind::Helicopter), _, _, ActionButtonLabel::Low) => "DESC",
            (Some(VehicleKind::Tank), true, _, ActionButtonLabel::Primary) => "GAS",
            (Some(VehicleKind::Tank), true, _, ActionButtonLabel::Low) => "BRK",
            (Some(VehicleKind::Tank), true, _, ActionButtonLabel::Top) => "FIRE",
            (Some(VehicleKind::Tank), true, _, ActionButtonLabel::Mid) => "NITRO",
            (Some(VehicleKind::Tank), false, _, ActionButtonLabel::Primary) => "FIRE",
            (Some(VehicleKind::Tank), false, _, ActionButtonLabel::Low) => "FIRE",
            (Some(VehicleKind::Tank), false, _, ActionButtonLabel::Top) => "AIM",
            (Some(VehicleKind::Tank), false, _, ActionButtonLabel::Mid) => "BOOST",
            (Some(k), true, _, ActionButtonLabel::Primary) if k.is_ground_car() => "GAS",
            (Some(k), true, _, ActionButtonLabel::Low) if k.is_ground_car() => "BRK",
            (Some(k), true, _, ActionButtonLabel::Mid) if k.is_ground_car() => "NITRO",
            (Some(k), true, _, ActionButtonLabel::Top) if k.is_ground_car() => "HORN",
            (Some(k), false, _, ActionButtonLabel::Primary) if k.is_ground_car() => "BRAKE",
            (Some(k), false, _, ActionButtonLabel::Low) if k.is_ground_car() => "DRIFT",
            (Some(k), false, _, ActionButtonLabel::Mid) if k.is_ground_car() => "TURBO",
            (Some(k), false, _, ActionButtonLabel::Top) if k.is_ground_car() => "HORN",
            (None, _, _, ActionButtonLabel::Primary) if state.build_mode => "PLACE",
            (None, _, true, ActionButtonLabel::Primary) => "FIRE",
            (None, _, true, ActionButtonLabel::Mid) => {
                if weapons.aim_held {
                    "ADS*"
                } else {
                    "AIM"
                }
            }
            (None, _, false, ActionButtonLabel::Primary) => "ROPE",
            (None, _, false, ActionButtonLabel::Mid) => "REEL",
            (None, _, _, ActionButtonLabel::Top) => "JUMP",
            (None, _, _, ActionButtonLabel::Low) => "SLAM",
            _ => "",
        };
        if !next.is_empty() && **text != next {
            **text = next.into();
        }
    }

    let next_mode: u8 = if weapons.hit_marker_timer > 0.0 {
        4
    } else if vehicle.kind == Some(VehicleKind::Tank) {
        1
    } else if weapons.aim_held {
        5
    } else if rope.active {
        2
    } else if rope.candidate_hit.is_some() {
        3
    } else {
        0
    };
    if next_mode != *last_crosshair_mode {
        if let Ok(mut border) = crosshair_q.single_mut() {
            *border = match next_mode {
                4 => BorderColor::all(Color::srgb(1.0, 0.22, 0.24)),
                5 => BorderColor::all(Color::srgb(0.14, 1.0, 0.62)),
                1 => BorderColor::all(Color::srgb(1.0, 0.45, 0.12)),
                2 => BorderColor::all(Color::srgb(0.98, 0.68, 0.14)),
                3 => BorderColor::all(Color::srgb(0.14, 0.88, 0.96)),
                _ => BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.72)),
            };
            *last_crosshair_mode = next_mode;
        }
    }
}

pub(crate) fn update_vitals_and_menus_hud(
    session: Res<GameSession>,
    settings: Res<GameSettings>,
    selected_char: Res<SelectedCharacter>,
    vitals: Res<PlayerVitals>,
    weapons: Res<WeaponLoadout>,
    mission: Res<StoryMissionState>,
    profile_opt: Option<Res<PlayerProfileState>>,
    mut overlays_q: Query<(&OverlayKind, &mut Visibility, &mut BackgroundColor)>,
    mut bars_q: Query<(&BarFillKind, &mut Node)>,
    mut texts_q: Query<(&HudTextKind, &mut Text)>,
) {
    let is_light = settings.theme == UiTheme::Light;
    let panel_bg = if is_light {
        Color::srgba(0.93, 0.96, 0.99, 0.95)
    } else {
        Color::srgba(0.03, 0.06, 0.10, 0.94)
    };
    let loading_bg = if is_light {
        Color::srgb(0.94, 0.97, 0.99)
    } else {
        Color::srgb(0.02, 0.04, 0.07)
    };

    for (kind, mut vis, mut bg) in &mut overlays_q {
        match kind {
            OverlayKind::Loading => {
                let target = if session.phase == GamePhase::Loading {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
                if bg.0 != loading_bg {
                    bg.0 = loading_bg;
                }
            }
            OverlayKind::MainMenu => {
                let target = if session.phase == GamePhase::MainMenu {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
                if bg.0 != panel_bg {
                    bg.0 = panel_bg;
                }
            }
            OverlayKind::Hub => {
                let target = if session.phase == GamePhase::Hub {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
                if bg.0 != panel_bg {
                    bg.0 = panel_bg;
                }
            }
            OverlayKind::Settings => {
                let target = if session.phase == GamePhase::Settings {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
                if bg.0 != panel_bg {
                    bg.0 = panel_bg;
                }
            }
            OverlayKind::Victory => {
                let target = if session.phase == GamePhase::Victory {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
                if bg.0 != panel_bg {
                    bg.0 = panel_bg;
                }
            }
            OverlayKind::Wasted => {
                let target = if session.phase == GamePhase::Wasted {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
            }
            OverlayKind::DamageVignette => {
                let target = if vitals.damage_flash > 0.01 && session.phase == GamePhase::Playing {
                    Visibility::Visible
                } else {
                    Visibility::Hidden
                };
                if *vis != target {
                    *vis = target;
                }
            }
            _ => {}
        }
    }

    for (kind, mut node) in &mut bars_q {
        let pct = match kind {
            BarFillKind::Health => ((vitals.health / vitals.max_health.max(1.0)) * 100.0)
                .clamp(0.0, 100.0)
                .round(),
            BarFillKind::Armor => ((vitals.armor / vitals.max_armor.max(1.0)) * 100.0)
                .clamp(0.0, 100.0)
                .round(),
            BarFillKind::Loading => (session.load_progress * 100.0).clamp(0.0, 100.0).round(),
        };
        let target = Val::Percent(pct);
        if node.width != target {
            node.width = target;
        }
    }

    let profile = selected_char.id.profile();
    let theme_lbl = match settings.theme {
        UiTheme::Dark => "DARK",
        UiTheme::Light => "LIGHT",
    };
    let drive_lbl = match settings.driving_mode {
        DrivingControlMode::Pedals => "GTA PEDALS",
        DrivingControlMode::Joystick => "JOYSTICK",
    };
    let sens_lbl = if settings.look_sensitivity < 0.8 {
        "LOW"
    } else if settings.look_sensitivity > 1.25 {
        "HIGH"
    } else {
        "NORMAL"
    };

    let hub_slots: [String; 6] = if let Some(p) = profile_opt.as_deref() {
        match p.hub_tab {
            HubTab::Lobby => {
                let (zone_name, _) = DROP_ZONES[p.drop_zone_index % DROP_ZONES.len()];
                let short_story = mission
                    .storyline
                    .title()
                    .split_whitespace()
                    .next()
                    .unwrap_or("STORY");
                [
                    format!("MODE: {}", p.active_mode.label()),
                    format!("AGENT: {}", profile.name),
                    format!("ARC: {short_story}"),
                    format!("DROP: {zone_name}"),
                    format!("ALERTS: {}", p.unread_notifications),
                    "SETTINGS".into(),
                ]
            }
            HubTab::Levels => {
                let base = if p.level_page == 0 { 0 } else { 5 };
                let level_label = |offset: usize| -> String {
                    let idx = base + offset;
                    if idx >= 9 {
                        return "—".into();
                    }
                    let done = if p.completed_levels[idx] { "★" } else { "·" };
                    let (arc, stg) = PlayerProfileState::storyline_and_stage_for_level(idx);
                    let short = arc.title().split_whitespace().next().unwrap_or("L");
                    format!("L{} {short} M{} {done}", idx + 1, stg + 1)
                };
                [
                    level_label(0),
                    level_label(1),
                    level_label(2),
                    level_label(3),
                    level_label(4),
                    if p.level_page == 0 {
                        "PAGE 1/2 →".into()
                    } else {
                        "← PAGE 2/2".into()
                    },
                ]
            }
            HubTab::Rewards => [
                if p.daily_claimed_today {
                    "DAILY: CLAIMED".into()
                } else {
                    format!("CLAIM DAY {}", ((p.daily_streak.saturating_sub(1)) % 7) + 1)
                },
                format!("VAULT: {}", p.pending_rewards_count),
                format!("BADGES {}/{}", p.claimed_achievement_count(), TOTAL_ACHIEVEMENTS),
                format!("CLEAR ALERTS ({})", p.unread_notifications),
                format!("CLEARED: {}/9", p.completed_level_count()),
                format!(
                    "XP {}/{}",
                    p.xp,
                    PlayerProfileState::xp_for_level(p.level)
                ),
            ],
            HubTab::Shop => {
                let next_gun = WeaponKind::ALL
                    .into_iter()
                    .find(|wk| !weapons.owned[wk.index()]);
                let gun_lbl = if let Some(wk) = next_gun {
                    format!("BUY {} ${}", wk.label(), wk.price())
                } else {
                    "ALL GUNS OWNED".into()
                };
                let ammo_gun = if weapons.active.is_gun() {
                    weapons.active
                } else {
                    WeaponKind::Pistol
                };
                let owned_guns = weapons.owned.iter().filter(|&&o| o).count();
                [
                    gun_lbl,
                    format!("AMMO ${} ({})", ammo_gun.ammo_pack_price(), ammo_gun.label()),
                    format!("ARMOR ${SHOP_ARMOR_VEST_PRICE}"),
                    format!("MEDKIT ${SHOP_MEDKIT_PRICE}"),
                    format!("{GEM_CASH_EXCHANGE_GEMS}G → +${GEM_CASH_EXCHANGE_CASH}"),
                    format!("OWNED: {owned_guns}/7"),
                ]
            }
            HubTab::Profile => [
                format!("{} · LV{}", p.display_name, p.level),
                format!("GFX: {}", settings.graphics_quality.label()),
                format!("MUSIC: {}", if settings.music_enabled { "ON" } else { "OFF" }),
                "SAVE LOCAL".into(),
                format!("THEME: {theme_lbl}"),
                "CONTROLS HELP".into(),
            ],
        }
    } else {
        [
            "MODE: STORY".into(),
            format!("AGENT: {}", profile.name),
            "ARC: SHADOW".into(),
            "DROP: Plaza".into(),
            "ALERTS: 0".into(),
            "SETTINGS".into(),
        ]
    };

    for (kind, mut text) in &mut texts_q {
        let next: Option<String> = match kind {
            HudTextKind::LoadingPct => Some(format!(
                "{} — {:.0}%",
                session.load_status,
                (session.load_progress * 100.0).clamp(0.0, 100.0)
            )),
            HudTextKind::MenuChar => Some(format!("AGENT: {} — {}", profile.name, profile.codename)),
            HudTextKind::MenuStory => Some(format!("STORY: {}", mission.storyline.title())),
            HudTextKind::MenuTheme => Some(format!("THEME: {theme_lbl}")),
            HudTextKind::SettingsTheme => Some(format!("THEME: {theme_lbl}")),
            HudTextKind::SettingsDriving => Some(format!("DRIVE: {drive_lbl}")),
            HudTextKind::SettingsAudio => Some(format!(
                "AUDIO: {}",
                if settings.sound_enabled { "ON" } else { "MUTED" }
            )),
            HudTextKind::SettingsSens => Some(format!("LOOK: {sens_lbl}")),
            HudTextKind::SettingsChar => Some(format!("AGENT: {}", profile.name)),
            HudTextKind::SettingsStory => {
                let short = mission.storyline.title().split_whitespace().next().unwrap_or("STORY");
                Some(format!("STORY: {short}"))
            }
            HudTextKind::SettingsArmory => {
                if let Some(next_gun) = WeaponKind::ALL
                    .into_iter()
                    .find(|wk| !weapons.owned[wk.index()])
                {
                    if vitals.cash >= next_gun.price() {
                        Some(format!("BUY {} ${}", next_gun.label(), next_gun.price()))
                    } else {
                        let ammo_gun = if weapons.active.is_gun() {
                            weapons.active
                        } else {
                            WeaponKind::Pistol
                        };
                        Some(format!(
                            "AMMO ${} | {}",
                            ammo_gun.ammo_pack_price(),
                            vitals.cash
                        ))
                    }
                } else {
                    let ammo_gun = if weapons.active.is_gun() {
                        weapons.active
                    } else {
                        WeaponKind::Pistol
                    };
                    Some(format!(
                        "+AMMO ${} ({})",
                        ammo_gun.ammo_pack_price(),
                        weapons.reserve_ammo[ammo_gun.index()]
                    ))
                }
            }
            HudTextKind::SettingsSupply => {
                if vitals.armor < vitals.max_armor {
                    Some(format!("ARMOR ${SHOP_ARMOR_VEST_PRICE}"))
                } else if vitals.health < vitals.max_health {
                    Some(format!("MEDKIT ${SHOP_MEDKIT_PRICE}"))
                } else {
                    Some(format!("FULL · ${}", vitals.cash))
                }
            }
            HudTextKind::SettingsExitMenu => Some("EXIT TO MENU".to_string()),
            HudTextKind::HubHeader => {
                if let Some(p) = profile_opt.as_deref() {
                    Some(format!(
                        "ROPIUM HUB · LV{} · ${} · {}G",
                        p.level, vitals.cash, p.gems
                    ))
                } else {
                    Some(format!("ROPIUM HUB · ${}", vitals.cash))
                }
            }
            HudTextKind::HubStatus => {
                profile_opt.as_deref().map(|p| p.status_line.clone())
            }
            HudTextKind::HubTab0 => Some(
                if matches!(profile_opt.as_deref().map(|p| p.hub_tab), Some(HubTab::Lobby) | None) {
                    "[LOBBY]".into()
                } else {
                    "LOBBY".into()
                },
            ),
            HudTextKind::HubTab1 => Some(
                if matches!(profile_opt.as_deref().map(|p| p.hub_tab), Some(HubTab::Levels)) {
                    "[LEVELS]".into()
                } else {
                    "LEVELS".into()
                },
            ),
            HudTextKind::HubTab2 => Some(
                if matches!(profile_opt.as_deref().map(|p| p.hub_tab), Some(HubTab::Rewards)) {
                    "[REWARDS]".into()
                } else {
                    "REWARDS".into()
                },
            ),
            HudTextKind::HubTab3 => Some(
                if matches!(profile_opt.as_deref().map(|p| p.hub_tab), Some(HubTab::Shop)) {
                    "[SHOP]".into()
                } else {
                    "SHOP".into()
                },
            ),
            HudTextKind::HubTab4 => Some(
                if matches!(profile_opt.as_deref().map(|p| p.hub_tab), Some(HubTab::Profile)) {
                    "[PROFILE]".into()
                } else {
                    "PROFILE".into()
                },
            ),
            HudTextKind::HubSlot0 => Some(hub_slots[0].clone()),
            HudTextKind::HubSlot1 => Some(hub_slots[1].clone()),
            HudTextKind::HubSlot2 => Some(hub_slots[2].clone()),
            HudTextKind::HubSlot3 => Some(hub_slots[3].clone()),
            HudTextKind::HubSlot4 => Some(hub_slots[4].clone()),
            HudTextKind::HubSlot5 => Some(hub_slots[5].clone()),
            HudTextKind::VictoryTitle => {
                profile_opt.as_deref().map(|p| p.victory_title.clone())
            }
            HudTextKind::VictoryReward => profile_opt.as_deref().map(|p| {
                if p.victory_leveled_up {
                    format!(
                        "+${} · +{}G · +{}XP · LV{}!",
                        p.victory_cash, p.victory_gems, p.victory_xp, p.level
                    )
                } else {
                    format!(
                        "+${} · +{}G · +{}XP",
                        p.victory_cash, p.victory_gems, p.victory_xp
                    )
                }
            }),
            _ => None,
        };
        if let Some(val) = next {
            if **text != val {
                **text = val;
            }
        }
    }
}
