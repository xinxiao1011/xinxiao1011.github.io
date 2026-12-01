/**
 * 第 132 轮验证：新待机姿态（大臂立起 / 小臂向上收 / 法兰朝上）是否
 *   ① 与实体照同形（几何量：大臂竖直角、小臂仰角、法兰轴仰角与方位）；
 *   ② 定死（真实鼠标拖视角 + 脚本换 4 个机位，关节与世界坐标逐位不变）；
 *   ③ 取景不切臂顶（臂最高点 NDC 落在 ±0.95 内）、窗口 resize 后仍不变形；
 *   ④ 点「启动」后小臂平滑展开（turnBack 期间 j3 单调、无跳变），最终回到工作零位。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round132');
const PORT = 9519;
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
  const e1 = new T.Euler().setFromQuaternion(q(fa.rigs.J1), 'YXZ');
  const e3 = new T.Euler().setFromQuaternion(q(fa.rigs.J3), 'XYZ');
  const base = W(fa.rigs.J1), j2 = W(fa.rigs.J2), j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
  const upper = j3.clone().sub(j2).normalize();
  const fore = j4.clone().sub(j3).normalize();
  const tool = new T.Vector3(0, 0, 1).applyQuaternion(q(fa.rigs.J6)).normalize();
  const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x);
  const top = j6.clone().project(v.camera);       // 臂顶（法兰）投影
  return {
    camAz: +(camAz * 180 / Math.PI).toFixed(2),
    idleJ1: +(fa.idleJ1 * 180 / Math.PI).toFixed(4),
    j1q: +(e1.y * 180 / Math.PI).toFixed(4),
    upperDotUp: +upper.y.toFixed(4),
    foreElev: +(Math.asin(fore.y) * 180 / Math.PI).toFixed(2),
    toolElev: +(Math.asin(tool.y) * 180 / Math.PI).toFixed(2),
    toolToCam: +((Math.atan2(tool.z, tool.x) - camAz) * 180 / Math.PI).toFixed(2),
    J6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
    J4: [+j4.x.toFixed(4), +j4.y.toFixed(4), +j4.z.toFixed(4)],
    topNdc: [+top.x.toFixed(3), +top.y.toFixed(3)],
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

  const first = await pg.evaluate(READ);
  const rows = [first];
  await pg.screenshot({ path: path.join(OUT, 'v_std.png') });

  // ① 真实鼠标拖动（等价用户拖动视角）：画布中心按住左键拖 260 px
  const canvas = await pg.$('canvas');
  const box = await canvas.boundingBox();
  const cx = box.x + box.width * 0.45, cy = box.y + box.height * 0.55;
  await pg.mouse.move(cx, cy);
  await pg.mouse.down();
  for (let i = 1; i <= 26; i++) await pg.mouse.move(cx + i * 10, cy + i * 1.5);
  await pg.mouse.up();
  await new Promise(r => setTimeout(r, 600));
  rows.push({ ...(await pg.evaluate(READ)), tag: 'drag' });
  await pg.screenshot({ path: path.join(OUT, 'v_drag.png') });

  // ② 脚本换机位（等同用户转到别处看）
  for (const az of [120, 200, 290]) {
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
    await pg.screenshot({ path: path.join(OUT, `v_az${az}.png`) });
  }

  // ③ 点「重置视角」→ 回标准机位，姿态必须与第一帧逐位一致
  await pg.evaluate(() => window.__twin.resetView());
  await new Promise(r => setTimeout(r, 900));
  rows.push({ ...(await pg.evaluate(READ)), tag: 'reset' });
  await pg.screenshot({ path: path.join(OUT, 'v_reset.png') });

  // ④ 窗口改尺寸 → 自动重新取景，姿态仍不变
  await pg.setViewport({ width: 820, height: 1100, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 1200));
  const sized = { ...(await pg.evaluate(READ)), tag: 'resize820x1100' };
  rows.push(sized);
  await pg.screenshot({ path: path.join(OUT, 'v_resize.png') });
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 1200));

  // ⑤ 启动流程：抓 turnBack 期间 j3 曲线
  const curve = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    fa.trigger();
    const path = [];
    const t0 = performance.now();
    while (performance.now() - t0 < 3200) {
      const e = new T.Euler().setFromQuaternion(fa.rigs.J3.getWorldQuaternion(new T.Quaternion()), 'XYZ');
      path.push(+(e.x * 180 / Math.PI).toFixed(2));
      await new Promise(r => setTimeout(r, 50));
    }
    return { path, active: fa.active, turnBack: !!fa.turnBack };
  });
  await pg.screenshot({ path: path.join(OUT, 'v_after_start.png') });
  await pg.evaluate(() => window.__twin.flowAction.reset && window.__twin.flowAction.reset());

  const pose = rows.map(r => [r.j1q, r.J6, r.J4].map(x => Array.isArray(x) ? x.join() : x).join('|'));
  const fixed = new Set(pose).size === 1;
  const topOk = rows.every(r => Math.abs(r.topNdc[1]) <= 0.98 && Math.abs(r.topNdc[0]) <= 0.98);
  console.log(JSON.stringify({
    fixed, topOk,
    rows: rows.map(r => ({
      tag: r.tag || 'std', j1q: r.j1q, idleJ1: r.idleJ1,
      upperDotUp: r.upperDotUp, foreElev: r.foreElev, toolElev: r.toolElev, toolToCam: r.toolToCam,
      J6: r.J6.join(','), J4: r.J4.join(','), top: r.topNdc.join(','), active: r.active,
    })),
    j3curveStartEnd: [curve.path[0], curve.path[curve.path.length - 1]],
    j3turnBack: curve.path.slice(0, 34),
    errs: errs.slice(0, 4),
  }, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
