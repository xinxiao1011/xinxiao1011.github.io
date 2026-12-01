// 在指定相机视角下，对网格像素做 raycast，输出名称分布图（认件用）
// node gridmap.js FOCUS DIST AZ EL [x0 y0 x1 y1 step]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const [FOCUS, D, AZ, EL] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]];
const [x0, y0, x1, y1, st] = (process.argv[6] || '260 80 800 760 40').split(' ').map(Number);
(async () => {
  await new Promise(r => server.listen(9106, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9106/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(async (FOCUS, D, AZ, EL, x0, y0, x1, y1, st) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    const byName = new Map(); v.root.traverse(o => { if (o.isMesh) byName.set(o.name, o); });
    const m = byName.get(FOCUS);
    const bb = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
    const e = m.matrixWorld.elements;
    const mid = [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2];
    const C = [e[0]*mid[0]+e[4]*mid[1]+e[8]*mid[2]+e[12], e[1]*mid[0]+e[5]*mid[1]+e[9]*mid[2]+e[13], e[2]*mid[0]+e[6]*mid[1]+e[10]*mid[2]+e[14]];
    const az = AZ * Math.PI / 180, el = EL * Math.PI / 180;
    v.camera.position.set(C[0] + D * Math.cos(el) * Math.sin(az), C[1] + D * Math.sin(el), C[2] + D * Math.cos(el) * Math.cos(az));
    v.controls.target.set(C[0], C[1], C[2]);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const rows = [];
    let id = 0; const tags = new Map();
    for (let y = y0; y <= y1; y += st) {
      let line = String(y).padStart(4) + ' ';
      for (let x = x0; x <= x1; x += st) {
        const ndc = new THREE.Vector2((x / 1200) * 2 - 1, -(y / 900) * 2 + 1);
        rc.setFromCamera(ndc, v.camera);
        const hit = rc.intersectObjects(v.meshes, false)[0];
        const nm = hit ? (hit.object.name || '?') : '.';
        if (!tags.has(nm)) tags.set(nm, String.fromCharCode(65 + (id++) % 26) + (id > 26 ? String(Math.floor((id - 1) / 26)) : ''));
        line += tags.get(nm).padEnd(3);
      }
      rows.push(line);
    }
    return { grid: rows, tags: [...tags.entries()] };
  }, FOCUS, D, AZ, EL, x0, y0, x1, y1, st);
  console.log(out.grid.join('\n'));
  console.log('--- 图例 ---');
  out.tags.forEach(([n, t]) => console.log(t.padEnd(4), n));
  await b.close(); server.close();
})();
