use std::f32::consts::TAU;

use bevy::prelude::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ExplosionKind {
    Fire,
    Plasma,
    Slam,
}

#[derive(Clone, Copy, Debug)]
pub struct ExplosionRequest {
    pub pos: Vec3,
    pub scale: f32,
    pub kind: ExplosionKind,
}

#[derive(Resource, Default)]
pub struct ExplosionQueue {
    pub requests: Vec<ExplosionRequest>,
}

impl ExplosionQueue {
    pub fn push(&mut self, pos: Vec3, scale: f32, kind: ExplosionKind) {
        if self.requests.len() < 8 {
            self.requests.push(ExplosionRequest { pos, scale, kind });
        }
    }
}

#[derive(Resource, Default)]
pub struct CameraShake {
    pub intensity: f32,
    pub time: f32,
}

impl CameraShake {
    pub fn add(&mut self, amount: f32) {
        self.intensity = (self.intensity.max(amount)).min(1.15);
    }

    pub fn offset(&self) -> Vec3 {
        if self.intensity <= 0.005 {
            return Vec3::ZERO;
        }
        let a = self.intensity;
        Vec3::new(
            (self.time * 1.13).sin() * a,
            (self.time * 1.47).cos() * a * 0.72,
            (self.time * 0.89 + 1.4).sin() * a,
        )
    }
}

#[derive(Resource)]
struct ExplosionSharedMeshes {
    sphere: Handle<Mesh>,
    spark: Handle<Mesh>,
    mat_core_fire: Handle<StandardMaterial>,
    mat_core_plasma: Handle<StandardMaterial>,
    mat_fire_orange: Handle<StandardMaterial>,
    mat_fire_red: Handle<StandardMaterial>,
    mat_plasma_cyan: Handle<StandardMaterial>,
    mat_smoke_dark: Handle<StandardMaterial>,
    mat_smoke_mid: Handle<StandardMaterial>,
    mat_spark_gold: Handle<StandardMaterial>,
    mat_spark_orange: Handle<StandardMaterial>,
}

#[derive(Component)]
struct ExplosionPart {
    vel: Vec3,
    age: f32,
    life: f32,
    start_scale: f32,
    end_scale: f32,
    gravity: f32,
    spin: Vec3,
}

#[derive(Component)]
struct ExplosionFlashLight {
    age: f32,
    life: f32,
    peak_intensity: f32,
}

pub struct ExplosionPlugin;

impl Plugin for ExplosionPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<ExplosionQueue>()
            .init_resource::<CameraShake>()
            .add_systems(Startup, init_explosion_assets)
            .add_systems(Update, (spawn_queued_explosions, animate_explosion_parts));
    }
}

fn init_explosion_assets(
    mut commands: Commands,
    mut meshes: Option<ResMut<Assets<Mesh>>>,
    mut materials: Option<ResMut<Assets<StandardMaterial>>>,
) {
    let (Some(meshes), Some(materials)) = (meshes.as_deref_mut(), materials.as_deref_mut()) else {
        return;
    };

    commands.insert_resource(ExplosionSharedMeshes {
        sphere: meshes.add(Sphere::new(1.0).mesh().ico(1).unwrap()),
        spark: meshes.add(Cuboid::new(0.18, 0.18, 0.58)),
        mat_core_fire: materials.add(StandardMaterial {
            base_color: Color::srgb(1.0, 0.97, 0.82),
            unlit: true,
            ..default()
        }),
        mat_core_plasma: materials.add(StandardMaterial {
            base_color: Color::srgb(0.85, 0.97, 1.0),
            unlit: true,
            ..default()
        }),
        mat_fire_orange: materials.add(StandardMaterial {
            base_color: Color::srgb(1.0, 0.52, 0.12),
            unlit: true,
            ..default()
        }),
        mat_fire_red: materials.add(StandardMaterial {
            base_color: Color::srgb(0.86, 0.22, 0.08),
            unlit: true,
            ..default()
        }),
        mat_plasma_cyan: materials.add(StandardMaterial {
            base_color: Color::srgb(0.14, 0.85, 0.98),
            unlit: true,
            ..default()
        }),
        mat_smoke_dark: materials.add(StandardMaterial {
            base_color: Color::srgb(0.10, 0.12, 0.16),
            unlit: true,
            ..default()
        }),
        mat_smoke_mid: materials.add(StandardMaterial {
            base_color: Color::srgb(0.18, 0.21, 0.27),
            unlit: true,
            ..default()
        }),
        mat_spark_gold: materials.add(StandardMaterial {
            base_color: Color::srgb(1.0, 0.92, 0.42),
            unlit: true,
            ..default()
        }),
        mat_spark_orange: materials.add(StandardMaterial {
            base_color: Color::srgb(1.0, 0.45, 0.08),
            unlit: true,
            ..default()
        }),
    });
}

