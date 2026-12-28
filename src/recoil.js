import { recoilImpulse, recoilSystemMass, barrelMass, recoilRecovery } from './ballistics.js';

// A critically damped return mechanism. Each round changes momentum, leaving
// the residual speed and compression from the preceding shot intact.
export function createRecoil() {
  let x = 0,
    v = 0,
    omega = 1,
    shock = 0,
    phase = 0;
  return {
    fire(caliber, length, mode, speedRatio = 1) {
      const impulse = recoilImpulse(caliber, length, mode) * speedRatio;
      const moving = barrelMass(caliber, length) + recoilSystemMass(caliber, length);
      v += impulse / moving;
      omega = 6 / recoilRecovery(caliber, length, mode);
      shock = Math.min(2.2, shock + Math.sqrt(impulse / 3700));
      phase = 0;
      return shock;
    },
    step(dt) {
      const c = v + omega * x;
      const decay = Math.exp(-omega * dt);
      x = (x + c * dt) * decay;
      v = (v - omega * c * dt) * decay;
      phase += dt;
      shock *= Math.exp(-8.7 * dt);
      // Compress travel at the end of the visible slide on extreme game builds.
      return 0.78 * Math.tanh(x / 0.78);
    },
    shake(camera) {
      if (shock < 0.0001) return;
      camera.translateZ(shock * 0.16);
      camera.rotateX(shock * (0.013 * Math.cos(phase * 48) + 0.007 * Math.sin(phase * 117)));
      camera.rotateY(shock * 0.008 * Math.sin(phase * 71));
      camera.rotateZ(shock * 0.005 * Math.sin(phase * 56));
    },
    reset() {
      x = v = shock = phase = 0;
    },
  };
}
