// 第 111 轮：夹爪装配后的多机位特写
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
  await new Promise(r => server.listen(9397, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1080, height: 800 });
  await pg.goto('http://127.0.0.1:9397/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const g = v.gripSeated;
    const bb = g ? new window.__THREE.Box3().setFromObject(g) : null;
    const vg = new window.__THREE.Box3().setFromObject(v.placeTable);
    return {
      hasGrip: !!g, gripChildren: g ? g.children.length : 0,
      gripBB: bb ? [bb.min.toArray().map(n => +n.toFixed(4)), bb.max.toArray().map(n => +n.toFixed(4))] : null,
      tableBB: [vg.min.toArray().map(n => +n.toFixed(4)), vg.max.toArray().map(n => +n.toFixed(4))],
      hasCNA: v.meshes.filter(m => (m.userData || {}).cn === '夹爪').length,
      parts: v.meshes.length,
    };
  });
  console.log('INFO', JSON.stringify(info, null, 2));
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
  const TG = [-0.205, 2.03, 0.869];
  const shots = [
    ['_g111_seat_top', [0.001, 1, 0.001], TG, 0.42, 0.075],
    ['_g111_seat_iso', [0.55, 0.85, 0.60], TG, 0.42, 0.085],
    ['_g111_seat_front', [-1, 0.30, 0.12], TG, 0.45, 0.095],
    ['_g111_seat_side', [0.10, 0.28, 1], TG, 0.45, 0.095],
    ['_g111_seat_below', [0.30, -1, 0.42], TG, 0.45, 0.11],
    ['_g111_seat_wide', [0.62, 0.35, 0.72], TG, 1.5, 0.42],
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
