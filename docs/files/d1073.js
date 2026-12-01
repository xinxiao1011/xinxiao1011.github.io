// 用与 cam.js 相同机位，从吸盘像素反投影求世界坐标 + 几何局部归一化锚点
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9159, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9159/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    v.labelLayer.style.display = 'none';
    v.camera.position.set(-0.20, 2.30, 1.60);
    v.controls.target.set(-0.55, 2.05, 0.85);
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    v.scene.updateMatrixWorld(true);
    const rc = v.renderer.domElement.getBoundingClientRect();
    const mesh = v.root.getObjectByName('工作台_工装01');
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    mesh.visible = true;   // 合批后原始 mesh 被隐藏，raycast 前先打开
    const inv = mesh.matrixWorld.clone().invert();
    const shoot = (px, py) => {
      const ndc = new THREE.Vector2((px / rc.width) * 2 - 1, -(py / rc.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, v.camera);
      const hit = ray.intersectObject(mesh, false)[0];
      if (!hit) return null;
      const local = hit.point.clone().applyMatrix4(inv);
      return {
        hw: hit.point.toArray().map(n => +n.toFixed(4)),
        hl: local.toArray().map(n => +n.toFixed(4)),
        at: [0, 1, 2].map(k => +(((local.getComponent(k) - bb.min.getComponent(k)) / Math.max(1e-9, bb.max.getComponent(k) - bb.min.getComponent(k)))).toFixed(4)),
        d: +hit.distance.toFixed(4),
      };
    };
    return {
      rect: [rc.width, rc.height],
      bb: { min: bb.min.toArray().map(n => +n.toFixed(4)), max: bb.max.toArray().map(n => +n.toFixed(4)) },
      cup: shoot(362.5, 547.5),        // 圆盘中心
      cupEdge: shoot(320, 555),        // 圆盘左缘
      collar: shoot(362, 495),         // 圆盘上方台阶
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
