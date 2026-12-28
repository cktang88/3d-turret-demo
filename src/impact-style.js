// Artistic response curves for the particle renderer. The numbers control
// on-screen scale and timing only, independent of target scoring.
export function impactStyle(caliber, mode, vel, normal = { x: 0, y: 1, z: 0 }) {
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  const steep = Math.min(
    1,
    Math.max(0, -(vel.x * normal.x + vel.y * normal.y + vel.z * normal.z) / Math.max(0.001, speed)),
  );
  const burst = mode === 'burst';
  const rawSize = Math.max(0.16, (caliber / 125) ** 0.71 * (0.42 + 0.58 * Math.min(1.8, speed / 480)) ** 0.72);
  // Preserve differences between heavy shots without unbounded overdraw.
  const size = rawSize <= 1.35 ? rawSize : 1.35 + 1.2 * (1 - Math.exp(-(rawSize - 1.35) / 1.75));
  const scale = size * (burst ? 1.16 : 0.86);
  const width = 5.1 * scale * (0.7 + 0.44 * steep);
  const radius = width <= 9 ? width : 9 + 5 * (1 - Math.exp(-(width - 9) / 5));
  return {
    scale,
    radius,
    steep,
    angle: (Math.asin(steep) * 180) / Math.PI,
    depth: Math.min(3, size * (0.14 + 1.25 * steep) * (burst ? 0.62 : 1.14)),
    stretch: 1 + (1 - steep) ** 2 * (burst ? 0.72 : 1.67),
    drift: (1 - steep) * Math.min(1.25, speed / 450) * (burst ? 0.65 : 1),
    fire: burst ? 1.18 : 0.49,
    duration: 0.48 + 0.59 * Math.sqrt(scale),
    zoom: Math.max(0.28, scale ** 0.7),
  };
}
