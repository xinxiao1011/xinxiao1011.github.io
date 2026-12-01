/**
 * 第 132 轮出图：
 *   A. 孪生「实体照同机位」近景（正面、相机高 1.35 m、距 3.0 m）
 *   B. 孪生正侧视角（能看清大臂—小臂 90° 直角）
 *   C. 拼一张左「实体照」右「孪生」的对照图
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round132');
const PORT = 9522;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const REAL = 'C:/Users/MECHREVO/.workbuddy/clipboard-images/clipboard-2026-11-28T02-38-59-054Z-fdaec401.jpg';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 1200, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));

  const shot = async (name, pos, look) => {
    await pg.evaluate(([p, l]) => {
      const v = window.__twin;
      v.toggleLabels(false);
      document.querySelectorAll('.hud, .panel, .toolbar, .rail, #hud, #side, header, footer').forEach(e => e.style.visibility = 'hidden');
      document.body.classList.add('shot-mode');
      v.camera.position.set(p[0], p[1], p[2]);
      v.controls.target.set(l[0], l[1], l[2]);
      v.controls.update();
    }, [pos, look]);
    await new Promise(r => setTimeout(r, 600));
    await pg.screenshot({ path: path.join(OUT, name) });
  };

  const geo = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const W = o => o.getWorldPosition(new T.Vector3());
    const base = W(fa.rigs.J1), j3 = W(fa.rigs.J3), j6 = W(fa.rigs.J6);
    return { base: base.toArray(), j3: j3.toArray(), j6: j6.toArray() };
  });
  const [bx, , bz] = geo.base;

  // A. 实体照同机位：正对 J1 正前方（az = STD_CAM_AZ），相机高 1.35，距 3.0
  const az = 48.66 * Math.PI / 180;
  await shot('twin_front.png',
    [bx + Math.cos(az) * 4.6, 4.35, bz + Math.sin(az) * 4.6],
    [bx, 2.85, bz]);

  // B. 正侧视角（沿弯折平面的法向 ±90°）：看清 90°
  const side = (48.66 - 90) * Math.PI / 180;
  await shot('twin_side.png',
    [bx + Math.cos(side) * 4.6, 4.35, bz + Math.sin(side) * 4.6],
    [bx, 2.85, bz]);

  // C. 拼图
  const b64 = f => 'data:image/' + (f.endsWith('.png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64');
  const cmp = await b.newPage();
  await cmp.setViewport({ width: 1600, height: 700, deviceScaleFactor: 1 });
  await cmp.setContent(`<html><body style="margin:0;background:#0b1220;display:flex;font-family:sans-serif">
    <div style="width:50%;padding:8px;box-sizing:border-box">
      <div style="color:#8fa6c4;font:600 15px/1.4 sans-serif;padding:4px 6px">实体机（用户实拍）</div>
      <img src="${b64(REAL)}" style="width:100%;display:block">
    </div>
    <div style="width:50%;padding:8px;box-sizing:border-box">
      <div style="color:#8fa6c4;font:600 15px/1.4 sans-serif;padding:4px 6px">数字孪生（同机位 · 待机姿态）</div>
      <img src="${b64(path.join(OUT, 'twin_front.png'))}" style="width:100%;display:block">
    </div>
  </body></html>`, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));
  await cmp.screenshot({ path: path.join(OUT, 'compare132.png') });

  console.log('ok', geo);
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
