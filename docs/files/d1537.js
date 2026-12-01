/* 第 163 轮 z5：精确获取下层台芯片74和空位坐标 */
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
    for (const n of ['工作台_工装74','工作台_工装92','工作台_工装93','工作台_工装97']) {
      const o = v.scene.getObjectByName(n);
      if (!o) { out[n]='MISSING'; continue; }
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      out[n] = { min: bb.min.toArray().map(x=>+x.toFixed(6)), max: bb.max.toArray().map(x=>+x.toFixed(6)),
        center: c.toArray().map(x=>+x.toFixed(6)), local: null };
      // 局部坐标（geometry）
      const g = o.geometry;
      const pos = g.attributes.position;
      let xmin=1e9,xmax=-1e9,ymin=1e9,ymax=-1e9,zmin=1e9,zmax=-1e9;
      for (let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i); xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);}
      out[n].local = { x:[+xmin.toFixed(6),+xmax.toFixed(6)], y:[+ymin.toFixed(6),+ymax.toFixed(6)], z:[+zmin.toFixed(6),+zmax.toFixed(6)] };
      out[n].visible = o.visible;
      out[n].mat = o.material?.name;
    }
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
