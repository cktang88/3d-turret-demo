import * as T from 'three';
import { shellProfile } from './shell-profile.js';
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
}

function paintRound(ctx, w, h, profile) {
  ctx.drawImage(wear.image, 0, 0);
  if (profile.airburst) {
    // Alternating registration marks are visible from the trailing camera.
    ctx.fillStyle = '#fdf7dc';
    ctx.fillRect(0, 558, w, 43);
    ctx.fillStyle = '#1b1914';
    for (let i = 0; i < 32; i++) ctx.fillRect(i * 32, 558, 16, i % 4 === 0 ? 43 : 25);
  }
  ctx.fillStyle = '#161914';
  ctx.globalAlpha = 0.92;
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(256 + i * 256, 482);
    ctx.rotate(-Math.PI / 2);
    ctx.font = 'bold 60px monospace';
    ctx.fillText(profile.stencil, 0, 4, 128);
    ctx.font = 'bold 32px monospace';
    ctx.fillText(profile.code, 0, 43, 126);
    for (let j = 0; j < 16; j++) ctx.fillRect(-62 + j * 8, 55, 3, j % 4 ? 6 : 14);
    ctx.restore();
  }
  ctx.globalAlpha = 0.46;
  ctx.fillStyle = '#393631';
  for (let i = 0; i < 1200; i++) ctx.fillRect(Math.random() * w, 400 + Math.random() * 112, Math.random() * 9, 1);
}
export function createShell(mode, caliber = 60) {
  const profile = shellProfile(mode, caliber);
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
  group.userData.aspect = profile.aspect;
  group.name = profile.code;
  const standard = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness });
  const body = standard(profile.paint, 0.43, 0.49);
  // The stamped surface is unique to this shot. Release it with its material.
  body.map = canvasTexture(1024, 768, (ctx, w, h) => paintRound(ctx, w, h, profile));
  body.addEventListener('dispose', () => body.map.dispose());
  body.bumpMap = wear;
  body.bumpScale = 0.009;
  const steel = standard('#59585a', 0.85, 0.29);
  const alloy = standard('#b6774b', 0.68, 0.44);
  alloy.map = alloy.bumpMap = scoring;
  alloy.bumpScale = 0.022;
  const graphite = standard('#282828', 0.65, 0.41);
  const stripe = standard(profile.airburst ? '#ffc633' : profile.burst ? '#e2ca91' : '#ce9a45', 0.27, 0.59);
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
        material === alloy
          ? (points[i % points.length].y - points[0].y) / (points.at(-1).y - points[0].y)
          : 0.5 + points[i % points.length].y / 6,
      );
    const obj = new T.Mesh(geo, material);
    obj.rotation.x = -Math.PI / 2;
    group.add(obj);
  }
  const { heel, shoulder, bands, bandHeight, burst } = profile;
  if (profile.dart) {
    // The flying dart has a bare shaft and swept vanes. Keep the fin span
    // inside the same camera envelope as the full-bore rounds.
    turn(body, [
      [0.3, -2.52],
      [0.34, -2.1],
      [0.34, shoulder],
      [0.316, shoulder + 0.21],
    ]);
    turn(steel, [
      [0.316, shoulder + 0.21],
      [0.254, 1.83],
      [0.068, 2.83],
      [0, 3],
    ]);
    turn(graphite, [
      [0, -2.96],
      [0.19, -2.96],
      [0.23, -3],
      [heel, -3],
      [heel + 0.024, -2.72],
      [0.3, -2.52],
    ]);
    turn(alloy, [
      [heel, -2.94],
      [heel + 0.03, -2.92],
      [heel + 0.03, -2.84],
      [heel, -2.81],
    ]);
    for (const y of [-1.62, shoulder - 0.13])
      turn(stripe, [
        [0.34, y],
        [0.35, y + 0.01],
        [0.35, y + 0.098],
        [0.34, y + 0.11],
      ]);
    const foil = new T.Shape();
    foil.moveTo(0.27, -2.82);
    foil.lineTo(1.13, -2.91);
    foil.lineTo(1.13, -2.62);
    foil.lineTo(0.44, -1.76);
    foil.lineTo(0.27, -1.68);
    foil.closePath();
    for (let i = 0; i < 5; i++) {
      const geo = new T.ExtrudeGeometry(foil, {
        depth: 0.038,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      geo
        .translate(0, 0, -0.019)
        .rotateX(-Math.PI / 2)
        .rotateZ((i * Math.PI * 2) / 5);
      const fin = new T.Mesh(geo, steel);
      fin.name = 'Swept vane';
      group.add(fin);
    }
    return group;
  }
  const neck = burst ? 0.42 : 0.29;
  const joint = burst ? 2.43 : 2.27;
  const curve = [
    [heel, -2.89],
    [heel + 0.01, -2.81],
    [1.145, -2.27],
    [1.15, -2.23],
    [1.15, shoulder],
  ];
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    curve.push([1.15 - (1.15 - neck) * Math.pow(t, burst ? 2.32 : 1.58), shoulder + t * (joint - shoulder)]);
  }
  turn(body, curve);
  // Flat, sooted rear face and recessed concentric machining marks.
  turn(graphite, [
    [0, -2.94],
    [heel * 0.51, -2.94],
    [heel * 0.55, -2.98],
    [heel * 0.88, -2.98],
    [heel * 0.91, -3],
    [heel * 0.95, -3],
    [heel, -2.955],
    [heel, -2.89],
  ]);
  turn(steel, [
    [heel * 0.63, -2.98],
    [heel * 0.64, -2.99],
    [heel * 0.69, -2.99],
    [heel * 0.7, -2.98],
  ]);
  turn(graphite, [
    [1.14, -2.255],
    [1.17, -2.232],
    [1.17, -2.2 + bandHeight],
    [1.145, -2.179 + bandHeight],
  ]);
  const bandStep = bandHeight / bands;
  for (let i = 0; i < bands; i++) {
    const bottom = -2.22 + i * bandStep;
    turn(alloy, [
      [1.165, bottom],
      [1.2, bottom + 0.012],
      [1.2, bottom + bandStep - 0.021],
      [1.165, bottom + bandStep - 0.009],
    ]);
  }
  function stripeAt(y, h) {
    turn(stripe, [
      [1.15, y],
      [1.155, y + 0.005],
      [1.155, y + h - 0.005],
      [1.15, y + h],
    ]);
  }
  stripeAt(shoulder - 0.22, burst ? 0.13 : 0.075);
  if (burst) stripeAt(shoulder - 0.31, 0.047);
  if (profile.bands === 3) stripeAt(shoulder - 0.52, 0.037);

  if (profile.airburst) {
    stripeAt(shoulder - 0.46, 0.092);
    turn(graphite, [
      [neck, joint],
      [0.456, 2.47],
      [0.456, 2.65],
      [0.411, 2.68],
    ]);
    turn(stripe, [
      [0.456, 2.52],
      [0.461, 2.53],
      [0.461, 2.61],
      [0.456, 2.62],
    ]);
    const ceramic = standard('#eee1c9', 0.11, 0.32);
    turn(ceramic, [
      [0.411, 2.68],
      [0.372, 2.81],
      [0.308, 2.91],
      [0.198, 2.986],
      [0.116, 3],
      [0, 3],
    ]);
  } else if (burst) {
    // Short, broad cap with a dark collar and flat insert.
    turn(graphite, [
      [neck, joint],
      [0.431, 2.46],
      [0.43, 2.55],
      [0.39, 2.59],
    ]);
    turn(steel, [
      [0.39, 2.59],
      [0.36, 2.75],
      [0.276, 2.932],
      [0.209, 2.984],
      [0.139, 2.984],
    ]);
    turn(graphite, [
      [0.139, 2.984],
      [0.127, 3],
      [0, 3],
    ]);
  } else {
    const point = profile.bands === 1 ? 0.04 : profile.bands === 2 ? 0.1 : 0.16;
    turn(steel, [
      [neck, joint],
      [neck - 0.007, 2.32],
      [point + 0.06, 2.76],
      [point, 2.947],
      [point * 0.65, 2.99],
      [0, 3],
    ]);
  }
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
