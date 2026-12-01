// 给 工装01 的各体素连通块上不同颜色，渲染以肉眼定位「吸盘」属于哪一块
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9163, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  await pg.goto('http://127.0.0.1:9163/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const legend = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.scene.updateMatrixWorld(true);
    const mesh = v.root.getObjectByName('工作台_工装01');
    const g = mesh.geometry, pos = g.attributes.position;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, n = pos.count;
    const S = 0.004;
    const key = (i, j, k) => i + ',' + j + ',' + k;
    const cell = new Map(); const cells = []; const cid = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const ci = Math.floor((pos.getX(i) - bb.min.x) / S), cj = Math.floor((pos.getY(i) - bb.min.y) / S), ck = Math.floor((pos.getZ(i) - bb.min.z) / S);
      const k = key(ci, cj, ck); let id = cell.get(k);
      if (id === undefined) { id = cells.length; cell.set(k, id); cells.push({ ci, cj, ck }); }
      cid[i] = id;
    }
    const m = cells.length; const par = new Int32Array(m); for (let i = 0; i < m; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const uni = (a, b2) => { a = find(a); b2 = find(b2); if (a !== b2) par[b2] = a; };
    for (let id = 0; id < m; id++) {
      const c = cells[id];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const nb = cell.get(key(c.ci + dx, c.cj + dy, c.ck + dz));
        if (nb !== undefined && nb !== id) uni(id, nb);
      }
    }
    // 每块的世界 bbox
    const G = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(cid[i]), p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (!G.has(r)) G.set(r, { min: new THREE.Vector3(1e9, 1e9, 1e9), max: new THREE.Vector3(-1e9, -1e9, -1e9), v: 0 });
      const o = G.get(r); o.v++; o.min.min(p); o.max.max(p);
    }
    const list = [...G.entries()].map(([r, o]) => ({ r, min: o.min, max: o.max, v: o.v, y0: o.min.y })).sort((a, b2) => a.y0 - b2.y0);
    const PAL = [0xff3b30, 0x34c759, 0x0a84ff, 0xffd60a, 0xbf5af2, 0xff9f0a, 0x64d2ff, 0xff2d55, 0x30d158, 0x5e5ce6, 0xac8e68, 0x00ffcc];
    const col = new Float32Array(n * 3);
    const legend = [];
    const idxOf = new Map();
    list.forEach((e, i) => { idxOf.set(e.r, i); });
    for (let i = 0; i < n; i++) {
      const r = find(cid[i]);
      const i2 = idxOf.get(r);
      const hex = (i2 !== undefined && i2 < PAL.length) ? PAL[i2] : 0x8a8f98;
      col[i * 3] = ((hex >> 16) & 255) / 255; col[i * 3 + 1] = ((hex >> 8) & 255) / 255; col[i * 3 + 2] = (hex & 255) / 255;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mesh.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    mesh.visible = true;
    for (const bt of v.batches) bt.visible = false;
    v.scene.traverse(o => { if (o.isMesh && o !== mesh) o.visible = false; });
    list.slice(0, 12).forEach((e, i) => legend.push({
      i, color: '#' + PAL[i].toString(16).padStart(6, '0'), v: e.v,
      c: e.min.clone().add(e.max).multiplyScalar(0.5).toArray().map(x => +x.toFixed(3)),
      y0: +e.min.y.toFixed(3), y1: +e.max.y.toFixed(3),
      mm: [e.max.x - e.min.x, e.max.y - e.min.y, e.max.z - e.min.z].map(x => +(x * 419).toFixed(0)),
    }));
    // 同机位
    v.camera.position.set(-0.20, 2.30, 1.60);
    v.controls.target.set(-0.55, 2.05, 0.85);
    v.camera.updateProjectionMatrix(); v.controls.update(); v.camera.updateMatrixWorld(true);
    const r2 = v.renderer.domElement.getBoundingClientRect();
    return { legend, rect: [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)] };
  });
  console.log(JSON.stringify(legend.legend, null, 0).replace(/\},\{/g, '},\n{'));
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(ROOT, '_color_f01.png'), clip: { x: legend.rect[0], y: legend.rect[1], width: legend.rect[2], height: legend.rect[3] } });
  await b.close(); server.close();
})();
