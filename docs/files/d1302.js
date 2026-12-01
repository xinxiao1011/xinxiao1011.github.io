/* 第 142 轮 · 探针 D：把穿模那一帧的姿态、几何都量清楚
 *   ① 六个关节角 / 法兰位姿 / TCP / 腕部中心 / 小臂方向
 *   ② 摄像头1 在 y 2.45~2.78 的横截面（看清撞人的是立柱、横臂还是镜头）
 *   ③ 最深穿透点 + 它到摄像头哪个三角形最近（给出法向，便于判断该往哪边让）
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9715;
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
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    const cam = v.root.getObjectByName('工作台_工装67');

    /* 摄像头分带截面（用三角面重心分层，比顶点切片稳） */
    cam.updateMatrixWorld(true);
    const pos = cam.geometry.attributes.position, idx = cam.geometry.index;
    const nt = idx ? idx.count / 3 : pos.count / 3;
    const cs = [];
    const p0 = new T.Vector3(), p1 = new T.Vector3(), p2 = new T.Vector3();
    for (let t = 0; t < nt; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      p0.fromBufferAttribute(pos, i0).applyMatrix4(cam.matrixWorld);
      p1.fromBufferAttribute(pos, i1).applyMatrix4(cam.matrixWorld);
      p2.fromBufferAttribute(pos, i2).applyMatrix4(cam.matrixWorld);
      cs.push([(p0.x + p1.x + p2.x) / 3, (p0.y + p1.y + p2.y) / 3, (p0.z + p1.z + p2.z) / 3]);
    }
    const bands = [];
    for (let y = 1.65; y < 3.11; y += 0.05) {
      const s = cs.filter(c => c[1] >= y && c[1] < y + 0.05);
      if (!s.length) { bands.push({ y: +y.toFixed(2), n: 0 }); continue; }
      const xs = s.map(c => c[0]), zs = s.map(c => c[2]);
      bands.push({ y: +y.toFixed(2), n: s.length, x: [+Math.min(...xs).toFixed(3), +Math.max(...xs).toFixed(3)], z: [+Math.min(...zs).toFixed(3), +Math.max(...zs).toFixed(3)] });
    }

    /* 走到穿模帧 */
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const nm = (n) => v.root.getObjectByName(n);
    const wp = (o) => o ? o.getWorldPosition(new T.Vector3()).toArray().map(x => +x.toFixed(4)) : null;
    const bones = {};
    for (const n of ['RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J6']) {
      const o = nm(n);
      bones[n] = o ? { rot: o.rotation.toArray().slice(0, 3).map(r => +(r * 180 / Math.PI).toFixed(2)), pos: wp(o) } : null;
    }

    /* 法兰朝向（工具轴） */
    const fl = nm('IRB_J6_FLANGE');
    const q = new T.Quaternion(); fl.getWorldQuaternion(q);
    const axisZ = new T.Vector3(0, 0, 1).applyQuaternion(q).toArray().map(x => +x.toFixed(4));
    const axisX = new T.Vector3(1, 0, 0).applyQuaternion(q).toArray().map(x => +x.toFixed(4));

    /* 腕部各 mesh 世界 AABB */
    const j4 = nm('IRB_J4_WRIST');
    const parts = [];
    j4.traverse(o => {
      if (!o.isMesh || /^BATCH_/.test(o.name)) return;
      const bb = new T.Box3().setFromObject(o);
      parts.push({ n: o.name, cn: o.userData.cn || '', min: bb.min.toArray().map(x => +x.toFixed(3)), max: bb.max.toArray().map(x => +x.toFixed(3)) });
    });

    /* TCP */
    const tool = v.flowAction.tool ? v.flowAction.tool.getWorldPosition(new T.Vector3()).toArray().map(x => +x.toFixed(4)) : null;

    return {
      stage: a.stage + 1, seg: a.seg, bones,
      flangePos: wp(fl), axisZ, axisX, tool,
      wristParts: parts,
      camBands: bands.filter(b => b.y >= 1.95 && b.y <= 2.80),
    };
  });

  console.log('流程', out.stage, '段', out.seg);
  for (const k of Object.keys(out.bones)) console.log(' ', k, JSON.stringify(out.bones[k]));
  console.log('法兰位', JSON.stringify(out.flangePos), '工具轴 z=', JSON.stringify(out.axisZ), 'x=', JSON.stringify(out.axisX));
  console.log('TCP', JSON.stringify(out.tool));
  console.log('--- 腕部各件世界 AABB ---');
  out.wristParts.forEach(p => console.log('  ', p.n, p.cn, JSON.stringify(p.min), JSON.stringify(p.max)));
  console.log('--- 摄像头1 横截面（x / z 范围） ---');
  out.camBands.forEach(b => console.log(`  y=${b.y} n=${b.n} x=${JSON.stringify(b.x)} z=${JSON.stringify(b.z)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
