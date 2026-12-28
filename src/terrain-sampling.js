// Three overlapping samples on an equilateral lattice, after Heitz and
// Neyret (2018). Share the footprint and translations across the PBR maps.
export const terrainSampling = /* glsl */ `
  vec2 patchSeed(vec2 id) {
    vec3 q=fract(vec3(id.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.xx+q.yz)*q.zy);
  }
  struct Patches { vec2 a,b,c,dx,dy; vec3 w; };
  Patches soilPatches(vec2 uv){
    vec2 grid=mat2(1.,0.,-.57735027,1.15470054)*uv*1.87;
    vec2 corner=floor(grid);
    vec2 f=fract(grid);
    float flip=step(1.,f.x+f.y);
    vec2 g=mix(f,1.-f,flip);
    vec3 w=max(vec3(1.-g.x-g.y,g),vec3(0.));
    w=w*w*w;
    w/=dot(w,vec3(1.));
    return Patches(uv+patchSeed(corner+flip),
                   uv+patchSeed(corner+vec2(1.-flip,flip)),
                   uv+patchSeed(corner+vec2(flip,1.-flip)),
                   dFdx(uv),dFdy(uv),w);
  }
  vec3 surfaceSample(sampler2D tex,Patches p){
    #ifdef FAST_SOIL
    // Use one isotropic mip for the three taps on lower-end GPUs.
    vec2 dims=vec2(textureSize(tex,0));
    vec2 dx=p.dx*dims,dy=p.dy*dims;
    float lod=.5*log2(max(1.,max(dot(dx,dx),dot(dy,dy))));
    return textureLod(tex,p.a,lod).rgb*p.w.x+
           textureLod(tex,p.b,lod).rgb*p.w.y+
           textureLod(tex,p.c,lod).rgb*p.w.z;
    #else
    return textureGrad(tex,p.a,p.dx,p.dy).rgb*p.w.x+
           textureGrad(tex,p.b,p.dx,p.dy).rgb*p.w.y+
           textureGrad(tex,p.c,p.dx,p.dy).rgb*p.w.z;
    #endif
  }
  // Approximate variance restoration in linear light with measured map means.
  vec3 terrainColor(sampler2D tex,Patches p,vec3 mean){
    vec3 sampleColor=surfaceSample(tex,p);
    return max(vec3(.001),mean+(sampleColor-mean)*mix(1.,inversesqrt(dot(p.w,p.w)),.72));
  }
`;
