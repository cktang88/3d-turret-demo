# Collapse motion and debris references

I sampled the video frames from the 480p Wikimedia Commons versions below, then compared the silhouettes, dust timing and debris distribution to the game’s impact, descent and inspection frames. The clips show real demolition under different conditions. Building sizes, construction, weather and camera viewpoints vary. The comparisons are visual and qualitative. The linked pages contain the original credits and licenses. No clips or frames are included in the game.

## Tower

- [Southern headframe at Boliden Garpenberg, Sweden](https://commons.wikimedia.org/wiki/File:Boliden_Garpenberg_Southern_headframe_demolition_2019-05-15.ogv) is the closest match to the square shaft and wider cab. The cap and upper shaft travel together through much of the tilt. A low, pale cloud appears at the base. A separate billow grows farther along the fall line as the tower lands. Trees and dust obscure the final shape of the rubble.
- [Provo Power chimneys](https://commons.wikimedia.org/wiki/File:Provo_Power_chimneys_demolition,_Aug_16.webm) give a clear distant silhouette. The initial lean is slight, followed by much larger changes in angle across successive frames. A plume continues to spread near the ground after the stacks leave view.

**Game comparison, case 4.** The earlier tilt read well. The clean, level shaft cut, single full-height upright panel behind it and rectangular cab on its side made the final frame look assembled. Keep the heavy top readable in flight, break the silhouette at the fracture and landing, and check for secondary dust from the landing site. See [damage photographs](DESTRUCTION_REVIEW.md) for exposed edges and rubble details that are hard to see through the footage.

## Hangar and roof framing

- [Cottam blowdown](https://commons.wikimedia.org/wiki/File:Cottam_blowdown.webm) shows the low industrial block in front of a stack losing its straight roofline. Dust grows in overlapping lobes across the footprint and continues to rise after the roof disappears. This structure is substantially larger than the game hangar.
- [Vehicle hall at Bad Oldesloe](https://commons.wikimedia.org/wiki/File:Abriss_Fahrzeughalle_THW_Bad_Oldesloe.ogv) shows a partially dismantled frame. Long exposed members stick out at divergent angles above darker hollow spaces. This provides a useful daylight view of a wrecked roof.
- [Small building in Chapel Hill](https://commons.wikimedia.org/wiki/File:Small_building_demolished_in_Chapel_Hill.webm) shows a roof crumpling inward as an excavator works. The center drops, with raised edges still visible. Dust remains local in this scene.

**Game comparison, case 0.** In the earlier 1.12-second view the front bays folded with very little visible dust. Follow individual bay failures with dust along the wall line. Keep gaps, crumpled sheets and isolated rib ends visible between low piles.

## Depot and masonry

- [Farmers Home Hotel](https://commons.wikimedia.org/wiki/File:Farmers_Home_Hotel_demolition.webm) shows localized damage along the left edge of the brick building. The remaining facade stays legible through drifting haze. Use the color contrast between the exposed recess and the sunlit wall as a guide.
- [Libeň wall demolition](https://commons.wikimedia.org/wiki/File:Libe%C5%88,_Trafa%C4%8Dka,_demolice_zdi_u_Ocel%C3%A1%C5%99sk%C3%A9.webm) shows a shorter, localized change in the edge profile. Cars and equipment obscure most of the ground, limiting its value for judging individual debris.

**Game comparison, case 3.** The warm initial dust fit the wall. The exposed bay still appeared too tidy. Large, flat panels rested on little visible debris. Check for a visibly ragged opening, broken roof planes sloping into the bay, and rubble concentrated below missing wall segments.

## Review checkpoints

The [impact capture tool](tools/impact_review.py) uses cases 0, 3 and 4 for the hangar, depot and tower. Compare the same camera angles before and after each change. Include a view near touchdown, since inspecting the settled pile alone misses the second dust pulse. Check the exposed geometry again once the dust has passed.

## Revised captures

The second comparison showed dust rolling across the hangar perimeter while the roof folded. The tower kept its upper silhouette through the initial tilt, then shed the cab roof and raised a second cloud where the cab landed. The depot retained its far wall after the larger collapse. The smaller hit exposed a remaining issue with the metal canopy rotating upright with the door, so it now comes loose and lands separately.

To repeat the comparison, use the [impact review setup](IMPACT_REVIEW.md) and run the following commands.

```sh
COLLAPSE=1 python tools/impact_review.py /tmp/collapse 4 0 3 13 5 14
python tools/collapse_gallery.py /tmp/collapse /tmp/collapse.html
```

An optional third gallery argument points to a directory of earlier three-frame captures. The new four-frame sequence includes a 2.37-second view of the falling debris. The timing is relative to first contact in the game. The camera switches to inspection for the last frame.

These buildings use procedural motion. Individual blocks carry their cut geometry through the fall, but they can overlap in the pile. Adjacent bricks can still separate in groups of similar size. The footage informed motion and appearance only.
