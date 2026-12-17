use avian3d::prelude::LinearVelocity;
use bevy::input::mouse::MouseMotion;
use bevy::prelude::*;

use crate::city::{CoreScore, MAP_HALF_EXTENT};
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
    pub jump_queued: bool,
    pub slam_queued: bool,
    pub vehicle_toggle_queued: bool,
    pub map_open: bool,
    map_pin_mode: bool,
    joystick_touch_id: Option<u64>,
    joystick_mouse_drag: bool,
    joystick_origin: Vec2,
    look_touch_id: Option<u64>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TouchZoneHit {
    MapToggle,
    VehicleToggle,
    Primary,
    Top,
    Mid,
    Low,
    Joystick,
    Look,
}

#[derive(Component)]
pub(crate) struct JoystickKnob;

#[derive(Component)]
pub(crate) struct HudText;

#[derive(Component)]
pub(crate) struct CrosshairDot;

#[derive(Component)]
pub(crate) struct VehicleBtnRoot;

#[derive(Component)]
pub(crate) struct VehicleBtnLabel;

#[derive(Component)]
pub(crate) struct MiniMapHeroDot;

#[derive(Component)]
pub(crate) struct MapOverlayRoot;

#[derive(Component)]
pub(crate) struct MapHeroDot;

#[derive(Component)]
pub(crate) struct MapModeLabel;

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
                ),
            );
    }
}

