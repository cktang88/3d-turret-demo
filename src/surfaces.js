import * as T from 'three';

// The packed maps store ambient occlusion, roughness and metalness in RGB.
const loader = new T.TextureLoader();
const surfaces = new Map();
function maps(name) {
  if (surfaces.has(name)) return surfaces.get(name);
  const load = (kind) => {
    const texture = loader.load('./surfaces/' + name + '-' + kind + '.jpg');
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  };
  const packed = load('arm'),
    map = load('Diffuse');
  map.colorSpace = T.SRGBColorSpace;
  const set = { map, normalMap: load('nor_gl'), aoMap: packed, roughnessMap: packed, metalnessMap: packed };
  surfaces.set(name, set);
  return set;
}

export function finish(color, metalness = 0.18, roughness = 0.76) {
  const kind = !metalness ? 'concrete' : metalness >= 0.5 ? 'steel' : 'coating';
  const material = new T.MeshStandardMaterial({
    ...maps(kind),
    color,
    metalness: kind === 'coating' ? 0.15 : metalness,
    roughness: Math.min(1, roughness * 1.3),
    normalScale: new T.Vector2().setScalar(kind === 'coating' ? 1.6 : 0.62),
    envMapIntensity: kind === 'steel' ? 1.6 : 1,
  });
  material.userData.finish = kind;
  material.customProgramCacheKey = () => kind;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 localPoint; varying vec3 panelNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPoint=position;panelNormal=normal;',
      );
    const gain =
      kind === 'coating' ? 'vec3(17.,11.9,24.)' : kind === 'steel' ? 'vec3(10.,13.,17.)' : 'vec3(6.,7.,8.)';
    shader.fragmentShader =
      'varying vec3 localPoint; varying vec3 panelNormal;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec3 grain = texture2D(map,vMapUv).rgb * ${gain};
      vec3 micro = texture2D(map, vMapUv * 4.21 + vec2(.3,.6)).rgb * ${gain};
      float dirt = clamp(.8 - localPoint.y*.7 + .28*(micro.g-1.),0.,1.);
      float surface = clamp(.62*grain.g + .38*micro.g,.32,1.68);
      diffuseColor.rgb *= clamp(grain*.74+micro*.26,.25,1.8);
      // Dry dust gathers on upward-facing shelves and along the skirt.
      float dust = (.13*dirt+.09*max(panelNormal.y,0.))*surface;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.256,.15),dust);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor + .12*dirt + .14*(1.-surface),.28,.97);
    `,
        );
  };
  return material;
}

// Project each rigid part in meters after its local transforms. Fittings
// keep the same grain size as the housing as the user changes the build.
export function panelUV(geo, kind) {
  const { position: p, normal: n, uv } = geo.attributes;
  const scale = kind === 'concrete' ? 0.43 : kind === 'steel' ? 0.72 : 0.84;
  for (let i = 0; i < p.count; i += 3) {
    const x = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2));
    const y = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2));
    const z = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
    const side = x > y && x > z,
      cap = y > x && y > z;
    for (let j = i; j < i + 3; j++) {
      uv.setXY(j, (side ? p.getZ(j) : p.getX(j)) * scale, (cap ? p.getZ(j) : p.getY(j)) * scale);
    }
  }
}
