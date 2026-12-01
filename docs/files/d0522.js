/* 第 117 轮 · 覆盖率自检：渲染用的 BATCH_* 每个采样顶点，审计网格里是否有静态三角面覆盖 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9532;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_cov_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = x => +x.toFixed(3);
      v.scene.updateMatrixWorld(true);
      // 1) 各类三角面数量
      let triArm = 0, triCarry = 0, triBatch = 0, triNamed = 0, cntNamed = 0, cntBatch = 0;
      const j1 = v.root.getObjectByName('RIG_J1');
      const armSet = new Set(); j1.traverse(o => armSet.add(o));
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
        if (armSet.has(o)) { triArm += n; return; }
        if (/^BATCH_/.test(o.name || '')) { triBatch += n; cntBatch++; return; }
        if (o.name) { triNamed += n; cntNamed++; }
      });
      L.push(`三角面：臂=${Math.round(triArm)}  BATCH=${Math.round(triBatch)}(${cntBatch}件)  有名零件=${Math.round(triNamed)}(${cntNamed}件)  carry未计`);
      // 2) 覆盖率：从每个 BATCH 抽 800 顶点，看周围 5cm 内是否有「有名零件」的三角面
      const named = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (armSet.has(o) || !o.name || /^BATCH_|^LABEL_/.test(o.name)) return;
        named.push(o);
      });
      const nv = [];
      for (const o of named) {
        const pa = o.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pa.count / 400));
        const m = o.matrixWorld, vv = new T.Vector3();
        for (let i = 0; i < pa.count; i += step) { vv.fromBufferAttribute(pa, i).applyMatrix4(m); nv.push(vv.x, vv.y, vv.z); }
      }
      L.push(`有名零件采样点 ${nv.length / 3}`);
      // 粗格 5cm 占据
      const CL = 0.05;
      const key = (i, j, k) => i + ',' + j + ',' + k;
      const set = new Set();
      for (let i = 0; i < nv.length; i += 3) set.add(key(Math.floor(nv[i] / CL), Math.floor(nv[i + 1] / CL), Math.floor(nv[i + 2] / CL)));
      let tot = 0, hit = 0;
      const miss = [];
      for (const bm of (v.batches || [])) {
        const m = bm.mesh || bm;
        if (!m.visible) continue;
        const pa = m.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pa.count / 800));
        const vv = new T.Vector3();
        let h = 0, t = 0;
        for (let i = 0; i < pa.count; i += step) {
          vv.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld);
          t++;
          const i0 = Math.floor(vv.x / CL), j0 = Math.floor(vv.y / CL), k0 = Math.floor(vv.z / CL);
          let ok = false;
          for (let di = -1; di <= 1 && !ok; di++) for (let dj = -1; dj <= 1 && !ok; dj++) for (let dk = -1; dk <= 1; dk++) {
            if (set.has(key(i0 + di, j0 + dj, k0 + dk))) { ok = true; break; }
          }
          if (ok) h++; else if (miss.length < 8) miss.push(`(${f(vv.x)},${f(vv.y)},${f(vv.z)})`);
        }
        L.push(`  ${bm.name}: 采样 ${t}，命中 ${h} (${(h / t * 100).toFixed(1)}%)`);
        tot += t; hit += h;
      }
      L.push(`总覆盖率 ${(hit / tot * 100).toFixed(1)}%`);
      if (miss.length) L.push('未命中样例: ' + miss.join(' '));
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
