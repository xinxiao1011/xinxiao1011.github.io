/* 第 153 轮 · 父级链 / 是否在 meshes / 是否被合批 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1280, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));

  const o = await pg.evaluate(() => {
    const v = window.__twin;
    const names = ['工作台_工装35', '工作台_工装36', '工作台_工装37'];
    const rows = names.map(n => {
      const m = v.scene.getObjectByName(n);
      if (!m) return { n, missing: true };
      const chain = [];
      let p = m;
      while (p) { chain.push(p.name || p.type); p = p.parent; }
      return {
        n, visible: m.visible,
        inMeshes: v.meshes.indexOf(m),
        chain,
        isDescOfRig: (() => { let p = m; while (p) { if (p === v.deviceRig) return true; p = p.parent; } return false; })(),
        rigName: v.deviceRig ? v.deviceRig.name : null,
      };
    });
    const batch = v.batches.map(b => b.name + ':' + b.geometry.attributes.position.count);
    return { rows, batch };
  });
  console.log(JSON.stringify(o, null, 1));
  await b.close();
})();
