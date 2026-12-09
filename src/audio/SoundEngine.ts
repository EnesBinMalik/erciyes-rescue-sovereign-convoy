/**
 * 100% Procedural Web Audio API acoustic engine.
 * Synthesizes exclusively authentic mechanical & environmental sounds:
 * - Heavy diesel multi-harmonic torque rumble (RPM & throttle coupled)
 * - Differential / Low-range helical gear whine
 * - Tire snow/mud crunch & water splash
 * - Steel winch cable tension creak & ratchet click
 * - High-altitude blizzard wind roar
 * Zero external files, zero speech, zero music.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dieselOsc1: OscillatorNode | null = null;
  private dieselOsc2: OscillatorNode | null = null;
  private dieselSubOsc: OscillatorNode | null = null;
  private dieselGain: GainNode | null = null;
  private dieselFilter: BiquadFilterNode | null = null;

  private gearOsc: OscillatorNode | null = null;
  private gearGain: GainNode | null = null;

  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private crunchFilter: BiquadFilterNode | null = null;
  private crunchGain: GainNode | null = null;

  private winchOsc: OscillatorNode | null = null;
  private winchGain: GainNode | null = null;

  private initialized = false;
  private muted = false;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.42;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Heavy Diesel Engine (Sawtooth + Triangle + Sub-bass through resonant lowpass)
    const dieselFilter = ctx.createBiquadFilter();
    dieselFilter.type = 'lowpass';
    dieselFilter.frequency.value = 140;
    dieselFilter.Q.value = 2.4;

    const dieselGain = ctx.createGain();
    dieselGain.gain.value = 0.0;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 28;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 56;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 19;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    osc1.connect(dieselFilter);
    osc2.connect(dieselFilter);
    sub.connect(subGain);
    subGain.connect(dieselFilter);
    dieselFilter.connect(dieselGain);
    dieselGain.connect(master);

    osc1.start();
    osc2.start();
    sub.start();

    this.dieselOsc1 = osc1;
    this.dieselOsc2 = osc2;
    this.dieselSubOsc = sub;
    this.dieselFilter = dieselFilter;
    this.dieselGain = dieselGain;

    // 2. Low-Range / Differential Gear Whine
    const gearOsc = ctx.createOscillator();
    gearOsc.type = 'sine';
    gearOsc.frequency.value = 210;
    const gearGain = ctx.createGain();
    gearGain.gain.value = 0;
    gearOsc.connect(gearGain);
    gearGain.connect(master);
    gearOsc.start();
    this.gearOsc = gearOsc;
    this.gearGain = gearGain;

    // 3. White Noise Buffer for Wind & Tire Snow/Mud Crunch
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Wind Noise
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.08;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();
    this.windFilter = windFilter;
    this.windGain = windGain;

    // Tire Crunch / Mud Squelch
    const crunchSrc = ctx.createBufferSource();
    crunchSrc.buffer = noiseBuffer;
    crunchSrc.loop = true;
    const crunchFilter = ctx.createBiquadFilter();
    crunchFilter.type = 'lowpass';
    crunchFilter.frequency.value = 620;
    crunchFilter.Q.value = 1.2;
    const crunchGain = ctx.createGain();
    crunchGain.gain.value = 0;
    crunchSrc.connect(crunchFilter);
    crunchFilter.connect(crunchGain);
    crunchGain.connect(master);
    crunchSrc.start();
    this.crunchFilter = crunchFilter;
    this.crunchGain = crunchGain;

    // 4. Steel Winch Tension Creak
    const winchOsc = ctx.createOscillator();
    winchOsc.type = 'sawtooth';
    winchOsc.frequency.value = 115;
    const winchFilter = ctx.createBiquadFilter();
    winchFilter.type = 'bandpass';
    winchFilter.frequency.value = 480;
    winchFilter.Q.value = 5.0;
    const winchGain = ctx.createGain();
    winchGain.gain.value = 0;
    winchOsc.connect(winchFilter);
    winchFilter.connect(winchGain);
    winchGain.connect(master);
    winchOsc.start();
    this.winchOsc = winchOsc;
    this.winchGain = winchGain;

    this.initialized = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
  }

  public update(params: {
    rpmNormalized: number; // 0..1
    throttle: number; // 0..1
    speedKmh: number;
    lowRange: boolean;
    diffLock: boolean;
    surface: string;
    slip: number;
    windStrength: number;
    winchReeling: boolean;
    winchTension: number;
    inCockpit: boolean;
    onFoot: boolean;
    engineRunning: boolean;
    time: number;
  }): void {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const muffle = params.inCockpit ? 0.55 : 1.0;

    // Diesel engine pitch & harmonic warmth
    if (this.dieselOsc1 && this.dieselOsc2 && this.dieselSubOsc && this.dieselFilter && this.dieselGain) {
      const baseHz = params.engineRunning ? 24 + params.rpmNormalized * 52 : 0;
      this.dieselOsc1.frequency.setTargetAtTime(Math.max(12, baseHz), now, 0.05);
      this.dieselOsc2.frequency.setTargetAtTime(Math.max(24, baseHz * 1.98), now, 0.05);
      this.dieselSubOsc.frequency.setTargetAtTime(Math.max(12, baseHz * 0.5), now, 0.05);
      this.dieselFilter.frequency.setTargetAtTime(
        (110 + params.rpmNormalized * 240 + params.throttle * 180) * muffle,
        now,
        0.06,
      );
      const engineVol = params.engineRunning
        ? (0.14 + params.throttle * 0.14 + params.rpmNormalized * 0.08) * (params.onFoot ? 0.42 : 1.0)
        : 0.0;
      this.dieselGain.gain.setTargetAtTime(engineVol, now, 0.08);
    }

    // Low-range helical gearbox whine
    if (this.gearOsc && this.gearGain) {
      const speedNorm = Math.min(1, params.speedKmh / 45);
      const whineActive = params.engineRunning && !params.onFoot && (params.lowRange || params.diffLock) && speedNorm > 0.03;
      this.gearOsc.frequency.setTargetAtTime(180 + speedNorm * 420 + (params.lowRange ? 90 : 0), now, 0.05);
      this.gearGain.gain.setTargetAtTime(whineActive ? 0.035 * speedNorm * muffle : 0, now, 0.08);
    }

    // High-altitude blizzard wind
    if (this.windFilter && this.windGain) {
      const gust = 0.5 + 0.5 * Math.sin(params.time * 0.45) * Math.cos(params.time * 0.21);
      const windLevel = (0.04 + params.windStrength * (0.06 + gust * 0.09)) * (params.inCockpit ? 0.42 : 1.0);
      this.windFilter.frequency.setTargetAtTime(220 + gust * 380 + params.windStrength * 140, now, 0.2);
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.2);
    }

    // Tire crunch in snow / mud / water
    if (this.crunchFilter && this.crunchGain) {
      const moving = !params.onFoot && params.speedKmh > 1.2;
      const surfFreq = params.surface === 'mud' ? 420 : params.surface === 'water' ? 920 : 680;
      this.crunchFilter.frequency.setTargetAtTime(surfFreq + params.slip * 280, now, 0.08);
      const crunchLevel = moving ? Math.min(0.18, (params.speedKmh / 40) * 0.12 + params.slip * 0.08) * muffle : 0;
      this.crunchGain.gain.setTargetAtTime(crunchLevel, now, 0.08);
    }

    // Steel winch cable creak & hydraulic hum
    if (this.winchOsc && this.winchGain) {
      if (params.winchReeling) {
        const creak = 110 + params.winchTension * 95 + Math.sin(params.time * 18) * 14;
        this.winchOsc.frequency.setTargetAtTime(creak, now, 0.04);
        this.winchGain.gain.setTargetAtTime(0.065 + params.winchTension * 0.05, now, 0.05);
      } else {
        this.winchGain.gain.setTargetAtTime(0, now, 0.06);
      }
    }
  }

  public playMechanicalClick(heavy = false): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 120 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 45 : 95, now + 0.07);
    gain.gain.setValueAtTime(heavy ? 0.22 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
