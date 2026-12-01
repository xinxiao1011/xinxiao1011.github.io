/* 第 159 轮 k：工装03 里到底还留着多少"格位凸台"三角面（开挖前干跑） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const o = v.scene.getObjectByName('工作台_工装03');
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const m = o.matrixWorld;
    const CELLS = [{ k: 'second', x: 1.2356, z: 0.1107 }, { k: 'third', x: 1.2356, z: -0.0802 }];
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), ctr = new T.Vector3();
    const per = {}; let total = idx ? idx.count / 3 : 0;
    for (const cell of CELLS) per[cell.k] = { n: 0, y0: 9, y1: -9, x0: 9, x1: -9, z0: 9, z1: -9 };
    for (let i = 0; i < idx.count; i += 3) {
      const i0 = idx.getX(i), i1 = idx.getX(i + 1), i2 = idx.getX(i + 2);
      a.fromBufferAttribute(pos, i0).applyMatrix4(m); b.fromBufferAttribute(pos, i1).applyMatrix4(m); c.fromBufferAttribute(pos, i2).applyMatrix4(m);
      ctr.set((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
      if (ctr.y < 2.0505 || ctr.y > 2.30) continue;
      for (const cell of CELLS) {
        if (Math.abs(ctr.x - cell.x) < 0.058 && Math.abs(ctr.z - cell.z) < 0.058) {
          const P = per[cell.k]; P.n++;
          P.y0 = Math.min(P.y0, a.y, b.y, c.y); P.y1 = Math.max(P.y1, a.y, b.y, c.y);
          P.x0 = Math.min(P.x0, a.x, b.x, c.x); P.x1 = Math.max(P.x1, a.x, b.x, c.x);
          P.z0 = Math.min(P.z0, a.z, b.z, c.z); P.z1 = Math.max(P.z1, a.z, b.z, c.z);
          break;
        }
      }
    }
    // 再统计：盒体自身 bbox，确认凸台把盒子包住
    const bx = v.scene.getObjectByName('补_盒台盒子_second_盒体');
    const bb = new T.Box3().setFromObject(bx);
    return { total: Math.round(total), indexed: !!idx, per, box: [R(bb.min.x), R(bb.max.x), R(bb.min.y), R(bb.max.y), R(bb.min.z), R(bb.max.z)] };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
