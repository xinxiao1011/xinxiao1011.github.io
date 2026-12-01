const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2500));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    v.root.updateMatrixWorld(true);
    const rows = [];
    let nMat = 0, nBatchMat = 0;
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const mn = (o.material && o.material.name) || '';
      if (mn === '新_柜体深灰') nMat++;
      if (mn === '新_柜体深灰' && o.name.startsWith('BATCH_')) nBatchMat++;
      if (mn !== '新_柜体深灰' || o.name.startsWith('BATCH_')) return;
      const bb = new T.Box3().setFromObject(o);
      const s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
      rows.push({ n: o.name, vis: o.visible,
        size: [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)],
        ctr: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
        tri: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
        uv: !!o.geometry.attributes.uv, vc: !!o.geometry.attributes.color });
    });
    rows.sort((a, b) => (b.size[0]*b.size[2]) - (a.size[0]*a.size[2]));
    rows.sort((a,b)=> a.ctr[2]-b.ctr[2] || a.ctr[1]-b.ctr[1]);
    const compact = rows.map(r => `${r.n} | ${r.size.join(' x ')} | c=${r.ctr.join(',')} | tri=${Math.round(r.tri)}`);
    return { nMat, nBatchMat, total: rows.length, compact };
  });
  console.log('MAT', out.nMat, 'BATCH', out.nBatchMat, 'N', out.total);
  for (const l of out.compact) console.log(l);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
