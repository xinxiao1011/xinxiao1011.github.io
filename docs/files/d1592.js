/**
 * 第 127 轮：把三种待机朝向按「实体照的同机位」渲染出来，做 A/B 对照。
 *   cur      128.909°  第 126 轮现状：小臂横躺、正对画面的右侧（与实体照不符）
 *   toCam     38.909°  小臂指镜头
 *   awayCam −141.091°  小臂背镜头（肘部叉口正对镜头）
 * 相机摆成实体照那种「正面、略低、约 3 m」的机位，标注关掉，按臂宽裁切。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round127');
const PORT = 9513;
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

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const camAz = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.toggleLabels(false);
    const fa = v.flowAction;
    fa.autoAim = false;
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    // 实体照机位：正面（相机方位 = 默认 51.09°），高度 1.35 m，距离 3.0 m
    const az = 51.0906 * Math.PI / 180;
    const cam = v.camera;
    cam.position.set(base.x + Math.cos(az) * 3.0, base.y + 1.35, base.z + Math.sin(az) * 3.0);
    cam.lookAt(base.x, base.y + 1.02, base.z);
    cam.updateProjectionMatrix();
    if (v.controls) { v.controls.target.set(base.x, base.y + 1.02, base.z); v.controls.update(); }
    return +(Math.atan2(cam.position.z - base.z, cam.position.x - base.x) * 180 / Math.PI).toFixed(3);
  });

  const shots = [
    { k: 'cur', j1: 128.9094 },
    { k: 'toCam', j1: 90 - camAz },
    { k: 'awayCam', j1: -90 - camAz },
  ];
  for (const s of shots) {
    await pg.evaluate((d) => {
      window.__twin.flowAction.setPose({ j1: d * Math.PI / 180, j2: 0, j3: 0, j5: Math.PI / 2 });
    }, s.j1);
    await new Promise(r => setTimeout(r, 300));
    await pg.screenshot({ path: path.join(OUT, `photo_${s.k}.png`), clip: { x: 300, y: 20, width: 460, height: 960 } });
  }
  console.log(JSON.stringify({ camAz, shots }, null, 1));
  await b.close();
  srv.close();
})();
