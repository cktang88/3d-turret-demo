import { terrainSampling } from './terrain-sampling.js';
import { createCrater } from './crater.js';
import { landingScrub } from './landing-scrub.js';
import { scrubBelt, stationSpacing, stationStart } from './range-corridor.js';
import { outposts } from './outposts.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const path = './valley/';
const smooth = T.MathUtils.smoothstep;
const lerp = T.MathUtils.lerp;
function heights(data) {
  // The real relief is rescaled and carved into a fictional range. The flat
  // center keeps the targets and the existing simulation's ground coincident.
  function sample(x, z) {
    const u = Math.abs(T.MathUtils.euclideanModulo(x + 1022, 2044) - 1022),
      v = Math.abs(T.MathUtils.euclideanModulo(z + 1022, 2044) - 1022);
    const i = Math.floor(u) + 1024 * Math.floor(v),
      t = u % 1;
    return lerp(lerp(data[i], data[i + 1], t), lerp(data[i + 1024], data[i + 1025], t), v % 1);
  }
  return (x, z) => {
    const r = Math.hypot(x, z - 5.5);
    const edge = Math.max(Math.abs(x) + Math.min(0, z) * 0.37, z, -z - 30400);
    const long = sample(475 + x / 57, 480 + z / 57);
    const med = sample(620 + x / 13, 397 + z / 13);
    const rock = sample(307 + x / 3.5, 430 + z / 3.5);
    const local = (sample(520 + x * 1.7, 370 + z * 1.7) - 1550) / 1250;
    const rolling = Math.sin(x * 0.11 + z * 0.035) * Math.cos(z * 0.085) * 0.6;
    const cut = smooth(edge, 340, 5500);
    const ridge = smooth(edge, 110, 740) * Math.exp(-Math.abs(edge - 1300) / 2000);
    const ribs = Math.abs(sample(237 + x / 3.1, 192 + z / 3.1) - 1720) * 0.026 * ridge;
    const shoulder = smooth(edge, 20, 260) * Math.exp(-Math.abs(edge - 500) / 1700);
    const talus = (Math.max(0, med - 1280) * 0.067 + Math.max(0, rock - 1700) * 0.028) * shoulder;
    const mass = 0.64 * (Math.max(0, long - 850) * 1.06 + (med - 1550) * 0.48 + (rock - 1700) * 0.066) * cut;
    const foothills = Math.max(0, rock - 1190) * 0.108 * smooth(edge, 160, 1800);
    const floor = (rolling + local) * smooth(r, 5, 65) * (1 - smooth(r, 160, 460));
    const distant = smooth(-z, 30500, 43000);
    const high = sample(120 + x / 19, 80 + z / 32);
    const horizon = distant * Math.max(0, 1800 + 1.5 * (long - 1600) + 1.3 * (high - 1600) + 0.36 * (med - 1600));
    const crags = (sample(716 + x * 0.48, 131 + z * 0.48) - 1550) * 0.026 * smooth(edge, 200, 1100);
    // Layered caprock over softer benches. The local bedding plane tilts
    // through the ridges, while erosion cuts narrow gullies into the slopes.
    const relief = Math.max(0, mass + foothills + ribs + talus + crags);
    const bedding = relief + (med - 1550) * 0.032 + 0.026 * x - 0.013 * z;
    const seam = T.MathUtils.euclideanModulo(bedding, 46);
    const bench = 20 * (smooth(seam, 16, 25) - seam / 46);
    const ravine = sample(214 + (x + 0.42 * z) / 1.75, 498 + z / 6);
    const cuts = 18 * Math.exp(-Math.abs(ravine - 1600) / 68);
    const erosion = smooth(relief, 5, 48) * (1 - smooth(edge, 1800, 5300)) * (bench - cuts);
    return (
      horizon +
      relief +
      erosion +
      floor +
      smooth(r, 3.1, 10) *
        (0.045 * Math.cos(x * 2.3) * Math.sin(z * 1.2) + 0.033 * Math.sin(x * 4 + z * 6)) *
        (1 - smooth(r, 19, 90))
    );
  };
}
function surface(height, [soil, normal, rough, stone, aerial]) {
  for (const t of [soil, normal, rough, stone, aerial]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
  }
  for (const t of [soil, stone, aerial]) t.colorSpace = T.SRGBColorSpace;
  // Nonuniform spacing keeps close gravel and the entire horizon connected
  // with no chunk seams. At the pivot the interval is about 14 cm.
  const n = 896,
    geometry = new T.PlaneGeometry(1, 1, n, n);
  geometry.rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  const axis = (t) => Math.sign(t) * (0.13 * Math.abs(t) + 54000 * Math.pow(Math.abs(t) / (n / 2), 4.4));
  const coords = Array.from({ length: n + 1 }, (_, i) => axis(i - n / 2));
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = coords[i],
        z = coords[j] + 5.5,
        k = j * (n + 1) + i;
      position.setXYZ(k, x, height(x, z), z);
      uv.setXY(k, x / 4, -z / 4);
    }
  // Sweep each east-west transect from the sun side. Project the running
  // horizon onto uneven grid cells, in meters, before splitting into tiles.
  const sunMask = new T.BufferAttribute(new Float32Array(position.count), 1);
  for (let j = 0; j <= n; j++) {
    let ridge = -Infinity;
    for (let i = n; i >= 0; i--) {
      const k = j * (n + 1) + i;
      const h = position.getY(k) - coords[i] * 0.3;
      ridge = Math.max(h, ridge);
      sunMask.setX(k, 1 - smooth(ridge - h, 0.25, 13));
    }
  }
  geometry.setAttribute('sunMask', sunMask);
  geometry.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    map: soil,
    roughnessMap: rough,
    normalMap: normal,
    normalScale: new T.Vector2(1.4, 1.4),
  });
  const footprint = { value: 2 };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { footprint, rockTex: { value: stone }, valleyTex: { value: aerial } });
    shader.vertexShader =
      'attribute float sunMask, scar; varying float soilDamage; varying vec3 coord; varying float slope, sunlit;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsoilDamage=scar; coord=position; slope=normal.y; sunlit=sunMask;',
      );
    shader.fragmentShader =
      terrainSampling +
      'varying float soilDamage; uniform float footprint; uniform sampler2D rockTex, valleyTex; varying vec3 coord; varying float slope, sunlit;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      float d=length(coord-cameraPosition);
      vec2 p=coord.xz;
      Patches gravelPatches=soilPatches(vMapUv);
      vec3 soilMean=vec3(.312,.182,.084);
      vec3 aerialMean=vec3(.208,.119,.056);
      vec3 stoneMean=vec3(.096,.074,.045);
      vec3 closeGround=terrainColor(map,gravelPatches,soilMean);
      // Continuous distortion follows the larger sediment features. Keep it
      // out of the survey coordinates so roads still meet physical structures.
      vec2 warp=texture2D(valleyTex,p/3977.).rg-aerialMean.rg;
      vec2 basinUV=p+warp*368.;
      vec3 broad=terrainColor(valleyTex,soilPatches(basinUV/1853.),aerialMean);
      vec3 mottling=terrainColor(valleyTex,soilPatches(mat2(.71,-.71,.71,.71)*p/358.),aerialMean);
      vec3 basin=(broad*.52+mottling*.3+texture2D(valleyTex,mat2(.81,.59,-.59,.81)*basinUV/891.).rgb*.18)*vec3(1.68,1.92,2.11);
      vec3 fine=terrainColor(map,soilPatches(p/41.),soilMean);
      vec3 earth=mix(closeGround,fine,smoothstep(10.,78.,d));
      earth=mix(earth,basin*(.65+fine.g*2.4),smoothstep(48.,495.,d));
      vec2 cliffUV=(p+vec2(.27,.73)*coord.y)/290.;
      vec3 stone=terrainColor(rockTex,soilPatches(cliffUV),stoneMean)*vec3(2.05,1.43,1.06);
      vec3 cutStone=terrainColor(rockTex,soilPatches(vec2(p.x+p.y*.42,coord.y)*.008),stoneMean);
      stone*=.41+cutStone.r*3.9;
      float cliff=1.-smoothstep(.49,.994,slope);
      float bed=coord.y+.026*p.x-.013*p.y+11.*broad.g;
      float layer=sin(.135*bed+cutStone.r*5.);
      float strata=.73+.24*layer+.12*sin(.72*bed+3.*mottling.g);
      // Dark mineral seams recede into shadow under the exposed ledges.
      stone*=mix(vec3(.49,.51,.57),vec3(1.09,.99,.87),smoothstep(-.8,.3,layer));
      float veins=texture2D(rockTex,(p+vec2(.5,.65)*coord.y+warp*63.)*.022).g;
      stone*=vec3(1.07,.88,.85)*(.39+veins*4.2);
      cliff=max(cliff,smoothstep(9.,57.,coord.y)*.84);
      float washes=smoothstep(.15,.39,mottling.r+broad.g*.4);
      earth*=mix(vec3(.62,.73,.81),vec3(1.28,1.16,.98),washes);
      diffuseColor.rgb=mix(earth,stone*strata,cliff*.88);
      diffuseColor.rgb*=.63+.8*terrainColor(valleyTex,soilPatches(p/8400.),aerialMean).r;
      // The compacted road bed, softer shoulders and twin ruts are sampled
      // in world space, remaining aligned across the entire flight.
      float road=abs(p.x+sin(.0027*p.y)*136.+sin(.00071*p.y)*300.+sin(.011*p.y)*18.-70.);
      float branch=abs(p.x+p.y*.65+sin(.005*p.y)*48.-33.);
      float crossRoad=abs(mod(p.y+sin(.001*p.x)*245.+2100.,3500.)-1750.);
      float access=p.x-.24*p.y+186.-52.*sin(p.y*.003);
      float along=mod(p.y+${stationStart}.+.5*${stationSpacing}.,${stationSpacing}.)-.5*${stationSpacing}.;
      float pad=max(abs(access+67.)-65.,abs(along)-40.);
      float link=abs(along+clamp(access,-2300.,0.)*.06+12.*sin(access*.006));
      float side=abs(mod(access+sin(p.y*.0017)*83.+950.,1900.)-950.);
      float width=min(min(min(road,branch),crossRoad),min(abs(access),min(side,link)));
      float border=clamp(fwidth(width),.75,16.);
      // Fade the basin tracks into scree before the steep escarpments.
      float grade=smoothstep(.966,.995,slope)*(1.-smoothstep(32.,110.,coord.y));
      float weight=(1.-smoothstep(5.-border,6.+border,width))*grade;
      float apron=1.-smoothstep(-4.,4.,pad+fine.r*6.);
      float gravel=(1.-smoothstep(6.,15.+border,width))*grade;
      // Subpixel scrub clusters blend into the distant soil. Avoid the
      // regular dot lattice and let the modeled plants take over nearby.
      float cover=smoothstep(.09,.19,mottling.g+.39*(broad.g-.12));
      float fleck=smoothstep(.16,.32,fine.g);
      diffuseColor.rgb*=1.-.42*cover*fleck*smoothstep(220.,680.,d);
      vec3 dust=vec3(.65,.51,.36)*(.79+fine.x);
      diffuseColor.rgb=mix(diffuseColor.rgb,dust,.34*gravel+.62*weight);
      diffuseColor.rgb=mix(diffuseColor.rgb,dust*.79,apron*.88);
      diffuseColor.rgb*=1.-.34*(1.-smoothstep(.2,.65+border,abs(width-1.3)))*weight;
      diffuseColor.rgb*=1.-.22*(1.-smoothstep(.4,1.5+border,abs(width-6.)))*gravel;
      vec3 shade=vec3(.245,.367,.60);
      float coverValue=terrainColor(valleyTex,soilPatches(mat2(.8,.6,-.6,.8)*p/5100.),aerialMean).r;
      float cloudShade=smoothstep(.055,.24,coverValue)*smoothstep(60.,650.,length(p));
      diffuseColor.rgb*=mix(shade,vec3(1.),sunlit)*(1.-.44*cloudShade);
      diffuseColor.rgb*=vec3(.86,.68,.54);
      diffuseColor.rgb*=.6+.4*smoothstep(.06,.8,slope);
      // Keep the existing gravel albedo and directional relief on both
      // sides of the cut. Loose material darkens in broken patches.
      float exposed=clamp(soilDamage,0.,1.);
      float rubble=max(0.,-soilDamage);
      float grit=clamp(closeGround.g*3.2+fine.r*.46,.0,1.);
      vec3 fresh=mix(vec3(.39,.31,.25),vec3(.76,.69,.57),grit);
      // A broken, pale horizon in deeper cuts. Keep the gravel detail.
      float carbonateBand=smoothstep(.19,.82,-coord.y+.16*sin(p.x*.037+p.y*.014)+.09*cos(p.y*.052)+.11*(grit-.5));
      diffuseColor.rgb*=mix(vec3(1.),mix(fresh,vec3(1.08,1.51,1.84),carbonateBand),exposed);
      diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.55,.46,.39),vec3(1.12,1.06,.93),grit),rubble);
      // Match the contact shadow to the chamfered foundation of each mount.
      vec2 padXZ=abs(coord.xz-vec2(0.,5.5));
      float margin=max(max(padXZ.x,padXZ.y)-footprint,(padXZ.x+padXZ.y-1.48*footprint)*.707);
      diffuseColor.rgb*=(.29+.71*smoothstep(.04,.39,margin))*(.71+.29*smoothstep(.04,1.15,margin));
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          T.ShaderChunk.normal_fragment_maps.replace(
            'texture2D( normalMap, vNormalMapUv ).xyz',
            'surfaceSample(normalMap,gravelPatches)',
          ),
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      float roughnessFactor=clamp(roughness*surfaceSample(roughnessMap,gravelPatches).g,.76,.99);
    `,
        );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `
      #ifdef USE_FOG
        // More dust collects on the basin floor. Preserve sidelight on high
        // ridgelines instead of fading an entire range to one fog color.
        float highland=smoothstep(100.,1850.,coord.y);
        // Integrate an exponential dust layer along the line of sight.
        float a=max(0.,cameraPosition.y)/1150.;
        float b=max(0.,coord.y)/1150.;
        float dustColumn=abs(a-b)<.001?exp(-a):(exp(-b)-exp(-a))/(a-b);
        float depth=fogDensity*length(coord-cameraPosition)*(.51+.61*dustColumn);
        float opacity=1.-exp(-depth);
        vec3 air=mix(fogColor*vec3(1.22,1.06,.91),fogColor*vec3(.67,.8,.99),highland);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,air,opacity*(.98-.22*highland));
      #endif
    `,
    );
  };
  const land = new T.Group();
  land.userData.footprint = footprint;
  land.userData.setLite = (lite) => {
    if (lite) mat.defines.FAST_SOIL = 1;
    else delete mat.defines.FAST_SOIL;
    mat.needsUpdate = true;
  };
  // Cull the terrain by tile without recomputing normals at the tile edges.
  const cells = 56;
  for (let y = 0; y < n; y += cells)
    for (let x = 0; x < n; x += cells) {
      const tile = new T.PlaneGeometry(1, 1, cells, cells);
      tile.setAttribute('sunMask', new T.BufferAttribute(new Float32Array((cells + 1) ** 2), 1));
      for (const name of ['position', 'normal', 'uv', 'sunMask']) {
        const attr = tile.attributes[name],
          src = geometry.attributes[name],
          stride = attr.itemSize;
        for (let j = 0; j <= cells; j++) {
          const start = ((y + j) * (n + 1) + x) * stride;
          attr.array.set(src.array.subarray(start, start + (cells + 1) * stride), j * (cells + 1) * stride);
        }
      }
      tile.setAttribute('scar', new T.BufferAttribute(new Float32Array((cells + 1) ** 2), 1));
      tile.computeBoundingSphere();
      const patch = new T.Mesh(tile, mat);
      patch.receiveShadow = true;
      land.add(patch);
    }
  geometry.dispose();
  return land;
}
function scatter(height, rock, plant) {
  let seed = 73537;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const group = new T.Group(),
    tmp = new T.Object3D(),
    tint = new T.Color();
  function instances(source, count, pose, shadow) {
    const mesh = new T.InstancedMesh(source.geometry, source.material, count);
    for (let i = 0; i < count; i++) {
      tmp.rotation.set(0, random() * 6.28, 0);
      pose(i);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      mesh.setColorAt(i, tint.setScalar(0.55 + random() * 0.56));
    }
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const polar = (radius) => {
    const a = random() * Math.PI * 2;
    const x = radius * Math.sin(a),
      z = radius * Math.cos(a) + 5.5;
    tmp.position.set(x, height(x, z), z);
  };
  const boulder = rock.children[0];
  boulder.geometry.center();
  boulder.geometry.computeBoundingSphere();
  boulder.material.color.setHex(0xd1b69a);
  instances(
    boulder,
    52,
    (i) => {
      const radius = 4 + random() ** 2 * 44;
      polar(radius);
      const scale = (0.16 + random() ** 2 * Math.min(2, radius * 0.068)) / boulder.geometry.boundingSphere.radius;
      tmp.scale.set(scale, scale * (0.63 + random() * 0.42), scale);
      tmp.rotation.z = random() * 0.6;
    },
    true,
  );
  for (const plantMesh of plant.children) {
    plantMesh.material.color.setHex(0xd9ae66);
    plantMesh.material.alphaTest = 0.48;
    plantMesh.material.transparent = false;
    instances(
      plantMesh,
      15,
      () => {
        polar(4.1 + random() ** 1.4 * 34);
        tmp.scale.setScalar(0.26 + random() * 0.72);
      },
      true,
    );
  }
  const chips = new T.IcosahedronGeometry(1, 0);
  const stone = new T.MeshStandardMaterial({ color: 0x907157, roughness: 1, flatShading: true });
  instances(
    { geometry: chips, material: stone },
    4400,
    () => {
      const r = 2.75 + random() ** 1.55 * 26;
      polar(r);
      const s = 0.014 + random() ** 4 * Math.min(0.21, 0.016 * r);
      tmp.rotation.x = random() * 0.43;
      tmp.scale.set(s, s * (0.3 + random() * 0.45), s * (0.5 + random()));
    },
    true,
  );
  // Individual curved dry stems arranged in clumps with dark roots.
  const verts = [],
    colors = [];
  for (let i = 0; i < 46; i++) {
    const a = random() * Math.PI * 2,
      x = Math.cos(a),
      z = Math.sin(a),
      r = random() * 0.18;
    const h = 0.13 + random() * 0.24,
      w = 0.003 + random() * 0.005;
    const green = 0.28 + random() * 0.26;
    // Two edges follow the bend. This keeps the silhouette narrow from
    // the side as well as from the front of the blade.
    function bladePoint(distance, rise, side, light) {
      verts.push(x * distance - z * w * side, h * rise, z * distance + x * w * side);
      colors.push(light * green * 1.65, light * green, light * 0.115);
    }
    const base = (side) => bladePoint(r, 0, side, 0.12);
    const bend = (side) => bladePoint(r + 0.039, 0.62, side * 0.65, 0.77);
    base(1);
    base(-1);
    bend(1);
    bend(1);
    base(-1);
    bend(-1);
    bend(1);
    bend(-1);
    bladePoint(r + 0.132, 1, 0, 1.1);
  }
  const grass = new T.BufferGeometry();
  grass.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  grass.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const straw = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  grass.computeVertexNormals();
  instances(
    { geometry: grass, material: straw },
    1000,
    () => {
      const cluster = Math.floor(random() * 67);
      const angle = cluster * 2.4;
      const r = 6 + (cluster % 16) * 2.35;
      const x = r * Math.cos(angle) + random() * 5 - 2.5,
        z = r * Math.sin(angle) + random() * 5 + 3;
      tmp.position.set(x, height(x, z), z);
      if (Math.hypot(x, z - 5.5) < 3.7) tmp.position.y = -5;
      tmp.scale.setScalar(0.25 + random() ** 2 * 1.12);
    },
    true,
  );
  return group;
}
export async function valley(scene) {
  const loader = new T.TextureLoader(),
    gl = new GLTFLoader();
  const [buffer, sky, clouds, boulder, plant, ...maps] = await Promise.all([
    new T.FileLoader().setResponseType('arraybuffer').loadAsync(path + 'canyon.i16'),
    new HDRLoader().loadAsync(path + 'table_mountain_2_puresky.hdr'),
    loader.loadAsync(path + 'kloppenheim_06_sky.jpg'),
    gl.loadAsync(path + 'namaqualand_boulder_04.gltf'),
    gl.loadAsync(path + 'shrub_02.gltf'),
    ...[
      'dry_ground_rocks-Diffuse',
      'dry_ground_rocks-nor_gl',
      'dry_ground_rocks-Rough',
      'quarry_wall-Diffuse',
      'dirt_aerial_02-Diffuse',
    ].map((k) => loader.loadAsync(path + k + '.jpg')),
  ]);
  const original = heights(new Int16Array(buffer));
  const land = surface(original, maps),
    craters = createCrater(land, original),
    height = craters.height,
    detail = scatter(height, boulder.scene, plant.scene);
  const belt = scrubBelt();
  const landing = landingScrub(height, belt, plant.scene, boulder.scene, original, craters.disturbed);
  land.add(outposts(height), landing.group);
  scene.add(land, detail);
  sky.mapping = T.EquirectangularReflectionMapping;
  // Clamp the tiny solar disc before convolution. Direct sunlight is provided
  // by the shadow-casting directional source.
  const pixels = sky.image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const luminance = T.DataUtils.fromHalfFloat(pixels[i + 1]);
    if (luminance > 8)
      for (let c = 0; c < 3; c++)
        pixels[i + c] = T.DataUtils.toHalfFloat((T.DataUtils.fromHalfFloat(pixels[i + c]) * 8) / luminance);
  }
  scene.environment = sky;
  clouds.colorSpace = T.SRGBColorSpace;
  clouds.wrapS = T.RepeatWrapping;
  const dome = new T.Mesh(
    new T.SphereGeometry(145000, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { skyMap: { value: clouds } },
      vertexShader: `
    varying vec3 dir;
    void main(){ dir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w; }
    `,
      fragmentShader: `
    varying vec3 dir;
    uniform sampler2D skyMap;
    void main(){
      vec3 d=normalize(dir);
      float elevation=asin(clamp(d.y,-1.,1.));
      float u=atan(d.z,d.x)*.15915494+.61;
      float v=1.-pow(1.-max(0.,elevation)/1.5708,3.15);
      // atan wraps at the meridian. Differentiate the direction instead
      // to avoid a bright mip seam when the flight camera crosses it.
      vec2 du=vec2(-d.z,d.x)*.15915494/max(dot(d.xz,d.xz),.0001);
      vec3 cloud=textureGrad(skyMap,vec2(u,v),vec2(dot(du,dFdx(d.xz)),dFdx(v)),vec2(dot(du,dFdy(d.xz)),dFdy(v))).rgb;
      vec3 col=pow(cloud,vec3(1.9,1.8,1.62))*vec3(1.68,1.31,1.12);
      float glare=max(dot(d,normalize(vec3(19.,4.,-4.))),0.);
      vec3 sun=vec3(1.,.66,.29)*(.42*pow(glare,18.)+2.6*pow(glare,96.));
      float fade=smoothstep(-.045,.14,d.y);
      gl_FragColor=vec4(mix(vec3(.44,.48,.58),col,fade)+sun,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  scene.add(dome);
  scene.backgroundIntensity = 1.1;
  scene.environmentIntensity = 0.66;
  scene.backgroundRotation.y = 1.1;
  scene.environmentRotation.y = -0.98;
  const haze = new T.FogExp2(0x9eacc1, 0.000109);
  scene.fog = haze;
  return { dome, haze, height, land, detail, landing, craters };
}
