import { rounds, surfaceStyle, impactFraming } from './ammunition.js';
import { breach } from './breach.js';
import { damageVehicle, updateVehicle } from './vehicle-damage.js';
import { damageBuilding, updateBuilding } from './building-damage.js';
import { adjustAim } from './aim-input.js';
import { vehicle } from './range-vehicles.js';
import { building } from './range-buildings.js';
import { specs, grouping } from './target-specs.js';
import { firstContact, groundCrossing } from './target-contact.js';
import { impactStyle } from './impact-style.js';
import { createTelemetry } from './telemetry.js';
import { presets, feedOptions, automatic, capacity, stationWarning } from './station.js';
import { stepService } from './service-clock.js';
import { airMach } from './airflow.js';
import { createSound } from './audio.js';
import { createRecoil } from './recoil.js';
import { createBlast } from './blast.js';
import { createShell, createTrace } from './flight-visual.js';
import { armor, barrelDetail, turretName } from './armor.js';
import { world } from './world.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import * as B from './ballistics.js';
import { createCameraRig } from './camera-rig.js';
import { $, icon, setup } from './interface.js';
setup();
const sound = createSound(),
  slide = createRecoil();

await RAPIER.init();
const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
physics.timestep = 1 / 60;
physics.createCollider(RAPIER.ColliderDesc.cuboid(90000, 0.2, 90000).setTranslation(0, -0.2, 0));
let physicsTime = 0;

const canvas = document.querySelector('#game-canvas');
const wrap = document.querySelector('#scene-wrap');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(47, 1, 0.005, 400000);
camera.position.set(0, 9, 18);
camera.lookAt(0, 1.5, -7);
const sunlight = new THREE.DirectionalLight(0xffdbad, 4.8);
sunlight.position.set(19, 5.7, -4);
sunlight.shadow.normalBias = 0.008;
sunlight.shadow.bias = -0.00015;
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -12;
sunlight.shadow.camera.right = 12;
sunlight.shadow.camera.top = 12;
sunlight.shadow.camera.bottom = -12;
scene.add(sunlight);

const mat = (color, metalness = 0, roughness = 0.7) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
// A display model. Its proportions are game tuned; its motion comes from the derived physics.
const turretBase = new THREE.Group();
turretBase.position.set(0, 0, 5.5);
scene.add(turretBase);
const azimuth = new THREE.Group();
azimuth.position.y = 0.65;
turretBase.add(azimuth);
let variant;
const pivot = new THREE.Group();
pivot.position.set(0, 1.05, -0.75);
azimuth.add(pivot);
const barrel = new THREE.Group();
pivot.add(barrel);
let barrelBody;
let muzzleLocal = new THREE.Vector3();
function rebuildBarrel() {
  const name = turretName(state.caliber);
  if (name !== variant) {
    for (const parent of [turretBase, azimuth]) {
      for (const part of [...parent.children]) {
        if (!part.isMesh) continue;
        parent.remove(part);
        part.geometry.dispose();
      }
    }
    variant = name;
    armor(turretBase, azimuth, state.caliber);
    $('variant').textContent = name;
    for (const b of document.querySelectorAll('[data-bore]'))
      b.classList.toggle('active', turretName(+b.dataset.bore) === name);
  }

  if (barrelBody) {
    barrel.remove(barrelBody);
    barrelBody.traverse((child) => child.geometry?.dispose());
  }
  barrelBody = new THREE.Group();
  barrel.add(barrelBody);
  const length = state.barrel;
  const profile = B.barrelProfile(state.caliber, length);
  barrelDetail(barrelBody, length, profile, state.caliber, state.profile);
  muzzleLocal.set(0, 0, -0.6 - length - 0.18);
}

function makeTarget(spec, id) {
  const mobile = ['tank', 'carrier'].includes(spec.kind);
  const group = mobile ? vehicle(spec.kind) : building(spec.kind);
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = -spec.az;
  scene.add(group);
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  return { ...spec, id, group, mobile, bounds, maxHp: spec.hp, alive: true, damaged: false };
}
const targets = specs.map(makeTarget);
scene.add(sunlight.target);
let shadowFocus;
function focusShadows(target) {
  if (shadowFocus === target) return;
  shadowFocus = target;
  const extent = target ? target.radius * 1.55 : 12;
  const center = sunlight.target.position;
  if (target) center.copy(targetCenter(target));
  else center.set(0, 0, 0);
  sunlight.position
    .set(19, 5.7, -4)
    .multiplyScalar(target ? 5 : 1)
    .add(center);
  const cam = sunlight.shadow.camera;
  Object.assign(cam, { left: -extent, right: extent, top: extent, bottom: -extent });
  cam.updateProjectionMatrix();
}

const state = {
  profile: 'taper',
  charge: 100,
  feed: 'semi',
  trigger: false,
  fastService: false,
  caliber: 60,
  barrel: 4,
  magazine: 8,
  rounds: 8,
  mode: 'focused',
  ammo: 'focused',
  selected: 0,
  score: 0,
  hits: 0,
  cycle: 0,
  reload: 0,
  temp: 0,
  queued: false,
  yaw: 0,
  pitch: 0,
  yawVel: 0,
  pitchVel: 0,

  shots: [],
  debris: [],
  cases: [],
  toast: '',
  toastTime: 0,
  manual: false,
  manualYaw: 0,
  manualPitch: 0,
  build: null,
  driveYaw: null,
  driveElev: null,
  aim: null,
  aimKey: '',
  warned: '',
  report: null,
  trailPts: [],
  paused: false,
  plotHold: 0,
  followDelay: 0,
  impactHold: 0,
};
rebuildBarrel();
const range = await world(renderer, scene, camera);
const targetList = document.querySelector('#target-list');
const rig = createCameraRig(camera);
const blasts = createBlast(scene);
let impactReview;
const craters = range.craters;
const sites = [];
const trace = createTrace(scene);
let latest = null;

