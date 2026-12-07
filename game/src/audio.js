// Every sound is synthesised with Web Audio: a crowd bed that swells when
// the ball crosses the line, the referee's whistle, boot on ball, post clang.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.excitement = 0;
  }

  // Browsers only allow audio after a gesture, so this runs on first input.
  wake() {
    if (this.ctx || this.muted) return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.startCrowdBed();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      if (this.muted) this.ctx.suspend();
      else this.ctx.resume();
    }
    return this.muted;
  }

  noiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  startCrowdBed() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(3);
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.55;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.018;
    source.connect(filter).connect(this.crowdGain).connect(this.ctx.destination);
    source.start();
  }

  // Crowd level follows the action: near a goal it rises, on a goal it roars.
  setExcitement(level) {
    this.excitement = Math.max(this.excitement * 0.985, level);
    if (this.crowdGain && this.ctx) {
      const target = 0.016 + this.excitement * 0.085;
      this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  burst({ freq = 800, type = 'bandpass', seconds = 0.4, gain = 0.2, sweepTo = null }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer(seconds);
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, now);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, now + seconds);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(amp).connect(this.ctx.destination);
    source.start(now);
    source.stop(now + seconds);
  }

  tone({ freq = 440, seconds = 0.2, gain = 0.08, type = 'sine', sweepTo = null, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (sweepTo) osc.frequency.exponentialRampToValueAtTime(sweepTo, now + seconds);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  kick(power = 0.5) {
    this.tone({ freq: 120 + power * 60, sweepTo: 55, seconds: 0.13, gain: 0.16 + power * 0.14, type: 'sine' });
    this.burst({ freq: 900, seconds: 0.05, gain: 0.05 + power * 0.05 });
  }

  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      this.tone({ freq: 2350, seconds: times > 1 ? 0.16 : 0.34, gain: 0.045, type: 'square', delay: i * 0.24 });
    }
  }

  postClang() {
    this.tone({ freq: 1240, seconds: 0.5, gain: 0.07, type: 'triangle' });
    this.tone({ freq: 1870, seconds: 0.34, gain: 0.04, type: 'triangle' });
    this.setExcitement(0.75);
  }

  goalRoar(forPlayer) {
    this.setExcitement(1);
    this.burst({ freq: 700, sweepTo: 1500, seconds: 1.6, gain: 0.32 });
    if (forPlayer) {
      [523, 659, 784, 1047].forEach((freq, i) => {
        this.tone({ freq, seconds: 0.32, gain: 0.06, type: 'triangle', delay: i * 0.11 });
      });
    }
  }

  saveGasp() {
    this.setExcitement(0.8);
    this.burst({ freq: 1100, sweepTo: 500, seconds: 0.55, gain: 0.16 });
  }

  tackleThud() {
    this.burst({ freq: 260, type: 'lowpass', seconds: 0.16, gain: 0.18 });
  }
}
