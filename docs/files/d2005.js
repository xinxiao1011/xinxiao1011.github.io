/* 待机转身验证（第 124 轮）
 *   ① 上电姿态 = 待机位（j1 = 128.909°，弯折面正对屏幕），j2/j3/j5 与工作零位一致；
 *   ② 从待机位到工作零位的 90° 扫掠逐帧做「机械臂 × 静态件」包围盒碰撞；
 *   ③ 点「启动」：第一动作必须是转身（j1 128.9° → 12°），转完才进流程一第 1 段；
 *   ④ 复位回到待机位；全程 0 报错。
 * 用法：node tools/qa/verify_turn.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path'), http = require('http'), fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, '_docs');
const PORT = 9481;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
};
fs.mkdirSync(OUT, { recursive: true });

const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});

(async () => {
  await new Promise(r => server.listen(PORT, r));
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.2 });
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  /* ① 上电姿态 */
  const idle = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, T = window.__THREE;
    const f = (p) => ({
      j1: +(Math.atan2(2 * p.w * p.y, 1 - 2 * p.y * p.y) * 180 / Math.PI).toFixed(1),
    });
    const j1 = f(fa.rigs.J1.quaternion).j1;
    const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    return {
      j1: Math.round(j1), active: fa.active,
      radiusMm: +Math.hypot(j6.x - base.x, j6.z - base.z).toFixed(3),
      heightMm: +j6.y.toFixed(3),
      idleJ1: +(fa.constructor && 0 || 0),
    };
  });
  console.log(`① 上电姿态：J1 = ${idle.j1}°（应为 +128.9°），J6 半径 ${idle.radiusMm} / 高度 ${idle.heightMm}`);
  await pg.screenshot({ path: path.join(OUT, 'turn_1_idle.png') });

  /* ② 扫掠碰撞：j1 从待机位到工作零位 */
  const sweep = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, root = v.root;
    const isArm = o => { for (let p = o; p; p = p.parent) if (/^RIG_J/.test(p.name || '')) return true; return false; };
    const PROPS = /补_夹爪|补_吸盘|^盒|盒盖|芯片|散热器|胶线|气浪|扫描|识别框|工件/;
    const armMeshes = [], statMeshes = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      if (isArm(o)) armMeshes.push(o);
      else if (!PROPS.test(o.name || '')) statMeshes.push(o);
    });
    const boxes = list => list.map(o => ({ n: o.name, b: new THREE.Box3().setFromObject(o) }));
    function pairs() {
      const A = boxes(armMeshes), S = boxes(statMeshes), hit = new Map();
      for (const a of A) for (const s of S) {
        if (!a.b.intersectsBox(s.b)) continue;
        const ix = Math.min(a.b.max.x, s.b.max.x) - Math.max(a.b.min.x, s.b.min.x);
        const iy = Math.min(a.b.max.y, s.b.max.y) - Math.max(a.b.min.y, s.b.min.y);
        const iz = Math.min(a.b.max.z, s.b.max.z) - Math.max(a.b.min.z, s.b.min.z);
        const pen = Math.min(ix, iy, iz) * 419.1;
        if (pen > 2) hit.set(a.n + ' × ' + s.n, pen);
      }
      return hit;
    }
    const REST = 0.2098, IDLE = 128.909443 * Math.PI / 180;
    fa.setPose({ j1: REST, j2: 0, j3: 0, j5: Math.PI / 2 });
    root.updateMatrixWorld(true);
    const base = pairs();
    const rows = [];
    const N = 60;
    for (let i = 1; i < N; i++) {
      const k = i / N;
      fa.setPose({ j1: IDLE + (REST - IDLE) * k, j2: 0, j3: 0, j5: Math.PI / 2 });
      root.updateMatrixWorld(true);
      const now = pairs();
      const added = [...now.entries()].filter(([key]) => !base.has(key))
        .sort((a, b) => b[1] - a[1]).map(([key, pen]) => key + ' ' + pen.toFixed(0) + 'mm');
      if (added.length) rows.push({ deg: Math.round((IDLE + (REST - IDLE) * k) * 180 / Math.PI), added: added.slice(0, 4) });
    }
    return { baseCount: base.size, rows };
  });
  console.log(`② 扫掠碰撞：工作零位 ${sweep.baseCount} 干涉对；116.9° 扫掠中出现新增干涉的采样点 ${sweep.rows.length} 个`);
  for (const r of sweep.rows.slice(0, 6)) console.log(`   j1=${r.deg}° → ${r.added.join(' / ')}`);

  /* ③ 启动：先右转再看流程 */
  const trace = await pg.evaluate(async () => {
    const v = window.__twin, fa = v.flowAction, T = window.__THREE;
    fa.trigger();
    const t0 = performance.now();
    const samples = [];
    const j1Deg = () => Math.round(Math.atan2(2 * fa.rigs.J1.quaternion.w * fa.rigs.J1.quaternion.y,
      1 - 2 * fa.rigs.J1.quaternion.y * fa.rigs.J1.quaternion.y) * 180 / Math.PI);
    return await new Promise(res => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        samples.push({ t: +t.toFixed(2), j1: j1Deg(), seg: fa.seg, turning: !!fa.turnBack });
        if (t > 3.4) return res(samples);
        requestAnimationFrame(tick);
      };
      tick();
    });
  });
  const firstSeg = trace.find(s => !s.turning);
  const turnedAt = trace.find(s => s.j1 >= 11 && s.j1 <= 13);
  console.log(`③ 启动后：${trace[0].t}s J1=${trace[0].j1}° → 回正到 12° 用时 ${turnedAt ? turnedAt.t.toFixed(2) : '未达'}s`);
  console.log(`   进入流程一第 1 段时刻 ${firstSeg ? firstSeg.t.toFixed(2) : '?'}s，此时 J1=${firstSeg ? firstSeg.j1 : '?'}° seg=${firstSeg ? firstSeg.seg : '?'}`);
  await pg.screenshot({ path: path.join(OUT, 'turn_2_after_turn.png') });

  /* ④ 复位回待机 */
  const back = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.reset();
    return Math.round(Math.atan2(2 * fa.rigs.J1.quaternion.w * fa.rigs.J1.quaternion.y,
      1 - 2 * fa.rigs.J1.quaternion.y * fa.rigs.J1.quaternion.y) * 180 / Math.PI);
  });
  console.log(`④ 复位后 J1 = ${back}°（应为 +128.9°）`);
  await pg.screenshot({ path: path.join(OUT, 'turn_3_reset.png') });

  console.log('页面错误：' + (errs.length ? errs.slice(0, 6).join(' | ') : '无'));
  await browser.close();
  server.close();
})();
