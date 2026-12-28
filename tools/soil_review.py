"""Render deterministic caliber-by-time JPG sheets. Requires Playwright and Vite."""
import base64
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


HARNESS = """async () => {
  const T = await import('/node_modules/.vite/deps/three.js');
  const {createBlast} = await import('/src/blast.js');
  const {impactStyle} = await import('/src/impact-style.js');
  const {createCrater} = await import('/src/crater.js');
  let seed = 4902;
  Math.random = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)+1)/4294967297;
  const renderer = new T.WebGLRenderer({antialias:true, logarithmicDepthBuffer:true});
  renderer.setSize(400,260);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const camera = new T.PerspectiveCamera(45,400/260,.08,5000);
  const scene = new T.Scene();
  scene.background = new T.Color(0xb6c8dc);
  const sun = new T.DirectionalLight(0xffdbad,4.8);
  sun.position.set(19,5.7,-4);
  scene.add(sun,new T.HemisphereLight(0xc7dbff,0xf6cdab,1.34));
  const land = new T.Group();
  scene.add(land);
  const geo = new T.PlaneGeometry(1800,1800,90,90).rotateX(-Math.PI/2);
  for (const attr of ['sunMask','scar']) {
    geo.setAttribute(attr,new T.BufferAttribute(
      new Float32Array(geo.attributes.position.count).fill(attr==='sunMask'?1:0),1));
  }
  const mat = new T.MeshStandardMaterial({color:0xc3986c,roughness:1});
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float sunMask,scar; varying vec2 mark;\\n' +
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\\nmark=vec2(sunMask,scar);');
    shader.fragmentShader = 'varying vec2 mark;\\n' +
      shader.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor.rgb*=mix(.44,1.,mark.x)*(1.-.46*mark.y);');
  };
  land.add(new T.Mesh(geo,mat));
  const crater = createCrater(land,()=>0);
  const blast = createBlast(scene);
  const sheet = document.createElement('canvas');
  sheet.width=1600;sheet.height=1300;
  const ctx=sheet.getContext('2d');
  const origin = new T.Vector3();
  const wind = {x:4,z:1};
  window.renderSheet = ([angle,speed]) => {
    const rad = angle*Math.PI/180;
    const velocity = new T.Vector3(Math.cos(rad),-Math.sin(rad),0).multiplyScalar(speed);
    const distance=1.3;
    camera.position.set(-24,69,103).multiplyScalar(distance);
    camera.lookAt(0,28*distance,0);
    for (const [row,caliber] of [50,100,200,300,500].entries()) {
      seed = 9021;
      blast.clear();
      crater.clear();
      const style = impactStyle(caliber,'focused',velocity);
      crater.show(origin,velocity,style);
      blast.impact(origin,0,velocity,style);
      let tick=0;
      for (const [col,time] of [.15,.8,2.5,15].entries()) {
        while (tick<Math.round(time*60)) {blast.update(1/60,wind);tick++;}
        renderer.render(scene,camera);
        const x=400*col,y=260*row;
        ctx.drawImage(renderer.domElement,x,y);
        ctx.fillStyle='#172021db';ctx.fillRect(x,y,400,22);
        ctx.fillStyle='#fff';ctx.font='bold 13px monospace';
        ctx.fillText(caliber+' mm    '+angle+'°   '+speed+' m/s      '+time+' s',x+10,y+15);
      }
    }
    return sheet.toDataURL('image/jpeg',.95).split(',')[1];
  };
}"""


def main():
    folder = Path(sys.argv[1]) if len(sys.argv)>1 else Path('../scratch/soils')
    folder.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                     args=['--enable-unsafe-swiftshader'])
        page = browser.new_page()
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
        page.route('**/soil-review.html', lambda route: route.fulfill(status=200,
                   content_type='text/html',body='<body></body>'))
        page.goto(os.getenv('VITE_URL','http://localhost:3011')+'/soil-review.html')
        page.evaluate(HARNESS)
        for angle,speed in [(12,320),(72,320),(72,660)]:
            jpg = page.evaluate('args=>renderSheet(args)',[angle,speed])
            if errors:
                raise RuntimeError(errors)
            path = folder / f'soil-{angle}-{speed}.jpg'
            path.write_bytes(base64.b64decode(jpg))
            print(path,flush=True)
        browser.close()


if __name__ == '__main__':
    main()
