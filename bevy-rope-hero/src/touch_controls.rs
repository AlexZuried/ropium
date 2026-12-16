use bevy::input::mouse::MouseMotion;
use bevy::prelude::*;

#[derive(Resource, Default)]
pub struct TouchInputState {
    pub move_axis: Vec2,
    pub look_delta: Vec2,
    pub rope_held: bool,
    pub reel_held: bool,
    pub jump_just_pressed: bool,
    pub slam_just_pressed: bool,
    joystick_touch_id: Option<u64>,
    joystick_origin: Vec2,
    look_touch_id: Option<u64>,
}

pub struct TouchControlsPlugin;

impl Plugin for TouchControlsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<TouchInputState>()
            .add_systems(Startup, spawn_touch_hud)
            .add_systems(PreUpdate, gather_mobile_touch_and_keyboard_input);
    }
}

fn spawn_touch_hud(mut commands: Commands) {
    // Minimal mobile control zone indicators (bottom-left joystick ring, bottom-right buttons)
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                left: Val::Px(28.0),
                bottom: Val::Px(28.0),
                width: Val::Px(116.0),
                height: Val::Px(116.0),
                border: UiRect::all(Val::Px(2.0)),
                border_radius: BorderRadius::MAX,
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                ..default()
            },
            BorderColor::all(Color::srgba(1.0, 1.0, 1.0, 0.22)),
            BackgroundColor(Color::srgba(0.05, 0.08, 0.14, 0.35)),
        ))
        .with_child((
            Node {
                width: Val::Px(44.0),
                height: Val::Px(44.0),
                border_radius: BorderRadius::MAX,
                ..default()
            },
            BackgroundColor(Color::srgba(0.96, 0.62, 0.05, 0.78)),
        ));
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

    for touch in touches.iter_just_pressed() {
        let pos = touch.position();
        // Bottom-right action buttons (Thumb Zone)
        if pos.x > w * 0.65 && pos.y > h * 0.55 {
            if pos.x > w * 0.82 && pos.y < h * 0.76 {
                state.jump_just_pressed = true;
            } else if pos.x < w * 0.80 && pos.y > h * 0.78 {
                state.slam_just_pressed = true;
            }
        } else if pos.x < w * 0.45 && state.joystick_touch_id.is_none() {
            state.joystick_touch_id = Some(touch.id());
            state.joystick_origin = pos;
        } else if state.look_touch_id.is_none() {
            state.look_touch_id = Some(touch.id());
        }
    }

    let mut joy_vec = Vec2::ZERO;
    for touch in touches.iter() {
        let pos = touch.position();
        if Some(touch.id()) == state.joystick_touch_id {
            let delta = pos - state.joystick_origin;
            let max_r = 56.0;
            joy_vec = (delta / max_r).clamp_length_max(1.0);
            // Invert Y because screen Y points downward
            joy_vec.y = -joy_vec.y;
        } else if Some(touch.id()) == state.look_touch_id {
            state.look_delta += touch.delta();
        } else if pos.x > w * 0.65 && pos.y > h * 0.55 {
            if pos.x > w * 0.80 && pos.y > h * 0.75 {
                touch_rope = true;
            } else if pos.x <= w * 0.80 && pos.y <= h * 0.76 {
                touch_reel = true;
            }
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

    // Desktop keyboard/mouse fallback for testing on GitHub Pages desktop browsers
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
        if mouse_buttons.pressed(MouseButton::Right) || mouse_buttons.pressed(MouseButton::Left) {
            state.look_delta += motion.delta;
        }
    }

    state.rope_held = touch_rope || keys.pressed(KeyCode::KeyE) || mouse_buttons.pressed(MouseButton::Left);
    state.reel_held = touch_reel || keys.pressed(KeyCode::ShiftLeft);
}
