/* 第 157 轮 f：工装02 到底包含什么（按 y 分层的三角面 / 每层 footprint） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装02');
    o.updateMatrixWorld(true);
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const m = o.matrixWorld;
    const a = new T.Vector3(), bb = new T.Vector3(), c = new T.Vector3();
    const tri = idx ? idx.count / 3 : pos.count / 3;
    const bands = new Map();
    for (let t = 0; t < tri; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
      a.fromBufferAttribute(pos,i0).applyMatrix4(m); bb.fromBufferAttribute(pos,i1).applyMatrix4(m); c.fromBufferAttribute(pos,i2).applyMatrix4(m);
      const y = Math.floor(((a.y+bb.y+c.y)/3) * 20) / 20;   // 5 cm 分层
      const B = bands.get(y) || { n: 0, x0: 9, x1: -9, z0: 9, z1: -9 };
      B.n++;
      B.x0 = Math.min(B.x0,a.x,bb.x,c.x); B.x1 = Math.max(B.x1,a.x,bb.x,c.x);
      B.z0 = Math.min(B.z0,a.z,bb.z,c.z); B.z1 = Math.max(B.z1,a.z,bb.z,c.z);
      bands.set(y, B);
    }
    return [...bands.entries()].sort((p,q) => p[0]-q[0]).map(([y,B]) => ({ y: R(y), n: B.n, x: [R(B.x0),R(B.x1)], z: [R(B.z0),R(B.z1)] }));
  });
  out.forEach(r => console.log(JSON.stringify(r)));
  await b.close();
})();
