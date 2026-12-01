// 流程六几何（三）：加热台盘面是否有凸边、台面01 落点足迹是否干净、相关工装 bbox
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
  await new Promise(r => server.listen(9258, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9258/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => (n == null ? 'null' : +n.toFixed(5));
    const rc = new T.Raycaster();
    const downAll = (x, z, y0, skip) => {
      rc.set(new T.Vector3(x, y0, z), new T.Vector3(0, -1, 0));
      const h = rc.intersectObjects(v.scene.children, true)
        .filter(o => o.point.y < y0 - 1e-6)
        .filter(o => { let q = o.object, vis = true; while (q) { if (!q.visible) { vis = false; break; } q = q.parent; } return vis; })
        .filter(o => !/^(FLOW_|补_盒台盒子)/.test(o.object.name) && !skip.some(s2 => o.object.name.includes(s2)));
      return h.length ? h[0] : null;
    };
    const upAll = (x, z, y0) => {
      rc.set(new T.Vector3(x, y0, z), new T.Vector3(0, 1, 0));
      const h = rc.intersectObjects(v.scene.children, true).filter(o => {
        let q = o.object, vis = true; while (q) { if (!q.visible) { vis = false; break; } q = q.parent; } return vis;
      });
      return h.length ? h[0] : null;
    };
    const bb = n => {
      const o = v.root.getObjectByName(n); if (!o) return null;
      const b2 = new T.Box3().setFromObject(o);
      return `x ${f(b2.min.x)}~${f(b2.max.x)} y ${f(b2.min.y)}~${f(b2.max.y)} z ${f(b2.min.z)}~${f(b2.max.z)}`;
    };
    v.scene.updateMatrixWorld(true);

    /* ① 加热台盘面轮廓：从中心向 +x / +z 扫到 0.15 */
    const ht = v.root.getObjectByName('工作台_工装72');
    const hbb = new T.Box3().setFromObject(ht);
    const hx = (hbb.min.x + hbb.max.x) / 2, hz = (hbb.min.z + hbb.max.z) / 2;
    const scan = dir => {
      const out2 = [];
      for (let d = 0; d <= 0.145; d += 0.01) {
        const x = hx + (dir === 'x' ? d : 0), z = hz + (dir === 'z' ? d : 0);
        rc.set(new T.Vector3(x, hbb.max.y + 0.06, z), new T.Vector3(0, -1, 0));
        const h = rc.intersectObject(ht, true).filter(o => o.point.y < hbb.max.y + 0.05);
        out2.push(`${f(d, 3)}:${h.length ? f(h[0].point.y, 4) : 'null'}`);
      }
      return out2.join(' ');
    };
    L.push('盘面 +x 扫描 ' + scan('x'));
    L.push('盘面 +z 扫描 ' + scan('z'));

    /* ② 台面01 落点足迹（散热器 88.3 见方，中心 −0.528 / 0.75） */
    const cx = -0.52794, cz = 0.75, half = 0.0442;
    L.push('台面01 落点足迹（落地命中 / 上方首个遮挡）:');
    for (const [dx, dz] of [[0, 0], [-half, -half], [half, -half], [-half, half], [half, half]]) {
      const x = cx + dx, z = cz + dz;
      const g = downAll(x, z, 1.75, []);
      const u = upAll(x, z, 1.6555);
      L.push(`  (${f(x)}, ${f(z)}) 地=${g ? f(g.point.y) + ' ' + g.object.name : 'null'}  上方=${u ? f(u.point.y) + ' ' + u.object.name : 'null'}`);
    }

    /* ③ 相关工装 */
    for (const n of ['工作台_工装06', '工作台_工装01', '工作台_工装85', '工作台_工装72', '工作台_台面01']) {
      L.push(`${n}: ${bb(n) || '缺'}`);
    }

    /* ④ 盒子释放位的指尖间隙：盒口 2.12691，指尖 2.12891 */
    L.push('盒子：口沿 2.12691 / 内底 2.02193 / 内壁 ±0.0489（内宽 0.0978）');
    return L;
  });

  out.forEach(l => console.log(l));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
