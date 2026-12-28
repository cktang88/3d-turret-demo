import * as THREE from 'three';

const { clamp, smoothstep, degToRad } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);

export function createCameraRig(camera) {
  const rig = { mode: 'aim' };
  const orbit = { yaw: 0, pitch: 0, zoom: 1 };
  const aimPos = new THREE.Vector3(0, 9, 18);
  const aimLook = new THREE.Vector3(0, 1.5, -7);
  const mapCenter = new THREE.Vector3();
  let mapExtent = 20000;
  let impactScale = 1,
    targetView = false;
  const impactOrigin = new THREE.Vector3();
  const heading = new THREE.Vector3(0, 0, -1);
  const plotCenter = new THREE.Vector3();
  const plotSide = new THREE.Vector3(1, 0, 0);
  const plotBounds = new THREE.Box3();
  const offset = new THREE.Vector3();
  const look = new THREE.Vector3();
  const right = new THREE.Vector3();
  const temp = new THREE.Vector3();
  const smoothed = new THREE.Vector3();
  let cut = true;
  let elapsed = 0;

  function turn(v) {
    v.applyAxisAngle(up, orbit.yaw);
    right.crossVectors(v, up).normalize();
    v.applyAxisAngle(right, orbit.pitch);
    return v;
  }

  function setHeading(velocity) {
    if (Math.hypot(velocity.x, velocity.z) > 0.01) {
      heading.set(velocity.x, 0, velocity.z).normalize();
    }
  }

  rig.orbit = (dx, dy) => {
    orbit.yaw -= dx;
    orbit.pitch = clamp(orbit.pitch + dy, -1.25, 1.25);
  };
  rig.zoomBy = (factor) => {
    orbit.zoom = clamp(orbit.zoom * factor, 0.3, 3);
  };
  rig.setMode = (mode, ctx) => {
    rig.mode = mode;
    rig.inspection = ctx?.inspection;
    orbit.yaw = orbit.pitch = 0;
    orbit.zoom = 1;
    elapsed = 0;
    cut = true;
    if (mode === 'map' && ctx) {
      mapCenter.copy(ctx.center);
      mapExtent = ctx.extent;
    }
    if (mode === 'impact' && ctx) {
      targetView = !!ctx.target;
      impactOrigin.copy(ctx.pos);
      impactScale = ctx.scale ?? 1;
      setHeading(ctx.vel);
    }
  };
  rig.setAimView = (pos, lookAt) => {
    aimPos.copy(pos);
    aimLook.copy(lookAt);
  };

  // Construct the profile from signed endpoints. An axis-aligned bounding box
  // alone loses which way a shot travelled and can turn a diagonal shot end-on.
  rig.setPlot = (points, vacPoints) => {
    if (points.length < 2) return;
    const axis = temp.subVectors(points.at(-1), points[0]);
    plotSide.crossVectors(axis, up);
    if (plotSide.lengthSq() < 1e-6) plotSide.set(1, 0, 0);
    plotSide.normalize().applyAxisAngle(up, 0.18);
    plotSide.y = 0.48;
    plotSide.normalize();
    plotBounds.setFromPoints(points);
    if (vacPoints) for (const point of vacPoints) plotBounds.expandByPoint(point);
    plotBounds.getCenter(plotCenter);
  };

  function framePlot(tanHalfFov) {
    // Fit the eight corners in perspective. Leave negative space for the
    // trajectory legend and the controls along the bottom of the screen.
    turn(offset.copy(plotSide));
    offset.y = Math.max(0.18, offset.y);
    offset.normalize();
    right.crossVectors(up, offset).normalize();
    const screenUp = look.crossVectors(offset, right);
    let distance = 1;
    const { min, max } = plotBounds;
    for (let i = 0; i < 8; i++) {
      temp.set(i & 1 ? min.x : max.x, i & 2 ? min.y : max.y, i & 4 ? min.z : max.z);
      temp.sub(plotCenter);
      const depth = temp.dot(offset);
      distance = Math.max(
        distance,
        depth + Math.abs(temp.dot(right)) / ((camera.aspect < 0.85 ? 0.71 : 0.84) * tanHalfFov * camera.aspect),
        depth + Math.abs(temp.dot(screenUp)) / (0.33 * tanHalfFov),
        depth * 2.5,
      );
    }
    distance *= orbit.zoom;
    offset.multiplyScalar(distance);
    look.multiplyScalar(-0.09 * distance * tanHalfFov).add(plotCenter);
  }

  rig.update = (dt, ctx) => {
    elapsed += dt;
    const tanHalfFov = Math.tan(degToRad(camera.fov * 0.5)) / camera.zoom;
    const portrait = Math.max(1, 0.87 / camera.aspect);
    let anchor;
    if (rig.mode === 'aim') {
      anchor = aimLook;
      turn(offset.subVectors(aimPos, aimLook)).multiplyScalar(orbit.zoom);
      offset.y = Math.max(0.55 - aimLook.y, offset.y);
      look.copy(anchor);
    } else if (rig.mode === 'follow' && ctx) {
      anchor = ctx.pos;
      setHeading(ctx.vel);
      const age = ctx.age ?? elapsed;
      const descent = smoothstep(-ctx.vel.y, 5, 130);
      const approach = descent * (1 - smoothstep(anchor.y, 20, 320));
      // Sweep from a three-quarter view of the casing to a trailing view.
      // Rise over the shell as the ground approaches, opening up the landing area.
      const exit = ctx.exitAge == null ? 0 : 1 - smoothstep(ctx.exitAge, 0.21, 1.85);
      const angle = 1.01 + 0.84 * exit - 0.72 * smoothstep(age, 0.35, 4.5) + 0.28 * approach;
      offset.copy(heading).negate().applyAxisAngle(up, angle);
      offset.y = -0.115 * exit + 0.085 + 0.41 * descent + 0.57 * approach;
      const distance =
        (16.5 + 5 * exit + 4 * smoothstep(age, 0.1, 2) + 7 * approach) * portrait * (ctx.scale ?? 1);
      turn(offset.normalize()).multiplyScalar(distance * Math.max(0.58, orbit.zoom));
      offset.y = Math.max(0.05 - anchor.y, offset.y);
      look.copy(anchor).addScaledVector(heading, distance * 0.075 * orbit.zoom);
    } else if (rig.mode === 'impact') {
      anchor = impactOrigin;
      const pullback = 1 - Math.exp(-elapsed * 1.25);
      const distance = (112 + 22 * pullback) * impactScale * portrait * orbit.zoom;
      offset
        .copy(heading)
        .negate()
        .applyAxisAngle(
          up,
          rig.inspection?.breach
            ? 0.13
            : rig.inspection?.target
              ? 0.53
              : targetView
                ? 0.49 + 0.17 * pullback
                : 0.87 + 0.17 * pullback,
        );
      offset.y = rig.inspection?.breach
        ? 0.15
        : rig.inspection?.target
          ? 0.29
          : rig.inspection
            ? 0.75
            : 0.41 + 0.04 * pullback;
      turn(offset.normalize()).multiplyScalar(distance);
      offset.y = Math.max((rig.inspection?.breach ? 0.6 : 4) - anchor.y, offset.y);
      look.copy(anchor);
      if (!rig.inspection && !targetView) look.y += (15 + 4 * pullback) * impactScale;
      // A short decaying camera kick, analytic so it is independent of frame rate.
      const kick = rig.inspection ? 0 : Math.exp(-elapsed * 6) * 1.45 * impactScale ** 1.4;
      look.x += kick * Math.sin(63 * elapsed);
      look.y += kick * Math.cos(51 * elapsed);
    } else if (rig.mode === 'map') {
      anchor = mapCenter;
      const alt = mapExtent * 2.4 * orbit.zoom;
      offset.set(0, alt, alt * 0.18).applyAxisAngle(up, orbit.yaw);
      look.copy(anchor);
    } else if (rig.mode === 'plot' && !plotBounds.isEmpty()) {
      framePlot(tanHalfFov);
      anchor = look;
    } else return;

    // Only damp the offset. Damping the shell's world coordinates would make
    // the camera lag by hundreds of metres during accelerated flight.
    const rate = rig.mode === 'follow' ? 13 : 7;
    smoothed.lerp(offset, cut ? 1 : 1 - Math.exp(-dt * rate));
    cut = false;
    camera.position.copy(anchor).add(smoothed);
    camera.position.y = Math.max(rig.mode === 'follow' ? 0.01 : 0.55, camera.position.y);
    camera.lookAt(look);
  };
  return rig;
}
