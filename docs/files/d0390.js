// 机器人骨架取证：各 RIG 节点的世界位姿、缩放、每个 IRB 件的包围盒
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9188, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9188/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    v.setAnimationPlaying(false);
    // 归零，量骨架
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6']) {
      const o = v.root.getObjectByName(n); if (o) o.rotation.set(0, 0, 0);
    }
    v.scene.updateMatrixWorld(true);
    const res = { rigs: {}, parts: [], bench: null };
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6', 'RIG_TCP']) {
      const o = v.root.getObjectByName(n);
      if (!o) continue;
      const p = new THREE.Vector3(); o.getWorldPosition(p);
      const e = o.matrixWorld.elements;
      res.rigs[n] = {
        p: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)],
        scale: +Math.hypot(e[0], e[1], e[2]).toFixed(4),
        parent: o.parent ? o.parent.name : '',
        pos: [+o.position.x.toFixed(4), +o.position.y.toFixed(4), +o.position.z.toFixed(4)],
      };
    }
    // 各 IRB 件的局部/世界包围盒
    v.root.traverse(o => {
      if (!o.isMesh || !/^IRB_/.test(o.name || '')) return;
      const bb = new THREE.Box3().setFromObject(o);
      res.parts.push({
        name: o.name, cn: o.userData.cn || '',
        w: [+(bb.max.x - bb.min.x).toFixed(3), +(bb.max.y - bb.min.y).toFixed(3), +(bb.max.z - bb.min.z).toFixed(3)],
        y: [+bb.min.y.toFixed(3), +bb.max.y.toFixed(3)],
      });
    });
    // 台面高度：从底座往外 0.4 m 处向下打射线
    const j1 = v.root.getObjectByName('RIG_J1');
    const p = new THREE.Vector3(); j1.getWorldPosition(p);
    const rc = new THREE.Raycaster(new THREE.Vector3(p.x + 0.5, p.y + 0.2, p.z), new THREE.Vector3(0, -1, 0), 0, 1);
    const hits = rc.intersectObjects(v.scene.children, true).filter(h => h.object.visible && !/^IRB_/.test(h.object.name));
    res.bench = hits.length ? { y: +hits[0].point.y.toFixed(4), name: hits[0].object.name } : null;
    // 现有夹爪（补_夹爪）位置
    const g = v.root.getObjectByName('补_夹爪') || v.root.getObjectByName('补_夹爪01');
    if (g) { const gp = new THREE.Vector3(); g.getWorldPosition(gp); res.gripper = [+gp.x.toFixed(3), +gp.y.toFixed(3), +gp.z.toFixed(3), g.name]; }
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
