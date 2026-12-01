/* 第 173 轮：流程九落盒到传送带二 —— 盒子底面 vs 带面实际高度 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1500);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const mm = x => +(x * 1000).toFixed(2);

    // 1) 找传送带二（工作台_台面09）及其它可能相关的实体
    const hits = [];
    v.scene.traverse(o => {
      if (!o.name) return;
      if (/台面09|传送带二|皮带|带面|台面0?9/.test(o.name)) hits.push(o);
    });
    const info = hits.map(o => {
      const bb = new T.Box3().setFromObject(o);
      return { name: o.name, type: o.type, visible: o.visible,
        x: [mm(bb.min.x), mm(bb.max.x)], y: [mm(bb.min.y), mm(bb.max.y)], z: [mm(bb.min.z), mm(bb.max.z)] };
    });

    // 2) 盒子 group 的子件几何（局部包围盒），算出真实盒底相对 group 原点
    const locals = [];
    fa.box.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      locals.push({ name: o.name, y: [mm(bb.min.y), mm(bb.max.y)], x: [mm(bb.min.x), mm(bb.max.x)], z: [mm(bb.min.z), mm(bb.max.z)] });
    });

    // 3) 跑到流程九段 10/11（落盒后），量盒子世界包围盒
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 10) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const bbBox = new T.Box3().setFromObject(fa.box);
    const boxState = { stage: fa.stage, seg: fa.seg, posY: mm(fa.box.position.y),
      y: [mm(bbBox.min.y), mm(bbBox.max.y)], x: [mm(bbBox.min.x), mm(bbBox.max.x)], z: [mm(bbBox.min.z), mm(bbBox.max.z)] };

    return { hits: info, boxLocals: locals, boxState, dropY: mm(fa.constructor ? 0 : 0), S9drop: (v.flowAction.constructor.name, null) };
  });
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync(OUT + 'probe.json', JSON.stringify(out, null, 1));
  await b.close();
})();
