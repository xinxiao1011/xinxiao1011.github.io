/* 只看「夹爪 + 盒子」的隔离渲染，用来判断手指是夹在盒外还是插进盒里 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9245, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 900 });
  await pg.goto('http://127.0.0.1:9245/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.toggleLabels(false); document.querySelectorAll('.overlay').forEach(e => e.remove()); });
  await pg.evaluate(() => window.__twin.flowAction.trigger());
  await pg.waitForFunction(() => { const st = window.__twin.flowAction.state(); return st.seg >= 5 && st.local >= 0.7; }, { timeout: 90000, polling: 20 });
  await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.active = false; fa.setGrip && fa.setGrip(1); });
  console.log(await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(3), L = [];
    const box = v.flowAction.box;
    const keep = new Set();
    const addTree = o => { keep.add(o); o.children.forEach(addTree); };
    addTree(box);
    v.scene.traverse(o => { if (/^补_夹爪/.test(o.name)) addTree(o); });
    addTree(v.scene.getObjectByName('FLOW_TOOL'));
    v.scene.traverse(o => { if (o.isMesh) o.visible = keep.has(o) || (o.parent && keep.has(o.parent.node || o.parent)); });
    // 精确：只要 keep 集合里的 o 或其祖先在 keep 里
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      let p = o, ok = false;
      while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; }
      o.visible = ok;
    });
    const bb = new THREE.Box3().setFromObject(box);
    L.push('box bbox y[' + f(bb.min.y) + ',' + f(bb.max.y) + ']');
    const gp = v.flowAction.gripPoint();
    L.push('gripPoint=(' + f(gp.x) + ',' + f(gp.y) + ',' + f(gp.z) + ')');
    return L.join('\n');
  }));
  const cams = {
    a: { p: [0.36, 2.52, -1.60], t: [-0.08, 2.26, -1.2356] },
    b: { p: [-0.52, 2.46, -1.58], t: [-0.08, 2.26, -1.2356] },
    c: { p: [-0.08, 2.36, -0.92], t: [-0.08, 2.26, -1.2356] },
  };
  for (const k of ['a', 'b', 'c']) {
    await pg.evaluate((C) => {
      const v = window.__twin;
      v.camera.position.set(C.p[0], C.p[1], C.p[2]);
      v.controls.target.set(C.t[0], C.t[1], C.t[2]); v.controls.update();
      v.camera.lookAt(C.t[0], C.t[1], C.t[2]);
    }, cams[k]);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, '_checks/grip_iso_' + k + '.png') });
    console.log('saved grip_iso_' + k);
  }
  await b.close(); server.close();
})();
