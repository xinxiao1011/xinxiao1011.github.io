/* 第 172 轮：夹取瞬间「白爪 vs 盒体」真实穿模量（世界 AABB，盒子转角 0 → AABB 就是盒面） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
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
    const MM = 0.00238555 * 1000;          // world → mm 的换算：真实毫米 = world/0.00238555
    const f = x => +(x / 0.00238555).toFixed(1);

    // 盒体本体（流程盒_盒体）世界 AABB
    let body = null;
    fa.box.traverse(o => { if (o.isMesh && /盒体/.test(o.name) && !body) body = o; });
    const B = new T.Box3().setFromObject(body);
    const V = new T.Vector3();
    const idx = new T.Matrix4();

    const rows = [];
    for (const jp of v.unloadArm.jawParts) {
      const m = jp.m; m.updateMatrixWorld(true);
      const pos = m.geometry.attributes.position;
      let inside = 0, maxD = 0, rowsX = [], rowsZ = [];
      for (let i = 0; i < pos.count; i++) {
        V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const dxmin = V.x - B.min.x, dxmax = B.max.x - V.x;
        const dzmin = V.z - B.min.z, dzmax = B.max.z - V.z;
        const dymin = V.y - B.min.y, dymax = B.max.y - V.y;
        if (dxmin > 0 && dxmax > 0 && dzmin > 0 && dzmax > 0 && dymin > 0 && dymax > 0) {
          inside++;
          const d = Math.min(dxmin, dxmax, dzmin, dzmax, dymin, dymax);
          if (d > maxD) maxD = d;
        }
      }
      rows.push({ name: m.name, sign: jp.sign, inside, maxDmm: +(maxD / 0.00238555).toFixed(2) });
    }
    // 盒子 AABB 尺寸 & 爪各轴范围
    const bbOf = o => { const bb = new T.Box3().setFromObject(o); return [f(bb.min.x), f(bb.max.x), f(bb.min.y), f(bb.max.y), f(bb.min.z), f(bb.max.z)]; };
    return {
      n, seg: fa.seg,
      boxBody: bbOf(body),
      boxAll: bbOf(fa.box),
      jaw: v.unloadArm.jawParts.map(jp => ({ sign: jp.sign, bb: bbOf(jp.m), posZ: jp.m.position.z, posY: jp.m.position.y })),
      pen: rows,
      jawParam: fa.jaw ?? null,
      armYawDeg: +(v.unloadArm.group.rotation.y * 180 / Math.PI).toFixed(2),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync(OUT + 'pen.json', JSON.stringify(out, null, 1));
  await b.close();
})();
