// 正交正面图：无透视畸变，判定爪底与底板的真实间隙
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
const OUT = path.join(ROOT, '_checks', 'ref');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9318, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 1240 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9318/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const res = await pg.evaluate(() => {
    document.querySelectorAll('.lb,.lb-stem,.lb-dot').forEach(e => e.style.display = 'none');
    const TH = window.__THREE || window.THREE;
    const v = window.__twin;
    let keep = v.scene.getObjectByName('下料机械手');
    v.root.visible = false;
    const only = v.unloadArm.meshes.pla;      // 只留白色爪指
    v.scene.traverse(o => { if (o.isMesh && o !== only) o.visible = false; });

    const K = 0.00238555, OX = 0.908, OY = 1.6979, OZ = 2.177;
    // 正交相机：看向 +z，框住末端（局部 x 54..140、y 12..178），按视口长宽比修正
    const aspect = 1100 / 1240;                     // 视口比例
    const hh = 110 * K;
    const ww = hh * aspect;
    const cx = OX + 97 * K, cy = OY + 45 * K;
    const oc = new TH.OrthographicCamera(-ww / 2, ww / 2, hh / 2, -hh / 2, 0.01, 40);
    oc.position.set(cx, cy, OZ - 0.45);
    oc.lookAt(cx, cy, OZ);
    oc.updateMatrixWorld(true);
    v.controls.enabled = false;        // 关掉轨道控制，避免把相机拉回去
    v.camera = oc;                     // 渲染循环下一帧就用正交相机
    v.__oc = oc;
    return { w: +(ww * 1000).toFixed(1), h: +(hh * 1000).toFixed(1), cam: [oc.position.x, oc.position.y, oc.position.z].map(n => +n.toFixed(3)) };
  });
  console.log('正交框宽高(mm)', res.w, res.h, ' 相机', res.cam);

  await wait(600);                     // 让渲染循环用正交相机出几帧
  await pg.screenshot({ path: path.join(OUT, 'orto_plaonly.png') });
  console.log('  orto_plaonly');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
