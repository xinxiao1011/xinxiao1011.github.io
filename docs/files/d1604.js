const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8123/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const d = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE || null;
    const out = {};
    // 把姿态归零后再读世界矩阵，避免读成 12° 旋转后的
    v.flowAction.setPose({ j1: 0, j2: 0, j3: 0, j4: 0, j5: 0, j6: 0 });
    v.root.updateMatrixWorld(true);
    for (const n of ['IRB_BASE', 'RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6']) {
      const o = v.root.getObjectByName(n);
      if (!o) { out[n] = 'MISSING'; continue; }
      out[n] = {
        pos: o.getWorldPosition(new (o.position.constructor)()).toArray().map(x => +x.toFixed(4)),
        quat: Array.from(o.getWorldQuaternion(new (o.quaternion.constructor)()).toArray()).map(x => +x.toFixed(3)),
        children: o.children.length,
      };
    }
    // 父链
    out.chains = {};
    for (const n of ['IRB_BASE_NODE', 'RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6']) {
      const o = v.root.getObjectByName(n);
      out.chains[n] = o ? (o.parent ? o.parent.name || o.parent.type : 'no-parent') : 'MISSING';
    }
    const P = n => { const o = v.root.getObjectByName(n); return o ? o.getWorldPosition(new (o.position.constructor)()) : null; };
    const dist = (a, b) => (a && b) ? +a.distanceTo(b).toFixed(4) : null;
    out.dist = {
      j1_j2: dist(P('RIG_J1'), P('RIG_J2')), j2_j3: dist(P('RIG_J2'), P('RIG_J3')),
      j3_j4: dist(P('RIG_J3'), P('RIG_J4')), j4_j6: dist(P('RIG_J4'), P('RIG_J6')),
      j1_j6: dist(P('RIG_J1'), P('RIG_J6')),
    };
    // 现有 IRB 部件挂在哪、尺寸多大
    out.irb = [];
    v.root.traverse(o => {
      if (o.isMesh && o.userData.irbPart) {
        const bb = new (window.__THREE.Box3)().setFromObject(o);
        out.irb.push({ n: o.name, parent: o.parent.name, sz: bb.getSize(new (window.__THREE.Vector3)()).toArray().map(x => +x.toFixed(3)) });
      }
    });
    return out;
  });
  console.log(JSON.stringify(d, null, 1));
  await b.close();
})();
