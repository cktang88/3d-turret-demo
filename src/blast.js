import { soilAt } from './soil.js';
import * as T from 'three';

const rand = (a, b) => a + (b - a) * Math.random();
const tau = Math.PI * 2;
const clamp = T.MathUtils.clamp;

// Pre-filtered turbulence makes overlapping plumes cheaper than a noise march per pixel.
function turbulence() {
  const size = 256,
    field = new Float32Array(size * size);
  let amplitude = 0.43;
  for (let n = 4; n <= size; n *= 2) {
    const samples = Float32Array.from({ length: n * n }, () => Math.random());
    for (let y = 0; y < size; y++) {
      const v = (y * n) / size,
        j = Math.floor(v),
        row = j * n,
        next = ((j + 1) % n) * n;
      const fy = T.MathUtils.smoothstep(v - j, 0, 1);
      for (let x = 0; x < size; x++) {
        const u = (x * n) / size,
          i = Math.floor(u),
          right = (i + 1) % n;
        const fx = T.MathUtils.smoothstep(u - i, 0, 1);
        const a = samples[row + i] * (1 - fx) + samples[row + right] * fx;
        const b = samples[next + i] * (1 - fx) + samples[next + right] * fx;
        field[y * size + x] += amplitude * (a + (b - a) * fy);
      }
    }
    amplitude *= 0.59;
  }
  const data = Uint8Array.from(field, (v) => clamp((v - 0.5) * 360 + 128, 0, 255));
  const map = new T.DataTexture(data, size, size, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

function plumeBatch(scene, noise, glow, grit = false) {
  // Allow several overlapping impacts. Retiring clouds keep their slots
  // instead of vanishing when a new burst fills the batch.
  const capacity = glow ? 1024 : 3072;
  const geometry = new T.PlaneGeometry();
  const params = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('puff', params);
  const material = new T.ShaderMaterial({
    defines: glow ? { FLAME: 1 } : grit ? { GRIT: 1 } : {},
    uniforms: { noiseTex: { value: noise } },
    transparent: true,
    depthWrite: false,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: `
      attribute vec4 puff;
      varying vec2 coord;
      varying vec3 tint;
      varying vec4 shape;
      varying float groundFade;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        coord=position.xy*2.;
        shape=puff;
        tint=instanceColor;
        vec4 mv=modelViewMatrix*instanceMatrix[3];
        vec2 size=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        vec2 offset=position.xy*size;
        #ifdef GRIT
          vec2 ray=(mat3(viewMatrix)*instanceMatrix[2].xyz).xy;
          ray=length(ray)>.001?normalize(ray):vec2(0.,1.);
          offset=mat2(ray.y,-ray.x,ray)*offset;
        #endif
        // A local tangent-plane approximation softens contact without
        // sampling the depth buffer currently being written.
        groundFade=(instanceMatrix[3].y+dot(viewMatrix[1].xy,offset)-instanceMatrix[2].w)
          / max(.05,size.y*.145);
        shape.x*=smoothstep(.025,max(.08,size.x*.34),-mv.z);
        mv.xy+=offset;
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D noiseTex;
      varying vec2 coord;
      varying vec3 tint;
      varying vec4 shape;
      varying float groundFade;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        float radius=dot(coord,coord);
        if(radius>1.) discard;
        float spin=shape.y;
        vec2 uv=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*coord*.41+vec2(shape.z,shape.z*.23);
        float swirl=texture2D(noiseTex,uv*.8+vec2(0.,shape.w*.07)).r;
        uv+=.2*swirl+vec2(.03,-.1)*shape.w;
        float density=texture2D(noiseTex,uv).r;
        float body=1.-radius+(density-.54)*1.2+(swirl-.5)*.55;
        float alpha=smoothstep(.06,.82,body)*(1.-smoothstep(.62,1.,radius))*shape.x;
        alpha*=smoothstep(-.01,1.,groundFade);
        #ifdef GRIT
          float grain=texture2D(noiseTex,uv*8.+.15*swirl).r;
          // UV-locked breakup travels with the dirt, including during a camera orbit.
          vec3 hash=fract(vec3(floor(coord*vec2(52.,141.)),shape.z)*vec3(.1031,.1030,.0973));
          hash+=dot(hash,hash.yzx+33.33);
          float grit=fract((hash.x+hash.y)*hash.z);
          float streak=texture2D(noiseTex,coord*vec2(2.,.25)+shape.z).r;
          float mass=body+1.17*(grain-.5)+1.58*(grit-.5)+1.12*(streak-.5)-.5*coord.y;
          alpha*=smoothstep(.39,.75,mass);
          float light=clamp(.58+.29*coord.y+.43*grain+.40*grit-.32*body,.38,1.58);
          vec3 c=tint*light;
        #elif defined(FLAME)
          vec3 c=tint*mix(.18,1.2,smoothstep(.17,1.18,body));
          c.gb*=.08+body*body*.85;
          alpha*=1.-radius;
        #else
          float rim=texture2D(noiseTex,uv+vec2(.014,.022)).r;
          float light=clamp(.78+dot(coord,vec2(.24,.39))+(density-rim)*1.34,.28,1.72);
          vec3 c=tint*light;
        #endif
        gl_FragColor=vec4(c,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  const matrix = new T.Matrix4();
  const color = new T.Color();
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = glow ? 7 : grit ? 6 : 5;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return {
    mesh,
    put(pos, w, h, p, age, opacity) {
      if (mesh.count >= capacity) return;
      const i = mesh.count++;
      matrix.makeScale(w, h, 1).setPosition(pos);
      // Only the scale diagonal and translation are read by this shader.
      matrix.elements[11] = p.groundY ?? -1e6;
      if (grit) p.v.toArray(matrix.elements, 8);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.copy(p.tint).multiplyScalar(p.intensity));
      params.setXYZW(i, opacity, p.seed + age * p.spin, p.seed, age);
    },
    flush() {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      params.needsUpdate = mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
  };
}

export function createBlast(scene) {
  const noise = turbulence();
  const smoke = plumeBatch(scene, noise, false),
    earthFan = plumeBatch(scene, noise, false, true),
    fire = plumeBatch(scene, noise, true);
  const chips = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0x554332, roughness: 0.96 }),
    640,
  );
  chips.frustumCulled = false;
  chips.count = 0;
  const light = new T.PointLight(0xff9b43, 0, 110);
  scene.add(chips, light);
  const puffs = [],
    fragments = [],
    pos = new T.Vector3(),
    matrix = new T.Matrix4();
  let flashAge = 0;
  function puff(origin, v, size, life, delay, tint, opacity, opts = {}) {
    // Thin new layers during a sustained volley. Preserve existing particle
    // ages and never abruptly evict an older visible cloud.
    if (puffs.length > 1400 && Math.random() < (puffs.length - 1400) / 1400) return;
    puffs.push({
      groundY: opts.groundY ?? 0,
      grit: opts.grit,
      grow: opts.grow ?? 0.84,
      drift: opts.drift ?? 0.27,
      origin: origin.clone(),
      v,
      size,
      life,
      age: -delay,
      tint: new T.Color(tint),
      opacity,
      seed: rand(0, 40),
      spin: rand(-0.8, 0.8),
      drag: opts.drag ?? 1.8,
      rise: opts.rise ?? 0,
      height: opts.height ?? 1,
      intensity: opts.fire ?? 1,
      glow: !!opts.fire,
    });
  }
  function dust(origin, scale, tint = 0xb49372) {
    for (let i = 0; i < 48; i++) {
      const a = rand(0, tau),
        r = rand(6, 45) * scale;
      puff(
        origin,
        new T.Vector3(Math.sin(a) * r, rand(0.5, 3) * scale, Math.cos(a) * r),
        rand(9, 24) * scale,
        rand(4.8, 8.7),
        rand(0, 0.12),
        tint,
        rand(0.16, 0.38),
        {
          groundY: origin.y - 0.08,
          drag: 1.5,
          height: rand(0.32, 0.86),
          rise: rand(0.18, 0.81) * scale,
          drift: rand(0.12, 0.34),
        },
      );
    }
  }
  function muzzle(origin, dir, shock) {
    const side = new T.Vector3(-dir.z, 0, dir.x).normalize();
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 18; i++) {
        const v = side
          .clone()
          .multiplyScalar(sign * rand(6, 21))
          .addScaledVector(dir, rand(0, 4));
        v.y += rand(-2, 3);
        puff(origin, v, rand(0.8, 1.7), rand(0.09, 0.24), rand(0, 0.035), 0xffab50, 0.87, {
          fire: rand(3, 9),
          drag: 6,
        });
        puff(
          origin,
          v.clone().multiplyScalar(0.64),
          rand(1.6, 3.1),
          rand(3.4, 6.8),
          rand(0.01, 0.1),
          0xa89983,
          0.29,
          { drag: 3, rise: 0.53, grow: 1.34, drift: 0.19 },
        );
      }
    }
    dust(new T.Vector3(origin.x, 0.03, origin.z), 0.075 + 0.07 * shock);
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      puff(
        new T.Vector3(dx * 2.7, 0.09, 5.5 + dz * 2.7),
        new T.Vector3(dx * 4, 0.52, dz * 4),
        rand(1.2, 2.65),
        rand(2.3, 4.6),
        rand(0.03, 0.17),
        0xba915e,
        Math.min(0.48, 0.28 * shock),
        { drag: 1.45, height: 0.48, rise: 0.34 },
      );
    }
  }
  // A wall sheds mineral dust. A steel plate throws a short, directional
  // spray of hot flecks. Only explosive rounds get a sustained flame front.
  function surfaceHit(origin, groundY, velocity, style) {
    const metal = style.material === 'metal',
      brick = style.material === 'brick';
    const burst = style.explosive,
      through = style.through;
    const axis = style.normal?.clone() ?? velocity.clone().normalize().negate();
    if (!style.exit && axis.dot(velocity) > 0) axis.negate();
    const center = origin.clone().addScaledVector(axis, 0.12);
    const scale = Math.min(1.6, style.scale) * (burst ? 1 : through ? 0.62 : 0.76);
    const spread = Math.sqrt(scale);
    light.position.copy(center).addScaledVector(axis, 0.4);
    light.distance = scale * (burst ? 19 : 7);
    light.intensity = (burst ? 1700 : 360) * scale ** 2;
    flashAge = 0;
    const spray = (extent) =>
      new T.Vector3(rand(-1, 1), rand(-0.55, 1.1), rand(-1, 1))
        .addScaledVector(axis, rand(0.6, 1.4))
        .multiplyScalar(extent * spread);
    const dustColor = metal ? 0x746c60 : brick ? 0xbe8261 : 0xc2b4a0;
    const amount = Math.ceil((metal ? 11 : 21) * (burst ? 1.4 : 1) * (0.5 + scale * 0.55));
    for (let i = 0; i < amount; i++) {
      const size = rand(2, 6) * scale * (burst ? 1.32 : 1);
      puff(
        center,
        spray(rand(2, 8)),
        size,
        rand(2.3, 6.8),
        rand(0, 0.12),
        i % 4 ? dustColor : 0x938a7b,
        metal ? 0.23 : 0.47,
        { groundY, drag: 2.15, rise: metal ? 0.91 : 0.15, grow: 1.1, drift: 0.17 },
      );
      if (burst && i < 9)
        puff(center, spray(rand(3, 8)), rand(1.8, 4) * scale, rand(0.14, 0.39), rand(0, 0.04), 0xff872a, 0.62, {
          groundY,
          fire: rand(1, 2.7),
          drag: 2.5,
        });
    }
    for (let i = 0; i < 62 * spread && fragments.length < chips.instanceMatrix.count; i++) {
      const hot = Math.random() < (metal ? 0.73 : 0.075);
      fragments.push({
        origin: center,
        groundY,
        surface: true,
        age: rand(-0.05, 0),
        v: style.dart ? spray(rand(6, 19)).addScaledVector(axis, rand(6, 15)) : spray(rand(3, 17)),
        size: rand(0.015, 0.104) * scale * (hot ? 0.45 : 1.32),
        tint: metal ? alloy : brick ? brickChip : stoneChip,
        hot: hot ? (style.dart ? rand(0.16, 0.45) : rand(0.075, 0.33)) : 0,
      });
    }
  }
  function impact(origin, groundY, velocity, style) {
    if (style.surface) return surfaceHit(origin, groundY, velocity, style);
    const { scale, steep, drift, duration, fire: flame } = style;
    const axis = new T.Vector3(velocity.x, 0, velocity.z).normalize();
    const center = origin.clone();
    const ground = new T.Vector3(origin.x, groundY + 0.08, origin.z);

    const earth = !style.air && origin.y <= groundY + 0.05;
    center.y = Math.max(groundY + 0.67 * scale, origin.y);
    light.position.copy(center);
    light.position.y += scale * 2;
    light.distance = 115 * scale;
    light.intensity = 11500 * scale ** 2 * flame;
    flashAge = 0;
    const count = Math.min(1.32, 0.32 + 0.62 * scale);
    const bed = soilAt(origin.x, origin.z, style.depth);
    if (earth) dust(ground, scale * (0.58 + 0.42 * steep), bed.fines);
    const speed = Math.sqrt(scale);
    function jet(horizontal, vertical, carry) {
      const a = rand(0, tau);
      if (style.air)
        return new T.Vector3().randomDirection().multiplyScalar((horizontal + vertical) * 0.63 * speed);
      return new T.Vector3(horizontal * Math.cos(a), vertical, horizontal * Math.sin(a))
        .addScaledVector(axis, carry * drift)
        .multiplyScalar(speed);
    }
    for (let i = 0; i < 32 * count; i++) {
      const v = jet(rand(2, 21), rand(1, 21) * (1 + steep * 0.55), rand(4, 16));
      puff(
        center,
        v,
        rand(4, 10) * scale * flame,
        rand(0.12, 0.42) * duration * flame,
        rand(0, 0.07),
        0xff7315,
        0.76,
        {
          groundY,
          fire: rand(1.6, 4.8) * flame,
          drag: 2.4,
        },
      );
      puff(
        center,
        v,
        rand(10, 24) * scale,
        rand(7.8, 14.5) * duration,
        rand(0.01, 0.3),
        style.air ? 0x8b8883 : i % 5 ? bed.sand : 0x726559,
        0.47,
        {
          groundY,
          drag: 1.82,
          rise: rand(0.9, 5.1) * speed,
          grow: rand(0.7, 1.35),
          height: rand(0.73, 1.45),
          drift: rand(0.12, 0.44),
        },
      );
    }
    // Secondary wisps shed from the column as the hot core cools.
    for (let i = 0; i < 12 * count; i++) {
      puff(
        center,
        jet(rand(1, 8), rand(3, 10), rand(1, 8)),
        rand(9, 17) * scale,
        rand(10, 17) * duration,
        rand(0.4, 2.6),
        style.air ? 0xaaa6a2 : bed.fines,
        0.37,
        { groundY, drag: 1.36, rise: rand(1, 2.8) * speed, height: 1.43, drift: 0.32 },
      );
    }
    // Overlapping sections form outward arcs of earth. A slower base
    // feeds each fan as the leading edge breaks apart and falls away.
    if (earth) {
      const height = scale ** 0.7;
      const rays = Math.ceil(14 + 8 * count);
      for (let i = 0; i < rays; i++) {
        const a = (tau * (i + rand(-0.75, 0.75))) / rays;
        const inner = Math.random() < 0.26;
        const thickness = rand(0.45, 1.7);
        const shade =
          Math.random() < bed.carbonate * 0.23 ? bed.chalk : inner || Math.random() < 0.34 ? bed.loam : bed.sand;
        const spread = inner ? rand(3, 10) : rand(16, 31);
        const lift = (inner ? rand(42, 69) : rand(23, 54)) * (0.68 + 0.52 * steep);
        for (let j = 1; j <= 20; j++) {
          const t = (j + rand(-0.36, 0.36)) / 20;
          const out = spread * t;
          const scatter = 1 + 2.6 * t * t;
          const v = new T.Vector3(
            Math.cos(a) * out + rand(-scatter, scatter),
            lift * t * rand(0.92, 1.05),
            Math.sin(a) * out + rand(-scatter, scatter),
          )
            .addScaledVector(axis, drift * 23 * t)
            .multiplyScalar(height);
          // Fine entrained dust sheds off the dense core and hangs in the gaps.
          if (j === 11 || j === 16)
            puff(
              ground,
              v.clone().multiplyScalar(0.7),
              rand(9, 18) * height,
              rand(2, 4),
              rand(0.04, 0.28),
              bed.fines,
              rand(0.22, 0.44),
              { groundY, drag: 2.1, rise: 0.37, drift: 0.12 },
            );
          puff(
            ground,
            v,
            (10.5 - 7.3 * t) * height * thickness * rand(0.5, 1.4),
            3.5,
            0.04 + 0.23 * (1 - t),
            t > 0.68 && Math.random() < 0.2 ? bed.fines : shade,
            rand(0.32, 0.74),
            { groundY, grit: height, height: height * rand(6, 14) * (1 - 0.45 * t) },
          );
        }
      }
    }
    const amount = Math.min(chips.instanceMatrix.count - fragments.length, Math.ceil(102 * count));
    for (let i = 0; i < amount; i++) {
      fragments.push({
        origin: earth && i % 3 ? ground : center,
        surface: false,
        groundY,
        age: rand(-0.11, 0),
        v: jet(rand(3, 26), rand(6, 32) * (0.6 + steep), rand(12, 35)),
        size: rand(0.035, 0.3) * scale,
        hot: Math.random() < 0.35 * flame ? rand(0.25, 1.05) * duration : 0,
      });
    }
  }
  function update(dt, wind) {
    flashAge += dt;
    light.intensity *= Math.exp(-dt * (flashAge < 0.14 ? 9 : 6));
    earthFan.mesh.count = smoke.mesh.count = fire.mesh.count = chips.count = 0;
    for (let i = fragments.length - 1; i >= 0; i--) {
      const f = fragments[i],
        t = (f.age += dt);
      if (t < 0) continue;
      pos.copy(f.origin).addScaledVector(f.v, t);
      pos.y -= 4.905 * t * t;
      if (pos.y < f.groundY) {
        fragments.splice(i, 1);
        continue;
      }
      if (t < f.hot) {
        const size = f.surface ? 0.052 + f.size * 1.5 : (f.size + 0.025) * 2;
        const glow = 1 - t / f.hot;
        fire.put(pos, size, size, f.surface ? spark : ember, t / f.hot, glow);
        if (f.surface && glow > 0.25) {
          tail.copy(pos).addScaledVector(f.v, -0.007);
          tail.y += 0.069 * t;
          fire.put(tail, size * 0.64, size * 0.64, ember, t / f.hot, glow * 0.5);
        }
      }
      matrix
        .makeRotationX(t * 11 + f.v.x)
        .scale(posScale.set(f.size * 0.71, f.size, f.size * 1.54))
        .setPosition(pos);
      chips.setColorAt(chips.count, f.tint ?? soil);
      chips.setMatrixAt(chips.count++, matrix);
    }
    if (chips.count) chips.instanceColor.needsUpdate = chips.instanceMatrix.needsUpdate = true;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i],
        t = (p.age += dt);
      if (t < 0) continue;
      const age = t / p.life;
      if (age >= 1) {
        puffs.splice(i, 1);
        continue;
      }
      if (p.grit) {
        pos.copy(p.origin).addScaledVector(p.v, t);
        pos.y -= 19 * p.grit * t * t;
        if (pos.y < p.groundY - p.height) {
          puffs.splice(i, 1);
          continue;
        }
        const width = p.size * (0.42 + 0.67 * Math.sqrt(t));
        const opacity = p.opacity * (1 - T.MathUtils.smoothstep(t, 0.74, 3.25));
        earthFan.put(pos, width, p.height * Math.min(1.5, 0.42 + t), p, age, opacity);
        continue;
      }
      pos.copy(p.origin).addScaledVector(p.v, (1 - Math.exp(-p.drag * t)) / p.drag);
      pos.y += p.rise * t;
      const carry = p.drift * t * (1 - Math.exp(-t * 0.62));
      pos.x += wind.x * carry;
      pos.z += wind.z * carry;
      // Initial expansion is wall-clock based. Extending smoke life must
      // not slow the first burst or leave a frozen disk at the end.
      const size = p.size * (0.22 + 0.56 * (1 - Math.exp(-t * 3.9)) + p.grow * Math.sqrt(age) * 0.61);
      const fade =
        p.opacity *
        (p.glow ? 1 : T.MathUtils.smoothstep(t, 0, 0.11)) *
        (1 - T.MathUtils.smoothstep(age, p.glow ? 0.23 : 0.09, 1)) *
        (p.glow ? 1 : 1 - 0.61 * age);
      if (fade < 0.001) continue;
      (p.glow ? fire : smoke).put(pos, size, size * p.height, p, age, fade);
    }
    fire.flush();
    smoke.flush();
    earthFan.flush();
  }
  const tail = new T.Vector3(),
    alloy = new T.Color(2.2, 2.6, 3.0),
    brickChip = new T.Color(2.6, 1.45, 1.21),
    stoneChip = new T.Color(3.8, 4.2, 4.5),
    soil = new T.Color(1, 1, 1);
  const spark = { tint: new T.Color(0xffda85), intensity: 16, seed: 1, spin: 0.5 };
  const posScale = new T.Vector3();
  const ember = { tint: new T.Color(0xff8531), intensity: 9, seed: 0, spin: 1 };
  function clear() {
    puffs.length = earthFan.mesh.count = fragments.length = chips.count = fire.mesh.count = smoke.mesh.count = 0;
    light.intensity = 0;
  }
  function collapse(origin, scale, kind, early = false) {
    // The targets stand on level pads at y=0. Dust from a tearing seam
    // must be free to fall below the seam before reaching the pad.
    const groundY = early ? 0 : origin.y;
    const brick = kind === 'depot';
    const sheet = kind === 'hangar';
    const powder = brick ? 0xc99374 : sheet ? 0xb6a38c : 0xc9c0af;
    const chipTint = brick ? brickChip : sheet ? alloy : stoneChip;
    const count = early ? 3 : 8;
    const phase = rand(0, tau);
    for (let i = 0; i < count; i++) {
      const angle = phase + i * 2.4 + rand(-0.26, 0.26);
      // A fast low front rolls away from the foot of the wall. Behind
      // it, slower knots of fines rise and then drift with the wind.
      const front = !early && i % 3 !== 0;
      const speed = scale * (early ? rand(1, 5) : front ? rand(7, 15) : rand(2, 6));
      const lift = early ? rand(-4, 0.6) : front ? rand(1.5, 3) : rand(3.2, 6);
      const v = new T.Vector3(Math.sin(angle) * speed, lift * scale, Math.cos(angle) * speed);
      puff(
        origin,
        v,
        scale * (early ? rand(2.3, 5.1) : rand(4.7, 8.7)),
        early ? rand(2.1, 4.7) : front ? rand(3.4, 6.8) : rand(7, 11),
        early ? rand(0, 0.09) : front ? rand(0, 0.15) : rand(0.08, 0.45),
        front && i % 2 ? 0xc1a789 : powder,
        early ? 0.24 : front ? 0.48 : 0.32,
        {
          groundY,
          drag: early ? 1.7 : front ? 1.2 : 1.55,
          height: front ? rand(0.38, 0.61) : rand(0.81, 1.22),
          rise: early ? -0.38 : front ? 0.07 : 0.41,
          grow: front ? 1.6 : 1.17,
          drift: front ? 0.08 : 0.17,
        },
      );
    }
    // Reserve room in the shared fragment pool for follow-up impacts.
    const limit = chips.instanceMatrix.count - 128;
    for (let i = 0; i < (early ? 5 : 10) && fragments.length < limit; i++) {
      const a = rand(0, tau),
        speed = scale * rand(1.5, early ? 5 : 10);
      fragments.push({
        origin: origin.clone(),
        groundY,
        age: rand(-0.12, 0),
        v: new T.Vector3(Math.sin(a) * speed, early ? rand(-3, 1) : rand(2, 6) * scale, Math.cos(a) * speed),
        size: scale * rand(0.045, early ? 0.19 : 0.12),
        tint: chipTint,
        hot: 0,
      });
    }
  }
  return { muzzle, impact, update, clear, collapse };
}
