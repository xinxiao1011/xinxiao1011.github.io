/* 第 160 轮 c：两台摄像头射线拾取现状 + 批次是否带 index + 件在 this.meshes 里的位置 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, R = n => +n.toFixed(4);
    const res = { batches: [], meshesHas: {}, picks: [] };
    for (const n of ['BATCH_新_结构铝', 'BATCH_新_深灰件']) {
      const o = v.scene.getObjectByName(n);
      if (!o) continue;
      res.batches.push({ n, idx: !!o.geometry.index, verts: o.geometry.attributes.position.count,
        tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
        parent: o.parent && o.parent.name, mat: o.material.name });
    }
    for (const n of ['工作台_工装67', '工作台_工装41', '补_盒台盒子_second_盒体']) {
      const i = v.meshes.findIndex(m => m.name === n);
      res.meshesHas[n] = i;
    }
    // 从正前方打射线到两台摄像头
    const shots = [
      { from: [-0.76, 2.60, 2.30], to: [-0.76, 2.60, 0.96], tag: 'cam1' },
      { from: [-2.18, 2.47, 0.80], to: [-2.18, 2.47, 0.01], tag: 'cam2' },
    ];
    for (const s of shots) {
      const rc = new T.Raycaster(new T.Vector3(...s.from), new T.Vector3(...s.to).sub(new T.Vector3(...s.from)).normalize());
      const hits = rc.intersectObjects(v.meshes, false).slice(0, 4)
        .map(h => ({ n: h.object.name, d: R(h.distance), vis: h.object.visible, mat: h.object.material && h.object.material.name }));
      res.picks.push({ tag: s.tag, hits });
    }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