/// Shared non-overlapping touch hitbox classification used by both runtime input and automated tests.
pub fn classify_hud_touch(
    pos: Vec2,
    w: f32,
    h: f32,
    vehicle_btn_visible: bool,
) -> TouchZoneHit {
    // Top-right live Mini-Radar Map (92x92 at right: 22, top: 18)
    if pos.x >= w - 122.0 && pos.x <= w - 14.0 && pos.y >= 10.0 && pos.y <= 118.0 {
        return TouchZoneHit::MapToggle;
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
    if pos.x < w * 0.42 && pos.y > h * 0.40 {
        return TouchZoneHit::Joystick;
    }
    TouchZoneHit::Look
}

fn spawn_touch_hud(mut commands: Commands) {
    // Top-left live HUD text (safely inset from rounded corners / status bar)
    commands.spawn((
        HudText,
        Text::new("HERO · 0 m/s · Alt 0m · Cores 0/0"),
        TextFont::from_font_size(14.0),
        TextColor(Color::srgb(0.95, 0.97, 1.0)),
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(22.0),
            top: Val::Px(18.0),
            ..default()
        },
    ));

    // Top-right Always-Visible Live Mini-Radar Map (tap anywhere on it to open full City Map)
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
            // Subtle avenue grid lines
            for &frac in &[0.25_f32, 0.5, 0.75] {
                radar.spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        left: Val::Px(mini_size * frac),
                        top: Val::Px(0.0),
                        width: Val::Px(1.0),
                        height: Val::Px(mini_size),
                        ..default()
                    },
                    BackgroundColor(Color::srgba(0.5, 0.65, 0.85, 0.22)),
                ));
                radar.spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        left: Val::Px(0.0),
                        top: Val::Px(mini_size * frac),
                        width: Val::Px(mini_size),
                        height: Val::Px(1.0),
                        ..default()
                    },
                    BackgroundColor(Color::srgba(0.5, 0.65, 0.85, 0.22)),
                ));
            }

            // Helipad emerald marker on minimap (32, -32)
            let hx = mini_half + (32.0 / MAP_HALF_EXTENT) * mini_scale;
            let hz = mini_half + (-32.0 / MAP_HALF_EXTENT) * mini_scale;
            radar.spawn((
                Node {
                    position_type: PositionType::Absolute,
                    left: Val::Px(hx - 4.0),
                    top: Val::Px(hz - 4.0),
                    width: Val::Px(8.0),
                    height: Val::Px(8.0),
                    border_radius: BorderRadius::MAX,
                    ..default()
                },
                BackgroundColor(Color::srgb(0.10, 0.84, 0.52)),
            ));

            // Tank Yard amber marker on minimap (-32, -32)
            let tx = mini_half + (-32.0 / MAP_HALF_EXTENT) * mini_scale;
            let tz = mini_half + (-32.0 / MAP_HALF_EXTENT) * mini_scale;
            radar.spawn((
                Node {
                    position_type: PositionType::Absolute,
                    left: Val::Px(tx - 4.0),
                    top: Val::Px(tz - 4.0),
                    width: Val::Px(8.0),
                    height: Val::Px(8.0),
                    ..default()
                },
                BackgroundColor(Color::srgb(0.98, 0.62, 0.08)),
            ));

            // Live cyan Hero dot on minimap
            radar.spawn((
                MiniMapHeroDot,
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

            // Clear bottom label bar inside minimap so players immediately see it is tappable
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
        BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.7)),
        BackgroundColor::DEFAULT,
    ));

    // Bottom-left virtual analog thumbstick (128x128 at left: 22, bottom: 18 -> center (86, h-82))
    commands
        .spawn((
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
            JoystickKnob,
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

    // Contextual DRIVE / FLY / EXIT Vehicle Button cleanly between minimap and right action cluster
    commands
        .spawn((
            VehicleBtnRoot,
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
            VehicleBtnLabel,
            Text::new("DRIVE"),
            TextFont::from_font_size(12.0),
            TextColor(Color::srgb(0.03, 0.06, 0.10)),
        ));

    // Bottom-right non-overlapping ergonomic thumb-zone action buttons
    let buttons = [
        (
            ActionButtonLabel::Primary,
            "ROPE",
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
            "REEL",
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

    // Compact Interactive 6x6 City Map Overlay (272x276 so it fits cleanly even on 320px-tall phones!)
    let box_size = 196.0_f32;
    let box_half = box_size * 0.5;
    let box_scale = 88.0_f32;
    commands
        .spawn((
            MapOverlayRoot,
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
            // Header row: Mode toggle + clear Close [X] button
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
                        MapModeLabel,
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

            // 196x196 interactive map canvas box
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
                    // Avenue grid lines inside full map
                    for &frac in &[0.167_f32, 0.333, 0.5, 0.667, 0.833] {
                        map_box.spawn((
                            Node {
                                position_type: PositionType::Absolute,
                                left: Val::Px(box_size * frac),
                                top: Val::Px(0.0),
                                width: Val::Px(1.0),
                                height: Val::Px(box_size),
                                ..default()
                            },
                            BackgroundColor(Color::srgba(0.5, 0.65, 0.85, 0.22)),
                        ));
                        map_box.spawn((
                            Node {
                                position_type: PositionType::Absolute,
                                left: Val::Px(0.0),
                                top: Val::Px(box_size * frac),
                                width: Val::Px(box_size),
                                height: Val::Px(1.0),
                                ..default()
                            },
                            BackgroundColor(Color::srgba(0.5, 0.65, 0.85, 0.22)),
                        ));
                    }

                    // Helipad Marker (32, -32)
                    let hx = box_half + (32.0 / MAP_HALF_EXTENT) * box_scale;
                    let hz = box_half + (-32.0 / MAP_HALF_EXTENT) * box_scale;
                    map_box
                        .spawn((
                            Node {
                                position_type: PositionType::Absolute,
                                left: Val::Px(hx - 10.0),
                                top: Val::Px(hz - 10.0),
                                width: Val::Px(20.0),
                                height: Val::Px(20.0),
                                border_radius: BorderRadius::MAX,
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BackgroundColor(Color::srgb(0.08, 0.78, 0.50)),
                        ))
                        .with_child((
                            Text::new("H"),
                            TextFont::from_font_size(11.0),
                            TextColor(Color::srgb(0.02, 0.05, 0.08)),
                        ));

                    // Tank Yard Marker (-32, -32)
                    let tx = box_half + (-32.0 / MAP_HALF_EXTENT) * box_scale;
                    let tz = box_half + (-32.0 / MAP_HALF_EXTENT) * box_scale;
                    map_box
                        .spawn((
                            Node {
                                position_type: PositionType::Absolute,
                                left: Val::Px(tx - 10.0),
                                top: Val::Px(tz - 10.0),
                                width: Val::Px(20.0),
                                height: Val::Px(20.0),
                                justify_content: JustifyContent::Center,
                                align_items: AlignItems::Center,
                                ..default()
                            },
                            BackgroundColor(Color::srgb(0.95, 0.62, 0.08)),
                        ))
                        .with_child((
                            Text::new("T"),
                            TextFont::from_font_size(11.0),
                            TextColor(Color::srgb(0.02, 0.05, 0.08)),
                        ));

                    // Live Hero dot on full map
                    map_box.spawn((
                        MapHeroDot,
                        Node {
                            position_type: PositionType::Absolute,
                            left: Val::Px(box_half - 5.0),
                            top: Val::Px(box_half - 5.0),
                            width: Val::Px(10.0),
                            height: Val::Px(10.0),
                            border_radius: BorderRadius::MAX,
                            ..default()
                        },
                        BackgroundColor(Color::srgb(0.22, 0.90, 1.0)),
                    ));
                });

            panel.spawn((
                Text::new("H = Helipad   T = Tank Yard"),
                TextFont::from_font_size(10.0),
                TextColor(Color::srgb(0.68, 0.78, 0.90)),
                Node {
                    margin: UiRect::top(Val::Px(6.0)),
                    ..default()
                },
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

    // Tap outside modal closes it immediately
    if pos.x < modal_left || pos.x > modal_right || pos.y < modal_top || pos.y > modal_bottom {
        state.map_open = false;
        return;
    }

    let map_left = w * 0.5 - 98.0;
    let map_top = modal_top + 46.0;

    // Top-right red [X] close button inside modal header
    if pos.x >= modal_right - 44.0 && pos.y <= modal_top + 44.0 {
        state.map_open = false;
        return;
    }

    // Rest of modal header toggles Fast Travel vs Waypoint pin mode
    if pos.y < map_top {
        state.map_pin_mode = !state.map_pin_mode;
        return;
    }

    // Tap inside 196x196 map box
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

fn gather_mobile_touch_and_keyboard_input(
    touches: Res<Touches>,
    keys: Res<ButtonInput<KeyCode>>,
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    mut mouse_motion: MessageReader<MouseMotion>,
    windows: Query<&Window>,
    active_vehicle: Res<ActiveVehicle>,
    mut waypoint: ResMut<WaypointState>,
    mut state: ResMut<TouchInputState>,
) {
    let Ok(window) = windows.single() else {
        return;
    };
    let w = window.width().max(1.0);
    let h = window.height().max(1.0);
    let veh_btn_visible = active_vehicle.entity.is_some() || active_vehicle.nearby_entity.is_some();

    // Clear stale touch IDs automatically (prevents stuck touches on Android TouchPhase::Canceled)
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

    // Latch pulse events so FixedUpdate NEVER drops taps on low-FPS mobile phones
    if keys.just_pressed(KeyCode::Space) {
        state.jump_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyF) {
        state.slam_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyV) {
        state.vehicle_toggle_queued = true;
    }
    if keys.just_pressed(KeyCode::KeyM) || keys.just_pressed(KeyCode::Escape) {
        if keys.just_pressed(KeyCode::Escape) {
            state.map_open = false;
        } else {
            state.map_open = !state.map_open;
        }
    }

    let mut touch_primary = false;
    let mut touch_mid = false;
    let mut touch_top = false;
    let mut touch_low = false;

    for touch in touches.iter_just_pressed() {
        let pos = touch.position();
        let zone = classify_hud_touch(pos, w, h, veh_btn_visible);
        if zone == TouchZoneHit::MapToggle {
            state.map_open = !state.map_open;
            continue;
        }
        if state.map_open {
            handle_map_tap(pos, w, h, &mut state, &mut waypoint);
            continue;
        }
        match zone {
            TouchZoneHit::VehicleToggle => {
                state.vehicle_toggle_queued = true;
            }
            TouchZoneHit::Top => {
                state.jump_queued = true;
                touch_top = true;
            }
            TouchZoneHit::Low => {
                state.slam_queued = true;
                touch_low = true;
            }
            TouchZoneHit::Primary => {
                if active_vehicle.kind == Some(VehicleKind::Tank) {
                    state.slam_queued = true;
                }
                touch_primary = true;
            }
            TouchZoneHit::Mid => {
                touch_mid = true;
            }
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
            TouchZoneHit::MapToggle => {}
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
                match classify_hud_touch(pos, w, h, veh_btn_visible) {
                    TouchZoneHit::Primary => touch_primary = true,
                    TouchZoneHit::Mid => touch_mid = true,
                    TouchZoneHit::Top => touch_top = true,
                    TouchZoneHit::Low => touch_low = true,
                    _ => {}
                }
            }
        }
    }

    // Desktop / Web mouse support for HUD buttons, Joystick drag & Map
    if let Some(cursor) = window.cursor_position() {
        let zone = classify_hud_touch(cursor, w, h, veh_btn_visible);
        if mouse_buttons.just_pressed(MouseButton::Left) {
            if zone == TouchZoneHit::MapToggle {
                state.map_open = !state.map_open;
            } else if state.map_open {
                handle_map_tap(cursor, w, h, &mut state, &mut waypoint);
            } else {
                match zone {
                    TouchZoneHit::VehicleToggle => state.vehicle_toggle_queued = true,
                    TouchZoneHit::Top => state.jump_queued = true,
                    TouchZoneHit::Low => state.slam_queued = true,
                    TouchZoneHit::Primary => {
                        if active_vehicle.kind == Some(VehicleKind::Tank) {
                            state.slam_queued = true;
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
                    TouchZoneHit::Primary => touch_primary = true,
                    TouchZoneHit::Mid => touch_mid = true,
                    TouchZoneHit::Top => touch_top = true,
                    TouchZoneHit::Low => touch_low = true,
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

    // Always drain mouse_motion even when dragging joystick so browser event queue never backs up
    let allow_mouse_look = !state.map_open
        && !state.joystick_mouse_drag
        && (mouse_buttons.pressed(MouseButton::Right) || mouse_buttons.pressed(MouseButton::Left));
    for motion in mouse_motion.read() {
        if allow_mouse_look {
            state.look_delta += motion.delta;
        }
    }

    state.rope_held = touch_primary || keys.pressed(KeyCode::KeyE);
    state.reel_held = touch_mid || keys.pressed(KeyCode::ShiftLeft);
    state.ascend_held = touch_top || keys.pressed(KeyCode::Space);
    state.descend_held = touch_low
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
    score: Res<CoreScore>,
    vehicle: Res<ActiveVehicle>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut knob_q: Query<&mut Node, (With<JoystickKnob>, Without<MapHeroDot>, Without<MiniMapHeroDot>)>,
    mut mini_dot_q: Query<&mut Node, (With<MiniMapHeroDot>, Without<JoystickKnob>, Without<MapHeroDot>)>,
    mut map_dot_q: Query<&mut Node, (With<MapHeroDot>, Without<JoystickKnob>, Without<MiniMapHeroDot>)>,
    mut hud_q: Query<&mut Text, With<HudText>>,
) {
    // Quantize joystick knob updates so we only trigger Taffy UI layout when knob moves >= 2px.
    // This eliminates drag-button frame lag in WebGL2 and Android.
    let target_knob = Vec2::new(
        (state.move_axis.x * 36.0).round(),
        (-state.move_axis.y * 36.0).round(),
    );
    if (target_knob - cache.last_knob_px).length_squared() >= 4.0 {
        if let Ok(mut knob) = knob_q.single_mut() {
            knob.left = Val::Px(target_knob.x);
            knob.top = Val::Px(target_knob.y);
            cache.last_knob_px = target_knob;
        }
    }

    let dt = time.delta_secs();
    cache.hud_timer += dt;
    cache.map_dot_timer += dt;

    if let Ok((tf, vel)) = hero_q.single() {
        if cache.hud_timer >= 0.2 {
            cache.hud_timer = 0.0;
            if let Ok(mut text) = hud_q.single_mut() {
                let mode_str = vehicle.kind.map(|k| k.label()).unwrap_or("HERO");
                let next_hud = format!(
                    "{} · {:.0} m/s · Alt {:.0}m · Cores {}/{}",
                    mode_str,
                    vel.length(),
                    (tf.translation.y - 1.0).max(0.0),
                    score.collected,
                    score.total
                );
                if **text != next_hud {
                    **text = next_hud;
                }
            }
        }

        // Throttled live minimap + full map hero dot updates (8 Hz, delta-guarded)
        if cache.map_dot_timer >= 0.12 {
            cache.map_dot_timer = 0.0;
            let mini_x = (46.0 + (tf.translation.x / MAP_HALF_EXTENT) * 40.0 - 4.0)
                .clamp(4.0, 80.0)
                .round();
            let mini_z = (46.0 + (tf.translation.z / MAP_HALF_EXTENT) * 40.0 - 4.0)
                .clamp(4.0, 68.0)
                .round();
            let next_mini = Vec2::new(mini_x, mini_z);
            if (next_mini - cache.last_mini_px).length_squared() >= 1.5 {
                if let Ok(mut dot) = mini_dot_q.single_mut() {
                    dot.left = Val::Px(mini_x);
                    dot.top = Val::Px(mini_z);
                    cache.last_mini_px = next_mini;
                }
            }

            if state.map_open {
                if let Ok(mut dot) = map_dot_q.single_mut() {
                    let mx = (98.0 + (tf.translation.x / MAP_HALF_EXTENT) * 88.0 - 5.0)
                        .clamp(4.0, 182.0)
                        .round();
                    let mz = (98.0 + (tf.translation.z / MAP_HALF_EXTENT) * 88.0 - 5.0)
                        .clamp(4.0, 182.0)
                        .round();
                    dot.left = Val::Px(mx);
                    dot.top = Val::Px(mz);
                }
            }
        }
    }
}

pub(crate) fn update_buttons_and_map_hud(
    mut last_crosshair_mode: Local<u8>,
    state: Res<TouchInputState>,
    rope: Res<RopeState>,
    vehicle: Res<ActiveVehicle>,
    mut crosshair_q: Query<&mut BorderColor, With<CrosshairDot>>,
    mut veh_root_q: Query<
        (&mut Visibility, &mut BackgroundColor),
        (With<VehicleBtnRoot>, Without<MapOverlayRoot>),
    >,
    mut veh_label_q: Query<
        &mut Text,
        (
            With<VehicleBtnLabel>,
            Without<MapModeLabel>,
            Without<ActionButtonLabel>,
        ),
    >,
    mut map_root_q: Query<&mut Visibility, (With<MapOverlayRoot>, Without<VehicleBtnRoot>)>,
    mut map_mode_q: Query<
        &mut Text,
        (
            With<MapModeLabel>,
            Without<VehicleBtnLabel>,
            Without<ActionButtonLabel>,
        ),
    >,
    mut action_labels_q: Query<
        (&ActionButtonLabel, &mut Text),
        (Without<VehicleBtnLabel>, Without<MapModeLabel>),
    >,
) {
    if let Ok((mut vis, mut bg)) = veh_root_q.single_mut() {
        if let Some(kind) = vehicle.kind {
            if *vis != Visibility::Visible {
                *vis = Visibility::Visible;
            }
            let exit_col = Color::srgba(0.92, 0.25, 0.32, 0.92);
            if bg.0 != exit_col {
                bg.0 = exit_col;
            }
            if let Ok(mut label) = veh_label_q.single_mut() {
                let next_lbl = format!("EXIT {}", kind.label());
                if **label != next_lbl {
                    **label = next_lbl;
                }
            }
        } else if let Some(kind) = vehicle.nearby_kind {
            if *vis != Visibility::Visible {
                *vis = Visibility::Visible;
            }
            let enter_col = Color::srgba(0.08, 0.78, 0.50, 0.92);
            if bg.0 != enter_col {
                bg.0 = enter_col;
            }
            if let Ok(mut label) = veh_label_q.single_mut() {
                let next_lbl = match kind {
                    VehicleKind::Helicopter => "FLY HELI",
                    VehicleKind::Tank => "DRIVE TANK",
                    VehicleKind::Police => "DRIVE COP",
                    VehicleKind::Car => "DRIVE CAR",
                };
                if **label != next_lbl {
                    **label = next_lbl.into();
                }
            }
        } else if *vis != Visibility::Hidden {
            *vis = Visibility::Hidden;
        }
    }

    if let Ok(mut map_vis) = map_root_q.single_mut() {
        let target_vis = if state.map_open {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        if *map_vis != target_vis {
            *map_vis = target_vis;
        }
    }

    if state.map_open {
        if let Ok(mut mode_txt) = map_mode_q.single_mut() {
            let next_mode = if state.map_pin_mode {
                "TAP MAP: SET PIN (TAP: TELEPORT)"
            } else {
                "TAP MAP: TELEPORT (TAP: PIN)"
            };
            if **mode_txt != next_mode {
                **mode_txt = next_mode.into();
            }
        }
    }

    for (slot, mut text) in &mut action_labels_q {
        let next = match (vehicle.kind, slot) {
            (Some(VehicleKind::Helicopter), ActionButtonLabel::Top) => "UP",
            (Some(VehicleKind::Helicopter), ActionButtonLabel::Primary) => "DOWN",
            (Some(VehicleKind::Helicopter), ActionButtonLabel::Mid) => "BOOST",
            (Some(VehicleKind::Helicopter), ActionButtonLabel::Low) => "DESC",
            (Some(VehicleKind::Tank), ActionButtonLabel::Primary) => "FIRE",
            (Some(VehicleKind::Tank), ActionButtonLabel::Mid) => "BOOST",
            (Some(VehicleKind::Tank), ActionButtonLabel::Low) => "FIRE",
            (Some(VehicleKind::Tank), ActionButtonLabel::Top) => "AIM",
            (Some(VehicleKind::Car | VehicleKind::Police), ActionButtonLabel::Primary) => "BRAKE",
            (Some(VehicleKind::Car | VehicleKind::Police), ActionButtonLabel::Mid) => "TURBO",
            (Some(VehicleKind::Car | VehicleKind::Police), ActionButtonLabel::Top) => "HORN",
            (Some(VehicleKind::Car | VehicleKind::Police), ActionButtonLabel::Low) => "DRIFT",
            (None, ActionButtonLabel::Primary) => "ROPE",
            (None, ActionButtonLabel::Top) => "JUMP",
            (None, ActionButtonLabel::Mid) => "REEL",
            (None, ActionButtonLabel::Low) => "SLAM",
        };
        if **text != next {
            **text = next.into();
        }
    }

    let next_mode: u8 = if vehicle.kind == Some(VehicleKind::Tank) {
        1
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
                1 => BorderColor::all(Color::srgb(1.0, 0.45, 0.12)),
                2 => BorderColor::all(Color::srgb(0.98, 0.68, 0.14)),
                3 => BorderColor::all(Color::srgb(0.14, 0.88, 0.96)),
                _ => BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.7)),
            };
            *last_crosshair_mode = next_mode;
        }
    }
}