fn spawn_queued_explosions(
    mut commands: Commands,
    mut queue: ResMut<ExplosionQueue>,
    mut shake: ResMut<CameraShake>,
    assets: Option<Res<ExplosionSharedMeshes>>,
    cam_q: Query<&Transform, With<Camera3d>>,
) {
    if queue.requests.is_empty() {
        return;
    }

    let cam_pos = cam_q.iter().next().map(|t| t.translation);

    for req in queue.requests.drain(..) {
        let s = req.scale.clamp(0.5, 2.2);
        if let Some(cp) = cam_pos {
            let dist = cp.distance(req.pos);
            let falloff = (1.0 - dist / (70.0 * s.max(1.0))).max(0.0);
            shake.add(falloff * 0.72 * s);
        } else {
            shake.add(0.42 * s);
        }

        let Some(ref assets) = assets else {
            continue;
        };

        let is_plasma = req.kind == ExplosionKind::Plasma;
        let is_slam = req.kind == ExplosionKind::Slam;

        // 1. Dynamic transient orange/cyan illumination flash (shadowless for mobile FPS)
        commands.spawn((
            PointLight {
                color: if is_plasma {
                    Color::srgb(0.25, 0.85, 1.0)
                } else {
                    Color::srgb(1.0, 0.56, 0.16)
                },
                intensity: 1_200_000.0 * s,
                range: 52.0 * s,
                shadow_maps_enabled: false,
                ..default()
            },
            Transform::from_translation(req.pos + Vec3::Y * (1.8 * s)),
            ExplosionFlashLight {
                age: 0.0,
                life: 0.36,
                peak_intensity: 1_200_000.0 * s,
            },
        ));

        // 2. Blinding white-yellow core flash sphere
        commands.spawn((
            Mesh3d(assets.sphere.clone()),
            MeshMaterial3d(if is_plasma {
                assets.mat_core_plasma.clone()
            } else {
                assets.mat_core_fire.clone()
            }),
            Transform::from_translation(req.pos + Vec3::Y * (0.75 * s))
                .with_scale(Vec3::splat(0.65 * s)),
            ExplosionPart {
                vel: Vec3::Y * (2.2 * s),
                age: 0.0,
                life: 0.22,
                start_scale: 0.65 * s,
                end_scale: 3.1 * s,
                gravity: 0.0,
                spin: Vec3::ZERO,
            },
        ));

        // 3. Rising turbulent fireball cluster
        let fire_count = if is_slam { 3 } else { 4 };
        for i in 0..fire_count {
            let ang = (i as f32 / fire_count as f32) * TAU + (req.pos.x * 0.17);
            let mat = if is_plasma {
                assets.mat_plasma_cyan.clone()
            } else if i % 2 == 0 {
                assets.mat_fire_orange.clone()
            } else {
                assets.mat_fire_red.clone()
            };
            let offset = Vec3::new(ang.cos() * 0.65 * s, (0.6 + i as f32 * 0.28) * s, ang.sin() * 0.65 * s);
            commands.spawn((
                Mesh3d(assets.sphere.clone()),
                MeshMaterial3d(mat),
                Transform::from_translation(req.pos + offset).with_scale(Vec3::splat(0.75 * s)),
                ExplosionPart {
                    vel: Vec3::new(
                        ang.cos() * (3.2 * s),
                        (4.8 + (i % 2) as f32 * 2.4) * s,
                        ang.sin() * (3.2 * s),
                    ),
                    age: 0.0,
                    life: 0.48 + (i as f32 * 0.07),
                    start_scale: 0.75 * s,
                    end_scale: (3.2 + (i % 2) as f32 * 0.8) * s,
                    gravity: -2.0,
                    spin: Vec3::new(1.2, 1.8, 0.9),
                },
            ));
        }

        // 4. Billowing dark smoke plumes rising after blast
        let smoke_count = if is_slam { 4 } else { 5 };
        for i in 0..smoke_count {
            let ang = (i as f32 / smoke_count as f32) * TAU + 0.45;
            let mat = if i % 2 == 0 {
                assets.mat_smoke_dark.clone()
            } else {
                assets.mat_smoke_mid.clone()
            };
            commands.spawn((
                Mesh3d(assets.sphere.clone()),
                MeshMaterial3d(mat),
                Transform::from_translation(
                    req.pos + Vec3::new(ang.cos() * 1.1 * s, (1.1 + i as f32 * 0.25) * s, ang.sin() * 1.1 * s),
                )
                .with_scale(Vec3::splat(0.95 * s)),
                ExplosionPart {
                    vel: Vec3::new(ang.cos() * 2.2 * s, (5.2 + (i % 3) as f32 * 1.4) * s, ang.sin() * 2.2 * s),
                    age: 0.0,
                    life: 1.15 + (i as f32 * 0.14),
                    start_scale: 0.95 * s,
                    end_scale: (3.8 + (i % 2) as f32 * 1.2) * s,
                    gravity: -1.0,
                    spin: Vec3::new(0.6, 0.9, 0.5),
                },
            ));
        }

        // 5. Fiery flying sparks & debris embers arcing outward with gravity
        let spark_count = if is_slam { 8 } else { 11 };
        for i in 0..spark_count {
            let ang = (i as f32 / spark_count as f32) * TAU + (req.pos.z * 0.13);
            let horiz = (7.5 + ((i * 37) % 11) as f32) * s;
            let up = (8.5 + ((i * 23) % 9) as f32) * s;
            let mat = if is_plasma {
                assets.mat_plasma_cyan.clone()
            } else if i % 3 == 0 {
                assets.mat_spark_gold.clone()
            } else {
                assets.mat_spark_orange.clone()
            };
            commands.spawn((
                Mesh3d(assets.spark.clone()),
                MeshMaterial3d(mat),
                Transform::from_translation(req.pos + Vec3::Y * (0.65 * s)),
                ExplosionPart {
                    vel: Vec3::new(ang.cos() * horiz, up, ang.sin() * horiz),
                    age: 0.0,
                    life: 0.62 + ((i % 4) as f32) * 0.14,
                    start_scale: 1.0,
                    end_scale: 0.15,
                    gravity: 24.0,
                    spin: Vec3::new(7.0, 9.0, 6.0),
                },
            ));
        }
    }
}

