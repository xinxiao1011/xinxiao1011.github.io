/* 第 118 轮 · 落点验证 + 出图
 * 1) 加载自检（件数/标签/帧率/报错）
 * 2) 流程一：段 8（放入传送带）结束 → 盒子位姿、与摄像头的包围盒间隙
 * 3) 流程一：段 9（识别）→ 识别框位置
 * 4) 流程九：跑完 → 盒子是否停在 1.5135
 * 5) 出图：改前/改后同机位、盒子与摄像头隔离图
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9550;
const OUT = path.join(ROOT, '_checks/_s118');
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
    fs.mkdirSync(OUT, { recursive: true });
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_v118_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1200);

    // —— 1) 自检
    const st = await pg.evaluate(() => {
      const v = window.__twin;
      return {
        meshes: v.meshes ? v.meshes.length : null,
        labels: v.labels ? v.labels.length : null,
        fps: v.fps ? Math.round(v.fps) : null,
      };
    });
    console.log('自检', JSON.stringify(st));

    // —— 2) 流程一 跑到段 8 末
    const s1 = await pg.evaluate(async () => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const f = x => +x.toFixed(4);
      fa.trigger();                     // 从流程一开始
      const STEP = 1 / 60;
      let guard = 0;
      while (fa.active && guard++ < 6000) {
        fa.update(STEP);
        if (fa.stage !== 0) break;
        if (fa.seg >= 9) break;         // 段 8 完成、进入段 9（识别）
      }
      v.scene.updateMatrixWorld(true);
      const box = fa.box;
      const bb = new T.Box3().setFromObject(box);
      // 摄像头
      const cam = [];
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装67') cam.push(o); });
      const cb = new T.Box3(); cam.forEach(o => cb.expandByObject(o));
      const gap = (a, b) => {
        const dx = Math.max(0, b.min.x - a.max.x, a.min.x - b.max.x);
        const dy = Math.max(0, b.min.y - a.max.y, a.min.y - b.max.y);
        const dz = Math.max(0, b.min.z - a.max.z, a.min.z - b.max.z);
        return Math.hypot(dx, dy, dz);
      };
      return {
        seg: fa.seg, stage: fa.stage,
        boxPos: [f(box.position.x), f(box.position.y), f(box.position.z)],
        boxBB: [f(bb.min.x), f(bb.min.y), f(bb.min.z), f(bb.max.x), f(bb.max.y), f(bb.max.z)],
        camBB: [f(cb.min.x), f(cb.min.y), f(cb.min.z), f(cb.max.x), f(cb.max.y), f(cb.max.z)],
        gapCam: f(gap(bb, cb)),
        scan: fa.scanEdges ? [f(fa.scanEdges.position.x), f(fa.scanEdges.position.y), f(fa.scanEdges.position.z)] : null,
      };
    });
    console.log('流程一 段8末', JSON.stringify(s1));
    await pg.screenshot({ path: path.join(OUT, 'v_s1_drop.png') });

    // —— 3) 流程九 跑完看盒子终点
    const s9 = await pg.evaluate(async () => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const f = x => +x.toFixed(4);
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      // 盒子起点 → 跑完段 2（输送结束）
      let guard = 0;
      while (fa.active && guard++ < 2000) { fa.update(1 / 60); if (fa.seg >= 3) break; }
      v.scene.updateMatrixWorld(true);
      const b1 = [f(fa.box.position.x), f(fa.box.position.y), f(fa.box.position.z)];
      // 继续跑完
      guard = 0;
      while (fa.active && guard++ < 6000) { fa.update(1 / 60); if (!fa.active) break; }
      const b2 = [f(fa.box.position.x), f(fa.box.position.y), f(fa.box.position.z)];
      return { afterConvey: b1, afterFlow: b2, active: fa.active };
    });
    console.log('流程九', JSON.stringify(s9));

    // —— 4) 出图：盒子在方形区域 + 摄像头隔离
    const shot = async (name, cam, look, span) => {
      await pg.evaluate((c, l, s) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(c[0], c[1], c[2]);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        if (v.camera.isPerspectiveCamera) v.camera.fov = 30;
        v.camera.near = 0.02; v.camera.updateProjectionMatrix();
        v.controls && v.controls.target.set(l[0], l[1], l[2]);
        v.render && v.render();
      }, cam, look, span);
      await wait(260);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
    };
    // 复位到「盒子放在新落点」那一帧
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 6000) { fa.update(1 / 60); if (fa.seg >= 9) break; }
      v.render && v.render();
    });
    await shot('p1_drop_iso', [0.30, 2.66, 0.34], [0.92, 2.10, 1.26], 1.0);
    await shot('p1_drop_top', [0.92, 3.05, 1.10], [0.92, 2.02, 1.28], 0.9);
    await shot('p1_drop_side', [1.70, 2.35, 1.05], [0.92, 2.12, 1.28], 0.9);
    // 远景：看摄像头与盒子的相对位置
    await shot('p1_wide', [0.05, 2.95, -0.25], [0.80, 2.20, 1.10], 1.0);

    // 流程九 盒子在方形区域最里端（跑段 2 末）
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && g++ < 2000) { fa.update(1 / 60); if (fa.seg >= 3) break; }
      v.render && v.render();
    });
    await shot('p9_in_pocket', [0.55, 2.60, 1.05], [0.916, 2.03, 1.50], 0.75);
    await shot('p9_in_pocket_top', [0.916, 3.02, 1.34], [0.916, 2.02, 1.51], 0.62);

    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message, e.stack); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
