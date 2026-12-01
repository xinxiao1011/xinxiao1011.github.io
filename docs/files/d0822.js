// 散热器标签核验：总数 / 气泡位置 / 引导线 / 重叠 / 默认视角+近景截图 / 流程四搬运时是否跟随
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
  await new Promise(r => server.listen(9265, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { const t = m.text(); if (/标注|Twin|缺/.test(t)) console.log('[console] ' + t); });
  await pg.goto('http://127.0.0.1:9265/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1300);

  const probe = () => pg.evaluate(() => {
    const v = window.__twin, out = {};
    const me = (v.labels || []).find(o => o.spec.text === '散热器');
    out.total = (v.labels || []).length;
    if (me) {
      const r = me.el.getBoundingClientRect(), d = me.dot.getBoundingClientRect(), s = me.stem.getBoundingClientRect();
      out.text = me.el.innerText.replace(/\n/g, '|');
      out.shown = me.el.style.display !== 'none';
      out.bubble = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
      out.dot = [Math.round(d.left + d.width / 2), Math.round(d.top + d.height / 2)];
      out.dotShown = d.width > 0;
      out.stem = Math.round(Math.hypot(s.width, s.height));
    }
    const vis = (v.labels || []).filter(o => o.el.style.display !== 'none' && o.el.offsetWidth > 0);
    const ov = [];
    for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i].el.getBoundingClientRect(), c = vis[j].el.getBoundingClientRect();
      if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) ov.push(vis[i].spec.text + '×' + vis[j].spec.text);
    }
    out.visible = vis.length; out.overlaps = ov;
    return out;
  });

  console.log('默认视角 ' + JSON.stringify(await probe()));
  await pg.screenshot({ path: path.join(ROOT, '_checks/l72_default.png') });

  // 近景：俯视推料台方孔
  const setCam = async (cp, ct, fv) => pg.evaluate((cp, ct, fv) => {
    const v = window.__twin, c = v.camera;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    c.fov = fv; c.updateProjectionMatrix(); c.position.set(cp[0], cp[1], cp[2]);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
    v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
    c.lookAt(ct[0], ct[1], ct[2]); c.updateMatrixWorld(true);
  }, cp, ct, fv);

  await setCam([1.05, 2.72, 0.16], [0.905, 2.20, -0.165], 30);
  await wait(600);
  console.log('近景俯视 ' + JSON.stringify(await probe()));
  await pg.screenshot({ path: path.join(ROOT, '_checks/l72_close.png') });

  // 流程四搬到传送带时是否跟随（seg8 停在摄像头下）
  const moved = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 20000) {
      if (fa.stage === 3 && fa.seg === 8) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
    return { stage: fa.stage, seg: fa.seg, heat: fa.heat.position.toArray().map(n => +n.toFixed(3)) };
  });
  console.log('流程四 ' + JSON.stringify(moved));
  await setCam([1.32, 2.34, 1.12], [0.914, 2.05, 0.74], 26);
  await wait(700);
  const mv = await probe();
  console.log('搬运中 ' + JSON.stringify({ shown: mv.shown, bubble: mv.bubble, dot: mv.dot, stem: mv.stem, overlaps: mv.overlaps }));
  await pg.screenshot({ path: path.join(ROOT, '_checks/l72_moved.png') });

  // 回原位再拍一张（确认复位后标签回到方孔上方）
  await pg.evaluate(() => { const v = window.__twin; v.flowAction.reset(); });
  await wait(600);
  await setCam([4.06, 5.13, 5.11], [0, 2.2, 0], 34);
  await wait(700);
  const back = await probe();
  console.log('复位后(默认视角) ' + JSON.stringify({ shown: back.shown, dot: back.dot, bubble: back.bubble, stem: back.stem, overlaps: back.overlaps }));
  await pg.screenshot({ path: path.join(ROOT, '_checks/l72_reset.png') });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
