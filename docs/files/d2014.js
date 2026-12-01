/**
 * 第 135 轮验证：启动第一个动作 = 法兰盘下折 90°
 *   ① 待机：法兰轴与小臂/腕部轴严格共线（180° 一条直线，夹角 0.00°）；
 *   ② 点启动 → 先只动 J5（j1/j3/j2 一动不动），走到夹角 90.00°；
 *   ③ 这半步跑完才开始「展开回工作零位」（j1/j3 动、J5 保持 90.00° 不动）；
 *   ④ 之后才进 SEGS1[0]；
 *   ⑤ 复位回待机，夹角回到 0.00°。
 * 同时出三张图：待机 / 下折到位 / 展开完成（整屏，不用 clip —— 133 轮踩过滞后）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round135');
const PORT = 9546;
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
  const D = r => +(r * 180 / Math.PI).toFixed(3);
  const W = o => o.getWorldPosition(new T.Vector3());
  const j1 = fa.rigs.J1.quaternion, j2q = fa.rigs.J2.quaternion, j3q = fa.rigs.J3.quaternion, j5q = fa.rigs.J5.quaternion;
  const j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
  const fore = j4.clone().sub(j3).normalize();
  const fl = new T.Vector3(0, 0, 1).applyQuaternion(fa.rigs.J5.getWorldQuaternion(new T.Quaternion())).normalize();
  const ang = Math.acos(Math.max(-1, Math.min(1, fl.dot(fore)))) * 180 / Math.PI;
  const angX = (q) => 2 * Math.asin(Math.max(-1, Math.min(1, q.x))) * 180 / Math.PI;
  return {
    j1: +(2 * Math.asin(Math.max(-1, Math.min(1, j1.y))) * 180 / Math.PI).toFixed(3),
    j3: +angX(j3q).toFixed(3),
    j5: +angX(j5q).toFixed(3),
    angle: +ang.toFixed(3),                 // 法兰轴 vs 小臂轴（0 = 一条直线，90 = 直角）
    flangeElev: +D(Math.asin(fl.y)),
    J6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
    ph: fa.turnTool ? 'turnTool' : fa.turnBack ? 'turnBack' : fa.active ? 'seg' : 'idle',
    seg: fa.seg,
  };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle0', timeout: 90000 });
  await pg.waitForFunction('window.__twin && window.__twin.flowAction && window.__twin.flowAction.rigs', { timeout: 90000 });
  await new Promise(r => setTimeout(r, 1500));

  const idle = await pg.evaluate(READ);
  await pg.screenshot({ path: path.join(OUT, 's1_idle.png') });
  console.log('IDLE   ', JSON.stringify(idle));

  // 点 HMI「启动」（fa.trigger 就是 HMI 绿键的同一入口：start 或 resume）
  const started = await pg.evaluate(() => {
    const btns = [...document.querySelectorAll('button, [role=button]')];
    const hit = btns.find(b => /启动|运行|START/i.test(b.textContent || ''));
    if (hit) { hit.click(); return 'click:' + hit.textContent.trim(); }
    return 'trigger:' + window.__twin.flowAction.trigger();
  });
  console.log('START  ', started);

  const rows = [];
  const t0 = Date.now();
  let shotTool = false, shotBack = false;
  while (Date.now() - t0 < 7000) {
    const s = await pg.evaluate(READ);
    rows.push({ t: +((Date.now() - t0) / 1000).toFixed(2), ...s });
    if (!shotTool && s.ph === 'turnTool' && s.angle <= 90.6) { shotTool = true; await pg.screenshot({ path: path.join(OUT, 's2_tool_down.png') }); }
    if (!shotBack && s.ph === 'seg') { shotBack = true; await pg.screenshot({ path: path.join(OUT, 's3_work.png') }); break; }
    await new Promise(r => setTimeout(r, 60));
  }

  // 汇总三个关键时刻
  const pick = tag => rows.filter(r => r.ph === tag);
  const toolRows = pick('turnTool');
  const backRows = pick('turnBack');
  const j1Var = Math.max(...toolRows.map(r => r.j1)) - Math.min(...toolRows.map(r => r.j1));
  const j3Var = Math.max(...toolRows.map(r => r.j3)) - Math.min(...toolRows.map(r => r.j3));
  const j5VarBack = Math.max(...backRows.map(r => r.j5)) - Math.min(...backRows.map(r => r.j5));
  const toolEnd = toolRows[toolRows.length - 1];
  console.log('\n--- turnTool（应只有 j5 变）---');
  console.log(rows.filter(r => r.ph === 'turnTool').map(r => `${r.t}s j5=${r.j5} ang=${r.angle}`).join('\n'));
  console.log('\n--- turnBack（j5 应恒定）---');
  console.log(rows.filter(r => r.ph === 'turnBack').map(r => `${r.t}s j1=${r.j1} j3=${r.j3} j5=${r.j5} ang=${r.angle}`).join('\n'));
  console.log('\nRESULT', JSON.stringify({
    idleAngle: idle.angle, idleElev: idle.flangeElev,
    toolEndAngle: toolEnd && toolEnd.angle, toolEndJ5: toolEnd && toolEnd.j5,
    toolJ1Var: +j1Var.toFixed(3), toolJ3Var: +j3Var.toFixed(3),
    backJ5Var: +j5VarBack.toFixed(3),
    backEnd: backRows[backRows.length - 1],
    segStart: rows.find(r => r.ph === 'seg'),
    errs: errs.slice(0, 3),
  }, null, 1));

  // 复位回待机，确认夹角回 0
  const reset = await pg.evaluate(() => { window.__twin.flowAction.reset(); return true; });
  await new Promise(r => setTimeout(r, 500));
  const after = await pg.evaluate(READ);
  console.log('AFTER RESET', JSON.stringify(after), reset);

  fs.writeFileSync(path.join(OUT, 'verify135.json'), JSON.stringify({ idle, rows, after, errs }, null, 1));
  await b.close();
  srv.close();
})();
