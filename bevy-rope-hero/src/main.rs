use avian3d::prelude::*;
use bevy::prelude::*;
use bevy::window::WindowResolution;

mod city;
mod hero;
mod physics;
mod touch_controls;

use city::CityPlugin;
use hero::HeroPlugin;
use physics::RopePhysicsPlugin;
use touch_controls::TouchControlsPlugin;

fn main() {
    #[cfg(target_arch = "wasm32")]
    console_error_panic_hook::set_once();

    App::new()
        .insert_resource(ClearColor(Color::srgb(0.05, 0.08, 0.14)))
        .insert_resource(Gravity(Vec3::NEG_Y * 24.0))
        .add_plugins((
            DefaultPlugins.set(WindowPlugin {
                primary_window: Some(Window {
                    title: "Apex Rope Hero — Bevy Mobile".into(),
                    canvas: Some("#bevy-canvas".into()),
                    fit_canvas_to_parent: true,
                    prevent_default_event_handling: true,
                    resolution: WindowResolution::new(1280, 720),
                    ..default()
                }),
                ..default()
            }),
            PhysicsPlugins::default(),
            TouchControlsPlugin,
            CityPlugin,
            HeroPlugin,
            RopePhysicsPlugin,
        ))
        .run();
}
