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

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use avian3d::prelude::*;
    use bevy::ecs::system::RunSystemOnce;
    use bevy::prelude::*;
    use bevy::time::TimeUpdateStrategy;

    use crate::city::{
        CoreScore, DynamicProp, Helicopter, TrafficCar, update_energy_cores, update_traffic_cars,
    };
    use crate::hero::{
        Hero, HeroCamera, animate_hero_limbs, update_hero_visibility_and_orientation,
        update_third_person_camera,
    };
    use crate::physics::{
        ActiveVehicle, CannonFlash, RopeState, SlamWaveFlash, VehicleKind, WaypointState,
        animate_rotors_and_turrets, apply_hero_movement_and_pendulum, apply_shockwave_slam,
        control_active_car, control_active_helicopter, control_active_tank,
        detect_and_toggle_vehicles, fire_tank_cannon, handle_rope_grapple, is_hero_grounded,
        process_map_teleport,
    };
    use crate::touch_controls::{
        TouchInputState, TouchZoneHit, classify_hud_touch, handle_map_tap,
        update_buttons_and_map_hud, update_joystick_and_minimap_hud,
    };

    fn build_headless_physics_app() -> App {
        let mut app = App::new();
        app.insert_resource(Gravity(Vec3::NEG_Y * 24.0))
            .insert_resource(Time::<Fixed>::from_hz(60.0))
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f32(
                1.0 / 60.0,
            )))
            .init_resource::<AppTypeRegistry>()
            .add_plugins((
                MinimalPlugins,
                TransformPlugin,
                bevy::diagnostic::DiagnosticsPlugin,
                bevy::input::InputPlugin,
                bevy::asset::AssetPlugin::default(),
                bevy::scene::ScenePlugin,
            ))
            .init_asset::<Mesh>()
            .add_plugins(PhysicsPlugins::default())
            .init_resource::<TouchInputState>()
            .init_resource::<RopeState>()
            .init_resource::<ActiveVehicle>()
            .init_resource::<WaypointState>()
            .init_resource::<SlamWaveFlash>()
            .init_resource::<CannonFlash>()
            .init_resource::<CoreScore>()
            .add_systems(
                FixedUpdate,
                (
                    update_traffic_cars,
                    process_map_teleport,
                    detect_and_toggle_vehicles,
                    handle_rope_grapple,
                    apply_hero_movement_and_pendulum,
                    control_active_car,
                    control_active_helicopter,
                    control_active_tank,
                    fire_tank_cannon,
                    apply_shockwave_slam,
                )
                    .chain(),
            )
            .add_systems(
                Update,
                (
                    update_energy_cores,
                    update_hero_visibility_and_orientation,
                    animate_hero_limbs,
                    update_third_person_camera,
                    animate_rotors_and_turrets,
                    update_joystick_and_minimap_hud,
                    update_buttons_and_map_hud,
                ),
            );

        // Static asphalt ground plane matching city.rs (top surface at y = 0.0)
        app.world_mut().spawn((
            Transform::from_xyz(0.0, -1.0, 0.0).with_scale(Vec3::new(520.0, 2.0, 520.0)),
            RigidBody::Static,
            Collider::cuboid(1.0, 1.0, 1.0),
        ));
        app.world_mut().spawn((
            HeroCamera {
                yaw: 0.0,
                pitch: -0.18,
            },
            Transform::from_xyz(0.0, 5.5, 10.5),
            Projection::Perspective(PerspectiveProjection::default()),
        ));
        app.finish();
        app.cleanup();
        app
    }

    fn spawn_test_hero(app: &mut App, pos: Vec3) -> Entity {
        app.world_mut()
            .spawn((
                Hero,
                Position(pos),
                Transform::from_translation(pos),
                RigidBody::Dynamic,
                SweptCcd::default(),
                Collider::capsule(0.45, 1.1),
                LockedAxes::ROTATION_LOCKED,
                Mass(75.0),
                LinearDamping(0.22),
                Friction::new(0.4),
            ))
            .id()
    }

    fn step_ticks(app: &mut App, ticks: usize) {
        for _ in 0..ticks {
            app.update();
        }
    }

    #[test]
    fn test_touch_hud_zones_phone_and_desktop() {
        for (w, h) in [(820.0_f32, 360.0_f32), (1280.0_f32, 720.0_f32)] {
            // Top-right Mini-Radar Map toggle
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 68.0, 64.0), w, h, true),
                TouchZoneHit::MapToggle
            );
            // Vehicle Drive/Exit button cleanly separated from minimap and JUMP
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 80.0, h - 205.0), w, h, true),
                TouchZoneHit::VehicleToggle
            );
            // Action button centers must map uniquely with zero overlap
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 55.0, h - 55.0), w, h, true),
                TouchZoneHit::Primary
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 53.0, h - 139.0), w, h, true),
                TouchZoneHit::Top
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 141.0, h - 125.0), w, h, true),
                TouchZoneHit::Mid
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 141.0, h - 47.0), w, h, true),
                TouchZoneHit::Low
            );
            // Bottom-left joystick area
            assert_eq!(
                classify_hud_touch(Vec2::new(86.0, h - 82.0), w, h, true),
                TouchZoneHit::Joystick
            );
            // Center-right camera look area
            assert_eq!(
                classify_hud_touch(Vec2::new(w * 0.6, h * 0.35), w, h, true),
                TouchZoneHit::Look
            );

            // Interactive map modal fast-travel tap + close
            let mut input = TouchInputState::default();
            input.map_open = true;
            let mut wp = WaypointState::default();
            handle_map_tap(Vec2::new(w * 0.5, h * 0.5 + 10.0), w, h, &mut input, &mut wp);
            assert!(wp.pending_teleport.is_some());
            assert!(!input.map_open);
        }
    }

    #[test]
    fn test_standing_slam_triggers_and_car_never_passes_through_road() {
        let mut app = build_headless_physics_app();
        let hero = spawn_test_hero(&mut app, Vec3::new(0.0, 1.3, 0.0));

        let car = app
            .world_mut()
            .spawn((
                TrafficCar {
                    axis_z: true,
                    dir: 1.0,
                    speed: 0.0,
                    lane_coord: 5.0,
                    stun_timer: 0.0,
                    parked: true,
                    is_police: false,
                    driver_controlled: false,
                },
                Transform::from_xyz(5.0, 0.68, 0.0),
                RigidBody::Dynamic,
                SweptCcd::default(),
                Collider::cuboid(2.1, 1.1, 4.3),
                Mass(1200.0),
            ))
            .id();

        let prop = app
            .world_mut()
            .spawn((
                DynamicProp,
                Transform::from_xyz(-4.0, 1.0, 0.0),
                RigidBody::Dynamic,
                Collider::cuboid(1.8, 1.8, 1.8),
                Mass(25.0),
            ))
            .id();

        // Settle Hero onto road
        step_ticks(&mut app, 35);

        // Verify Hero grounded detection succeeds on flat asphalt
        let grounded = app
            .world_mut()
            .run_system_once(
                move |sq: SpatialQuery, q: Query<(&Position, &LinearVelocity)>| {
                    let (p, v) = q.get(hero).unwrap();
                    is_hero_grounded(hero, p.0, v.0, &sq)
                },
            )
            .unwrap();
        assert!(grounded, "Hero resting on road must be detected as grounded");

        // Queue standing Slam
        app.world_mut().resource_mut::<TouchInputState>().slam_queued = true;
        step_ticks(&mut app, 3);

        let slam_timer = app.world().resource::<SlamWaveFlash>().timer;
        assert!(slam_timer > 0.0, "Standing shockwave slam must fire immediately");

        let car_vel_y = app.world().get::<LinearVelocity>(car).unwrap().y;
        let prop_vel_y = app.world().get::<LinearVelocity>(prop).unwrap().y;
        assert!(car_vel_y > 4.0, "Nearby car should be launched upward by slam, got {car_vel_y}");
        assert!(prop_vel_y > 4.0, "Nearby crate should be launched upward by slam, got {prop_vel_y}");

        // Simulate 45 more ticks and assert car NEVER falls through the road
        for _ in 0..45 {
            app.update();
            let car_y = app.world().get::<Position>(car).unwrap().y;
            assert!(
                car_y >= 0.55,
                "Car passed through road after slam! y={car_y}"
            );
        }
    }

    #[test]
    fn test_airborne_slam_dives_and_triggers_on_landing() {
        let mut app = build_headless_physics_app();
        let hero = spawn_test_hero(&mut app, Vec3::new(0.0, 10.0, 0.0));
        step_ticks(&mut app, 2);

        app.world_mut().resource_mut::<TouchInputState>().slam_queued = true;
        step_ticks(&mut app, 2);

        assert!(
            app.world().resource::<RopeState>().slam_pending_impact,
            "Airborne slam must arm slam_pending_impact"
        );
        let dive_vy = app.world().get::<LinearVelocity>(hero).unwrap().y;
        assert!(dive_vy <= -20.0, "Airborne slam must dive downward, got {dive_vy}");

        // Step until landing
        step_ticks(&mut app, 45);
        assert!(
            !app.world().resource::<RopeState>().slam_pending_impact,
            "Pending slam must clear on landing"
        );
        assert!(
            app.world().resource::<SlamWaveFlash>().timer > 0.0,
            "Shockwave slam must fire upon landing"
        );
    }

    #[test]
    fn test_traffic_car_does_not_pass_through_standing_hero() {
        let mut app = build_headless_physics_app();
        let hero = spawn_test_hero(&mut app, Vec3::new(4.8, 1.1, 0.0));
        let car = app
            .world_mut()
            .spawn((
                TrafficCar {
                    axis_z: true,
                    dir: 1.0,
                    speed: 18.0,
                    lane_coord: 4.8,
                    stun_timer: 0.0,
                    parked: false,
                    is_police: true,
                    driver_controlled: false,
                },
                Transform::from_xyz(4.8, 0.68, -6.5),
                RigidBody::Dynamic,
                SweptCcd::default(),
                Collider::cuboid(2.1, 1.1, 4.3),
                Mass(1200.0),
            ))
            .id();

        step_ticks(&mut app, 30);

        let hero_pos = app.world().get::<Position>(hero).unwrap().0;
        let car_stun = app.world().get::<TrafficCar>(car).unwrap().stun_timer;
        let moved_dist = (hero_pos - Vec3::new(4.8, 1.1, 0.0)).length();
        assert!(
            moved_dist > 1.2 || car_stun > 0.0,
            "Oncoming car passed through standing hero without impact! moved={moved_dist}, stun={car_stun}"
        );
    }

    #[test]
    fn test_helicopter_rooftop_exit_stays_on_building_roof() {
        let mut app = build_headless_physics_app();
        // Skyscraper top at y = 40.24
        app.world_mut().spawn((
            Transform::from_xyz(32.0, 20.24, 32.0).with_scale(Vec3::new(22.0, 40.0, 22.0)),
            RigidBody::Static,
            Collider::cuboid(1.0, 1.0, 1.0),
        ));

        let hero = spawn_test_hero(&mut app, Vec3::new(32.0, 43.0, 32.0));
        app.world_mut()
            .entity_mut(hero)
            .insert((RigidBodyDisabled, ColliderDisabled));

        let heli = app
            .world_mut()
            .spawn((
                Helicopter {
                    rotor_speed: 20.0,
                    pilot_controlled: true,
                },
                Transform::from_xyz(32.0, 43.0, 32.0),
                RigidBody::Dynamic,
                SweptCcd::default(),
                Collider::cuboid(2.8, 2.2, 6.2),
                LockedAxes::new().lock_rotation_x().lock_rotation_z(),
                Mass(1800.0),
                GravityScale(0.0),
            ))
            .id();

        {
            let mut av = app.world_mut().resource_mut::<ActiveVehicle>();
            av.entity = Some(heli);
            av.kind = Some(VehicleKind::Helicopter);
        }

        step_ticks(&mut app, 3);
        // Exit helicopter over skyscraper rooftop
        app.world_mut()
            .resource_mut::<TouchInputState>()
            .vehicle_toggle_queued = true;
        step_ticks(&mut app, 90);

        let heli_y = app.world().get::<Position>(heli).unwrap().y;
        assert!(
            heli_y >= 40.5,
            "Helicopter fell through building rooftop after exit! heli_y={heli_y}"
        );
        assert!(app.world().resource::<ActiveVehicle>().entity.is_none());
    }
}
