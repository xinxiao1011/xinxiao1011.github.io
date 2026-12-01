// 量肘关节夹角：按给定 j1/j2/j3 摆姿态，用 RIG 原点世界坐标算「大臂—小臂」夹角
// node probe_elbow.js [j1deg] [j2deg] [j3deg]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const J1 = (parseFloat(process.argv[2] ?? '0')) * Math.PI / 180;
const J2 = (parseFloat(process.argv[3] ?? '0')) * Math.PI / 180;
const J3 = (parseFloat(process.argv[4] ?? '0')) * Math.PI / 180;
(async () => {
  await new Promise(r => server.listen(9193, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 820, height: 940 });
  await pg.goto('http://127.0.0.1:9193/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate((J1, J2, J3) => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false); v.setAutoRotate(false);
    const g = n => v.root.getObjectByName(n);
    g('RIG_J1').rotation.set(0, J1, 0);
    g('RIG_J2').rotation.set(J2, 0, 0);
    g('RIG_J3').rotation.set(J3, 0, 0);
    for (const n of ['RIG_J4', 'RIG_J5', 'RIG_J6']) { const o = g(n); if (o) o.rotation.set(0, 0, 0); }
    v.scene.updateMatrixWorld(true);
    const P = n => g(n).getWorldPosition(new THREE.Vector3()).toArray().map(x => +x.toFixed(4));
    const p2 = g('RIG_J2').getWorldPosition(new THREE.Vector3());
    const p3 = g('RIG_J3').getWorldPosition(new THREE.Vector3());
    const p4 = g('RIG_J4').getWorldPosition(new THREE.Vector3());
    const a = new THREE.Vector3().subVectors(p3, p2).normalize();
    const c = new THREE.Vector3().subVectors(p4, p3).normalize();
    const rad = a.angleTo(c);
    // 竖直参考：夹角相对水平/竖直
    const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(0, 0, 1);
    return {
      J2: P('RIG_J2'), J3: P('RIG_J3'), J4: P('RIG_J4'), J6: P('RIG_J6'),
      d23: +p2.distanceTo(p3).toFixed(4), d34: +p3.distanceTo(p4).toFixed(4),
      upperDegFromUp: +(a.angleTo(up) * 180 / Math.PI).toFixed(2),
      foreDegFromUp: +(c.angleTo(up) * 180 / Math.PI).toFixed(2),
      foreDegFromFwd: +(c.angleTo(fwd) * 180 / Math.PI).toFixed(2),
      innerDeg: +(180 - rad * 180 / Math.PI).toFixed(2),   // 折角（180=伸直）
      elbowDeg: +(rad * 180 / Math.PI).toFixed(2),
    };
  }, J1, J2, J3);
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
