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
    let suit_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.14, 0.25),
        metallic: 0.45,
        perceptual_roughness: 0.35,
        ..default()
    });
    let visor_mat = materials.add(StandardMaterial {
        base_color: Color::srgb(0.98, 0.65, 0.08),
        emissive: LinearRgba::rgb(2.0, 1.1, 0.15),
        ..default()
    });

    commands
        .spawn((
            Hero,
            Transform::from_xyz(0.0, 3.0, 0.0),
            Visibility::default(),
            RigidBody::Dynamic,
            Collider::capsule(0.45, 1.1),
            LockedAxes::ROTATION_LOCKED,
            Mass(75.0),
            LinearDamping(0.25),
            Friction::new(0.4),
            ExternalForce::default(),
        ))
        .with_children(|parent| {
            // Torso
            parent.spawn((
                Mesh3d(meshes.add(Capsule3d::new(0.42, 0.95))),
                MeshMaterial3d(suit_mat),
                Transform::from_xyz(0.0, 0.95, 0.0),
            ));
            // Glowing visor
            parent.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.46, 0.16, 0.22))),
                MeshMaterial3d(visor_mat),
                Transform::from_xyz(0.0, 1.62, -0.34),
            ));
        });

    commands.spawn((
        HeroCamera {
            yaw: 0.0,
            pitch: -0.25,
        },
        Camera3d::default(),
        Projection::Perspective(PerspectiveProjection {
            fov: 68.0_f32.to_radians(),
            ..default()
        }),
        Transform::from_xyz(0.0, 6.0, 12.0).looking_at(Vec3::Y * 1.5, Vec3::Y),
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

    cam.yaw -= input.look_delta.x * 0.0045;
    cam.pitch = (cam.pitch - input.look_delta.y * 0.0038).clamp(-1.15, 0.55);

    let rot = Quat::from_euler(EulerRot::YXZ, cam.yaw, cam.pitch, 0.0);
    let target_pivot = hero_tf.translation + Vec3::Y * 1.75;
    let desired_pos = target_pivot + rot * Vec3::new(0.0, 0.8, 10.5);

    let alpha = 1.0 - (-14.0 * time.delta_secs()).exp();
    cam_tf.translation = cam_tf.translation.lerp(desired_pos, alpha);
    cam_tf.look_at(target_pivot, Vec3::Y);

    // Dynamic FOV widening during high-velocity rope swings
    if let Projection::Perspective(ref mut perspective) = *proj {
        let speed = hero_vel.length();
        let target_fov = (66.0 + (speed * 0.55).min(22.0)).to_radians();
        perspective.fov = perspective.fov.lerp(target_fov, alpha);
    }
}
