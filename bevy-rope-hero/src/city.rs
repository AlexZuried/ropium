use avian3d::prelude::*;
use bevy::prelude::*;

#[derive(Component)]
pub struct DynamicProp;

pub struct CityPlugin;

impl Plugin for CityPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, build_metropolis_world);
    }
}

fn build_metropolis_world(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    // Directional warm sunlight
    commands.spawn((
        DirectionalLight {
            illuminance: 18_000.0,
            shadow_maps_enabled: true,
            ..default()
        },
        Transform::from_xyz(60.0, 120.0, 45.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    // Ground asphalt slab
    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(400.0, 2.0, 400.0))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgb(0.09, 0.11, 0.15),
            perceptual_roughness: 0.85,
            ..default()
        })),
        Transform::from_xyz(0.0, -1.0, 0.0),
        RigidBody::Static,
        Collider::cuboid(400.0, 2.0, 400.0),
    ));

    // City skyline blocks with static colliders for rope grappling
    let tower_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.16, 0.21, 0.29),
        metallic: 0.35,
        perceptual_roughness: 0.45,
        ..default()
    });
    let accent_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.96, 0.62, 0.05),
        emissive: LinearRgba::rgb(1.4, 0.7, 0.1),
        ..default()
    });

    for gx in -3_i32..=3 {
        for gz in -3_i32..=3 {
            if gx == 0 && gz == 0 {
                continue;
            }
            let hash = (gx.wrapping_mul(73856093) ^ gz.wrapping_mul(19349663)).unsigned_abs();
            let height = 26.0 + (hash % 55) as f32;
            let width = 16.0 + (hash % 7) as f32;
            let x = gx as f32 * 36.0;
            let z = gz as f32 * 36.0;

            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width, height, width))),
                MeshMaterial3d(tower_mat.clone()),
                Transform::from_xyz(x, height * 0.5, z),
                RigidBody::Static,
                Collider::cuboid(width, height, width),
            ));

            // Rooftop grapple beacon
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(width * 0.4, 1.4, width * 0.4))),
                MeshMaterial3d(accent_mat.clone()),
                Transform::from_xyz(x, height + 0.7, z),
            ));
        }
    }

    // Dynamic physics crates & urban props to slam or knock around
    let crate_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.85, 0.42, 0.15),
        perceptual_roughness: 0.6,
        ..default()
    });
    let crate_mesh = meshes.add(Cuboid::new(2.2, 2.2, 2.2));
    for i in 0..16 {
        let angle = (i as f32 / 16.0) * std::f32::consts::TAU;
        let radius = 14.0 + (i % 3) as f32 * 6.0;
        commands.spawn((
            DynamicProp,
            Mesh3d(crate_mesh.clone()),
            MeshMaterial3d(crate_mat.clone()),
            Transform::from_xyz(angle.cos() * radius, 2.0, angle.sin() * radius),
            RigidBody::Dynamic,
            Collider::cuboid(2.2, 2.2, 2.2),
            Mass(30.0),
        ));
    }
}
