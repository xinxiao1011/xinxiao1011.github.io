/* 第 142 轮 · 对照图 v2：自动取景（按「腕部壳体 ∪ 安装座」的包围盒算机位），彻底清屏
 * 输出：fx2_az30/90/150_{before,after}.png
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9749;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
const OUT = 'tools/qa/_scratch/round142';

async function setup(pg) {
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger(); for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    try { v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none'; } catch (e) {}
    /* 只藏界面，不搬画布（搬走会断掉渲染循环） */
    document.querySelectorAll('.topbar, .panel, .footer, .stage > *').forEach(e => {
      if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.display = 'none';
    });
    const cv = v.renderer.domElement;
    Object.assign(cv.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', zIndex: '0' });
    v.renderer.setSize(window.innerWidth, window.innerHeight, false);
    v.scene.background = new T.Color(0xe9eef4);
  });
}
async function frame(pg, tag) {
  /* 按「J4 腕罩 ∪ 安装座那一坨」算包围盒与机位；三个方位各拍一张 */
  const info = await pg.evaluate((tag) => {
    const v = window.__twin, T = window.__THREE;
    const bb = new T.Box3();
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    if (w) bb.expandByObject(w);
    /* 安装座：把「BATCH_新_结构铝」在腕部一带的三角形纳入 */
    const REG = new T.Box3(new T.Vector3(0.90, 2.50, 0.60), new T.Vector3(1.36, 2.90, 1.02));
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || !/结构铝/.test(o.name)) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      if (!idx) return;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(o.matrixWorld);
        B.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(o.matrixWorld);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(o.matrixWorld);
        if (!REG.containsPoint(A) && !REG.containsPoint(B) && !REG.containsPoint(C)) continue;
        /* 只按「落在框内」的那个顶点扩张 —— 立柱的长三角形一旦整条吞进来，
           包围盒会被拉到 y 1.6~3.1，取景就废了 */
        if (REG.containsPoint(A)) bb.expandByPoint(A);
        if (REG.containsPoint(B)) bb.expandByPoint(B);
        if (REG.containsPoint(C)) bb.expandByPoint(C);
      }
    });
    const c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
    const R = Math.max(s.x, s.y, s.z) / 2;
    const azs = [30, 90, 150], EL = 24 * Math.PI / 180, dist = R * 2.6;
    const cams = azs.map(az => {
      const t = az * Math.PI / 180;
      return { az, pos: [c.x + dist * Math.cos(EL) * Math.cos(t), c.y + dist * Math.sin(EL), c.z + dist * Math.cos(EL) * Math.sin(t)], tgt: [c.x, c.y, c.z] };
    });
    window.__frameCams = cams;
    return { c: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)], s: [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)], R: +R.toFixed(3) };
  }, tag);
  return info;
}
async function shoot(pg, tag) {
  const cams = await pg.evaluate(() => window.__frameCams);
  for (const cm of cams) {
    await pg.evaluate(({ pos, tgt }) => {
      const v = window.__twin, T = window.__THREE;
      v.controls.enabled = false; v.camera.up.set(0, 1, 0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov = 34; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    }, cm);
    await new Promise(r => setTimeout(r, 380));
    await pg.screenshot({ path: path.join(ROOT, OUT, `fx2_az${cm.az}_${tag}.png`) });
  }
}
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 600000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1040, height: 760, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  await setup(pg);
  const info = await frame(pg, 'after');
  console.log('取景盒 中心=' + JSON.stringify(info.c) + ' 尺寸=' + JSON.stringify(info.s) + ' R=' + info.R);
  await shoot(pg, 'after');

  const inv = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const B = { x0: 1.062, x1: 1.288, y0: 2.528, y1: 2.872, z0: 0.672, z1: 0.978 };
    const CX = 1.170, CZ = 0.760, CO = 0, SI = 1;
    const vv = new T.Vector3();
    let tris = 0, verts = 0;
    v.scene.updateMatrixWorld(true);
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const e = o.matrixWorld.elements;
      if (Math.abs(e[0] - 1) > 1e-6 || Math.abs(e[5] - 1) > 1e-6 || Math.abs(e[10] - 1) > 1e-6
        || Math.abs(e[12]) > 1e-6 || Math.abs(e[13]) > 1e-6 || Math.abs(e[14]) > 1e-6) return;
      const hit = new Set();
      for (let i = 0; i < idx.count; i += 3) {
        let ok = true;
        for (let k = 0; k < 3; k++) {
          vv.fromBufferAttribute(pos, idx.getX(i + k));
          if (vv.x < B.x0 || vv.x > B.x1 || vv.y < B.y0 || vv.y > B.y1 || vv.z < B.z0 || vv.z > B.z1) { ok = false; break; }
        }
        if (!ok) continue; tris++;
        for (let k = 0; k < 3; k++) hit.add(idx.getX(i + k));
      }
      for (const i of hit) {
        const x = pos.getX(i), z = pos.getZ(i);
        pos.setX(i, CX + (x - CX) * CO - (z - CZ) * SI);
        pos.setZ(i, CZ + (x - CX) * SI + (z - CZ) * CO);
      }
      if (hit.size) { pos.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); verts += hit.size; }
    });
    return { tris, verts };
  });
  console.log('反转 ' + inv.tris + ' 面 / ' + inv.verts + ' 顶点');
  await frame(pg, 'before');
  await shoot(pg, 'before');
  console.log('ok');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
