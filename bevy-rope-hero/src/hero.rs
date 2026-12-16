use avian3d::prelude::*;
use bevy::prelude::*;

use crate::touch_controls::TouchInputState;

#[derive(Component)]
pub struct Hero;

#[derive(Component)]
pub struct HeroCamera {
    pub yaw: f32,
    pub pitch: f32,
}

pub struct HeroPlugin;

impl Plugin for HeroPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, spawn_hero_and_camera)
            .add_systems(Update, (update_hero_orientation, update_third_person_camera));
    }
}

fn spawn_hero_and_camera(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let armor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.14, 0.34, 0.78),
        metallic: 0.55,
        perceptual_roughness: 0.3,
        ..default()
    });
    let suit_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.12, 0.22),
        perceptual_roughness: 0.75,
        ..default()
    });
    let gold_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.65, 0.08),
        emissive: LinearRgba::rgb(0.6, 0.3, 0.02),
        metallic: 0.75,
        ..default()
    });
    let visor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.18, 0.85, 0.98),
        emissive: LinearRgba::rgb(0.4, 1.8, 2.2),
        ..default()
    });
    let cape_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.78, 0.12, 0.14),
        perceptual_roughness: 0.8,
        ..default()
    });

    commands
        .spawn((
            Hero,
            Transform::from_xyz(0.0, 2.5, 0.0),
            Visibility::default(),
            RigidBody::Dynamic,
            Collider::capsule(0.45, 1.1),
            LockedAxes::ROTATION_LOCKED,
            Mass(75.0),
            LinearDamping(0.22),
            Friction::new(0.4),
        ))
        .with_children(|parent| {
            // Torso chest armor
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.62, 0.68, 0.36))),
                MeshMaterial3d(armor_mat.clone()),
                Transform::from_xyz(0.0, 1.25, 0.0),
            ));
            // Chest reactor core
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.18, 0.18, 0.1))),
                MeshMaterial3d(visor_mat.clone()),
                Transform::from_xyz(0.0, 1.32, -0.18),
            ));
            // Head + glowing visor
            parent.spawn((
                Mesh3d(meshes.add(Sphere::new(0.22))),
                MeshMaterial3d(armor_mat.clone()),
                Transform::from_xyz(0.0, 1.80, 0.0),
            ));
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.32, 0.10, 0.18))),
                MeshMaterial3d(visor_mat),
                Transform::from_xyz(0.0, 1.82, -0.16),
            ));
            // Arms + right grapple gauntlet
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.18, 0.58, 0.18))),
                MeshMaterial3d(suit_mat.clone()),
                Transform::from_xyz(-0.44, 1.22, 0.0),
            ));
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.18, 0.58, 0.18))),
                MeshMaterial3d(suit_mat.clone()),
                Transform::from_xyz(0.44, 1.22, 0.0),
            ));
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.22, 0.22, 0.22))),
                MeshMaterial3d(gold_mat),
                Transform::from_xyz(0.44, 0.92, -0.05),
            ));
            // Legs
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.22, 0.85, 0.24))),
                MeshMaterial3d(suit_mat.clone()),
                Transform::from_xyz(-0.18, 0.48, 0.0),
            ));
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.22, 0.85, 0.24))),
                MeshMaterial3d(suit_mat),
                Transform::from_xyz(0.18, 0.48, 0.0),
            ));
            // Hero cape
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.56, 1.05, 0.05))),
                MeshMaterial3d(cape_mat),
                Transform::from_xyz(0.0, 1.05, 0.24).with_rotation(Quat::from_rotation_x(0.22)),
            ));
        });

    commands.spawn((
        HeroCamera {
            yaw: 0.0,
            pitch: -0.18,
        },
        Camera3d::default(),
        Projection::Perspective(PerspectiveProjection {
            fov: 68.0_f32.to_radians(),
            ..default()
        }),
        DistanceFog {
            color: Color::srgb(0.11, 0.19, 0.34),
            falloff: FogFalloff::Exponential { density: 0.0042 },
            ..default()
        },
        Transform::from_xyz(0.0, 5.5, 10.5).looking_at(Vec3::Y * 1.8, Vec3::Y),
    ));
}

fn update_hero_orientation(
    time: Res<Time>,
    mut hero_q: Query<(&mut Transform, &LinearVelocity), With<Hero>>,
) {
    let Ok((mut tf, vel)) = hero_q.single_mut() else {
        return;
    };
    let planar = Vec3::new(vel.x, 0.0, vel.z);
    if planar.length_squared() > 0.8 {
        let target_rot = Transform::IDENTITY.looking_to(planar.normalize(), Vec3::Y).rotation;
        tf.rotation = tf.rotation.slerp(target_rot, (time.delta_secs() * 12.0).min(1.0));
    }
}

fn update_third_person_camera(
    time: Res<Time>,
    input: Res<TouchInputState>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut cam_q: Query<(&mut HeroCamera, &mut Transform, &mut Projection), Without<Hero>>,
) {
    let Ok((hero_tf, hero_vel)) = hero_q.single() else {
        return;
    };
    let Ok((mut cam, mut cam_tf, mut proj)) = cam_q.single_mut() else {
        return;
    };

    cam.yaw -= input.look_delta.x * 0.005;
    cam.pitch = (cam.pitch - input.look_delta.y * 0.004).clamp(-1.05, 0.58);

    let rot = Quat::from_euler(EulerRot::YXZ, cam.yaw, cam.pitch, 0.0);
    let target_pivot = hero_tf.translation + Vec3::Y * 1.85;
    let desired_pos = target_pivot + rot * Vec3::new(0.0, 0.85, 10.0);

    let alpha = 1.0 - (-14.0 * time.delta_secs()).exp();
    cam_tf.translation = cam_tf.translation.lerp(desired_pos, alpha);
    cam_tf.look_at(target_pivot, Vec3::Y);

    if let Projection::Perspective(ref mut perspective) = *proj {
        let speed = hero_vel.length();
        let target_fov = (66.0 + (speed * 0.55).min(22.0)).to_radians();
        perspective.fov = perspective.fov.lerp(target_fov, alpha);
    }
}
