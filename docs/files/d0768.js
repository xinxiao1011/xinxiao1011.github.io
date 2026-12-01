// 工装71（HMI 控制台）现状：材质、沿面板法线的凸出分布（判断右侧 3 颗旧旋钮能否几何切除）
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9263, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9263/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [];
    const f = n => (+n).toFixed(3);
    const o = v.root.getObjectByName('工作台_工装71');
    o.updateWorldMatrix(true, false);
    const m = o.material;
    L.push(`材质 name=${m.name} color=#${m.color.getHexString()} rough=${m.roughness} metal=${m.metalness} type=${m.type}`);
    L.push(`材质被几个 mesh 共用: ${(() => { let n = 0; v.root.traverse(x => { if (x.material === m) n++; }); return n; })()}`);
    L.push(`mesh: castShadow=${o.castShadow} receiveShadow=${o.receiveShadow} geo=${o.geometry.type} verts=${o.geometry.attributes.position.count}`);

    // 面板局部基
    const panel = v.scene.getObjectByName('HMI_PANEL');
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(panel.quaternion);
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(panel.quaternion);
    const ay = new THREE.Vector3(0, 1, 0).applyQuaternion(panel.quaternion);
    const c = new THREE.Vector3(); panel.getWorldPosition(c);

    // 三角形重心沿法线的分布
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), g = new THREE.Vector3();
    const hist = new Map();
    const far = [];
    for (let t = 0; t < nTri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
      g.copy(A).add(B).add(C).multiplyScalar(1 / 3).applyMatrix4(o.matrixWorld);
      const d = g.clone().sub(c).dot(n);
      const k = Math.round(d * 1000);            // mm
      hist.set(k, (hist.get(k) || 0) + 1);
      if (d > 0.004) {
        const u = g.clone().sub(c).dot(ax), w = g.clone().sub(c).dot(ay);
        far.push([d, u, w]);
      }
    }
    const keys = [...hist.keys()].sort((a, b2) => a - b2);
    L.push(`沿法线距离(mm) 直方图（前 24 档）: ${keys.slice(0, 24).map(k => k + ':' + hist.get(k)).join(' ')}`);
    L.push(`... 尾部: ${keys.slice(-14).map(k => k + ':' + hist.get(k)).join(' ')}`);
    L.push(`d > 4mm 的三角面 ${far.length} 个`);
    // 这些面在面板局部 2D 里的范围（u = 水平, w = 沿斜面向上）
    if (far.length) {
      let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9, d1 = -1e9;
      const clusters = [];
      for (const [d, u, w] of far) {
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); d1 = Math.max(d1, d);
      }
      L.push(`  范围 u[${f(u0)},${f(u1)}] w[${f(w0)},${f(w1)}] 最大凸出 ${f(d1 * 1000)}mm`);
      // 按 w 聚类（旋钮沿斜面上下排布）
      const ws = far.map(x => x[2]).sort((a, b2) => a - b2);
      let cur = [ws[0], ws[0]]; const cl = [];
      for (const q of ws) { if (q - cur[1] > 0.05) { cl.push(cur); cur = [q, q]; } else cur[1] = q; }
      cl.push(cur);
      L.push(`  沿斜面 w 聚成 ${cl.length} 簇: ${JSON.stringify(cl.map(q => q.map(x => +x.toFixed(3))))}`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
