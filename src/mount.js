// Fictional game platforms. Keep visual and simulated changeovers together.
const mounts = [
  { name: 'Kestrel RWS', min: 0, drive: 1 },
  { name: 'Jackal IFV', min: 50, drive: 1 },
  { name: 'Goliath SP', min: 150, drive: 2 },
  { name: 'Atlas', min: 300, drive: 4.5, housingKg: 8400 },
];
export function mountFor(caliber) {
  return mounts.findLast((mount) => caliber >= mount.min);
}
export function turretName(caliber = 60) {
  return mountFor(caliber).name;
}
