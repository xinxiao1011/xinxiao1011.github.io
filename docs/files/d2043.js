// 逐件单独渲染 + 拼接触表，用于一次性认出某个形状
// node walkparts.js out_prefix "cond" ...
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const PREFIX = process.argv[2] || '_checks/walk';
const CONDS = process.argv.slice(3);
const MIN = parseFloat(process.env.MIN || '0.09'), MAX = parseFloat(process.env.MAX || '0.55');
const SZ = 260;
(async () => {
  await new Promise(r => server.listen(9114, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 720, height: 720 });
  await pg.goto('http://127.0.0.1:9114/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const list = await pg.evaluate((CONDS, MIN, MAX) => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      const r = { n: o.name, mat: o.material && o.material.name,
        sx: mx[0]-mn[0], sy: mx[1]-mn[1], sz: mx[2]-mn[2],
        cx: (mn[0]+mx[0])/2, cy: (mn[1]+mx[1])/2, cz: (mn[2]+mx[2])/2, y0: mn[1] };
      const big = Math.max(r.sx, r.sy, r.sz);
      if (big < MIN || big > MAX || r.y0 < 0.60) return;
      if (/^(机械臂_|关节_|BATCH_|工件_|补_)/.test(r.n)) return;
      const ok = CONDS.every(c => {
        if (c.startsWith('mat=')) return String(r.mat).includes(c.slice(4));
        const m = c.match(/^(\w+)([<>=])([\d.\-]+)$/); if (!m) return true;
        const [, key, op, valS] = m, val = parseFloat(valS);
        const vv = r[key]; if (vv === undefined) return true;
        return op === '<' ? vv < val : op === '>' ? vv > val : Math.abs(vv - val) < 1e-6;
      });
      if (ok) out.push(r);
    });
    return out.sort((a, b) => a.n.localeCompare(b.n, 'zh'));
  }, CONDS, MIN, MAX);

  console.log('候选', list.length);
  fs.writeFileSync(PREFIX + '.txt', list.map(r => r.n).join('\n'));
  const rect = await pg.evaluate(() => { const r = window.__twin.renderer.domElement.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });

  let i = 0;
  for (const r of list) {
    await pg.evaluate((name, sz) => {
      const v = window.__twin;
      v.setAutoRotate(false); if (v.setPlaying) v.setPlaying(false);
      const tgt = v.root.getObjectByName(name);
      v.root.traverse(o => { if (o.isMesh) o.visible = (o === tgt); });
      const el = document.querySelector('.lb-layer'); if (el) el.style.display = 'none';
      const bb = tgt.geometry.boundingBox || (tgt.geometry.computeBoundingBox(), tgt.geometry.boundingBox);
      const e = tgt.matrixWorld.elements;
      const mid = [(bb.min.x+bb.max.x)/2, (bb.min.y+bb.max.y)/2, (bb.min.z+bb.max.z)/2];
      const C = [e[0]*mid[0]+e[4]*mid[1]+e[8]*mid[2]+e[12], e[1]*mid[0]+e[5]*mid[1]+e[9]*mid[2]+e[13], e[2]*mid[0]+e[6]*mid[1]+e[10]*mid[2]+e[14]];
      const size = bb.getSize(new (tgt.position.constructor)());
      const D = Math.max(size.x, size.y, size.z) * (v.normalizeScale || 1) * 2.0;
      const az = 28 * Math.PI/180, elv = 14 * Math.PI/180;
      v.camera.position.set(C[0] + D*Math.cos(elv)*Math.sin(az), C[1] + D*Math.sin(elv), C[2] + D*Math.cos(elv)*Math.cos(az));
      v.controls.target.set(C[0], C[1], C[2]);
      v.camera.updateProjectionMatrix(); v.controls.update();
    }, r.n);
    await new Promise(res => setTimeout(res, 120));
    const url = await pg.evaluate(() => { const v = window.__twin; v.renderer.render(v.scene, v.camera); return v.renderer.domElement.toDataURL('image/png'); });
    fs.writeFileSync(`${PREFIX}_${String(i).padStart(3, '0')}.png`, Buffer.from(url.split(',')[1], 'base64'));
    i++;
  }
  console.log('渲染完成', i);
  await b.close(); server.close();
})();
