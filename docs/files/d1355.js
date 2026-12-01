const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const rows = [];
    v.root.updateMatrixWorld(true);
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const bb = new T.Box3().setFromObject(o);
      if (!isFinite(bb.min.x)) return;
      const s = bb.getSize(new T.Vector3());
      const c = bb.getCenter(new T.Vector3());
      if (s.x < 0.9 || s.y < 0.5) return;
      if (s.x > 12 || Math.abs(c.x) > 9 || Math.abs(c.z) > 9 || c.y > 6) return;   // 只看设备
      const m = o.material || {};
      rows.push({
        n: (o.name || '').slice(0, 40), mat: m.name || '(none)',
        col: m.color ? '#' + m.color.getHexString() : null,
        rough: m.roughness, metal: m.metalness, map: !!m.map,
        disp: !!m.displacementMap, nor: !!m.normalMap,
        size: [ +s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2) ],
        ctr: [ +c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2) ],
        tri: o.geometry && o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position.count / 3),
      });
    });
    rows.sort((a, b) => b.size[0] * b.size[2] - a.size[0] * a.size[2]);
    return rows.slice(0, 40);
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
