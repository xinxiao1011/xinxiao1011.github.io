/* 红外线传感器装配结果：截图 + 干涉核对 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 920 });
  const logs = [];
  pg.on('console', m => { const t = m.text(); if (/Twin|IR|error|Error/.test(t)) logs.push(t); });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const info = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => n.toFixed(4);
    const bbOf = o => new THREE.Box3().setFromObject(o);
    if (!v.irSensors) return ['irSensors 缺失'];
    for (const s of v.irSensors) {
      const bb = bbOf(s.group);
      L.push(s.cyl + '  bb x ' + f(bb.min.x) + '~' + f(bb.max.x) + '  y ' + f(bb.min.y) + '~' + f(bb.max.y) + '  z ' + f(bb.min.z) + '~' + f(bb.max.z));
    }
    // 与气缸 / 横梁的重叠量
    const bb32 = bbOf(v.root.getObjectByName('工作台_工装32'));
    const bb31 = bbOf(v.root.getObjectByName('工作台_工装31'));
    const bb33 = bbOf(v.root.getObjectByName('工作台_工装33'));
    const bb63 = bbOf(v.root.getObjectByName('工作台_工装63'));
    const pairs = [['气缸3', v.irSensors[2], bb32], ['气缸2', v.irSensors[1], bb31], ['气缸1', v.irSensors[0], bb33]];
    for (const [nm, s, cb] of pairs) {
      const sb = bbOf(s.group);
      const gapX = sb.min.x - cb.max.x;
      L.push(nm + '：传感器包络左缘 ' + f(sb.min.x) + '，气缸右缘 ' + f(cb.max.x) + '，x 间隙 ' + f(gapX) + ' m');
      // 夹块底面 vs 横梁顶面
      const clamp = s.meshes.blue; const cbb = bbOf(clamp);
      L.push('    夹块 x ' + f(cbb.min.x) + '~' + f(cbb.max.x) + '  y ' + f(cbb.min.y) + '~' + f(cbb.max.y) + '  z ' + f(cbb.min.z) + '~' + f(cbb.max.z) + '   (横梁顶 ' + f(bb63.max.y) + '，z ' + f(bb63.min.z) + '~' + f(bb63.max.z) + ')');
    }
    return L;
  });
  console.log(info.join('\n'));
  console.log('--- console ---');
  console.log(logs.slice(0, 12).join('\n'));

  const views = {
    top:   { pos: [-0.62, 2.75, 1.55], tgt: [-0.62, 2.03, 1.93], fov: 34 },
    iso:   { pos: [-0.42, 2.42, 1.28], tgt: [-0.66, 2.04, 1.94], fov: 36 },
    close: { pos: [-0.70, 2.22, 1.72], tgt: [-0.85, 2.05, 1.93], fov: 26 },
    end:   { pos: [-0.88, 2.16, 2.24], tgt: [-0.60, 2.05, 1.92], fov: 40 },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      v.controls.minDistance = 0.06;
      v.camera.fov = vw.fov; v.camera.updateProjectionMatrix();
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: '_ir_' + k + '.png' });
  }
  console.log('shots ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
