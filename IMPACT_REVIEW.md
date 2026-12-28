# Impact review

The [damage references](DESTRUCTION_REVIEW.md), [soil references](CRATER_REVIEW.md) and [smoke references](SMOKE_REFERENCES.md) inform the artwork. These comparisons check game presentation. The effects and damage curves have no predictive value for real weapons.

## What the review found

| Case | Observation and change |
| --- | --- |
| Hangar, 155 mm AP | Cutting at first contact shows the roof folding before the round lands farther away. The collapsing bays could still kick up more dust. |
| Carrier, 100 mm HE | The shorter flash reveals the torn panel. The initial pool of light remains bright. |
| Tank, 155 mm AP | A damaged skirt falls away. The remaining soot mark reads too circular from some angles. |
| Depot, 100 mm HE | Warm masonry dust clears to show the damaged bay. The awning still falls as a large unit. |
| Tower, 155 mm AP | The camera keeps the tilting cabin in frame. The shaft breaks along a visibly straight seam. |
| Bunker, 155 mm AP | A closer view shows localized damage and pale dust. Dark soot obscures part of the opening. |
| Open ground, 125 mm HE | The bowl remains visible in inspection. Submerged and tinted the brightest stones after review. |
| Carrier, 60 mm AP and tank, 40 mm AP | Local marks and sparks replace exaggerated wheel loss. |
| Tank, four 100 mm rounds | AP and Sabot both stopped in this fixture. The dart has a tighter mark and more directional sparks. HE showed a bright contact flash. Airburst registered splash without an impact crater. The revised framing centers the gap between the burst and ground. |
| 15 ground cases | Compared 50, 100, 200, 300 and 500 mm at 12° and 320 m/s, 72° and 320 m/s, then 72° and 660 m/s. A hard limit made 300 and 500 mm identical at higher speed. A smooth limit now preserves the progression. |

## Repeat the captures

Run the Vite development server with `npm run dev -- --port 3011`. In a second terminal with Python, Playwright and Chromium installed, run the commands below. Set `CHROMIUM` if the browser is outside /usr/bin/chromium.

```sh
python tools/impact_review.py /tmp/impacts
python tools/soil_review.py /tmp/soils
python tools/review_gallery.py /tmp/impacts /tmp/soils /tmp/review.html
```

The first fixture starts rounds 65 game metres upstream of the contact at 380 m/s. It uses the game collision, damage and camera code. The third frame switches to inspection. Separately, all four choices were fired from the 155 mm workshop preset with Space through the full flight path. The soil fixture uses a fixed camera and a simplified plane to isolate AP plume and crater changes. These are separate comparisons. The gallery does not cover every combination of round, angle, speed, target and bore.
