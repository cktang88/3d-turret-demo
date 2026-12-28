export const presets = [
  { name: 'M242 · 25 mm', bore: 25, feed: 'belt', length: 3 },
  { name: 'Bofors L/60 · 40 mm', bore: 40, feed: 'clip', length: 2.4 },
  { name: 'Bofors · 57 mm', bore: 57, feed: 'auto', length: 4 },
  { name: 'Jackal · 60 mm', bore: 60, feed: 'semi', length: 4 },
  { name: 'OTO · 76 mm', bore: 76, feed: 'auto', length: 4.5 },
];
export function feedOptions(bore) {
  const options = { semi: 'Semi-auto' };
  if (bore < 50) options.belt = 'Belt · auto';
  if (bore === 40) options.clip = 'Clip · auto';
  if (bore >= 50 && bore <= 80) options.auto = 'Magazine · auto';
  return bore <= 80 ? options : { single: 'Single shot' };
}
export const automatic = (feed) => ['clip', 'auto', 'belt'].includes(feed);
export const capacity = (feed) => (feed === 'belt' ? 100 : feed === 'auto' ? 40 : feed === 'clip' ? 4 : 24);
export function stationWarning(s, lock, overload) {
  const b = s.build;
  if (s.paused) return ['Paused', 'Press P or Resume to continue.'];
  if (s.reload > 0) return ['Reloading', 'Press C for 60× reload and cooling.'];
  if (s.temp >= lock) return ['Barrel overheated', 'Fire locked. Press C or tap Barrel heat to cool faster.'];
  if (!s.rounds) return ['Feed empty', 'Press R or tap Reload.'];
  if (b.elevStalled && !s.manual)
    return ['Elevation overload', 'Auto aim blocked. Shorten the barrel or reduce bore.'];
  if (!s.manual && !s.aim && s.outKey)
    return ['Target out of range', 'Fire uses current aim. Use WASD or choose a closer target.'];
  if (b.recoilRatio < overload)
    return ['Recoil overload', 'Accuracy reduced. Try a lower charge or smaller bore.'];
  return null;
}
