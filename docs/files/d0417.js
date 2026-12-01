/* 第 117 轮 · 确认 BATCH_* 合并件里都是什么（是否含高立柱/门架） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9525;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_bt_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = x => +x.toFixed(3);
      L.push('batches: ' + (v.batches || []).length);
      for (const bm of (v.batches || [])) {
        const m = bm.mesh || bm;
        const bb = new T.Box3().setFromObject(m);
        const nv = m.geometry && m.geometry.attributes.position ? m.geometry.attributes.position.count : -1;
        L.push(`  ${bm.name || m.name}  verts=${nv}  visible=${m.visible}  AABB[${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}]~[${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)}]  keys=${Object.keys(bm).join('/')}`);
      }
      // 找所有"高而细"的可见静态件（疑似门架立柱）
      L.push('=== 高细件（高度>0.35 且 底面积<(0.12)^2） ===');
      const tall = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (!o.visible) return;
        const bb = new T.Box3().setFromObject(o);
        const sy = bb.max.y - bb.min.y, sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
        if (sy > 0.35 && sx < 0.12 && sz < 0.12) tall.push({ n: o.name || '(无名)', sy: +sy.toFixed(2), sx: +sx.toFixed(3), sz: +sz.toFixed(3), y0: +bb.min.y.toFixed(2), x: +((bb.min.x + bb.max.x) / 2).toFixed(2), z: +((bb.min.z + bb.max.z) / 2).toFixed(2) });
      });
      tall.sort((a, b2) => b2.sy - a.sy);
      for (const t of tall.slice(0, 24)) L.push(`  ${t.n}  h=${t.sy} ${t.sx}×${t.sz}  底y=${t.y0}  中心(${t.x},${t.z})`);
      L.push('高细件总数 ' + tall.length);
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
