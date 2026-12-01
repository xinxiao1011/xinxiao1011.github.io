// 验证：工作台_工装78 的「碰撞块」标签是否建立、落位是否合理（引导线长度）
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 960 });
  const logs = [];
  pg.on('console', m => logs.push('[' + m.type() + '] ' + m.text()));
  pg.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.waitForFunction(() => document.querySelectorAll('#label-layer .lb, .label-layer .lb').length > 0, { timeout: 20000 }).catch(() => { });
  await new Promise(r => setTimeout(r, 1500));

  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const all = [...document.querySelectorAll('.lb')];
    const el = all.find(e => e.textContent.includes('碰撞块'));
    if (!el) return { found: false, total: all.length, texts: all.map(e => e.textContent).slice(0, 46) };
    const stem = el.nextElementSibling, dot = stem && stem.nextElementSibling;
    const r = el.getBoundingClientRect();
    return {
      found: true, total: all.length,
      tag: el.dataset.tag || '-',
      text: el.textContent,
      display: el.style.display || '(default)',
      left: el.style.left, top: el.style.top,
      stemLen: stem ? stem.style.height : '-',
      dotPos: dot ? [dot.style.left, dot.style.top] : '-',
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      labels: (v.labels || []).length,
      missing: logs => null,
    };
  });
  console.log(JSON.stringify(info, null, 1));

  // 定位到该件近景，拍一张
  await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const o = v.root.getObjectByName('工作台_工装78');
    const bb = new THREE.Box3().setFromObject(o);
    const c = bb.getCenter(new THREE.Vector3());
    v.camera.position.set(c.x + 0.55, c.y + 0.55, c.z + 0.75);
    v.controls.target.copy(c);
    v.controls.update();
  });
  await new Promise(r => setTimeout(r, 1200));
  await pg.screenshot({ path: '_bumper_close.png' });
  const stat2 = await pg.evaluate(() => {
    const el = [...document.querySelectorAll('.lb')].find(e => e.textContent.includes('碰撞块'));
    if (!el) return 'label gone after move';
    const stem = el.nextElementSibling;
    return { left: el.style.left, top: el.style.top, stem: stem.style.height, display: el.style.display };
  });
  console.log('近景：', JSON.stringify(stat2));

  console.log('--- console ---');
  console.log(logs.filter(l => /标注|label|BUMPER|error/i.test(l)).slice(0, 12).join('\n') || '(无相关输出)');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
