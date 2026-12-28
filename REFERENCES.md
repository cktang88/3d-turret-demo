# Turret Lab graphics references

## Project and visual direction

- [Original demo](https://github.com/cktang88/3d-turret-demo/tree/c799959f625d365f38973b8db01631a1590731c2) supplied the simulation, target designs and starting camera rig. The original research remains in [RESEARCH.md](RESEARCH.md).
- [Desert panorama](references/desert-benchmark.png) was generated for this project. The brief specified a wide Nevada testing valley, layered ochre ridges in blue haze, low light from the right, a gravel foreground, sparse buildings and towers. It is kept as the visual benchmark for the independent frame reviews. The game renders the valley in 3D.
- [Turret photographs and design notes](TURRET_REFERENCES.md) and [crew display photographs](DISPLAY_REFERENCES.md) document the hardware, switchgear and inset screens used for visual reference.
- [Barlow Condensed Bold](https://fonts.google.com/specimen/Barlow+Condensed) is bundled locally with its [SIL Open Font License](public/OFL.txt). [Font source](https://github.com/google/fonts/tree/main/ofl/barlowcondensed).

## Rendering

| Reference | Implementation |
| --- | --- |
| [Three.js r182 MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) | Metallic and rough finishes, canvas paint wear, microrelief and emissive lights in [armor.js](src/armor.js). |
| [Three.js PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) | Three.js prefilters the HDR environment for rough reflections. |
| [LightProbeGenerator documentation](https://threejs.org/docs/pages/LightProbeGenerator.html) and [source](https://github.com/mrdoob/three.js/blob/r182/examples/jsm/lights/LightProbeGenerator.js) | A one-time cube capture of the lit range produces a spherical harmonic diffuse probe. This approximation of indirect light is local to the turret. It does not recompute bounced light for moving objects. |
| [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing#readme) 6.39.6 | [world.js](src/world.js) combines a render pass, AO, depth-aware motion blur during flight, bloom, ACES filmic tone mapping, vignette and SMAA. Floating-point buffers depend on GPU support. |
| [N8AO](https://github.com/N8python/n8ao#readme) 2.1.2 | Half-resolution N8AOPostPass follows RenderPass in the high preset for near-camera contact shading. Gamma correction is left to the output pipeline. |
| [Alchemist0823/three.quarks](https://github.com/Alchemist0823/three.quarks#readme) 0.18.0 and [ParticleSystem](https://github.com/Alchemist0823/three.quarks/blob/master/packages/three.quarks/src/ParticleSystem.ts) | Batched billboard particles share a generated radial texture. Muzzle flash and drifting smoke use separate emission and blending settings. |
| [realism-effects](https://www.npmjs.com/package/realism-effects) | Checked package compatibility while considering screen-space GI. Chose probe lighting to avoid temporal history across camera changes. No dependency installed. |

The exact installed versions are in [package-lock.json](package-lock.json). Performance mode bypasses the effects composer outside the tracked airflow view and keeps the probe, PBR materials, direct shadows and particles. Software renderers default to this mode.

## Landscape sources

- [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) via Mapzen, [source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The USGS elevation data around Grand Canyon was decoded from [Terrarium tiles](https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/385/802.png), zoom 11, columns 385–388, rows 802–805. The 1024² little-endian signed 16-bit meter grid in `public/valley/canyon.i16` is mirrored, rescaled and carved into a fictional basin by [valley.js](src/valley.js).
- The sky dome uses [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky) by Greg Zaal with sky edits by Jarod Guest. The upper hemisphere of the [8K tone-mapped panorama](https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/kloppenheim_06_puresky.jpg) was resampled to 6144 × 1536 for the WebGL texture. We also compared [Evening Road 01](https://polyhaven.com/a/evening_road_01_puresky) and [Industrial Sunset 02](https://polyhaven.com/a/industrial_sunset_02_puresky). All three are CC0.
- Poly Haven [CC0 license](https://polyhaven.com/license). [Table Mountain 2 Pure Sky](https://polyhaven.com/a/table_mountain_2_puresky) by Greg Zaal with sky edits by Jarod Guest supplies the 2K HDR environment. [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) supplies albedo, normal and roughness. [Dirt Aerial 02](https://polyhaven.com/a/dirt_aerial_02) by Rob Tuytel and [Quarry Wall](https://polyhaven.com/a/quarry_wall) by Dimitrios Savva supply larger-scale color.
- [Shrub 02](https://polyhaven.com/a/shrub_02) by Rico Cilliers and [Namaqualand Boulder 04](https://polyhaven.com/a/namaqualand_boulder_04) by Jenelle van Heerden are CC0 scans. Simplified offline with [meshoptimizer](https://github.com/zeux/meshoptimizer) and instanced across the range.
- [Mote](https://github.com/3merillon/mote#requirements) informed the review of detail at different distances. Its WebGPU requirements would narrow browser support, so this project uses WebGL 2 with terrain tiles and a finer grid near the turret.
- Other Poly Haven studies included [Drackenstein Quarry](https://polyhaven.com/a/drackenstein_quarry_puresky), [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), [Kloppenheim](https://polyhaven.com/a/kloppenheim_02_puresky), [Rocky Terrain](https://polyhaven.com/a/rocky_terrain_02) and [Dry Ground](https://polyhaven.com/a/dry_ground_01).

Other sky studies included [Wasteland Clouds](https://polyhaven.com/a/wasteland_clouds_puresky), [Table Mountain 1](https://polyhaven.com/a/table_mountain_1_puresky), [Kloppenheim 06](https://polyhaven.com/a/kloppenheim_06_puresky), [Industrial Sunset 02](https://polyhaven.com/a/industrial_sunset_02_puresky), [Industrial Sunset](https://polyhaven.com/a/industrial_sunset_puresky), [Evening Road 01](https://polyhaven.com/a/evening_road_01_puresky), [Rocky Ridge](https://polyhaven.com/a/rocky_ridge_puresky), [Rustig Koppie](https://polyhaven.com/a/rustig_koppie_puresky), [Citrus Orchard Road](https://polyhaven.com/a/citrus_orchard_road_puresky).

## Motion, smoke and sound

These are links to archival references. The game uses original effects. Individual source pages provide the archive credits and licenses.

- [Afghanistan, 2009](https://commons.wikimedia.org/wiki/File:Firing_rounds_with_an_M777_Howitzer_Afghanistan_2009.jpg) informed the brief white core and two amber lobes of the muzzle flash.
- [US Marine Corps M777A2](https://commons.wikimedia.org/wiki/File:United_States_Marine_Corps_M777A2-155mm-howitzer.jpg), [Kandahar, 2009](https://commons.wikimedia.org/wiki/File:Flares_fired_by_M777_howitzers_to_illuminate_during_Operation_Tora_Arwa_V_in_the_Kandahar_province_Aug._2_2009.jpg) and [3rd Cavalry Regiment](https://commons.wikimedia.org/wiki/File:3rd_Cavalry_Regiment_m777_howitzer.jpg) informed the paired smoke clouds, dust spread and light falloff.
- [Mosul archival footage, November 2016](https://commons.wikimedia.org/wiki/File:Coalition_airstike_destroys_an_ISIS_headquarters_building_near_Mosul,_Iraq_November_2016.webm). The 3–7 second interval and later plume informed the timing of the flash, expanding debris and lingering dust. The footage depicts a different kind and scale of event.
- The three MP3s in `public/audio` are original effects generated with Sound. The six mechanical WAVs use original Sound recordings of a geared winch, hydraulic lift, belt latch and heavy loading mechanism. The drive loops are crossfaded. Hoist, ram and breech transients were separated so each follows the simulation clock. [audio.js](src/audio.js) mixes them in Web Audio.

## Proving grounds and range scenery

The ground-level views show broad strips of graded earth, uneven scrub and pale hardware against the soil. The aerial and panoramic views show how access roads cut across the flats and buildings cluster together. The service road, survey panels, camera posts and tree belts in the demo are fictional.

- [Yuma artillery test](https://commons.wikimedia.org/wiki/File:M109A6_Paladin_Testing_at_YPG.jpg)
- [Yuma ramp and graded tracks](https://commons.wikimedia.org/wiki/File:M1A2_Abrams_ramp_test_at_YPG.jpg)
- [Yuma blast and roadside](https://commons.wikimedia.org/wiki/File:Explosion_at_US_Army_Yuma_Proving_Ground.jpg)
- [Yuma desert vegetation](https://commons.wikimedia.org/wiki/File:US_Army_YPG_JAGM_Testing_with_AH-64.jpg)
- [Yuma valley floor](https://commons.wikimedia.org/wiki/File:NASA_Orion_Capsule_Parachute_Assembly_System_test_at_U.S._Army_Yuma_Proving_Ground.jpg)
- [Dugway panorama](https://commons.wikimedia.org/wiki/File:Dugway-proving-grounds-zoom-2.jpg)
- [Fort Irwin aerial view](https://commons.wikimedia.org/wiki/File:2009-0727-CA-FortIrwin.jpg)
- [Fort Irwin tracks and earthworks](https://commons.wikimedia.org/wiki/File:Fort_Irwin_training.jpg)

Range overviews consulted include [Yuma Proving Ground](https://en.wikipedia.org/wiki/Yuma_Proving_Ground), [White Sands Missile Range](https://en.wikipedia.org/wiki/White_Sands_Missile_Range), [Dugway Proving Ground](https://en.wikipedia.org/wiki/Dugway_Proving_Ground), [Aberdeen Proving Ground](https://en.wikipedia.org/wiki/Aberdeen_Proving_Ground), [Fort Irwin National Training Center](https://en.wikipedia.org/wiki/Fort_Irwin_National_Training_Center), [Tonopah Test Range](https://en.wikipedia.org/wiki/Tonopah_Test_Range).

## Visual review

An independent reviewer compared the rendered frames against the [original concept](references/desert-benchmark.png). The first 3D pass scored 4/10 and the second 6/10. These are subjective assessments of earlier builds. The reviewer called out geometric vegetation, flat haze and illegible projectile paint at magnification. Subsequent passes reduced the distant crowns, layered in scattered trees, changed the fog over high terrain and moved the markings off the metal bands. The road and survey network was added after that review.

To repeat the comparison, use the 60 mm preset and Hex Plate, turn on High in Workshop and fire once. Check the muzzle and slide in the first third of a second. Check the case, horizon and terrain during climb, at the apex and on descent. Pause with P to inspect a frame. Check the contact flash, settled dust, then the trajectory and report. Repeat with Performance and a portrait viewport. Wind and dispersion vary on each run.

The third independent review rated the updated build 7/10 against the concept at native size and enlarged scale. The reviewer could read the lot stencil and distinguish the matte casing and copper edges in flight. Soft cloud detail, angular distant ridges and service tracks crossing steep slopes remained visible. The last terrain adjustment fades tracks on steep ground and at the upper edge of the basin.

## Follow-up review of lighting and materials

A fresh review compared the previous build with two lighting passes at the same viewport and shot timings. The first pass exposed a vertical mip seam where the sky longitude wraps, broad triangular grass and washed-out ground on the sunward side. The second pass uses explicit texture gradients, three triangles per bent blade and a rougher soil finish. The reviewer verified the seam and grass at 2× magnification. Distant mountain layering, cloud detail and the softness of the terrain at altitude remain the largest gaps against the illustration.

The landscape uses a precomputed east-west sweep across the height grid to approximate shadows from low sunlight. The near turret uses a 2048² shadow map. [Tracking shutter](src/shutter.js) integrates the camera-space motion of the ground over a simulated six-millisecond exposure, with depth rejection around the shell. These are real-time approximations.

## Shell wake

[NASA Glenn, Mach Angle](https://www.grc.nasa.gov/www/k-12/airplane/machang.html) describes the Mach wave angle for small disturbances in supersonic flow. [airflow.js](src/airflow.js) uses that relationship for the projected wave outline, with wind-relative speed and the same sound speed and density falloff as the flight simulation. A nearby camera can see the cone outline only from some directions.

The short wake refracts the rendered background behind the casing. Its eddies, contrast and speed of animation are tuned for visibility at game playback speeds. This is a visual approximation. It does not solve for flow around the shell or simulate condensation. The rendering pass leaves the trajectory and impact calculations unchanged.

The supersonic audio cue is generated locally in [audio.js](src/audio.js) from a short N-shaped pulse and simulated reflections. It represents a flyby heard by a nearby observer when the camera picks up a supersonic round. A listener moving with the shell would hear something different. The mix changes with airspeed and avoids triggering another boom as the round slows through Mach 1.

## Workshop surfaces

The files in [public/surfaces](public/surfaces) are the 1K diffuse, OpenGL normal and packed occlusion, roughness and metalness maps from three [Poly Haven CC0](https://polyhaven.com/license) sets. The material shader adjusts their color and UV scale for the turret.

| Local name | Source | Artist |
| --- | --- | --- |
| coating | [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) | Rob Tuytel |
| steel | [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) | Rob Tuytel |
| concrete | [Brushed Concrete 03](https://polyhaven.com/a/brushed_concrete_03) | Amal Kumar |

Other finishes reviewed were [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate), [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal), [Rusty Metal 03](https://polyhaven.com/a/rusty_metal_03) and [Denim Fabric](https://polyhaven.com/a/denim_fabric).

## Feed and projectile references

- The [M242 Bushmaster](https://en.wikipedia.org/wiki/M242_Bushmaster) inspired the 25 mm belt and selectable semi-auto options. The [Bofors 40 mm L/60](https://en.wikipedia.org/wiki/Bofors_40_mm_L/60_gun) is a clip-fed automatic gun. L/60 is a length designation. Its bore is 40 mm.
- The [Bofors 57 mm naval gun](https://en.wikipedia.org/wiki/Bofors_57_mm_Naval_Automatic_Gun_L/70) and [OTO Melara 76 mm](https://en.wikipedia.org/wiki/OTO_Melara_76_mm) informed the automatic magazine presets. Additional historical comparisons included the [Molins 6-pounder](https://en.wikipedia.org/wiki/Ordnance_QF_6-pounder), [Hotchkiss](https://en.wikipedia.org/wiki/QF_6-pounder_Hotchkiss) and [37 mm M3](https://en.wikipedia.org/wiki/M3_37_mm_gun). Jackal 60 mm is fictional. Capacity, timing, barrel modifiers and charge points are game values.
- [Cartridge](https://en.wikipedia.org/wiki/Cartridge_(firearms)), [artillery ammunition](https://en.wikipedia.org/wiki/Artillery#Ammunition) and [shells](https://en.wikipedia.org/wiki/Shell_(projectile)) informed the separation of the projectile from its case. The game depicts external ejection on guns up to 80 mm and separate loading above that. The threshold is a visual convention.
- [Driving bands](https://en.wikipedia.org/wiki/Driving_band), [rifling](https://en.wikipedia.org/wiki/Rifling), [fired versus unfired bullets](https://commons.wikimedia.org/wiki/File:7,62x39_bullets_-_unfired_and_fired.JPG), [forensic examination](https://en.wikipedia.org/wiki/Forensic_firearm_examination) and the [M795](https://en.wikipedia.org/wiki/M795_projectile) informed the worn copper, oblique contact marks and painted body. The comparison photo shows small arms ammunition. Wear intensity, gas staining, spin and slow motion are artistic approximations.

The workshop review against the benchmark and turret photographs flagged bright fasteners, weak foundation contact, cropped long barrels and a mobile reload prompt with no visible action. Subsequent changes address those details. The repetitive distant ridges remain a visible difference from the illustration.

## Terrain, vegetation and air

- [Heitz and Neyret, High-Performance By-Example Noise using a Histogram-Preserving Blending Operator](https://eheitzresearch.wordpress.com/722-2/) and [their visual comparison](https://eheitzresearch.wordpress.com/wp-content/uploads/2018/06/hpn2018_results.png?w=625) informed the triangular sample lattice. [terrain-sampling.js](src/terrain-sampling.js) blends three stable offsets and uses the measured linear-light means of the three source images to approximate contrast restoration. It omits the paper’s full histogram transform.
- [Unity Labs, Procedural Stochastic Texturing](https://unity.com/blog/engine-platform/procedural-stochastic-texturing-in-unity) illustrates repeated motifs across a large surface. [GPU Gems 2, Tile-Based Texture Mapping](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-12-tile-based-texture-mapping) discusses nonperiodic Wang tiling as an alternative. Here the texture gradients come from the unshifted coordinates to avoid mip seams.
- [Epic Games, Landscape Materials](https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-materials-in-unreal-engine) covers transitions between detailed and macro layers. The gravel color, normals and roughness share the same patch choices. Long-distance soil and mineral layers have separate sampling scales.
- [GPU Gems 2, Terrain Rendering Using GPU-Based Geometry Clipmaps](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry) describes smooth viewer-relative transitions. See [vegetation references](VEGETATION_REFERENCES.md) for plant placement and distance fades.
- [GPU Gems 2, Accurate Atmospheric Scattering](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-16-accurate-atmospheric-scattering) informed the height-dependent haze. The shader approximates the integrated density of a dust layer between viewer and ground. [Airflow sources](AIR_REFERENCES.md) cover projectile shadowgraphs and refraction.
- [Mapbox Delaunator](https://github.com/mapbox/delaunator) supplies triangulation and half-edge adjacency for locally refined terrain. The raised rim, compaction and depression shapes in [crater.js](src/crater.js) are procedural game effects. The shell collision query follows the triangles. Other physics bodies retain their separate collision model.

## Target contacts and ground impact review

- [Vehicle photographs and model notes](VEHICLE_REFERENCES.md), [crater photo review](CRATER_REVIEW.md) and [plume rendering notes](SMOKE_REFERENCES.md).
- Three.js [Raycaster](https://threejs.org/docs/pages/Raycaster.html) and [Box3](https://threejs.org/docs/pages/Box3.html) informed swept contact tests and separate blast proximity checks. [DecalGeometry](https://threejs.org/docs/pages/DecalGeometry.html) clips scorch marks to the struck surface.
- The buildings are original industrial scenes. Resistance tiers, through-shot slowdown, aim assistance, smoke duration and terrain response are gameplay choices. Photographs guided appearance only.

### Soil horizons and airborne dust

- [USDA NRCS Casa Grande series](https://soilseries.sc.egov.usda.gov/OSD_Docs/C/CASA_GRANDE.html) describes light yellowish brown fine sandy loam over pale brown loam and blocky sandy clay loam. The dry colors inform the coarse earth and fine dust.
- [USDA NRCS Superstition series](https://soilseries.sc.egov.usda.gov/OSD_Docs/S/SUPERSTITION.html) describes light brown sand with gravel and soft calcium carbonate accumulations, with pink sand at depth. The fictional basin varies the amount of lighter material by patch and cut depth. Particle shades, dispersion and the depth transition are artistic approximations.

### Destruction

[Wreck and masonry photographs, critique and follow-up](DESTRUCTION_REVIEW.md) document the art direction for all six target models. The current implementation cuts the damaged mesh directly and uses vertex colors for scorching. The decal reference above applies to the previous build.
