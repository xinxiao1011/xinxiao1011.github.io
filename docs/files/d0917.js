/* 第 117 轮 · 原始零件是否仍存在（隐藏但带名字/几何），以及门架立柱是谁 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9526;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_orig_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = x => +x.toFixed(2);
      const chainVis = o => { let p = o, k = 0; while (p) { if (p.visible === false) k++; p = p.parent; } return k === 0; };
      let all = 0, hidden = 0, hiddenAvail = 0;
      const tall = [];
      const byName = {};
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        all++;
        const cv = chainVis(o);
        if (!cv) { hidden++; }
        const bb = new T.Box3().setFromObject(o);
        const sy = bb.max.y - bb.min.y, sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
        if (sy > 0.30 && sx < 0.14 && sz < 0.14) {
          tall.push({ n: o.name || '(无名)', vis: cv, selfVis: o.visible, sy: +sy.toFixed(2), sx: +sx.toFixed(3), sz: +sz.toFixed(3), y0: +bb.min.y.toFixed(2), x: +((bb.min.x + bb.max.x) / 2).toFixed(2), z: +((bb.min.z + bb.max.z) / 2).toFixed(2), v: o.geometry.attributes.position.count });
        }
        if (!cv && o.geometry.attributes.position.count >= 100) hiddenAvail++;
      });
      L.push(`mesh 总数 ${all}, 被隐藏 ${hidden}, 隐藏但顶点>=100 的 ${hiddenAvail}`);
      L.push(`高细件（h>0.30, 截面<0.14²）共 ${tall.length}`);
      tall.sort((a, b2) => b2.sy - a.sy);
      for (const t of tall.slice(0, 20)) L.push(`  ${t.n} h=${t.sy} ${t.sx}×${t.sz} 底y=${t.y0} 心(${t.x},${t.z}) vis=${t.vis} verts=${t.v}`);
      L.push('batchStats: ' + JSON.stringify(v.batchStats));
      L.push('droppedParts: ' + JSON.stringify(v.droppedParts).slice(0, 300));
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
