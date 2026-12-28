import { $, icon } from './interface.js';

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
  const names = ['report', 'air', 'strike'];
  const data = names.map((n) =>
    fetch('/audio/' + n + '.mp3')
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
      bus.connect(ctx.destination);
      adjust();
      names.forEach((name, i) => {
        clips[name] = data[i].then((bytes) => bytes && ctx.decodeAudioData(bytes)).catch(() => null);
      });
    }
    if (!paused && ctx.state === 'suspended') ctx.resume();
  }
  for (const event of ['keydown', 'pointerdown']) window.addEventListener(event, unlock, { capture: true });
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
  }
  return {
    shot(caliber) {
      play('report', 0.98, Math.max(0.63, Math.min(1.45, (60 / caliber) ** 0.22)));
    },
    hit() {
      play('strike', 1.23);
    },
    camera(mode) {
      if (flight === (mode === 'follow')) return;
      flight = mode === 'follow';
      if (flight) play('air', 0.89);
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
      wind = null;
      flight = false;
      for (const src of playing) src.stop();
    },
  };
}
