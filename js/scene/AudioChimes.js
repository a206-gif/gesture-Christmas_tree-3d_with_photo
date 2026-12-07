/**
 * js/scene/AudioChimes.js
 * Procedural Web Audio API Winter Crystalline Celesta / Chimes synthesizer.
 * Zero external audio assets required; gracefully handles browser autoplay unlock.
 */

const WINTER_SCALE_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.00, // A5
  987.77, // B5
  1046.50, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
];

export class WinterChimesAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.enabled = false;
    this.timerId = null;
    this.stepIndex = 0;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return true;
  }

  _playChimeNote(freq, volume = 0.12, pan = 0) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    const oscMain = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    oscMain.type = 'sine';
    oscMain.frequency.setValueAtTime(freq, now);

    // Subtle crystalline overtone (2.0x + slight shimmer detune)
    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(freq * 2.002, now);

    const harmGain = this.ctx.createGain();
    harmGain.gain.setValueAtTime(0.18, now);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

    oscMain.connect(env);
    oscHarm.connect(harmGain);
    harmGain.connect(env);

    if (panner) {
      panner.pan.setValueAtTime(pan, now);
      env.connect(panner);
      panner.connect(this.masterGain);
    } else {
      env.connect(this.masterGain);
    }

    oscMain.start(now);
    oscHarm.start(now);
    oscMain.stop(now + 2.9);
    oscHarm.stop(now + 2.9);
  }

  _scheduleNext() {
    if (!this.enabled) return;
    const melodyPattern = [0, 3, 6, 4, 2, 7, 5, 8, 3, 6, 9, 4];
    const idx = melodyPattern[this.stepIndex % melodyPattern.length];
    const freq = WINTER_SCALE_HZ[idx];
    const pan = Math.sin(this.stepIndex * 1.15) * 0.45;
    this._playChimeNote(freq, 0.11, pan);

    // Occasional soft harmony sparkle
    if (this.stepIndex % 3 === 0) {
      const harmIdx = (idx + 2) % WINTER_SCALE_HZ.length;
      setTimeout(() => {
        if (this.enabled) this._playChimeNote(WINTER_SCALE_HZ[harmIdx], 0.055, -pan * 0.6);
      }, 190);
    }

    this.stepIndex++;
    const delayMs = 780 + (this.stepIndex % 4) * 240;
    this.timerId = window.setTimeout(() => this._scheduleNext(), delayMs);
  }

  toggle() {
    if (this.enabled) {
      this.stop();
    } else {
      this.start();
    }
    return this.enabled;
  }

  start() {
    if (!this._ensureContext()) return false;
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.85, now, 0.15);
    if (!this.timerId) {
      this._scheduleNext();
    }
    return true;
  }

  stop() {
    this.enabled = false;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.12);
    }
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
  }
}
