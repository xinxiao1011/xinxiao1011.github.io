const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:8123/tools/qa/stl_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready, { timeout: 180000 });
  const d = await pg.evaluate(() => {
    const { cam, root, THREE } = window.__dbg;
    const nan = a => a.map((v, i) => Number.isNaN(v) ? i : -1).filter(i => i >= 0);
    const g0 = root.children[0].geometry;
    const pos = g0.attributes.position.array;
    let bad = 0; for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) bad++;
    const bs = g0.boundingSphere;
    return {
      nanProj: nan(cam.projectionMatrix.elements), nanMWI: nan(cam.matrixWorldInverse.elements), nanMW: nan(cam.matrixWorld.elements),
      proj5: cam.projectionMatrix.elements[5], top: cam.top, bottom: cam.bottom,
      badPos: bad, posLen: pos.length, bs: bs ? [bs.center.toArray(), bs.radius] : null,
      matWorld: root.children[0].matrixWorld.elements.slice(12, 15),
      childType: root.children[0].type, vis: root.children[0].visible,
      layersMask: root.children[0].layers.mask, camLayers: cam.layers.mask,
      name: root.children[0].name, matName: root.children[0].material.name,
      opacity: root.children[0].material.opacity, transparentBox: root.children[0].material.transparent,
    };
  });
  console.log(JSON.stringify(d, null, 1));
  await b.close();
})();
