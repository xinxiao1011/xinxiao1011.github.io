/** 第 137 轮：量整场总时长与每个流程的时长（确定性推进 dt = 1/60，与 e2e_all.js 同口径）
 *  输出：过渡相位 → 十个流程各自的起止秒数、合计、以及目标 600 s 的偏差。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9601;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.trigger();
    const dt = 1 / 60;
    let n = 0, stage = fa.stage, t0 = 0;
    const marks = [];
    const names = ['流程一', '流程二', '流程三', '流程四', '流程五', '流程六', '流程七', '流程八', '流程九', '流程十'];
    let preEnd = null;
    while (fa.active && n < 60000) {
      const s0 = fa.stage, pre0 = !!(fa.turnTool || fa.turnBack);
      fa.update(dt); n++;
      const pre1 = !!(fa.turnTool || fa.turnBack);
      if (pre0 && !pre1) preEnd = n / 60;              // 过渡相位结束（第一个流程真正开始）
      if (fa.stage !== s0) marks.push({ stage: s0, at: n / 60 });
    }
    const rows = [];
    let prev = preEnd || 0;
    for (let i = 0; i < 10; i++) {
      const m = marks.find(x => x.stage === i);
      const end = m ? m.at : n / 60;
      rows.push({ name: names[i], start: +prev.toFixed(2), end: +end.toFixed(2), dur: +(end - prev).toFixed(2) });
      prev = end;
    }
    return {
      frames: n, totalSec: +(n / 60).toFixed(3),
      preSec: +(preEnd || 0).toFixed(2),
      tailSec: +(n / 60 - prev).toFixed(2),
      totalDur: fa.totalDur, rows,
    };
  });

  console.log('帧数 =', out.frames, ' 总时长 =', out.totalSec, 's  (', Math.floor(out.totalSec / 60), '分', (out.totalSec % 60).toFixed(1), '秒 )');
  console.log('前导过渡(下折+保持+展开) =', out.preSec, 's   收尾回位 =', out.tailSec, 's   totalDur =', out.totalDur);
  console.table(out.rows);
  const sum = out.rows.reduce((a, r) => a + r.dur, 0);
  console.log('十段合计 =', sum.toFixed(2), 's ；平均每段 =', (sum / 10).toFixed(2), 's');
  console.log('与 600 s 偏差 =', (out.totalSec - 600).toFixed(3), 's');
  if (errs.length) console.log('页面错误：', errs.slice(0, 5));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
