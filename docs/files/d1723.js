/**
 * 第 135 轮出图（v2）：待机 / 下折 90° / 展开完成，同一相机，输出各关节的屏幕像素便于精确裁剪。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round135');
const PORT = 9548;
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

  await pg.screenshot({ path: path.join(OUT, 's1_idle_ui.png') });

  await pg.evaluate(() => {
    const v = window.__twin;
    v.toggleLabels(false);
    document.querySelectorAll('.hud, .panel, .toolbar, .rail, #hud, #side, header, footer').forEach(e => e.style.visibility = 'hidden');
    document.body.classList.add('shot-mode');
  });
  await new Promise(r => setTimeout(r, 500));

  // 相机：以「肘 → 腕」的中点为中心，正 +z 看，距离覆盖整条小臂
  const cam = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const j3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
    const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
    const tgt = j3.clone().lerp(j6, 0.5).add(new T.Vector3(0, 0.05, 0));
    const R = 2.55, az = Math.PI / 2, elev = 6 * Math.PI / 180;
    v.camera.position.set(tgt.x + R * Math.cos(az) * Math.cos(elev), tgt.y + R * Math.sin(elev), tgt.z + R * Math.sin(az) * Math.cos(elev));
    v.controls.target.copy(tgt);
    v.controls.update();
    v.camera.updateMatrixWorld(true);
    return { tgt: [+tgt.x.toFixed(2), +tgt.y.toFixed(2), +tgt.z.toFixed(2)] };
  });

  const setPose = (j1deg, j3deg, j5deg) => {
    const v = window.__twin, fa = v.flowAction, T = window.__THREE;
    const r = d => d * Math.PI / 180;
    fa.setPose({ j1: r(j1deg), j2: 0, j3: r(j3deg), j5: r(j5deg) });
    const W = o => o.getWorldPosition(new T.Vector3());
    const px = p => { const w = p.clone().project(v.camera); return [Math.round((w.x + 1) / 2 * innerWidth), Math.round((1 - w.y) / 2 * innerHeight)]; };
    const j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
    const fore = j4.clone().sub(j3).normalize();
    const fl = new T.Vector3(0, 0, 1).applyQuaternion(fa.rigs.J5.getWorldQuaternion(new T.Quaternion())).normalize();
    const D = x => +(x * 180 / Math.PI).toFixed(3);
    return {
      angle: +D(Math.acos(Math.max(-1, Math.min(1, fl.dot(fore))))),
      pxJ3: px(j3), pxJ6: px(j6),
    };
  };

  const a = await pg.evaluate(setPose, 90, 5.38, -5.38);
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(OUT, 's2_idle_close.png') });

  const c = await pg.evaluate(setPose, 90, 5.38, 84.62);
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(OUT, 's3_tool_down_close.png') });

  const d = await pg.evaluate(setPose, 12.0, 0, 84.62);
  await new Promise(r => setTimeout(r, 700));
  await pg.screenshot({ path: path.join(OUT, 's4_work_close.png') });

  console.log(JSON.stringify({ cam, idle: a, down: c, work: d }, null, 1));
  await b.close();
  srv.close();
})().catch(e => { console.error(e); process.exit(1); });
