/* 第 163 轮 j：坑底直方图 + 大聚类找 6 坑位中心 */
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
    const triCount = idx ? idx.count/3 : pos.count/3;
    // 收集坑底面（y 1.003~1.0065），用面积加权
    const faces = [];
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
      faces.push({ x:tx, z:tz, area });
    }
    // 大聚类（半径 0.018），面积加权质心
    const cells=[];
    for (const f of faces) {
      let found=null;
      for (const c of cells) { if (Math.abs(c.x-f.x)<0.018 && Math.abs(c.z-f.z)<0.018) {found=c;break;} }
      if (found) { found.ax += f.x*f.area; found.az += f.z*f.area; found.aw += f.area; found.n++; }
      else cells.push({ x:f.x, z:f.z, ax:f.x*f.area, az:f.z*f.area, aw:f.area, n:1 });
    }
    // 过滤：只保留面积大的坑底（真坑位），去掉零散小面
    return cells.map(c=>({ cx:+(c.ax/c.aw).toFixed(4), cz:+(c.az/c.aw).toFixed(4), n:c.n, area:+c.aw.toFixed(5) }))
      .sort((a,b)=>a.cz-b.cz || a.cx-b.cx);
  });
  console.log('坑底大聚类（半径0.018，面积加权）：');
  let total = 0;
  for (const c of info) { console.log('  x='+c.cx+' z='+c.cz+' n='+c.n+' area='+c.area); total += c.n; }
  console.log('总坑底面数：'+total+'，总簇数：'+info.length);
  await b.close();
})();
