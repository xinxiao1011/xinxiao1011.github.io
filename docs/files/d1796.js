// 补拍：盖子扣在盒口上的近景（两个角度）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(ROOT, '_checks');
(async () => {
  await new Promise(r => server.listen(9310, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9310/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  // 跑到流程七结束（终态：盖子已扣好）
  const st = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 30000) fa.update(0.02);
    return { stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2),
      lid: [+fa.lid.position.x.toFixed(4), +fa.lid.position.y.toFixed(4), +fa.lid.position.z.toFixed(4)] };
  });
  console.log('终态 ' + JSON.stringify(st));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(430);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  // A. 从 +x 侧平视盒口高度（看盖子是否压在口沿上）
  await cam([0.4165 + 0.42, 2.128 + 0.10, 0.1233 + 0.03], [0.4165, 2.128, 0.1233], 22);
  await shot('_f7_07_seam_side');

  // B. 从 +x+z 45° 俯看盒口四角
  await cam([0.4165 + 0.30, 2.128 + 0.28, 0.1233 + 0.30], [0.4165, 2.125, 0.1233], 22);
  await shot('_f7_08_corner');

  // C. 拉近到盒口左上角（看盖底与口沿的缝）
  await cam([0.4165 + 0.20, 2.128 + 0.07, 0.1233 + 0.16], [0.4165 + 0.030, 2.128, 0.1233 + 0.030], 16);
  await shot('_f7_09_seam_close');

  // D. 全景（整块固定台，盖子已扣）
  await cam([0.4165 + 0.72, 2.20 + 0.52, 0.1233 + 0.72], [0.4165, 2.10, 0.1233], 30);
  await shot('_f7_10_wide');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
