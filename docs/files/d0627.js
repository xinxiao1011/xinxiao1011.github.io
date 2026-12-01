/* 第 117 轮 · 找「臂体最高点 / 最靠边」的时刻，并统计臂的运动包络 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9530;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_hh_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, L = [];
      const j1 = v.root.getObjectByName('RIG_J1');
      const arm = [];
      j1.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count >= 300) arm.push(o); });
      // 场景结构高度参考
      L.push('=== 场景结构参考高度 ===');
      v.scene.traverse(o => {
        if (!o.isMesh || !o.name) return;
        if (!/门架|围栏|结构|台架|铝型材|工装101|工装157/.test(o.name)) return;
        const bb = new T.Box3().setFromObject(o);
        L.push(`  ${o.name} y[${bb.min.y.toFixed(2)},${bb.max.y.toFixed(2)}] x[${bb.min.x.toFixed(2)},${bb.max.x.toFixed(2)}] z[${bb.min.z.toFixed(2)},${bb.max.z.toFixed(2)}]`);
      });
      // 全流程包络
      const fa = v.flowAction;
      const bb = new T.Box3(); const rows = [];
      for (let s = 0; s < 10; s++) {
        fa.trigger(); fa.stage = s; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        const tot = new T.Box3(); let topY = -9, topT = 0, topSeg = 0, guard = 0;
        while (fa.active && guard++ < 8000) {
          fa.update(1 / 30);
          if (!fa.active || fa.stage !== s) break;
          for (const a of arm) { bb.setFromObject(a); tot.union(bb); if (bb.max.y > topY) { topY = bb.max.y; topT = fa.elapsed; topSeg = fa.seg; } }
        }
        rows.push(`流程${s + 1}: 包络 y[${tot.min.y.toFixed(2)},${tot.max.y.toFixed(2)}] x[${tot.min.x.toFixed(2)},${tot.max.x.toFixed(2)}] z[${tot.min.z.toFixed(2)},${tot.max.z.toFixed(2)}]  最高 ${topY.toFixed(3)} @段${topSeg} t=${topT.toFixed(2)}`);
        bb.union(tot);
      }
      L.push('=== 各流程臂体包络 ===');
      L.push(...rows);
      L.push(`全局包络 y[${bb.min.y.toFixed(2)},${bb.max.y.toFixed(2)}] x[${bb.min.x.toFixed(2)},${bb.max.x.toFixed(2)}] z[${bb.min.z.toFixed(2)},${bb.max.z.toFixed(2)}]`);
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
