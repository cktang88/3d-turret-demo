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
  if (targets.some(t=>!t.alive || t.damaged || t.hp!==t.maxHp || t.group.parent!==scene)
    || state.shots.length || state.debris.length || state.report || impactReview || craters.count)
    throw Error('Reset left stale damage');
  // target index, bore and workshop selection. Case 6 lands on bare ground.
  const [index,bore,ammo]=[
    [0,155,'focused'], [1,100,'burst'], [2,155,'focused'],
    [3,100,'burst'], [4,155,'focused'], [5,155,'focused'],
    [0,125,'burst'], [1,60,'focused'], [2,40,'focused'],
    [2,100,'focused'], [2,100,'sabot'], [2,100,'burst'], [2,100,'airburst'],
    [3,300,'burst'], [5,500,'burst']
  ][id];
  const ground=id===6, target=targets[index];
  selectTarget(target.id);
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
  if(inspect&&impactReview)inspectTarget(impactReview.target);
  else if(inspect&&sites.length)rig.setMode("impact",{...sites.at(-1),inspection:sites.at(-1)});
  else if(inspect)inspectTarget(targets[state.selected]);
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
    errors = []
    p.on('pageerror',lambda e:errors.append(str(e)))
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
        times = [9,58,75,520] if os.getenv("COLLAPSE") else [9,58,595]
        for j,steps in enumerate(times):
            data=p.evaluate('([n,v])=>reviewFrame(n,v)',[steps,j==len(times)-1])
            (folder/f'{i}-{j}.jpg').write_bytes(base64.b64decode(data))
    browser.close()
    if errors:
        raise RuntimeError(errors)
