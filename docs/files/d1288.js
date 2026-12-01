/** 第 137 轮：找整场里「单帧转动最大」的几处（判断是平滑快动作还是段边界跳变） */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9603;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    const dt = 1 / 60;
    fa.trigger();
    let n = 0, last = null;
    const peaks = [];
    const names = ['流程一', '流程二', '流程三', '流程四', '流程五', '流程六', '流程七', '流程八', '流程九', '流程十'];
    while (fa.active && n < 60000) {
      const s = fa.stage, sg = fa.seg, t = fa.t;
      const tags = fa.turnTool ? 'turnTool' : fa.turnBack ? 'turnBack' : fa.turnHome ? 'turnHome' : 'seg';
      fa.update(dt); n++;
      if (!fa.active) break;
      const q = { J1: fa.rigs.J1.quaternion.clone(), J2: fa.rigs.J2.quaternion.clone(), J3: fa.rigs.J3.quaternion.clone(), J5: fa.rigs.J5.quaternion.clone() };
      if (last) {
        let mx = 0, mk = '';
        for (const k of ['J1', 'J2', 'J3', 'J5']) {
          const d = q[k].angleTo(last[k]) * 180 / Math.PI;
          if (d > mx) { mx = d; mk = k; }
        }
        if (mx > 1.0) peaks.push({ n, t: +(n / 60).toFixed(2), stage: names[s] || tags, seg: sg, segT: +t.toFixed(2), joint: mk, degPerFrame: +mx.toFixed(2) });
      }
      last = q;
    }
    peaks.sort((a, b) => b.degPerFrame - a.degPerFrame);
    return { frames: n, top: peaks.slice(0, 10) };
  });
  console.log('帧数', out.frames);
  console.table(out.top);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
