"""Build an offline comparison page from impact_review and soil_review captures."""
from base64 import b64encode
from pathlib import Path
import sys

shots, soils, destination = map(Path, sys.argv[1:])
labels = [
    'Hangar · 155 mm AP', 'Carrier · 100 mm HE', 'Tank · 155 mm AP',
    'Depot · 100 mm HE', 'Tower · 155 mm AP', 'Bunker · 155 mm AP',
    'Open ground · 125 mm HE', 'Carrier · 60 mm AP', 'Tank · 40 mm AP',
    '100 mm AP', '100 mm Sabot', '100 mm HE', '100 mm Airburst'
]
parts = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Turret Lab | Impact review</title>
<style>
body{background:#151918;color:#eee9d8;margin:3vw auto;width:94%;max-width:1600px;font:16px/1.5 system-ui}
a,h2,small{color:#e7b672}a{margin-right:2em}h1{font-size:clamp(32px,5vw,64px);line-height:1;margin:.4em 0}
h2{border-top:1px solid #575747;padding-top:1em;margin-top:2em}h3{margin:1.5em 0 .5em}
section{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
figure{margin:0}img{width:100%;cursor:zoom-in;display:block}small,figcaption{font:14px/2 monospace}
dialog{background:#151918;border:0;max-width:96vw;padding:5px}dialog::backdrop{background:#000c}
dialog img{width:94vw;height:90vh;object-fit:contain;cursor:zoom-out}
@media(max-width:720px){section{display:block}}
</style>
<small>TURRET LAB &nbsp; / &nbsp; 28 CASES &nbsp; / &nbsp; 99 FRAMES</small>
<h1>Impact review</h1>
<p>Controlled game captures. Shots start near the target to repeat the contact. The last column switches to inspection view. Select an image to enlarge.</p>
<a href="#rounds">Ammunition</a><a href="#targets">Targets</a><a href="#ground">Ground</a>''']


def photo(path, caption):
    data = b64encode(path.read_bytes()).decode()
    return f'<figure><img alt="{caption}" src="data:image/jpeg;base64,{data}"><figcaption>{caption}</figcaption></figure>'


for heading, key, cases in [('Tank · four rounds', 'rounds', range(9,13)),
                            ('Structures, vehicles and terrain', 'targets', range(9))]:
    parts.append(f'<h2 id="{key}">{heading}</h2>')
    for i in cases:
        parts.append(f'<h3>{labels[i]}</h3><section>')
        for j, caption in enumerate(['0.15 s', '1.12 s', '11.03 s · inspection']):
            parts.append(photo(shots / f'{i}-{j}.jpg', caption))
        parts.append('</section>')
parts.append('''<h2 id="ground">Ground · AP</h2>
<p>Fixed camera on a simplified test surface. Each row increases bore size from 50 to 500 mm. Each column advances time.</p>''')
for angle, speed in [(12,320), (72,320), (72,660)]:
    parts.append(f'<h3>{angle}° · {speed} m/s</h3>')
    parts.append(photo(soils / f'soil-{angle}-{speed}.jpg', '0.15 s / 0.8 s / 2.5 s / 15 s'))
parts.append('''<dialog aria-label="Expanded frame"><img alt="Expanded frame"></dialog>
<script>
const modal=document.querySelector('dialog')
document.querySelectorAll('figure img').forEach(img=>img.onclick=()=>{
  modal.firstChild.src=img.src
  modal.showModal()
})
modal.onclick=()=>modal.close()
</script></html>''')
destination.write_text(''.join(parts), encoding='utf-8')
