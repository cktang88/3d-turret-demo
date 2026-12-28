// Fictional game integrity, independent of model dimensions.
export const specs = [
  ['HANGAR', 'hangar', 'LIGHT', 10, 6500, -14, 5, 32, '#4ce1d2'],
  ['CARRIER', 'carrier', 'MEDIUM', 14, 1200, 14, 1.35, 6, '#ffbc75'],
  ['TANK', 'tank', 'HEAVY', 24, 2600, -16, 1.35, 7, '#75d8ff'],
  ['DEPOT', 'depot', 'LIGHT', 16, 10500, 5, 4, 22, '#ed91a8'],
  ['CONTROL TOWER', 'tower', 'MEDIUM', 21, 19000, -7, 11, 11, '#d2b6ff'],
  ['BUNKER', 'bunker', 'HEAVY', 32, 28500, 10, 2.2, 14, '#b2df8c'],
].map(([name, kind, tier, hp, rangeM, azDeg, aim, radius, color]) => {
  const az = (azDeg * Math.PI) / 180;
  return {
    name,
    kind,
    tier,
    hp,
    rangeM,
    az,
    aim,
    radius,
    color,
    x: Math.sin(az) * rangeM,
    z: 5.5 - Math.cos(az) * rangeM,
  };
});
export const grouping = (manual) => (manual ? 1 : 0.1);
