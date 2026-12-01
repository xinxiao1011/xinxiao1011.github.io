// 量「取夹爪」关键帧下法兰的位置（第 102 轮：定夹爪静止时的安装面高度）
// node tools/qa/_grip102_pick.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9317, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9317/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const flow = tw.flowAction;
    const P = {
      rest: { j1: 0.2098, j2: 0, j3: 0, j5: Math.PI / 2 },
      toolAbove: { j1: 0.1721, j2: 0.6330, j3: 0.3180, j5: 0.6198 },
      toolGrip: { j1: 0.1721, j2: 0.8640, j3: 0.3030, j5: 0.4038 },
    };
    const res = {};
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3();
    for (const k of Object.keys(P)) {
      flow.setPose(P[k]);
      tw.root.updateMatrixWorld(true);
      const j6 = flow.rigs.J6;
      const pos = j6.getWorldPosition(new THREE.Vector3());
      j6.getWorldQuaternion(q);
      const zax = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const xax = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      const gp = flow.gripPoint();
      const at = (d) => pos.clone().addScaledVector(zax, d);
      res[k] = {
        j6: pos.toArray().map(n => +n.toFixed(4)),
        zaxis: zax.toArray().map(n => +n.toFixed(3)),
        xaxis: xax.toArray().map(n => +n.toFixed(3)),
        at01063: at(0.1063).toArray().map(n => +n.toFixed(4)),
        at0: at(0).toArray().map(n => +n.toFixed(4)),
        grip: gp.toArray().map(n => +n.toFixed(4)),
        tool: flow.tool ? {
          pos: flow.tool.position.toArray().map(n => +n.toFixed(4)),
          held: !!flow.toolHeld,
          world: flow.tool.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(4)),
        } : null,
        vac: flow.vac ? flow.vac.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(4)) : null,
      };
    }
    flow.setPose(P.rest);
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