const aimPos = new THREE.Vector3(0, 9, 18);
const aimLook = new THREE.Vector3(0, 1.5, -7);
function targetCenter(target) {
  return new THREE.Vector3(target.x, target.aim, target.z);
}
function selectTarget(id, keepView = false) {
  if (!targets[id]?.alive) return;
  state.trigger = state.fallback = false;
  state.selected = id;
  state.queued = false;
  state.warned = '';
  state.aimKey = '';
  state.aim = null;
  state.outKey = '';
  if (state.manual) {
    state.manual = false;
    announce('AUTO LAYING');
  }
  if (!keepView) rig.setMode('aim');
  refreshUI();
}
function inspectTarget(target) {
  if (target.alive) selectTarget(target.id);
  setWorkshop(false);
  state.impactHold = state.plotHold = state.followDelay = 0;
  const label = target.name + ' · ' + target.tier + ' · ' + Math.round((100 * target.hp) / target.maxHp) + '%';
  const pos = target.bounds.getCenter(new THREE.Vector3());
  if (target.mobile) pos.y = 1.55;
  rig.setMode('impact', {
    pos,
    vel: new THREE.Vector3(Math.sin(target.az), 0, -Math.cos(target.az)),
    scale: target.kind === 'tower' ? 0.38 : target.radius * (target.alive ? 0.016 : 0.022),
    inspection: { target, label },
  });
}
$('wreck-view').onclick = () => {
  $('report').close();
  inspectTarget(impactReview.target);
};
function inspectBreach(back) {
  $('report').close();
  setWorkshop(false);
  state.impactHold = state.plotHold = state.followDelay = 0;
  const { target, exit, point, velocity, radius, outcome } = impactReview;
  const pos = back ? exit : point;
  const vel = velocity.clone().multiplyScalar(back ? -1 : 1);
  const label = target.name + ' · ' + (back ? 'EXIT' : outcome === 'STOPPED' ? 'CONTACT' : 'ENTRY');
  rig.setMode('impact', {
    pos,
    vel,
    scale: Math.max(target.mobile ? 0.034 : 0.065, radius * 0.069),
    inspection: { target, label, breach: true },
  });
}
$('entry-view').onclick = () => inspectBreach(false);
$('exit-view').onclick = () => inspectBreach(true);
function nextTarget(keepView = false) {
  for (let offset = 1; offset <= targets.length; offset++) {
    const id = (state.selected + offset) % targets.length;
    if (targets[id].alive) {
      selectTarget(id, keepView === true);
      return;
    }
  }
}
function announce(message) {
  state.toast = message;
  state.toastTime = 1.5;
}
function rollWind() {
  B.setWind(2 + Math.random() * 16, Math.random() * Math.PI * 2);
  refreshDerived();
}
function syncFeed() {
  const options = feedOptions(state.caliber);
  if (!Object.hasOwn(options, state.feed)) state.feed = Object.keys(options)[0];
  $('feed').replaceChildren(...Object.entries(options).map(([key, label]) => new Option(label, key)));
  $('feed').value = state.feed;
  $('feed').disabled = Object.keys(options).length === 1;
  $('feed-name').textContent = automatic(state.feed) ? options[state.feed] : 'Magazine';
  $('capacity-label').textContent = state.feed === 'belt' ? 'Belt capacity' : 'Capacity';
  $('magazine').max = capacity(state.feed);
  state.magazine = Math.min(state.magazine, capacity(state.feed));
  $('magazine').value = state.magazine;
  $('magazine-value').textContent = state.magazine + ' rounds';
  state.rounds = Math.min(state.rounds, state.magazine);
  $('ammo-fill').classList.toggle('dense', state.magazine > 24);
}
function rebuildStats() {
  state.build = B.deriveBuild(
    state.caliber,
    state.barrel,
    state.magazine,
    state.rounds,
    state.profile,
    state.charge,
  );
  const b = state.build;
  state.charge = b.chargePct;
  $('charge').max = b.maxCharge;
  $('charge').value = state.charge;
  $('charge-value').textContent = state.charge + '% / ' + b.maxCharge + '% max';
  const limit =
    state.mode === 'focused'
      ? b.effectiveRangeM
      : B.effectiveRange(state.caliber, state.barrel, state.mode, b.speedScale);
  b.activeRange = limit;
  b.activeCycle = state.mode === 'focused' ? b.cooldownS : b.burstCooldownS;
  b.activeHeat = state.mode === 'focused' ? b.heatPerShot : b.burstHeatPerShot;
  b.activeRate = Math.min(60 / b.activeCycle, (60 * b.coolRate) / b.activeHeat);
  b.activeVelocity = b.muzzleMs * B.modeOf(state.mode).velFrac;
  b.activeMass = b.projectileKg * B.modeOf(state.mode).massFrac;
  b.recoilRatio = B.recoilRatio(state.caliber, state.barrel, state.mode) / b.speedScale;
  $('live-stats').textContent =
    fmtRange(limit) +
    ' max · ' +
    Math.round(b.activeVelocity) +
    ' m/s · ' +
    (b.elevStalled ? 'OVERLOAD' : b.activeCycle.toFixed(2) + ' s cycle');
  $('live-stats').append(
    document.createElement('br'),
    ((b.traverseAccelRad * 180) / Math.PI).toFixed(1) + '°/s² slew · ' + b.activeHeat.toFixed(1) + ' heat/shot',
  );
  state.driveYaw = B.driveYaw(state.build.inertiaYaw);
  state.driveElev = state.build.elevationDrive;
  effRing.scale.setScalar(Math.max(1, state.build.activeRange));
  document.querySelector('#reload-preview').textContent =
    `Refill ${state.build.reloadS.toFixed(1)}s · more rounds, longer refill · new slots fill on reload`;
  refreshDerived();
}
function reload() {
  state.trigger = false;
  if (state.reload > 0 || state.rounds === state.magazine) return;
  state.reload = B.magazineRefill(state.caliber, state.magazine);
  sound.load('reload', state);
  state.queued = false;
  announce('RELOADING');
  refreshUI();
}
function requestFire() {
  if (!state.manual && !targets[state.selected]?.alive) {
    announce('SELECT A TARGET');
    return;
  }
  if (state.reload > 0) return;
  if (state.rounds <= 0) {
    reload();
    return;
  }
  if (state.temp >= B.PHYS.HEAT_LOCK) {
    announce('COOLING · WAIT');
    return;
  }
  if (state.build.elevStalled && !state.manual) {
    announce('ELEVATION OVERLOAD · SHORTEN BARREL');
    return;
  }
  if (!state.manual) refreshAim();
  if (!state.manual && !state.aim) {
    state.manual = true;
    state.manualYaw = state.yaw;
    state.manualPitch = state.pitch;
    state.fallback = true;
    announce('MANUAL SHOT · TARGET OUT OF RANGE');
  }
  state.queued = true;
}

