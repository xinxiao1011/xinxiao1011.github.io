// 浅色背景整机渲染 + tagall 标注，用于看清零件形状找"固定台"
// node whitemap.js OUT.png PX PY PZ TX TY TZ
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const [OUT, PX, PY, PZ, TX, TY, TZ] = [process.argv[2], ...process.argv.slice(3, 9).map(Number)];
const W = parseInt(process.env.W || '2200'), H = parseInt(process.env.H || '1600');
(async () => {
  await new Promise(r => server.listen(9175, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9175/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const info = await pg.evaluate(async (PX, PY, PZ, TX, TY, TZ, W, H) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.setAutoRotate(false);
    // 浅色背景 + 关雾 + 亮环境光
    v.renderer.setClearColor(0xe8eef2, 1);
    v.scene.fog = null;
    v.scene.background = null;
    // 加亮环境光
    const al = new THREE.AmbientLight(0xffffff, 1.2);
    al.name = '__white_al'; v.scene.add(al);
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(3, 5, 4); key.name = '__white_key'; v.scene.add(key);
    v.labelLayer && (v.labelLayer.style.display = 'none');
    document.querySelectorAll('.overlay,.hud,.toolbar,#card-info,.lb-layer,.panel,#panel,.side').forEach(e => e.style.visibility = 'hidden');
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.set(PX, PY, PZ);
    v.controls.target.set(TX, TY, TZ);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const rect = v.renderer.domElement.getBoundingClientRect();
    const box = document.createElement('div');
    box.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;pointer-events:none;z-index:99;overflow:hidden`;
    document.body.append(box);
    const p = new THREE.Vector3();
    let n = 0;
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (o.name.startsWith('BATCH')) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const c = o.geometry.boundingBox.getCenter(new THREE.Vector3());
      o.localToWorld(c);
      p.copy(c).project(v.camera);
      if (p.z > 1) return;
      const sx = (p.x * 0.5 + 0.5) * rect.width, sy = (-p.y * 0.5 + 0.5) * rect.height;
      const d = document.createElement('div');
      const nm = o.name.replace(/^工作台_/, '').replace(/^机械臂_/, '臂_').replace(/^补_/, '');
      d.textContent = nm;
      const hue = (parseInt(nm.replace(/\D/g, ''), 10) || 0) % 12 * 30;
      d.style.cssText = `position:absolute;left:${sx.toFixed(0)}px;top:${sy.toFixed(0)}px;transform:translate(-50%,-50%);font:10px/1.1 ui-monospace,monospace;color:#00131f;background:hsla(${hue},85%,70%,.9);padding:1px 3px;border-radius:3px;border:1px solid rgba(0,0,0,.4);white-space:nowrap`;
      box.append(d); n++;
    });
    return { n };
  }, PX, PY, PZ, TX, TY, TZ, W, H);
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks', OUT) });
  console.log('ok', OUT, info.n, 'labels');
  await b.close(); server.close();
})();
