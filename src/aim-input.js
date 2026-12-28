// Advance on keydown even if keyup arrives before the next animation frame.
// After the tap window, integrate a smooth speed ramp independent of key repeat.
const degree = Math.PI / 180;
function travel(seconds) {
  const t = Math.max(0, seconds - 0.2);
  const u = Math.min(1, t / 0.85);
  return 0.85 * u ** 3 * (1 - 0.5 * u) + Math.max(0, t - 0.85);
}
export function adjustAim(state, key, elapsed, dt) {
  const yaw = key === 'KeyA' || key === 'KeyD';
  const limit = yaw ? state.driveYaw.omegaMax * 0.72 : state.driveElev.omegaMax * 0.64;
  const sign = key === 'KeyA' || key === 'KeyW' ? 1 : -1;
  const delta = sign * (dt === 0 ? degree : limit * (travel(elapsed + dt) - travel(elapsed)));
  if (yaw) state.manualYaw += delta;
  else state.manualPitch = Math.max(-0.05, Math.min(1.25, state.manualPitch + delta));
}
