const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const o = v.root.getObjectByName('IRB_J6_FLANGE');
    v.select(o);
    const card = document.getElementById('card-info');
    return { cn: o && o.userData.cn, name: o && o.name,
      cardShown: card && card.classList.contains('show') || (card && getComputedStyle(card).display !== 'none'),
      cardText: card && card.innerText.replace(/\s+/g, ' ').slice(0, 90),
      labels: v.labels.map(L => L.spec.text) };
  });
  console.log(JSON.stringify(out, null, 1));
  await pg.screenshot({ path: 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/pick_flange.png' });
  await b.close();
})();
