import type { CharacterId } from './types';

type FootstepSurface = 'asphalt' | 'metal' | 'wood' | 'stone' | 'rail';

class RunnerDashAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicVolume = 0.55;
  private sfxVolume = 0.8;
  private musicMuted = false;
  private sfxMuted = false;
  private activeTrack: 'none' | 'menu' | 'gameplay' | 'parkour' | 'spiderme' = 'none';
  private loopTimer: number | null = null;
  private step = 0;
  private footParity = 0;
  private dubbingEnabled = true;

  // Continuous motocross engine synthesizer state (warm soft-clipped dual cylinder + exhaust flutter)
  private motoNodes: {
    master: GainNode;
    filter: BiquadFilterNode;
    oscSub: OscillatorNode;
    oscMid: OscillatorNode;
    lfo: OscillatorNode;
    lfoDepth: GainNode;
    noiseSrc: AudioBufferSourceNode;
    noiseFilter: BiquadFilterNode;
    noiseGain: GainNode;
    active: boolean;
  } | null = null;
  private mudTimer = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise so footsteps/impacts never sound harsh or robotic
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 1.65;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public unlock() {
    this.ensureContext();
  }

  public configure(cfg: { musicVolume: number; sfxVolume: number; musicMuted: boolean; sfxMuted: boolean }) {
    this.musicVolume = Math.max(0, Math.min(1, cfg.musicVolume));
    this.sfxVolume = Math.max(0, Math.min(1, cfg.sfxVolume));
    this.musicMuted = cfg.musicMuted;
    this.sfxMuted = cfg.sfxMuted;
    if (this.motoNodes && this.ctx && (this.sfxMuted || this.sfxVolume <= 0.01)) {
      this.motoNodes.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
    delaySec = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.001) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.025);
  }

  private playNoiseBurst(
    filterFreq: number,
    filterType: BiquadFilterType,
    q: number,
    durationSec: number,
    volume: number,
    endFreq?: number,
    delaySec = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.001) return;
    const buf = this.ensureNoiseBuffer(ctx);
    const now = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    if (endFreq && endFreq > 0) {
      filter.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.15, durationSec + 0.02);
  }

  public startMusic(track: 'menu' | 'gameplay' | 'parkour' | 'spiderme') {
    if (this.activeTrack === track && this.loopTimer !== null) return;
    this.stopMusic();
    this.activeTrack = track;
    this.step = 0;

    // Warm acoustic/ambient chords + Heroic Spiderme Cinematic Motif!
    const menuNotes = [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 246.94];
    const gameNotes = [196, 246.94, 293.66, 392, 329.63, 293.66, 246.94, 220];
    const parkourNotes = [261.63, 329.63, 392, 493.88, 392, 329.63, 293.66, 349.23];
    // Original Heroic Spiderme Motif (D minor -> Bb -> C -> A cinematic progression!)
    const spiderLead = [
      293.66, 0, 349.23, 440, 587.33, 0, 523.25, 440,
      349.23, 0, 392, 466.16, 440, 392, 349.23, 329.63,
      293.66, 440, 587.33, 659.25, 698.46, 0, 659.25, 587.33,
      523.25, 466.16, 440, 392, 349.23, 329.63, 293.66, 0,
    ];
    const spiderBass = [146.83, 146.83, 116.54, 116.54, 130.81, 130.81, 110.0, 130.81];

    const intervalMs = track === 'spiderme' ? 215 : track === 'menu' ? 420 : track === 'parkour' ? 380 : 280;
    this.loopTimer = window.setInterval(() => {
      if (this.musicMuted || this.musicVolume <= 0.01) return;

      if (track === 'spiderme') {
        const vol = this.musicVolume * 0.075;
        const idx = this.step % spiderLead.length;
        const leadNote = spiderLead[idx];
        const bassNote = spiderBass[Math.floor(idx / 4) % spiderBass.length];

        if (leadNote > 0) {
          this.playTone(leadNote, 0.24, 'triangle', vol);
          this.playTone(leadNote * 0.5, 0.26, 'sine', vol * 0.55);
        }
        // Heroic pulsing bass ostinato on every step
        this.playTone(bassNote, 0.16, 'sine', vol * (idx % 2 === 0 ? 0.95 : 0.45), bassNote * 0.96);
        // Cinematic percussion groove (kick on 0, 2; crisp hi-hat/snare pulse on 1, 3)
        if (idx % 4 === 0) {
          this.playTone(96, 0.12, 'sine', vol * 1.1, 42);
        } else if (idx % 4 === 2) {
          this.playNoiseBurst(1850, 'bandpass', 1.4, 0.07, vol * 0.72, 900);
        } else {
          this.playNoiseBurst(4200, 'highpass', 1.2, 0.028, vol * 0.24);
        }
        this.step += 1;
        return;
      }

      const vol = this.musicVolume * (track === 'menu' ? 0.06 : 0.055);
      const scale = track === 'menu' ? menuNotes : track === 'parkour' ? parkourNotes : gameNotes;
      const note = scale[this.step % scale.length];

      // Soft marimba-like sine + gentle triangle harmonic
      this.playTone(note, track === 'menu' ? 0.38 : 0.24, 'sine', vol);
      if (this.step % 2 === 0) {
        this.playTone(note * 0.5, 0.42, 'sine', vol * 0.65);
      }
      if (this.step % 4 === 0) {
        // Gentle muffled kick heartbeat
        this.playTone(92, 0.11, 'sine', vol * 0.9, 44);
      }
      this.step += 1;
    }, intervalMs);
  }

  public stopMusic() {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.activeTrack = 'none';
  }

  private get sfxGain(): number {
    return this.sfxMuted ? 0 : this.sfxVolume * 0.24;
  }

  public playButtonClick() {
    const v = this.sfxGain * 0.55;
    // Soft wooden UI tap
    this.playTone(420, 0.045, 'sine', v, 280);
    this.playNoiseBurst(1200, 'bandpass', 1.8, 0.025, v * 0.45);
  }

  public playFootstep(surface: FootstepSurface = 'asphalt', volumeScale = 1) {
    const v = this.sfxGain * 0.72 * volumeScale;
    if (v <= 0.002) return;
    this.footParity = 1 - this.footParity;
    const lrPitch = this.footParity === 0 ? 1.0 : 1.09;
    const jitter = 0.94 + Math.random() * 0.12;

    if (surface === 'metal' || surface === 'rail') {
      // Shoe sole + metallic rail/roof tap
      this.playTone(135 * lrPitch * jitter, 0.055, 'sine', v * 0.55, 58);
      this.playNoiseBurst(2100 * lrPitch * jitter, 'bandpass', 2.4, 0.05, v * 0.8, 950);
    } else if (surface === 'wood') {
      // Hollow wooden plank step
      this.playTone(155 * lrPitch * jitter, 0.06, 'triangle', v * 0.55, 76);
      this.playNoiseBurst(980 * lrPitch * jitter, 'bandpass', 1.6, 0.055, v * 0.7, 520);
    } else if (surface === 'stone') {
      // Crisp stone platform footstep
      this.playTone(115 * lrPitch * jitter, 0.048, 'sine', v * 0.5, 50);
      this.playNoiseBurst(1550 * lrPitch * jitter, 'bandpass', 1.5, 0.052, v * 0.85, 720);
    } else {
      // Asphalt sneaker step: muffled heel thump + grit scuff
      this.playTone(105 * lrPitch * jitter, 0.055, 'sine', v * 0.65, 48);
      this.playNoiseBurst(1280 * lrPitch * jitter, 'bandpass', 1.25, 0.06, v * 0.9, 640);
    }
  }

  public playLanding(intensity = 1, surface: FootstepSurface = 'asphalt') {
    const v = this.sfxGain * Math.min(1.4, 0.9 * intensity);
    if (v <= 0.002) return;
    // Double heel impact + surface scuff
    this.playTone(125, 0.11, 'sine', v * 0.85, 40);
    this.playNoiseBurst(
      surface === 'metal' || surface === 'rail' ? 1900 : 880,
      'bandpass',
      1.1,
      0.11,
      v * 1.1,
      360
    );
    this.playNoiseBurst(1450, 'bandpass', 1.3, 0.07, v * 0.65, 600, 0.028);
  }

  public playCoin() {
    const v = this.sfxGain * 0.85;
    // Crisp metallic chime (warm bell, non-robotic)
    this.playTone(1046.5, 0.08, 'sine', v * 0.8);
    this.playTone(1567.98, 0.13, 'sine', v * 0.55, undefined, 0.035);
  }

  public playJump() {
    const v = this.sfxGain * 0.85;
    // Ground push-off tap + cloth/air whoosh
    this.playTone(118, 0.07, 'sine', v * 0.55, 68);
    this.playNoiseBurst(480, 'bandpass', 0.9, 0.15, v * 0.95, 1650);
  }

  public playRoll() {
    const v = this.sfxGain * 0.85;
    // Natural cloth slide & ground scrape (NO sawtooth)
    this.playNoiseBurst(920, 'bandpass', 0.95, 0.22, v * 1.05, 340);
    this.playTone(95, 0.12, 'sine', v * 0.35, 52, 0.02);
  }

  public playHit() {
    const v = this.sfxGain * 1.35;
    // Heavy realistic body collision / benturan: sub thump + concrete/metal crunch + rattle (NO sawtooth/square!)
    this.playTone(135, 0.22, 'sine', v * 1.05, 34);
    this.playNoiseBurst(680, 'lowpass', 0.9, 0.2, v * 1.35, 180);
    this.playNoiseBurst(2100, 'bandpass', 1.8, 0.12, v * 0.75, 520, 0.015);
    // Secondary debris/body bounce
    this.playTone(88, 0.15, 'triangle', v * 0.55, 38, 0.08);
    this.playNoiseBurst(950, 'bandpass', 1.4, 0.14, v * 0.65, 300, 0.09);
  }

  public playSpring() {
    const v = this.sfxGain * 0.95;
    this.playTone(190, 0.22, 'sine', v * 0.85, 620);
    this.playNoiseBurst(650, 'bandpass', 1.0, 0.2, v * 0.75, 2100);
  }

  public playEnginePulse(speedNorm = 0.4) {
    const v = this.sfxGain * 0.28;
    if (v <= 0.002) return;
    const baseFreq = 52 + Math.max(0, Math.min(1, speedNorm)) * 78;
    this.playTone(baseFreq, 0.09, 'triangle', v * 0.85, baseFreq * 0.72);
    this.playNoiseBurst(290 + speedNorm * 420, 'bandpass', 1.1, 0.075, v * 0.55);
  }

  private createSoftClipCurve(amount = 2.4): Float32Array<ArrayBuffer> {
    const n = 256;
    const buf = new ArrayBuffer(n * 4);
    const curve = new Float32Array(buf);
    for (let i = 0; i < n; i += 1) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  public startMotocrossEngine() {
    if (this.motoNodes) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.createSoftClipCurve(2.2);
    shaper.oversample = '2x';

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, ctx.currentTime);
    filter.Q.setValueAtTime(2.1, ctx.currentTime);

    // Warm piston fundamental + mid exhaust growl (triangle oscillators, zero harsh square/sawtooth!)
    const oscSub = ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(42, ctx.currentTime);

    const oscSubGain = ctx.createGain();
    oscSubGain.gain.setValueAtTime(0.85, ctx.currentTime);

    const oscMid = ctx.createOscillator();
    oscMid.type = 'triangle';
    oscMid.frequency.setValueAtTime(84, ctx.currentTime);

    const oscMidGain = ctx.createGain();
    oscMidGain.gain.setValueAtTime(0.55, ctx.currentTime);

    // Firing-rate flutter LFO creates the unmistakable dirt-bike "putt-putt / braaap" texture
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(14, ctx.currentTime);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.32, ctx.currentTime);

    const pulseGate = ctx.createGain();
    pulseGate.gain.setValueAtTime(0.72, ctx.currentTime);

    // Continuous looping muffler puff noise
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensureNoiseBuffer(ctx);
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(320, ctx.currentTime);
    noiseFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.38, ctx.currentTime);

    // Wire graph: pistons + exhaust noise -> pulseGate -> soft shaper -> muffler lowpass -> master -> out
    oscSub.connect(oscSubGain);
    oscMid.connect(oscMidGain);
    oscSubGain.connect(pulseGate);
    oscMidGain.connect(pulseGate);
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(pulseGate);

    lfo.connect(lfoDepth);
    lfoDepth.connect(pulseGate.gain);

    pulseGate.connect(shaper);
    shaper.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    oscSub.start();
    oscMid.start();
    lfo.start();
    noiseSrc.start();

    this.motoNodes = {
      master,
      filter,
      oscSub,
      oscMid,
      lfo,
      lfoDepth,
      noiseSrc,
      noiseFilter,
      noiseGain,
      active: true,
    };
  }

  public updateMotocrossEngine(throttle: number, speedNorm: number, airborne = false, inMud = false) {
    if (!this.motoNodes || !this.ctx) return;
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const { master, filter, oscSub, oscMid, lfo, lfoDepth, noiseFilter, noiseGain } = this.motoNodes;

    if (this.sfxMuted || this.sfxVolume <= 0.01) {
      master.gain.setTargetAtTime(0.0001, now, 0.05);
      return;
    }

    const gas = Math.max(0, Math.min(1, throttle));
    const spd = Math.max(0, Math.min(1.25, speedNorm));
    const rpm = Math.max(
      0.08,
      Math.min(1.3, spd * 0.72 + gas * 0.42 + (airborne ? 0.24 : 0) - (inMud ? 0.16 : 0))
    );

    const subFreq = 40 + rpm * 102;
    const midFreq = subFreq * 2.02;
    const flutterHz = 13 + rpm * 29;
    const cutoff = 280 + rpm * 1080 + gas * 320;
    const targetVol = this.sfxVolume * (0.095 + gas * 0.085 + spd * 0.065);

    oscSub.frequency.setTargetAtTime(subFreq, now, 0.055);
    oscMid.frequency.setTargetAtTime(midFreq, now, 0.055);
    lfo.frequency.setTargetAtTime(flutterHz, now, 0.06);
    lfoDepth.gain.setTargetAtTime(0.36 - rpm * 0.12, now, 0.06);
    filter.frequency.setTargetAtTime(cutoff, now, 0.055);
    noiseFilter.frequency.setTargetAtTime(290 + rpm * 840, now, 0.06);
    noiseGain.gain.setTargetAtTime(0.32 + gas * 0.28 + spd * 0.16, now, 0.06);
    master.gain.setTargetAtTime(targetVol, now, 0.07);
  }

  public stopMotocrossEngine() {
    if (!this.motoNodes) return;
    const nodes = this.motoNodes;
    this.motoNodes = null;
    try {
      const ctx = this.ctx;
      if (ctx) {
        nodes.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
      }
      window.setTimeout(() => {
        try {
          nodes.oscSub.stop();
          nodes.oscMid.stop();
          nodes.lfo.stop();
          nodes.noiseSrc.stop();
          nodes.master.disconnect();
        } catch {
          // Already stopped
        }
      }, 120);
    } catch {
      // Ignore cleanup errors
    }
  }

  public playMotocrossRevBlip() {
    const v = this.sfxGain * 0.85;
    if (v <= 0.002) return;
    this.playTone(92, 0.2, 'triangle', v * 0.9, 178);
    this.playTone(184, 0.18, 'triangle', v * 0.55, 340);
    this.playNoiseBurst(520, 'bandpass', 1.1, 0.2, v * 0.75, 1480);
  }

  public playMudSplash() {
    const now = performance.now();
    if (now - this.mudTimer < 160) return;
    this.mudTimer = now;
    const v = this.sfxGain * 0.65;
    if (v <= 0.002) return;
    this.playNoiseBurst(420, 'bandpass', 1.3, 0.12, v * 0.9, 180);
    this.playTone(110, 0.08, 'sine', v * 0.35, 62);
  }

  public playTireSkid() {
    const v = this.sfxGain * 0.45;
    if (v <= 0.002) return;
    this.playNoiseBurst(1350, 'bandpass', 1.2, 0.12, v * 0.75, 620);
  }

  public playCarHorn() {
    const v = this.sfxGain * 0.65;
    if (v <= 0.002) return;
    // Warm dual-tone car horn (non-harsh triangle chord)
    this.playTone(392, 0.24, 'triangle', v * 0.72);
    this.playTone(493.88, 0.24, 'triangle', v * 0.6);
  }

  public playEmoteChime() {
    const v = this.sfxGain * 0.65;
    if (v <= 0.002) return;
    this.playTone(587.33, 0.08, 'sine', v * 0.75, 880);
    this.playTone(880, 0.12, 'triangle', v * 0.6, 1174.66, 0.055);
  }

  public updateVehicleEngine(
    kind: 'car' | 'cross' | 'plane',
    throttle: number,
    speedNorm: number,
    airborne = false,
    inMud = false
  ) {
    if (!this.motoNodes || !this.ctx) return;
    if (kind === 'cross') {
      this.updateMotocrossEngine(throttle, speedNorm, airborne, inMud);
      return;
    }
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime;
    const { master, filter, oscSub, oscMid, lfo, lfoDepth, noiseFilter, noiseGain } = this.motoNodes;
    if (this.sfxMuted || this.sfxVolume <= 0.01) {
      master.gain.setTargetAtTime(0.0001, now, 0.05);
      return;
    }
    const gas = Math.max(0, Math.min(1, throttle));
    const spd = Math.max(0, Math.min(1.25, speedNorm));
    if (kind === 'plane') {
      const rpm = 0.28 + spd * 0.72 + gas * 0.28;
      oscSub.frequency.setTargetAtTime(58 + rpm * 68, now, 0.07);
      oscMid.frequency.setTargetAtTime(116 + rpm * 136, now, 0.07);
      lfo.frequency.setTargetAtTime(16 + rpm * 26, now, 0.07);
      lfoDepth.gain.setTargetAtTime(0.28, now, 0.07);
      filter.frequency.setTargetAtTime(360 + rpm * 920, now, 0.07);
      noiseFilter.frequency.setTargetAtTime(420 + rpm * 620, now, 0.07);
      noiseGain.gain.setTargetAtTime(0.45 + gas * 0.25, now, 0.07);
      master.gain.setTargetAtTime(this.sfxVolume * (0.08 + spd * 0.08), now, 0.08);
    } else {
      // Smooth low car engine purr
      const rpm = 0.1 + spd * 0.78 + gas * 0.35;
      oscSub.frequency.setTargetAtTime(36 + rpm * 68, now, 0.06);
      oscMid.frequency.setTargetAtTime(72 + rpm * 136, now, 0.06);
      lfo.frequency.setTargetAtTime(10 + rpm * 16, now, 0.06);
      lfoDepth.gain.setTargetAtTime(0.14, now, 0.06);
      filter.frequency.setTargetAtTime(220 + rpm * 620, now, 0.06);
      noiseFilter.frequency.setTargetAtTime(240 + rpm * 420, now, 0.06);
      noiseGain.gain.setTargetAtTime(0.18 + gas * 0.18, now, 0.06);
      master.gain.setTargetAtTime(this.sfxVolume * (0.07 + gas * 0.055 + spd * 0.05), now, 0.07);
    }
  }

  public playCheckpoint() {
    const v = this.sfxGain * 0.9;
    this.playTone(523.25, 0.14, 'sine', v * 0.85);
    this.playTone(659.25, 0.16, 'sine', v * 0.75, undefined, 0.07);
    this.playTone(783.99, 0.24, 'sine', v * 0.7, undefined, 0.14);
  }

  public playLevelClear() {
    const v = this.sfxGain;
    this.playTone(523.25, 0.14, 'sine', v * 0.85);
    this.playTone(659.25, 0.14, 'sine', v * 0.8, undefined, 0.09);
    this.playTone(783.99, 0.16, 'sine', v * 0.8, undefined, 0.18);
    this.playTone(1046.5, 0.36, 'triangle', v * 0.9, undefined, 0.27);
  }

  public playPowerup() {
    const v = this.sfxGain * 0.85;
    this.playTone(440, 0.11, 'sine', v * 0.8, 660);
    this.playTone(660, 0.16, 'sine', v * 0.7, 987.77, 0.075);
  }

  public playReward() {
    const v = this.sfxGain * 0.9;
    this.playTone(523.25, 0.12, 'triangle', v * 0.85);
    this.playTone(659.25, 0.12, 'triangle', v * 0.8, undefined, 0.08);
    this.playTone(783.99, 0.15, 'triangle', v * 0.8, undefined, 0.16);
    this.playTone(1046.5, 0.28, 'sine', v * 0.85, undefined, 0.24);
  }

  public playAchievement() {
    const v = this.sfxGain * 0.9;
    this.playTone(587.33, 0.12, 'sine', v * 0.85);
    this.playTone(739.99, 0.12, 'sine', v * 0.8, undefined, 0.09);
    this.playTone(880, 0.14, 'sine', v * 0.8, undefined, 0.18);
    this.playTone(1174.66, 0.32, 'triangle', v * 0.85, undefined, 0.27);
  }

  public playCough() {
    const v = this.sfxGain * 1.1;
    if (v <= 0.002) return;
    // Double realistic cough: breathy bandpass burst + low vocal chest thump
    this.playNoiseBurst(820, 'bandpass', 1.4, 0.13, v * 1.25, 360, 0);
    this.playTone(155, 0.11, 'triangle', v * 0.5, 92, 0.01);
    this.playNoiseBurst(760, 'bandpass', 1.5, 0.15, v * 1.35, 320, 0.22);
    this.playTone(145, 0.12, 'triangle', v * 0.55, 84, 0.23);
  }

  public playWebShot() {
    const v = this.sfxGain * 0.95;
    if (v <= 0.002) return;
    // Crisp "thwip!" air zip + tight elastic snap
    this.playNoiseBurst(2600, 'bandpass', 2.2, 0.13, v * 1.15, 780, 0);
    this.playTone(980, 0.09, 'sine', v * 0.55, 290, 0);
    this.playNoiseBurst(1600, 'highpass', 1.2, 0.07, v * 0.65, 3200, 0.03);
  }

  public playDragonRoar() {
    const v = this.sfxGain * 1.2;
    if (v <= 0.002) return;
    // Deep organic dragon chest rumble (warm triangle + filtered pink noise, no robot buzz)
    this.playTone(86, 0.55, 'triangle', v * 0.95, 48, 0);
    this.playTone(128, 0.45, 'sine', v * 0.65, 62, 0.04);
    this.playNoiseBurst(380, 'lowpass', 1.4, 0.52, v * 1.2, 160, 0);
  }

  public playTileMatch() {
    const v = this.sfxGain * 0.85;
    if (v <= 0.002) return;
    // Bright jade mahjong tile click + soft bell chime
    this.playNoiseBurst(2400, 'bandpass', 2.5, 0.035, v * 0.7, 1400, 0);
    this.playTone(880, 0.09, 'sine', v * 0.65, undefined, 0.01);
    this.playTone(1318.5, 0.14, 'sine', v * 0.55, undefined, 0.05);
  }

  public playScatterWin() {
    const v = this.sfxGain * 0.95;
    if (v <= 0.002) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.22, 'triangle', v * 0.75, undefined, i * 0.075);
    });
  }

  public playReelStop(colIndex = 0) {
    const v = this.sfxGain * 0.65;
    if (v <= 0.002) return;
    const base = 140 + colIndex * 24;
    this.playTone(base, 0.06, 'sine', v * 0.75, base * 0.55);
    this.playNoiseBurst(1600 + colIndex * 180, 'bandpass', 2.0, 0.04, v * 0.55, 750);
  }

  public playTileShatter(cascadeStep = 1) {
    const v = this.sfxGain * 0.95;
    if (v <= 0.002) return;
    const stepMult = Math.min(1.65, 1 + (Math.max(1, cascadeStep) - 1) * 0.14);
    // Crisp jade/crystal crack + cascade chime climbing with multiplier
    this.playNoiseBurst(3200 * stepMult, 'highpass', 1.6, 0.11, v * 1.15, 1200);
    this.playNoiseBurst(1900 * stepMult, 'bandpass', 2.4, 0.14, v * 0.85, 680, 0.025);
    this.playTone(587.33 * stepMult, 0.13, 'triangle', v * 0.7, 783.99 * stepMult, 0.01);
    this.playTone(880 * stepMult, 0.18, 'sine', v * 0.65, 1174.66 * stepMult, 0.055);
  }

  public playDragonScatter() {
    const v = this.sfxGain * 1.1;
    if (v <= 0.002) return;
    this.playDragonRoar();
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, 0.3, 'triangle', v * 0.72, undefined, 0.08 + i * 0.075);
    });
  }

  public playBigWin() {
    const v = this.sfxGain * 1.15;
    if (v <= 0.002) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, i) => {
      this.playTone(n, 0.28, 'triangle', v * 0.8, undefined, i * 0.09);
    });
    this.speakDubbingId('Big Win! Luar biasa!');
  }

  public playSuperWin() {
    const v = this.sfxGain * 1.25;
    if (v <= 0.002) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((n, i) => {
      this.playTone(n, 0.32, 'triangle', v * 0.85, undefined, i * 0.075);
    });
    this.speakDubbingId('Super Win! Jackpot Mahjong Naga!');
  }

  public playPowerAura() {
    const v = this.sfxGain * 0.95;
    if (v <= 0.002) return;
    this.playTone(220, 0.45, 'sine', v * 0.65, 880, 0);
    this.playTone(330, 0.5, 'triangle', v * 0.55, 1320, 0.08);
    this.playNoiseBurst(900, 'bandpass', 1.1, 0.45, v * 0.8, 2800, 0);
  }

  public setDubbingEnabled(enabled: boolean) {
    this.dubbingEnabled = enabled;
    if (!enabled) this.stopDubbing();
  }

  public speakDubbingId(text: string) {
    if (!this.dubbingEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.replace(/\\s+/g, ' ').trim();
    if (!clean) return;
    const synth = window.speechSynthesis;
    const speak = () => {
      if (!this.dubbingEnabled) return;
      try {
        const voices = synth.getVoices();
        const idVoice = voices.find((vo) => /^id([-_]|$)/i.test(vo.lang));
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = idVoice?.lang || 'id-ID';
        if (idVoice) utter.voice = idVoice;
        utter.rate = 0.94;
        utter.pitch = 1.04;
        utter.volume = 1;
        synth.cancel();
        synth.speak(utter);
      } catch {
        // Android WebView may not expose a configured system speech engine.
      }
    };
    try {
      if (synth.getVoices().length > 0) speak();
      else {
        const onVoicesChanged = () => {
          synth.removeEventListener('voiceschanged', onVoicesChanged);
          speak();
        };
        synth.addEventListener('voiceschanged', onVoicesChanged);
        window.setTimeout(() => {
          synth.removeEventListener('voiceschanged', onVoicesChanged);
          if (!synth.speaking && !synth.pending) speak();
        }, 1200);
      }
    } catch {
      // Keep gameplay running if speech synthesis is unavailable.
    }
  }

  public stopDubbing() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  public playVomitGag() {
    const v = this.sfxGain * 0.95;
    if (v <= 0.002) return;
    // Comic "huek!" gag & bubble burst
    this.playTone(170, 0.22, 'triangle', v * 0.7, 78, 0);
    this.playNoiseBurst(540, 'bandpass', 1.6, 0.2, v * 1.15, 220, 0.02);
    this.playTone(150, 0.26, 'triangle', v * 0.75, 68, 0.28);
    this.playNoiseBurst(620, 'bandpass', 1.4, 0.24, v * 1.1, 190, 0.3);
  }

  public playWebSwing() {
    const v = this.sfxGain * 0.9;
    if (v <= 0.002) return;
    // Crisp thwip + soaring wind whoosh!
    this.playNoiseBurst(2400, 'bandpass', 2.0, 0.14, v * 1.1, 900, 0);
    this.playNoiseBurst(380, 'bandpass', 0.85, 0.55, v * 0.9, 1380, 0.08);
    this.playTone(340, 0.28, 'sine', v * 0.35, 680, 0.04);
  }

  public playFaintThud() {
    const v = this.sfxGain * 1.1;
    if (v <= 0.002) return;
    this.playTone(115, 0.24, 'sine', v * 1.0, 36, 0);
    this.playNoiseBurst(420, 'lowpass', 1.0, 0.2, v * 1.0, 120, 0);
    this.playTone(440, 0.22, 'sine', v * 0.28, 310, 0.18);
  }

  public playPunchWhoosh(comboStep = 0) {
    const v = this.sfxGain * 0.95;
    if (v <= 0.002) return;
    const pitch = comboStep === 2 ? 1.25 : comboStep === 1 ? 1.1 : 1.0;
    this.playNoiseBurst(920 * pitch, 'bandpass', 1.2, 0.11, v * 1.1, 340, 0);
    this.playTone(150 * pitch, 0.09, 'triangle', v * 0.65, 68, 0);
  }

  public playCutsceneSwoosh() {
    const v = this.sfxGain * 1.05;
    if (v <= 0.002) return;
    this.playNoiseBurst(420, 'bandpass', 0.8, 0.72, v * 1.0, 2100, 0);
    this.playTone(320, 0.6, 'sine', v * 0.4, 90, 0.05);
  }

  public playAsphaltSlam(intensity = 1) {
    const v = this.sfxGain * Math.min(1.65, 1.3 * intensity);
    if (v <= 0.002) return;
    // Deep seismic bass impact + concrete fracture snap + gravel scatter
    this.playTone(105, 0.42, 'sine', v * 1.25, 26, 0);
    this.playTone(68, 0.36, 'triangle', v * 0.95, 24, 0.01);
    this.playNoiseBurst(540, 'lowpass', 0.85, 0.34, v * 1.45, 120, 0);
    this.playNoiseBurst(2350, 'bandpass', 1.9, 0.14, v * 1.15, 640, 0.015);
    this.playNoiseBurst(1600, 'bandpass', 1.3, 0.22, v * 0.85, 380, 0.09);
  }

  public playHeroSkill(charId: CharacterId) {
    const v = this.sfxGain * 1.15;
    if (v <= 0.002) return;
    switch (charId) {
      case 'spider':
        this.playWebShot();
        this.playTone(540, 0.22, 'triangle', v * 0.8, 190, 0.02);
        this.playNoiseBurst(2800, 'bandpass', 1.8, 0.2, v * 0.9, 950, 0.04);
        break;
      case 'fictor':
        this.playNoiseBurst(620, 'bandpass', 0.9, 0.28, v * 1.0, 2100, 0);
        this.playTone(260, 0.18, 'triangle', v * 0.85, 520, 0);
        this.playTone(523.25, 0.24, 'sine', v * 0.75, 783.99, 0.08);
        break;
      case 'roblox':
        // Vibranium shield boomerang clang + spin whoosh
        this.playTone(880, 0.26, 'sine', v * 0.85, 1240, 0);
        this.playTone(1320, 0.22, 'triangle', v * 0.55, 660, 0.03);
        this.playNoiseBurst(1400, 'bandpass', 2.4, 0.26, v * 0.75, 2600, 0.02);
        break;
      case 'runner':
        this.playAsphaltSlam(1.45);
        this.playTone(95, 0.45, 'triangle', v * 0.9, 34, 0.02);
        break;
      case 'robot':
        // Arc reactor charge + high-energy Unibeam plasma blast
        this.playTone(280, 0.16, 'sine', v * 0.75, 1120, 0);
        this.playTone(640, 0.42, 'triangle', v * 0.9, 210, 0.09);
        this.playNoiseBurst(2200, 'bandpass', 1.3, 0.36, v * 1.15, 750, 0.08);
        break;
      case 'venom':
        // Symbiote tendril eruption + deep snarl
        this.playTone(88, 0.38, 'triangle', v * 1.05, 36, 0);
        this.playNoiseBurst(780, 'lowpass', 1.2, 0.34, v * 1.15, 260, 0.02);
        this.playNoiseBurst(2600, 'bandpass', 2.1, 0.14, v * 0.85, 1100, 0.07);
        break;
      case 'anime':
        // Bifrost lightning crackle + thunder rumble
        this.playNoiseBurst(3400, 'highpass', 1.4, 0.14, v * 1.25, 1400, 0);
        this.playTone(1100, 0.12, 'sine', v * 0.7, 280, 0);
        this.playTone(76, 0.55, 'triangle', v * 1.1, 30, 0.06);
        this.playNoiseBurst(360, 'lowpass', 0.9, 0.5, v * 1.2, 110, 0.06);
        break;
      case 'ninja':
        // Dual vibranium claw slash + kinetic dome pulse
        this.playNoiseBurst(2900, 'bandpass', 2.4, 0.1, v * 1.0, 1100, 0);
        this.playNoiseBurst(3100, 'bandpass', 2.4, 0.1, v * 1.0, 1200, 0.1);
        this.playTone(180, 0.3, 'sine', v * 0.95, 62, 0.12);
        break;
      case 'dokter':
        // Golden Eldritch Mandala portal chimes
        this.playTone(587.33, 0.25, 'sine', v * 0.75, undefined, 0);
        this.playTone(880, 0.25, 'sine', v * 0.7, undefined, 0.06);
        this.playTone(1174.66, 0.34, 'triangle', v * 0.75, undefined, 0.12);
        this.playNoiseBurst(1600, 'bandpass', 1.2, 0.32, v * 0.65, 2900, 0.02);
        break;
      case 'antman':
      case 'wasp':
        this.playTone(720, 0.14, 'sine', v * 0.8, 280, 0);
        this.playTone(1040, 0.18, 'triangle', v * 0.65, 1480, 0.05);
        this.playNoiseBurst(2600, 'bandpass', 2.0, 0.18, v * 0.8, 950, 0.02);
        break;
      case 'falcon':
      case 'warmachine':
      case 'rocket':
        this.playTone(220, 0.18, 'triangle', v * 0.9, 680, 0);
        this.playNoiseBurst(1800, 'bandpass', 1.1, 0.34, v * 1.15, 420, 0.03);
        this.playTone(110, 0.32, 'sine', v * 0.85, 42, 0.08);
        break;
      case 'winter':
      case 'drax':
      case 'gamora':
      case 'wolverine':
      case 'deadpool':
        this.playNoiseBurst(3100, 'bandpass', 2.3, 0.12, v * 1.05, 1100, 0);
        this.playNoiseBurst(3400, 'bandpass', 2.3, 0.12, v * 1.0, 1250, 0.09);
        this.playTone(170, 0.24, 'triangle', v * 0.9, 58, 0.04);
        break;
      case 'hawkeye':
      case 'widow':
      case 'moonknight':
        this.playTone(960, 0.12, 'sine', v * 0.75, 420, 0);
        this.playNoiseBurst(2700, 'bandpass', 2.0, 0.2, v * 0.95, 980, 0.02);
        this.playTone(540, 0.22, 'triangle', v * 0.65, 880, 0.07);
        break;
      case 'scarlet':
      case 'vision':
      case 'captainm':
      case 'silversurf':
        this.playTone(440, 0.28, 'sine', v * 0.85, 1180, 0);
        this.playTone(660, 0.34, 'triangle', v * 0.7, 320, 0.06);
        this.playNoiseBurst(1400, 'bandpass', 1.2, 0.38, v * 0.95, 2900, 0.02);
        break;
      case 'groot':
        this.playAsphaltSlam(1.2);
        this.playNoiseBurst(620, 'bandpass', 1.5, 0.28, v * 0.9, 240, 0.03);
        break;
      case 'starlord':
      case 'shangchi':
        this.playTone(523.25, 0.18, 'triangle', v * 0.8, 987.77, 0);
        this.playTone(783.99, 0.24, 'sine', v * 0.75, 587.33, 0.08);
        this.playNoiseBurst(2000, 'bandpass', 1.6, 0.22, v * 0.85, 760, 0.02);
        break;
    }
  }

  public playHeroFlight(charId: CharacterId) {
    const v = this.sfxGain * 1.05;
    if (v <= 0.002) return;
    switch (charId) {
      case 'spider':
        this.playWebSwing();
        break;
      case 'fictor':
        // Energetic parkour vault whoosh + sneaker burst
        this.playNoiseBurst(780, 'bandpass', 0.9, 0.28, v * 0.95, 2100, 0);
        this.playTone(220, 0.18, 'triangle', v * 0.65, 520, 0);
        break;
      case 'roblox':
        // Metallic shield aero-glide hum + boost
        this.playTone(390, 0.28, 'sine', v * 0.6, 740, 0);
        this.playNoiseBurst(950, 'bandpass', 1.2, 0.32, v * 0.85, 2200, 0.02);
        break;
      case 'runner':
        // Colossal Titan takeoff shockwave boom
        this.playAsphaltSlam(1.1);
        this.playNoiseBurst(380, 'bandpass', 0.8, 0.45, v * 1.05, 1100, 0.04);
        break;
      case 'robot':
        // Arc-jet afterburner ignition + plasma thrust
        this.playTone(165, 0.22, 'sine', v * 0.8, 680, 0);
        this.playTone(330, 0.48, 'triangle', v * 0.6, 480, 0.06);
        this.playNoiseBurst(1100, 'bandpass', 0.9, 0.65, v * 1.05, 2600, 0);
        break;
      case 'venom':
        // Symbiote wing snap + shadowy swoop
        this.playTone(96, 0.3, 'triangle', v * 0.9, 44, 0);
        this.playNoiseBurst(620, 'bandpass', 1.1, 0.46, v * 1.05, 1750, 0.02);
        break;
      case 'anime':
        // Mjolnir spin-up + thunder launch
        this.playTone(540, 0.2, 'sine', v * 0.6, 1280, 0);
        this.playNoiseBurst(2600, 'highpass', 1.3, 0.14, v * 0.95, 1100, 0);
        this.playNoiseBurst(440, 'lowpass', 0.85, 0.5, v * 1.0, 180, 0.04);
        break;
      case 'ninja':
        // Kinetic vibranium dash + feline wind slice
        this.playNoiseBurst(1600, 'bandpass', 1.8, 0.24, v * 0.9, 3100, 0);
        this.playTone(310, 0.2, 'sine', v * 0.65, 780, 0);
        break;
      case 'dokter':
        // Levitation cloak golden shimmer + cosmic wind
        this.playTone(523.25, 0.28, 'sine', v * 0.55, 783.99, 0);
        this.playTone(783.99, 0.32, 'sine', v * 0.5, 1046.5, 0.08);
        this.playNoiseBurst(740, 'bandpass', 1.0, 0.45, v * 0.7, 1950, 0.02);
        break;
      case 'antman':
        this.playTone(640, 0.16, 'sine', v * 0.65, 240, 0);
        this.playNoiseBurst(1100, 'bandpass', 1.3, 0.3, v * 0.85, 2400, 0.04);
        break;
      case 'wasp':
      case 'falcon':
        this.playNoiseBurst(920, 'bandpass', 1.5, 0.42, v * 0.95, 2500, 0);
        this.playTone(460, 0.24, 'sine', v * 0.55, 920, 0.02);
        break;
      case 'winter':
      case 'hawkeye':
      case 'widow':
        this.playNoiseBurst(2100, 'bandpass', 1.9, 0.22, v * 0.95, 860, 0);
        this.playTone(360, 0.22, 'triangle', v * 0.65, 720, 0.03);
        break;
      case 'scarlet':
      case 'vision':
        this.playTone(493.88, 0.34, 'sine', v * 0.65, 880, 0);
        this.playNoiseBurst(680, 'bandpass', 1.0, 0.48, v * 0.75, 1850, 0.02);
        break;
      case 'warmachine':
      case 'starlord':
      case 'rocket':
        this.playTone(185, 0.24, 'sine', v * 0.8, 690, 0);
        this.playNoiseBurst(1050, 'bandpass', 0.95, 0.58, v * 1.0, 2450, 0);
        break;
      case 'groot':
      case 'drax':
        this.playAsphaltSlam(0.95);
        this.playNoiseBurst(420, 'bandpass', 0.9, 0.4, v * 0.95, 1200, 0.03);
        break;
      case 'gamora':
      case 'wolverine':
      case 'deadpool':
        this.playNoiseBurst(1400, 'bandpass', 1.6, 0.26, v * 0.95, 2900, 0);
        this.playTone(290, 0.2, 'triangle', v * 0.7, 740, 0);
        break;
      case 'captainm':
      case 'shangchi':
        this.playTone(440, 0.26, 'sine', v * 0.7, 1174.66, 0);
        this.playNoiseBurst(1300, 'bandpass', 1.1, 0.52, v * 0.95, 2800, 0.02);
        break;
      case 'moonknight':
        this.playTone(392, 0.26, 'sine', v * 0.6, 659.25, 0);
        this.playNoiseBurst(820, 'bandpass', 1.1, 0.42, v * 0.8, 1900, 0.02);
        break;
      case 'silversurf':
        this.playTone(659.25, 0.36, 'sine', v * 0.75, 1318.5, 0);
        this.playNoiseBurst(1800, 'bandpass', 1.4, 0.55, v * 0.85, 3400, 0.02);
        break;
    }
  }
}

export const audioEngine = new RunnerDashAudioEngine();
