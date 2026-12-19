use avian3d::prelude::*;
use bevy::asset::AssetMetaCheck;
use bevy::prelude::*;
#[cfg(not(any(target_os = "android", target_arch = "wasm32")))]
use bevy::window::WindowResolution;

mod assets_loader;
mod audio;
mod city;
pub mod construction;
mod explosions;
mod game_state;
mod hero;
mod physics;
mod touch_controls;
mod world_streaming;

use assets_loader::GlbAssetsPlugin;
use audio::RopiumAudioPlugin;
use city::CityPlugin;
use construction::ConstructionPlugin;
use explosions::ExplosionPlugin;
use game_state::GameStatePlugin;
use hero::HeroPlugin;
use physics::RopePhysicsPlugin;
use touch_controls::TouchControlsPlugin;
use world_streaming::WorldStreamingPlugin;

#[cfg(target_os = "android")]
fn install_android_panic_hook() {
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let loc = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown location".to_string());
        let payload = if let Some(s) = info.payload().downcast_ref::<&str>() {
            (*s).to_string()
        } else if let Some(s) = info.payload().downcast_ref::<String>() {
            s.clone()
        } else {
            "non-string panic payload".to_string()
        };
        let thread = std::thread::current()
            .name()
            .unwrap_or("unnamed")
            .to_string();
        let report = format!("RUST PANIC on thread '{thread}' at {loc}:\n{payload}\n");
        eprintln!("{report}");
        if let Ok(path) = std::env::var("ROPIUM_CRASH_FILE") {
            let _ = std::fs::write(&path, report.as_bytes());
        }
        prev(info);
    }));
}

