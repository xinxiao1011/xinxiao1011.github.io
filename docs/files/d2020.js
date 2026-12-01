/** 第 137 轮验收：整场 600 s、两段固定等待仍是 25 s / 10 s、动作确实变慢、落点不变。
 *  口径与 e2e_all.js 相同：dt = 1/60 确定性推进。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9602;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    const dt = 1 / 60;
    fa.trigger();
    let n = 0;
    const wait = {};                 // seg -> 起止帧
    let peak = { v: 0, at: 0 };      // 峰值关节角速度（rad/s）
    let prevPose = JSON.parse(JSON.stringify(fa.state()));
    let lastPose = null;
    let nan = 0;
    const stageEnd = {};
    while (fa.active && n < 60000) {
      const s = fa.stage, sg = fa.seg;
      fa.update(dt); n++;
      if (!fa.active) break;
      // 记录固定等待段（流程六 段 11 = 25 s、段 18 = 10 s）
      const key = s + ':' + sg;
      if (!wait[key]) wait[key] = { from: n, to: null };
      else wait[key].to = n;
      // 峰值关节速度
      const p = fa.rigs;
      const q = { J1: p.J1.quaternion.clone(), J2: p.J2.quaternion.clone(), J3: p.J3.quaternion.clone(), J5: p.J5.quaternion.clone() };
      if (lastPose) {
        for (const k of ['J1', 'J2', 'J3', 'J5']) {
          const d = q[k].angleTo(lastPose[k]) / dt;
          if (d > peak.v && isFinite(d)) peak = { v: d, at: n / 60 };
        }
      }
      lastPose = q;
      if (!isFinite(fa.box.position.x) || !isFinite(fa.box.position.y)) nan++;
    }
    const st = fa.state();
    return {
      frames: n, totalSec: n / 60,
      elapsed: fa.elapsed,
      wait25: wait['5:11'] ? (wait['5:11'].to - wait['5:11'].from) / 60 : null,
      wait10: wait['5:18'] ? (wait['5:18'].to - wait['5:18'].from) / 60 : null,
      peakRad: peak.v, peakAt: peak.at,
      nan, cycles: fa.cycleCount,
      boxFinal: [fa.box.position.x, fa.box.position.y, fa.box.position.z],
      state: { stage: st.stage, total: st.total, duration: st.duration },
    };
  });

  console.log('帧数 =', out.frames, ' 总时长 =', out.totalSec.toFixed(3), 's');
  console.log('固定等待：保温 =', out.wait25, 's   静置 =', out.wait10, 's');
  console.log('峰值关节角速度 =', (out.peakRad * 180 / Math.PI).toFixed(1), 'deg/s @', out.peakAt.toFixed(1), 's');
  console.log('elapsed =', out.elapsed.toFixed(2), 's   duration =', out.state.duration);
  console.log('盒子终点 =', out.boxFinal.map(x => x.toFixed(4)).join(', '));
  console.log('NaN 帧 =', out.nan, ' 完成次数 =', out.cycles);
  if (errs.length) console.log('页面错误：', errs.slice(0, 5)); else console.log('页面错误：0');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
