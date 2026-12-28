# Plume rendering references

- [GPU Gems 3, chapter 23, section 23.4](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles) explains why billboard intersections leave harsh edges. This renderer fades near the camera and estimates the soil boundary using the contact's elevation. This approximation does not sample a full scene-depth texture, so complex silhouettes or steep terrain can still intersect the plume.
- [Marine Corps field photograph](https://commons.wikimedia.org/wiki/File:United_States_Marine_Corps_M777A2-155mm-howitzer.jpg) shows the separated lateral clouds and light dust around the platform.
- [Archival recording from Mosul](https://commons.wikimedia.org/wiki/File:Coalition_airstike_destroys_an_ISIS_headquarters_building_near_Mosul,_Iraq_November_2016.webm) informed the long interval between the flash and dispersal. Its scale and imaging mode differ from the game. See [the visual research notes](REFERENCES.md) for the original review.

Smoke lifetimes, wind entrainment, sparks and dirt height are artistic controls for the game. Only ground contacts produce soil jets. Structure and vehicle hits use darker suspended smoke, brighter fragments and short spark trails.
