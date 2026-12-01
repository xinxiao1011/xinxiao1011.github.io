/* round119_verify.js —— 落点与净空实测
 *
 * 1) 页面是否正常加载（件数 / 标签 / JS 报错 / 帧率）
 * 2) 流程一：盒子放到带面时的实测位置；与摄像头（工装67）的包围盒间隙
 * 3) 盒子是否落在槽中线（左右余量对称）
 * 4) 流程九：盒子从 0.760 一路送到 1.5135
 * 5) 出两张对照图
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9561;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_v119_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1440, height: 900 });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    const t0 = Date.now();
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    const loadMs = Date.now() - t0;
    await wait(1200);

    const base = await pg.evaluate(() => {
      const v = window.__twin;
      return { meshes: v.meshes ? v.meshes.length : null, labels: v.labels ? v.labels.length : null };
    });

    /* ---- 流程一跑到「放入传送带」结束（i=7，段 8）---- */
    const r1 = await pg.evaluate(async () => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const step = (fa, dt) => fa.update(dt);
      fa.trigger(); fa.stage = 0; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      // 跑到段 8 末（放入传送带完成）
      let guard = 0;
      while (fa.active && fa.seg < 9 && guard++ < 20000) step(fa, 1 / 60);
      v.root.updateMatrixWorld(true);
      const bb = (o) => new T.Box3().setFromObject(o);
      const box = fa.box ? bb(fa.box) : null;
      let cam = null;
      v.scene.traverse(o => { if (o.name === '工作台_工装67' && o.geometry) { o.visible = true; const b2 = new T.Box3().setFromObject(o); cam = [b2.min.x, b2.min.y, b2.min.z, b2.max.x, b2.max.y, b2.max.z]; } });
      const gapX = cam ? +(box.min.x - cam[3]).toFixed(4) : null;
      return {
        seg: fa.seg,
        box: [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map(n => +n.toFixed(4)),
        boxCenter: [+((box.min.x + box.max.x) / 2).toFixed(4), +((box.min.z + box.max.z) / 2).toFixed(4)],
        cam,
        gapToCamX: gapX,
        slot: { x0: 0.856, x1: 0.976, cx: 0.916 },
        leftMargin: +(box.min.x - 0.856).toFixed(4),
        rightMargin: +(0.976 - box.max.x).toFixed(4),
      };
    });

    /* ---- 流程九：盒子从 from 送到 to ---- */
    const r9 = await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      const trace = [];
      let guard = 0;
      while (fa.active && fa.seg < 3 && guard++ < 20000) {
        fa.update(1 / 60);
        if (fa.box) trace.push(+fa.box.position.z.toFixed(4));
      }
      v.root.updateMatrixWorld(true);
      const z0 = trace[0], z1 = trace[trace.length - 1];
      return { startZ: z0, endZ: z1, travel: +(z1 - z0).toFixed(4), boxX: fa.box ? +fa.box.position.x.toFixed(4) : null, samples: trace.length };
    });

    /* ---- 帧率 ---- */
    const fps = await pg.evaluate(() => new Promise(res => {
      let n = 0; const t = performance.now();
      const tick = () => { n++; if (performance.now() - t < 1000) requestAnimationFrame(tick); else res(Math.round(n * 1000 / (performance.now() - t))); };
      requestAnimationFrame(tick);
    }));

    console.log(JSON.stringify({ loadMs, ...base, flow1: r1, flow9: r9, fps, errors: errs.length ? errs : 'none' }, null, 1));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
