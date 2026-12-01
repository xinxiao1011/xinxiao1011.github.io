/* 全量干涉审计：把「会被摆放的物件」放到各目标位，逐个量与场景其它 mesh 的重叠体积 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9247, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9247/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 400));
  console.log(await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, f = n => (+n).toFixed(4), L = [];
    const box = v.flowAction.box, tool = v.flowAction.tool;
    const inTree = (o, root) => { let p = o; while (p) { if (p === root) return true; p = p.parent; } return false; };
    const meshes = []; v.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
    const measure = (root, label, note) => {
      root.visible = true; root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(root);
      L.push('');
      L.push('===== ' + label + ' =====  ' + (note || ''));
      L.push('  bbox y[' + f(bb.min.y) + ',' + f(bb.max.y) + '] x[' + f(bb.min.x) + ',' + f(bb.max.x) + '] z[' + f(bb.min.z) + ',' + f(bb.max.z) + ']');
      const hits = [];
      for (const m of meshes) {
        if (inTree(m, root)) continue;
        if (!m.visible) continue;
        const mb = new THREE.Box3().setFromObject(m);
        if (mb.isEmpty() || !bb.intersectsBox(mb)) continue;
        const iv = bb.clone().intersect(mb);
        const s = iv.getSize(new THREE.Vector3());
        const vol = s.x * s.y * s.z * 1e9;
        if (vol < 20) continue;
        hits.push({ n: m.name || '(匿名 ' + (m.parent ? m.parent.name : '?') + ')', vol, s });
      }
      hits.sort((a, c) => c.vol - a.vol);
      if (!hits.length) L.push('  (无重叠)');
      hits.slice(0, 10).forEach(h => L.push('  ' + String(h.vol.toFixed(0)).padStart(8) + ' mm³  ' + h.n.padEnd(24) + ' 交叠盒 ' + f(h.s.x * 1000) + 'x' + f(h.s.y * 1000) + 'x' + f(h.s.z * 1000)));
      if (hits.length > 10) L.push('  …共 ' + hits.length + ' 件');
    };
    // 1) 夹爪部件（静止在末端放置台）
    measure(tool, 'FLOW_TOOL 静止原位', '目标 TOOL_POS');
    // 2) FLOW_BOX 三个落位
    for (const [k, x, y, z] of [['SRC 盒台第三格', -0.0802, 2.2408, -1.2356], ['BELT 传送带', 0.961, 2.0656, 0.760], ['FIX 固定台坑', 0.4165, 2.0245, 0.1233]]) {
      box.position.set(x, y, z); box.updateMatrixWorld(true);
      if (k.startsWith('SRC')) for (const n of ['补_盒台盒子_third_盒体', '补_盒台盒子_third_盒盖']) { const o = v.scene.getObjectByName(n); if (o) o.visible = false; }
      measure(box, 'FLOW_BOX @ ' + k);
      if (k.startsWith('SRC')) for (const n of ['补_盒台盒子_third_盒体', '补_盒台盒子_third_盒盖']) { const o = v.scene.getObjectByName(n); if (o) o.visible = true; }
    }
    box.visible = false;
    // 3) 盒台两只静止盒子
    for (const k of ['third', 'first']) {
      const o = v.scene.getObjectByName('补_盒台盒子_' + k + '_盒体');
      if (o) measure(o.parent === v.scene ? o : o, '盒台静止盒 ' + k);
    }
    return L.join('\n');
  }));
  await b.close(); server.close();
})();
