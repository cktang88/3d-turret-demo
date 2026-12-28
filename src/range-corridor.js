import { specs } from './target-specs.js';
import * as T from 'three';

// The same centerline and station spacing are used by the ground shader.
export const serviceX = (z) => 0.24 * z - 186 + 52 * Math.sin(z * 0.003);
export const stationSpacing = 1180;
export const stationStart = 490;

// Sparse desert thorn trees. Two intersecting cards share an alpha-tested
// branch atlas. Variation in crown width, color and angle breaks up rows.
export function scrubBelt() {
  let seed = 38103;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  function fork(x, y, a, size, level) {
    const u = x + Math.sin(a) * size,
      v = y - Math.cos(a) * size;
    ctx.strokeStyle = '#554437';
    ctx.lineWidth = 0.85 + level * level * 0.39;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
    if (level > 0) {
      for (const sign of [-1, 1])
        fork(u, v, a * 0.78 + sign * (0.1 + random() * 0.86), size * (0.65 + 0.19 * random()), level - 1);
    }
    if (level <= 2)
      for (let i = 0; i < 19; i++) {
        const dy = random() * 48 - 24;
        ctx.fillStyle = dy > 7 ? '#535035' : random() < 0.48 ? '#898152' : '#a3965f';
        ctx.fillRect(u + random() * 72 - 36, v + dy, 2 + random() * 7, 1 + random() * 6);
      }
  }
  for (let j = -2; j <= 2; j++) fork(256, 384, j * 0.56, 66 + 22 * random(), 6);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const geometry = new T.PlaneGeometry(1.333, 1).translate(0, 0.5, 0);
  const material = new T.MeshLambertMaterial({ map, alphaTest: 0.38, side: T.DoubleSide });
  return new T.Mesh(geometry, material);
}

// Keep the service tracks, station pads and the gun's immediate surroundings
// clear. Match the winding tracks used by the terrain material.
export function openGround(x, z) {
  if (specs.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < t.radius ** 2)) return false;
  const access = x - serviceX(z);
  const along = z + stationStart - Math.round((z + stationStart) / stationSpacing) * stationSpacing;
  const cross = z + Math.sin(0.001 * x) * 245 + 350;
  const side = access + Math.sin(0.0017 * z) * 83;
  return (
    Math.hypot(x, z - 5.5) > 47 &&
    Math.abs(access) > 9 &&
    !(Math.abs(access + 67) < 66 && Math.abs(along) < 41) &&
    Math.abs(along + Math.max(-2300, Math.min(0, access)) * 0.06 + 12 * Math.sin(access * 0.006)) > 8 &&
    Math.abs(side - Math.round(side / 1900) * 1900) > 8 &&
    Math.abs(cross - Math.round(cross / 3500) * 3500) > 8 &&
    Math.abs(x + 0.65 * z + 48 * Math.sin(0.005 * z) - 33) > 9 &&
    Math.abs(x + Math.sin(0.0027 * z) * 136 + Math.sin(0.00071 * z) * 300 + Math.sin(0.011 * z) * 18 - 70) > 8
  );
}
