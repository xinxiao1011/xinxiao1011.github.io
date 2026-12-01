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
  await new Promise(r => server.listen(9287, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9287/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, fa = v.flowAction, L = [];
    const KF = {
      rest: { j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 },
      toolAbove: { j1: 0.1721, j2: 0.6330, j3: 0.3180, j5: 0.6198 },
      toolGrip: { j1: 0.1721, j2: 0.8640, j3: 0.3030, j5: 0.4038 },
      srcAbove: { j1: 2.7667, j2: 0.1279, j3: 0.7048, j5: 0.7381 },
      srcGrip: { j1: 2.7667, j2: 0.3837, j3: 0.7631, j5: 0.4239 },
      beltAbove: { j1: 0.8904, j2: 0.8278, j3: -0.3169, j5: 1.0599 },
      beltGrip: { j1: 0.8904, j2: 0.9650, j3: -0.2787, j5: 0.8845 },
      fixAbove: { j1: 1.0483, j2: 0.1871, j3: 0.6915, j5: 0.6921 },
      fixGrip: { j1: 1.0483, j2: 0.4472, j3: 0.7353, j5: 0.3883 },
    };
    const f = (x) => (+x).toFixed(4);
    const flange = () => {
      const o = v.root.getObjectByName('IRB_J6_FLANGE');
      const bb = new THREE.Box3().setFromObject(o);
      return bb.getCenter(new THREE.Vector3());
    };
    const j6 = fa.rigs.J6;
    const vacPt = () => new THREE.Vector3(0, 0, 0.1063).applyMatrix4(j6.matrixWorld);
    for (const [k, p] of Object.entries(KF)) {
      fa.setPose(p);
      v.root.updateMatrixWorld(true);
      const fl = flange(), vp = vacPt(), gp = fa.gripPoint();
      L.push(k.padEnd(10) + ' flange=(' + f(fl.x) + ',' + f(fl.y) + ',' + f(fl.z) + ')  ' +
        'grip=(' + f(gp.x) + ',' + f(gp.y) + ',' + f(gp.z) + ')  ' +
        'vacFace=(' + f(vp.x) + ',' + f(vp.y) + ',' + f(vp.z) + ')');
    }
    // 各目标点是否可达（只测 IK 初值，先用现有姿态做起点）
    // 输出臂基座位置
    const base = v.root.getObjectByName('IRB_BASE');
    const bb = new THREE.Box3().setFromObject(base);
    L.push('\nIRB_BASE c=' + bb.getCenter(new THREE.Vector3()).toArray().map(f) + ' size=' +
      bb.getSize(new THREE.Vector3()).toArray().map(f));
    const j1 = fa.rigs.J1;
    L.push('RIG_J1 world pos=' + j1.getWorldPosition(new THREE.Vector3()).toArray().map(f));
    L.push('RIG_J2 world pos=' + fa.rigs.J2.getWorldPosition(new THREE.Vector3()).toArray().map(f));
    L.push('RIG_J3 world pos=' + fa.rigs.J3.getWorldPosition(new THREE.Vector3()).toArray().map(f));
    L.push('RIG_J5 world pos=' + fa.rigs.J5.getWorldPosition(new THREE.Vector3()).toArray().map(f));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
