use std::f32::consts::TAU;
use std::sync::Arc;

use avian3d::prelude::LinearVelocity;
use bevy::audio::{AudioPlayer, AudioSource, PlaybackMode, PlaybackSettings, Volume};
use bevy::prelude::*;

use crate::game_state::{GamePhase, GameSession, GameSettings, WeaponKind};
use crate::hero::Hero;
use crate::physics::{ActiveVehicle, VehicleKind};

#[derive(Clone, Copy, Debug)]
pub enum SfxEvent {
    Footstep,
    EnginePulse { pitch: f32, heli: bool },
    Gunshot(WeaponKind),
    Reload,
    Grapple,
    Slam,
    Horn,
    HitMarker,
    MissionComplete,
    Pickup,
}

#[derive(Resource, Default)]
pub struct SfxQueue {
    pub events: Vec<SfxEvent>,
}

impl SfxQueue {
    pub fn push(&mut self, ev: SfxEvent) {
        if self.events.len() < 12 {
            self.events.push(ev);
        }
    }
}

#[derive(Resource)]
pub(crate) struct SoundBank {
    footstep: Handle<AudioSource>,
    engine_car: Handle<AudioSource>,
    engine_heli: Handle<AudioSource>,
    pistol: Handle<AudioSource>,
    smg: Handle<AudioSource>,
    shotgun: Handle<AudioSource>,
    railgun: Handle<AudioSource>,
    reload: Handle<AudioSource>,
    grapple: Handle<AudioSource>,
    slam: Handle<AudioSource>,
    horn: Handle<AudioSource>,
    hit: Handle<AudioSource>,
    chime: Handle<AudioSource>,
    pickup: Handle<AudioSource>,
}

pub struct RopiumAudioPlugin;

impl Plugin for RopiumAudioPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<SfxQueue>()
            .add_systems(Startup, build_procedural_sound_bank)
            .add_systems(
                Update,
                (update_movement_and_engine_audio, play_queued_sfx).chain(),
            );
    }
}

fn encode_pcm_wav(samples: &[f32], sample_rate: u32) -> Vec<u8> {
    let data_bytes = (samples.len() * 2) as u32;
    let file_size = 36 + data_bytes;
    let mut out = Vec::with_capacity((44 + data_bytes) as usize);

    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&file_size.to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16_u32.to_le_bytes());
    out.extend_from_slice(&1_u16.to_le_bytes()); // PCM
    out.extend_from_slice(&1_u16.to_le_bytes()); // Mono
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&(sample_rate * 2).to_le_bytes());
    out.extend_from_slice(&2_u16.to_le_bytes());
    out.extend_from_slice(&16_u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_bytes.to_le_bytes());

    for &s in samples {
        let clamped = (s.clamp(-1.0, 1.0) * 32767.0) as i16;
        out.extend_from_slice(&clamped.to_le_bytes());
    }
    out
}

fn noise_lcg(seed: &mut u32) -> f32 {
    *seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
    ((*seed >> 9) as f32 / ((1_u32 << 23) as f32)) * 2.0 - 1.0
}

fn make_source(sources: &mut Assets<AudioSource>, samples: &[f32], sr: u32) -> Handle<AudioSource> {
    let wav = encode_pcm_wav(samples, sr);
    sources.add(AudioSource {
        bytes: Arc::from(wav),
    })
}

