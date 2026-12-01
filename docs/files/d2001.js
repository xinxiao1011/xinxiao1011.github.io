/* 第 172 轮验收：流程九 段 3~6 逐帧检查「末端所有零件」是否插进盒体，以及 held9 交接是否跳变 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/';
fs.mkdirSync(OUT, { recursive: true });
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
    const V = new T.Vector3();
    const parts = arm.endParts.filter(m => m.isMesh && m.geometry && m.name);
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0, prevBox = null, jumpMax = 0, jumpAt = '', worst = [], frames = 0;
    let lastStage = -1;
    // 先跑到流程八结束（stage 8 起点）
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8) break; }
    const rows = [];
    while (n < 70000) {
      orig(0.0333); n++;
      if (fa.stage !== 8) break;
      if (fa.seg < 3 || fa.seg > 7) { if (fa.seg > 7) break; prevBox = fa.box.position.clone(); continue; }
      frames++;
      v.scene.updateMatrixWorld(true);
      const B = new T.Box3().setFromObject(body);
      const bp = fa.box.position.clone();
      if (prevBox) { const d = bp.distanceTo(prevBox); if (d > jumpMax) { jumpMax = d; jumpAt = `seg${fa.seg} local=${fa.local?.toFixed(2) ?? '?'}`; } }
      prevBox = bp;
      // 盒子在 held9 之前转角为 0，AABB 才是盒面
      if (fa.box.rotation.y === 0) {
        for (const m of parts) {
          const pos = m.geometry.attributes.position;
          let inside = 0, maxD = 0;
          for (let i = 0; i < pos.count; i += 1) {
            V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            const a = V.x - B.min.x, b2 = B.max.x - V.x, c = V.z - B.min.z, d2 = B.max.z - V.z, e2 = V.y - B.min.y, f2 = B.max.y - V.y;
            if (a > 0 && b2 > 0 && c > 0 && d2 > 0 && e2 > 0 && f2 > 0) { inside++; const d = Math.min(a, b2, c, d2); if (d > maxD) maxD = d; }
          }
          if (inside) rows.push({ seg: fa.seg, part: m.name.replace('下料机械手 · ', ''), inside, depthMm: +(maxD * 1000).toFixed(2) });
        }
      }
    }
    // 汇总：每个零件的最大穿模
    const agg = new Map();
    for (const r of rows) {
      const k = r.part; const o = agg.get(k) || { part: k, frames: 0, maxDepth: 0, maxInside: 0, segs: new Set() };
      o.frames++; o.maxDepth = Math.max(o.maxDepth, r.depthMm); o.maxInside = Math.max(o.maxInside, r.inside); o.segs.add(r.seg);
      agg.set(k, o);
    }
    return {
      frames, jumpMaxMm: +(jumpMax * 1000).toFixed(2), jumpAt,
      hits: [...agg.values()].map(o => ({ ...o, segs: [...o.segs].join(',') })),
      sample: rows.slice(0, 6),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync(OUT + 'verify.json', JSON.stringify(out, null, 1));
  await b.close();
})();
