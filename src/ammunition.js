// Fictional round classes share the two existing flight and service presets.
export const rounds = {
  focused: { name: 'AP', mode: 'focused', description: 'Armor-piercing · solid shot' },
  burst: { name: 'HE', mode: 'burst', description: 'High explosive · contact burst' },
  sabot: { name: 'SABOT', mode: 'focused', description: 'Fin-stabilized dart · narrow breach' },
  airburst: { name: 'AIRBURST', mode: 'burst', description: 'Overhead burst · no direct crater' },
};
export function surfaceStyle(style, target, normal, ammo, exit = false) {
  return {
    ...style,
    surface: true,
    normal,
    exit,
    material: target.mobile || target.kind === 'hangar' ? 'metal' : target.kind === 'depot' ? 'brick' : 'concrete',
    explosive: rounds[ammo].mode === 'burst',
    dart: ammo === 'sabot',
    through: exit || ammo === 'sabot',
  };
}
export function impactFraming(target) {
  return { tank: 0.144, carrier: 0.144, bunker: 0.24, depot: 0.39, tower: 0.43, hangar: 0.59 }[target.kind];
}
