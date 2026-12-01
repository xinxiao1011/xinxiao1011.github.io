// 第 109 轮：与第 107 轮同机位出图（用于改前/改后对比）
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
  await new Promise(r => server.listen(9396, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1080, height: 800 });
  await pg.goto('http://127.0.0.1:9396/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  const lab = await pg.evaluate(() => {
    const v = window.__twin;
    const L = (v.labels || []).map(o => o.name || o.text || '?');
    return { n: (v.labels || []).length, hasPlace: L.some(s => String(s).includes('PLACE')), sample: L.slice(0, 8) };
  });
  console.log('labels', JSON.stringify(lab));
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
  const shots = [['t109_near', [0.55, 0.85, 0.62], [-0.42, 2.11, 0.87], 1.1, 0.16]];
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
