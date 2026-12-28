# Basin vegetation

## Design sources

- [Epic Games, Foliage Mode, Culling Settings](https://dev.epicgames.com/documentation/en-us/unreal-engine/foliage-mode-in-unreal-engine#cullingsettings) describes the abrupt disappearance of entire instance clusters at a hard cutoff. The basin streams clusters outside the visible range and computes a separate distance fade at each plant root.
- [Godot, Visibility ranges and HLOD, Fade mode](https://docs.godotengine.org/en/stable/tutorials/3d/visibility_ranges.html#fade-mode) compares transition margins, alpha blending and dithering. The shrubs use screen-space coverage dithering to keep cutout branches depth-tested. This can leave grain during transitions. The alternative of blending all the crossed cards would increase overdraw and require sorting.

## Implementation choices

The camera moves through a deterministic world grid. The grid coordinates and a separate seed for each layer choose the plant species, size, tint and placement. Distance from the camera controls visibility continuously. An outer margin allows the same instance buffers to be reused for small camera moves.

| Layer | Maximum reach | Representation |
| --- | ---: | --- |
| Foreground | 124 m | Scanned shrubs and boulders |
| Basin scrub | 510 m | Clusters of crossed thorn cards |
| Distant trees | 1,820 m | Sparse groups of taller thorn cards |

These are art settings for this scene. Each layer fades over roughly the outer half of its range with a small variation between plants. The layers overlap so that approaching a grove reveals the smaller plants without replacing taller trees. Existing terrain shading supplies distant ground texture beyond the meshes. No third-party vegetation code or new asset files were imported.
