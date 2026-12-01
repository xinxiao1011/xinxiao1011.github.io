// 探测盒子台三个格位在世界坐标里的位置，并投影到默认相机屏幕坐标，
// 用来确定用户截图里的「最左/最右」到底对应哪个世界坐标。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9207, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9207/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [], f = n => (+n).toFixed(4);
    const cam = v.camera;
    const W = window.innerWidth, H = window.innerHeight;
    const proj = p => { const q = p.clone().project(cam); return { x: Math.round((q.x * 0.5 + 0.5) * W), y: Math.round((-q.y * 0.5 + 0.5) * H) }; };

    L.push('camera pos=(' + f(cam.position.x) + ',' + f(cam.position.y) + ',' + f(cam.position.z) + ') fov=' + cam.fov);
    L.push('viewport ' + W + 'x' + H);

    // 所有工装节点名（盒子台附近）
    const names = [];
    v.root.traverse(o => { if (o.name && /工装(0[0-9]|1[0-9]{2})/.test(o.name) && o.isMesh) names.push(o.name); });
    L.push('工装 mesh 数=' + names.length);

    const targets = ['工作台_工装03', '工作台_工装142', '工作台_工装143', '工作台_工装94', '工作台_工装149', '工作台_工装140'];
    for (const n of targets) {
      const o = v.root.getObjectByName(n);
      if (!o) { L.push(n + ' : 缺失'); continue; }
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      const s = proj(c);
      L.push(n + ' center=(' + f(c.x) + ',' + f(c.y) + ',' + f(c.z) + ') size=(' + f(bb.max.x - bb.min.x) + ',' + f(bb.max.y - bb.min.y) + ',' + f(bb.max.z - bb.min.z) + ') screen=(' + s.x + ',' + s.y + ')');
    }

    // 补的盒子
    for (const n of ['补_盒台盒子_盒体', '补_盒台盒子_盒盖']) {
      const o = v.root.getObjectByName(n);
      if (!o) { L.push(n + ' : 缺失'); continue; }
      const bb = new THREE.Box3().setFromObject(o);
      const c = bb.getCenter(new THREE.Vector3());
      const s = proj(c);
      L.push(n + ' center=(' + f(c.x) + ',' + f(c.y) + ',' + f(c.z) + ') screen=(' + s.x + ',' + s.y + ')');
    }

    // FLOW_BOX
    const fb = v.scene.getObjectByName('FLOW_BOX');
    if (fb) {
      const bb = new THREE.Box3().setFromObject(fb);
      const c = bb.getCenter(new THREE.Vector3());
      const s = proj(c);
      L.push('FLOW_BOX center=(' + f(c.x) + ',' + f(c.y) + ',' + f(c.z) + ') screen=(' + s.x + ',' + s.y + ') visible=' + fb.visible);
    }

    // 盒子台顶面三格的探针：沿 x 扫描，找出下沉槽的边界
    const base = v.root.getObjectByName('工作台_工装03');
    if (base) {
      const bb = new THREE.Box3().setFromObject(base);
      L.push('工装03 bbox min=(' + f(bb.min.x) + ',' + f(bb.min.y) + ',' + f(bb.min.z) + ') max=(' + f(bb.max.x) + ',' + f(bb.max.y) + ',' + f(bb.max.z) + ')');
      const rc = new THREE.Raycaster();
      for (let x = -0.30; x <= 0.45; x += 0.02) {
        rc.set(new THREE.Vector3(x, bb.max.y + 0.2, -1.2356), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(base, true)[0];
        L.push('  x=' + f(x) + ' floorY=' + (h ? f(h.point.y) : 'miss'));
      }
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
