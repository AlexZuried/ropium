use avian3d::prelude::LinearVelocity;
use bevy::input::mouse::MouseMotion;
use bevy::prelude::*;

use crate::city::CoreScore;
use crate::hero::Hero;
use crate::physics::RopeState;

#[derive(Resource, Default)]
pub struct TouchInputState {
    pub move_axis: Vec2,
    pub look_delta: Vec2,
    pub rope_held: bool,
    pub reel_held: bool,
    pub jump_just_pressed: bool,
    pub slam_just_pressed: bool,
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
enum ActionButton {
    Rope,
    Reel,
    Jump,
    Slam,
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
        TextFont::from_font_size(15.0),
        TextColor(Color::srgb(0.95, 0.97, 1.0)),
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(18.0),
            top: Val::Px(14.0),
            ..default()
        },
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
                left: Val::Px(24.0),
                bottom: Val::Px(24.0),
                width: Val::Px(132.0),
                height: Val::Px(132.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::MAX,
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.3)),
            BackgroundColor(Color::srgba(0.05, 0.08, 0.14, 0.55)),
        ))
        .with_child((
            JoystickKnob,
            Node {
                width: Val::Px(50.0),
                height: Val::Px(50.0),
                border_radius: BorderRadius::MAX,
                border: UiRect::all(Val::Px(2.0)),
                ..default()
            },
            BorderColor::all(Color::srgba(0.98, 0.75, 0.25, 0.95)),
            BackgroundColor(Color::srgba(0.96, 0.62, 0.05, 0.85)),
        ));

    // Bottom-right ergonomic thumb-zone action buttons
    let buttons = [
        (ActionButton::Rope, "ROPE", 24.0, 24.0, 74.0, Color::srgba(0.96, 0.62, 0.05, 0.88)),
        (ActionButton::Jump, "JUMP", 28.0, 114.0, 58.0, Color::srgba(0.14, 0.56, 0.92, 0.85)),
        (ActionButton::Reel, "REEL", 112.0, 92.0, 58.0, Color::srgba(0.06, 0.72, 0.84, 0.85)),
        (ActionButton::Slam, "SLAM", 112.0, 24.0, 58.0, Color::srgba(0.92, 0.35, 0.12, 0.85)),
    ];

    for (kind, label, right_px, bottom_px, size_px, bg) in buttons {
        commands
            .spawn((
                kind,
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
                Text::new(label),
                TextFont::from_font_size(12.0),
                TextColor(Color::srgb(0.04, 0.06, 0.1)),
            ));
    }
}