fn build_procedural_sound_bank(
    mut commands: Commands,
    mut sources: ResMut<Assets<AudioSource>>,
) {
    let sr = 16000_u32;
    let sr_f = sr as f32;
    let mut seed = 0x5EED_1234_u32;

    // 1. Running footstep (short punchy asphalt heel tap)
    let footstep_samples: Vec<f32> = (0..(sr / 14))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 48.0).exp();
            let thud = (TAU * (125.0 - t * 650.0).max(48.0) * t).sin() * 0.65;
            let grit = noise_lcg(&mut seed) * 0.35;
            (thud + grit) * env * 0.75
        })
        .collect();

    // 2. Driving engine pulse (smooth low-mid automotive purr)
    let engine_car_samples: Vec<f32> = (0..(sr / 5))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (t / 0.03).min(1.0) * ((0.20 - t) / 0.04).clamp(0.0, 1.0);
            let f = 68.0;
            let s1 = (TAU * f * t).sin() * 0.55;
            let s2 = (TAU * f * 2.0 * t).sin() * 0.25;
            let s3 = ((t * f * 3.0).fract() * 2.0 - 1.0) * 0.14;
            (s1 + s2 + s3) * env * 0.52
        })
        .collect();

    // 3. Helicopter rotor chop
    let engine_heli_samples: Vec<f32> = (0..(sr / 5))
        .map(|i| {
            let t = i as f32 / sr_f;
            let chop = (0.5 + 0.5 * (TAU * 14.0 * t).sin()).powf(1.8);
            let env = (t / 0.02).min(1.0) * ((0.20 - t) / 0.03).clamp(0.0, 1.0);
            let body = (TAU * 52.0 * t).sin() * 0.5 + noise_lcg(&mut seed) * 0.45;
            body * chop * env * 0.6
        })
        .collect();

    // 4. 9mm Pistol shot
    let pistol_samples: Vec<f32> = (0..(sr / 7))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 34.0).exp();
            let crack = noise_lcg(&mut seed) * 0.72;
            let punch = (TAU * (240.0 * (-t * 18.0).exp() + 65.0) * t).sin() * 0.55;
            (crack + punch) * env * 0.92
        })
        .collect();

    // 5. Vector SMG rapid shot
    let smg_samples: Vec<f32> = (0..(sr / 11))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 46.0).exp();
            let snap = noise_lcg(&mut seed) * 0.78;
            let body = (TAU * (310.0 * (-t * 22.0).exp() + 85.0) * t).sin() * 0.42;
            (snap + body) * env * 0.84
        })
        .collect();

    // 6. Combat Shotgun boom
    let shotgun_samples: Vec<f32> = (0..(sr / 3))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 11.5).exp();
            let blast = noise_lcg(&mut seed) * 0.82;
            let boom = (TAU * (150.0 * (-t * 9.0).exp() + 42.0) * t).sin() * 0.85;
            (blast + boom).clamp(-1.0, 1.0) * env * 0.96
        })
        .collect();

    // 7. Pulse Railgun sci-fi zap
    let railgun_samples: Vec<f32> = (0..(sr / 3))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 9.0).exp();
            let freq = 1400.0 * (-t * 11.0).exp() + 140.0;
            let zap = (TAU * freq * t).sin() * 0.65 + (TAU * freq * 0.5 * t).sin() * 0.35;
            let crackle = noise_lcg(&mut seed) * (-t * 25.0).exp() * 0.4;
            (zap + crackle) * env * 0.88
        })
        .collect();

    // 8. Reload click
    let reload_samples: Vec<f32> = (0..(sr / 6))
        .map(|i| {
            let t = i as f32 / sr_f;
            let c1 = (-((t - 0.015).abs()) * 160.0).exp();
            let c2 = (-((t - 0.10).abs()) * 140.0).exp();
            let metal = (TAU * 920.0 * t).sin() * 0.5 + noise_lcg(&mut seed) * 0.4;
            metal * (c1 + c2) * 0.65
        })
        .collect();

    // 9. Grapple latch
    let grapple_samples: Vec<f32> = (0..(sr / 8))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 22.0).exp();
            let freq = 520.0 - t * 2400.0;
            (TAU * freq.max(150.0) * t).sin() * env * 0.72
        })
        .collect();

    // 10. Shockwave slam
    let slam_samples: Vec<f32> = (0..(sr / 2))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 6.5).exp();
            let freq = 135.0 * (-t * 6.0).exp() + 34.0;
            let sub = (TAU * freq * t).sin() * 0.85;
            let debris = noise_lcg(&mut seed) * (-t * 14.0).exp() * 0.45;
            (sub + debris).clamp(-1.0, 1.0) * env * 0.95
        })
        .collect();

    // 11. Car horn
    let horn_samples: Vec<f32> = (0..(sr / 4))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (t / 0.015).min(1.0) * ((0.25 - t) / 0.03).clamp(0.0, 1.0);
            let tone = (TAU * 392.0 * t).sin() * 0.45 + (TAU * 493.88 * t).sin() * 0.45;
            tone * env * 0.75
        })
        .collect();

    // 12. Hit marker tick
    let hit_samples: Vec<f32> = (0..(sr / 20))
        .map(|i| {
            let t = i as f32 / sr_f;
            let env = (-t * 85.0).exp();
            (TAU * 1350.0 * t).sin() * env * 0.68
        })
        .collect();

    // 13. Mission complete triad chime
    let chime_samples: Vec<f32> = (0..(sr / 2))
        .map(|i| {
            let t = i as f32 / sr_f;
            let freq = if t < 0.14 {
                523.25
            } else if t < 0.28 {
                659.25
            } else {
                783.99
            };
            let local = t % 0.14;
            let env = (-local * 8.0).exp();
            (TAU * freq * t).sin() * env * 0.65
        })
        .collect();

    // 14. Core/Medkit pickup
    let pickup_samples: Vec<f32> = (0..(sr / 5))
        .map(|i| {
            let t = i as f32 / sr_f;
            let freq = if t < 0.08 { 587.33 } else { 880.0 };
            let env = (-t * 14.0).exp();
            (TAU * freq * t).sin() * env * 0.62
        })
        .collect();

    commands.insert_resource(SoundBank {
        footstep: make_source(&mut sources, &footstep_samples, sr),
        engine_car: make_source(&mut sources, &engine_car_samples, sr),
        engine_heli: make_source(&mut sources, &engine_heli_samples, sr),
        pistol: make_source(&mut sources, &pistol_samples, sr),
        smg: make_source(&mut sources, &smg_samples, sr),
        shotgun: make_source(&mut sources, &shotgun_samples, sr),
        railgun: make_source(&mut sources, &railgun_samples, sr),
        reload: make_source(&mut sources, &reload_samples, sr),
        grapple: make_source(&mut sources, &grapple_samples, sr),
        slam: make_source(&mut sources, &slam_samples, sr),
        horn: make_source(&mut sources, &horn_samples, sr),
        hit: make_source(&mut sources, &hit_samples, sr),
        chime: make_source(&mut sources, &chime_samples, sr),
        pickup: make_source(&mut sources, &pickup_samples, sr),
    });
}

