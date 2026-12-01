/**
 * 第 131 轮取证：用户截图里「当前待机姿态」相对相机差了多少度？
 *
 * 做法：姿态固定（载入时的 idleJ1，不跟随），相机绕底座扫一圈方位角，
 *       出同一构图的系列图 → 肉眼找与用户截图剪影一致的那张 → 得到「小臂方位 − 相机方位」。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round131');
const PORT = 9551;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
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
  await pg.setViewport({ width: 420, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await pg.addStyleTag({ content: '#app{display:block}.stage{position:fixed;inset:0;width:100vw;height:100vh;border:0}' });
  await new Promise(r => setTimeout(r, 1200));
  await pg.evaluate(() => { const v = window.__twin; v._autoFrame = false; window.dispatchEvent(new Event('resize')); });
  await new Promise(r => setTimeout(r, 400));

  const info = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    fa.autoAim = false;
    fa.snapIdleTo = () => false;                 // 冻结姿态，别被任何东西改写
    v._autoFrame = false;
    v.toggleLabels(false);
    if (v.hmi && v.hmi.group) v.hmi.group.visible = false;
    document.querySelectorAll('.hmi, .hmi-3d, canvas + *').forEach(n => { if (n.style) n.style.display = 'none'; });
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const p3 = fa.rigs.J3.getWorldPosition(new T.Vector3());
    const p5 = fa.rigs.J5.getWorldPosition(new T.Vector3());
    const q = fa.rigs.J1.quaternion;
    const j1 = Math.atan2(2 * q.w * q.y, 1 - 2 * q.y * q.y) * 180 / Math.PI;
    const foreAz = Math.atan2(p5.z - p3.z, p5.x - p3.x) * 180 / Math.PI;
    const box = new T.Box3().setFromObject(fa.rigs.J6);
    return {
      j1: +j1.toFixed(3), foreAz: +foreAz.toFixed(3),
      base: [+base.x.toFixed(3), +base.y.toFixed(3), +base.z.toFixed(3)],
      wrist: [+p5.x.toFixed(3), +p5.y.toFixed(3), +p5.z.toFixed(3)],
    };
  });
  console.log('pose', JSON.stringify(info));

  const shots = [];
  for (let az = 0; az < 360; az += 30) {
    for (const el of [18]) {
      const tag = `az${az}_el${el}`;
      await pg.evaluate(({ az, el }) => {
        const T = window.__THREE, v = window.__twin, fa = v.flowAction;
        const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
        const a = az * Math.PI / 180, e = el * Math.PI / 180;
        const R = 3.3;
        const target = new T.Vector3(base.x, base.y + 1.55, base.z);
        v.camera.position.set(
          base.x + R * Math.cos(e) * Math.cos(a),
          base.y + R * Math.sin(e) + 1.55,
          base.z + R * Math.cos(e) * Math.sin(a),
        );
        v.controls.target.copy(target);
        v.camera.lookAt(target);
        v.controls.update();
        v.camera.updateMatrixWorld(true);
        v._autoFrame = false;
      }, { az, el });
      await new Promise(r => setTimeout(r, 180));
      const p = path.join(OUT, `${tag}.png`);
      await pg.screenshot({ path: p });
      shots.push(tag);
    }
  }
  fs.writeFileSync(path.join(OUT, 'tags.json'), JSON.stringify({ info, shots }, null, 1));
  await b.close();
  srv.close();
  console.log('done', shots.length);
})();
