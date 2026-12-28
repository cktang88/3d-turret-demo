// The two axes run independently. Ignore servo chatter at the alignment gate.
export function motorMix(velocity, maxSpeed, caliber) {
  const speed = Math.abs(velocity);
  if (speed < 0.003) return null;
  const load = Math.sqrt(Math.min(1, speed / Math.max(0.01, maxSpeed)));
  const pitch = Math.max(0.68, Math.min(1.12, (60 / caliber) ** 0.17));
  return { gain: 0.21 + 0.55 * load, rate: pitch * (0.7 + 0.55 * load) };
}

// Cues use the same remaining-time clock as service, including 60x playback.
// A fast-forward crossing several stages plays only the last latch.
export function loadingSequence(kind, caliber, feed, duration) {
  const heavy = caliber > 80;
  const rate = Math.max(0.72, Math.min(1.22, (65 / caliber) ** 0.19));
  const cues = [];
  function add(progress, name, gain, speed = rate) {
    cues.push({ remaining: duration * (1 - progress), name, gain, rate: speed });
  }
  if (kind === 'cycle' && !heavy) {
    add(0.42, 'feed', 0.52, feed === 'belt' ? 1.65 : 1.28);
  } else if (heavy) {
    add(kind === 'cycle' ? 0.12 : 0, 'hoist', 1.25);
    if (duration > 3) add(0.55, 'ram', 1.4);
    add(1, 'breech', 1.05);
  } else {
    add(0, feed === 'belt' ? 'ram' : 'feed', 1, 0.84);
    if (duration > 1.6) add(0.46, feed === 'belt' ? 'hoist' : 'feed', 0.84, 1.15);
    add(1, 'feed', 1.12, rate);
  }
  return cues;
}
export function consumeCue(cues, remaining) {
  let cue;
  while (cues.length && remaining <= cues[0].remaining) cue = cues.shift();
  return cue;
}