fn animate_explosion_parts(
    mut commands: Commands,
    time: Res<Time>,
    mut shake: ResMut<CameraShake>,
    mut parts_q: Query<(Entity, &mut ExplosionPart, &mut Transform)>,
    mut lights_q: Query<(Entity, &mut ExplosionFlashLight, &mut PointLight)>,
) {
    let dt = time.delta_secs().min(0.05);

    if shake.intensity > 0.005 {
        shake.time += dt * 42.0;
        shake.intensity = (shake.intensity - dt * 1.9).max(0.0);
    } else {
        shake.intensity = 0.0;
    }

    for (ent, mut part, mut tf) in &mut parts_q {
        part.age += dt;
        let t = part.age / part.life.max(0.01);
        if t >= 1.0 {
            commands.entity(ent).despawn();
            continue;
        }
        part.vel.y -= part.gravity * dt;
        tf.translation += part.vel * dt;
        if part.gravity > 1.0 && tf.translation.y < 0.16 {
            tf.translation.y = 0.16;
            part.vel.y = part.vel.y.abs() * 0.36;
            part.vel.x *= 0.75;
            part.vel.z *= 0.75;
        } else if part.gravity <= 0.0 {
            part.vel *= (1.0 - 2.4 * dt).max(0.0);
        }

        if part.spin != Vec3::ZERO {
            tf.rotate_x(part.spin.x * dt);
            tf.rotate_y(part.spin.y * dt);
            tf.rotate_z(part.spin.z * dt);
        }

        // Smooth grow then shrink out at the very end so unlit parts dissolve cleanly
        let scale = if part.end_scale > part.start_scale {
            let peak = part.start_scale + (part.end_scale - part.start_scale) * t.sqrt();
            if t > 0.72 {
                let fade = ((1.0 - t) / 0.28).clamp(0.0, 1.0);
                peak * fade
            } else {
                peak
            }
        } else {
            part.start_scale + (part.end_scale - part.start_scale) * t
        };
        tf.scale = Vec3::splat(scale.max(0.02));
    }

    for (ent, mut fl, mut light) in &mut lights_q {
        fl.age += dt;
        let t = fl.age / fl.life.max(0.01);
        if t >= 1.0 {
            commands.entity(ent).despawn();
            continue;
        }
        light.intensity = fl.peak_intensity * (1.0 - t).powi(2);
    }
}
