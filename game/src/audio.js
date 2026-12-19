// Sound: a tiny WebAudio synth. One clear job: an engine drone that
// follows the throttle and a wind rush that follows the speed — no audio
// files, everything is generated, so the game still loads with no network.

export function newAudio() {
  return {
    ctx: null,
    engine: null,
    engineGain: null,
    wind: null,
    windGain: null,
    muted: false,
    started: false,
  };
}

// Must be called from a user gesture the first time (browser policy).
export function startAudio(a) {
  if (a.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    a.ctx = new Ctx();
    // Engine: two detuned sawtooth oscillators through a lowpass.
    a.engine = a.ctx.createOscillator();
    a.engine.type = 'sawtooth';
    a.engine.frequency.value = 70;
    const engine2 = a.ctx.createOscillator();
    engine2.type = 'sawtooth';
    engine2.frequency.value = 71.5;
    const filter = a.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    a.engineGain = a.ctx.createGain();
    a.engineGain.gain.value = 0.0;
    a.engine.connect(filter);
    engine2.connect(filter);
    filter.connect(a.engineGain);
    a.engineGain.connect(a.ctx.destination);
    a.engine.start();
    engine2.start();
    a.engine2 = engine2;
    // Wind: looped noise buffer, bandpassed.
    const len = a.ctx.sampleRate * 2;
    const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = a.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const band = a.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 600;
    band.Q.value = 0.6;
    a.windGain = a.ctx.createGain();
    a.windGain.gain.value = 0.0;
    src.connect(band);
    band.connect(a.windGain);
    a.windGain.connect(a.ctx.destination);
    src.start();
    a.started = true;
  } catch (err) {
    // Sound is garnish: a failure here never stops the game.
    a.started = false;
  }
}

// Called every frame while flying; volumes follow throttle and speed.
export function updateAudio(a, throttle, speedKt) {
  if (!a.started || !a.ctx) return;
  const t = a.ctx.currentTime;
  const level = a.muted ? 0 : 1;
  a.engine.frequency.setTargetAtTime(55 + throttle * 75, t, 0.1);
  a.engine2.frequency.setTargetAtTime(56.5 + throttle * 76, t, 0.1);
  a.engineGain.gain.setTargetAtTime((0.03 + throttle * 0.05) * level, t, 0.2);
  a.windGain.gain.setTargetAtTime(Math.min(0.06, (speedKt / 210) * 0.06) * level, t, 0.2);
}

export function toggleMute(a) {
  a.muted = !a.muted;
  return a.muted;
}
