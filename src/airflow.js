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
    ['shellDepth', new Uniform(0)],
  ]);
  return {
    uniforms,
    update(shot) {
      flow.set(0, 0, 0, 0);
      if (!shot) return;
      // Measured in radii, half the length equals length in diameters.
      const radius = 1.2 * shot.mesh.scale.x;
      const halfLength = 3 * shot.mesh.scale.z;
      uniforms.get('halfLength').value = halfLength / radius;
      camera.updateMatrixWorld();
      center
        .copy(shot.mesh.position)
        .applyMatrix4(camera.matrixWorldInverse)
        .divideScalar(radius);
      // The shell (and any nearer geometry) must never receive its own warp.
      // Match Three's logarithmic depth encoding across every caliber and zoom.
      const farEdge = -center.z * radius + Math.hypot(halfLength, radius);
      uniforms.get('shellDepth').value = Math.log2(1 + Math.max(0, farEdge)) / Math.log2(1 + camera.far);
      axis.copy(PHYS.WIND).sub(shot.vel);
      const mach = airMach(shot.vel);
      axis.transformDirection(camera.matrixWorldInverse);
      const density = Math.exp(-Math.max(0, shot.pos.y) / PHYS.RHO_SCALE_HEIGHT);
      const strength = density * MathUtils.smoothstep(mach, 0.22, 1.24);
      const shock = MathUtils.smoothstep(mach, 1, 1.16);
      // The simulation clock is nearly frozen in the muzzle shot, then ramps up.
      // Playback age gives a continuous drift through both cuts and holds on pause.
      flow.set(strength, shock, 1 / Math.max(1, mach), (shot.screenAge ?? shot.age) * 6.5);
      lens.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    },
  };
}

// Screen-space air lens. The ray and the flow axis are expressed in the same
// camera-relative frame. xy displaces the scenery; z is signed shadowgraph
// contrast, so even a cloudless sky shows the paired light and dark edges.
export const airShader = `
  uniform vec3 roundCenter, wakeAxis;
  uniform vec2 rayScale;
  uniform vec4 flow;
  uniform float halfLength, shellDepth;

  // Paired compression and rarefaction. Each ridge has a narrow core and
  // softer flanks. Broaden subpixel edges at long camera distances.
  vec2 shockRidge(float offset,float width){
    float d=offset/width;
    float rim=exp(-d*d);
    return vec2(rim, d*rim);
  }

  vec3 airSample(vec2 uv){
    if(flow.x<=0.)return vec3(0.);
    vec3 ray=normalize(vec3((uv*2.-1.)*rayScale,-1.));
    float cosine=dot(ray,wakeAxis);
    float side2=max(.0001,1.-cosine*cosine);
    float along=(dot(roundCenter,ray)*cosine-dot(roundCenter,wakeAxis))/side2;
    float depth=dot(roundCenter,ray)+along*cosine;
    float x=along-halfLength;
    float nose=along+halfLength;
    if(depth<1. || nose<-.75 || x>30.)return vec3(0.);
    vec3 normal=cross(ray,wakeAxis)*inversesqrt(side2);
    float radial=dot(-roundCenter,normal);
    vec2 across=normalize(normal.xy+vec2(1e-7));
    float handed=sign(radial);
    float bend=0., shear=0., contrast=0.;

    // The low-pressure wake starts at the heel. Staggered vortices break
    // up the two shear layers as they expand and dissolve downstream.
    float width=.84+.066*max(0.,x);
    if(x>-.4 && abs(radial)<3.2*width){
      float t=flow.w;
      float p=1.42*x-t;
      float drift=.14*sin(.77*p)+.085*sin(1.54*p+.7*sin(.52*x));
      float y=radial/width-drift;
      float roll=sin(2.05*p+3.25*y+.9*sin(.91*p-2.53*y));
      float knot=sin(4.72*p-5.14*y+1.6*roll+.28*t);
      float fine=sin(8.7*p+9.6*y+2.1*knot-1.6*roll);
      float turbulence=roll+.58*knot+.33*fine;
      float phase=abs(y)-.89-.095*turbulence;
      float shearLayer=exp(-19.*phase*phase);
      float mixed=exp(-1.2*y*y);
      float fade=smoothstep(-.4,.68,x)*(1.-smoothstep(.3,26.,x));
      bend=(sign(y)*shearLayer*(.86+.46*roll)+.72*mixed*turbulence)*fade;
      shear=(.42*knot+.16*fine)*mixed*fade;
      contrast=(phase*shearLayer*1.9+mixed*(.14*roll+.113*knot+.069*fine))*fade;
    }

    // Viewed from inside a Mach cone there is no hard outline. Ease in
    // both the bow wave and weaker secondary wave as the camera turns.
    float k=flow.z;
    if(flow.y>0. && side2>k*k){
      float visibility=flow.y*smoothstep(0.,.095,side2-k*k);
      float projection=sqrt(1.-k*k/side2);
      float delta=abs(radial)*projection;
      float front=delta-(nose+.10)*k;
      float rear=delta-(x-.15)*k;
      float thickness=.075+.0025*depth;
      vec2 bow=shockRidge(front,thickness)*(1.-smoothstep(1.,15.,nose));
      vec2 secondary=shockRidge(rear,thickness*1.3)*(1.-smoothstep(.5,9.,x));
      vec2 wave=(bow+.55*secondary)*visibility;
      bend+=handed*wave.x*1.32;
      shear-=wave.x*k;
      contrast+=wave.y*.65;
    }
    float visible=flow.x*smoothstep(.002,.063,side2);
    vec2 offset=across*bend+vec2(-across.y,across.x)*shear;
    return vec3(offset*min(.16/depth,.011)/rayScale,contrast)*visible;
  }
`;
