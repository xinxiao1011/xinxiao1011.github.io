// 隔离「亮边与端盖」（aluL）与「白色 L 形包夹指」（pla）两组，确认用户截图里的部件到底是哪一块。
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = path.join(ROOT, '_checks');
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
  await new Promise(r => server.listen(9336, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9336/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  const info = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    let arm = null;
    v.scene.traverse(o => { if (o.name === '下料机械手' && o.isGroup) arm = o; });
    const out = {};
    arm.traverse(o => {
      if (!o.isMesh) return;
      const bb = new TH.Box3().setFromObject(o);
      const s = bb.getSize(new TH.Vector3()), c = bb.getCenter(new TH.Vector3());
      out[o.material.name || o.name] = {
        n: o.name,
        size: [+(s.x * 1000).toFixed(1), +(s.y * 1000).toFixed(1), +(s.z * 1000).toFixed(1)],
        ctr: [+(c.x * 1000).toFixed(1), +(c.y * 1000).toFixed(1), +(c.z * 1000).toFixed(1)],
        min: [+(bb.min.x * 1000).toFixed(1), +(bb.min.y * 1000).toFixed(1), +(bb.min.z * 1000).toFixed(1)],
        max: [+(bb.max.x * 1000).toFixed(1), +(bb.max.y * 1000).toFixed(1), +(bb.max.z * 1000).toFixed(1)],
      };
    });
    return out;
  });
  console.log('本组各网格：');
  for (const [k, r] of Object.entries(info)) {
    console.log('  ' + k.padEnd(9) + r.n.padEnd(32) + ' size ' + JSON.stringify(r.size).padEnd(24) + ' ctr ' + JSON.stringify(r.ctr));
    console.log('           min ' + JSON.stringify(r.min) + '  max ' + JSON.stringify(r.max));
  }

  // 只保留指定材质
  const only = async keys => pg.evaluate(ks => {
    const v = window.__twin;
    v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
    let arm = null; v.scene.traverse(o => { if (o.name === '下料机械手' && o.isGroup) arm = o; });
    arm.traverse(o => { if (o.isMesh && ks.some(k => (o.name || '').includes(k))) o.visible = true; });
  }, keys);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(420);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  → ' + n); };

  const T = [1.419, 2.20, 2.163];
  await only(['亮边']);
  await cam([1.419, 2.20, 1.30], T, 30); await shot('ia_aluL_front');
  await cam([1.95, 2.55, 1.45], T, 30);  await shot('ia_aluL_iso');

  await only(['亮边', '白色 L']);
  await cam([1.419, 2.20, 1.30], T, 30); await shot('ia_both_front');
  await cam([1.95, 2.55, 1.45], T, 30);  await shot('ia_both_iso');

  await only(['白色 L']);
  await cam([1.95, 2.55, 1.45], T, 30);  await shot('ia_pla_iso');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
