// Generated sound only — no audio files. A WebAudio engine hum whose
// pitch follows the player's speed, countdown beeps, a thud for bumps
// and a short fanfare at the finish. Silent until the first gesture.

export function createAudio() {
  const audio = {
    ctx: null,
    engineOsc: null,
    engineGain: null,
    muted: false,
    /** Start the audio graph. Call from a user gesture. */
    ensure() {
      if (audio.ctx) {
        if (audio.ctx.state === 'suspended') audio.ctx.resume();
        return;
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 55;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        audio.ctx = ctx;
        audio.engineOsc = osc;
        audio.engineGain = gain;
      } catch {
        audio.ctx = null;
      }
    },
    /** Engine note follows speed: idle rumble to full-throttle buzz. */
    engine(speed, racing) {
      if (!audio.ctx || !audio.engineOsc) return;
      const target = audio.muted ? 0 : racing ? 0.05 + Math.min(0.09, Math.abs(speed) * 0.00028) : 0;
      audio.engineGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
      audio.engineOsc.frequency.setTargetAtTime(52 + Math.abs(speed) * 0.42, audio.ctx.currentTime, 0.08);
    },
    beep(high) {
      if (!audio.ctx || audio.muted) return;
      const ctx = audio.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = high ? 880 : 440;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (high ? 0.5 : 0.16));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.55);
    },
    thud() {
      if (!audio.ctx || audio.muted) return;
      const ctx = audio.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(130, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.12);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.16);
    },
    fanfare() {
      if (!audio.ctx || audio.muted) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => {
        const ctx = audio.ctx;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        const t0 = ctx.currentTime + i * 0.13;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.32);
      });
    },
  };
  return audio;
}
