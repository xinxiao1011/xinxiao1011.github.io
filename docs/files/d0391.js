/* 第 117 轮 · 探测：ABB 机械臂各件是谁、静止时在哪、场景静态件有多少 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9521;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_p117_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);
    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = x => +x.toFixed(4);
      v.scene.updateMatrixWorld(true);
      // 机械臂子树：RIG_J1 之下
      const j1 = v.root.getObjectByName('RIG_J1');
      const inArm = new Set(); if (j1) j1.traverse(o => inArm.add(o));
      const rows = [];
      if (j1) j1.traverse(o => {
        if (!o.isMesh) return;
        const bb = new T.Box3().setFromObject(o);
        rows.push(`${o.name}  verts=${o.geometry.attributes.position.count}  AABB[${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}]~[${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)}]`);
      });
      L.push('=== RIG_J1 子树里的 mesh (' + rows.length + ') ===');
      L.push(...rows);
      // 静态件统计
      let n = 0, nvis = 0, tris = 0;
      const names = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        n++;
        if (!o.visible) return;
        nvis++;
        const idx = o.geometry.index; tris += (idx ? idx.count : o.geometry.attributes.position.count) / 3;
        names.push(o.name || '(无名)');
      });
      L.push(`=== 全场景 mesh: ${n}（可见 ${nvis}），三角面 ${Math.round(tris)} ===`);
      L.push('场景根 children: ' + v.root.children.map(c => c.name || c.type).join(', '));
      L.push('__twin keys: ' + Object.keys(v).join(', '));
      L.push('flowAction keys: ' + Object.keys(v.flowAction).filter(k => typeof v.flowAction[k] !== 'function').join(', '));
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
