/* 第 142 轮 · 出图 A：把「腕部 ↔ 摄像头1」出问题的几个时刻拍下来
 * 机位：斜侧近景，能同时看到腕部圆壳、摄像头立柱与镜头。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9712;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round142';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));

  /* 一次跑到头，中途按帧截 */
  await pg.evaluate(() => {
    const v = window.__twin, a = v.flowAction;
    a.__raw = a.update.bind(a);
    a.update = () => { };                       // 冻结：截图期间流程不动
    a.trigger();
    window.__seek = (n) => { for (let i = 0; i < n; i++) a.__raw(1 / 60); };
    window.__cam = (px, py, pz, tx, ty, tz) => {
      const T = window.__THREE;
      v.camera.position.set(px, py, pz);
      v.camera.up.set(0, 1, 0);
      v.controls.target.set(tx, ty, tz);
      v.camera.lookAt(new T.Vector3(tx, ty, tz));
      v.controls.update();
      v.camera.updateMatrixWorld(true);
    };
  });

  const shots = [
    ['s1_1907', 1907], ['s1_2013', 2013], ['s1_2091', 2091],
    ['s1_2479', 2479],
    ['s2_4753', 4753], ['s2_6456', 6456],
    ['s4_13937', 13937],
    ['s6_24594', 24594], ['s7_27179', 27179],
    ['s8_29335', 29335], ['s8_30290', 30290],
  ];
  let cur = 0;
  for (const [nm, f] of shots) {
    await pg.evaluate((f, cur) => { window.__seek(f - cur); }, f, cur);
    cur = f;
    await pg.evaluate(() => {
      const v = window.__twin, T = window.__THREE;
      /* 取手腕 + 摄像头区域的中心做目标 */
      const w = v.root.getObjectByName('IRB_J4_WRIST');
      const wb = new T.Box3().setFromObject(w);
      const t = wb.getCenter(new T.Vector3());
      window.__cam(t.x - 0.42, t.y + 0.26, t.z - 0.52, t.x, t.y, t.z + 0.12);
    });
    await new Promise(r => setTimeout(r, 320));
    await pg.screenshot({ path: path.join(ROOT, OUT, nm + '.png') });
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
