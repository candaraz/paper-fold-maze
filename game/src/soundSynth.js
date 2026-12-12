// Synthesised paper sounds: no audio files, everything is oscillators
// and filtered noise — soft paper rustles for steps, a crease snap for
// flips, a bright chime for birds, an arpeggio for the gold gate.

export function createSoundSynth() {
  return { ctx: null, muted: false };
}

function ensureContext(synth) {
  if (!synth.ctx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    synth.ctx = new AudioCtor();
  }
  if (synth.ctx.state === "suspended") synth.ctx.resume();
  return synth.ctx;
}

function tone(synth, freq, seconds, type, volume, delay = 0, slideTo = null) {
  if (synth.muted) return;
  const ctx = ensureContext(synth);
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

function rustle(synth, seconds, volume, delay = 0) {
  if (synth.muted) return;
  const ctx = ensureContext(synth);
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1800;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
}

export function playStepRustle(synth) {
  rustle(synth, 0.07, 0.05);
}

export function playWallBump(synth) {
  tone(synth, 110, 0.12, "triangle", 0.12, 0, 70);
  rustle(synth, 0.05, 0.04);
}

export function playFlipSnap(synth) {
  rustle(synth, 0.16, 0.14);
  tone(synth, 520, 0.14, "triangle", 0.08, 0.02, 880);
}

export function playFlipRefused(synth) {
  tone(synth, 220, 0.18, "sawtooth", 0.05, 0, 160);
}

export function playBirdChime(synth) {
  tone(synth, 880, 0.16, "sine", 0.12);
  tone(synth, 1318, 0.22, "sine", 0.12, 0.09);
}

export function playGateUnlocked(synth) {
  tone(synth, 659, 0.2, "sine", 0.12);
  tone(synth, 988, 0.3, "sine", 0.12, 0.12);
}

export function playWinArpeggio(synth) {
  [523, 659, 784, 1046, 1318].forEach((freq, i) => {
    tone(synth, freq, 0.34, "sine", 0.13, i * 0.11);
  });
  rustle(synth, 0.5, 0.05, 0.1);
}

export function playLoseFigure(synth) {
  [392, 330, 262, 196].forEach((freq, i) => {
    tone(synth, freq, 0.3, "triangle", 0.11, i * 0.16);
  });
}
