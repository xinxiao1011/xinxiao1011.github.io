// 第 104 轮：改前 / 改后 同机位对照（靠 window.__CUP104_OLD 开关）
// node tools/qa/_cup104_pair.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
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
const A = [-0.4425, 0.871];

async function run(b, tag, old) {
  const pg = await b.newPage();
  await pg.setViewport({ width: 1100, height: 900 });
  if (old) await pg.evaluateOnNewDocument(() => { window.__CUP104_OLD = true; });
  const errs = []; pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9340/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(700);
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
    document.head.appendChild(st);
    const stage = document.getElementById('stage');
    if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1100px'; stage.style.height = '900px'; stage.style.zIndex = '1'; }
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    document.querySelectorAll('.label3d, .lb').forEach(e => { e.style.display = 'none'; });
  });
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((pp, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(pp[0], pp[1], pp[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
      v.renderer.render(v.scene, v.camera);
    }, pos, tgt, fov);
    await wait(330);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, '_p104_' + tag + '_' + n + '.png') }); };

  await cam([A[0] + 0.115, 2.352, A[1] - 0.175], [A[0], 2.055, A[1]], 22); await shot('top');
  await cam([A[0] + 0.010, 1.640, A[1] + 0.020], [A[0], 2.030, A[1]], 25); await shot('under');
  await cam([A[0] + 0.345, 2.270, A[1] - 0.300], [A[0], 2.000, A[1]], 25); await shot('iso');
  if (errs.length) console.log(tag, errs.join('\n'));
  await pg.close();
}

(async () => {
  await new Promise(r => server.listen(9340, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  await run(b, 'before', true);
  await run(b, 'after', false);
  await b.close(); server.close();
  console.log('done');
})();
