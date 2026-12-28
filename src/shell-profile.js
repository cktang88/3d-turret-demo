// Stylized projectile silhouettes for the chase camera. These are visual
// dimensions only. The flight simulation never reads these profiles.
const families = [
  // minimum bore, name, length in diameters, heel radius, shoulder, copper bands, finish
  [0, 'Needle', 4.7, 0.72, 0.05, 1, '#817e70'],
  [35, 'Swift', 3.9, 0.91, 0.55, 1, '#606d65'],
  [90, 'Rook', 4.4, 0.82, 0.28, 2, '#51565a'],
  [150, 'Bison', 3.65, 1.06, 0.84, 2, '#757353'],
  [300, 'Titan', 3.2, 1.13, 1.08, 3, '#716456'],
];

export function shellProfile(mode, caliber = 60) {
  const [min, name, ratio, base, shoulder, bands, paint] = families.findLast(
    ([threshold]) => caliber >= threshold,
  );
  const burst = mode === 'burst';
  const aspect = ratio - (burst ? 0.52 : 0);
  return {
    name,
    aspect,
    burst,
    heel: burst ? Math.min(1.14, base + 0.09) : base,
    shoulder: shoulder + (burst ? 0.24 : 0),
    bands,
    bandHeight: 0.17 + 0.13 * bands + (min === 0 ? -0.13 : 0),
    paint: burst ? '#925d41' : paint,
    stencil: caliber + ' MM',
    code: name.toUpperCase() + (burst ? ' / B' : ' / F'),
  };
}
