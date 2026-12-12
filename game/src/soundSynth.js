// Sound synth: every effect is synthesized with WebAudio — paper swishes
// for flips, soft steps, a thud for dead ends, chirps for freed birds.
// No audio files, works offline, starts after the first interaction.
export function createSoundSynth() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (muted || !ensureContext()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function paperNoise(dur, gain = 0.16, filterFrom = 900, filterTo = 2600) {
    if (muted || !ensureContext()) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(filterFrom, t0);
    filter.frequency.exponentialRampToValueAtTime(filterTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t0);
  }

  return {
    unlockAudio: ensureContext,
    toggleMute() { muted = !muted; return muted; },
    isMuted: () => muted,
    step() { paperNoise(0.05, 0.045, 1400, 900); },
    bump() { tone(96, 0.13, 'sine', 0.16, 58); paperNoise(0.07, 0.07, 500, 300); },
    flipOpen() { paperNoise(0.22, 0.2, 700, 3200); tone(520, 0.14, 'triangle', 0.06, 780, 0.05); },
    flipClose() { paperNoise(0.2, 0.18, 3000, 650); tone(700, 0.12, 'triangle', 0.05, 430, 0.04); },
    flipRefused() { tone(196, 0.16, 'square', 0.05, 165); tone(165, 0.2, 'square', 0.05, 147, 0.12); },
    birdFreed() { tone(1180, 0.1, 'sine', 0.1, 1560); tone(1560, 0.14, 'sine', 0.09, 1970, 0.09); },
    gateUnlocked() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, null, i * 0.09)); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.11, null, i * 0.12)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.16)); },
  };
}
