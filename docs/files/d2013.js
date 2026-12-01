/**
 * 第 133 轮验证：
 *   ① 画面口径：标准机位下小臂投影是否**严格水平**（屏幕倾角 ≈ 0）、表观夹角是否 90°；
 *   ② 定死：真实鼠标拖 + 脚本转 4 个机位 + 重置视角 + 改窗口尺寸，j1 与世界坐标逐位不变；
 *   ③ 不穿件：小臂轴线到最近工作台部件包围盒的净空；
 *   ④ 流程：点启动后小臂能平滑展开（j3 单调、无跳变），跑完/复位能回到同一待机位。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133');
const PORT = 9535;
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

const READ = () => {
  const v = window.__twin, T = window.__THREE, fa = v.flowAction;
  const W = o => o.getWorldPosition(new T.Vector3());
  const q = o => o.getWorldQuaternion(new T.Quaternion());
  const D = r => +(r * 180 / Math.PI).toFixed(2);
  const e1 = new T.Euler().setFromQuaternion(q(fa.rigs.J1), 'YXZ');
  const base = W(fa.rigs.J1), j2 = W(fa.rigs.J2), j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
  const upper = j3.clone().sub(j2).normalize();
  const fore = j4.clone().sub(j3).normalize();
  const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x);

  // —— 屏幕口径 ——
  const px = p => { const w = p.clone().project(v.camera); return [(w.x + 1) / 2 * window.innerWidth, (1 - w.y) / 2 * window.innerHeight]; };
  const s2 = px(j2), s3 = px(j3), s4 = px(j4);
  const ax = s2[0] - s3[0], ay = s2[1] - s3[1], fx = s4[0] - s3[0], fy = s4[1] - s3[1];
  const ang = Math.acos((ax * fx + ay * fy) / (Math.hypot(ax, ay) * Math.hypot(fx, fy) || 1));

  // —— 净空：小臂轴线（J3→J6）到最近的「工作台_*」部件包围盒 ——
  const boxes = [];
  v.root.traverse(o => {
    if (!o.isMesh || !o.name) return;
    if (!/工作台|围栏|护栏/.test(o.name)) return;
    const bb = new T.Box3().setFromObject(o);
    if (bb.isEmpty()) return;
    if (bb.getCenter(new T.Vector3()).distanceTo(base) < 0.45) return;
    boxes.push({ name: o.name, bb });
  });
  let minClear = 9, minName = '';
  for (let i = 0; i <= 40; i++) {
    const p = j3.clone().lerp(j6, i / 40);
    for (const bx of boxes) {
      const d = bx.bb.distanceToPoint(p);
      if (d < minClear) { minClear = d; minName = bx.name; }
    }
  }

  return {
    camAz: D(camAz),
    idleJ1: +(fa.idleJ1 * 180 / Math.PI).toFixed(4),
    j1q: +(e1.y * 180 / Math.PI).toFixed(4),
    upperDotUp: +upper.y.toFixed(4),
    foreElev: D(Math.asin(fore.y)),
    foreAz: D(Math.atan2(fore.z, fore.x)),
    screenTilt: +D(Math.atan2(-fy, Math.abs(fx))).toFixed(2),   // 正=屏幕上翘
    screenForeLen: +Math.hypot(fx, fy).toFixed(1),
    apparent: +(180 - ang * 180 / Math.PI).toFixed(2),
    J6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
    J4: [+j4.x.toFixed(4), +j4.y.toFixed(4), +j4.z.toFixed(4)],
    clear: +minClear.toFixed(3), clearWith: minName,
    active: fa.active,
  };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2000));

  const rows = [{ ...(await pg.evaluate(READ)), tag: 'std' }];
  await pg.screenshot({ path: path.join(OUT, 'v_std.png') });

  // ① 真实鼠标拖（左键拖 260 px）
  const canvas = await pg.$('canvas');
  const box = await canvas.boundingBox();
  const cx = box.x + box.width * 0.45, cy = box.y + box.height * 0.55;
  await pg.mouse.move(cx, cy);
  await pg.mouse.down();
  for (let i = 1; i <= 26; i++) await pg.mouse.move(cx + i * 10, cy + i * 1.5);
  await pg.mouse.up();
  await new Promise(r => setTimeout(r, 600));
  rows.push({ ...(await pg.evaluate(READ)), tag: 'drag' });

  // ② 脚本转到 4 个方位
  for (const az of [110, 180, 250, 330]) {
    await pg.evaluate((a) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
      const r = Math.PI * a / 180;
      const dist = Math.hypot(v.camera.position.x - base.x, v.camera.position.z - base.z);
      v.camera.position.set(base.x + Math.cos(r) * dist, v.camera.position.y, base.z + Math.sin(r) * dist);
      if (v.controls) { v.controls.target.set(base.x, base.y + 1.2, base.z); v.controls.update(); }
    }, az);
    await new Promise(r => setTimeout(r, 700));
    rows.push({ ...(await pg.evaluate(READ)), tag: 'az' + az });
    if (az === 250) await pg.screenshot({ path: path.join(OUT, 'v_az250.png') });
  }

  // ③ 重置视角
  await pg.evaluate(() => window.__twin.resetView());
  await new Promise(r => setTimeout(r, 900));
  rows.push({ ...(await pg.evaluate(READ)), tag: 'reset' });

  // ④ 改窗口尺寸（两个方向）
  for (const [w, h, tag] of [[820, 1100, 'resize820x1100'], [1300, 720, 'resize1300x720']]) {
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await new Promise(r => setTimeout(r, 1300));
    rows.push({ ...(await pg.evaluate(READ)), tag });
    await pg.screenshot({ path: path.join(OUT, `v_${tag}.png`) });
  }
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 1300));
  rows.push({ ...(await pg.evaluate(READ)), tag: 'back1600' });

  // ⑤ 启动流程：j3 曲线（应单调展开、无跳变），4 s 后复位
  const curve = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    fa.trigger();
    const path = [];
    const t0 = performance.now();
    while (performance.now() - t0 < 3800) {
      const e = new T.Euler().setFromQuaternion(fa.rigs.J3.getWorldQuaternion(new T.Quaternion()), 'XYZ');
      path.push(+(e.x * 180 / Math.PI).toFixed(2));
      await new Promise(r => setTimeout(r, 50));
    }
    return { path, active: fa.active };
  });
  await pg.screenshot({ path: path.join(OUT, 'v_after_start.png') });
  await pg.evaluate(() => window.__twin.flowAction.reset && window.__twin.flowAction.reset());
  await new Promise(r => setTimeout(r, 1500));
  rows.push({ ...(await pg.evaluate(READ)), tag: 'afterReset' });

  const key = r => [r.j1q, r.J6.join(), r.J4.join()].join('|');
  const fixed = new Set(rows.filter(r => r.tag !== 'afterReset').map(key)).size === 1;
  // 第 134 轮判据：小臂水平方位落在 x 轴上（与滑桥板面平行），且 j1 恒为 +90°
  const azMod = a => { const m = Math.abs(((a % 180) + 180) % 180); return Math.min(m, 180 - m); };
  const level = rows.every(r => azMod(r.foreAz) <= 0.05 && Math.abs(r.j1q - 90) <= 0.005);
  const dJ3 = curve.path.slice(1).map((v, i) => Math.abs(v - curve.path[i]));
  console.log(JSON.stringify({
    fixed, level,
    rows: rows.map(r => ({
      tag: r.tag, j1q: r.j1q, idleJ1: r.idleJ1, upperDotUp: r.upperDotUp,
      foreElev: r.foreElev, foreAz: r.foreAz, tilt: r.screenTilt, foreLen: r.screenForeLen,
      apparent: r.apparent, clear: r.clear, near: r.clearWith.split('_').slice(-1)[0],
      J6: r.J6.join(','), active: r.active,
    })),
    j3: { start: curve.path[0], end: curve.path[curve.path.length - 1], maxJump: +Math.max(...dJ3).toFixed(2), n: curve.path.length },
    errs: errs.slice(0, 4),
  }, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