pub fn run_app() {
    #[cfg(target_arch = "wasm32")]
    console_error_panic_hook::set_once();

    #[cfg(target_os = "android")]
    install_android_panic_hook();

    #[allow(unused_mut)]
    let mut primary_window = Window {
        title: "ROPIUM — Open-World Sandbox".into(),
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
        .insert_resource(ClearColor(Color::srgb(0.28, 0.44, 0.68)))
        .insert_resource(GlobalAmbientLight {
            color: Color::srgb(0.95, 0.92, 0.88),
            brightness: 1080.0,
            affects_lightmapped_meshes: true,
        })
        .insert_resource(Gravity(Vec3::NEG_Y * 24.0))
        .insert_resource(Time::<Fixed>::from_hz(60.0))
        .add_plugins((
            DefaultPlugins
                .set(AssetPlugin {
                    meta_check: AssetMetaCheck::Never,
                    ..default()
                })
                .set(WindowPlugin {
                    primary_window: Some(primary_window),
                    ..default()
                })
                .disable::<bevy::gilrs::GilrsPlugin>(),
            PhysicsPlugins::default(),
            GameStatePlugin,
            RopiumAudioPlugin,
            GlbAssetsPlugin,
            ExplosionPlugin,
            TouchControlsPlugin,
            CityPlugin,
            ConstructionPlugin,
            HeroPlugin,
            RopePhysicsPlugin,
            WorldStreamingPlugin,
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

    use crate::audio::SfxQueue;
    use crate::city::{
        CoreScore, DayNightCycle, DynamicProp, Helicopter, NpcCitizen, TrafficCar, VehicleStyle,
        update_energy_cores, update_traffic_cars,
    };
    use crate::explosions::{CameraShake, ExplosionQueue};
    use crate::game_state::{
        GamePhase, GameSession, GameSettings, PlayerVitals, SelectedCharacter, StoryMissionState,
        StorylineId, WeaponKind, WeaponLoadout, tick_loading_and_vitals,
    };
    use crate::hero::{
        Hero, HeroCamera, animate_hero_limbs, update_hero_visibility_and_orientation,
        update_third_person_camera,
    };
    use crate::physics::{
        ActiveVehicle, CannonFlash, RopeState, SlamWaveFlash, VehicleKind, WaypointState,
        animate_rotors_and_turrets, apply_hero_movement_and_pendulum, apply_shockwave_slam,
        control_active_car, control_active_helicopter, control_active_tank,
        detect_and_toggle_vehicles, fire_hero_weapon, fire_tank_cannon, handle_hero_respawn,
        handle_rope_grapple, is_hero_grounded, process_map_teleport, update_story_missions,
    };
    use crate::touch_controls::{
        TouchInputState, TouchZoneHit, classify_hud_touch, handle_map_tap,
        update_buttons_and_map_hud, update_joystick_and_minimap_hud, update_vitals_and_menus_hud,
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
            .insert_resource(GameSession {
                phase: GamePhase::Playing,
                load_progress: 1.0,
                ..default()
            })
            .init_resource::<GameSettings>()
            .init_resource::<SelectedCharacter>()
            .init_resource::<WeaponLoadout>()
            .init_resource::<PlayerVitals>()
            .init_resource::<StoryMissionState>()
            .init_resource::<SfxQueue>()
            .init_resource::<ExplosionQueue>()
            .init_resource::<CameraShake>()
            .init_resource::<TouchInputState>()
            .init_resource::<RopeState>()
            .init_resource::<ActiveVehicle>()
            .init_resource::<WaypointState>()
            .init_resource::<SlamWaveFlash>()
            .init_resource::<CannonFlash>()
            .init_resource::<CoreScore>()
            .init_resource::<DayNightCycle>()
            .add_systems(
                FixedUpdate,
                (
                    handle_hero_respawn,
                    update_traffic_cars,
                    process_map_teleport,
                    detect_and_toggle_vehicles,
                    handle_rope_grapple,
                    apply_hero_movement_and_pendulum,
                    control_active_car,
                    control_active_helicopter,
                    control_active_tank,
                    fire_tank_cannon,
                    fire_hero_weapon,
                    apply_shockwave_slam,
                    update_story_missions,
                )
                    .chain(),
            )
            .add_systems(
                Update,
                (
                    tick_loading_and_vitals,
                    update_energy_cores,
                    update_hero_visibility_and_orientation,
                    animate_hero_limbs,
                    update_third_person_camera,
                    animate_rotors_and_turrets,
                    update_joystick_and_minimap_hud,
                    update_buttons_and_map_hud,
                    update_vitals_and_menus_hud,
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
                pitch: -0.08,
                manual_look_timer: 0.0,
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
            // Top-right Mini-Radar Map & Settings toggle
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 68.0, 64.0), w, h, true, false, true),
                TouchZoneHit::MapToggle
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 156.0, 34.0), w, h, true, false, true),
                TouchZoneHit::SettingsToggle
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 228.0, 34.0), w, h, true, false, true),
                TouchZoneHit::BuildToggle
            );
            // Vehicle Drive/Exit button cleanly separated from minimap and JUMP
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 80.0, h - 205.0), w, h, true, false, true),
                TouchZoneHit::VehicleToggle
            );
            // On-foot Weapon cycle button
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 216.0, h - 48.0), w, h, true, false, true),
                TouchZoneHit::WeaponCycle
            );
            // Action button centers must map uniquely with zero overlap
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 55.0, h - 55.0), w, h, true, false, true),
                TouchZoneHit::Primary
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 53.0, h - 139.0), w, h, true, false, true),
                TouchZoneHit::Top
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 141.0, h - 125.0), w, h, true, false, true),
                TouchZoneHit::Mid
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(w - 141.0, h - 47.0), w, h, true, false, true),
                TouchZoneHit::Low
            );
            // Bottom-left joystick when on foot, steering paddles when driving
            assert_eq!(
                classify_hud_touch(Vec2::new(86.0, h - 82.0), w, h, true, false, true),
                TouchZoneHit::Joystick
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(56.0, h - 60.0), w, h, true, true, false),
                TouchZoneHit::SteerLeft
            );
            assert_eq!(
                classify_hud_touch(Vec2::new(146.0, h - 60.0), w, h, true, true, false),
                TouchZoneHit::SteerRight
            );
            // Center-right camera look area
            assert_eq!(
                classify_hud_touch(Vec2::new(w * 0.6, h * 0.35), w, h, true, false, true),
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
                    style: VehicleStyle::Sedan,
                    driver_controlled: false,
                    health: 100.0,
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

        step_ticks(&mut app, 35);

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

        app.world_mut().resource_mut::<TouchInputState>().slam_queued = true;
        step_ticks(&mut app, 3);

        let slam_timer = app.world().resource::<SlamWaveFlash>().timer;
        assert!(slam_timer > 0.0, "Standing shockwave slam must fire immediately");

        let car_vel_y = app.world().get::<LinearVelocity>(car).unwrap().y;
        let prop_vel_y = app.world().get::<LinearVelocity>(prop).unwrap().y;
        assert!(car_vel_y > 4.0, "Nearby car should be launched upward by slam, got {car_vel_y}");
        assert!(prop_vel_y > 4.0, "Nearby crate should be launched upward by slam, got {prop_vel_y}");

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
                    style: VehicleStyle::Police,
                    driver_controlled: false,
                    health: 100.0,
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

    #[test]
    fn test_gta_driving_pedals_accelerate_and_steer_supercar() {
        let mut app = build_headless_physics_app();
        let hero = spawn_test_hero(&mut app, Vec3::new(0.0, 1.2, 0.0));
        app.world_mut()
            .entity_mut(hero)
            .insert((RigidBodyDisabled, ColliderDisabled));

        let supercar = app
            .world_mut()
            .spawn((
                TrafficCar {
                    axis_z: true,
                    dir: 1.0,
                    speed: 0.0,
                    lane_coord: 0.0,
                    stun_timer: 0.0,
                    parked: false,
                    is_police: false,
                    style: VehicleStyle::Supercar,
                    driver_controlled: true,
                    health: 100.0,
                },
                Transform::from_xyz(0.0, 0.68, 0.0),
                RigidBody::Dynamic,
                SweptCcd::default(),
                Collider::cuboid(2.2, 0.95, 4.5),
                Mass(1150.0),
            ))
            .id();

        {
            let mut av = app.world_mut().resource_mut::<ActiveVehicle>();
            av.entity = Some(supercar);
            av.kind = Some(VehicleKind::Supercar);
        }
        {
            let mut input = app.world_mut().resource_mut::<TouchInputState>();
            input.gas_held = true;
            input.steer_left_held = true;
        }

        step_ticks(&mut app, 25);

        let vel_early = app.world().get::<LinearVelocity>(supercar).unwrap().0;
        let speed_early = Vec2::new(vel_early.x, vel_early.z).length();
        assert!(
            speed_early > 12.0,
            "GTA GAS pedal must accelerate supercar, got speed={speed_early}"
        );
        assert!(
            vel_early.x > 0.5,
            "GTA Left steering paddle must turn vehicle, got vx={}",
            vel_early.x
        );

        // Straighten steering and drive for 3 full seconds (180 ticks) to confirm car never slows down
        app.world_mut()
            .resource_mut::<TouchInputState>()
            .steer_left_held = false;
        step_ticks(&mut app, 180);

        let vel_late = app.world().get::<LinearVelocity>(supercar).unwrap().0;
        let speed_late = Vec2::new(vel_late.x, vel_late.z).length();
        assert!(
            speed_late > 30.0,
            "Car must maintain full top speed after several seconds of driving, got speed={speed_late}"
        );
        assert!(
            vel_late.y.abs() < 1.0,
            "Grounded car must not accumulate downward gravity velocity, got vy={}",
            vel_late.y
        );
    }

    #[test]
    fn test_gun_firing_hits_hostile_and_advances_story_mission() {
        let mut app = build_headless_physics_app();
        spawn_test_hero(&mut app, Vec3::new(32.0, 1.2, -95.0));

        // Put a hostile SWAT guard directly ahead of the hero shoulder muzzle along -Z
        let guard = app
            .world_mut()
            .spawn((
                NpcCitizen {
                    hostile: true,
                    health: 60.0,
                    max_health: 60.0,
                    axis_z: true,
                    dir: 1.0,
                    speed: 0.0,
                    walk_phase: 0.0,
                    fire_cooldown: 5.0,
                    panic_timer: 0.0,
                    respawn_timer: 0.0,
                    home: Vec3::new(32.35, 0.0, -103.5),
                },
                Transform::from_xyz(32.35, 0.0, -103.5),
            ))
            .id();

        {
            let mut weapons = app.world_mut().resource_mut::<WeaponLoadout>();
            weapons.owned[WeaponKind::Railgun.index()] = true;
            weapons.active = WeaponKind::Railgun;
        }
        // Step once so HeroCamera aligns behind the hero before firing
        step_ticks(&mut app, 2);
        {
            let mut input = app.world_mut().resource_mut::<TouchInputState>();
            input.fire_held = true;
            input.aim_held = true;
        }

        step_ticks(&mut app, 4);

        // Hero at (32, -95) should complete ShadowProtocol M1 (Central City Bank at 32, -96)
        let mission = app.world().resource::<StoryMissionState>();
        assert_eq!(mission.storyline, StorylineId::ShadowProtocol);
        assert!(
            mission.stage >= 1,
            "Reaching mission beacon should advance Shadow Protocol stage, got stage={}",
            mission.stage
        );

        // Railgun shot (115 dmg) should defeat 60 HP hostile guard & consume 1 ammo
        let npc = app.world().get::<NpcCitizen>(guard).unwrap();
        assert!(
            npc.health <= 0.0,
            "Railgun shot should eliminate hostile guard, remaining hp={}",
            npc.health
        );
        assert!(
            app.world().resource::<PlayerVitals>().kills >= 1,
            "Eliminating guard must increment kill count"
        );
    }
}
