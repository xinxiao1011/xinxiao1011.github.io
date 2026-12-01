// 第 112 轮：校验「吸盘」标签是否生成、落点是否在吸盘上
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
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
  await new Promise(r => server.listen(9405, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 940 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
  await pg.goto('http://127.0.0.1:9405/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(1200);
  const r = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    const L = (v.labels || []).map(o => o.name || o.text || '?');
    const cupMeshes = v.meshes.filter(m => (m.userData || {}).cn === '吸盘');
    const g = v.cupSeated;
    const bb = g ? new TH.Box3().setFromObject(g) : null;
    const c = bb ? bb.getCenter(new TH.Vector3()) : null;
    let lblPos = null, lblTxt = null;
    (v.labels || []).forEach(o => {
      const t = String(o.name || o.text || '');
      if (t.includes('吸盘')) {
        const p = new TH.Vector3(); o.getWorldPosition(p);
        lblPos = p.toArray().map(n => +n.toFixed(3)); lblTxt = t;
      }
    });
    return {
      labelCount: L.length,
      hasCupLabel: L.some(s => String(s).includes('吸盘')),
      cupLabel: lblTxt, cupLabelPos: lblPos,
      cupCenter: c ? c.toArray().map(n => +n.toFixed(3)) : null,
      cupBB: bb ? [bb.min.toArray().map(n => +n.toFixed(4)), bb.max.toArray().map(n => +n.toFixed(4))] : null,
      cupMeshes: cupMeshes.length,
      treeHas: document.querySelectorAll('.leaf').length,
      parts: v.meshes.length,
    };
  });
  console.log(JSON.stringify(r, null, 1));
  console.log('errors:', errs.length ? errs.slice(0, 6) : 'none');
  await b.close(); server.close();
})();