const axisPoint = new THREE.Vector3(0, 1.7, 5.5);
const _off = new THREE.Vector3();
const _euler = new THREE.Euler();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _turretPos = new THREE.Vector3(0, 0, 5.5);
const _aimV = new THREE.Vector3();
function muzzleAt(yaw, pitch, out) {
  _aimV.copy(muzzleLocal).add(_off.set(0, 1.05, -0.75));
  _aimV.applyEuler(_euler.set(pitch, 0, 0));
  _aimV.y += 0.65;
  _aimV.applyAxisAngle(_upAxis, yaw);
  return out.copy(_aimV).add(_turretPos);
}
function refreshAim() {
  const target = targets[state.selected];
  if (!target?.alive) {
    state.aim = null;
    return;
  }
  const key = `${state.selected}|${state.caliber}|${state.barrel}|${state.ammo}|${state.charge}|${state.profile}`;
  if (key === state.aimKey) return;
  state.aimKey = key;
  const tc = targetCenter(target);
  if (state.ammo === 'airburst') tc.y = target.bounds.max.y + 6;
  let yaw = Math.atan2(-(tc.x - axisPoint.x), -(tc.z - axisPoint.z));
  let pitch = Math.atan2(tc.y - axisPoint.y, Math.hypot(tc.x - axisPoint.x, tc.z - axisPoint.z));
  let sol = null;
  for (let i = 0; i < 3; i++) {
    const s = B.solveAim(
      muzzleAt(yaw, pitch, new THREE.Vector3()),
      { x: tc.x, y: tc.y, z: tc.z },
      state.caliber,
      state.barrel,
      state.mode,
      state.build.speedScale,
    );
    if (!s) break;
    sol = s;
    if (Math.abs(s.yaw - yaw) < 1e-5 && Math.abs(s.pitch - pitch) < 1e-5) break;
    yaw = s.yaw;
    pitch = s.pitch;
  }
  state.aim = sol;
  if (!sol && state.outKey !== key) {
    state.outKey = key;
  }
  if (sol) state.outKey = '';
  if (!sol && state.queued) state.queued = false;
}
function wrapPi(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
function slewAxis(err, vel, drive, gravity, dt) {
  const tauCap = Math.min(drive.tauMax, drive.pMax / Math.max(Math.abs(vel), 0.15));
  const climb = (tauCap - gravity - drive.drag) / drive.inertia;
  const sink = (tauCap + gravity - drive.drag) / drive.inertia;
  const stop = THREE.MathUtils.clamp(vel > 0 ? sink : climb, 0.02, 2.8);
  const cmd =
    Math.sign(err) *
    Math.min(drive.omegaMax, Math.sqrt(2 * stop * 0.8 * Math.abs(err)), (0.8 * Math.abs(err)) / dt);
  const alpha = THREE.MathUtils.clamp(err >= 0 ? climb : sink, 0.02, 2.8);
  const next = vel + THREE.MathUtils.clamp(cmd - vel, -alpha * dt, alpha * dt);
  return { vel: next, blocked: err > 0 && climb <= 0 };
}

const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _upv = new THREE.Vector3();
function fire() {
  setWorkshop(false);
  const target = targets[state.selected];
  const mode = state.mode;
  const m = B.modeOf(mode);
  pivot.updateWorldMatrix(true, true);
  const origin = pivot.localToWorld(muzzleLocal.clone());
  const v0Real = state.build.muzzleMs * m.velFrac;
  const launchPitch = state.manual || state.build.elevStalled ? state.pitch + state.build.sagRad : state.aim.pitch;
  const launchYaw = state.manual ? state.yaw : state.aim.yaw;
  _dir.copy(B.launchDir(launchYaw, launchPitch));
  const boreDir = _dir.clone();
  const angSigma =
    grouping(state.manual) *
    Math.sqrt(B.PHYS.SIGMA_ANG ** 2 + state.build.sagRad ** 2) *
    (1 +
      (state.build.recoilRatio < B.PHYS.REC_OVERLOAD ? 2 : 0) +
      2.5 * (Math.abs(state.yawVel) + Math.abs(state.pitchVel)));
  _right.copy(_dir).cross(_upAxis).normalize();
  _upv.copy(_right).cross(_dir).normalize();
  _dir
    .addScaledVector(_right, B.gauss() * angSigma)
    .addScaledVector(_upv, B.gauss() * angSigma)
    .normalize();
  const speed = v0Real * (1 + B.gauss() * grouping(state.manual) * B.PHYS.SIGMA_V * (1 + state.temp / 200));
  _dir.multiplyScalar(speed);
  const mesh = createShell(state.ammo, state.caliber);
  mesh.scale.setScalar(state.caliber / 2400);
  mesh.scale.z *= mesh.userData.aspect / 2.5;
  mesh.position.copy(origin);
  scene.add(mesh);
  const tc = target?.alive
    ? targetCenter(target)
    : new THREE.Vector3(origin.x + _dir.x * 1000, 0, origin.z + _dir.z * 1000);
  state.shots.push({
    mesh,
    points: [origin.clone()],
    pos: { x: origin.x, y: origin.y, z: origin.z },
    vel: { x: _dir.x, y: _dir.y, z: _dir.z },
    mass: B.projectileMass(state.caliber) * m.massFrac,
    area: B.frontalArea(state.caliber),
    v0Launch: speed,
    v0Real,
    targetId: target.id,
    ammo: state.ammo,
    manual: state.manual,
    mode,
    age: 0,
    apexY: origin.y,
    timeScale: THREE.MathUtils.clamp(
      (state.manual ? tc.distanceTo(origin) / (v0Real * 0.55) : (state.aim?.flightTime ?? 30)) / 7,
      target.mobile ? 0.65 : 3,
      30,
    ),
    startX: origin.x,
    startZ: origin.z,
    aimedM: Math.hypot(tc.x - origin.x, tc.z - origin.z),
    remain: 0,
    trailAcc: 0,
  });
  latest = state.shots.at(-1);
  latest.caliber = state.caliber;
  state.trailPts = latest.points;
  trace.update(state.trailPts);
  if (rig.mode !== 'aim') rig.setMode('aim');
  state.plotHold = state.impactHold = 0;
  range.fx.shoot(origin, state.caliber >= 150);
  const shock = slide.fire(state.caliber, state.barrel, mode, (state.build.speedScale * speed) / v0Real);
  blasts.muzzle(origin, boreDir, shock);
  state.fastService = false;
  sound.shot(state.caliber);
  if (state.caliber <= 80) ejectCase(state.caliber);
  state.rounds--;
  state.cycle = mode === 'focused' ? state.build.cooldownS : state.build.burstCooldownS;
  if (state.rounds) sound.load('cycle', state);
  state.temp = Math.min(
    100,
    state.temp + (mode === 'focused' ? state.build.heatPerShot : state.build.burstHeatPerShot),
  );

  if (state.build.recoilRatio < B.PHYS.REC_OVERLOAD && state.warned !== 'overload') {
    announce('RECOIL OVERLOAD');
    state.warned = 'overload';
  }
  state.queued = false;
  if (!state.rounds || state.temp >= B.PHYS.HEAT_LOCK) state.trigger = false;
  if (state.fallback) {
    state.manual = false;
    state.fallback = false;
  }
  if (state.rounds === 0) announce('EMPTY · PRESS R');
  latest.slowExit = latest.caliber >= 150 && !reducedMotion.matches;
  latest.screenAge = 0;
  state.followDelay = latest.slowExit ? 0.21 : 0.55;
  const tVac = (_dir.y + Math.sqrt(_dir.y ** 2 + 2 * 9.81 * origin.y)) / 9.81;
  latest.vacRange = Math.round(Math.hypot(_dir.x, _dir.z) * tVac);
  state.report = null;
  impactReview = null;
  rebuildStats();
  refreshUI();
}
// Light mounts discharge an empty case through a side chute. Larger mounts
// represent separate loading and have no external cartridge animation.
function ejectCase(caliberMM) {
  const r = caliberMM / 2000;
  const section = [
    [0, -3],
    [1.24, -3],
    [1.24, -2.85],
    [1.1, -2.8],
    [1.1, -2.65],
    [1.21, -2.56],
    [1.15, 2.2],
    [1.04, 2.5],
    [1.04, 3],
    [0.96, 3],
    [0.96, 2.5],
    [1.08, 2.2],
    [1.12, -2.45],
    [0, -2.45],
  ];
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(
      section.map(([x, y]) => new THREE.Vector2(x * r, y * r)),
      32,
    ),
    new THREE.MeshStandardMaterial({ color: '#9c703d', metalness: 0.78, roughness: 0.47 }),
  );
  mesh.position.copy(azimuth.localToWorld(new THREE.Vector3(caliberMM < 50 ? -1.02 : -1.58, 1, 0.52)));
  mesh.rotation.z = 1.1;
  mesh.castShadow = true;
  scene.add(mesh);
  const vel = new THREE.Vector3(-3, 1.6 + Math.random(), 0.7 + Math.random()).applyQuaternion(azimuth.quaternion);
  state.cases.push({
    mesh,
    vel,
    spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3),
    age: 0,
  });
}
function updateCases(dt) {
  for (let i = state.cases.length - 1; i >= 0; i--) {
    const c = state.cases[i];
    c.age += dt;
    c.vel.y -= 9.81 * dt;
    c.mesh.position.addScaledVector(c.vel, dt);
    c.mesh.rotation.x += c.spin.x * dt;
    c.mesh.rotation.z += c.spin.z * dt;
    if (c.mesh.position.y <= 0.05) {
      c.mesh.position.y = 0.05;
      c.vel.set(c.vel.x * 0.55, 0, c.vel.z * 0.55);
      c.spin.multiplyScalar(0.4);
    }
    if (c.age > 4) {
      scene.remove(c.mesh);
      c.mesh.geometry.dispose();
      c.mesh.material.dispose();
      state.cases.splice(i, 1);
    }
  }
}
function scatterTarget(target, center) {
  for (let i = 0; i < 19; i++) {
    const size = (target.mobile ? 0.26 : 0.65) * (0.18 + Math.random());
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size, size * 0.16, size * 0.47),
      mat(i % 2 ? 0x332d28 : 0x765843, 0.55, 0.78),
    );
    mesh.castShadow = true;
    mesh.position.set(
      center.x + (Math.random() - 0.5) * 2,
      Math.max(0.3, center.y + Math.random() - 0.5),
      center.z + (Math.random() - 0.5) * 2,
    );
    scene.add(mesh);
    const body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(mesh.position.x, mesh.position.y, mesh.position.z),
    );
    physics.createCollider(
      RAPIER.ColliderDesc.cuboid(size / 2, size * 0.08, size * 0.235)
        .setFriction(0.8)
        .setRestitution(0.2),
      body,
    );
    body.setLinvel({ x: (Math.random() - 0.5) * 30, y: Math.random() * 15, z: (Math.random() - 0.5) * 25 }, true);
    body.setAngvel({ x: Math.random() * 4, y: 2, z: Math.random() * 6 }, true);
    state.debris.push({ mesh, body });
  }
}
function hit(target, damage, point) {
  if (damage <= 0) return;
  const alive = target.alive;
  target.hp = Math.max(0, target.hp - damage);
  const localPoint = target.group.worldToLocal(point.clone());
  const severity = Math.min(1, damage / target.maxHp);
  target.damaged = true;
  const damageModel = target.mobile ? damageVehicle : damageBuilding;
  damageModel(target, localPoint, severity, target.hp === 0);
  target.bounds.setFromObject(target.group);
  if (!alive) return;
  state.hits++;
  state.score += target.hp === 0 ? 150 : 40;
  if (target.hp === 0) {
    target.alive = false;

    scatterTarget(target, point);
    announce(`${target.name} CLEARED +150`);
    if (target.id === state.selected) nextTarget(true);
    if (targets.every((item) => !item.alive)) announce('RANGE CLEARED · RESET TO PLAY AGAIN');
  } else announce(`${target.name} HIT +40`);
}
function clearTrail() {
  state.trailPts = [];
  latest = null;
  trace.update([]);
}
function overview(seconds = 0) {
  if (state.trailPts.length < 2) return;
  setWorkshop(false);
  rig.setMode('plot');
  rig.setPlot(state.trailPts);
  state.plotHold = seconds;
}
$('review').onclick = () => {
  $('report').close();
  overview();
};
$('inspect').onclick = () => {
  const site = sites[$('crater-list').selectedIndex];
  if (!site) return;
  $('report').close();
  setWorkshop(false);
  state.impactHold = state.plotHold = state.followDelay = 0;
  rig.setMode('impact', { ...site, inspection: site });
};
const beforeStep = new THREE.Vector3();
function resolveSurface(shot, contact) {
  const { target, point, normal } = contact;
  const speed = Math.hypot(shot.vel.x, shot.vel.y, shot.vel.z);
  const armor = B.PHYS.ARMOR[target.tier];
  const r = B.impactResult(speed, shot.v0Launch, shot.caliber, shot.mode, armor);
  const dart = shot.ammo === 'sabot';
  const through = shot.mode === 'focused' && r.pen > armor * (dart ? 0.9 : 1.5);
  const outcome = through
    ? 'THROUGH'
    : shot.mode === 'burst'
      ? 'DETONATED'
      : r.pen >= armor
        ? 'BREACHED'
        : 'STOPPED';
  const velocity = new THREE.Vector3().copy(shot.vel);
  const dent = outcome === 'STOPPED';
  const radius = THREE.MathUtils.clamp(
    shot.caliber * (target.mobile ? 0.0038 : 0.009) * (shot.mode === 'burst' ? 1.6 : dart ? 0.48 : 1),
    0.11,
    target.mobile ? 0.85 : 3.2,
  );
  const exit = breach(target, point, velocity, radius, through, dent);
  const damage = B.kineticDamage(r.energyJ, r.pen, armor) * (through ? 0.48 : dent ? 0.45 : 1);
  hit(target, dart ? damage * 0.68 : damage, point);
  shot.strike = { target, outcome, speed, point, exit, velocity, radius };
  if (!through) return false;
  const vel = new THREE.Vector3().copy(shot.vel);
  const style = impactStyle(shot.caliber, shot.mode, vel, normal);
  const entryStyle = surfaceStyle(style, target, normal, shot.ammo);
  blasts.impact(point, range.height(point.x, point.z), vel, { ...entryStyle, through: true });
  if (exit && exit.y > range.height(exit.x, exit.z) + 0.05)
    shot.pendingExit = {
      point: exit,
      style: surfaceStyle(style, target, vel.clone().normalize(), shot.ammo, true),
    };
  else shot.strike.exit = null;
  if (shot === latest && rig.mode !== 'map' && workshop.hidden) {
    shot.cutToTarget = true;
    state.followDelay = 0;
    rig.setMode('impact', { pos: targetCenter(target), vel, scale: impactFraming(target), target: true });
  }
  sound.hit(style.scale * 0.55, shot === latest);
  (shot.passed ??= new Set()).add(target);
  for (const axis of ['x', 'y', 'z']) shot.vel[axis] *= 0.62;
  return true;
}
function finishShot(shot, contact) {
  let target = shot.strike?.target ?? targets[shot.targetId];
  const speed = Math.hypot(shot.vel.x, shot.vel.y, shot.vel.z);
  const armor = B.PHYS.ARMOR[target.tier];
  const r = B.impactResult(speed, shot.v0Launch, shot.caliber, shot.mode, armor);
  const tc = targetCenter(target);
  const deviation = Math.hypot(shot.pos.x - tc.x, shot.pos.z - tc.z);
  const report = {
    muzzleMs: Math.round(shot.v0Real),
    launchMs: Math.round(shot.v0Launch),
    apexM: Math.round(shot.apexY),
    flightS: Number(shot.age.toFixed(1)),
    rangeM: Math.round(Math.hypot(shot.pos.x - shot.startX, shot.pos.z - shot.startZ)),
    aimedM: Math.round(shot.aimedM),
    deviationM: Math.round(deviation),
    impactMs: Math.round(speed),
    energyMJ: (r.energyJ / 1e6).toFixed(2),
    vacRangeM: shot.vacRange,
    hit: !!shot.strike,
    outcome: shot.strike?.outcome ?? 'GROUND IMPACT',
    windMs: B.windSpeed().toFixed(1),
    windDeg: Math.round(((B.windHeading() * 180) / Math.PI + 360) % 360),
    mode: shot.mode,
    ammo: shot.ammo,
  };
  const pos = shot.points.at(-1);
  if (shot.mode === 'burst') {
    for (const other of targets) {
      if (!other.alive || other === contact?.target) continue;
      const d = other.bounds.distanceToPoint(pos);
      const damage = (B.splashDamage(shot.caliber, d) * 8) / B.PHYS.ARMOR[other.tier];
      if (damage > 0) {
        hit(other, damage, other.bounds.clampPoint(pos, new THREE.Vector3()));
        report.hit = true;
        report.outcome = 'SPLASH';
        target = other;
      }
    }
  }
  report.entryMs = shot.strike ? Math.round(shot.strike.speed) : null;
  report.target = target.name;
  report.tier = target.tier;
  report.integrity = Math.round((100 * target.hp) / target.maxHp);
  const vel = new THREE.Vector3().copy(shot.vel);
  const { x, z } = pos;
  const ground = range.height(x, z);
  if (shot.air) {
    report.outcome = report.hit ? 'AIRBURST · SPLASH' : 'AIRBURST';
    report.altitude = Math.round(pos.y - ground);
  }
  const normal = new THREE.Vector3(
    range.height(x - 1, z) - range.height(x + 1, z),
    2,
    range.height(x, z - 1) - range.height(x, z + 1, z),
  ).normalize();
  const style = impactStyle(shot.caliber, shot.mode, vel, contact?.normal ?? normal);
  const earth = !shot.air && !contact && pos.y <= ground + 0.05;
  style.air = !!shot.air;
  if (contact) Object.assign(style, surfaceStyle(style, target, contact.normal, shot.ammo));
  if (earth) {
    craters.show(pos, vel, style);
    const label = '#' + craters.count + ' · ' + shot.caliber + ' mm · ' + fmtRange(report.rangeM);
    sites.push({ pos, vel, label, scale: Math.max(0.042, style.radius * style.stretch * 0.032) });
    $('crater-list').add(new Option(label, String(sites.length - 1)));
    $('crater-list').value = String(sites.length - 1);
    $('crater-review').hidden = false;
  }
  blasts.impact(pos, ground, vel, style);
  sound.hit(style.scale, shot === latest);
  if (shot === latest) {
    report.groundAngle = earth ? Math.round(style.angle) : null;
    impactReview = shot.strike ?? (report.hit ? { target } : null);
    state.report = report;
    state.followDelay = 0;
    state.impactHold = 5.4 + style.duration;
    // A shot can finish well behind the target. Keep its collapse in the cut.
    if (!shot.cutToTarget && rig.mode !== 'map' && workshop.hidden) {
      if (contact)
        rig.setMode('impact', { pos: targetCenter(target), vel, scale: impactFraming(target), target: true });
      else if (shot.air) {
        const midpoint = pos.clone();
        midpoint.y = (pos.y + ground) * 0.5;
        rig.setMode('impact', {
          pos: midpoint,
          vel,
          target: true,
          scale: Math.max(0.27, (pos.y - ground) * 0.023, style.zoom * 0.36),
        });
      } else rig.setMode('impact', { pos, vel, scale: style.zoom });
    }
  }
  refreshUI();
}
function removeShot(index) {
  const shot = state.shots[index];
  scene.remove(shot.mesh);
  shot.mesh.traverse((child) => {
    child.geometry?.dispose();
    child.material?.dispose();
    if (child.isInstancedMesh) child.dispose();
  });
  state.shots.splice(index, 1);
}
function reset() {
  for (const key in layKeys) layKeys[key] = false;
  orbitDrag = null;
  state.trigger = state.fallback = false;
  targets.forEach((target) => {
    if (!target.damaged) return;
    const materials = new Set();
    target.group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    materials.forEach((m) => m.dispose());
    scene.remove(target.group);
    Object.assign(target, makeTarget(specs[target.id], target.id));
  });
  impactReview = null;
  while (state.shots.length) removeShot(state.shots.length - 1);
  blasts.clear();
  craters.clear();

  sites.length = 0;
  $('crater-list').replaceChildren();
  $('crater-review').hidden = true;
  state.debris.forEach(({ mesh, body }) => {
    physics.removeRigidBody(body);
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  state.shots = [];

  state.debris = [];
  state.cases.forEach(({ mesh }) => {
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  state.cases = [];
  physicsTime = 0;
  state.selected = 0;
  state.rounds = state.magazine;
  state.score = 0;
  state.hits = 0;
  state.fastService = false;
  state.cycle = 0;
  state.reload = 0;
  state.temp = 0;
  state.queued = false;
  state.yawVel = 0;
  state.pitchVel = 0;
  state.warned = '';
  state.aimKey = '';
  state.outKey = '';
  state.report = null;
  slide.reset();
  barrel.position.z = 0;
  sound.clear();
  state.plotHold = 0;
  state.impactHold = 0;
  state.followDelay = 0;
  state.manual = false;
  if (state.paused) togglePause();
  clearTrail();
  rig.setMode('aim');
  rollWind();
  announce('RANGE RESET · NEW WIND');
  rebuildStats();
  refreshUI();
}
const fmtKg = (kg) =>
  kg >= 1000
    ? `${(kg / 1000).toFixed(1)} t`
    : kg >= 100
      ? `${kg.toFixed(0)} kg`
      : kg >= 10
        ? `${kg.toFixed(1)} kg`
        : `${kg.toFixed(2)} kg`;
const fmtEnergy = (kj) =>
  kj >= 1e6 ? `${(kj / 1e6).toFixed(2)} GJ` : kj >= 1000 ? `${(kj / 1000).toFixed(1)} MJ` : `${Math.round(kj)} kJ`;
const fmtRange = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
function refreshDerived() {
  const b = state.build;
  const windDeg = Math.round(((B.windHeading() * 180) / Math.PI + 360) % 360);
  const rows = [
    ['PROJECTILE', fmtKg(b.activeMass)],
    ['ROUND', fmtKg(B.roundMass(state.caliber, state.mode))],
    ['MUZZLE VELOCITY', `${Math.round(b.activeVelocity)} m/s`],
    ['MUZZLE ENERGY', fmtEnergy(0.0005 * b.activeMass * b.activeVelocity ** 2)],
    [
      'RECOIL IMPULSE',
      `${((B.recoilImpulse(state.caliber, state.barrel, state.mode) * b.speedScale) / 1000).toFixed(1)} kN·s`,
    ],
    ['RECOIL MARGIN', `${Math.round(100 * (b.recoilRatio - 1))}%`],
    ['BARREL MASS', fmtKg(b.barrelKg)],
    ['TURRET MASS', `${b.turretT.toFixed(1)} t`],
    ['INERTIA', `${Math.round(b.inertiaYaw / 1000)}k kg·m²`],
    ['TRAVERSE ACCEL', `${Math.round(b.traverseAccelRad * 57.2958)}°/s²`],
    ['MAX TRAVERSE', `${Math.round(b.maxTraverseRad * 57.2958)}°/s`],
    ['ELEVATION', b.elevStalled ? 'OVERLOAD' : 'OK'],
    ['SHOT CYCLE', `${b.activeCycle.toFixed(2)} s`],
    ['SUSTAINED ROF', `${b.activeRate < 10 ? b.activeRate.toFixed(1) : Math.round(b.activeRate)} rpm`],
    ['EFFECTIVE RANGE', fmtRange(b.activeRange)],
    ['BARREL SAG', `${(b.sagM * 1000).toFixed(0)} mm`],
    ['WIND', `${B.windSpeed().toFixed(1)} m/s @ ${windDeg}°`],
  ];
  document.querySelector('#derived-stats').innerHTML = rows
    .map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`)
    .join('');
}
function refreshReport() {
  const el = document.querySelector('#shot-report');
  const r = state.report;
  $('report-btn').hidden = !r;
  $('damage-review').hidden = !impactReview;
  $('entry-view').hidden = !impactReview?.point;
  $('entry-view').textContent = impactReview?.exit ? 'Entry' : 'Contact';
  $('exit-view').hidden = !impactReview?.exit;
  if (refreshReport.last === r) return;
  refreshReport.last = r;
  if (!r) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'grid';
  const rows = [
    ['TARGET', r.target + ' · ' + r.tier],
    ['INTEGRITY', r.integrity + '%'],
    ['ROUND', rounds[r.ammo].name],
    ...(r.air || r.altitude ? [['BURST HEIGHT', r.altitude + ' m']] : []),
    ['MUZZLE / LAUNCH', `${r.muzzleMs} / ${r.launchMs} m/s`],
    ['MAX ALTITUDE', fmtRange(r.apexM)],
    ['FLIGHT TIME', `${r.flightS} s`],
    ['AIMED RANGE', fmtRange(r.aimedM)],
    ['ACTUAL RANGE', fmtRange(r.rangeM)],
    ['VACUUM RANGE', fmtRange(r.vacRangeM)],
    ['DEVIATION', `${r.deviationM} m`],
    ...(r.outcome === 'THROUGH' ? [['ENTRY VELOCITY', r.entryMs + ' m/s']] : []),
    ['IMPACT VELOCITY', `${r.impactMs} m/s`],
    ['GROUND ANGLE', r.groundAngle === null ? 'ABOVE GROUND' : r.groundAngle + '°'],
    ['IMPACT ENERGY', `${r.energyMJ} MJ`],
    ['WIND', `${r.windMs} m/s @ ${r.windDeg}°`],
  ];
  el.innerHTML =
    `<div class="report-title">${r.outcome}</div>` +
    rows.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('');
}
let windHudKey = '';
function refreshWindHud() {
  const speed = B.windSpeed();
  const deg = Math.round(((B.windHeading() * 180) / Math.PI + 360) % 360);
  const key = `${speed.toFixed(1)}|${deg}`;
  if (key === windHudKey) return;
  windHudKey = key;
  const screenDeg = Math.round(((Math.atan2(B.PHYS.WIND.x, -B.PHYS.WIND.z) * 180) / Math.PI + 360) % 360);
  document.querySelector('#wind-arrow').style.transform = `rotate(${screenDeg - 90}deg)`;
  document.querySelector('#wind-speed').textContent = `${speed.toFixed(1)} m/s`;
}
const updateTelemetry = createTelemetry();
let lastAlert;
function refreshStatus() {
  updateTelemetry(state, targets, rig.mode, !workshop.hidden);
  const issue =
    rig.mode === 'aim' && targets[state.selected].alive
      ? stationWarning(state, B.PHYS.HEAT_LOCK, B.PHYS.REC_OVERLOAD)
      : null;
  if (lastAlert !== issue?.[0]) {
    lastAlert = issue?.[0];
    $('alert').hidden = !issue;
    if (issue) {
      $('alert').firstElementChild.textContent = issue[0];
      const action = {
        'Feed empty': ['Reload', reload],
        Paused: ['Resume', togglePause],
        'Barrel overheated': [
          'Cool ×60',
          () => {
            state.fastService = true;
          },
        ],
        'Target out of range': ['Next target', nextTarget],
      }[issue[0]];
      $('resolve').hidden = !action;
      $('alert').querySelector('span').textContent = issue[1];
      if (action) {
        $('resolve').textContent = action[0];
        $('resolve').onclick = action[1];
      }
    }
  }
  refreshWindHud();
  document.querySelector('#score').textContent = state.score;
  document.querySelector('#hit-count').textContent = state.hits;
  document.querySelector('#targets-left').textContent = targets.filter((target) => target.alive).length;
  document.querySelector('#ammo-count').textContent = `${state.rounds} / ${state.magazine}`;
  const ammo = state.rounds + '/' + state.magazine;
  if ($('ammo-fill').dataset.key !== ammo) {
    $('ammo-fill').dataset.key = ammo;
    $('ammo-fill').innerHTML = Array.from(
      { length: state.magazine },
      (_, i) => '<i class="' + (i < state.rounds ? 'loaded' : '') + '"></i>',
    ).join('');
  }
  const target = targets[state.selected];
  const empty = !target.alive;
  const unavailable = !state.manual && !state.aim && !!state.outKey;
  $('cool').setAttribute('aria-pressed', String(state.fastService));
  $('cool-label').textContent = state.fastService ? 'Cooling ×60' : 'Barrel heat';
  $('cool-rate').textContent = state.fastService ? '×1' : '×60';
  $('station').textContent = variant + ' / ' + state.caliber + ' MM';
  $('weapon-status').textContent = state.paused
    ? 'Paused'
    : empty
      ? 'Range cleared'
      : state.reload > 0
        ? 'Reloading ' + state.reload.toFixed(1) + ' s'
        : state.cycle > 0
          ? 'Cycling ' + state.cycle.toFixed(1) + ' s'
          : !state.rounds
            ? 'Empty'
            : state.temp >= B.PHYS.HEAT_LOCK
              ? 'Cooling'
              : unavailable
                ? 'Out of range'
                : state.queued
                  ? 'Aligning…'
                  : state.manual
                    ? 'AZ ' +
                      ((-state.yaw * 180) / Math.PI).toFixed(1) +
                      '°  EL ' +
                      ((state.pitch * 180) / Math.PI).toFixed(1) +
                      '°'
                    : 'Ready to fire';
  $('fire').disabled =
    state.reload > 0 ||
    state.paused ||
    (!empty && (state.temp >= B.PHYS.HEAT_LOCK || (state.build.elevStalled && !state.manual)));
  $('fire').querySelector('strong').textContent = empty
    ? 'Reset'
    : !state.rounds
      ? 'Reload'
      : state.build.elevStalled && !state.manual
        ? 'Locked'
        : 'Fire';

  $('shot-type').textContent = rounds[state.ammo].name;
  $('home').classList.toggle('active', rig.mode !== 'map' && workshop.hidden);
  $('map-btn').classList.toggle('active', rig.mode === 'map');
  const cinematic = ['impact', 'plot', 'follow'].includes(rig.mode);
  wrap.classList.toggle('cinematic', cinematic);
  if (rig.mode === 'follow' && latest) {
    const speed = Math.round(Math.hypot(latest.vel.x, latest.vel.y, latest.vel.z));
    $('view').textContent =
      (latest.slowExit && latest.screenAge < 1.48 ? 'MUZZLE CAM · SLOW   /   ' : 'SHELL CAM   /   ') +
      speed +
      ' m/s · M' +
      airMach(latest.vel).toFixed(2) +
      '   ·   ALT ' +
      fmtRange(latest.pos.y) +
      '   ·   T+' +
      (latest.age < 0.01 ? (latest.age * 1000).toFixed(1) + ' ms' : latest.age.toFixed(1) + ' s');
  } else if (rig.inspection) {
    $('view').textContent = (rig.inspection.target ? '' : 'CRATER ') + rig.inspection.label;
  } else if (rig.mode === 'impact' && !state.report && latest?.strike) {
    $('view').textContent = latest.strike.target.name + ' · ' + latest.strike.outcome;
  } else if (cinematic && state.report) {
    const r = state.report;
    $('view').textContent =
      rig.mode === 'impact'
        ? r.outcome + '   /   ' + r.impactMs + ' m/s'
        : 'FLIGHT PATH   /   ' + fmtRange(r.rangeM) + '   ·   ' + r.flightS + ' s';
  } else $('view').textContent = '';
  document.querySelector('#heat-count').textContent = `${Math.round(state.temp)}%`;
  document.querySelector('#heat-fill').style.width = `${state.temp}%`;
}
const fmtHp = (h) => (Number.isInteger(h) ? h : h.toFixed(1));
const mapGroup = new THREE.Group();
mapGroup.visible = false;
scene.add(mapGroup);
function labelSprite(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(13, 25, 34, 0.85)';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(1, 1, 254, 62);
  ctx.fillStyle = color;
  ctx.font = '700 26px DM Sans, Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }),
  );
  sprite.scale.set(1400, 350, 1);
  return sprite;
}
specs.forEach((spec, id) => {
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(430, 560, 48),
    new THREE.MeshBasicMaterial({ color: spec.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(spec.x, 4, spec.z);
  mapGroup.add(marker);
  const button = document.createElement('button');
  button.className = 'map-label';
  button.textContent = spec.name;
  button.title = fmtRange(spec.rangeM);
  button.onclick = () => selectTarget(id, true);
  $('map-labels').append(button);
  targets[id].mapLabel = button;
  targets[id].mapRing = marker;
});
const ringGroup = new THREE.Group();
mapGroup.add(ringGroup);
for (let km = 5; km <= 30; km += 5) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * km * 1000, 2, 5.5 + Math.sin(a) * km * 1000));
  }
  const ring = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: '#4a6d76', transparent: true, opacity: 0.4 }),
  );
  ringGroup.add(ring);
  const lab = labelSprite(`${km} km`, '#8ca9af');
  lab.scale.set(700, 175, 1);
  lab.position.set(km * 1000, 30, 5.5);
  ringGroup.add(lab);
}
const effRing = new THREE.Mesh(
  new THREE.RingGeometry(0.994, 1.006, 160),
  new THREE.MeshBasicMaterial({ color: '#35e2c6', side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
);
effRing.rotation.x = -Math.PI / 2;
effRing.position.set(0, 6, 5.5);
mapGroup.add(effRing);
const turretMarker = new THREE.Mesh(
  new THREE.CircleGeometry(320, 32),
  new THREE.MeshBasicMaterial({ color: '#e6f2f0', side: THREE.DoubleSide }),
);
turretMarker.rotation.x = -Math.PI / 2;
turretMarker.position.set(0, 4, 5.5);
mapGroup.add(turretMarker);
const turretLabel = labelSprite('TURRET', '#e6f2f0');
turretLabel.position.set(0, 2600, 5.5);
mapGroup.add(turretLabel);
function enterMap() {
  const box = new THREE.Box3();
  box.expandByPoint(new THREE.Vector3(0, 0, 5.5));
  for (const t of targets) box.expandByPoint(new THREE.Vector3(t.x, 0, t.z));
  const center = box.getCenter(new THREE.Vector3());
  center.y = 0;
  const extent = 1.24 * Math.max(box.min.distanceTo(box.max) / 2, 8000) + 3000;
  rig.setMode('map', { center, extent });
}
function toggleMap() {
  setWorkshop(false);
  if (rig.mode === 'map') rig.setMode('aim');
  else enterMap();
}
function refreshUI() {
  refreshStatus();
  const current = targets[state.selected];
  $('name').textContent = current.name;
  $('number').textContent = '0' + (current.id + 1);
  $('distance').textContent = fmtRange(current.rangeM) + '  ·  ' + fmtHp(current.hp) + '/' + current.maxHp + ' HP';
  targetList.innerHTML = targets
    .map(
      (target) =>
        `<div class="target-row"><button class="target-item ${target.id === state.selected ? 'selected' : ''} ${target.alive ? '' : 'cleared'}" data-id="${target.id}" ${target.alive ? '' : 'disabled'}><span class="target-swatch" style="--swatch:${target.color}"></span><span class="target-name">${target.name}<small>${target.tier} · ${(target.rangeM / 1000).toFixed(1)} km · ${fmtHp(target.hp)}/${target.maxHp} integrity</small></span><span class="target-arrow">${target.alive ? '↗' : '✓'}</span></button><button class="inspect-target" data-inspect="${target.id}">Inspect</button></div>`,
    )
    .join('');
}
targetList.addEventListener('click', (event) => {
  const inspect = event.target.closest('[data-inspect]');
  if (inspect) {
    $('targets').close();
    inspectTarget(targets[+inspect.dataset.inspect]);
    return;
  }
  const button = event.target.closest('[data-id]');
  if (button) selectTarget(Number(button.dataset.id));
});
let orbitDrag = null;
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('pointerdown', (event) => {
  orbitDrag = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
window.addEventListener('pointermove', (event) => {
  if (!orbitDrag) return;
  rig.orbit((event.clientX - orbitDrag.x) * 0.006, (event.clientY - orbitDrag.y) * 0.006);
  orbitDrag = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener('lostpointercapture', () => {
  orbitDrag = null;
});
window.addEventListener('pointerup', () => {
  orbitDrag = null;
});
canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    rig.zoomBy(Math.exp(event.deltaY * 0.0012));
  },
  { passive: false },
);
document.querySelector('#reset-btn').addEventListener('click', reset);
function modifyBuild(geometry = true) {
  state.trigger = state.queued = state.manual = state.fallback = false;
  state.warned = state.aimKey = state.outKey = '';
  state.aim = null;
  if (geometry) {
    rebuildBarrel();
    resize();
  }
  rebuildStats();
  refreshAim();
  refreshUI();
}
function fit(bore, length, feed) {
  state.caliber = bore;
  state.barrel = length;
  state.feed = feed;
  $('caliber').value = bore;
  $('caliber-value').textContent = bore + ' mm';
  $('barrel').value = length;
  $('barrel-value').textContent = length.toFixed(1) + ' m';
  syncFeed();
  modifyBuild();
}
for (const [i, preset] of presets.entries()) $('loadout').add(new Option(preset.name, String(i)));
$('loadout').onchange = () => {
  if (!$('loadout').value) return;
  const preset = presets[+$('loadout').value];
  fit(preset.bore, preset.length, preset.feed);
};
$('profile').onchange = () => {
  state.profile = $('profile').value;
  modifyBuild();
};
$('charge').oninput = () => {
  state.charge = +$('charge').value;
  modifyBuild(false);
};
$('feed').onchange = () => {
  $('loadout').value = '';
  state.feed = $('feed').value;
  syncFeed();
  modifyBuild(false);
};
document.querySelectorAll('.mode').forEach(
  (button) =>
    (button.onclick = () => {
      state.ammo = button.dataset.mode;
      state.mode = rounds[state.ammo].mode;
      $('ammo-description').textContent = rounds[state.ammo].description;
      document.querySelectorAll('.mode').forEach((item) => item.classList.toggle('active', item === button));
      modifyBuild(false);
    }),
);
for (const key of ['caliber', 'barrel', 'magazine']) {
  $(key).oninput = () => {
    state[key] = +$(key).value;
    if (key === 'magazine') {
      syncFeed();
      modifyBuild(false);
      return;
    }
    $('loadout').value = '';
    $(key + '-value').textContent = key === 'barrel' ? state.barrel.toFixed(1) + ' m' : state.caliber + ' mm';
    if (key === 'caliber') syncFeed();
    modifyBuild();
  };
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else wrap.requestFullscreen?.();
}
document.querySelector('#fullscreen-btn').addEventListener('click', toggleFullscreen);
document.querySelector('#map-btn').addEventListener('click', toggleMap);
for (const btn of document.querySelectorAll('[data-bore]'))
  btn.onclick = () => {
    $('loadout').value = '';
    const bore = +btn.dataset.bore;
    fit(bore, Number(btn.dataset.length) || state.barrel, bore < 50 ? 'belt' : 'semi');
  };
const workshop = $('workshop');
const workshopButtons = document.querySelectorAll('[data-workshop]');
function setWorkshop(open) {
  if (open === !workshop.hidden) return;
  if (open) {
    state.trigger = state.queued = false;
    state.followDelay = state.plotHold = state.impactHold = 0;
    if (rig.mode !== 'aim') rig.setMode('aim');
  }
  const restore = !open && workshop.contains(document.activeElement);
  workshop.hidden = !open;
  wrap.classList.toggle('editing', open);
  for (const button of workshopButtons) {
    button.classList.toggle('active', open);
    button.setAttribute('aria-expanded', String(open));
  }
  if (restore) workshopButtons[0].focus({ preventScroll: true });
  resize();
  updateCamera(0);
  refreshStatus();
}
for (const button of workshopButtons) button.onclick = () => setWorkshop(workshop.hidden);
workshop.querySelector('.close').onclick = () => setWorkshop(false);
const layKeys = {};
$('home').onclick = () => {
  setWorkshop(false);
  state.followDelay = 0;
  rig.setMode('aim');
};
$('skip').onclick = $('home').onclick;
$('next').onclick = $('cycle').onclick = nextTarget;
$('previous').onclick = () => {
  for (let i = 1; i <= targets.length; i++) {
    const id = (state.selected + targets.length - i) % targets.length;
    if (targets[id].alive) return selectTarget(id);
  }
};
$('cool').onclick = () => {
  if (!state.temp && !state.reload && !state.cycle) return announce('BARREL COLD');
  state.fastService = !state.fastService;
  announce(state.fastService ? 'COOLING + RELOAD ×60' : 'NORMAL TIME');
  refreshUI();
};
$('pause').onclick = togglePause;
$('reload').onclick = $('refill').onclick = () =>
  state.rounds === state.magazine ? announce('MAGAZINE FULL') : reload();
function pressFire() {
  if (state.paused) return;
  if (!targets[state.selected].alive) return reset();

  if (rig.mode === 'map') rig.setMode('aim');
  if (state.queued) return;
  requestFire();
  state.trigger = automatic(state.feed) && state.queued;
}
function releaseTrigger() {
  state.trigger = false;
}
$('fire').onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  $('fire').setPointerCapture(e.pointerId);
  pressFire();
};
$('fire').onclick = (e) => {
  if (!e.detail) {
    pressFire();
    releaseTrigger();
  }
};
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  $('fire').addEventListener(name, releaseTrigger);
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') releaseTrigger();
  layKeys[e.code] = false;
});
window.addEventListener('blur', () => {
  releaseTrigger();
  state.queued = false;
  for (const key in layKeys) layKeys[key] = false;
  orbitDrag = null;
});
window.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return;
  const key = event.code;
  if (!workshop.hidden) {
    if (key === 'Escape') return setWorkshop(false);
    if (key === 'Tab' || (key !== 'Space' && workshop.contains(event.target))) return;
  }
  if (key === 'Tab' && event.shiftKey) return;
  if (['Space', 'Tab'].includes(key)) event.preventDefault();
  if (event.repeat) return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(key)) {
    if (!state.manual) {
      state.manualYaw = state.yaw;
      state.manualPitch = state.pitch;
      state.manual = true;
      state.queued = false;
    }
    adjustAim(state, key, 0, 0);
    layKeys[key] = 0;
  }
  const action = {
    Space: pressFire,
    Tab: nextTarget,
    KeyV: () => inspectTarget(targets[state.selected]),
    KeyR: reload,
    KeyF: toggleFullscreen,
    KeyM: toggleMap,
    KeyP: togglePause,
    KeyC: $('cool').onclick,
    Escape: $('home').onclick,
  };
  action[key]?.();
});
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function updateCamera(dt) {
  const followShot = state.shots.at(-1);
  const _followVel = updateCamera._v ?? (updateCamera._v = new THREE.Vector3());
  mapGroup.visible = rig.mode === 'map';
  if (rig.mode === 'follow' && followShot)
    rig.update(dt, {
      pos: followShot.mesh.position,
      exitAge: followShot.slowExit ? followShot.screenAge : null,
      scale: followShot.mesh.scale.x * Math.sqrt(followShot.mesh.userData.aspect / 3.5),
      vel: _followVel.set(followShot.vel.x, followShot.vel.y, followShot.vel.z),
    });
  else if (rig.mode === 'plot') rig.update(dt, { points: state.trailPts });
  else rig.update(dt, null);
  if (rig.mode === 'aim' && !reducedMotion.matches) slide.shake(camera);
  const tracked = rig.mode === 'follow' ? followShot : null;
  const mach = tracked ? airMach(tracked.vel) : 0;
  sound.camera(rig.mode, mach);
  if (tracked && mach > 1 && !tracked.crackPlayed && !state.paused) {
    tracked.crackPlayed = true;
    sound.crack();
  }
}
function togglePause() {
  releaseTrigger();
  state.paused = !state.paused;
  sound.pause(state.paused);
  $('pause').innerHTML = icon(state.paused ? 'play' : 'pause');
  $('pause').title = state.paused ? 'Resume (P)' : 'Pause (P)';
  $('pause').setAttribute('aria-label', $('pause').title);
  announce(state.paused ? 'SIMULATION PAUSED' : 'RESUMED');
}
function update(dt) {
  if (state.paused) {
    updateCamera(0);
    document.querySelector('#impact-toast').textContent = state.toastTime > 0 ? state.toast : '';
    refreshReport();
    refreshStatus();
    return;
  }
  const muzzleTime = latest?.slowExit && latest.screenAge < 1.48 && state.shots.includes(latest);
  const fxDt = muzzleTime ? dt * 0.13 : dt;
  range.fx.update(fxDt, B.PHYS.WIND);
  blasts.update(fxDt, B.PHYS.WIND);
  for (const target of targets) {
    if (!target.damaged) continue;
    if (target.mobile) {
      updateVehicle(target, dt);
      continue;
    }
    const dust = updateBuilding(target, dt);
    if (dust) {
      for (const p of dust)
        blasts.collapse(
          target.group.localToWorld(p.clone()),
          target.kind === 'tower' ? (Math.abs(p.x) > 9 ? 1.75 : 1.14) : target.kind === 'hangar' ? 1.42 : 0.96,
          target.kind,
          p.y > 0,
        );
    }
  }
  if (stepService(state, dt)) {
    state.rounds = state.magazine;
    rebuildStats();
    announce('MAGAZINE READY');
  }
  state.toastTime = Math.max(0, state.toastTime - dt);
  barrel.position.z = slide.step(fxDt);
  if (!state.manual) refreshAim();
  const target = targets[state.selected];
  if (
    state.trigger &&
    !state.queued &&
    state.cycle === 0 &&
    !state.reload &&
    state.rounds &&
    state.temp < B.PHYS.HEAT_LOCK
  )
    requestFire();
  const prevYaw = state.yaw,
    prevPitch = state.pitch;
  if (state.manual && !state.queued) {
    for (const key in layKeys) {
      if (layKeys[key] === false) continue;
      adjustAim(state, key, layKeys[key], dt);
      layKeys[key] += dt;
    }
  }
  const desiredYaw = state.manual ? state.manualYaw : state.aim?.yaw;
  const desiredPitch = state.manual ? state.manualPitch : state.aim?.pitch;
  if ((state.manual || (target?.alive && state.aim)) && desiredYaw !== undefined) {
    const errYaw = wrapPi(desiredYaw - state.yaw);
    const errPitch = desiredPitch - state.pitch;
    const yawCtl = slewAxis(errYaw, state.yawVel, state.driveYaw, 0, dt);
    const gravity = B.gravityMoment(state.barrel, state.caliber, state.pitch) * state.build.gravityScale;
    const pitchCtl = slewAxis(errPitch, state.pitchVel, state.driveElev, gravity, dt);
    state.yawVel = yawCtl.vel;
    state.yaw += state.yawVel * dt;
    if (pitchCtl.blocked) {
      state.pitchVel = Math.max(0, state.pitchVel - dt * 2);
      state.pitch = Math.max(-0.02, state.pitch - dt * 0.01);
      if (state.warned !== 'stall') {
        announce('ELEVATION OVERLOAD');
        state.warned = 'stall';
      }
    } else {
      state.pitchVel = pitchCtl.vel;
      state.pitch += state.pitchVel * dt;
    }
    azimuth.rotation.y = state.yaw;
    pivot.rotation.x = state.pitch;
    const yawGate = 0.0006;
    const pitchGate = state.build.elevStalled ? 1.2 : 0.0006;
    const settled = Math.abs(state.yawVel) < 0.06 && Math.abs(state.pitchVel) < 0.06;
    const aligned = Math.abs(errYaw) < yawGate && Math.abs(errPitch) < pitchGate;
    if (state.queued && state.cycle === 0 && state.reload === 0 && settled && aligned) fire();
  }
  sound.mechanics(state, (state.yaw - prevYaw) / dt, (state.pitch - prevPitch) / dt);
  for (let i = state.shots.length - 1; i >= 0; i--) {
    const shot = state.shots[i];
    // Ease into the last few metres in slow motion so the approach reads on screen.
    const approach = shot.vel.y < 0 ? THREE.MathUtils.smoothstep(shot.pos.y, 15, 120) : 1;
    shot.screenAge += dt;
    // Stretch the first few milliseconds without altering launch speed or drag.
    // The exit cut spans a similar number of projectile lengths for each bore.
    const nearTarget = targets[shot.targetId].bounds.distanceToPoint(shot.pos);
    const clearance = shot.vel.y < 0 ? Math.max(0, shot.pos.y - range.height(shot.pos.x, shot.pos.z)) : Infinity;
    const approachDistance = Math.min(nearTarget, clearance * 12);
    const trackingRate = THREE.MathUtils.lerp(
      0.15,
      THREE.MathUtils.lerp(0.42, shot.timeScale, approach),
      THREE.MathUtils.smoothstep(approachDistance, 12, 135),
    );
    const ramp = shot.slowExit ? THREE.MathUtils.smoothstep(shot.screenAge, 1.48, 2.26) : 1;
    const exitRate = (shot.caliber * 0.005) / shot.v0Launch;
    const simDt = dt * THREE.MathUtils.lerp(exitRate, trackingRate, ramp ** 3);
    shot.age += simDt;
    shot.remain += simDt;
    let contact = null,
      landed = false;
    while (shot.remain > 0) {
      // Resolve the lip and floor of older hits even at accelerated playback.
      const p = shot.pos;
      const near = craters.count && p.y - range.height(p.x, p.z) < 8;
      const h = Math.min(
        0.02,
        shot.remain,
        near ? 0.18 / Math.max(1, Math.hypot(shot.vel.x, shot.vel.y, shot.vel.z)) : Infinity,
      );
      beforeStep.copy(p);
      B.stepFlight(shot, h);
      shot.remain -= h;
      contact = firstContact(targets, beforeStep, p, shot.passed);
      // Schedule the exit only when the round reaches the far face.
      if (shot.pendingExit) {
        const { point, style } = shot.pendingExit;
        const v = new THREE.Vector3().copy(shot.vel);
        if (new THREE.Vector3().subVectors(p, point).dot(v) >= 0) {
          blasts.impact(point, range.height(point.x, point.z), v, style);
          shot.pendingExit = null;
        }
      }
      const end = contact?.point ?? p;
      const floor = groundCrossing(beforeStep, end, range.height);
      // Airburst is a preset game effect. Manual rounds burst on descent.
      let air = null;
      if (shot.ammo === 'airburst' && shot.vel.y < 0) {
        const t = targets[shot.targetId];
        const level = shot.manual ? range.height(p.x, p.z) + 8 : t.bounds.max.y + 6;
        if (beforeStep.y > level && end.y <= level)
          air = new THREE.Vector3().lerpVectors(beforeStep, end, (beforeStep.y - level) / (beforeStep.y - end.y));
      }
      if (air) {
        shot.air = true;
        contact = null;
      }

      if (!floor && !contact && !air) continue;
      if (floor) {
        contact = null;
        landed = true;
      }
      const point = air ?? floor ?? contact.point;
      const unused = h * (1 - beforeStep.distanceTo(point) / Math.max(1e-9, beforeStep.distanceTo(p)));
      Object.assign(p, { x: point.x, y: point.y, z: point.z });
      shot.remain += Math.max(0, unused);
      if (contact && resolveSurface(shot, contact)) {
        shot.points.push(point.clone());
        contact = null;
        continue;
      }
      shot.age -= shot.remain;
      shot.remain = 0;
    }
    if (shot.pos.y > shot.apexY) shot.apexY = shot.pos.y;
    shot.trailAcc += simDt;
    if (shot.trailAcc >= 0.07 && shot.pos.y > 0) {
      shot.trailAcc = 0;
      shot.points.push(new THREE.Vector3(shot.pos.x, shot.pos.y, shot.pos.z));
    }
    shot.mesh.position.set(shot.pos.x, shot.pos.y, shot.pos.z);
    const speed = Math.hypot(shot.vel.x, shot.vel.y, shot.vel.z);
    if (speed > 1) {
      _dir.set(shot.vel.x / speed, shot.vel.y / speed, shot.vel.z / speed);
      shot.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), _dir);
      shot.mesh.rotateZ(shot.age * 1.15 + (shot.slowExit ? Math.min(shot.screenAge, 1.8) * 1.65 : 0));
    }
    if (shot.air || contact || landed || shot.age > 220) {
      const last = shot.points.at(-1);
      const impact = new THREE.Vector3(shot.pos.x, shot.pos.y, shot.pos.z);
      if (last.distanceToSquared(impact) < 0.001) last.copy(impact);
      else shot.points.push(impact);
      if (shot === latest) trace.update(shot.points);
      removeShot(i);
      finishShot(shot, contact);
    }
  }
  updateCases(dt);
  if (state.followDelay > 0 && !state.trigger) {
    state.followDelay -= dt;
    if (state.followDelay <= 0 && state.shots.includes(latest) && rig.mode === 'aim') rig.setMode('follow');
  }
  if (state.plotHold > 0) {
    state.plotHold -= dt;
    if (state.plotHold <= 0 && rig.mode === 'plot') rig.setMode('aim');
  }
  if (state.impactHold > 0) {
    state.impactHold -= dt;
    if (state.impactHold <= 0 && rig.mode === 'impact') overview(5);
  }
  updateCamera(dt);
  physicsTime += dt;
  while (physicsTime >= physics.timestep) {
    physics.step();
    physicsTime -= physics.timestep;
  }
  state.debris.forEach(({ mesh, body }) => {
    const position = body.translation();
    const rotation = body.rotation();
    mesh.position.set(position.x, position.y, position.z);
    mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  });
  document.querySelector('#impact-toast').textContent = state.toastTime > 0 ? state.toast : '';
  refreshReport();
  refreshStatus();
}
function resize() {
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (
    resize.editing !== !workshop.hidden ||
    resize.platform !== variant ||
    (!workshop.hidden && resize.tube !== state.barrel) ||
    resize.w !== width ||
    resize.h !== height ||
    resize.ratio !== renderer.getPixelRatio() ||
    canvas.width !== Math.floor(width * renderer.getPixelRatio()) ||
    canvas.height !== Math.floor(height * renderer.getPixelRatio())
  ) {
    resize.editing = !workshop.hidden;
    resize.platform = variant;
    resize.tube = state.barrel;
    resize.w = width;
    resize.h = height;
    resize.ratio = renderer.getPixelRatio();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const distance =
      (variant === 'Atlas' ? 1.12 : 1) *
      (workshop.hidden ? Math.max(1.17, 1.18 / camera.aspect) : Math.max(0.86, 1.11 / camera.aspect));
    aimPos.set(-5.17 * distance, 1.45 + 0.78 * distance, 5.5 + 6.45 * distance);
    aimLook.set(0, 1.83, 5.5);
    if (!workshop.hidden) {
      const scale = distance * (1 + Math.max(0, state.barrel - 4) * 0.099);
      aimPos.set(-7.7 * scale, 1.7 + 2.32 * scale, 5.5 + 4.5 * scale);
      aimLook.set(0, 1.65, 4.55 - Math.max(0, state.barrel - 4) * 0.36);
    }
    rig.setAimView(aimPos, aimLook);
    range.resize(width, height);
    camera.updateProjectionMatrix();
  }
}
function render() {
  resize();

  trace.draw(rig.mode);
  const map = rig.mode === 'map';
  $('map-labels').hidden = !map;
  wrap.classList.toggle('mapping', map);
  targets.forEach((t) => {
    t.group.visible = !map && t.bounds.distanceToPoint(camera.position) < 4500;
  });
  focusShadows(targets.find((t) => t.bounds.distanceToPoint(camera.position) < 160));
  if (map) {
    camera.updateMatrixWorld();
    for (const t of targets) {
      const p = t.mapRing.position.clone().project(camera);
      t.mapRing.visible = t.alive;
      t.mapLabel.hidden = !t.alive || p.z > 1;
      t.mapLabel.classList.toggle('selected', t.id === state.selected);
      t.mapLabel.style.translate = t.mobile ? (t.x > 0 ? '0 -50%' : '-100% -50%') : '-50% -50%';
      t.mapLabel.style.left = 50 + 50 * p.x + '%';
      t.mapLabel.style.top = 50 - 50 * p.y + '%';
    }
  }
  range.draw(
    rig.mode,
    reducedMotion.matches ? null : state.shots.at(-1),
    state.paused,
    turretBase.userData.footprint,
  );
}
window.__scene = () => ({
  turretChildren: turretBase.children.length,
  barrelChildren: barrel.children.length,
  barrelBody: !!barrelBody,
  turretVisible: turretBase.visible,
  azimuthChildren: azimuth.children.length,
});
window.__cam = () => ({
  pos: camera.position.toArray().map((v) => Math.round(v)),
  look: rig.mode,
  target: targets[state.selected]?.name,
  yaw: Number(state.yaw.toFixed(2)),
  pitch: Number(state.pitch.toFixed(3)),
});
window.__project = (x, y, z) => {
  const v = new THREE.Vector3(x, y, z).project(camera);
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
};
window.advanceTime = (ms) => {
  const count = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < count; i++) update(1 / 60);
  render();
};
window.render_game_to_text = () =>
  JSON.stringify({
    coordinates: 'x right, y up, z toward camera; 1 unit = 1 meter, targets at km ranges',
    view: rig.mode,
    paused: state.paused,
    selected: targets[state.selected]?.name ?? null,
    score: state.score,
    hits: state.hits,
    rounds: state.rounds,
    magazine: state.magazine,
    mode: state.mode,
    ammo: state.ammo,
    caliber: state.caliber,
    barrel: state.barrel,
    cooldown: Number(state.cycle.toFixed(2)),
    reload: Number(state.reload.toFixed(2)),
    heat: Number(state.temp.toFixed(1)),
    profile: state.profile,
    charge: state.charge,
    feed: state.feed,
    trigger: state.trigger,
    serviceRate: state.fastService ? 60 : 1,
    queued: state.queued,
    wind: {
      ms: Number(B.windSpeed().toFixed(1)),
      deg: Math.round(((B.windHeading() * 180) / Math.PI + 360) % 360),
    },
    shotsInFlight: state.shots.length,
    craters: craters.count,
    recoilTravel: barrel.position.z,
    platform: variant,
    shots: state.shots.map((s) => ({
      x: Number(s.pos.x.toFixed(0)),
      y: Number(s.pos.y.toFixed(0)),
      z: Number(s.pos.z.toFixed(0)),
      speed: Number(Math.hypot(s.vel.x, s.vel.y, s.vel.z).toFixed(0)),
      mode: s.mode,
    })),
    report: state.report,
    derived: {
      projectileKg: Number(state.build.activeMass.toFixed(2)),
      muzzleMs: Math.round(state.build.activeVelocity),
      cooldownS: Number(state.build.activeCycle.toFixed(2)),
      reloadS: Number(state.build.reloadS.toFixed(2)),
      sustainedRof: Number(state.build.activeRate.toFixed(1)),
      recoilRatio: Number(state.build.recoilRatio.toFixed(2)),
      elevStalled: state.build.elevStalled,
      temp: Number(state.temp.toFixed(1)),
      effectiveRangeM: Math.round(state.build.activeRange),
    },
    debris: state.debris.map(({ body }) => {
      const p = body.translation();
      return { x: Number(p.x.toFixed(1)), y: Number(p.y.toFixed(1)), z: Number(p.z.toFixed(1)) };
    }),
    targets: targets.map(({ name, hp, maxHp, alive, rangeM }) => ({ name, hp, maxHp, alive, rangeM })),
  });
$('loading').remove();
resize();
let last = performance.now();
function frame(now) {
  const dt = Math.max(0.001, Math.min((now - last) / 1000, 0.12));
  last = now;
  const steps = Math.ceil(dt * 60);
  for (let i = 0; i < steps; i++) update(dt / steps);
  render();
  requestAnimationFrame(frame);
}
syncFeed();
rebuildStats();
rollWind();
refreshUI();
requestAnimationFrame(frame);
