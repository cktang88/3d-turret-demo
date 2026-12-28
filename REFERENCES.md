# Turret Lab graphics references

## Project and visual direction

- [Original demo](https://github.com/cktang88/3d-turret-demo/tree/c799959f625d365f38973b8db01631a1590731c2) supplied the simulation, target designs and starting camera rig. The original research remains in [RESEARCH.md](RESEARCH.md).
- [Desert panorama](public/range.png) was generated for this project. The brief specified a wide Nevada testing valley, layered ochre ridges in blue haze, low light from the right, a gravel foreground, sparse buildings and towers. It serves as the close camera backdrop and the reflection source. The aerial landscape is separate procedural geometry. No photographic location or real turret design was copied.
- [Barlow Condensed Bold](https://fonts.google.com/specimen/Barlow+Condensed) is bundled locally with its [SIL Open Font License](public/OFL.txt). [Font source](https://github.com/google/fonts/tree/main/ofl/barlowcondensed).

## Rendering

| Reference | Implementation |
| --- | --- |
| [Three.js r182 MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) | Metallic and rough finishes, canvas paint wear, microrelief and emissive lights in [armor.js](src/armor.js). |
| [Three.js PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) | Three.js prefilters the cube environment for rough reflections. The panorama is low dynamic range. |
| [LightProbeGenerator documentation](https://threejs.org/docs/pages/LightProbeGenerator.html) and [source](https://github.com/mrdoob/three.js/blob/r182/examples/jsm/lights/LightProbeGenerator.js) | A one-time cube capture of the lit range produces a spherical harmonic diffuse probe. This approximation of indirect light is local to the turret. It does not recompute bounced light for moving objects. |
| [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing#readme) 6.39.6 | [world.js](src/world.js) combines a render pass, AO, bloom, neutral tone mapping, vignette and SMAA. Floating-point buffers depend on GPU support. |
| [N8AO](https://github.com/N8python/n8ao#readme) 2.1.2 | Half-resolution N8AOPostPass follows RenderPass in the high preset for near-camera contact shading. Gamma correction is left to the output pipeline. |
| [Alchemist0823/three.quarks](https://github.com/Alchemist0823/three.quarks#readme) 0.18.0 and [ParticleSystem](https://github.com/Alchemist0823/three.quarks/blob/master/packages/three.quarks/src/ParticleSystem.ts) | Batched billboard particles share a generated radial texture. Muzzle flash and drifting smoke use separate emission and blending settings. |
| [realism-effects](https://www.npmjs.com/package/realism-effects) | Checked package compatibility while considering screen-space GI. Chose probe lighting to avoid temporal history across camera changes. No dependency installed. |

The exact installed versions are in [package-lock.json](package-lock.json). Performance mode bypasses the effects composer and keeps the probe, PBR materials, direct shadows and particles. Software renderers default to this mode.
