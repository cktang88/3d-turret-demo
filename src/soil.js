// A dry valley with iron-stained sand over paler carbonate-bearing layers.
// Colors are art-directed sRGB values, not literal Munsell conversions.
export function soilAt(x, z, depth) {
  const patch = Math.sin(x * 0.037 + z * 0.014) * 0.16 + Math.cos(z * 0.052) * 0.09;
  const carbonate = Math.max(0, Math.min(1, (depth - 0.19 + patch) * 1.6));
  const warm = patch > 0;
  return {
    carbonate,
    fines: warm ? 0xe3c293 : 0xddc8a7,
    sand: warm ? 0xc08d60 : 0xc69e72,
    loam: warm ? 0x98613e : 0x967553,
    chalk: 0xdcc7a5,
    gravel: warm ? 0x8e634a : 0x927961,
  };
}
