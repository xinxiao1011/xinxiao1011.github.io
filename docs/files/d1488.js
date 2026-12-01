/* 第 161 轮 e：最终验收 —— 指标 / 叠面 / 三件点选高亮回退 / 页面错误 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1600));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const names = ['摄像头_黑', '摄像头2_黑', '摄像头2_挡板_蓝'];
    const res = {
      info: { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles,
              textures: v.renderer.info.memory.textures, parts: v.meshes.length },
      overlap: [], select: [],
    };
    // 叠面：三个独立件的世界包围盒内，批次网格的顶点数（应为 0）
    for (const n of names) {
      const o = v.scene.getObjectByName(n);
      o.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(o);
      let inBox = 0;
      for (const batch of v.batches || []) {
        const g = batch.geometry, p = g.attributes.position, idx = g.index, m = batch.matrixWorld;
        const a = new T.Vector3();
        for (let i = 0; i < (idx ? idx.count : p.count); i++) {
          const j = idx ? idx.getX(i) : i;
          a.fromBufferAttribute(p, j).applyMatrix4(m);
          if (a.x > bb.min.x + 0.002 && a.x < bb.max.x - 0.002 &&
              a.y > bb.min.y + 0.002 && a.y < bb.max.y - 0.002 &&
              a.z > bb.min.z + 0.002 && a.z < bb.max.z - 0.002) inBox++;
        }
      }
      res.overlap.push({ n, batchVertsInBox: inBox });
    }
    // 点选 → 高亮 → 取消 → 回退
    for (const n of names) {
      const o = v.scene.getObjectByName(n);
      const before = '#' + o.material.color.getHexString();
      v.select(o);
      const hi = { mat: o.material.name, color: '#' + o.material.color.getHexString(),
                   emissive: o.material.emissive ? '#' + o.material.emissive.getHexString() : '-' };
      v.clearSelection();
      const after = '#' + o.material.color.getHexString();
      res.select.push({ n, before, hi, after, back: o.material === o.userData.matOriginal, cn: o.userData.cn });
    }
    // 标签仍在（锚点用原件，原件仍在场景里）
    res.labels = ['工作台_工装67', '工作台_工装41'].map(n => ({ n, exists: !!v.scene.getObjectByName(n) }));
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  console.log('PAGEERR ' + JSON.stringify(errs));
  await b.close();
})();
