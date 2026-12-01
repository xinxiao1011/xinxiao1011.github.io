/* 第 161 轮 f：严格叠面检查 —— 新件三角面签名是否还残留在批次里 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const names = ['摄像头_黑', '摄像头2_黑', '摄像头2_挡板_蓝'];
    const res = {};
    for (const n of names) {
      const o = v.scene.getObjectByName(n);
      const p = o.geometry.attributes.position, m = o.matrixWorld;
      const a = new T.Vector3(), b2 = new T.Vector3(), c = new T.Vector3();
      const sig = new Set();
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i).applyMatrix4(m);
        b2.fromBufferAttribute(p, i + 1).applyMatrix4(m);
        c.fromBufferAttribute(p, i + 2).applyMatrix4(m);
        const k = [a, b2, c].map(q => [q.x, q.y, q.z].map(x => x.toFixed(4)).join(',')).sort().join('|');
        sig.add(k);
      }
      let dup = 0;
      for (const batch of v.batches) {
        const g = batch.geometry, bp = g.attributes.position, idx = g.index, bm = batch.matrixWorld;
        const q = new T.Vector3(), r2 = new T.Vector3(), s2 = new T.Vector3();
        for (let i = 0; i < idx.count; i += 3) {
          q.fromBufferAttribute(bp, idx.getX(i)).applyMatrix4(bm);
          r2.fromBufferAttribute(bp, idx.getX(i + 1)).applyMatrix4(bm);
          s2.fromBufferAttribute(bp, idx.getX(i + 2)).applyMatrix4(bm);
          const k = [q, r2, s2].map(z => [z.x, z.y, z.z].map(x => x.toFixed(4)).join(',')).sort().join('|');
          if (sig.has(k)) dup++;
        }
      }
      res[n] = { ownTris: sig.size, duplicateTrisInBatches: dup };
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
