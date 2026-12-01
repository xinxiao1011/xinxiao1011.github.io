/* 第 117 轮 · 定点零件的身份核查：AABB / 是否隐藏 / 同名件 / 与合并批次的包含关系 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9527;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const NAMES = (process.argv[2] || '工作台_台面03').split(',');
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_nm_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    const out = await pg.evaluate((NAMES) => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = x => +x.toFixed(3);
      v.scene.updateMatrixWorld(true);
      for (const nm of NAMES) {
        const hits = [];
        v.scene.traverse(o => { if (o.isMesh && o.name === nm) hits.push(o); });
        L.push(`### ${nm}  命中 ${hits.length} 件`);
        for (const o of hits) {
          const bb = new T.Box3().setFromObject(o);
          const par = o.parent ? (o.parent.name || o.parent.type) : '-';
          L.push(`   verts=${o.geometry.attributes.position.count} selfVis=${o.visible} parent=${par}`);
          L.push(`   AABB[${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}]~[${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)}]  尺寸 ${f(bb.max.x - bb.min.x)}×${f(bb.max.y - bb.min.y)}×${f(bb.max.z - bb.min.z)}`);
        }
      }
      // 台面系列全列一遍，看谁是最终可见的那块
      L.push('### 台面系列');
      const rows = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.name) return;
        if (!/^工作台_台面/.test(o.name)) return;
        const bb = new T.Box3().setFromObject(o);
        rows.push(`${o.name} vis=${o.visible} y[${f(bb.min.y)},${f(bb.max.y)}] x[${f(bb.min.x)},${f(bb.max.x)}] z[${f(bb.min.z)},${f(bb.max.z)}] verts=${o.geometry.attributes.position.count}`);
      });
      L.push(...rows);
      return L.join('\n');
    }, NAMES);
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
