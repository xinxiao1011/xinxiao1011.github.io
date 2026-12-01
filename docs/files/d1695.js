// 第 112 轮：吸盘装配后的多机位特写
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9402, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1080, height: 800 });
  pg.on('pageerror', e => console.log('[pageerror]', e.message));
  await pg.goto('http://127.0.0.1:9402/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  const info = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    const g = v.cupSeated, gg = v.gripSeated;
    const bb = g ? new TH.Box3().setFromObject(g) : null;
    const bb2 = gg ? new TH.Box3().setFromObject(gg) : null;
    const per = [];
    if (g) g.children.forEach(o => { const b2 = new TH.Box3().setFromObject(o); per.push({ n: o.name, min: b2.min.toArray().map(x => +x.toFixed(4)), max: b2.max.toArray().map(x => +x.toFixed(4)) }); });
    return {
      cupChildren: g ? g.children.length : 0,
      cupBB: bb ? [bb.min.toArray().map(x => +x.toFixed(4)), bb.max.toArray().map(x => +x.toFixed(4))] : null,
      per,
      gripBB: bb2 ? [bb2.min.toArray().map(x => +x.toFixed(4)), bb2.max.toArray().map(x => +x.toFixed(4))] : null,
      cnCup: v.meshes.filter(m => (m.userData || {}).cn === '吸盘').length,
      parts: v.meshes.length,
    };
  });
  console.log('INFO', JSON.stringify(info, null, 1));
  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
    document.head.appendChild(st);
    const s = document.getElementById('stage');
    s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1080px'; s.style.height = '800px'; s.style.zIndex = '1';
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
  });
  // 吸盘轴心世界 (−0.4423, ·, 0.8706)；台面 2.1202
  const TG = [-0.4423, 2.06, 0.8706];
  const shots = [
    ['_c112_seat_top', [0.001, 1, 0.001], TG, 0.44, 0.07],
    ['_c112_seat_iso', [0.55, 0.85, 0.60], TG, 0.44, 0.085],
    ['_c112_seat_front', [-1, 0.30, 0.12], TG, 0.46, 0.095],
    ['_c112_seat_side', [0.10, 0.28, 1], TG, 0.46, 0.095],
    ['_c112_seat_below', [0.30, -1, 0.42], TG, 0.46, 0.11],
    ['_c112_seat_wide', [0.62, 0.35, 0.72], TG, 1.5, 0.42],
    ['_c112_desk', [0.55, 0.42, 0.72], [-0.51, 1.95, 0.87], 1.9, 0.46],
  ];
  for (const [nm, d, t, dist, half] of shots) {
    await pg.evaluate((dir, tgt, dd, hh) => {
      const v = window.__twin, c = v.camera, TH = window.__THREE;
      const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
      c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dd).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(hh / dd) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
    }, d, t, dist, half);
    await wait(250);
    await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
    console.log('shot', nm);
  }
  await b.close(); server.close();
})();
