use avian3d::prelude::*;
use bevy::prelude::*;
#[cfg(not(any(target_os = "android", target_arch = "wasm32")))]
use bevy::window::WindowResolution;

mod assets_loader;
mod city;
mod hero;
mod physics;
mod touch_controls;

use assets_loader::GlbAssetsPlugin;
use city::CityPlugin;
use hero::HeroPlugin;
use physics::RopePhysicsPlugin;
use touch_controls::TouchControlsPlugin;

pub fn run_app() {
    #[cfg(target_arch = "wasm32")]
    console_error_panic_hook::set_once();

    #[allow(unused_mut)]
    let mut primary_window = Window {
        title: "Apex Rope Hero — Bevy Mobile".into(),
        canvas: cfg!(target_arch = "wasm32").then(|| "#bevy-canvas".into()),
        fit_canvas_to_parent: true,
        prevent_default_event_handling: true,
        ..default()
    };

    #[cfg(not(any(target_os = "android", target_arch = "wasm32")))]
    {
        primary_window.resolution = WindowResolution::new(1280, 720);
    }

    App::new()
        .insert_resource(ClearColor(Color::srgb(0.11, 0.19, 0.34)))
        .insert_resource(GlobalAmbientLight {
            color: Color::srgb(0.88, 0.93, 1.0),
            brightness: 900.0,
            affects_lightmapped_meshes: true,
        })
        .insert_resource(Gravity(Vec3::NEG_Y * 24.0))
        .insert_resource(Time::<Fixed>::from_hz(60.0))
        .add_plugins((
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(primary_window),
                    ..default()
                })
                .disable::<bevy::gilrs::GilrsPlugin>(),
            PhysicsPlugins::default(),
            GlbAssetsPlugin,
            TouchControlsPlugin,
            CityPlugin,
            HeroPlugin,
            RopePhysicsPlugin,
        ))
        .run();
}

#[cfg(target_os = "android")]
#[bevy_main]
fn main() {
    run_app();
}
