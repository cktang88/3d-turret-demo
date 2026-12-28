import { motorMix, loadingSequence, consumeCue } from './mechanics.js';
import { $, icon } from './interface.js';

// A brief N-shaped pressure pulse with scattered, decaying reflections.
// This is a flyby heard from an imagined observer at the camera cut.
export function crackSamples(rate) {
  const samples = new Float32Array(Math.ceil(rate * 0.34));
  let seed = 3259;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const pulse = (time, width) => (time >= 0 && time < width ? 1 - (2 * time) / width : 0);
    samples[i] =
      0.53 * pulse(t, 0.0035) +
      0.27 * pulse(t - 0.013, 0.006) +
      0.14 * pulse(t - 0.051, 0.009) +
      (0.25 * noise + 0.15 * Math.sin(590 * t)) * Math.exp(-21 * t);
  }
  return samples;
}

export function createSound() {
  const volume = $('volume'),
    mute = $('mute');
  let ctx,
    bus,
    muted = false,
    wind,
    paused = false,
    flight = false;
  const clips = {},
    playing = new Set();
  const motors = new Map(),
    decoded = {};
  let loading;
  const names = ['report', 'air', 'strike', 'elevation', 'traverse', 'hoist', 'ram', 'breech', 'feed'];
  const data = names.map((n) =>
    fetch('./audio/' + n + (['report', 'air', 'strike'].includes(n) ? '.mp3' : '.wav'))
      .then((r) => r.arrayBuffer())
      .catch(() => null),
  );
  function adjust() {
    const gain = muted ? 0 : +volume.value / 100;
    if (bus) bus.gain.setTargetAtTime(gain, ctx.currentTime, 0.015);
    mute.innerHTML = icon(gain ? 'sound' : 'silent');
    mute.title = gain ? 'Mute sound' : 'Enable sound';
    mute.setAttribute('aria-label', mute.title);
    mute.setAttribute('aria-pressed', String(!gain));
    $('volume-value').textContent = volume.value + '%';
  }
  function unlock() {
    if (!window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      bus = ctx.createGain();
      // Catch stacked automatic shots while keeping the air rush audible.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 7;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.18;
      bus.connect(limiter).connect(ctx.destination);
      adjust();
      const samples = crackSamples(ctx.sampleRate);
      clips.crack = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      clips.crack.copyToChannel(samples, 0);
      names.forEach((name, i) => {
        clips[name] = data[i].then((bytes) => bytes && ctx.decodeAudioData(bytes)).catch(() => null);
        clips[name].then((buffer) => (decoded[name] = buffer));
      });
    }
    if (!paused && ctx.state === 'suspended') ctx.resume();
  }
  for (const event of ['keydown', 'pointerdown']) window.addEventListener(event, unlock, { capture: true });
  $('sound-test').onclick = async () => {
    const result = $('sound-check');
    if (paused) {
      result.textContent = 'Resume the range first';
      return;
    }
    if (muted || !+volume.value) {
      result.textContent = 'Muted · raise sound level';
      return;
    }
    unlock();
    if (!ctx) {
      result.textContent = 'Audio unavailable';
      return;
    }
    await ctx.resume().catch(() => {});
    result.textContent =
      ctx.state !== 'running'
        ? 'Audio blocked'
        : (await play('report', 1))
          ? 'Playing firing sound'
          : 'Sound failed to load';
  };
  mute.onclick = () => {
    muted = !muted;
    if (+volume.value === 0) {
      volume.value = '60';
      muted = false;
    }
    adjust();
  };
  volume.oninput = () => {
    muted = false;
    adjust();
  };
  adjust();
  let generation = 0;
  async function play(name, gain, rate = 1) {
    if (!ctx) return;
    const current = generation;
    const buffer = await clips[name];
    if (!buffer || generation !== current) return;
    const src = ctx.createBufferSource(),
      level = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    level.gain.value = gain;
    src.connect(level).connect(bus);
    if (name === 'air') {
      if (!flight || wind) return;
      src.loop = true;
      wind = { src, level };
      level.gain.value = 0;
      level.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.28);
    }
    playing.add(src);
    src.onended = () => {
      playing.delete(src);
      src.disconnect();
      level.disconnect();
    };
    src.start();
    return true;
  }
  function motor(name, mix) {
    if (!ctx || !decoded[name]) return;
    let node = motors.get(name);
    if (!mix) {
      if (node) {
        node.level.gain.setTargetAtTime(0, ctx.currentTime, 0.045);
        node.src.stop(ctx.currentTime + 0.21);
        motors.delete(name);
      }
      return;
    }
    if (!node) {
      const src = ctx.createBufferSource(),
        level = ctx.createGain();
      src.buffer = decoded[name];
      src.loop = true;
      src.playbackRate.value = mix.rate;
      level.gain.value = 0;
      src.connect(level).connect(bus);
      playing.add(src);
      src.onended = () => {
        playing.delete(src);
        src.disconnect();
        level.disconnect();
      };
      src.start();
      node = { src, level };
      motors.set(name, node);
    }
    node.level.gain.setTargetAtTime(mix.gain, ctx.currentTime, 0.035);
    node.src.playbackRate.setTargetAtTime(mix.rate, ctx.currentTime, 0.05);
  }
  return {
    load(kind, state) {
      loading = { kind, cues: loadingSequence(kind, state.caliber, state.feed, state[kind]) };
    },
    mechanics(state, yaw, pitch) {
      motor('traverse', motorMix(yaw, state.driveYaw.omegaMax, state.caliber));
      motor('elevation', motorMix(pitch, state.driveElev.omegaMax, state.caliber));
      if (!loading) return;
      const cue = consumeCue(loading.cues, state[loading.kind]);
      if (cue && (!state.fastService || !loading.cues.length)) play(cue.name, cue.gain, cue.rate);
      if (!loading.cues.length) loading = null;
    },
    shot(caliber) {
      play('report', 1.65, Math.max(0.63, Math.min(1.45, (60 / caliber) ** 0.22)));
    },
    hit(scale = 1, tracked = true) {
      play(
        'strike',
        (tracked ? 1.55 : 0.58) * Math.min(1.5, Math.sqrt(scale)),
        Math.max(0.64, Math.min(1.5, 1 / Math.sqrt(scale))),
      );
    },
    crack() {
      play('crack', 0.81);
    },
    camera(mode, mach = 0) {
      if (wind && flight && mode === 'follow') {
        const speed = Math.min(2, mach);
        wind.src.playbackRate.setTargetAtTime(0.68 + 0.27 * speed, ctx.currentTime, 0.07);
        wind.level.gain.setTargetAtTime(0.67 + 0.71 * speed, ctx.currentTime, 0.09);
      }
      if (flight === (mode === 'follow')) return;
      flight = mode === 'follow';
      if (flight) play('air', 0.67 + 0.71 * Math.min(2, mach));
      else if (wind) {
        wind.level.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        wind.src.stop(ctx.currentTime + 0.22);
        wind = null;
      }
    },
    pause(value) {
      paused = value;
      if (ctx) value ? ctx.suspend() : ctx.resume();
    },
    clear() {
      generation++;
      motors.clear();
      loading = null;
      wind = null;
      flight = false;
      for (const src of playing) src.stop();
    },
  };
}
