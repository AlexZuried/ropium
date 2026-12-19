// Procedural Web Audio synthesizer for ROPIUM (footsteps, engines, 4 guns, grapple, slam, horn, chimes)
import type { WeaponId } from './gameConfig';

export class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private muted = false;
  private masterVolume = 0.8;
  private initialized = false;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupNoiseAndWind();
      this.initialized = true;
    } catch {
      // Ignore Web Audio blocks on restricted sandboxes
    }
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.windGain && this.ctx && mute) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private setupNoiseAndWind() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 280;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();

    this.windFilter = filter;
    this.windGain = gain;
  }

  private canPlay(): boolean {
    return !this.muted && this.masterVolume > 0.01 && this.ctx !== null;
  }

  private playNoiseBurst(duration: number, freq: number, gainPeak: number, q = 1.2) {
    if (!this.canPlay() || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 1.2, duration);
  }

  public updateWind(speed: number, swinging: boolean) {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    if (this.muted || this.masterVolume <= 0.01) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const normalized = Math.min(Math.max((speed - 8) / 45, 0), 1);
    const targetGain = normalized * (swinging ? 0.13 : 0.06) * this.masterVolume;
    const targetFreq = 220 + normalized * 820;
    this.windGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
    this.windFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
  }

  public playFootstep() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
    gain.gain.setValueAtTime(0.1 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
    this.playNoiseBurst(0.045, 900, 0.055, 1.5);
  }

  public playEnginePulse(speed: number, kind: 'car' | 'supercar' | 'bike' | 'tank' | 'helicopter') {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (kind === 'helicopter') {
      this.playNoiseBurst(0.11, 180 + speed * 4, 0.12, 1.8);
      return;
    }
    const base =
      kind === 'bike'
        ? 110 + speed * 3.8
        : kind === 'supercar'
          ? 85 + speed * 3.2
          : kind === 'tank'
            ? 46 + speed * 1.3
            : 66 + speed * 2.4;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = kind === 'bike' || kind === 'supercar' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.04, now + 0.12);
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'tank' ? 180 : 380 + speed * 10;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075 * this.masterVolume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playGunshot(weapon: WeaponId) {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (weapon === 'pistol') {
      this.playNoiseBurst(0.11, 1450, 0.28, 0.9);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);
      gain.gain.setValueAtTime(0.22 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (weapon === 'smg') {
      this.playNoiseBurst(0.075, 1950, 0.22, 1.1);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
      gain.gain.setValueAtTime(0.14 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (weapon === 'shotgun') {
      this.playNoiseBurst(0.26, 720, 0.38, 0.7);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
      gain.gain.setValueAtTime(0.3 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    } else if (weapon === 'rifle') {
      this.playNoiseBurst(0.14, 1280, 0.3, 0.85);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(215, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
      gain.gain.setValueAtTime(0.22 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (weapon === 'sniper') {
      this.playNoiseBurst(0.32, 860, 0.44, 0.65);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.3);
      gain.gain.setValueAtTime(0.34 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.33);
    } else if (weapon === 'railgun') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.28);
      gain.gain.setValueAtTime(0.24 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
      this.playNoiseBurst(0.12, 2600, 0.16, 1.4);
    }
  }

  public playReload() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.09].forEach((off, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 740 : 1020, now + off);
      gain.gain.setValueAtTime(0.08 * this.masterVolume, now + off);
      gain.gain.exponentialRampToValueAtTime(0.001, now + off + 0.045);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + off);
      osc.stop(now + off + 0.05);
    });
  }

  public playHorn() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [392, 493.88].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.09 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  public playHitMarker() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1420, now);
    gain.gain.setValueAtTime(0.12 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playMissionComplete() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.14 * this.masterVolume, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.26);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.28);
    });
  }

  public playGrappleLatch() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.09);
    gain.gain.setValueAtTime(0.16 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playJump(fromSwing: boolean) {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fromSwing ? 240 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(fromSwing ? 620 : 420, now + 0.14);
    gain.gain.setValueAtTime(0.12 * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playShockwave() {
    this.playExplosion(0.95);
  }

  /**
   * Authentic multi-layer GTA explosion: sub-bass chest-thump drop +
   * roaring low-pass fireball + metallic shrapnel crackle + distant city rumble tail.
   */
  public playExplosion(intensity = 1.0) {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const scale = Math.max(0.45, Math.min(1.35, intensity)) * this.masterVolume;

    // 1. Sub-bass chest thump (118Hz -> 22Hz)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(118, now);
    subOsc.frequency.exponentialRampToValueAtTime(22, now + 0.68);
    subGain.gain.setValueAtTime(0.42 * scale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    subOsc.connect(subGain);
    subGain.connect(this.ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.88);

    // 2. Fiery roaring mid-low fireball burst
    if (this.noiseBuffer) {
      const roarSrc = this.ctx.createBufferSource();
      roarSrc.buffer = this.noiseBuffer;
      const roarFilter = this.ctx.createBiquadFilter();
      roarFilter.type = 'lowpass';
      roarFilter.frequency.setValueAtTime(620, now);
      roarFilter.frequency.exponentialRampToValueAtTime(95, now + 0.95);
      const roarGain = this.ctx.createGain();
      roarGain.gain.setValueAtTime(0.44 * scale, now);
      roarGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      roarSrc.connect(roarFilter);
      roarFilter.connect(roarGain);
      roarGain.connect(this.ctx.destination);
      roarSrc.start(now, Math.random() * 0.7, 1.1);

      // 3. Sharp debris / shrapnel crackle snap
      const crackSrc = this.ctx.createBufferSource();
      crackSrc.buffer = this.noiseBuffer;
      const crackFilter = this.ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(1900, now);
      crackFilter.Q.value = 1.1;
      const crackGain = this.ctx.createGain();
      crackGain.gain.setValueAtTime(0.32 * scale, now);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(this.ctx.destination);
      crackSrc.start(now, Math.random() * 0.9, 0.3);

      // 4. Distant urban canyon rumble tail
      const echoSrc = this.ctx.createBufferSource();
      echoSrc.buffer = this.noiseBuffer;
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.setValueAtTime(210, now + 0.18);
      const echoGain = this.ctx.createGain();
      echoGain.gain.setValueAtTime(0.001, now + 0.16);
      echoGain.gain.linearRampToValueAtTime(0.18 * scale, now + 0.28);
      echoGain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      echoSrc.connect(echoFilter);
      echoFilter.connect(echoGain);
      echoGain.connect(this.ctx.destination);
      echoSrc.start(now + 0.16, Math.random() * 0.5, 1.25);
    }
  }

  public playTireScreech() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1240 + Math.random() * 140, now);
    osc.frequency.linearRampToValueAtTime(1060, now + 0.22);
    filter.type = 'bandpass';
    filter.frequency.value = 1350;
    filter.Q.value = 4.2;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08 * this.masterVolume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
    this.playNoiseBurst(0.2, 1650, 0.06, 3.2);
  }

  public playCarCrash(severity = 1.0) {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.4, Math.min(1.2, severity)) * this.masterVolume;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    gain.gain.setValueAtTime(0.28 * s, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    // Sheet metal crunch + glass shatter shimmer
    this.playNoiseBurst(0.24, 980, 0.24 * s, 1.3);
    this.playNoiseBurst(0.16, 3200, 0.14 * s, 2.2);
  }

  public playSirenPulse() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.linearRampToValueAtTime(920, now + 0.28);
    osc.frequency.linearRampToValueAtTime(640, now + 0.58);
    filter.type = 'bandpass';
    filter.frequency.value = 820;
    filter.Q.value = 2.0;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065 * this.masterVolume, now + 0.05);
    gain.gain.setValueAtTime(0.065 * this.masterVolume, now + 0.50);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.64);
  }

  public playWasted() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Iconic GTA WASTED deep low-boom + descending eerie minor drone
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(92, now);
    boom.frequency.exponentialRampToValueAtTime(26, now + 0.95);
    boomGain.gain.setValueAtTime(0.38 * this.masterVolume, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    boom.connect(boomGain);
    boomGain.connect(this.ctx.destination);
    boom.start(now);
    boom.stop(now + 1.2);

    [220, 261.63, 329.63].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 1.4);
      osc.frequency.setValueAtTime(freq, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 1.5);
      g.gain.setValueAtTime(0.001, now + 0.08);
      g.gain.linearRampToValueAtTime(0.06 * this.masterVolume, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + 0.08);
      osc.stop(now + 1.6);
    });
  }

  public playCorePickup() {
    if (!this.canPlay() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.12 * this.masterVolume, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.19);
    });
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
