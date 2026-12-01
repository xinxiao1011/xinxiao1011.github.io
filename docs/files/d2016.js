/**
 * 第 135 轮验证（确定性版）：用「手动推进 fa.update(1/60)」把启动头 6 秒跑完，
 * 不依赖 headless 的渲染帧率（swiftshader 一帧要 1~2 s，实时采样会失真）。
 *
 * 验的是四件事：
 *   ① 待机：法兰轴与小臂/腕部轴共线（夹角 0.004°，180° 一条直线）；
 *   ② turnTool 相位里 **只有 J5 在变**（j1/j3 逐帧相同），终值夹角 90.00°；
 *   ③ turnBack 相位里 **J5 一动不动**（仍是 84.62°），只有 j1/j3 走；
 *   ④ turnBack 跑完才进 SEGS1[0]（ph=seg, seg=0）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round135');
const PORT = 9547;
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
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle0', timeout: 90000 });
  await pg.waitForFunction('window.__twin && window.__twin.flowAction && window.__twin.flowAction.rigs', { timeout: 90000 });
  await new Promise(r => setTimeout(r, 1200));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(3);
    const W = o => o.getWorldPosition(new T.Vector3());
    const read = () => {
      const j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
      const fore = j4.clone().sub(j3).normalize();
      const fl = new T.Vector3(0, 0, 1).applyQuaternion(fa.rigs.J5.getWorldQuaternion(new T.Quaternion())).normalize();
      const angX = q => 2 * Math.asin(Math.max(-1, Math.min(1, q.x))) * 180 / Math.PI;
      return {
        j1: +(2 * Math.asin(Math.max(-1, Math.min(1, fa.rigs.J1.quaternion.y))) * 180 / Math.PI).toFixed(3),
        j3: +angX(fa.rigs.J3.quaternion).toFixed(3),
        j5: +angX(fa.rigs.J5.quaternion).toFixed(3),
        angle: +D(Math.acos(Math.max(-1, Math.min(1, fl.dot(fore))))),
        elev: +D(Math.asin(fl.y)),
        J6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
        ph: fa.turnTool ? 'turnTool' : fa.turnBack ? 'turnBack' : fa.active ? 'seg' : 'idle',
        seg: fa.seg,
      };
    };
    const idle = read();
    // 冻结 viewer 的实时推进（渲染循环还会调 update，paused 会挡住它）
    fa.trigger();
    const rows = [];
    let guard = 0;
    while (guard++ < 900) {                 // 最多 15 s 动画时间
      fa.update(1 / 60);
      rows.push(read());
      if (fa.seg > 0 || (!fa.turnTool && !fa.turnBack && fa.active)) break;
      if (!fa.active) break;
    }
    return { idle, rows };
  });

  const { idle, rows } = res;
  const tool = rows.filter(r => r.ph === 'turnTool');
  const back = rows.filter(r => r.ph === 'turnBack');
  const seg = rows.find(r => r.ph === 'seg');
  const last = x => x[x.length - 1];
  const span = (arr, k) => arr.length ? +(Math.max(...arr.map(r => r[k])) - Math.min(...arr.map(r => r[k]))).toFixed(3) : null;

  console.log('IDLE       ', JSON.stringify(idle));
  console.log('turnTool   n=%d  j1span=%s  j3span=%s  j5: %s → %s  angle: %s → %s',
    tool.length, span(tool, 'j1'), span(tool, 'j3'), tool[0] && tool[0].j5, last(tool) && last(tool).j5,
    tool[0] && tool[0].angle, last(tool) && last(tool).angle);
  console.log('turnBack   n=%d  j5span=%s (@%s)  j1: %s → %s  angle=%s',
    back.length, span(back, 'j5'), last(back) && last(back).j5, back[0] && back[0].j1, last(back) && last(back).j1, last(back) && last(back).angle);
  console.log('SEG START  ', JSON.stringify(seg));
  console.log('ERRS       ', errs.slice(0, 3));

  const pass = {
    idleLine: Math.abs(idle.angle) <= 0.05,
    toolOnlyJ5: span(tool, 'j1') === 0 && span(tool, 'j3') === 0,
    toolSquare: Math.abs((last(tool) || {}).angle - 90) <= 0.05,
    backJ5Frozen: span(back, 'j5') === 0 && Math.abs((last(back) || {}).j5 - 84.62) <= 0.01,
    orderOk: !!seg && tool.length > 0 && back.length > 0,
  };
  console.log('PASS', JSON.stringify(pass));

  // 复位回待机，供截图脚本用干净状态
  await pg.evaluate(() => window.__twin.flowAction.reset());
  fs.writeFileSync(path.join(OUT, 'verify135b.json'), JSON.stringify({ idle, tool, back, seg, pass, errs }, null, 1));
  await b.close();
  srv.close();
})();
