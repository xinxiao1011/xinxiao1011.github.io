/**
 * 第 134 轮出图：
 *   ① std：标准机位（打开页面看到的样子，关标签）
 *   ② proof：沿 +z 轴看（垂直于滑桥板面）—— 滑桥两块立板的板面与小臂/大臂所在平面
 *      在画面里**同时正对**，直接证明「共面 = 平行」
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round134');
const PORT = 9543;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));

  // ① 标准机位（保留 UI，让用户认出这就是他打开的界面）
  await pg.screenshot({ path: path.join(OUT, 'std_ui.png') });

  // 关 UI、关标签后再出两张「纯几何」图
  await pg.evaluate(() => {
    const v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.hud, .panel, .toolbar, .rail, #hud, #side, header, footer').forEach(e => e.style.visibility = 'hidden');
    document.body.classList.add('shot-mode');
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'std_clean.png') });

  // ② 正对滑桥板面：相机放在 +z 方向（方位 90°），水平看过去
  const info = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const R = 4.0, az = Math.PI / 2, elev = 8 * Math.PI / 180;
    const tgt = new T.Vector3(base.x + 0.55, base.y + 1.35, base.z - 0.75);   // 臂 + 滑桥一起入画
    v.camera.position.set(tgt.x + R * Math.cos(az) * Math.cos(elev), tgt.y + R * Math.sin(elev), tgt.z + R * Math.sin(az) * Math.cos(elev));
    v.controls.target.copy(tgt);
    v.controls.update();
    v.camera.updateMatrixWorld(true);
    const D = r => +(r * 180 / Math.PI).toFixed(2);
    const W = o => o.getWorldPosition(new T.Vector3());
    const j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4);
    const fore = j4.clone().sub(j3);
    return { camAz: D(Math.atan2(v.camera.position.z - tgt.z, v.camera.position.x - tgt.x)), foreAz: D(Math.atan2(fore.z, fore.x)), foreElev: D(Math.asin(fore.y)) };
  });
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(OUT, 'proof_z.png') });
  console.log(JSON.stringify(info));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
