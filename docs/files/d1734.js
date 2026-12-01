/** 第 137 轮：在整场 600 s 里抽三帧（流程一抓盒 / 流程六加热保温 / 流程九下料），确认画面正常 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9604;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const OUT = path.join(ROOT, 'tools/qa/_scratch/round137');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 880, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  await pg.evaluate(() => { window.__twin.flowAction.trigger(); });

  const shots = [[32, 'p1_grab'], [345, 'p6_heat'], [545, 'p9_unload']];
  let cur = 0;
  for (const [sec, name] of shots) {
    const need = Math.round(sec * 60) - cur;
    if (need > 0) {
      await pg.evaluate(n => { const fa = window.__twin.flowAction; for (let i = 0; i < n && fa.active; i++) fa.update(1 / 60); }, need);
      cur += need;
    }
    await new Promise(r => setTimeout(r, 300));
    await pg.screenshot({ path: path.join(OUT, name + '.png') });
    const s = await pg.evaluate(() => { const fa = window.__twin.flowAction; const st = fa.state(); return { stage: st.stageName, seg: st.seg, label: st.segLabel, elapsed: +st.elapsed.toFixed(1) }; });
    console.log(name, '→', sec + 's', JSON.stringify(s));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
