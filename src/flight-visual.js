import * as T from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Share the surface finish across every round.
let wear, scoring;
function finish(ctx, w, h) {
  ctx.fillStyle = '#d1d1ce';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 24000; i++) {
    ctx.globalAlpha = Math.random() * (i < 2000 ? 0.07 : 0.38);
    ctx.fillStyle = Math.random() < 0.55 ? '#ffffff' : '#363531';
    ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * (i < 2000 ? 160 : 4), 1);
  }
  for (let i = 0; i < 470; i++) {
    ctx.globalAlpha = Math.random() * 0.34;
    ctx.fillStyle = i % 2 ? '#fff9eb' : '#423e38';
    ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 32, 1 + Math.random() * 9);
  }
  // Abrasion at the bearing surface, gas staining concentrated at the heel.
  ctx.globalAlpha = 1;
  const gradient = ctx.createLinearGradient(0, h * 0.58, 0, h);
  gradient.addColorStop(0, '#261f1700');
  gradient.addColorStop(0.48, '#32241955');
  gradient.addColorStop(1, '#181510ef');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * w,
      y = h * (0.35 + 0.65 * Math.random());
    ctx.fillStyle = i % 4 ? '#211811' : '#fff5dc';
    ctx.globalAlpha = Math.random() * 0.44;
    ctx.fillRect(x, y, 1 + Math.random() * 3, Math.random() ** 4 * 74 + 2);
  }
  ctx.globalAlpha = 0.79;
  for (let i = 0; i < 4; i++) {
    const x = 22 + i * 256;
    ctx.fillStyle = '#343029';
    ctx.font = 'bold 46px monospace';
    ctx.fillText('TL / 07', x, 430);
    ctx.font = 'bold 29px monospace';
    ctx.fillText('LOT  064-09', x, 470);
    for (let j = 0; j < 16; j++) ctx.fillRect(x + j * 12, 492, 3, j % 4 ? 6 : 14);
  }
}
export function createShell(mode) {
  wear ??= canvasTexture(1024, 768, finish);

  // Engraved driving band. Wrap an integer number of diagonal impressions.
  scoring ??= canvasTexture(1536, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b2a08a';
    ctx.fillRect(0, 0, w, h);
    ctx.transform(1, 0, 0.28, 1, 0, 0);
    for (let x = -48; x < w; x += 48) {
      ctx.fillStyle = '#554638';
      ctx.fillRect(x, 0, 19, h);
      ctx.fillStyle = '#ffebca';
      ctx.fillRect(x + 19, 0, 3, h);
      ctx.fillStyle = '#29211b';
      ctx.fillRect(x, 0, 3, h);
    }
    for (let i = 0; i < 6200; i++) {
      ctx.globalAlpha = Math.random() * 0.45;
      ctx.fillStyle = i % 2 ? '#231f1a' : '#eedabf';
      ctx.fillRect(Math.random() * (w + 48) - 48, Math.random() * h, 1, Math.random() * 55);
    }
  });
  const group = new T.Group();
  const standard = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness });
  const casing = standard(mode === 'burst' ? '#934326' : '#6b755f', 0.48, 0.51);
  casing.map = wear;
  casing.bumpMap = wear;
  casing.bumpScale = 0.009;
  const steel = standard('#59585a', 0.85, 0.29);
  const alloy = standard('#e89c5d', 0.68, 0.44);
  alloy.map = alloy.bumpMap = scoring;
  alloy.bumpScale = 0.022;
  const graphite = standard('#282828', 0.65, 0.41);
  const stripe = standard('#efb950', 0.27, 0.59);
  stripe.map = wear;
  // All profiles run from the recessed base toward the nose, along local -Z.
  function turn(material, profile) {
    const points = profile.map(([radius, y]) => new T.Vector2(radius, y));
    const geo = new T.LatheGeometry(points, 72);
    // Preserve the paint spacing across tight bevels and along the curved nose.
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setY(
        i,
        material === alloy ? (points[i % points.length].y + 2.22) / 0.55 : 0.5 + points[i % points.length].y / 6,
      );
    const obj = new T.Mesh(geo, material);
    obj.rotation.x = -Math.PI / 2;
    group.add(obj);
  }
  turn(casing, [
    [0.85, -2.88],
    [0.91, -2.86],
    [1.14, -2.22],
    [1.15, -2.15],
    [1.15, 0.62],
    [1.141, 0.83],
    [1.11, 1.09],
    [1.05, 1.34],
    [0.96, 1.59],
    [0.84, 1.84],
    [0.696, 2.08],
    [0.52, 2.33],
    [0.3, 2.57],
    [0, 2.85],
  ]);
  function ring(material, y, r, h, bevel = 0.018) {
    turn(material, [
      [r - bevel, y],
      [r, y + bevel],
      [r, y + h - bevel],
      [r - bevel, y + h],
    ]);
  }
  ring(graphite, -2.245, 1.178, 0.59);
  ring(alloy, -2.215, 1.206, 0.52);
  ring(stripe, 0.21, 1.158, 0.2, 0.008);
  ring(stripe, 0.45, 1.158, 0.05, 0.008);
  ring(steel, 0.64, 1.16, 0.076, 0.012);
  turn(steel, [
    [0.584, 2.251],
    [0.597, 2.27],
    [0.433, 2.51],
    [0.239, 2.795],
    [0.173, 2.909],
    [0.107, 2.977],
    [0, 3],
  ]);
  turn(graphite, [
    [0, -2.99],
    [0.465, -2.99],
    [0.49, -2.968],
    [0.54, -2.968],
    [0.561, -3],
    [0.81, -3],
    [0.892, -2.94],
    [0.946, -2.78],
    [0.953, -2.63],
    [0.936, -2.6],
  ]);
  turn(graphite, [
    [0.575, -3],
    [0.586, -3.01],
    [0.785, -3.01],
    [0.8, -3],
  ]);
  return group;
}

