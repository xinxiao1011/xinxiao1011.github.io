// 客观量测：台面01 落点上，件体 / 替身夹爪 到 加热台(含三点凸台) 的真实最近距离（网格顶点级）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9292, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9292/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (x, n = 2) => (+x).toFixed(n);

    // 采样一个物体的世界顶点
    const verts = (obj, maxN = 20000) => {
      const out = [];
      obj.updateMatrixWorld(true);
      obj.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry, p = g.attributes.position; if (!p) return;
        const m = new T.Matrix4().copy(o.matrixWorld);
        const step = Math.max(1, Math.floor(p.count / Math.max(1, maxN / 20)));
        for (let i = 0; i < p.count; i += step) out.push(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(m));
      });
      return out;
    };

    // 加热台 + 三个凸台
    const heat = v.scene.getObjectByName('工作台_工装72');
    const dots = ['工作台_工装50', '工作台_工装51', '工作台_工装52'].map(n => v.scene.getObjectByName(n)).filter(Boolean);
    const HV = [].concat(verts(heat, 9000), ...dots.map(d => verts(d, 2000)));
    L.push(`加热台顶点采样 ${HV.length}（含 ${dots.length} 个凸台）`);

    // 快进到「静置中」与「刚松爪」两个时刻各量一次
    const measureAt = (seg, local) => {
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 20000) {
        const s = fa.state();
        if (s.stage === 5 && s.seg === seg && s.local >= local) break;
        fa.update(0.02);
      }
      fa.active = false;
      v.root.updateMatrixWorld(true);

      const res = { seg: fa.seg, elapsed: +fa.elapsed.toFixed(2) };
      // 件（散热器）
      const pv = verts(fa.heat, 20000);
      let minD = 9, at = null;
      for (const p of pv) for (const h of HV) { const d = p.distanceTo(h); if (d < minD) { minD = d; at = p.clone(); } }
      res.partD = minD; res.partAt = at;
      // 替身夹爪
      if (fa.tool && fa.tool.visible) {
        const jv = verts(fa.tool, 20000);
        let jd = 9, jat = null;
        for (const p of jv) for (const h of HV) { const d = p.distanceTo(h); if (d < jd) { jd = d; jat = p.clone(); } }
        res.jawD = jd; res.jawAt = jat; res.jawN = jv.length;
      }
      return res;
    };

    for (const [tag, seg, local] of [['松爪·刚落在台面01', 16, 0.85], ['静置中（等 10 秒）', 18, 0.5], ['静置完再夹起', 19, 0.95]]) {
      const r = measureAt(seg, local);
      L.push('');
      L.push(`【${tag}】 seg=${r.seg} t=${r.elapsed}`);
      L.push(`  件   最近距加热台 ${f(r.partD * 1000, 2)} mm   最近点 (${f(r.partAt.x, 4)}, ${f(r.partAt.y, 4)}, ${f(r.partAt.z, 4)})`);
      if (r.jawD !== undefined) L.push(`  夹爪 最近距加热台 ${f(r.jawD * 1000, 2)} mm   最近点 (${f(r.jawAt.x, 4)}, ${f(r.jawAt.y, 4)}, ${f(r.jawAt.z, 4)})`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
