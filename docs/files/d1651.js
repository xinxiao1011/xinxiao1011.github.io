/* 流程十 成品桥1 末端视角截图 */
const puppeteer = require('puppeteer-core');
(async () => {
  const tag = process.argv[2] || 'a';
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 900));
  const views = {
    // 沿槽从末端往桥口看（接近用户截图）
    end:  { pos: [-0.40, 2.30, 2.98], tgt: [-0.40, 1.99, 2.44] },
    // 斜俯视
    obl:  { pos: [-0.72, 2.55, 2.95], tgt: [-0.40, 1.97, 2.50] },
    // 俯视
    top:  { pos: [-0.40, 2.85, 2.52], tgt: [-0.40, 1.95, 2.52] },
    // 侧视（看坡度）
    side: { pos: [-0.85, 2.02, 2.52], tgt: [-0.40, 1.97, 2.52] },
  };
  for (const [k, vw] of Object.entries(views)) {
    await pg.evaluate((vw) => {
      const v = window.__twin, THREE = window.__THREE;
      v.setAnimationPlaying(false);
      const tgt = new THREE.Vector3(...vw.tgt);
      v.camera.position.set(...vw.pos);
      v.controls.target.copy(tgt); v.camera.lookAt(tgt); v.controls.update();
    }, vw);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: '_s10_' + tag + '_' + k + '.png' });
  }
  console.log('ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
