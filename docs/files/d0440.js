const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 300000, args: ['--enable-gpu','--use-angle=d3d11','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 800));
  const r = await pg.evaluate(() => {
    const v = window.__twin;
    return {
      total: v.meshes.length,
      brk: v.meshes.filter(m => /蓝色安装支架/.test(m.name)).map(m => m.name),
      irBlue: v.meshes.filter(m => /红外线传感器/.test(m.name)).map(m => m.name),
    };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