fn gather_mobile_touch_and_keyboard_input(
    touches: Res<Touches>,
    keys: Res<ButtonInput<KeyCode>>,
    mouse_buttons: Res<ButtonInput<MouseButton>>,
    mut mouse_motion: MessageReader<MouseMotion>,
    windows: Query<&Window>,
    mut state: ResMut<TouchInputState>,
) {
    let Ok(window) = windows.single() else {
        return;
    };
    let w = window.width().max(1.0);
    let h = window.height().max(1.0);

    state.look_delta = Vec2::ZERO;
    state.jump_just_pressed = keys.just_pressed(KeyCode::Space);
    state.slam_just_pressed = keys.just_pressed(KeyCode::KeyF);

    let mut touch_rope = false;
    let mut touch_reel = false;

    // Helper closures matching the visible Bevy UI button positions
    let in_btn = |pos: Vec2, right: f32, bottom: f32, size: f32| -> bool {
        let cx = w - right - size * 0.5;
        let cy = h - bottom - size * 0.5;
        pos.distance(Vec2::new(cx, cy)) <= size * 0.62
    };

    for touch in touches.iter_just_pressed() {
        let pos = touch.position();
        if in_btn(pos, 28.0, 114.0, 58.0) {
            state.jump_just_pressed = true;
        } else if in_btn(pos, 112.0, 24.0, 58.0) {
            state.slam_just_pressed = true;
        } else if in_btn(pos, 24.0, 24.0, 74.0) || in_btn(pos, 112.0, 92.0, 58.0) {
            // Handled while held in touches.iter()
        } else if pos.x < w * 0.42 && pos.y > h * 0.45 && state.joystick_touch_id.is_none() {
            state.joystick_touch_id = Some(touch.id());
            state.joystick_origin = Vec2::new(90.0, h - 90.0);
        } else if state.look_touch_id.is_none() {
            state.look_touch_id = Some(touch.id());
        }
    }

    let mut joy_vec = Vec2::ZERO;
    for touch in touches.iter() {
        let pos = touch.position();
        if Some(touch.id()) == state.joystick_touch_id {
            let delta = pos - state.joystick_origin;
            joy_vec = (delta / 48.0).clamp_length_max(1.0);
            joy_vec.y = -joy_vec.y;
        } else if Some(touch.id()) == state.look_touch_id {
            state.look_delta += touch.delta();
        } else if in_btn(pos, 24.0, 24.0, 74.0) {
            touch_rope = true;
        } else if in_btn(pos, 112.0, 92.0, 58.0) {
            touch_reel = true;
        }
    }

    for released in touches.iter_just_released() {
        if Some(released.id()) == state.joystick_touch_id {
            state.joystick_touch_id = None;
        }
        if Some(released.id()) == state.look_touch_id {
            state.look_touch_id = None;
        }
    }

    // Desktop mouse click/drag support for virtual joystick & buttons too
    if let Some(cursor) = window.cursor_position() {
        if mouse_buttons.just_pressed(MouseButton::Left) {
            if in_btn(cursor, 28.0, 114.0, 58.0) {
                state.jump_just_pressed = true;
            } else if in_btn(cursor, 112.0, 24.0, 58.0) {
                state.slam_just_pressed = true;
            } else if cursor.distance(Vec2::new(90.0, h - 90.0)) <= 76.0 {
                state.joystick_mouse_drag = true;
                state.joystick_origin = Vec2::new(90.0, h - 90.0);
            }
        }
        if mouse_buttons.pressed(MouseButton::Left) {
            if state.joystick_mouse_drag {
                let delta = cursor - state.joystick_origin;
                joy_vec = (delta / 48.0).clamp_length_max(1.0);
                joy_vec.y = -joy_vec.y;
            } else if in_btn(cursor, 24.0, 24.0, 74.0) {
                touch_rope = true;
            } else if in_btn(cursor, 112.0, 92.0, 58.0) {
                touch_reel = true;
            }
        } else {
            state.joystick_mouse_drag = false;
        }
    }

    // Desktop keyboard movement fallback
    let mut kb_axis = Vec2::ZERO;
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

    state.move_axis = if joy_vec.length_squared() > 0.01 {
        joy_vec
    } else {
        kb_axis.normalize_or_zero()
    };

    for motion in mouse_motion.read() {
        if !state.joystick_mouse_drag
            && (mouse_buttons.pressed(MouseButton::Right) || mouse_buttons.pressed(MouseButton::Left))
        {
            state.look_delta += motion.delta;
        }
    }

    state.rope_held = touch_rope || keys.pressed(KeyCode::KeyE);
    state.reel_held = touch_reel || keys.pressed(KeyCode::ShiftLeft);
}

fn update_touch_hud_visuals(
    state: Res<TouchInputState>,
    rope: Res<RopeState>,
    score: Res<CoreScore>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut knob_q: Query<&mut Node, With<JoystickKnob>>,
    mut hud_q: Query<&mut Text, With<HudText>>,
    mut crosshair_q: Query<&mut BorderColor, With<CrosshairDot>>,
) {
    if let Ok(mut knob) = knob_q.single_mut() {
        knob.left = Val::Px(state.move_axis.x * 40.0);
        knob.top = Val::Px(-state.move_axis.y * 40.0);
    }

    if let Ok((tf, vel)) = hero_q.single() {
        if let Ok(mut text) = hud_q.single_mut() {
            **text = format!(
                "APEX ROPE HERO  ·  {:.1} m/s  ·  Alt {:.1}m  ·  Cores {}/{}",
                vel.length(),
                tf.translation.y.max(0.0),
                score.collected,
                score.total
            );
        }
    }

    if let Ok(mut border) = crosshair_q.single_mut() {
        *border = if rope.active {
            BorderColor::all(Color::srgb(0.98, 0.68, 0.14))
        } else if rope.candidate_hit.is_some() {
            BorderColor::all(Color::srgb(0.14, 0.88, 0.96))
        } else {
            BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.7))
        };
    }
}
