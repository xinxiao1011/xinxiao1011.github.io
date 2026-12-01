/* 找「立式滑台」里两根伸缩气缸的轴线位置（本地 mm），用于补画气缸杆 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 400));
  const out = await pg.evaluate(() => {
    const v = window.__twin, L = [];
    const g = v.scene.getObjectByName('下料机械手');
    const f = n => (+n).toFixed(1);
    g.traverse(o => {
      if (!o.isMesh || !/立式滑台|平行气爪|导轨座/.test(o.userData.cn || '')) return;
      const p = o.geometry.attributes.position;
      L.push('--- ' + o.userData.cn + ' 顶点 ' + p.count);
      // 取底部 12 mm 内的顶点，按 z 聚类
      let ymin = Infinity;
      for (let i = 0; i < p.count; i++) ymin = Math.min(ymin, p.getY(i));
      const zs = [];
      let xs = [];
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) < ymin + 12) { zs.push(p.getZ(i)); xs.push(p.getX(i)); }
      }
      zs.sort((a, b2) => a - b2);
      L.push('  ymin=' + f(ymin) + '  底部顶点 ' + zs.length + '  z 范围 ' + f(zs[0]) + '~' + f(zs[zs.length - 1]) + '  x ' + f(Math.min(...xs)) + '~' + f(Math.max(...xs)));
      // 简单直方图（z 每 5 mm 一档）
      const hist = new Map();
      zs.forEach(z => { const k = Math.round(z / 5) * 5; hist.set(k, (hist.get(k) || 0) + 1); });
      L.push('  z 直方图: ' + [...hist.entries()].sort((a, b2) => a[0] - b2[0]).map(([k, n]) => k + ':' + n).join(' '));
    });
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
