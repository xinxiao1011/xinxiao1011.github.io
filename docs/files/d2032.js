/* 第 172 轮：流程九全程（段 0~11）逐帧把末端零件顶点换到盒子局部坐标，查穿模（含转角） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/';
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1200);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const arm = v.unloadArm;
    let body = null; fa.box.traverse(o => { if (o.isMesh && /盒体/.test(o.name) && !body) body = o; });
    body.geometry.computeBoundingBox();
    const bl = body.geometry.boundingBox;                 // 盒体本体局部盒
    const parts = arm.endParts.filter(m => m.isMesh && m.geometry && m.name);
    const V = new T.Vector3(), inv = new T.Matrix4(), M = new T.Matrix4();
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8) break; }
    const agg = new Map(); let frames = 0;
    while (n < 70000) {
      orig(0.0333); n++;
      if (fa.stage !== 8) break;
      frames++;
      v.scene.updateMatrixWorld(true);
      inv.copy(fa.box.matrixWorld).invert();
      for (const m of parts) {
        M.multiplyMatrices(inv, m.matrixWorld);
        const pos = m.geometry.attributes.position;
        let inside = 0, maxD = 0;
        for (let i = 0; i < pos.count; i++) {
          V.fromBufferAttribute(pos, i).applyMatrix4(M);
          const a = V.x - bl.min.x, b2 = bl.max.x - V.x, c = V.z - bl.min.z, d2 = bl.max.z - V.z, e2 = V.y - bl.min.y, f2 = bl.max.y - V.y;
          if (a > 0 && b2 > 0 && c > 0 && d2 > 0 && e2 > 0 && f2 > 0) { inside++; const d = Math.min(a, b2, c, d2); if (d > maxD) maxD = d; }
        }
        if (inside) {
          const k = m.name;
          const o = agg.get(k) || { part: k, frames: 0, maxDepthMm: 0, segs: new Set() };
          o.frames++; o.maxDepthMm = Math.max(o.maxDepthMm, +(maxD * 1000).toFixed(2)); o.segs.add(fa.seg);
          agg.set(k, o);
        }
      }
    }
    return { frames, hits: [...agg.values()].map(o => ({ ...o, segs: [...o.segs].join(',') })) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
