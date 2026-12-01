// 通用节点特写：node shot_node.js OUT.png NODE [dist] [ax] [ay] [az]
// 相机绕该节点包围盒中心旋转。env W/H/HIDE。
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const OUT = process.argv[2] || '_checks/node.png';
const NODE = process.argv[3] || '工作台_工装01';
const DIST = parseFloat(process.argv[4] || '0.9');
const AX = parseFloat(process.argv[5] || '0.6'), AY = parseFloat(process.argv[6] || '0.5'), AZ = parseFloat(process.argv[7] || '0.7');
const W = parseInt(process.env.W || '1000'), H = parseInt(process.env.H || '1000');
const HIDE = process.env.HIDE !== '0';
(async () => {
  await new Promise(r => server.listen(9136, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  await pg.goto('http://127.0.0.1:9136/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const info = await pg.evaluate(async (NODE, DIST, AX, AY, AZ, HIDE) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    if (HIDE) { v.labelLayer.style.display = 'none'; v.toggleLabels && v.toggleLabels(false); }
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    let t, size;
    if (/^-?[\d.]+,/.test(NODE)) {
      const [x, y, z] = NODE.split(',').map(Number);
      t = new THREE.Vector3(x, y, z); size = new THREE.Vector3(0, 0, 0);
    } else {
      const o = v.scene.getObjectByName(NODE);
      if (!o) return { err: 'no ' + NODE };
      const bb = new THREE.Box3().setFromObject(o);
      t = bb.getCenter(new THREE.Vector3());
      size = bb.getSize(new THREE.Vector3());
    }
    const dir = new THREE.Vector3(AX, AY, AZ).normalize();
    v.controls.minDistance = 0.001; v.controls.maxDistance = 1e4;
    v.camera.position.copy(t.clone().addScaledVector(dir, DIST));
    v.controls.target.copy(t);
    v.camera.updateProjectionMatrix(); v.controls.update();
    v.camera.updateMatrixWorld(true); v.scene.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { target: t.toArray().map(n => +n.toFixed(3)), size: size.toArray().map(n => +n.toFixed(3)),
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }, NODE, DIST, AX, AY, AZ, HIDE);
  await new Promise(r => setTimeout(r, 400));
  if (info.err) console.log(info.err);
  else {
    await pg.screenshot({ path: OUT, clip: { x: info.rect[0], y: info.rect[1], width: info.rect[2], height: info.rect[3] } });
    console.log(JSON.stringify(info));
  }
  await b.close(); server.close();
})();