#[derive(Default)]
struct MovementAudioTimers {
    step_timer: f32,
    engine_timer: f32,
}

fn update_movement_and_engine_audio(
    time: Res<Time>,
    mut timers: Local<MovementAudioTimers>,
    session: Res<GameSession>,
    vehicle: Res<ActiveVehicle>,
    hero_q: Query<(&Transform, &LinearVelocity), With<Hero>>,
    mut queue: ResMut<SfxQueue>,
) {
    if session.phase != GamePhase::Playing {
        return;
    }
    let Ok((tf, vel)) = hero_q.single() else {
        return;
    };
    let dt = time.delta_secs();
    let speed = Vec2::new(vel.x, vel.z).length();

    if let Some(kind) = vehicle.kind {
        timers.engine_timer -= dt;
        let is_heli = kind == VehicleKind::Helicopter;
        let interval = if is_heli {
            0.16
        } else {
            (0.22 - (speed / 45.0) * 0.08).clamp(0.12, 0.22)
        };
        if timers.engine_timer <= 0.0 {
            timers.engine_timer = interval;
            let pitch = match kind {
                VehicleKind::Bike => (1.15 + speed * 0.028).min(2.2),
                VehicleKind::Supercar => (1.0 + speed * 0.025).min(2.1),
                VehicleKind::Tank => (0.68 + speed * 0.015).min(1.15),
                VehicleKind::Helicopter => (0.95 + speed * 0.012).min(1.45),
                _ => (0.85 + speed * 0.022).min(1.85),
            };
            queue.push(SfxEvent::EnginePulse {
                pitch,
                heli: is_heli,
            });
        }
    } else if speed > 2.2 && vel.y.abs() < 1.5 && tf.translation.y <= 3.0 {
        // Rhythmic running footsteps synced to Hero stride speed
        timers.step_timer -= dt;
        let step_interval = (0.42 - speed * 0.012).clamp(0.20, 0.42);
        if timers.step_timer <= 0.0 {
            timers.step_timer = step_interval;
            queue.push(SfxEvent::Footstep);
        }
    } else {
        timers.step_timer = 0.05;
    }
}

fn play_queued_sfx(
    mut commands: Commands,
    bank: Option<Res<SoundBank>>,
    settings: Res<GameSettings>,
    mut queue: ResMut<SfxQueue>,
) {
    if queue.events.is_empty() {
        return;
    }
    let Some(bank) = bank else {
        queue.events.clear();
        return;
    };
    if !settings.sound_enabled || settings.master_volume <= 0.01 {
        queue.events.clear();
        return;
    }
    let master = settings.master_volume.clamp(0.0, 1.0);

    for ev in queue.events.drain(..) {
        let (handle, vol, speed) = match ev {
            SfxEvent::Footstep => (&bank.footstep, 0.34, 1.0),
            SfxEvent::EnginePulse { pitch, heli } => (
                if heli {
                    &bank.engine_heli
                } else {
                    &bank.engine_car
                },
                if heli { 0.30 } else { 0.24 },
                pitch,
            ),
            SfxEvent::Gunshot(WeaponKind::Pistol) => (&bank.pistol, 0.58, 1.0),
            SfxEvent::Gunshot(WeaponKind::Smg) => (&bank.smg, 0.46, 1.05),
            SfxEvent::Gunshot(WeaponKind::Shotgun) => (&bank.shotgun, 0.68, 1.0),
            SfxEvent::Gunshot(WeaponKind::Railgun) => (&bank.railgun, 0.62, 1.0),
            SfxEvent::Gunshot(WeaponKind::Rope) => (&bank.grapple, 0.45, 1.0),
            SfxEvent::Reload => (&bank.reload, 0.45, 1.0),
            SfxEvent::Grapple => (&bank.grapple, 0.48, 1.0),
            SfxEvent::Slam => (&bank.slam, 0.72, 1.0),
            SfxEvent::Horn => (&bank.horn, 0.52, 1.0),
            SfxEvent::HitMarker => (&bank.hit, 0.44, 1.0),
            SfxEvent::MissionComplete => (&bank.chime, 0.60, 1.0),
            SfxEvent::Pickup => (&bank.pickup, 0.48, 1.0),
        };

        commands.spawn((
            AudioPlayer::new(handle.clone()),
            PlaybackSettings {
                mode: PlaybackMode::Despawn,
                volume: Volume::Linear(vol * master),
                speed,
                ..default()
            },
        ));
    }
}
