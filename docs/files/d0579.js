const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9694;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
const OUT = 'tools/qa/_scratch/round141';
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const info = await pg.evaluate(() => {
    const fa = window.__twin.flowAction, vp = window.__vision;
    fa.trigger();
    for (let i = 0; i < 40000; i++) {
      const st = fa.state();
      if (st.stage === 0 && st.seg === 9 && st.local > 0.4) break;
      fa.update(1 / 60);
    }
    const idle = document.querySelector('.vp-idle');
    const cs = getComputedStyle(idle);
    return {
      cls: document.getElementById('vision-panel').className,
      idleDisplay: cs.display, idleOpacity: cs.opacity,
      camPos: vp.cam.position.toArray().map(n => +n.toFixed(3)),
      camQuat: vp.cam.quaternion.toArray().map(n => +n.toFixed(3)),
      boxPos: fa.box ? fa.box.position.toArray().map(n => +n.toFixed(3)) : null
    };
  });
  console.log(JSON.stringify(info));

  /* 把主相机的位姿换成副相机，看它到底拍到了什么 */
  await pg.evaluate(() => {
    const v = window.__twin, vp = window.__vision;
    const fa = v.flowAction;
    fa.__raw = fa.update.bind(fa);
    fa.__frozen = true;
    fa.update = () => { };
    const el = document.getElementById('vision-panel');
    el.style.display = 'none';
    v.camera.position.copy(vp.cam.position);
    v.camera.quaternion.copy(vp.cam.quaternion);
    v.camera.fov = vp.cam.fov;
    v.camera.updateProjectionMatrix();
    v.controls.enabled = false;
    v.controls.target.copy(vp.cam.position.clone().add(new window.__THREE.Vector3(0, 0, -1).applyQuaternion(vp.cam.quaternion).multiplyScalar(0.5)));
  });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, OUT, 'dbg_cam1_full.png') });
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
