import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Layer fine grain, paint chips, scratches and large patches of dust.
function finish() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  const rand = Math.random;
  ctx.fillStyle = '#dedede';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 65000; i++) {
    ctx.fillStyle = rand() < 0.5 ? '#fff' : '#201c16';
    ctx.globalAlpha = rand() * (i < 900 ? 0.032 : 0.38);
    const size = i < 900 ? rand() * 80 : rand() * 2;
    ctx.fillRect(rand() * 512, rand() * 512, size, i % 100 === 0 ? rand() * 24 : size);
  }
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
const map = finish();
function coat(color, metalness = 0.46, roughness = 0.56) {
  return new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    map,
    bumpMap: map,
    bumpScale: 0.003,
    roughnessMap: map,
  });
}
const tan = coat('#b39b74'),
  sand = coat('#dfc294'),
  graphite = coat('#353637', 0.76),
  iron = coat('#686665', 0.75),
  black = coat('#18191b'),
  amber = coat('#ff781e');
function part(parent, geo, material, x, y, z) {
  const obj = new T.Mesh(geo, material);
  obj.position.set(x, y, z);
  obj.castShadow = obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}
function block(g, m, x, y, z, w, h, d, r = 0.025) {
  return part(g, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
}
function disc(g, m, x, y, z, r, h, n = 64) {
  return part(g, new T.CylinderGeometry(r, r, h, n), m, x, y, z);
}
function bolts(g, y, r, n, size = 0.047) {
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n;
    disc(g, iron, r * Math.cos(a), y, r * Math.sin(a), size, 0.06, 6);
  }
}
// Batch rigid components by finish, keeping the moving assemblies independent.
function batch(group) {
  const sets = new Map();
  for (const child of [...group.children]) {
    if (!child.isMesh) continue;
    child.updateMatrix();
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    geo.applyMatrix4(child.matrix);
    if (!sets.has(child.material)) sets.set(child.material, []);
    sets.get(child.material).push(geo);
    group.remove(child);
    child.geometry.dispose();
  }
  for (const [mat, parts] of sets) part(group, mergeGeometries(parts), mat, 0, 0, 0);
}
export function armor(base, head) {
  for (const [y, r, h, m] of [
    [0.09, 2.65, 0.18, graphite],
    [0.23, 2.44, 0.15, tan],
    [0.34, 2.28, 0.09, black],
    [0.41, 2.21, 0.06, iron],
    [0.52, 2.12, 0.16, graphite],
    [0.62, 2.04, 0.055, sand],
  ]) {
    disc(base, m, 0, y, 0, r, h, 96);
  }
  bolts(base, 0.19, 2.54, 48, 0.055);
  bolts(base, 0.31, 2.36, 40);
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    block(
      base,
      i % 6 ? graphite : amber,
      2.16 * Math.sin(a),
      0.52,
      2.16 * Math.cos(a),
      0.17,
      0.13,
      0.11,
      0.008,
    ).rotation.y = a;
  }
  disc(head, graphite, 0, 0.13, 0, 1.98, 0.3);
  disc(head, tan, 0, 0.31, 0, 1.9, 0.16);
  bolts(head, 0.4, 1.79, 32);
  block(head, graphite, 0, 0.84, 0.27, 2.95, 1, 2.4, 0.26);
  block(head, tan, 0, 1.08, 0.62, 2.81, 0.89, 1.96, 0.14);
  block(head, black, 0, 1.54, 0.6, 2.4, 0.055, 1.55);
  block(head, sand, 0, 1.59, 0.6, 2.43, 0.085, 1.58);
  block(head, graphite, 0, 1.03, 1.59, 1.38, 0.65, 0.13);
  for (let i = 0; i < 9; i++) block(head, iron, 0, 0.78 + i * 0.063, 1.665, 1.28, 0.028, 0.063, 0.006);
  disc(head, graphite, 0, 1.67, 0.58, 0.53, 0.1);
  disc(head, tan, 0, 1.73, 0.58, 0.46, 0.08);
  block(head, iron, 0, 1.81, 0.58, 0.35, 0.08, 0.07);
  for (const s of [-1, 1]) {
    const x = s * 1.43;
    block(head, graphite, x, 0.96, 0.2, 0.55, 1.1, 2.4, 0.12);
    block(head, tan, x, 1.08, 0.19, 0.64, 1.05, 2.28, 0.13);
    block(head, sand, x, 1.6, 0.2, 0.59, 0.06, 1.91);
    block(head, graphite, s * 1.76, 1, 0.55, 0.06, 0.68, 1.29);
    block(head, tan, s * 1.797, 1, 0.55, 0.036, 0.6, 1.21);
    for (const z of [0.04, 1.06])
      for (const y of [0.78, 1.22]) disc(head, iron, s * 1.82, y, z, 0.038, 0.04, 6).rotation.z = Math.PI / 2;
    for (const [offset, r, m] of [
      [1.76, 0.46, black],
      [1.81, 0.39, iron],
      [1.86, 0.31, tan],
      [1.9, 0.16, graphite],
    ])
      disc(head, m, s * offset, 1.05, -0.52, r, 0.09).rotation.z = Math.PI / 2;
    for (let i = 0; i < 8; i++) block(head, black, x, 1.642, 0.29 + i * 0.08, 0.4, 0.02, 0.037, 0.005);
    for (const z of [-0.58, 1.03]) block(head, iron, x, 1.68, z, 0.46, 0.07, 0.06);
    block(head, graphite, s * 0.99, 1.1, 1.59, 0.46, 0.47, 0.23);
    block(
      head,
      new T.MeshStandardMaterial({ color: 0x982808, emissive: 0xff3904, emissiveIntensity: 2 }),
      s * 0.99,
      1.18,
      1.71,
      0.3,
      0.066,
      0.02,
    );
    for (let i = 0; i < 3; i++) block(head, black, s * 0.99, 1 + i * 0.05, 1.71, 0.34, 0.024, 0.03);
    block(head, tan, s * 0.78, 1.08, -0.53, 0.58, 1.05, 1.62, 0.18);
    disc(head, graphite, s * 0.89, 1.74, 1.13, 0.105, 0.25);
    disc(head, iron, s * 0.89, 1.93, 1.13, 0.044, 0.2);
    const h = s > 0 ? 1.43 : 0.82;
    disc(head, black, s * 0.89, 2 + h / 2, 1.13, 0.012, h, 8);
    disc(head, black, s * 0.89, 2 + h, 1.13, 0.021, 0.065, 8);
  }
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 148px sans-serif';
  ctx.fillStyle = '#23201b';
  ctx.fillText('TL-01', 22, 150);
  const decal = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false });
  part(head, new T.PlaneGeometry(0.81, 0.31), decal, -1.822, 1, 0.55).rotation.y = -Math.PI / 2;
  batch(base);
  batch(head);
}
export function barrelDetail(group, length, profile) {
  const r = 0.125 + profile.r2 * 0.86;
  function band(z, w, radius, m) {
    disc(group, m, 0, 0, -z, radius, w, 40).rotation.x = Math.PI / 2;
  }
  band(0.42, 1.42, r * 2.45, graphite);
  band(0.61 + length / 2, length, r, iron);
  band(0.6 + length * 0.25, length * 0.5, r * 1.52, tan);
  for (let i = 0; i < 8; i++) band(0.77 + i * 0.077, 0.046, r * 2.58, black);
  for (const k of [0.22, 0.48, 0.56, 0.83]) band(0.6 + length * k, 0.115, r * (k < 0.5 ? 1.63 : 1.18), graphite);
  band(0.6 + length * 0.5, 0.065, r * 1.53, sand);
  band(0.56 + length, 0.41, r * 1.41, graphite);
  band(0.36 + length, 0.055, r * 1.43, iron);
  band(0.769 + length, 0.018, r * 1.04, black);
  batch(group);
}
