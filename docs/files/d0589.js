const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9751;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 600000 });
  const pg = await b.newPage();
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1/60);
    v.scene.updateMatrixWorld(true);
    const rows = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      if (!/IRB_/.test(o.name || '')) return;
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
      rows.push({ n: o.name, vis: o.visible, pvis: o.parent ? o.parent.visible : null,
        c: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)], s: [+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2)],
        mat: Array.isArray(o.material) ? 'multi' : (o.material && o.material.type) });
    });
    /* 腕罩：名字里带 WRIST 的都列出来 */
    const wrist = [];
    v.scene.traverse(o => { if (o.name && /WRIST|J4/i.test(o.name)) wrist.push((o.isMesh?'MESH ':'') + o.type + ' ' + o.name + ' vis=' + o.visible); });
    return { rows, wrist };
  });
  out.rows.forEach(r => console.log(`${r.vis ? 'V' : 'x'}${r.pvis ? '' : '(p隐藏)'} ${r.n.padEnd(22)} c=${JSON.stringify(r.c)} s=${JSON.stringify(r.s)} ${r.mat}`));
  console.log('--- 名字带 WRIST/J4 ---'); out.wrist.forEach(s => console.log('  ' + s));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
