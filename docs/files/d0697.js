// 末端放置台（工作台_工装01）组成结构 + 夹爪区域逐块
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
  await new Promise(r => server.listen(9311, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9311/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const res = { named: [], batches: [], inRegion: [] };
    tw.scene.traverse(o => {
      if (/工装01/.test(o.name) || (o.userData && /工装01/.test(o.userData.cn || ''))) {
        const bb = o.isMesh ? new THREE.Box3().setFromObject(o) : null;
        res.named.push({ n: o.name, type: o.type, cn: o.userData.cn || '', kids: o.children.length, mesh: !!o.isMesh,
          bb: bb ? [bb.min.toArray().map(v => +v.toFixed(3)), bb.max.toArray().map(v => +v.toFixed(3))] : null });
      }
    });
    for (const bm of (tw.batches || [])) {
      const bb = bm.geometry ? new THREE.Box3().setFromObject(bm) : null;
      res.batches.push({ n: bm.name, mat: bm.material && bm.material.name, tris: bm.geometry && bm.geometry.index ? bm.geometry.index.count / 3 : 0,
        bb: bb ? [bb.min.toArray().map(v => +v.toFixed(3)), bb.max.toArray().map(v => +v.toFixed(3))] : null });
    }
    // 逐 mesh 在夹爪候选区域内的三角面数（含未合批的命名件）
    const box = new THREE.Box3(new THREE.Vector3(-0.36, 1.66, 0.78), new THREE.Vector3(-0.03, 2.09, 1.13));
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    tw.scene.traverse(m => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      if (m.userData.irbPart || m.userData.hmiPart) return;
      const g = m.geometry, pos = g.attributes.position, idx = g.index;
      const n = idx ? idx.count : pos.count;
      let cnt = 0, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
        c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        if (!box.containsPoint(ctr)) continue;
        cnt++;
        for (const p of [a, b2, c]) {
          const q = [p.x, p.y, p.z];
          for (let k = 0; k < 3; k++) { if (q[k] < mn[k]) mn[k] = q[k]; if (q[k] > mx[k]) mx[k] = q[k]; }
        }
      }
      if (cnt) res.inRegion.push({ n: m.name || '(未命名)', cn: m.userData.cn || '', cnt, mn: mn.map(v => +v.toFixed(3)), mx: mx.map(v => +v.toFixed(3)) });
    });
    res.inRegion.sort((x, y) => y.cnt - x.cnt);
    res.inRegion = res.inRegion.slice(0, 25);
    return res;
  });
  fs.writeFileSync(path.join(ROOT, '_checks/grip_struct.json'), JSON.stringify(out, null, 1));
  console.log('named:', JSON.stringify(out.named, null, 1));
  console.log('batches:', out.batches.map(b => b.n + ' tris=' + b.tris + ' ' + JSON.stringify(b.mat)).join('\n'));
  console.log('inRegion:');
  for (const r of out.inRegion) console.log(' ', r.n, '|', r.cn, '|', r.cnt, r.mn, r.mx);
  await b.close(); server.close();
})();
