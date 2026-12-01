/**
 * 第 138 轮 · 诊断：逐帧记录 J6 法兰中心的世界坐标 + 关节角，
 * 用真实位移/时间算「换装末端执行器」各段的速度，找出「先匀速后加速」的来源。
 *
 * 输出：tools/qa/_scratch/round138/track.csv（f,stage,seg,local,x,y,z,j1,j2,j3,j5,dt）
 *       tools/qa/_scratch/round138/segs.json（每段 label / 时长 / 行程 / 平均速度 / 峰值速度）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9610;
const OUT = path.join(ROOT, 'tools/qa/_scratch/round138');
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

fs.mkdirSync(OUT, { recursive: true });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 800, height: 600, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    const P = fa.rigs.J6.getWorldPosition(new window.__THREE.Vector3());
    const rows = [];
    const segInfo = [];
    let lastStage = -1, lastSeg = -1, f = 0, lastT = 0;

    fa.trigger();
    const MAXF = 40000;
    while (f < MAXF) {
      // 只在「段」状态下记录（过渡相位 turnTool/turnBack/turnHome 也要记，标 stage=-1/-2）
      const st = fa.stage, sg = fa.seg;
      const stt = fa.state();
      P.copy(fa.rigs.J6.getWorldPosition(new window.__THREE.Vector3()));
      const axY = r => { const q = r.quaternion; return 2 * Math.atan2(q.y, q.w); };
      const axX = r => { const q = r.quaternion; return 2 * Math.atan2(q.x, q.w); };
      rows.push({
        f, stage: st, seg: sg, act: fa.active ? 1 : 0,
        local: +(stt.local || 0).toFixed(5),
        x: +P.x.toFixed(6), y: +P.y.toFixed(6), z: +P.z.toFixed(6),
        j1: +axY(fa.rigs.J1).toFixed(6), j2: +axX(fa.rigs.J2).toFixed(6),
        j3: +axX(fa.rigs.J3).toFixed(6), j5: +axX(fa.rigs.J5).toFixed(6),
        el: +fa.elapsed.toFixed(4),
        lab: stt.segLabel || '',
      });
      fa.update(1 / 60);
      f++;
      const done = !fa.active && !fa.turnTool && !fa.turnBack && !fa.turnHome && fa.elapsed > 590;
      if (done) break;
    }
    return { rows, frames: f };
  });

  // CSV
  const head = 'f,stage,seg,act,local,x,y,z,j1,j2,j3,j5,el,lab';
  const body = res.rows.map(r => [r.f, r.stage, r.seg, r.act, r.local, r.x, r.y, r.z, r.j1, r.j2, r.j3, r.j5, r.el, r.lab].join(','));
  fs.writeFileSync(path.join(OUT, 'track.csv'), head + '\n' + body.join('\n'));

  console.log(JSON.stringify({ frames: res.frames, rows: res.rows.length, lastElapsed: res.rows[res.rows.length - 1].el }, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
