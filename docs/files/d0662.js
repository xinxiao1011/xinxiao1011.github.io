// 跑流程到指定段并截图：node flow_shot.js OUT.png SEG
const puppeteer = require('puppeteer-core');
const OUT = process.argv[2], SEG = parseInt(process.argv[3] || '6');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const st = await pg.evaluate((SEG) => {
    const v = window.__twin, a = v.flowAction;
    a.trigger();
    let guard = 0;
    while (a.active && a.seg < SEG && guard < 4000) { a.update(1 / 60); guard++; }
    a.active = false;
    v.scene.updateMatrixWorld(true);
    return { seg: a.seg, grip: a.gripMounted, box: a.box.visible, boxPos: a.box.position.toArray().map(n => +n.toFixed(3)) };
  }, SEG);
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: OUT });
  console.log(JSON.stringify(st));
  await b.close();
})();
