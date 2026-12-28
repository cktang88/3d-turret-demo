import { MathUtils, Uniform, Vector2, Vector3, Vector4 } from 'three';
import { PHYS } from './sim/constants.js';

export function airMach(velocity) {
  const wind = PHYS.WIND;
  return Math.hypot(velocity.x - wind.x, velocity.y - wind.y, velocity.z - wind.z) / PHYS.SOUND;
}

// Express the air in projectile radii, relative to the camera. Subtract the camera
// on the CPU so a centimeter-scale wake stays stable kilometers downrange.
export function airflow(camera) {
  const center = new Vector3(),
    axis = new Vector3(),
    lens = new Vector2(),
    flow = new Vector4();
  const uniforms = new Map([
    ['roundCenter', new Uniform(center)],
    ['wakeAxis', new Uniform(axis)],
    ['rayScale', new Uniform(lens)],
    ['flow', new Uniform(flow)],
    ['halfLength', new Uniform(0)],
  ]);
  return {
    uniforms,
    update(shot) {
      flow.set(0, 0, 0, 0);
      if (!shot) return;
      // Measured in radii, half the length equals length in diameters.
      uniforms.get('halfLength').value = (2.5 * shot.mesh.scale.z) / shot.mesh.scale.x;
      camera.updateMatrixWorld();
      center
        .copy(shot.mesh.position)
        .applyMatrix4(camera.matrixWorldInverse)
        .divideScalar(1.2 * shot.mesh.scale.x);
      axis.copy(PHYS.WIND).sub(shot.vel);
      const mach = airMach(shot.vel);
      axis.transformDirection(camera.matrixWorldInverse);
      const density = Math.exp(-Math.max(0, shot.pos.y) / PHYS.RHO_SCALE_HEIGHT);
      const strength = density * MathUtils.smoothstep(mach, 0.22, 1.24);
      const shock = MathUtils.smoothstep(mach, 1, 1.16);
      flow.set(strength, shock, 1 / Math.max(1, mach), shot.age * Math.min(7, mach * 4));
      lens.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    },
  };
}

// A projected density-gradient approximation. Refract the background at the
// wake edges and the silhouette of the Mach cone. No emissive trail geometry.
export const airShader = `
  uniform vec3 roundCenter, wakeAxis;
  uniform vec2 rayScale;
  uniform vec4 flow;
  uniform float halfLength;
  vec3 airSample(vec2 uv){
    if(flow.x<=0.)return vec3(0.);
    vec3 ray=normalize(vec3((uv*2.-1.)*rayScale,-1.));
    float cosine=dot(ray,wakeAxis);
    float side2=max(.0001,1.-cosine*cosine);
    float along=(dot(roundCenter,ray)*cosine-dot(roundCenter,wakeAxis))/side2;
    float depth=dot(roundCenter,ray)+along*cosine;
    if(depth<1. || along < -halfLength-.6 || along>32.)return vec3(0.);
    vec3 normal=cross(ray,wakeAxis)*inversesqrt(side2);
    float radial=dot(-roundCenter,normal);
    float x=along-halfLength;
    float time=flow.w;
    float phase=x*1.5-time;
    float width=.77+.068*max(0.,x);
    float wobble=.18*sin(phase*.57)+.09*sin(phase*1.73+radial);
    float y=radial/width-wobble;
    float fade=smoothstep(-.32,.68,x)*(1.-smoothstep(1.,23.,x));
    float eddy=sin(phase*2.1+3.*y+sin(phase*.73-y))+ .55*sin(4.3*phase-y*5.);
    float edge=abs(y)-.77-.085*eddy;
    float fringe=exp(-13.*edge*edge);
    float turbulence=exp(-1.5*y*y)*eddy;
    float bend=(sign(y)*fringe+.58*turbulence)*fade;
    float core=exp(-6.*y*y);
    float contrast=(edge*fringe*2.2+.125*turbulence+.1*core)*fade;

    // A cone has no distinct outline when the observer looks up its axis.
    float k=flow.z;
    if(flow.y>0. && side2>k*k){
      float offset=abs(radial)*sqrt(1.-k*k/side2)-(along+halfLength+.065)*k;
      float compression=exp(-55.*offset*offset)*flow.y*(1.-smoothstep(-2.,6.,along));
      bend+=sign(radial)*compression*.85;
      contrast+=compression*(.06+offset*2.);
    }
    vec2 direction=normalize(normal.xy+vec2(1e-7));
    float visibility=flow.x*smoothstep(.015,.22,side2);
    return vec3(direction*clamp(.092/depth,.0006,.009)*bend/rayScale,contrast*.81)*visibility;
  }
`;
