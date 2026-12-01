/* 第 163 轮 i：精确定位 6 个坑位中心（空行 + 芯片行） */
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
    const stage = v.scene.getObjectByName('工作台_工装02');
    const g = stage.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();

    // 找所有"坑底"朝上面：y 在 1.003~1.0065（低于凸台面 1.008~1.01，是凹槽底部）
    const triCount = idx ? idx.count/3 : pos.count/3;
    const pits = [];
    for (let t=0;t<triCount;t++){
      const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
      vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
      const n = vB.clone().sub(vA).cross(vC.clone().sub(vA));
      const area = n.length()*0.5; n.normalize();
      if (n.y < 0.5) continue;
      const ty=(vA.y+vB.y+vC.y)/3;
      if (ty < 1.003 || ty > 1.0065) continue;
      const tx=(vA.x+vB.x+vC.x)/3, tz=(vA.z+vB.z+vC.z)/3;
      if (tx<0.55||tx>0.80||tz<0.235||tz>0.39) continue;
      pits.push({ x:tx, z:tz, y:ty, area });
    }
    // 聚类（每个坑位）
    const cells=[];
    for (const f of pits) {
      let found=null;
      for (const c of cells) { if (Math.abs(c.x-f.x)<0.025 && Math.abs(c.z-f.z)<0.025) {found=c;break;} }
      if (found) { found.n++; found.sx+=f.x; found.sz+=f.z; found.sy+=f.y; found.area+=f.area;
        found.xmin=Math.min(found.xmin,f.x); found.xmax=Math.max(found.xmax,f.x);
        found.zmin=Math.min(found.zmin,f.z); found.zmax=Math.max(found.zmax,f.z); }
      else cells.push({ n:1, sx:f.x, sz:f.z, sy:f.y, area:f.area, xmin:f.x, xmax:f.x, zmin:f.z, zmax:f.z });
    }
    return cells.map(c=>({ cx:+(c.sx/c.n).toFixed(4), cz:+(c.sz/c.n).toFixed(4), cy:+(c.sy/c.n).toFixed(4),
      n:c.n, x:[+c.xmin.toFixed(4),+c.xmax.toFixed(4)], z:[+c.zmin.toFixed(4),+c.zmax.toFixed(4)] }))
      .sort((a,b)=>a.cz-b.cz || a.cx-b.cx);
  });
  console.log('坑底聚类（y 1.003~1.0065）：');
  for (const c of info) console.log('  x='+c.cx+' z='+c.cz+' y='+c.cy+' n='+c.n+' x['+c.x[0]+','+c.x[1]+'] z['+c.z[0]+','+c.z[1]+']');
  await b.close();
})();
