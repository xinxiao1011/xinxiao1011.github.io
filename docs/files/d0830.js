// 第 84 轮：核对「下料机械手 / 下料夹爪」两条标签的锚点世界坐标，并出带标签的近景
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9347, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1180, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const warns = []; pg.on('console', m => { const t = m.text(); if (/标注|缺失|warn/i.test(t)) warns.push(t); });
  await pg.goto('http://127.0.0.1:9347/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);
  const info = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE, v = window.__twin;
    v.scene.updateMatrixWorld(true);
    const f = n => +(n * 1000).toFixed(0);
    const out = { labels: [], tree: [], total: (v.labels || []).length };
    for (const L of v.labels || []) {
      if (!/下料/.test(L.spec.text || '')) continue;
      const bb = L.bb, t = L.spec.at || [0.5, 1, 0.5];
      const p = new TH.Vector3(
        bb.min.x + (bb.max.x - bb.min.x) * t[0],
        bb.min.y + (bb.max.y - bb.min.y) * t[1],
        bb.min.z + (bb.max.z - bb.min.z) * t[2]).applyMatrix4(L.mesh.matrixWorld);
      out.labels.push({ text: L.spec.text, tag: L.spec.tag, mesh: L.mesh.name, at: [f(p.x), f(p.y), f(p.z)] });
    }
    for (const m of v.meshes) if (/^下料机械手/.test(m.name)) out.tree.push(m.name);
    return out;
  });
  console.log('标签总数', info.total);
  for (const L of info.labels) console.log('  ', L.text, '/', L.tag, '→', L.mesh, ' 世界', L.at.join(','));
  console.log('部件树里名下料机械手的件数', info.tree.length);
  for (const n of info.tree) console.log('   ', n);
  console.log('告警:', warns.length ? warns.join(' | ') : '无');
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');

  await pg.evaluate(() => {
    const v = window.__twin;
    v.toggleLabels(true);
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.controls.target.set(1.02, 2.06, 2.16);
    v.camera.position.set(2.05, 2.75, 1.35);
    v.camera.lookAt(v.controls.target); v.controls.update();
  });
  await wait(600);
  await pg.screenshot({ path: path.join(ROOT, '_checks/s84_labels.png') });
  console.log('  shot s84_labels');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
