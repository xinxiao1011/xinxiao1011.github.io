// 通用取景截图：node cam.js OUT.png PX PY PZ TX TY TZ   环境变量 W H HIDE
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [OUT, PX, PY, PZ, TX, TY, TZ] = [process.argv[2], ...process.argv.slice(3, 9).map(Number)];
const W = parseInt(process.env.W || '1400'), H = parseInt(process.env.H || '1000');
const HIDE = process.env.HIDE !== '0';
(async () => {
  await new Promise(r => server.listen(9131, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9131/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(v => { window.__NOVALVE = v; }, process.env.NOVALVE === '1');
  await new Promise(r => setTimeout(r, 800));
  const info = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, HIDE, HIDENV, NECK) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    if (HIDE) { v.labelLayer.style.display = 'none'; v.toggleLabels && v.toggleLabels(false); }
    // HIDENV=1 时隐藏柜体外壳（近距离拍摄时它会把画面堵成一片深灰）
    if (HIDENV) v.root.traverse(o => { if (o.isMesh && /柜体/.test(o.name)) o.visible = false; });
    if (!NECK) { const nk=v.scene.getObjectByName('NECK_FIX'); if(nk) nk.visible=false; }
    if (window.__NOVALVE && v.dispenseValve) v.dispenseValve.group.visible = false;
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(v.root);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { scene: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(3)), scale: v.normalizeScale,
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }, PX, PY, PZ, TX, TY, TZ, HIDE, process.env.HIDENV === '1', process.env.NECK !== '0');
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
  console.log(JSON.stringify(info));
  await b.close(); server.close();
})();