function marker() {
  const map = canvasTexture(384, 192, () => {});
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fog: false,
      sizeAttenuation: false,
    }),
  );
  sprite.center.set(0.5, 0.125);
  sprite.frustumCulled = false;
  sprite.renderOrder = 24;
  sprite.onBeforeRender = (renderer, scene, camera) => {
    const unit = 2 / (renderer.domElement.clientHeight * camera.projectionMatrix.elements[5]);
    const width = Math.min(122, renderer.domElement.clientWidth * 0.24);
    sprite.scale.set(width * unit, (width * unit) / 2, 1);
    sprite.updateMatrixWorld();
  };
  return sprite;
}

function label(sprite, point, text, accent) {
  sprite.position.copy(point);
  const map = sprite.material.map;
  const ctx = map.image.getContext('2d');
  ctx.clearRect(0, 0, 384, 192);
  ctx.font = 'bold 36px Arial';
  ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + 44;
  ctx.fillStyle = '#111820f2';
  ctx.beginPath();
  ctx.roundRect(192 - width / 2, 18, width, 72, 12);
  ctx.fill();
  ctx.fillRect(187, 89, 10, 80);
  ctx.fillStyle = '#fff';
  ctx.fillRect(190, 89, 4, 80);
  ctx.fillText(text, 192, 67);
  for (const [radius, color] of [
    [23, '#121820'],
    [17, '#fff'],
    [11, accent],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(192, 168, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  map.needsUpdate = true;
}

export function createTrace(scene) {
  // Engraved driving band. Wrap an integer number of diagonal impressions.
  scoring ??= canvasTexture(1536, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b2a08a';
    ctx.fillRect(0, 0, w, h);
    ctx.transform(1, 0, 0.28, 1, 0, 0);
    for (let x = -48; x < w; x += 48) {
      ctx.fillStyle = '#554638';
      ctx.fillRect(x, 0, 19, h);
      ctx.fillStyle = '#ffebca';
      ctx.fillRect(x + 19, 0, 3, h);
      ctx.fillStyle = '#29211b';
      ctx.fillRect(x, 0, 3, h);
    }
    for (let i = 0; i < 6200; i++) {
      ctx.globalAlpha = Math.random() * 0.45;
      ctx.fillStyle = i % 2 ? '#231f1a' : '#eedabf';
      ctx.fillRect(Math.random() * (w + 48) - 48, Math.random() * h, 1, Math.random() * 55);
    }
  });
  const group = new T.Group();
  scene.add(group);
  const pins = [marker(), marker(), marker()];
  group.add(...pins);
  // One dynamic segment buffer feeds all layers. Screen-space line widths keep
  // the entire flight legible from short arcs to multi-kilometre overviews.
  let capacity = 0,
    geometry,
    points = [],
    dirty = false;
  const layers = [];
  function stroke(color, width, opacity, additive) {
    const material = new LineMaterial({
      color,
      linewidth: width,
      transparent: true,
      opacity,
      fog: false,

      depthTest: false,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    });
    const line = new LineSegments2(undefined, material);
    line.frustumCulled = false;
    line.renderOrder = 20 + layers.length;

    group.add(line);
    layers.push(line);
  }
  stroke(0x171008, 6, 0.76, false);
  stroke(0xff580e, 12, 0.047, true);
  stroke(new T.Color(2.5, 0.29, 0.032), 4, 1, false);
  stroke(0xffedb0, 1.5, 1, false);

  function update(path) {
    points = path;
    dirty = true;
    const count = Math.max(0, points.length - 1);
    if (!count) return;
    if (count > capacity) {
      capacity = Math.max(128, 2 ** Math.ceil(Math.log2(count)));
      geometry?.dispose();
      geometry = new LineSegmentsGeometry().setPositions(new Float32Array(6 * capacity));
      for (const layer of layers) layer.geometry = geometry;
    }
    geometry.instanceCount = count;
    const { instanceStart } = geometry.attributes;
    const positions = instanceStart.data.array;

    for (let i = count - 1; i >= 0; i--) {
      points[i].toArray(positions, 6 * i);
      points[i + 1].toArray(positions, 6 * i + 3);
    }
    instanceStart.data.needsUpdate = true;
  }
  return {
    update,
    draw(mode) {
      const plot = mode === 'plot';
      group.visible = plot && points.length >= 2 && !!geometry;
      if (!group.visible) return;

      for (const pin of pins) pin.visible = plot && !pin.userData.hidden;
      if (plot && dirty) {
        const apex = points.reduce((a, p) => (p.y > a.y ? p : a));
        label(pins[0], points[0], 'LAUNCH', '#ffffff');
        label(pins[1], apex, 'APEX  ' + Math.round(apex.y) + ' m', '#ffc148');
        label(pins[2], points.at(-1), 'IMPACT', '#ff692c');
        pins[1].userData.hidden = apex === points[0] || apex === points.at(-1);
        pins[1].visible = !pins[1].userData.hidden;
        dirty = false;
      }
    },
    dispose() {
      scene.remove(group);
      geometry?.dispose();
      for (const layer of layers) layer.material.dispose();
      for (const pin of pins) {
        pin.material.map.dispose();
        pin.material.dispose();
      }
    },
  };
}
