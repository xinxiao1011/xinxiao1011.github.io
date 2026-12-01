// 放置瞬间特写：跑到指定段末，停在指定机位截图
// 用法: node tools/qa/place_shots.js belt|fix|src|all
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });

// 每个场景：段号 + 段内进度 + 机位 + 目标
const SHOTS = {
  // 盒子放上传送带（seg 7 结束 = box 已落位）
  belt: { seg: 7, loc: 0.97, p: [0.52, 2.42, 0.36], t: [0.961, 2.13, 0.760], out: 'place_belt.png' },
  // 盒子放入固定台坑（seg 13 结束）
  fix: { seg: 13, loc: 0.97, p: [0.10, 2.42, -0.30], t: [0.4165, 2.06, 0.1233], out: 'place_fix.png' },
  // 盒子从盒台夹起（seg 4 结束）
  src: { seg: 4, loc: 0.97, p: [0.28, 2.62, -1.72], t: [-0.0802, 2.26, -1.2356], out: 'place_src.png' },
  // 夹持近景（盒台夹起后）
  gripz: { seg: 6, loc: 0.9, p: [0.36, 2.44, -1.66], t: [-0.08, 2.30, -1.2356], out: 'place_gripz.png' },
  // 全流程结束（盒子已在固定台坑）
  end: { seg: 17, loc: 0.90, p: [1.42, 2.62, -1.05], t: [0.42, 2.10, 0.16], out: 'place_end.png' },
};
const which = process.argv[2] || 'all';
(async () => {
  await new Promise(r => server.listen(9243, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:9243/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
  });
  const names = which === 'all' ? Object.keys(SHOTS) : which.split(',');
  for (const name of names) {
    const S = SHOTS[name];
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.reset(); });
    await new Promise(r => setTimeout(r, 150));
    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    await pg.waitForFunction((s, l) => { const st = window.__twin.flowAction.state(); return st.seg > s || (st.seg === s && st.local >= l) || (!st.active && st.elapsed > 0); }, { timeout: 90000, polling: 25 }, S.seg, S.loc);
    await new Promise(r => setTimeout(r, 250));
    await pg.evaluate((S) => {
      const v = window.__twin;
      v.camera.position.set(S.p[0], S.p[1], S.p[2]);
      if (v.controls) { v.controls.target.set(S.t[0], S.t[1], S.t[2]); v.controls.update(); }
      v.camera.lookAt(S.t[0], S.t[1], S.t[2]);
    }, S);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + S.out) });
    console.log('saved _checks/' + S.out);
  }
  await b.close(); server.close();
})();
