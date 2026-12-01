/* 第 142 轮 · 探针 T：把「摄像头1 那一带」的可见件列清楚
 *
 * 问三件事：
 *   ① 场景里到底有几个名字含「工装67」的对象，各自 visible / 材质透明 / 父级；
 *   ② 从 +x、+y、-z 三个方向朝 (1.05, 2.60, 0.76) 打射线，最近命中的可见件是谁；
 *   ③ 这些命中的件在 BATCH_新_结构铝 里对应哪一段（用局部坐标范围判断）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9734;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 600000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    const named = [];
    v.scene.traverse(o => {
      if (!/工装67|工装41/.test(o.name || '')) return;
      named.push({
        name: o.name, type: o.type, visible: o.visible, isMesh: !!o.isMesh,
        parent: o.parent && o.parent.name,
        mat: o.material ? { type: o.material.type, transparent: o.material.transparent, opacity: o.material.opacity, visible: o.material.visible, color: o.material.color && o.material.color.getHexString() } : null,
        tris: o.geometry && o.geometry.index ? o.geometry.index.count / 3 : null,
      });
    });

    a.trigger();
    for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const rc = new T.Raycaster();
    const tgt = new T.Vector3(1.05, 2.60, 0.76);
    const shots = [];
    for (const [o, d] of [
      [new T.Vector3(2.2, 2.60, 0.76), new T.Vector3(-1, 0, 0)],
      [new T.Vector3(1.05, 3.6, 0.76), new T.Vector3(0, -1, 0)],
      [new T.Vector3(1.05, 2.60, -0.6), new T.Vector3(0, 0, 1)],
      [new T.Vector3(1.05, 2.60, 1.9), new T.Vector3(0, 0, -1)],
    ]) {
      rc.set(o, d); rc.far = 5;
      const hs = rc.intersectObject(v.scene, true).filter(h => h.object.visible && h.object.isMesh);
      shots.push({ from: o.toArray(), hits: hs.slice(0, 5).map(h => ({ n: h.object.name, d: +h.distance.toFixed(4), p: [+h.point.x.toFixed(3), +h.point.y.toFixed(3), +h.point.z.toFixed(3)] })) });
    }
    return { named, shots };
  });

  console.log('=== 名字含工装的对象 ===');
  out.named.forEach(o => console.log(`  ${o.name} | ${o.type} | visible=${o.visible} | parent=${o.parent} | ${JSON.stringify(o.mat)} | ${o.tris} tri`));
  console.log('\n=== 射线（从外朝 (1.05,2.60,0.76)）===');
  out.shots.forEach(s => {
    console.log(` 从 ${JSON.stringify(s.from)}`);
    s.hits.forEach(h => console.log(`    ${h.d} m  ${h.n}  @ ${JSON.stringify(h.p)}`));
  });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
