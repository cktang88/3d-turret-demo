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

function plumeBatch(scene, noise, glow) {
  const capacity = 512;
  const geometry = new T.PlaneGeometry();
  const params = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('puff', params);
  const material = new T.ShaderMaterial({
    defines: glow ? { FLAME: 1 } : {},
    uniforms: { noiseTex: { value: noise } },
    transparent: true,
    depthWrite: false,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: `
      attribute vec4 puff;
      varying vec2 coord;
      varying vec3 tint;
      varying vec4 shape;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        coord=position.xy*2.;
        shape=puff;
        tint=instanceColor;
        vec4 mv=modelViewMatrix*instanceMatrix[3];
        mv.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D noiseTex;
      varying vec2 coord;
      varying vec3 tint;
      varying vec4 shape;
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
        #ifdef FLAME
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
  mesh.renderOrder = glow ? 6 : 5;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return {
    mesh,
    put(pos, w, h, p, age, opacity) {
      if (mesh.count >= capacity) return;
      const i = mesh.count++;
      mesh.setMatrixAt(i, matrix.makeScale(w, h, 1).setPosition(pos));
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
    fire = plumeBatch(scene, noise, true);
  const chips = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0x554332, roughness: 0.96 }),
    160,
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
    puffs.push({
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
  function dust(origin, scale) {
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48,
        r = rand(21, 43) * scale;
      puff(
        origin,
        new T.Vector3(Math.sin(a) * r, rand(0.5, 3) * scale, Math.cos(a) * r),
        rand(11, 18) * scale,
        rand(2.1, 4.2),
        rand(0, 0.12),
        0xb49372,
        0.56,
        { drag: 1.5, height: 0.57, rise: 0.52 * scale },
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
          rand(0.85, 2.4),
          rand(0.01, 0.1),
          0xa89983,
          0.4,
          { drag: 3, rise: 0.7 },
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
        rand(0.8, 2.5),
        rand(0.03, 0.17),
        0xba915e,
        Math.min(0.48, 0.28 * shock),
        { drag: 1.45, height: 0.48, rise: 0.34 },
      );
    }
  }
  function impact(origin, groundY = 0) {
    const ground = new T.Vector3(origin.x, groundY + 0.15, origin.z);
    const center = origin.clone();
    center.y = Math.max(groundY + 1.3, center.y);
    light.position.copy(center);
    light.position.y += 3;
    light.intensity = 100000;
    flashAge = 0;
    dust(ground, 1);
    // A brief central flash breaking into slower rolling pockets.
    for (let i = 0; i < 40; i++) {
      const a = rand(0, tau),
        r = rand(2, 26);
      const v = new T.Vector3(Math.cos(a) * r, rand(1, 29), Math.sin(a) * r);
      puff(center, v, rand(6, 14), rand(0.23, 0.88), rand(0, 0.09), 0xff7315, 0.76, {
        fire: rand(1.6, 4.8),
        drag: 2.4,
      });
      puff(center, v, rand(12, 27), rand(3.5, 6.1), rand(0.01, 0.3), i % 3 ? 0x594e44 : 0x85725c, 0.85, {
        drag: 1.82,
        rise: rand(2, 6),
      });
    }
    // Radial earth jets have staggered tips, leaving tapering trails.
    for (let i = 0; i < 15; i++) {
      const a = rand(0, tau),
        r = rand(14, 36);
      const v = new T.Vector3(r * Math.cos(a), rand(11, 46), r * Math.sin(a));
      for (let j = 1; j < 10; j++) {
        const f = j / 9;
        puff(
          ground,
          v.clone().multiplyScalar(f),
          10 - 7 * f,
          rand(1.5, 3.3) - f * 0.45,
          f * 0.08,
          0x735946,
          0.74,
          { drag: 1.16, rise: 1.2 },
        );
      }
    }
    // Air impacts leave a falling curtain of dirt and fragments around the target.
    for (let y = groundY + 6; y < center.y; y += 2) {
      const origin = new T.Vector3(center.x, y, center.z);
      puff(
        origin,
        new T.Vector3(rand(-7, 7), -rand(2, 10), rand(-7, 7)),
        rand(10, 19),
        rand(2, 3.8),
        (center.y - y) * 0.006,
        0x77624e,
        0.72,
      );
    }
    fragments.length = 0;
    for (let i = 0; i < chips.instanceMatrix.count; i++) {
      const a = rand(0, tau),
        r = rand(3, 26);
      fragments.push({
        origin: i % 3 ? ground : center,
        age: rand(-0.11, 0),
        v: new T.Vector3(r * Math.cos(a), rand(6, 35), r * Math.sin(a)),
        size: rand(0.035, 0.3),
        hot: Math.random() < 0.35 ? rand(0.25, 1.05) : 0,
      });
    }
  }
  function update(dt, wind) {
    flashAge += dt;
    light.intensity *= Math.exp(-dt * (flashAge < 0.14 ? 9 : 6));
    smoke.mesh.count = fire.mesh.count = chips.count = 0;
    for (let i = fragments.length - 1; i >= 0; i--) {
      const f = fragments[i],
        t = (f.age += dt);
      if (t < 0) continue;
      pos.copy(f.origin).addScaledVector(f.v, t);
      pos.y -= 10 * t * t;
      if (pos.y < 0) {
        fragments.splice(i, 1);
        continue;
      }
      if (t < f.hot) {
        const size = (f.size + 0.07) * 4;
        fire.put(pos, size, size, ember, t / f.hot, 1 - t / f.hot);
      }
      matrix
        .makeRotationX(t * 11 + i)
        .scale(posScale.set(f.size * 0.71, f.size, f.size * 1.54))
        .setPosition(pos);
      chips.setMatrixAt(chips.count++, matrix);
    }
    if (chips.count) chips.instanceMatrix.needsUpdate = true;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i],
        t = (p.age += dt);
      if (t < 0) continue;
      const age = t / p.life;
      if (age >= 1) {
        puffs.splice(i, 1);
        continue;
      }
      pos.copy(p.origin).addScaledVector(p.v, (1 - Math.exp(-p.drag * t)) / p.drag);
      pos.y += p.rise * t;
      pos.x += wind.x * t * age * 0.38;
      pos.z += wind.z * t * age * 0.38;
      const size = p.size * (0.22 + 0.78 * Math.sqrt(age) + 0.16 * (1 - Math.exp(-t * 7)));
      const fade = p.opacity * (1 - T.MathUtils.smoothstep(age, 0.23, 1));
      (p.glow ? fire : smoke).put(pos, size, size * p.height, p, age, fade);
    }
    fire.flush();
    smoke.flush();
  }
  const posScale = new T.Vector3();
  const ember = { tint: new T.Color(0xff8531), intensity: 9, seed: 0, spin: 1 };
  function clear() {
    puffs.length = fragments.length = chips.count = fire.mesh.count = smoke.mesh.count = 0;
    light.intensity = 0;
  }
  return { muzzle, impact, update, clear };
}
