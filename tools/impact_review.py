"""Capture fixed-time impact comparisons using Playwright and a running Vite server."""
import base64
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

# Insert fixtures only in the test browser. Start rounds one short segment
# upstream to reproduce the same contacts without depending on wind or aim.
HARNESS = """
window.tickTest=n=>{for(let i=0;i<n;i++)update(1/60)};
window.impactCase=(id)=>{
  let seed=7429+id;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)+1)/4294967297;
  reset();
  const ground=id===6, target=targets[id>=9?2:ground?0:id%6];
  selectTarget(target.id);
  const bore=[155,100,155,100,155,155,125,60,40,100,100,100,100][id];
  const ammo=id>=9?['focused','sabot','burst','airburst'][id-9]:[1,3,6].includes(id)?'burst':'focused';
  document.querySelector('[data-mode="'+ammo+'"]').click();
  fit(bore,4,'semi');
  tickTest(240);
  state.manual=true;state.manualYaw=state.yaw;state.manualPitch=state.pitch;
  fire();
  const dest=targetCenter(target);
  if(id===12)dest.y=8;
  if(ground)dest.set(-1450,0,-6350);
  const dir=new THREE.Vector3(Math.sin(target.az),ground?-.75:-.12,-Math.cos(target.az)).normalize();
  latest.pos=dest.addScaledVector(dir,-65);
  latest.vel=dir.multiplyScalar(380);
  latest.slowExit=false;
  latest.screenAge=3;
  for(let i=0;i<480&&!state.report&&!latest?.strike;i++)update(1/60);
  if(!state.report&&!latest?.strike)throw Error('Unresolved contact '+id);
  return [target.kind,state.report?.outcome??latest.strike.outcome,Math.round(100*target.hp/target.maxHp),craters.count];
};
window.reviewFrame=(n,inspect)=>{
  tickTest(n);
  if(inspect&&impactReview)inspectTarget(impactReview.target);else if(inspect)rig.setMode("impact",{...sites.at(-1),inspection:sites.at(-1)});
  updateCamera(1/60);render();
  return canvas.toDataURL('image/jpeg',.93).split(',')[1];
};
"""

folder = Path(sys.argv[1])
folder.mkdir(exist_ok=True, parents=True)
cases = list(map(int,sys.argv[2:])) or range(13)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                args=['--enable-unsafe-swiftshader'])
    p = browser.new_page(viewport={'width':600,'height':360})
    p.on('pageerror',lambda e:print('ERROR',e))
    p.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
    p.add_init_script('window.requestAnimationFrame=()=>0')
    p.add_init_script('window.WebSocket=class { addEventListener(){} send(){} };')
    def fixture(r):
        res=r.fetch()
        r.fulfill(response=res,body=res.text()+'\n'+HARNESS)
    p.route('**/src/main.js*',fixture)
    p.goto(os.getenv('GAME_URL','http://localhost:3011'))
    p.wait_for_function('!!window.impactCase',polling=200,timeout=180000)
    for i in cases:
        print(i,p.evaluate('id=>impactCase(id)',i),flush=True)
        for j,steps in enumerate([9,58,595]):
            data=p.evaluate('([n,v])=>reviewFrame(n,v)',[steps,j==2])
            (folder/f'{i}-{j}.jpg').write_bytes(base64.b64decode(data))
    browser.close()
