/* 第 163 轮 z4：完整分析上下两层台的坑位和芯片布局 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const out = {};
    const stage = v.scene.getObjectByName('工作台_工装02');
    const g = stage.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const triCount = idx ? idx.count/3 : pos.count/3;

    // 扫描整个芯片台朝上面的高度分布，按 world y 分层，每层看 x/z 范围
    const layers = {};
    for (let t=0;t<triCount;t++){
      const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
      vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
      const n = vB.clone().sub(vA).cross(vC.clone().sub(vA)); n.normalize();
      if (n.y < 0.5) continue;
      const cy=(vA.y+vB.y+vC.y)/3;
      const cx=(vA.x+vB.x+vC.x)/3, cz=(vA.z+vB.z+vC.z)/3;
      if (cx < 1.5 || cx > 2.25) continue;
      const k = (Math.round(cy*100)/100).toFixed(2);
      if (!layers[k]) layers[k] = { n:0, xs:[], zs:[] };
      layers[k].n++; layers[k].xs.push(cx); layers[k].zs.push(cz);
    }
    out.layers = Object.keys(layers).sort().map(k=>({ y:k, n:layers[k].n,
      x:[+Math.min(...layers[k].xs).toFixed(3),+Math.max(...layers[k].xs).toFixed(3)],
      z:[+Math.min(...layers[k].zs).toFixed(3),+Math.max(...layers[k].zs).toFixed(3)] }));

    // 列出所有名字含"工装"且 bbox 中心在上层台/下层台高度的件（可能是芯片或坑位件）
    out.parts = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.name) return;
      if (!/工装/.test(o.name)) return;
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      if (c.x < 1.5 || c.x > 2.25 || c.y < 1.5) return;
      out.parts.push({ name:o.name, c:[+c.x.toFixed(3),+c.y.toFixed(3),+c.z.toFixed(3)], visible:o.visible,
        sz:[+(bb.max.x-bb.min.x).toFixed(3),+(bb.max.y-bb.min.y).toFixed(3),+(bb.max.z-bb.min.z).toFixed(3)] });
    });
    out.parts.sort((a,b)=>a.c[0]-b.c[0]||a.c[2]-b.c[2]);
    return out;
  });
  console.log('=== 芯片台朝上面高度分层 ===');
  for (const l of info.layers) console.log('  y='+l.y+' n='+l.n+' x['+l.x[0]+','+l.x[1]+'] z['+l.z[0]+','+l.z[1]+']');
  console.log('=== 芯片台区域所有工装件 ===');
  for (const p of info.parts) console.log('  '+p.name+' c=('+p.c.join(',')+') sz=('+p.sz.join(',')+') vis='+p.visible);
  await b.close();
})();
