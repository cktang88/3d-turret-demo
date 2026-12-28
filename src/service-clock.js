// Compress only the time spent waiting on the mount. The flight, camera,
// input, barrel animation and physics keep their own clock.
export function stepService(state, dt) {
  const elapsed = dt * (state.fastService ? 60 : 1);
  const loading = state.reload > 0;
  state.cycle = Math.max(0, state.cycle - elapsed);
  state.temp = Math.max(0, state.temp - state.build.coolRate * elapsed);
  state.reload = Math.max(0, state.reload - elapsed);
  if (!state.temp && !state.cycle && !state.reload) state.fastService = false;
  return loading && state.reload === 0;
}
