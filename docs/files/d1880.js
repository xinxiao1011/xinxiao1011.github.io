/* 第 172 轮：解 (yawPick, jawHold) —— 爪口中心正对盒心、夹持面刚好咬住盒两侧各 0.4 mm */
const puppeteer = require('puppeteer-core');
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
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 5) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const mm = x => x * 1000;
    const arm = v.unloadArm;
    arm.setCyl(0); arm.setExt(118.8);
    let body = null; fa.box.traverse(o => { if (o.isMesh && /盒体/.test(o.name) && !body) body = o; });
    const B = new T.Box3().setFromObject(body);
    const V = new T.Vector3();
    const faces = (yaw, p) => {
      arm.group.rotation.y = yaw * Math.PI / 180;
      arm.setJaw(p); arm.group.updateMatrixWorld(true);
      let f1 = -1e9, f2 = 1e9;
      for (const jp of arm.jawParts) {
        const m = jp.m; const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (jp.sign < 0) f1 = Math.max(f1, V.z); else f2 = Math.min(f2, V.z);
        }
      }
      return { f1: mm(f1), f2: mm(f2), span: mm(f2 - f1), c: mm((f1 + f2) / 2) };
    };
    // 一维求 yaw：让爪心 = 盒心（p 固定 4.15 只是标定用）
    const bc = mm((B.min.z + B.max.z) / 2);
    let lo = 88, hi = 96;
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      if (faces(mid, 4.15).c < bc) lo = mid; else hi = mid;
    }
    const yaw = (lo + hi) / 2;
    // 一维求 p：让 span = 盒宽 - 0.8（每侧咬 0.4）
    const target = mm(B.max.z - B.min.z) - 0.8;
    let pl = -6, ph = 12;
    for (let k = 0; k < 40; k++) {
      const mid = (pl + ph) / 2;
      if (faces(yaw, mid).span < target) pl = mid; else ph = mid;
    }
    const p = (pl + ph) / 2;
    const fin = faces(yaw, p);
    // 顺带记录：完全张开时两侧余量
    const open = faces(yaw, 10.88);
    // 锚点中心（held9 用它给盒子定位）
    arm.setJaw(p); arm.group.updateMatrixWorld(true);
    const bbA = new T.Box3().setFromObject(arm.meshes.pla);
    return { boxC: bc, boxW: mm(B.max.z - B.min.z), yaw: +yaw.toFixed(4), param: +p.toFixed(4),
      fin: { f1: +fin.f1.toFixed(2), f2: +fin.f2.toFixed(2), span: +fin.span.toFixed(2), c: +fin.c.toFixed(2) },
      open: { f1: +open.f1.toFixed(2), f2: +open.f2.toFixed(2), span: +open.span.toFixed(2) },
      clearOpen: { near: +(open.f1 - mm(B.min.z)).toFixed(2), far: +(mm(B.max.z) - open.f2).toFixed(2) },
      anchorC: +mm((bbA.min.z + bbA.max.z) / 2).toFixed(2) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
