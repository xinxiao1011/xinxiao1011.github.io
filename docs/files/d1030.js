// 盒 / 盒盖 截面量测：盒盖是否带台阶、盒口内腔实际尺寸、下盖时的真实间隙
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9294, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:9294/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1000);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (x, n = 4) => (+x).toFixed(n);
    v.scene.updateMatrixWorld(true);

    // 盒盖 = boxLid（此刻还在盒里，local 坐标）。直接看它自身各高度带的水平外廓
    const lid = fa.boxLid;
    const box = fa.box;
    const sliceBB = (obj, y0, y1, tag) => {
      const bb = new T.Box3(); bb.makeEmpty();
      const tmp = new T.Box3();
      obj.updateMatrixWorld(true);
      obj.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry, p = g.attributes.position; if (!p) return;
        const m = new T.Matrix4().copy(o.matrixWorld);
        const vv = new T.Vector3();
        for (let i = 0; i < p.count; i += Math.max(1, Math.floor(p.count / 30000))) {
          vv.fromBufferAttribute(p, i).applyMatrix4(m);
          if (vv.y >= y0 && vv.y <= y1) { tmp.makeEmpty(); tmp.expandByPoint(vv); bb.union(tmp); }
        }
      });
      if (bb.isEmpty()) { L.push(`  ${tag}: 无顶点`); return; }
      L.push(`  ${tag}: x[${f(bb.min.x)},${f(bb.max.x)}] z[${f(bb.min.z)},${f(bb.max.z)}]  宽 ${((bb.max.x - bb.min.x) * 1000).toFixed(2)} × ${((bb.max.z - bb.min.z) * 1000).toFixed(2)} mm  中心 (${f((bb.min.x + bb.max.x) / 2)}, ${f((bb.min.z + bb.max.z) / 2)})`);
    };

    L.push('=== 盒盖各高度带外廓（原位置，局部于盒）===');
    const lb = new T.Box3().setFromObject(lid);
    L.push(`盒盖 bbox y ${f(lb.min.y)} ~ ${f(lb.max.y)}`);
    for (let k = 0; k < 4; k++) {
      const y0 = lb.min.y + (lb.max.y - lb.min.y) * k / 4;
      const y1 = lb.min.y + (lb.max.y - lb.min.y) * (k + 1) / 4;
      sliceBB(lid, y0 + 1e-5, y1 - 1e-5, `带${k + 1} y ${f(y0, 4)}~${f(y1, 4)}`);
    }

    L.push('');
    L.push('=== 盒体各高度带外廓 ===');
    const bb2 = new T.Box3().setFromObject(box);
    for (let k = 0; k < 4; k++) {
      const y0 = bb2.min.y + (bb2.max.y - bb2.min.y) * k / 4;
      const y1 = bb2.min.y + (bb2.max.y - bb2.min.y) * (k + 1) / 4;
      sliceBB(box, y0 + 1e-5, y1 - 1e-5, `带${k + 1} y ${f(y0, 4)}~${f(y1, 4)}`);
    }

    // 盒口内腔：在盒顶面下 5 mm 处，水平射线量四面内壁（盒中心向外打）
    L.push('');
    L.push('=== 盒口内腔（水平射线，从盒中心往外）===');
    const rc = new T.Raycaster();
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });
    const c = bb2.getCenter(new T.Vector3());
    const topY = bb2.max.y;
    for (const dy of [0.002, 0.006, 0.010, 0.014]) {
      const y = topY - dy;
      const hits = {};
      for (const [ax, dir] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
        const o = new T.Vector3(c.x, y, c.z);
        const d = new T.Vector3(ax === 'x' ? dir : 0, 0, ax === 'z' ? dir : 0);
        rc.set(o, d); rc.far = 0.10;
        const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.0005)[0];
        hits[ax + (dir > 0 ? '+' : '-')] = h ? h.distance : null;
      }
      L.push(`  y=${f(y, 4)} (顶下 ${(dy * 1000).toFixed(0)} mm)：x+ ${hits['x+'] ? (hits['x+'] * 1000).toFixed(2) : '-'}  x− ${hits['x-'] ? (hits['x-'] * 1000).toFixed(2) : '-'}  z+ ${hits['z+'] ? (hits['z+'] * 1000).toFixed(2) : '-'}  z− ${hits['z-'] ? (hits['z-'] * 1000).toFixed(2) : '-'}   （内宽 x ${hits['x+'] && hits['x-'] ? ((hits['x+'] + hits['x-']) * 1000).toFixed(2) : '?'} / z ${hits['z+'] && hits['z-'] ? ((hits['z+'] + hits['z-']) * 1000).toFixed(2) : '?'}）`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
