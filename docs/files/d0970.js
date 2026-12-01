// 在指定相机视角下，对若干像素做 raycast，打印命中的零件名（用于认件）
// node pickat.js "FOCUS" DIST AZ EL "x,y;x,y;..."
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const FOCUS = process.argv[2], DIST = parseFloat(process.argv[3]), AZ = parseFloat(process.argv[4]), EL = parseFloat(process.argv[5]);
const PTS = (process.argv[6] || '').split(';').filter(Boolean).map(s => s.split(',').map(Number));
(async () => {
  await new Promise(r => server.listen(9105, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); const WP=parseInt(process.env.W||'1200'), HP=parseInt(process.env.H||'900');
  await pg.setViewport({ width: WP, height: HP });
  await pg.goto('http://127.0.0.1:9105/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const res = await pg.evaluate(async (FOCUS, DIST, AZ, EL, PTS) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    const byName = new Map(); v.root.traverse(o => { if (o.isMesh) byName.set(o.name, o); });
    v.labelLayer.style.display = 'none';
    const m = byName.get(FOCUS);
    const bb = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
    const e = m.matrixWorld.elements;
    const mid = [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2];
    const C = [e[0]*mid[0]+e[4]*mid[1]+e[8]*mid[2]+e[12], e[1]*mid[0]+e[5]*mid[1]+e[9]*mid[2]+e[13], e[2]*mid[0]+e[6]*mid[1]+e[10]*mid[2]+e[14]];
    const az = AZ * Math.PI / 180, el = EL * Math.PI / 180;
    v.camera.position.set(C[0] + DIST * Math.cos(el) * Math.sin(az), C[1] + DIST * Math.sin(el), C[2] + DIST * Math.cos(el) * Math.cos(az));
    v.controls.target.set(C[0], C[1], C[2]);
    v.camera.updateProjectionMatrix(); v.controls.update();
    // 关掉批处理壳，保证 raycast 命中真实零件
    // 关键：改完相机必须立刻刷新矩阵，否则 Raycaster 用的是上一帧的相机姿态
    v.camera.updateMatrixWorld(true);
    v.scene.updateMatrixWorld(true);
    window.__THREE = THREE;
    // 同一帧内直接拾取（分两次 evaluate 时相机/矩阵可能被渲染循环改回去）
    const r = v.renderer.domElement.getBoundingClientRect();
    const rows = [];
    rows.push({ px: 0, py: 0, name: 'cam ' + [v.camera.position.x, v.camera.position.y, v.camera.position.z].map(x => x.toFixed(2)).join(',') + ' | tgt ' + [C[0], C[1], C[2]].map(x => x.toFixed(2)).join(',') + ' | rect ' + [r.left, r.top, r.width, r.height].join(',') });
    for (const [x, y] of PTS) {
      const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, v.camera);
      const hit = raycaster.intersectObjects(v.meshes, false)[0];
      rows.push({ px: x, py: y, name: hit ? (hit.object.name || '?') : '(空)' });
    }
    return rows;
  }, FOCUS, DIST, AZ, EL, PTS);

  await b.close(); server.close();
  for (const r of res) console.log(String(r.px).padStart(5), String(r.py).padStart(5), '->', r.name);
})();
