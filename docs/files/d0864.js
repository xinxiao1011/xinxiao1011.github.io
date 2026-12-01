const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  pg.on('console', m => { if (m.type() === 'error') errs.push('c:' + m.text().slice(0, 160)); });
  await pg.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2600));
  const ok = await pg.evaluate(() => ({ panel: !!document.getElementById('vision-panel'), api: typeof window.__vision }) );
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.__raw = fa.update.bind(fa); fa.__frozen = false;
    fa.update = (dt) => { if (!fa.__frozen) fa.__raw(dt); };
    fa.trigger();
    for (let i = 0; i < 40000; i++) { const st = fa.state(); if (st.stage === 0 && st.seg === 9 && st.local > 0.6) break; fa.__raw(1 / 60); }
    fa.__frozen = true; window.__vision.update(0.016);
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: 'tools/qa/_scratch/round141/f141_live_server.png' });
  console.log(JSON.stringify({ ok, errs }));
  await b.close();
})();
