// 回归：改完下料机械手后，页面正常 + 真实点击启动流程仍可跑
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9320, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9320/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const before = await pg.evaluate(() => {
    const v = window.__twin;
    return {
      stageCount: v.flowAction.state().stageCount,
      duration: +v.flowAction.state().duration.toFixed(2),
      unloadMeshes: Object.keys(v.unloadArm.meshes),
      jawTris: v.unloadArm.meshes.pla.geometry.attributes.position.count,
    };
  });

  await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
  await wait(2500);
  const mid = await pg.evaluate(() => {
    const s = window.__twin.flowAction.state();
    return { active: s.active, elapsed: +s.elapsed.toFixed(2), stage: s.stage, seg: s.seg, label: s.segLabel };
  });
  await pg.evaluate(() => { window.__twin.flowAction.reset(); });
  await wait(800);
  const after = await pg.evaluate(() => {
    const s = window.__twin.flowAction.state();
    return { active: s.active, elapsed: +s.elapsed.toFixed(2), stage: s.stage };
  });

  console.log(JSON.stringify({ before, mid, after }, null, 1));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
