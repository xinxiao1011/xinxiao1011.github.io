const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const src = v.root.getObjectByName('工作台_工装149');
    const f = (m) => m && ({ type: m.type, color: m.color && m.color.getHexString(),
      opacity: m.opacity, transparent: m.transparent, visible: m.visible, side: m.side,
      depthWrite: m.depthWrite, depthTest: m.depthTest, metalness: m.metalness, roughness: m.roughness,
      emissive: m.emissive && m.emissive.getHexString(), envMapIntensity: m.envMapIntensity });
    return {
      srcVisible: src && src.visible, srcParent: src && src.parent && src.parent.name,
      srcMat: f(src && src.material),
      myMats: (v.cassetteBox || []).map(m => ({ n: m.name, visible: m.visible, matVisible: m.material.visible,
        renderOrder: m.renderOrder, frustumCulled: m.frustumCulled, mat: f(m.material) })),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
