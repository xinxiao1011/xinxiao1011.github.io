// 第 109 轮：装配结果出图 + 台面区域网格清点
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
const OUT = path.join(ROOT, '_checks');
(async () => {
  await new Promise(r => server.listen(9394, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 860 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9394/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(700);
  // 清点台面区域
  const info = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    const F = { x0: -0.97, x1: -0.05, z0: 0.62, z1: 1.12, y0: 1.55, y1: 3.2 };
    const rows = [];
    v.scene.updateMatrixWorld(true);
    let meshes = 0, tris = 0;
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      meshes++; const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      const bb = new TH.Box3().setFromObject(o);
      if (bb.min.x > F.x0 && bb.max.x < F.x1 && bb.min.z > F.z0 && bb.max.z < F.z1
        && bb.min.y > F.y0 && bb.max.y < F.y1) {
        rows.push({ n: o.name, vis: o.visible, tris: g.index ? g.index.count / 3 : g.attributes.position.count / 3,
          bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(3)) });
      }
    });
    return { rows, meshes, tris: Math.round(tris), parts: v.meshes.length, valve: !!v.dispenseValve, table: v.placeTable ? v.placeTable.name : null };
  });
  console.log('scene meshes', info.meshes, 'tris', info.tris, 'parts', info.parts, 'valve', info.valve, 'table', info.table);
  for (const r of info.rows) console.log('  ' + JSON.stringify(r));

  await pg.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
    document.head.appendChild(st);
    const s = document.getElementById('stage');
    s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1100px'; s.style.height = '860px'; s.style.zIndex = '1';
    const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
    try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
  });
  const shots = [
    ['t109_iso', [0.55, 0.55, 0.62], [-0.50, 1.95, 0.87], 0.36],
    ['t109_top', [0.001, 1, 0.001], [-0.51, 2.10, 0.87], 0.30],
    ['t109_side', [0.02, 0.10, 1], [-0.50, 1.95, 0.87], 0.32],
    ['t109_wide', [0.75, 0.45, 0.75], [-0.30, 1.80, 0.60], 0.95],
  ];
  for (const [nm, d, t, h] of shots) {
    await pg.evaluate((dir, tgt, half) => {
      const v = window.__twin, c = v.camera, TH = window.__THREE;
      const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
      c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(1.7).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(half / 1.7) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
    }, d, t, h);
    await wait(240);
    await pg.screenshot({ path: path.join(OUT, nm + '.png') });
    console.log('shot', nm);
  }
  console.log('errs', errs);
  await b.close(); server.close();
})();
