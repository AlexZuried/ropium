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
    map_teleport_mode: bool,
    joystick_touch_id: Option<u64>,
    joystick_mouse_drag: bool,
    joystick_origin: Vec2,
    look_touch_id: Option<u64>,
}

#[derive(Component)]
struct JoystickKnob;

#[derive(Component)]
struct HudText;

#[derive(Component)]
struct CrosshairDot;

#[derive(Component)]
struct VehicleBtnRoot;

#[derive(Component)]
struct VehicleBtnLabel;

#[derive(Component)]
struct MapOverlayRoot;

#[derive(Component)]
struct MapHeroDot;

#[derive(Component)]
struct MapModeLabel;

#[derive(Component)]
enum ActionButtonLabel {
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
            .add_systems(Update, update_touch_hud_visuals);
    }
}

fn spawn_touch_hud(mut commands: Commands) {
    // Top-left live HUD text
    commands.spawn((
        HudText,
        Text::new("APEX ROPE HERO · 0.0 m/s · Cores 0"),
        TextFont::from_font_size(14.0),
        TextColor(Color::srgb(0.95, 0.97, 1.0)),
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(14.0),
            top: Val::Px(14.0),
            ..default()
        },
    ));

    // Top-right clickable MAP toggle button
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(16.0),
                top: Val::Px(12.0),
                width: Val::Px(74.0),
                height: Val::Px(40.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(8.0)),
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.72, 0.14, 0.85)),
            BackgroundColor(Color::srgba(0.05, 0.08, 0.16, 0.88)),
        ))
        .with_child((
            Text::new("MAP"),
            TextFont::from_font_size(13.0),
            TextColor(Color::srgb(0.98, 0.78, 0.25)),
        ));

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

    // Bottom-left virtual analog thumbstick
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(20.0),
                bottom: Val::Px(20.0),
                width: Val::Px(136.0),
                height: Val::Px(136.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::MAX,
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.32)),
            BackgroundColor(Color::srgba(0.05, 0.08, 0.14, 0.55)),
        ))
        .with_child((
            JoystickKnob,
            Node {
                width: Val::Px(52.0),
                height: Val::Px(52.0),
                border_radius: BorderRadius::MAX,
                border: UiRect::all(Val::Px(2.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.75, 0.25, 0.95)),
            BackgroundColor(Color::srgba(0.96, 0.62, 0.05, 0.85)),
        ));

    // Contextual DRIVE / FLY / EXIT Vehicle Button above right action cluster
    commands
        .spawn((
            VehicleBtnRoot,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                right: Val::Px(20.0),
                bottom: Val::Px(194.0),
                width: Val::Px(122.0),
                height: Val::Px(44.0),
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
            TextFont::from_font_size(13.0),
            TextColor(Color::srgb(0.03, 0.06, 0.10)),
        ));

    // Bottom-right ergonomic thumb-zone action buttons (generous touch targets)
    let buttons = [
        (
            ActionButtonLabel::Primary,
            "ROPE",
            20.0,
            20.0,
            78.0,
            Color::srgba(0.96, 0.62, 0.05, 0.90),
        ),
        (
            ActionButtonLabel::Top,
            "JUMP",
            24.0,
            116.0,
            62.0,
            Color::srgba(0.14, 0.56, 0.92, 0.88),
        ),
        (
            ActionButtonLabel::Mid,
            "REEL",
            114.0,
            96.0,
            62.0,
            Color::srgba(0.06, 0.72, 0.84, 0.88),
        ),
        (
            ActionButtonLabel::Low,
            "SLAM",
            114.0,
            20.0,
            62.0,
            Color::srgba(0.92, 0.35, 0.12, 0.88),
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
                BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.45)),
                BackgroundColor(bg),
            ))
            .with_child((
                kind,
                Text::new(label),
                TextFont::from_font_size(12.0),
                TextColor(Color::srgb(0.04, 0.06, 0.1)),
            ));
    }

    // Clickable Interactive 6x6 City Map Overlay (toggled by top-right MAP button or M key)
    commands
        .spawn((
            MapOverlayRoot,
            Visibility::Hidden,
            Node {
                position_type: PositionType::Absolute,
                left: Val::Percent(50.0),
                top: Val::Percent(50.0),
                width: Val::Px(300.0),
                height: Val::Px(340.0),
                margin: UiRect {
                    left: Val::Px(-150.0),
                    top: Val::Px(-170.0),
                    ..default()
                },
                flex_direction: FlexDirection::Column,
                align_items: AlignItems::Center,
                padding: UiRect::all(Val::Px(12.0)),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::all(Val::Px(12.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.72, 0.14, 0.8)),
            BackgroundColor(Color::srgba(0.04, 0.07, 0.14, 0.95)),
        ))
        .with_children(|panel| {
            panel.spawn((
                MapModeLabel,
                Text::new("CITY MAP — TAP TO FAST TRAVEL (TOP = MODE)"),
                TextFont::from_font_size(11.0),
                TextColor(Color::srgb(0.95, 0.97, 1.0)),
            ));

            // 260x260 interactive map canvas box
            panel
                .spawn((
                    Node {
                        margin: UiRect::top(Val::Px(10.0)),
                        width: Val::Px(260.0),
                        height: Val::Px(260.0),
                        border: UiRect::all(Val::Px(1.5)),
                        ..default()
                    },
                    BorderColor::all(Color::srgba(0.5, 0.6, 0.75, 0.55)),
                    BackgroundColor(Color::srgb(0.07, 0.11, 0.20)),
                ))
                .with_children(|map_box| {
                    // Helipad Marker at (32, -32) -> relative to 260x260
                    let hx = 130.0 + (32.0 / MAP_HALF_EXTENT) * 120.0;
                    let hz = 130.0 + (-32.0 / MAP_HALF_EXTENT) * 120.0;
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
                            BackgroundColor(Color::srgb(0.08, 0.76, 0.48)),
                        ))
                        .with_child((
                            Text::new("H"),
                            TextFont::from_font_size(11.0),
                            TextColor(Color::srgb(0.02, 0.05, 0.08)),
                        ));

                    // Tank Yard Marker at (-32, -32)
                    let tx = 130.0 + (-32.0 / MAP_HALF_EXTENT) * 120.0;
                    let tz = 130.0 + (-32.0 / MAP_HALF_EXTENT) * 120.0;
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

                    // Live Hero dot on map
                    map_box.spawn((
                        MapHeroDot,
                        Node {
                            position_type: PositionType::Absolute,
                            left: Val::Px(125.0),
                            top: Val::Px(125.0),
                            width: Val::Px(10.0),
                            height: Val::Px(10.0),
                            border_radius: BorderRadius::MAX,
                            ..default()
                        },
                        BackgroundColor(Color::srgb(0.22, 0.88, 0.98)),
                    ));
                });

            panel.spawn((
                Text::new("H = Helipad   T = Tank Yard   Tap MAP to close"),
                TextFont::from_font_size(10.0),
                TextColor(Color::srgb(0.65, 0.74, 0.86)),
                Node {
                    margin: UiRect::top(Val::Px(8.0)),
                    ..default()
                },
            ));
        });
}

