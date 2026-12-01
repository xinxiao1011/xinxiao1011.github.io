/* 第 152 轮 · 侧栏抽屉探针：默认收起 / 单开 / 双开 / 动画中间帧 / 快捷键 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round152/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  const logs = [];
  pg.on('console', m => logs.push(m.type() + ': ' + m.text()));
  pg.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await sleep(2500);

  const metrics = () => pg.evaluate(() => {
    const r = el => { const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
    const st = document.getElementById('stage');
    const v = window.__twin;
    return {
      stage: r(st),
      canvas: [v.renderer.domElement.width, v.renderer.domElement.height],
      dockL: r(document.getElementById('dock-left')),
      dockR: r(document.getElementById('dock-right')),
      tabL: r(document.getElementById('rail-left')),
      tabR: r(document.getElementById('rail-right')),
      cls: document.getElementById('app').className,
      cam: { x: +v.camera.position.x.toFixed(2), y: +v.camera.position.y.toFixed(2), z: +v.camera.position.z.toFixed(2) },
    };
  });

  console.log('0 默认：', JSON.stringify(await metrics()));
  await pg.screenshot({ path: OUT + 'r0_default.png' });

  // 点左把手：拍动画中间帧
  await pg.click('#rail-left');
  await sleep(180);
  await pg.screenshot({ path: OUT + 'r1_left_mid.png' });
  await sleep(600);
  console.log('1 左开：', JSON.stringify(await metrics()));
  await pg.screenshot({ path: OUT + 'r2_left.png' });

  // 右把手
  await pg.click('#rail-right');
  await sleep(750);
  console.log('2 双开：', JSON.stringify(await metrics()));
  await pg.screenshot({ path: OUT + 'r3_both.png' });

  // 悬停态
  await pg.hover('#rail-right');
  await sleep(320);
  await pg.screenshot({ path: OUT + 'r4_hover.png', clip: { x: 1200, y: 300, width: 400, height: 320 } });

  // 再点回去
  await pg.click('#rail-left');
  await sleep(700);
  await pg.click('#rail-right');
  await sleep(750);
  console.log('3 收回：', JSON.stringify(await metrics()));
  await pg.screenshot({ path: OUT + 'r5_closed.png' });

  // 快捷键
  await pg.keyboard.press('BracketLeft');
  await sleep(750);
  console.log('4 快捷键[：', JSON.stringify(await metrics()));
  await pg.screenshot({ path: OUT + 'r6_key.png' });

  // 左栏内部可交互（搜索框在抽屉里仍能用）
  const search = await pg.evaluate(() => {
    const i = document.getElementById('tree-search');
    i.value = '工装';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    return { w: i.getBoundingClientRect().width, groups: document.querySelectorAll('#tree .group').length };
  });
  console.log('5 搜索：', JSON.stringify(search));
  await sleep(400);
  await pg.screenshot({ path: OUT + 'r7_search.png' });

  const perf = await pg.evaluate(() => {
    const v = window.__twin;
    return { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles, errs: window.__rails ? 'ok' : 'no-rails' };
  });
  console.log('perf:', JSON.stringify(perf));
  console.log('errors:', logs.filter(l => /PAGEERROR|error:/i.test(l)).length);
  fs.writeFileSync(OUT + 'console.txt', logs.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
