/* 第 116 轮 · 全站回归：件数/帧率/加载/报错 + 伸缩杆几何审计 + 流程九时序 + 复位 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9517;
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
  let b = null; const errs = [];
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_v116_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1280, height: 800 });
    pg.on('pageerror', e => errs.push('pageerror:' + e.message));
    pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console:' + m.text().slice(0, 140)); });
    const t0 = Date.now();
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    const loadMs = Date.now() - t0;
    await wait(1200);

    const base = await pg.evaluate(async () => {
      const T = window.__THREE, v = window.__twin, arm = v.unloadArm;
      const f = n => Math.round(n * 100) / 100;
      const loc = o => {   // 世界 → 机械手本地 mm
        const m = new T.Matrix4().copy(arm.group.matrixWorld).invert();
        const bb = new T.Box3().setFromObject(o).applyMatrix4(m);
        return { x: [f(bb.min.x), f(bb.max.x)], y: [f(bb.min.y), f(bb.max.y)], z: [f(bb.min.z), f(bb.max.z)] };
      };
      // 帧率
      let n = 0; const t = performance.now();
      await new Promise(res => { const tick = () => { n++; if (performance.now() - t < 1000) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
      const fps = Math.round(n * 1000 / (performance.now() - t));
      const rods = arm.rodCarrier.children.filter(c => /伸缩杆/.test(c.name));
      const plate = arm.group.children.find(c => /导杆板/.test(c.name));
      const topPlate = arm.group.children.find(c => /柱顶安装板/.test(c.name));
      const cover = arm.group.children.find(c => /滑台侧盖板/.test(c.name));
      return {
        meshes: v.meshes.length, fps, labels: v.labels ? v.labels.length : null,
        state: { ext: f(arm.endParts[0].position.x), cyl: f(-arm.lowerParts[0].position.y), jaw: f(Math.abs(arm.jawParts[0].m.position.z)), yaw: f(arm.group.rotation.y * 180 / Math.PI) },
        rodLocal: rods.map(loc), plateLocal: plate ? loc(plate) : null,
        topPlateLocal: topPlate ? loc(topPlate) : null, coverLocal: cover ? loc(cover) : null,
        hasExt: typeof arm.setExt === 'function', oldBlock: arm.group.children.some(c => /加长段/.test(c.name)),
      };
    });
    console.log('LOAD', loadMs + 'ms', 'meshes', base.meshes, 'fps', base.fps, 'labels', base.labels);
    console.log('IDLE', JSON.stringify(base.state), 'setExt', base.hasExt, '旧伸长块', base.oldBlock);
    console.log('杆本地mm', JSON.stringify(base.rodLocal));
    console.log('导杆板', JSON.stringify(base.plateLocal), '柱顶板', JSON.stringify(base.topPlateLocal), '侧盖板', JSON.stringify(base.coverLocal));

    // —— 流程九全跑：记录 ext 曲线 + 结束状态 ——
    await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0; });
    const trace = [];
    const t1 = Date.now();
    while (Date.now() - t1 < 20000) {
      const s = await pg.evaluate(() => {
        const fa = window.__twin.flowAction, arm = window.__twin.unloadArm;
        return { seg: fa.seg, e: +arm.endParts[0].position.x.toFixed(1), active: fa.active,
                 box: [+fa.box.position.x.toFixed(3), +fa.box.position.y.toFixed(3), +fa.box.position.z.toFixed(3)] };
      });
      trace.push(s);
      if (!s.active) break;
      await wait(120);
    }
    const extSeq = [...new Set(trace.map(t => t.e + '@' + t.seg))].join(' ');
    console.log('ext@seg', extSeq);
    console.log('末态', JSON.stringify(trace[trace.length - 1]));

    // —— 复位 ——
    const after = await pg.evaluate(() => {
      const fa = window.__twin.flowAction, arm = window.__twin.unloadArm;
      fa.reset();
      const f = n => Math.round(n * 100) / 100;
      return { ext: f(arm.endParts[0].position.x), cyl: f(-arm.lowerParts[0].position.y), jaw: f(Math.abs(arm.jawParts[0].m.position.z)), yaw: f(arm.group.rotation.y * 180 / Math.PI), box: [+fa.box.position.x.toFixed(3), +fa.box.position.z.toFixed(3)] };
    });
    console.log('RESET', JSON.stringify(after));

    // —— 拾取 ——
    const pick = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, arm = v.unloadArm;
      const bb = new T.Box3().setFromObject(arm.group.children.find(c => c.name.indexOf('悬臂横梁') === 0));
      v.scene.updateMatrixWorld(true);
      const p = bb.getCenter(new T.Vector3());
      v.camera.position.set(p.x + 0.2, p.y + 0.15, p.z + 0.35);
      v.camera.lookAt(p); v.camera.updateMatrixWorld();
      v.renderer.render(v.scene, v.camera);
      const rc = new T.Raycaster();
      rc.setFromCamera(new T.Vector2(0, 0), v.camera);
      const hit = rc.intersectObjects(v.meshes.filter(m => m.visible), false)[0];
      return hit ? hit.object.name : 'MISS';
    });
    console.log('PICK', pick);
    console.log('ERRORS', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
