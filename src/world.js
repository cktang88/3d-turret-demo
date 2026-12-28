import * as T from 'three';
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  VignetteEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import {
  BatchedRenderer,
  ParticleSystem,
  ConstantValue,
  IntervalValue,
  ConstantColor,
  PointEmitter,
} from 'three.quarks';

function particles(scene) {
  const batch = new BatchedRenderer();
  scene.add(batch);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'white');
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(c);
  // Sunlit dust close to the emplacement. Move the whole field with the wind.
  const dust = new T.BufferGeometry();
  const points = new Float32Array(3 * 380);
  for (let i = 0; i < points.length; i += 3) {
    points[i] = Math.random() * 22 - 11;
    points[i + 1] = Math.random() ** 2 * 3.4;
    points[i + 2] = Math.random() * 16 - 4;
  }
  dust.setAttribute('position', new T.BufferAttribute(points, 3));
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({
      map,
      size: 0.047,
      transparent: true,
      opacity: 0.54,
      color: 0xffcf8d,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(motes);
  const flash = new T.PointLight(0xff9c39, 0, 10);
  scene.add(flash);
  function plume(fire) {
    const system = new ParticleSystem({
      duration: fire ? 0.08 : 0.24,
      looping: false,
      worldSpace: true,
      startLife: new IntervalValue(0.06, fire ? 0.16 : 1.15),
      startSpeed: new IntervalValue(0.7, fire ? 6 : 2),
      startSize: new IntervalValue(0.4, fire ? 1.4 : 2.1),
      startColor: new ConstantColor(
        fire ? new T.Vector4(4, 1.3, 0.2, 0.8) : new T.Vector4(0.54, 0.45, 0.34, 0.12),
      ),
      emissionOverTime: new ConstantValue(180),
      shape: new PointEmitter(),
      material: new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        blending: fire ? T.AdditiveBlending : T.NormalBlending,
      }),
    });
    scene.add(system.emitter);
    batch.addSystem(system);
    system.pause();
    return system;
  }
  const systems = [plume(true), plume(false)];
  return {
    shoot(pos) {
      flash.position.copy(pos);
      flash.intensity = 260;
      for (const system of systems) {
        system.emitter.position.copy(pos);
        system.restart();
      }
    },
    update(dt, wind) {
      flash.intensity *= Math.exp(-dt * 22);
      batch.update(dt);
      for (let i = 0; i < points.length; i += 3) {
        points[i] = T.MathUtils.euclideanModulo(points[i] + 11 + wind.x * dt * 0.08, 22) - 11;
        points[i + 2] = T.MathUtils.euclideanModulo(points[i + 2] + 4 + wind.z * dt * 0.08, 16) - 4;
      }
      dust.attributes.position.needsUpdate = true;
    },
  };
}

// Coarse elevation outside the playable valley for aerial cameras.
function terrain() {
  const geo = new T.PlaneGeometry(180000, 180000, 240, 240);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const hill = Math.max(0, Math.abs(x) - 11000, z - 3000, -z - 32000);
    const n = Math.random() * 0.38 + 0.31 * Math.sin(x * 0.0006 + z * 0.0004) + 0.31;
    pos.setY(i, -0.2 + Math.min(hill * 0.4, 3200) * n);
    colors.push(0.33 + n * 0.18, 0.19 + n * 0.13, 0.095 + n * 0.1);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const field = document.createElement('canvas');
  field.width = field.height = 1024;
  const ctx = field.getContext('2d');
  ctx.fillStyle = '#c4b6a4';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let size = 4; size <= 1024; size *= 2) {
    const layer = document.createElement('canvas');
    layer.width = layer.height = size;
    const noise = layer.getContext('2d');
    const pixels = noise.createImageData(size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = Math.random() * 170 + 85;
      pixels.data.set([v, v, v, 255], i);
    }
    noise.putImageData(pixels, 0, 0);
    ctx.globalAlpha = 0.25;
    ctx.drawImage(layer, 0, 0, 1024, 1024);
  }
  const soil = new T.CanvasTexture(field);
  soil.wrapS = soil.wrapT = T.RepeatWrapping;
  soil.repeat.set(36, 36);
  soil.anisotropy = 4;
  return new T.Mesh(geo, new T.MeshStandardMaterial({ map: soil, vertexColors: true, roughness: 1 }));
}

export async function world(renderer, scene, camera) {
  const bg = await new T.TextureLoader().loadAsync('/range.png');
  bg.colorSpace = T.SRGBColorSpace;
  const reflection = new T.WebGLCubeRenderTarget(128);
  reflection.fromEquirectangularTexture(renderer, bg);
  const env = reflection.texture;
  scene.add(new T.HemisphereLight(0xd8e8ff, 0xffdfbb, 0.68));
  scene.environment = env;
  scene.environmentIntensity = 0.62;
  scene.background = env;
  const land = terrain();
  scene.add(land);
  const cube = new T.WebGLCubeRenderTarget(32);
  const capture = new T.CubeCamera(0.1, 120000, cube);
  capture.position.set(-2.4, 2.2, 6.8);
  capture.update(renderer, scene);
  const probe = await LightProbeGenerator.fromCubeRenderTarget(renderer, cube);
  probe.intensity = 1.35;
  scene.add(probe);
  cube.dispose();

  const floor = new T.Mesh(new T.PlaneGeometry(45, 45), new T.ShadowMaterial({ opacity: 0.64 }));
  floor.receiveShadow = true;
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const sky = new T.Color('#afc6d5');
  const fog = new T.FogExp2('#cabaa2', 0.000044);
  const fx = particles(scene);
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const composer = new EffectComposer(renderer, { frameBufferType: hdr ? T.HalfFloatType : T.UnsignedByteType });
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  ao.setQualityMode('Low');
  Object.assign(ao.configuration, {
    aoRadius: 0.52,
    distanceFalloff: 0.9,
    intensity: 2.2,
    halfRes: true,
    gammaCorrection: false,
  });
  if (hdr) composer.addPass(ao);
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, intensity: 0.36 });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
  composer.addPass(new EffectPass(camera, bloom, tone, new VignetteEffect({ darkness: 0.38, offset: 0.24 })));
  composer.addPass(new EffectPass(camera, new SMAAEffect()));
  const mapColor = new T.Color('#17232c');
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  let lite = !!info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const quality = document.querySelector('#quality');
  quality.value = lite ? 'lite' : 'high';
  function configure() {
    lite = quality.value === 'lite';
    renderer.toneMapping = lite ? T.ACESFilmicToneMapping : T.NoToneMapping;
    renderer.setPixelRatio(lite ? Math.min(1, 1000 / innerWidth) : Math.min(devicePixelRatio, 1.5));
  }
  quality.onchange = configure;
  configure();
  return {
    fx,
    resize(w, h) {
      composer.setSize(w, h);
      bg.repeat.set(Math.min(1, w / h / 2.4), 1);
      bg.offset.x = (1 - bg.repeat.x) / 2;
    },
    draw(mode) {
      const map = mode === 'map';
      const close = mode === 'aim' && camera.position.length() < 50;
      land.visible = !close && !map;
      floor.visible = close;
      scene.background = close ? bg : map ? mapColor : sky;
      scene.fog = close || map ? null : fog;
      ao.enabled = close && hdr;
      if (lite) renderer.render(scene, camera);
      else composer.render();
    },
  };
}