fn handle_map_tap(
    pos: Vec2,
    w: f32,
    h: f32,
    state: &mut TouchInputState,
    waypoint: &mut WaypointState,
) {
    let map_left = w * 0.5 - 130.0;
    let map_top = h * 0.5 - 136.0;
    // Tap header of map modal to toggle Fast Travel vs Waypoint pin mode
    if pos.x >= w * 0.5 - 150.0
        && pos.x <= w * 0.5 + 150.0
        && pos.y >= h * 0.5 - 170.0
        && pos.y < map_top
    {
        state.map_teleport_mode = !state.map_teleport_mode;
        return;
    }
    // Tap inside 260x260 map box
    if pos.x >= map_left
        && pos.x <= map_left + 260.0
        && pos.y >= map_top
        && pos.y <= map_top + 260.0
    {
        let nx = ((pos.x - (map_left + 130.0)) / 120.0).clamp(-1.0, 1.0);
        let nz = ((pos.y - (map_top + 130.0)) / 120.0).clamp(-1.0, 1.0);
        let world_pt = Vec2::new(nx * MAP_HALF_EXTENT, nz * MAP_HALF_EXTENT);
        if state.map_teleport_mode {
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

    // Clear stale touch IDs automatically (prevents stuck touches on Android TouchPhase::Canceled!)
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
    if keys.just_pressed(KeyCode::KeyM) {
        state.map_open = !state.map_open;
    }

    let in_circle_btn = |pos: Vec2, right: f32, bottom: f32, size: f32| -> bool {
        let cx = w - right - size * 0.5;
        let cy = h - bottom - size * 0.5;
        pos.distance(Vec2::new(cx, cy)) <= size * 0.72
    };

    let in_map_toggle = |pos: Vec2| -> bool {
        pos.x >= w - 102.0 && pos.x <= w - 6.0 && pos.y >= 4.0 && pos.y <= 64.0
    };

    let in_vehicle_btn = |pos: Vec2| -> bool {
        (active_vehicle.entity.is_some() || active_vehicle.nearby_entity.is_some())
            && pos.x >= w - 150.0
            && pos.x <= w - 12.0
            && pos.y >= h - 246.0
            && pos.y <= h - 186.0
    };

    let mut touch_primary = false;
    let mut touch_mid = false;
    let mut touch_top = false;
    let mut touch_low = false;

    for touch in touches.iter_just_pressed() {
        let pos = touch.position();
        if in_map_toggle(pos) {
            state.map_open = !state.map_open;
            continue;
        }
        if state.map_open {
            handle_map_tap(pos, w, h, &mut state, &mut waypoint);
            continue;
        }
        if in_vehicle_btn(pos) {
            state.vehicle_toggle_queued = true;
        } else if in_circle_btn(pos, 24.0, 116.0, 62.0) {
            state.jump_queued = true;
            touch_top = true;
        } else if in_circle_btn(pos, 114.0, 20.0, 62.0) {
            state.slam_queued = true;
            touch_low = true;
        } else if in_circle_btn(pos, 20.0, 20.0, 78.0) {
            if active_vehicle.kind == Some(VehicleKind::Tank) {
                state.slam_queued = true;
            }
            touch_primary = true;
        } else if in_circle_btn(pos, 114.0, 96.0, 62.0) {
            touch_mid = true;
        } else if pos.x < w * 0.44 && pos.y > h * 0.42 && state.joystick_touch_id.is_none() {
            state.joystick_touch_id = Some(touch.id());
            state.joystick_origin = Vec2::new(88.0, h - 88.0);
        } else if state.look_touch_id.is_none() {
            state.look_touch_id = Some(touch.id());
        }
    }

    let mut joy_vec = Vec2::ZERO;
    if !state.map_open {
        for touch in touches.iter() {
            let pos = touch.position();
            if Some(touch.id()) == state.joystick_touch_id {
                let delta = pos - state.joystick_origin;
                joy_vec = (delta / 48.0).clamp_length_max(1.0);
                joy_vec.y = -joy_vec.y;
            } else if Some(touch.id()) == state.look_touch_id {
                state.look_delta += touch.delta();
            } else if in_circle_btn(pos, 20.0, 20.0, 78.0) {
                touch_primary = true;
            } else if in_circle_btn(pos, 114.0, 96.0, 62.0) {
                touch_mid = true;
            } else if in_circle_btn(pos, 24.0, 116.0, 62.0) {
                touch_top = true;
            } else if in_circle_btn(pos, 114.0, 20.0, 62.0) {
                touch_low = true;
            }
        }
    }

    // Desktop / Web mouse support for HUD buttons & Map
    if let Some(cursor) = window.cursor_position() {
        if mouse_buttons.just_pressed(MouseButton::Left) {
            if in_map_toggle(cursor) {
                state.map_open = !state.map_open;
            } else if state.map_open {
                handle_map_tap(cursor, w, h, &mut state, &mut waypoint);
            } else if in_vehicle_btn(cursor) {
                state.vehicle_toggle_queued = true;
            } else if in_circle_btn(cursor, 24.0, 116.0, 62.0) {
                state.jump_queued = true;
            } else if in_circle_btn(cursor, 114.0, 20.0, 62.0) {
                state.slam_queued = true;
            } else if in_circle_btn(cursor, 20.0, 20.0, 78.0)
                && active_vehicle.kind == Some(VehicleKind::Tank)
            {
                state.slam_queued = true;
            } else if cursor.distance(Vec2::new(88.0, h - 88.0)) <= 78.0 {
                state.joystick_mouse_drag = true;
                state.joystick_origin = Vec2::new(88.0, h - 88.0);
            }
        }
        if !state.map_open && mouse_buttons.pressed(MouseButton::Left) {
            if state.joystick_mouse_drag {
                let delta = cursor - state.joystick_origin;
                joy_vec = (delta / 48.0).clamp_length_max(1.0);
                joy_vec.y = -joy_vec.y;
            } else if in_circle_btn(cursor, 20.0, 20.0, 78.0) {
                touch_primary = true;
            } else if in_circle_btn(cursor, 114.0, 96.0, 62.0) {
                touch_mid = true;
            } else if in_circle_btn(cursor, 24.0, 116.0, 62.0) {
                touch_top = true;
            } else if in_circle_btn(cursor, 114.0, 20.0, 62.0) {
                touch_low = true;
            }
        } else {
            state.joystick_mouse_drag = false;
        }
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

    for motion in mouse_motion.read() {
        if !state.map_open
            && !state.joystick_mouse_drag
            && (mouse_buttons.pressed(MouseButton::Right)
                || mouse_buttons.pressed(MouseButton::Left))
        {
            state.look_delta += motion.delta;
        }
    }

    state.rope_held = touch_primary || keys.pressed(KeyCode::KeyE);
    state.reel_held = touch_mid || keys.pressed(KeyCode::ShiftLeft);
    state.ascend_held = touch_top || keys.pressed(KeyCode::Space);
    state.descend_held = touch_low || touch_primary || keys.pressed(KeyCode::KeyF);
}

fn update_touch_hud_visuals(
    time: Res<Time>,
    mut hud_timer: Local<f32>,
    state: Res<TouchInputState>,
    rope: Res<RopeState>,
    score: Res<CoreScore>,
    vehicle: Res<ActiveVehicle>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut knob_q: Query<&mut Node, (With<JoystickKnob>, Without<MapHeroDot>)>,
    mut hud_q: Query<&mut Text, (With<HudText>, Without<VehicleBtnLabel>, Without<MapModeLabel>, Without<ActionButtonLabel>)>,
    mut crosshair_q: Query<&mut BorderColor, With<CrosshairDot>>,
    mut veh_root_q: Query<(&mut Visibility, &mut BackgroundColor), (With<VehicleBtnRoot>, Without<MapOverlayRoot>)>,
    mut veh_label_q: Query<&mut Text, (With<VehicleBtnLabel>, Without<HudText>, Without<MapModeLabel>, Without<ActionButtonLabel>)>,
    mut map_root_q: Query<&mut Visibility, (With<MapOverlayRoot>, Without<VehicleBtnRoot>)>,
    mut map_dot_q: Query<&mut Node, (With<MapHeroDot>, Without<JoystickKnob>)>,
    mut map_mode_q: Query<&mut Text, (With<MapModeLabel>, Without<HudText>, Without<VehicleBtnLabel>, Without<ActionButtonLabel>)>,
    mut action_labels_q: Query<(&ActionButtonLabel, &mut Text), (Without<HudText>, Without<VehicleBtnLabel>, Without<MapModeLabel>)>,
) {
    if let Ok(mut knob) = knob_q.single_mut() {
        knob.left = Val::Px(state.move_axis.x * 40.0);
        knob.top = Val::Px(-state.move_axis.y * 40.0);
    }

    *hud_timer += time.delta_secs();
    if let Ok((tf, vel)) = hero_q.single() {
        if *hud_timer >= 0.2 {
            *hud_timer = 0.0;
            if let Ok(mut text) = hud_q.single_mut() {
                let mode_str = vehicle.kind.map(|k| k.label()).unwrap_or("HERO");
                let next_hud = format!(
                    "{} · {:.0} m/s · Alt {:.0}m · Cores {}/{}",
                    mode_str,
                    vel.length(),
                    tf.translation.y.max(0.0),
                    score.collected,
                    score.total
                );
                if **text != next_hud {
                    **text = next_hud;
                }
            }
        }
        if state.map_open {
            if let Ok(mut dot) = map_dot_q.single_mut() {
                let mx = 130.0 + (tf.translation.x / MAP_HALF_EXTENT) * 120.0;
                let mz = 130.0 + (tf.translation.z / MAP_HALF_EXTENT) * 120.0;
                dot.left = Val::Px((mx - 5.0).clamp(4.0, 246.0));
                dot.top = Val::Px((mz - 5.0).clamp(4.0, 246.0));
            }
        }
    }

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
            let next_mode = if state.map_teleport_mode {
                "CITY MAP — TAP TO SET PIN (TAP HERE: TELEPORT)"
            } else {
                "CITY MAP — TAP TO TELEPORT (TAP HERE: PIN)"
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

    if let Ok(mut border) = crosshair_q.single_mut() {
        *border = if vehicle.kind == Some(VehicleKind::Tank) {
            BorderColor::all(Color::srgb(1.0, 0.45, 0.12))
        } else if rope.active {
            BorderColor::all(Color::srgb(0.98, 0.68, 0.14))
        } else if rope.candidate_hit.is_some() {
            BorderColor::all(Color::srgb(0.14, 0.88, 0.96))
        } else {
            BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.7))
        };
    }
}
