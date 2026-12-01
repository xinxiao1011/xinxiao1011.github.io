/* 第 117 轮 · 定点归属判定：把「臂体上离某零件最近的若干顶点」做射线奇偶判定，确认真/假穿透
 * 用法：node inside_test.js 流程 段 时刻 零件名
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9535;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const A = process.argv.slice(2);
const STAGE = +A[0], SEG = +A[1], TT = +A[2], PART = A[3];
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_in_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    const out = await pg.evaluate((STAGE, SEG, TT, PART) => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = (x, n = 3) => +x.toFixed(n);
      const fa = v.flowAction;
      fa.trigger(); fa.stage = STAGE - 1;
      let g = 0;
      while (fa.active && fa.seg < SEG && g++ < 30000) fa.update(1 / 60);
      while (fa.active && fa.seg === SEG && fa.t < TT && g++ < 30000) fa.update(1 / 120);
      fa.paused = true;
      v.scene.updateMatrixWorld(true);
      L.push(`state seg=${fa.seg} t=${f(fa.t, 2)} el=${f(fa.elapsed, 2)}`);

      const target = v.scene.getObjectByName(PART);
      if (!target) return L.concat('找不到零件 ' + PART).join('\n');
      const tbb = new T.Box3().setFromObject(target);
      L.push(`${PART}: AABB[${f(tbb.min.x)},${f(tbb.min.y)},${f(tbb.min.z)}]~[${f(tbb.max.x)},${f(tbb.max.y)},${f(tbb.max.z)}]  verts=${target.geometry.attributes.position.count}`);

      // 臂体：所有顶点（抽稀），找离 target 最近的 12 个
      const j1 = v.root.getObjectByName('RIG_J1');
      const pts = [];
      const tmp = new T.Vector3();
      j1.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const pa = o.geometry.attributes.position, m = o.matrixWorld;
        const step = Math.max(1, Math.floor(pa.count / 4000));
        for (let i = 0; i < pa.count; i += step) {
          tmp.fromBufferAttribute(pa, i).applyMatrix4(m);
          const d = Math.hypot(
            Math.max(tbb.min.x - tmp.x, 0, tmp.x - tbb.max.x),
            Math.max(tbb.min.y - tmp.y, 0, tmp.y - tbb.max.y),
            Math.max(tbb.min.z - tmp.z, 0, tmp.z - tbb.max.z));
          pts.push({ d, x: tmp.x, y: tmp.y, z: tmp.z, n: o.name });
        }
      });
      pts.sort((a, b2) => a.d - b2.d);
      const near = pts.slice(0, 12);

      // 射线奇偶：+X 方向数穿越次数
      const rc = new T.Raycaster();
      rc.firstHitOnly = false;
      const dir = new T.Vector3(1, 0, 0);
      const test = (p) => {
        rc.set(new T.Vector3(p.x, p.y, p.z), dir);
        const hits = rc.intersectObject(target, true);
        return hits.length;
      };
      L.push('最近臂体点（到零件 AABB 的距离 / 射线穿越次数，奇数=在实体内部）:');
      for (const p of near) {
        const n = test(p);
        L.push(`   d=${f(p.d, 4)}  (${f(p.x)},${f(p.y)},${f(p.z)})  ${p.n}  crossings=${n}  ${n % 2 ? '★内部' : '外部'}`);
      }
      return L.join('\n');
    }, STAGE, SEG, TT, PART);
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
