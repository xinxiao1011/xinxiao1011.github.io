// 运行时染色：第三格盒子=红、第一格盒子=绿（不写文件），用于确认屏幕上左右归属
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9216, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9216/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  console.log(await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [];
    const put = (nm, hex) => {
      const o = v.scene.getObjectByName(nm);
      if (!o) { L.push(nm + ' 缺失'); return; }
      o.material = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0.1 });
      // 投影到屏幕，报出左右位置
      v.camera.updateMatrixWorld(true); v.camera.updateProjectionMatrix();
      const rc = v.renderer.domElement.getBoundingClientRect();
      const q = o.position.clone().project(v.camera);
      L.push(nm + ' → 屏幕 x=' + Math.round(rc.left + (q.x * 0.5 + 0.5) * rc.width) + ' (画布宽 ' + Math.round(rc.width) + ')');
    };
    put('补_盒台盒子_third_盒体', 0xdd2222);   // 红
    put('补_盒台盒子_first_盒体', 0x22aa44);   // 绿
    const p = [0.10, 2.72, -1.98], t = [0.11, 2.19, -1.24];
    v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.position.set(p[0], p[1], p[2]);
    if (v.controls) { v.controls.target.set(t[0], t[1], t[2]); v.controls.update(); }
    v.camera.lookAt(t[0], t[1], t[2]);
    v.camera.updateMatrixWorld(true);
    if (v.renderOnce) v.renderOnce();
    return L.join('\n');
  }));
  if (process.argv[2] === 'grab') {
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.reset(); v.flowAction.trigger(); });
    await pg.waitForFunction(() => window.__twin.flowAction.state().seg >= 5, { timeout: 90000, polling: 50 });
    await new Promise(r => setTimeout(r, 700));
  }
  await new Promise(r => setTimeout(r, 400));
  const out = process.argv[2] === 'grab' ? '_checks/cas_color_grab.png' : '_checks/cas_color.png';
  await pg.screenshot({ path: path.join(ROOT, out) });
  console.log('saved ' + out);
  await b.close(); server.close();
})();
