// 流程六 3 张定妆照（固定机位、件贴台面的低角度），用于确认「不穿模」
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
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9280, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9280/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const seek = async (seg, local) => {
    const st = await pg.evaluate((sk, lc) => {
      const fa = window.__twin.flowAction;
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 20000) {
        const s = fa.state();
        if (s.stage > 5 || (s.stage === 5 && s.seg > sk)) break;
        if (s.stage === 5 && s.seg === sk && s.local >= lc) break;
        fa.update(0.02);
      }
      fa.active = false;
      return { seg: fa.seg, elapsed: +fa.elapsed.toFixed(2), p: [+fa.heat.position.x.toFixed(3), +fa.heat.position.y.toFixed(3), +fa.heat.position.z.toFixed(3)] };
    }, seg, local);
    await wait(200); return st;
  };
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(420);
  };

  // A. 加热台上（正面低角度，能看到芯片薄层压在盘面上）
  let st = await seek(11, 0.5);
  console.log('A', JSON.stringify(st));
  await cam([-0.06, 1.995, 0.93], [-0.528, 1.975, 0.4125], 19);
  await pg.screenshot({ path: path.join(OUT, '_f6_A_heat_level.png') });
  await cam([-0.20, 2.16, 0.86], [-0.528, 1.97, 0.4125], 16);
  await pg.screenshot({ path: path.join(OUT, '_f6_A_heat_top45.png') });

  // B. 台面01 静置（正面低角度）
  st = await seek(18, 0.5);
  console.log('B', JSON.stringify(st));
  await cam([-1.05, 2.95, 0.615], [-0.528, 1.680, 0.615], 15);
  await pg.screenshot({ path: path.join(OUT, '_f6_B_tab_level.png') });
  await cam([-1.30, 3.15, 0.80], [-0.528, 1.680, 0.615], 15);
  await pg.screenshot({ path: path.join(OUT, '_f6_B_tab_front.png') });

  // C. 落入盒内（45° 俯视，臂已离开）
  st = await seek(27, 0.3);
  console.log('C', JSON.stringify(st));
  await cam([0.78, 2.72, 0.46], [0.4165, 2.055, 0.1233], 24);
  await pg.screenshot({ path: path.join(OUT, '_f6_C_in_box.png') });
  await cam([0.4165 + 0.015, 2.86, 0.1233 + 0.20], [0.4165, 2.055, 0.1233], 22);
  await pg.screenshot({ path: path.join(OUT, '_f6_C_in_box_top.png') });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
