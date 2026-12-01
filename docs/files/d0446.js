/* 第 172 轮：标定 —— 转角 → 爪心横向位置；爪口参数 → 夹持面跨度 */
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
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 5) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const mm = x => +(x * 1000).toFixed(2);
    const arm = v.unloadArm;
    let body = null; fa.box.traverse(o => { if (o.isMesh && /盒体/.test(o.name) && !body) body = o; });
    const B = new T.Box3().setFromObject(body);

    /* 夹持面 = 每片爪最靠盒心的那个 z（法兰唇口），用全部顶点取极值 */
    const clampFaces = () => {
      const V = new T.Vector3();
      const r = [];
      for (const jp of arm.jawParts) {
        const m = jp.m; m.updateMatrixWorld(true);
        const pos = m.geometry.attributes.position;
        let lo = 1e9, hi = -1e9;
        for (let i = 0; i < pos.count; i++) { V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); lo = Math.min(lo, V.z); hi = Math.max(hi, V.z); }
        r.push({ sign: jp.sign, lo, hi });
      }
      // 靠盒心的那面：sign<0 取 hi，sign>0 取 lo
      const f1 = r[0].hi, f2 = r[1].lo;
      return { f1: mm(f1), f2: mm(f2), span: mm(f2 - f1), center: mm((f1 + f2) / 2) };
    };
    const anchorCenter = () => {
      const bb = new T.Box3().setFromObject(arm.meshes.pla);
      return mm((bb.min.z + bb.max.z) / 2);
    };
    const gripBBB = (() => { const g = arm.group.children.find(o => /平行气爪本体/.test(o.name)); return g ? (() => { const bb = new T.Box3().setFromObject(g); return [mm(bb.min.z), mm(bb.max.z)]; })() : null; })();

    const yawRows = [];
    for (const yaw of [84, 86, 87.8, 89, 90.5, 91.5, 92.5, 93.3, 94.5, 96]) {
      arm.group.rotation.y = yaw * Math.PI / 180;
      arm.setJaw(4.15); arm.setCyl(0); arm.setExt(118.8);
      arm.group.updateMatrixWorld(true);
      const c = clampFaces();
      yawRows.push({ yaw, ...c, anchor: anchorCenter() });
    }
    // 回到 87.8 扫爪口参数
    arm.group.rotation.y = 87.8 * Math.PI / 180;
    const jawRows = [];
    for (const p of [-14, -12, -10.25, -9, -8, -6, -4, 0, 4.15, 10.88, 11.9]) {
      arm.setJaw(p); arm.group.updateMatrixWorld(true);
      const c = clampFaces();
      jawRows.push({ p, ...c, anchor: anchorCenter() });
    }
    return {
      box: { z: [mm(B.min.z), mm(B.max.z)], center: mm((B.min.z + B.max.z) / 2), width: mm(B.max.z - B.min.z) },
      gripBodyZ: gripBBB, yawRows, jawRows, anchorAt415: (() => { arm.setJaw(4.15); arm.group.updateMatrixWorld(true); return anchorCenter(); })(),
    };
  });
  console.log('BOX', JSON.stringify(out.box), ' 气爪本体z', JSON.stringify(out.gripBodyZ));
  console.log('\nyaw → 夹持面/爪心/锚点');
  for (const r of out.yawRows) console.log(`  yaw=${r.yaw}  f1=${r.f1} f2=${r.f2} span=${r.span} center=${r.center} anchor=${r.anchor}`);
  console.log('\nparam → 夹持面');
  for (const r of out.jawRows) console.log(`  p=${r.p}  f1=${r.f1} f2=${r.f2} span=${r.span} center=${r.center} anchor=${r.anchor}`);
  fs.writeFileSync(OUT + 'cal.json', JSON.stringify(out, null, 1));
  await b.close();
})();
