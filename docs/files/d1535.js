/* 第 163 轮 z3：重新精确分析芯片台上层台坑位 + L挡块布局 */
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

    // 1. 所有相关件的 world bbox（芯片75/76/77、L挡块88/96/98、芯片台02）
    for (const n of ['工作台_工装75','工作台_工装76','工作台_工装77','工作台_工装88','工作台_工装96','工作台_工装98']) {
      const o = v.scene.getObjectByName(n);
      if (!o) { out[n]='MISSING'; continue; }
      const bb = new THREE.Box3().setFromObject(o);
      out[n] = { min: bb.min.toArray().map(x=>+x.toFixed(4)), max: bb.max.toArray().map(x=>+x.toFixed(4)), visible: o.visible };
    }

    // 2. 芯片台上层台的坑位：扫描凸台面(y≈2.378)和坑底，找所有凹坑
    const stage = v.scene.getObjectByName('工作台_工装02');
    const g = stage.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const triCount = idx ? idx.count/3 : pos.count/3;
    // 收集所有朝上面(y>0.5)，按高度分：凸台面(2.37~2.39)、坑底(2.37以下)
    const topFaces = [];  // 凸台面
    const pitFaces = [];  // 坑底
    for (let t=0;t<triCount;t++){
      const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
      vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
      const n = vB.clone().sub(vA).cross(vC.clone().sub(vA)); n.normalize();
      if (n.y < 0.5) continue;
      const cy=(vA.y+vB.y+vC.y)/3;
      const cx=(vA.x+vB.x+vC.x)/3, cz=(vA.z+vB.z+vC.z)/3;
      // 上层台：local z 0.235~0.387 → world x 2.8-2.386*z = 2.235~1.877
      if (cx < 1.87 || cx > 2.24) continue;
      if (cy > 2.375 && cy < 2.39) topFaces.push({x:cx,z:cz,y:cy});
      else if (cy > 2.36 && cy <= 2.375) pitFaces.push({x:cx,z:cz,y:cy});
    }
    // 聚类坑底面
    const cells=[];
    for (const f of pitFaces) {
      let found=null;
      for (const c of cells) { if (Math.abs(c.x-f.x)<0.02 && Math.abs(c.z-f.z)<0.02) {found=c;break;} }
      if (found) { found.n++; found.sx+=f.x; found.sz+=f.z; }
      else cells.push({n:1,sx:f.x,sz:f.z});
    }
    out.pits = cells.map(c=>({x:+(c.sx/c.n).toFixed(4), z:+(c.sz/c.n).toFixed(4), n:c.n})).sort((a,b)=>a.x-b.x||a.z-b.z);

    return out;
  });
  console.log('=== 相关件 bbox ===');
  for (const k of Object.keys(info)) {
    if (k === 'pits') continue;
    console.log(k, JSON.stringify(info[k]));
  }
  console.log('=== 坑底聚类（上层台，y 2.36~2.375）===');
  for (const p of info.pits) console.log('  x='+p.x+' z='+p.z+' n='+p.n);
  await b.close();
})();
