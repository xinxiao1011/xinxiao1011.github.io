/* 第 163 轮 h：精确输出列扫描高度值 + 芯片几何精确 bbox */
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
    const out = {};

    // 1. 芯片 75/76/77 的局部几何精确 bbox（直接从 geometry 读）
    out.chipLocal = {};
    for (const n of ['工作台_工装75','工作台_工装76','工作台_工装77']) {
      const o = v.scene.getObjectByName(n);
      if (!o) { out.chipLocal[n]='MISSING'; continue; }
      const pos = o.geometry.attributes.position;
      let xmin=1e9,xmax=-1e9,ymin=1e9,ymax=-1e9,zmin=1e9,zmax=-1e9;
      for (let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i); xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);}
      out.chipLocal[n] = { x:[+xmin.toFixed(4),+xmax.toFixed(4)], y:[+ymin.toFixed(4),+ymax.toFixed(4)], z:[+zmin.toFixed(4),+zmax.toFixed(4)] };
    }

    // 2. 工装02 在 local x=0.5995 列，沿 z 的朝上面高度（精确值）
    const g = stage.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const triCount = idx ? idx.count/3 : pos.count/3;
    const scan = [];
    for (let zi=0; zi<=66; zi++) {
      const z = 0.235 + zi*0.0025;
      let maxY = 0, maxArea = 0;
      for (let t=0;t<triCount;t++){
        const i0=idx?idx.getX(t*3):t*3, i1=idx?idx.getX(t*3+1):t*3+1, i2=idx?idx.getX(t*3+2):t*3+2;
        vA.fromBufferAttribute(pos,i0);vB.fromBufferAttribute(pos,i1);vC.fromBufferAttribute(pos,i2);
        const n = vB.clone().sub(vA).cross(vC.clone().sub(vA));
        const area = n.length()*0.5; n.normalize();
        if (n.y < 0.3) continue;
        const ty=(vA.y+vB.y+vC.y)/3;
        if (ty < 0.99) continue;
        const tx=(vA.x+vB.x+vC.x)/3, tz=(vA.z+vB.z+vC.z)/3;
        if (Math.abs(tx-0.5995) > 0.02) continue;
        if (Math.abs(tz-z) > 0.006) continue;
        if (ty > maxY) { maxY = ty; maxArea = area; }
      }
      scan.push({ z:+z.toFixed(4), y: maxY>0 ? +maxY.toFixed(4) : 0 });
    }
    out.scanX5995 = scan;
    return out;
  });
  console.log('=== 芯片局部 bbox ===');
  for (const k of Object.keys(info.chipLocal)) console.log(k, JSON.stringify(info.chipLocal[k]));
  console.log('=== local x=0.5995 沿 z 的朝上面高度 ===');
  let line='';
  for (const s of info.scanX5995) {
    const h=s.y;
    if (h>=1.0065) line+='#'; else if (h>=1.004) line+='.'; else if (h>=0.995) line+='+'; else line+=' ';
  }
  console.log('z0.235 ' + line + ' z0.40');
  // 输出每个非零高度
  const segs = [];
  for (const s of info.scanX5995) if (s.y>0) segs.push(s.z+'='+s.y);
  console.log(segs.join('  '));
  await b.close();
})();
