// 对照取证：按用户截图 #2 / #4 的机位，单独把夹爪头部拍出来，确认「那块带两根蓝管的板」到底是哪一层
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
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9336/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  // 只留本组 + 打印每个子网格中心，便于把屏幕里的块对上名字
  const rows = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    let arm = null; v.scene.traverse(o => { if (o.name === '下料机械手' && o.isGroup) arm = o; });
    const keep = new Set(); arm.traverse(o => keep.add(o));
    v.scene.traverse(o => { if ((o.isMesh || o.isLine) && !keep.has(o)) o.visible = false; });
    arm.traverse(o => { if (o.isMesh) o.visible = true; });
    const out = [];
    arm.traverse(o => {
      if (!o.isMesh) return;
      const bb = new TH.Box3().setFromObject(o); if (bb.isEmpty()) return;
      const s = bb.getSize(new TH.Vector3()), c = bb.getCenter(new TH.Vector3());
      out.push({ n: o.name, size: [s.x, s.y, s.z].map(v => +(v * 1000).toFixed(1)), ctr: [c.x, c.y, c.z].map(v => +(v * 1000).toFixed(1)) });
    });
    return out.filter(r => /转接|气爪|导轨|滑台|白|爪|快插|气管/.test(r.n));
  });
  console.log('头部各件（世界 mm）：');
  for (const r of rows) console.log('  ' + r.n.padEnd(26) + ' size ' + JSON.stringify(r.size).padEnd(24) + ' ctr ' + JSON.stringify(r.ctr));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(400);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('  → ' + n); };

  // #2/#4 是俯视斜拍一块板：试「正上方略偏 +z」
  const T = [1.435, 2.28, 2.16];
  await cam([1.30, 2.62, 1.92], T, 26); await shot('id_a');
  await cam([1.52, 2.60, 1.94], T, 26); await shot('id_b');
  await cam([1.435, 2.72, 2.05], T, 26); await shot('id_c');
  // 正面平视头部（对应 #1/#3 的机位）
  await cam([1.435, 2.19, 1.90], [1.435, 2.17, 2.155], 26); await shot('id_front');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
