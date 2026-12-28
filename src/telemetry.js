import { PHYS, effectiveRange, modeOf, windHeading, windSpeed } from './ballistics.js';
import './telemetry.css';

const km = (meters) => (meters / 1000).toFixed(1) + ' km';

// One scale for both axes, with the origin at the turret. The grid spacing
// changes with the maximum extent so the range arc stays in view.
function rangePlot(targets, selected, limit) {
  const extent = Math.max(limit, ...targets.map((t) => t.rangeM));
  const step = extent > 45000 ? 20000 : 10000;
  const scale = 111 / (Math.ceil(extent / step) * step);
  const grid = step * scale / 2;
  const rings = [];
  for (let m = step; m <= Math.ceil(extent / step) * step; m += step) {
    const r = m * scale;
    rings.push(`<circle r="${r}"/><text x="-90" y="${3-r}">${m / 1000} km</text>`);
  }
  const dots = targets.filter((t) => t.alive).map((t) => {
    const x = t.x * scale;
    const y = (t.z - 5.5) * scale;
    return t === selected
      ? `<path stroke="var(--orange)" d="M0 0L${x} ${y}"/>
         <path transform="translate(${x} ${y})" fill="#151813" stroke="var(--orange)" stroke-width="2" d="M0 -5L5 0 0 5 -5 0Z"/>`
      : `<circle cx="${x}" cy="${y}" r="2.7" fill="currentColor"/>`;
  });
  return `<svg viewBox="0 0 192 134" aria-hidden="true">
    <defs><pattern id="eng-grid" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse">
      <path d="M0 ${grid}V0H${grid}" fill="none" stroke="currentColor" stroke-opacity=".2"/>
    </pattern></defs>
    <g transform="translate(96 122)">
      <rect x="-96" y="-122" width="192" height="134" fill="url(#eng-grid)"/>
      <g fill="none" stroke="currentColor" stroke-opacity=".27">${rings.join('')}</g>
      <circle r="${limit * scale}" fill="currentColor" fill-opacity=".045" stroke="currentColor" stroke-dasharray="5 3"/>
      ${dots.join('')}
      <path d="M0 -5L5 4H-5Z" fill="currentColor"/>
    </g>
  </svg>`;
}

export function createTelemetry() {
  const panel = document.createElement('section');
  panel.id = 'engineering';
  panel.hidden = true;
  panel.innerHTML = `
    <button type="button" aria-controls="eng-data">
      <svg viewBox="0 0 20 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5"
        d="M0 9h5l2-6 4 11 3-8 2 3h4"/></svg>
      Engineering
    </button>
    <div id="eng-data"></div>`;
  document.getElementById('scene-wrap').append(panel);
  const button = panel.querySelector('button');
  const data = panel.querySelector('#eng-data');
  const compact = matchMedia('(max-width: 1120px), (max-height: 655px)');
  function expand(open) {
    data.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  expand(!compact.matches);
  compact.addEventListener('change', () => expand(!compact.matches));
  button.onclick = () => expand(data.hidden);

  let lastKey, rangeKey, limit;
  return function update(state, targets, mode, editing) {
    const b = state.build;
    const hide = mode !== 'aim' || editing || !b;
    if (panel.hidden !== hide) panel.hidden = hide;
    if (hide || data.hidden) return;

    const selected = targets[state.selected];
    const speed = windSpeed().toFixed(1);
    const heading = (Math.round(windHeading() * 180 / Math.PI) + 360) % 360;
    const buildKey = [state.caliber, state.barrel, state.mode, b.speedScale, b.sagRad, b.effectiveRangeM, speed, heading].join('/');
    const key = [buildKey, state.selected, ...targets.map((t) => +t.alive)].join('/');
    if (key === lastKey) return;
    lastKey = key;
    // The workshop derives its baseline range in focused mode.
    if (buildKey !== rangeKey) {
      limit = state.mode === 'focused' ? b.effectiveRangeM : effectiveRange(state.caliber, state.barrel, state.mode,b.speedScale);
      rangeKey = buildKey;
    }
    const sigma = Math.hypot(PHYS.SIGMA_ANG, b.sagRad);
    const dispersion = selected?.alive ? (selected.rangeM * sigma).toFixed(1) + ' m' : '—';
    const muzzle = Math.round(b.muzzleMs * modeOf(state.mode).velFrac);
    data.innerHTML = `
      ${rangePlot(targets, selected, limit)}
      <div class="eng-selected"><span>${selected?.alive ? selected.name : 'Range clear'}</span>
        <b>${selected?.alive ? km(selected.rangeM) : '—'}</b></div>
      <div class="eng-limit"><span>Max effective</span><b>${km(limit)}</b></div>
      <div title="Estimated baseline spread from angular dispersion and sag at selected range. Excludes movement and velocity variation.">
        <span>Est. spread <i>1σ</i></span><b>${dispersion}</b></div>
      <div><span>Muzzle</span><b>${muzzle} m/s</b></div>
      <div><span>Wind</span><b>${speed} m/s · ${heading}°</b></div>`;
  };
}
