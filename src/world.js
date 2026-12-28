import { flightShutter } from './shutter.js';
import { valley } from './valley.js';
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
    shoot(pos, heavy) {
      flash.position.copy(pos);
      flash.intensity = heavy ? 52 : 260;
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

export async function world(renderer, scene, camera) {
  const { land, detail, height, dome, haze } = await valley(scene);
  scene.add(new T.HemisphereLight(0xc7dbff, 0xf6cdab, 1.34));
  detail.visible = false;
  // Capture only the near field for indirect lighting. The dense terrain
  // outside the pad does not have to be drawn six times during startup.
  const pad = new T.Mesh(new T.CircleGeometry(32, 32), new T.MeshLambertMaterial({ color: 0xaa7852 }));
  pad.rotation.x = -Math.PI / 2;
  scene.add(pad);
  land.visible = false;
  const cube = new T.WebGLCubeRenderTarget(32);
  const capture = new T.CubeCamera(0.1, 120000, cube);
  capture.position.set(-2.4, 2.2, 6.8);
  capture.update(renderer, scene);
  const probe = await LightProbeGenerator.fromCubeRenderTarget(renderer, cube);
  probe.intensity = 0.56;
  scene.add(probe);
  cube.dispose();
  scene.remove(pad);
  pad.geometry.dispose();
  pad.material.dispose();

  const fx = particles(scene);
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const composer = new EffectComposer(renderer, { frameBufferType: hdr ? T.HalfFloatType : T.UnsignedByteType });
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  ao.setQualityMode('Low');
  Object.assign(ao.configuration, {
    aoRadius: 0.52,
    distanceFalloff: 0.9,
    intensity: 1.36,
    halfRes: true,
    gammaCorrection: false,
  });
  if (hdr) composer.addPass(ao);
  const shutter = flightShutter(camera);
  composer.addPass(shutter.pass);
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, intensity: 0.36 });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  const finish = new EffectPass(camera, bloom, tone, new VignetteEffect({ darkness: 0.38, offset: 0.24 }));
  const aa = new EffectPass(camera, new SMAAEffect());
  const liteFinish = new EffectPass(camera, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
  composer.addPass(finish);
  composer.addPass(aa);
  composer.addPass(liteFinish);
  aa.renderToScreen = true;
  const mapColor = new T.Color('#17232c');
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  let lite = !!info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const quality = document.querySelector('#quality');
  quality.value = lite ? 'lite' : 'high';
  function configure() {
    lite = quality.value === 'lite';
    finish.enabled = aa.enabled = !lite;
    liteFinish.enabled = lite;
    renderer.toneMapping = lite ? T.ACESFilmicToneMapping : T.NoToneMapping;
    renderer.setPixelRatio(lite ? Math.min(1, 1000 / innerWidth) : Math.min(devicePixelRatio, 1.5));
  }
  quality.onchange = configure;
  configure();
  return {
    fx,
    height,
    resize(w, h) {
      composer.setSize(w, h);
    },
    draw(mode, impact, shot, paused, footprint) {
      land.userData.footprint.value = footprint;
      const flight = mode === 'follow' ? shot : null;
      const atMuzzle = flight?.slowExit && flight.screenAge < 1.8;
      shutter.update(lite || paused || atMuzzle ? null : flight?.vel, flight);
      const map = mode === 'map';
      const close = (mode === 'aim' || atMuzzle) && camera.position.length() < 50;
      land.visible = !map;
      detail.visible = close || mode === 'impact';
      if (mode === 'impact' && impact) {
        land.userData.impact.set(impact.x, impact.z);
        detail.position.set(impact.x, height(impact.x, impact.z), impact.z - 10);
        detail.scale.setScalar(1.25);
      } else {
        land.userData.impact.set(1e6, 1e6);
        detail.position.set(0, 0, 0);
        detail.scale.setScalar(1);
      }
      dome.visible = !map;
      scene.background = map ? mapColor : null;
      haze.density = mode === 'plot' ? 0.000025 : 0.00016;
      scene.fog = map ? null : haze;
      ao.enabled = close && hdr;
      if (lite && !flight) renderer.render(scene, camera);
      else composer.render();
    },
  };
}
