import { airflow, airShader } from './airflow.js';
import { Uniform, Vector3 } from 'three';
import { Effect, EffectAttribute, EffectPass } from 'postprocessing';

// A short virtual exposure on the tracked camera. The projectile is stationary
// in this frame of reference. Use the scene's logarithmic depth to integrate
// only the moving landscape and reject taps across the shell silhouette.
export function flightShutter(camera) {
  const travel = new Vector3();
  const air = airflow(camera);
  const shutter = new Effect(
    'TrackingShutter',
    `
    ${airShader}
    uniform vec3 travel;
    void mainImage(const in vec4 color, const in vec2 uv, out vec4 outputColor){
      outputColor=color;
      float z=texture2D(depthBuffer,uv).x;
      if(z<=shellDepth) return;
      vec3 warp=airSample(uv);
      vec2 sampleUV=clamp(uv+warp.xy,vec2(0.),vec2(1.));
      if(texture2D(depthBuffer,sampleUV).x<=shellDepth) sampleUV=uv;
      vec3 sceneColor=texture2D(inputBuffer,sampleUV).rgb;
      if(z>.995 || dot(travel,travel)==0.){
        outputColor.rgb=sceneColor*(1.+warp.z);
        return;
      }
      float meters=exp2(z*log2(cameraFar+1.))-1.;
      vec2 drift=(travel.xy+(uv-.5)*travel.z)/max(1.,meters);
      drift*=min(1.,.006/max(length(drift),.00001));
      vec3 sum=sceneColor;
      float weight=1.;
      for(int i=-3;i<=3;i++){
        if(i==0)continue;
        vec2 tap=sampleUV+drift*(float(i)/3.);
        float accepted=step(shellDepth,texture2D(depthBuffer,tap).x);
        sum+=texture2D(inputBuffer,tap).rgb*accepted;
        weight+=accepted;
      }
      outputColor.rgb=sum*(1.+warp.z)/weight;
    }
  `,
    {
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map([...air.uniforms, ['travel', new Uniform(travel)]]),
    },
  );
  const pass = new EffectPass(camera, shutter);
  pass.enabled = false;
  return {
    pass,
    update(velocity, shot) {
      pass.enabled = !!velocity || !!shot;
      air.update(shot);
      travel.set(0, 0, 0);
      if (!velocity) return;
      travel.copy(velocity).applyQuaternion(camera.quaternion.clone().invert()).multiplyScalar(0.006);
      travel.x *= camera.projectionMatrix.elements[0] * 0.5;
      travel.y *= camera.projectionMatrix.elements[5] * 0.5;
    },
  };
}
