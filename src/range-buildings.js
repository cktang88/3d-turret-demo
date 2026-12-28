import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finish, panelUV } from './surfaces.js';

// Mortared bond in local metres. Fade fine joints before they become subpixel.
function masonry() {
  const material = finish(0xb76b4d, 0);
  const base = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'depot-brick';
  material.onBeforeCompile = (shader) => {
    base(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 bond=vec2(abs(panelNormal.x)>.5?localPoint.z:localPoint.x,localPoint.y)/vec2(.39,.17);
      vec2 footprint=fwidth(bond);
      bond.x+=.5*mod(floor(bond.y),2.);
      vec2 joint=abs(fract(bond)-.5);
      float mortar=smoothstep(.425,.49,max(joint.x,joint.y));
      float clay=fract(sin(dot(floor(bond),vec2(74.5,33.12)))*736.4);
      float detail=1.-smoothstep(.12,1.1,max(footprint.x,footprint.y));
      diffuseColor.rgb=mix(diffuseColor.rgb, mix(diffuseColor.rgb*(.65+.58*clay),vec3(.25,.19,.14),.68*mortar),detail);
    `,
    );
  };
  return material;
}

export function building(kind) {
  const group = new T.Group();
  group.name = kind;
  // Each bay carries its own panels and fittings. Keep geometry in the building
  // frame so surface grain, ray hits and later cuts share the same coordinates.
  const sections = new Map();
  const [span, roofY, ground, wide, deep] = {
    hangar: [6, 8.29, 0.6, 24, 15],
    depot: [5, 8.02, 1.05, 15, 9.5],
    tower: [5.85, 16, 0.84, 3.2, 3.2],
    bunker: [4.6, 3.8, 0.56, 8.1, 6.6],
  }[kind];
  function sectionAt(x, y, z, deck) {
    const role = y <= ground ? 'foundation' : y >= roofY || deck ? 'roof' : 'wall';
    const level = kind === 'tower' ? Math.floor(y / 3.2) : 0;
    const face =
      role === 'wall'
        ? Math.abs(x / wide) > Math.abs(z / deep)
          ? x > 0
            ? 'east'
            : 'west'
          : z > 0
            ? 'south'
            : 'north'
        : '';
    const ix = Math.floor(x / span),
      iz = Math.floor(z / span);
    const key =
      role === 'foundation'
        ? role
        : [
            role,
            level,
            face,
            face === 'east' || face === 'west' ? 0 : ix,
            face === 'north' || face === 'south' ? 0 : iz,
          ].join('/');
    if (!sections.has(key))
      sections.set(key, { role, face, level, batches: new Map(), bounds: new T.Box3(), meshes: [] });
    return sections.get(key);
  }
  const slab = finish(0xb8aa91, 0),
    weather = finish(0x887b68, 0);
  const iron = finish(0x635e56, 0.74),
    zinc = finish(0xa6a294, 0.63);
  const enamel = finish(0x777966),
    chalk = finish(0xe9dbb8),
    oxide = finish(0x9e4e30);
  const glass = new T.MeshStandardMaterial({
    color: 0x24353a,
    metalness: 0.46,
    roughness: 0.21,
    envMapIntensity: 1.4,
  });

  function put(m, geo, x, y, z, rz = 0, ry = 0) {
    geo.rotateZ(rz).rotateY(ry).translate(x, y, z);
    geo.computeBoundingBox();
    const spanY = geo.boundingBox.max.y - geo.boundingBox.min.y;
    const width = geo.boundingBox.max.x - geo.boundingBox.min.x;
    const section = sectionAt(x, y, z, spanY < 0.5 && (y > roofY - 0.45 || (kind === 'tower' && width > 5)));
    section.bounds.union(geo.boundingBox);
    const batches = section.batches;
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m).push(geo.index ? geo.toNonIndexed() : geo);
  }
  let blockId = 0;
  function box(m, x, y, z, w, h, d, rz = 0, ry = 0) {
    const nx = rz || ry || y <= ground ? 1 : Math.ceil(w / (span * 1.12));
    const nz = ry || y <= ground ? 1 : Math.ceil(d / (span * 1.12));
    const shaft = kind === 'tower' && m === slab && h > 12;
    const ny = shaft || (kind === 'tower' && h > 6) ? 5 : 1;
    if (m.userData.masonry || shaft) {
      // Closed volumes share the original bay boundaries. Stagger the joints
      // so neighbouring courses separate along different lines.
      const side = d > w;
      const rows = shaft ? 25 : 16;
      const width = side ? d / nz : w / nx;
      for (let bay = 0; bay < (side ? nz : nx); bay++) {
        for (let row = 0; row < rows; row++) {
          const cols = (shaft ? 7 : 5) + (row % 2);
          const boundary = (i) => (i === 0 || i === cols ? i : i + 0.22 * Math.sin(i * 89 + row * 39 + bay));
          for (let col = 0; col < cols; col++) {
            const a = boundary(col) / cols,
              b = boundary(col + 1) / cols;
            const offset = (bay + (a + b) / 2) * width - (side ? d : w) / 2;
            const length = width * (b - a) + 0.00002;
            const geo = new T.BoxGeometry(side ? w : length, h / rows, side ? length : d);
            geo.setAttribute(
              'block',
              new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(++blockId), 1),
            );
            put(m, geo, x + (side ? 0 : offset), y + h * ((row + 0.5) / rows - 0.5), z + (side ? offset : 0));
          }
        }
      }
      return;
    }
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++)
        for (let k = 0; k < ny; k++)
          put(
            m,
            new T.BoxGeometry(w / nx, h / ny, d / nz),
            x + w * ((i + 0.5) / nx - 0.5),
            y + h * ((k + 0.5) / ny - 0.5),
            z + d * ((j + 0.5) / nz - 0.5),
            rz,
            ry,
          );
  }
  const drum = (m, x, y, z, r, h, top = r, n = 16) => put(m, new T.CylinderGeometry(top, r, h, n), x, y, z);
  const both = [-1, 1];
  function vent(x, y, z, w, h) {
    box(iron, x, y, z, w, h, 0.14);
    for (let dy = -h / 2 + 0.12; dy < h / 2; dy += 0.16) box(zinc, x, y + dy, z + 0.09, w - 0.12, 0.063, 0.13);
    box(zinc, x, y + h / 2, z + 0.08, w + 0.15, 0.09, 0.36);
  }
  function door(x, z, base = 0) {
    box(iron, x, base + 1.26, z, 1.44, 2.52, 0.22);
    box(enamel, x, base + 1.2, z + 0.12, 1.23, 2.4, 0.08);
    box(iron, x + 0.4, base + 1, z + 0.21, 0.21, 0.08, 0.12);
    box(zinc, x, base + 2.57, z + 0.31, 1.74, 0.08, 0.9);
    for (const dy of [0.35, 1.97]) box(zinc, x - 0.61, base + dy, z + 0.18, 0.12, 0.22, 0.09);
  }
  function numeral(digits, x, y, z, s) {
    const strokes = [
      [0, 1, 1, 0],
      [-0.5, 0.5, 0, 1],
      [0.5, 0.5, 0, 1],
      [0, 0, 1, 0],
      [-0.5, -0.5, 0, 1],
      [0.5, -0.5, 0, 1],
      [0, -1, 1, 0],
    ];
    const forms = ['012456', '25', '02346', '02356', '1235', '01356', '013456', '025', '0123456', '012356'];
    for (let i = 0; i < digits.length; i++)
      for (const k of forms[digits[i]]) {
        const [u, v, w, h] = strokes[k];
        box(
          chalk,
          x + (u + (i - (digits.length - 1) / 2) * 1.6) * s,
          y + v * s,
          z,
          (w * 0.7 + 0.17) * s,
          (h * 0.7 + 0.17) * s,
          0.042,
        );
      }
  }
  function roofFan(x, y, z) {
    box(iron, x, y + 0.14, z, 2.75, 0.28, 2.75);
    box(zinc, x, y + 0.58, z, 2.48, 0.74, 2.48);
    drum(iron, x, y + 1, z, 1.07, 0.16, 1.07, 24);
    for (let k = -6; k <= 6; k++)
      box(zinc, x + k * 0.15, y + 1.1, z, 0.05, 0.06, 2 * Math.sqrt(1 - (k * 0.15) ** 2));
    vent(x, y + 0.56, z + 1.24, 2, 0.56);
  }
  function rails(y, w, d) {
    for (const sign of both) {
      for (const h of [0.49, 1.04]) {
        box(iron, 0, y + h, sign * d, w * 2, 0.058, 0.058);
        box(iron, sign * w, y + h, 0, 0.058, 0.058, d * 2);
      }
      for (let k = -4; k <= 4; k++) {
        box(iron, (w * k) / 4, y + 0.54, sign * d, 0.065, 1.08, 0.065);
        box(iron, sign * w, y + 0.54, (d * k) / 4, 0.065, 1.08, 0.065);
      }
    }
  }
  if (kind === 'hangar') {
    // Recessed jambs and roof trusses stay visible through a torn door.
    box(weather, 0, 0.02, 0, 47.9, 0.04, 29.8);
    for (let j = -4; j <= 4; j++) {
      const x = j * 4.7;
      for (const z of [-14.58, 14.58]) {
        box(iron, x, 4.1, z, 0.18, 8.2, 0.18);
        box(iron, x, 6.6, z, 4.7, 0.1, 0.13);
        box(iron, x, 3, z, 4.7, 0.1, 0.13);
        box(iron, x, 5, z, 5.69, 0.08, 0.09, 0.62);
      }
    }
    // Segmented shallow barrel vault. The end caps follow the same profile.
    const arc = (x) => 13 - 4.6 * (x / 24) ** 2;

    for (let i = -24; i < 24; i++) {
      const delta = arc(i + 1) - arc(i),
        angle = Math.atan(delta),
        len = Math.hypot(1, delta);
      const y = (arc(i + 1) + arc(i)) / 2;
      box(i % 5 === 0 ? enamel : zinc, i + 0.5, y, 0, len + 0.02, 0.19, 30.65, angle);
      box(iron, i, arc(i) + 0.11, 0, 0.048, 0.115, 30.62, angle);
      for (const z of [-15.31, -7.5, 0, 7.5, 15.31])
        box(iron, i + 0.5, y + 0.055, z, len + 0.04, 0.32, 0.18, angle);
    }
    for (const side of both) {
      for (let start = -24; start < 24; start += 6) {
        const cap = new T.Shape();
        cap.moveTo(-3, 0);
        for (let i = 0; i <= 6; i++) cap.lineTo(i - 3, arc(start + i) - 8.4);
        cap.lineTo(3, 0);
        cap.closePath();
        put(
          enamel,
          new T.ExtrudeGeometry(cap, { depth: 0.27, bevelEnabled: false }),
          start + 3,
          8.4,
          side * 14.84 - 0.135,
        );
      }
      box(enamel, 23.86 * side, 4.2, 0, 0.28, 8.4, 30);
      box(weather, 23.91 * side, 0.54, 0, 0.46, 1.08, 30);
      for (let j = -49; j <= 49; j++) box(zinc, 24 * side, 4.74, j * 0.3, 0.09, 7.36, 0.062);
      for (let j = -3; j <= 3; j++) {
        box(iron, side * 24.1, 6.78, j * 4, 0.19, 1.55, 3.7);
        for (let p = -2; p <= 2; p++) box(glass, side * 24.22, 6.78, j * 4 + p * 0.7, 0.08, 1.29, 0.62);
      }
      box(zinc, side * 21.5, 4.2, 14.86, 5, 8.4, 0.28);
      door(21.5 * side, 15);
      vent(21.5 * side, 6.8, 15, 3, 1.46);
      box(iron, side * 24.12, 8.36, 0, 0.36, 0.34, 30.56);
    }
    box(enamel, 0, 4.2, -14.86, 47.5, 8.4, 0.28);
    for (let i = 0; i < 8; i++) {
      const x = -16.625 + i * 4.75;
      box(enamel, x, 4.15, 14.86, 4.75, 8.3, 0.31);
      for (let j = -7; j <= 7; j++) box(zinc, x + j * 0.3, 4.15, 15.03, 0.045, 8.3, 0.075);
      for (const side of both) box(iron, x + side * 2.31, 4.15, 15.08, 0.12, 8.3, 0.19);
      box(iron, x, 6.9, 15.13, 4.54, 1.37, 0.14);
      for (let j = -2; j <= 2; j++) box(glass, x + j * 0.88, 6.9, 15.21, 0.8, 1.15, 0.06);
    }
    box(iron, 0, 8.4, 15.15, 39, 0.38, 0.5);
    numeral('07', 0, 10.55, 15.04, 1.4);
    for (const side of both) vent(side * 7, 10.29, 15, 4.8, 1.87);
  } else if (kind === 'bunker') {
    box(weather, 0, 0.28, 0, 18, 0.56, 14);
    // Hollow chamber behind the armored entry.
    box(slab, 0, 2.14, -6.15, 16.2, 3.18, 0.94);
    for (const side of both) box(slab, side * 7.58, 2.14, -0.42, 1.04, 3.18, 11.5);
    box(weather, 0, 4.12, 0, 18, 0.96, 14);
    box(slab, 0, 4.69, 0, 17.66, 0.19, 13.63);
    for (const side of both) {
      box(weather, side * 8.23, 2, 0, 0.84, 3.86, 13.4, side * 0.17);
      box(slab, side * 5.55, 2, 5.73, 5.05, 3.36, 1.35);
      box(iron, side * 5.55, 2.53, 6.43, 4.21, 0.57, 0.09);
      box(slab, side * 5.55, 2.24, 6.64, 4.52, 0.17, 0.58);
      for (const x of [2.86, 7.86]) box(weather, side * x, 2, 5.97, 0.88, 3.6, 2.02);
      for (const z of [-5, -1.5, 2, 5]) box(weather, 8.44 * side, 2, z, 0.78, 3.71, 0.73, side * 0.16);
      drum(iron, side * 6, 5, -4, 0.35, 0.47);
      drum(zinc, side * 6, 5.26, -4, 0.55, 0.1);
    }
    box(iron, 0, 1.98, 5.26, 4.9, 3.06, 0.19);
    for (const s of both) {
      box(enamel, s * 1.13, 1.98, 5.39, 2.18, 2.84, 0.17);
      for (let j = 0; j < 4; j++) box(iron, s * 1.14, 0.88 + 0.73 * j, 5.51, 2.13, 0.1, 0.12);
    }
    for (let k = 0; k < 3; k++) box(weather, 0, 0.09 + k * 0.18, 6.66 - k * 0.35, 4.96, 0.18, 1.42 - k * 0.28);
    numeral('12', 0, 4.12, 7.03, 0.34);
    box(iron, 0, 5, -2, 2.41, 0.46, 2.41);
    vent(0, 5, -0.76, 2, 0.37);
  } else if (kind === 'depot') {
    const awning = finish(0x9e4e30);
    awning.userData.awning = true;
    const brick = masonry();
    brick.userData.masonry = true;
    box(weather, 0, 0.52, 0, 30, 1.04, 19);
    for (const side of both) {
      box(brick, side * 14.76, 4.66, 0, 0.48, 7.3, 19);
      for (let k = -2; k <= 2; k++) {
        box(slab, side * 15, 4.69, k * 4.5, 0.33, 7.46, 0.43);
        if (k === 2) continue;
        const z = k * 4.5 + 2.25;
        box(iron, side * 15, 5, z, 0.12, 3.4, 3.65);
        for (let u = -1; u <= 1; u++)
          for (const h of [4.21, 5.8]) box(glass, side * 15.11, h, z + u * 1.15, 0.13, 1.47, 1.05);
      }
      box(brick, 0, 4.66, side * 9.25, 29.04, 7.3, 0.5);
      box(slab, 0, 8.29, side * 9.48, 30.42, 0.37, 0.47);
      roofFan(7 * side, 8.46, -3);
      drum(oxide, 13 * side, 9, 6, 0.46, 2);
      drum(iron, 13 * side, 10, 6, 0.55, 0.15);
    }
    box(iron, 0, 8.26, 0, 30.27, 0.4, 19.24);
    for (const x of [-9, -2, 5]) {
      box(iron, x, 3.55, 9.58, 5.81, 5.14, 0.2);
      for (let j = 0; j < 24; j++) box(zinc, x, 1.17 + j * 0.204, 9.71, 5.42, 0.186, 0.18);
      box(awning, x, 6.21, 10.32, 6.28, 0.22, 2.29);
      for (const s of both) drum(oxide, x + s * 2.75, 1.48, 10.2, 0.12, 1.12);
    }
    box(slab, 0, 0.49, 10.47, 29, 0.98, 1.96);
    door(12, 9.56, 1);
    numeral('38', 11.75, 5.84, 9.54, 1.11);
    for (let k = 0; k < 6; k++) box(weather, 13, 0.08 + k * 0.16, 13 - k * 0.27, 2, 0.16, 1.74 - k * 0.27);
  } else if (kind === 'tower') {
    box(weather, 0, 0.42, 0, 8.2, 0.84, 8.2);
    for (const side of both) {
      box(slab, side * 2.94, 8.34, 0, 0.52, 15.04, 6.4);
      box(slab, 0, 8.34, side * 2.94, 5.36, 15.04, 0.52);
    }
    for (const s of both) {
      for (const z of [-3.12, 3.12]) box(weather, s * 3.08, 8.34, z, 0.57, 15.13, 0.57);
      for (let j = 1; j <= 4; j++) box(glass, s * 3.22, 3.2 * j, 0, 0.09, 1.96, 0.6);
      box(weather, s * 3.12, 14.96, 0, 1.32, 4.58, 6.68, s * 0.43);
    }
    for (let k = 1; k < 5; k++) box(weather, 0, 3.18 * k, 0, 6.51, 0.08, 6.51);
    box(slab, 0, 16.54, 0, 11.3, 0.81, 11.3);
    rails(16.94, 5.47, 5.47);
    box(weather, 0, 17.56, 0, 8.4, 1.28, 8.4);
    for (const side of both) {
      box(iron, side * 3.92, 19.42, 0, 0.2, 2.52, 8.04);
      box(iron, 0, 19.42, side * 3.92, 7.64, 2.52, 0.2);
    }
    for (const s of both)
      for (let k = -2; k <= 2; k++) {
        box(glass, 1.61 * k, 19.42, 4.08 * s, 1.51, 2.31, 0.13);
        box(glass, 4.08 * s, 19.42, 1.61 * k, 0.13, 2.31, 1.51);
      }
    box(slab, 0, 20.85, 0, 9.83, 0.43, 9.83);
    box(oxide, 0, 21.14, 0, 9.92, 0.18, 9.92);
    roofFan(-1.5, 21.24, -1);
    drum(iron, 2, 22.59, 1, 0.13, 2.8, 0.052);
    drum(oxide, 2, 24.04, 1, 0.16, 0.23);
    door(0, 3.22, 0.84);
    numeral('04', 0, 11.04, 3.27, 1.21);
    vent(0, 5.34, 3.26, 2.12, 1.13);
    for (let k = 0; k < 5; k++) box(weather, 0, 0.084 + k * 0.168, 5.5 - k * 0.31, 2.14, 0.168, 1.66 - k * 0.31);
  } else throw new Error('Unknown range building ' + kind);

  // Functional details at inspection distance. Drain straps, rainwater
  // pipes, anchor seams and a service ladder all travel with their bay.
  for (const sign of both) {
    const px = sign * (wide - 0.62),
      pz = deep + 0.24;
    drum(iron, px, roofY / 2, pz, 0.105, roofY);
    for (let y = 1; y < roofY; y += 1.6) box(zinc, px, y, pz, 0.36, 0.074, 0.29);
    box(weather, px, 0.33, pz + 0.09, 0.36, 0.42, 0.52);
    for (let x = 1; x < wide - 1; x += 2.1) {
      box(iron, x * sign, roofY - 0.19, deep + 0.1, 0.082, 0.28, 0.32);
      box(zinc, x * sign, roofY - 0.2, deep + 0.3, 0.05, 0.07, 0.1);
    }
  }
  const lx = -wide * 0.69;
  for (const sign of both)
    box(iron, lx + sign * 0.338, roofY * 0.5 + 0.66, -deep - 0.32, 0.058, roofY + 1.2, 0.058);
  for (let y = 0.35; y <= roofY + 0.92; y += 0.34) box(zinc, lx, y, -deep - 0.32, 0.68, 0.045, 0.06);
  if (kind === 'hangar' || kind === 'depot') {
    for (const sign of both)
      for (let x = -wide + 1.2; x < wide; x += 3.75) {
        box(iron, x, roofY - 0.61, sign * (deep + 0.24), 0.75, 0.24, 0.36);
        box(chalk, x, roofY - 0.63, sign * (deep + 0.434), 0.61, 0.13, 0.034);
      }
    for (let z = -deep + 1; z < deep; z += 4.5) {
      for (const sign of both) {
        box(iron, sign * (wide - 0.68), roofY / 2, z, 0.32, roofY, 0.31);
        box(iron, sign * (wide - 1.75), roofY - 1.22, z, 0.19, 3.15, 0.19, -sign * 0.79);
      }
      box(iron, 0, roofY - 0.37, z, wide * 2 - 0.84, 0.27, 0.26);
    }
  }
  const weathered = new Set();
  for (const section of sections.values()) {
    for (const [material, parts] of section.batches) {
      if (material.userData.finish && !weathered.has(material)) {
        weathered.add(material);
        const base = material.onBeforeCompile,
          key = material.customProgramCacheKey();
        material.customProgramCacheKey = () => key + '-runoff';
        material.onBeforeCompile = (shader) => {
          base(shader);
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
            #include <color_fragment>
            float lateral=abs(panelNormal.x)>.5?localPoint.z:localPoint.x;
            float runoff=texture2D(map,vec2(lateral*.24,localPoint.y*.021)).g*10.;
            float streak=(1.-smoothstep(.18,.76,runoff))*(1.-abs(panelNormal.y));
            float wet=1.-smoothstep(.17,2.4,localPoint.y+runoff*.67);
            diffuseColor.rgb*=1.-vec3(.24,.27,.31)*streak-vec3(.19,.22,.26)*wet;
          `,
          );
        };
      }
      const geo = mergeGeometries(parts);
      if (material.userData.finish) panelUV(geo, material.userData.finish);
      const mesh = new T.Mesh(geo, material);
      mesh.name = kind + '-' + group.children.length;
      mesh.castShadow = mesh.receiveShadow = true;
      section.meshes.push(mesh);
      group.add(mesh);
    }
    delete section.batches;
  }
  group.userData.sections = [...sections.values()];
  return group;
}
