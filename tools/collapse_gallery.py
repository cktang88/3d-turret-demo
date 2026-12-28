"""Build an offline gallery from a COLLAPSE=1 review and optional prior captures."""
from base64 import b64encode
from pathlib import Path
import sys

folder, output = map(Path, sys.argv[1:3])
before = Path(sys.argv[3]) if len(sys.argv)>3 else None
cases = [(4,'Control tower','155 mm AP'),(0,'Hangar','155 mm AP'),
         (3,'Depot','100 mm HE'),(13,'Depot','300 mm HE'),
         (5,'Bunker','155 mm AP'),(14,'Bunker','500 mm HE')]
page = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Turret Lab | Collapse study</title>
<style>
body{max-width:1280px;margin:3vw auto;padding:0 3%;background:#161a19;color:#ece9df;font:17px/1.5 system-ui}
h1{font-size:clamp(36px,6vw,76px);letter-spacing:-.04em;margin:0}
small,a,figcaption,b{font:14px/2 monospace;color:#ecba78}
h2{border-top:1px solid #55574b;padding-top:1em;margin-top:2em}
section{display:grid;grid-template-columns:1fr 1fr;gap:10px}
figure{margin:0}img{display:block;width:100%;cursor:zoom-in}summary{cursor:pointer;margin:12px 0}
dialog{background:#151918;border:0;max-width:96vw;padding:4px}dialog::backdrop{background:#000d}
dialog img{width:94vw;height:90vh;object-fit:contain;cursor:zoom-out}
@media(max-width:645px){section{display:block}}
</style>
<small>TURRET LAB &nbsp; / &nbsp; DESTRUCTION REVIEW</small>
<h1>Structural collapse</h1>
<p>Six controlled game captures. Time starts at contact. The last frame switches to the inspection camera. Select a frame to enlarge.</p>
<a href="https://github.com/cktang88/3d-turret-demo/blob/main/COLLAPSE_REFERENCES.md">Footage and review notes ↗</a>''']


def frame(path, caption):
    data = b64encode(path.read_bytes()).decode()
    return f'<figure><img alt="{caption}" src="data:image/jpeg;base64,{data}"><figcaption>{caption}</figcaption></figure>'


for case, name, ammo in cases:
    page.append(f'<h2>{name} &nbsp; <b>{ammo}</b></h2><section>')
    for j, caption in enumerate(['0.15 s', '1.12 s', '2.37 s', '11.03 s · inspection']):
        page.append(frame(folder / f'{case}-{j}.jpg', caption))
    page.append('</section>')
    if before and (before / f'{case}-2.jpg').exists():
        page.append('<details><summary>Compare previous build</summary><section>')
        page.append(frame(before / f'{case}-1.jpg', 'Previous · 1.12 s'))
        page.append(frame(before / f'{case}-2.jpg', 'Previous · inspection'))
        page.append('</section></details>')
page.append('''<dialog aria-label="Expanded frame"><img alt="Expanded frame"></dialog>
<script>
const modal=document.querySelector('dialog')
document.querySelectorAll('figure img').forEach(img=>img.onclick=()=>{
  modal.firstChild.src=img.src
  modal.showModal()
})
modal.onclick=()=>modal.close()
</script></html>''')
output.write_text(''.join(page), encoding='utf-8')
