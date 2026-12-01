/* 第 153 轮 · 全量 mesh 清单（名称 / cn / 世界包围盒 / 材质），用于找「成品桥1~3」 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round153/';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 2000));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const arr = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const b = new T.Box3().setFromObject(o);
      if (!isFinite(b.min.x)) return;
      const s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      arr.push({
        name: o.name || '', cn: (o.userData && o.userData.cn) || '',
        size: [s.x, s.y, s.z].map(n => +n.toFixed(3)),
        center: [c.x, c.y, c.z].map(n => +n.toFixed(3)),
        mat: m ? m.name : '', color: m && m.color ? '#' + m.color.getHexString() : '',
        tris: o.geometry && o.geometry.index ? o.geometry.index.count / 3 : (o.geometry ? o.geometry.attributes.position.count / 3 : 0),
      });
    });
    return arr;
  });

  fs.writeFileSync(OUT + 'b_all_mesh.json', JSON.stringify(out, null, 0));
  const cnHits = out.filter(o => o.cn.includes('桥') || o.name.includes('桥'));
  console.log('mesh total', out.length, '| 桥 hits', cnHits.length);
  cnHits.forEach(o => console.log(JSON.stringify(o)));
  console.log('--- names sample ---');
  out.slice(0, 60).forEach(o => console.log(o.name, '|', o.cn, '|', o.size.join('x'), '|', o.center.join(',')));
  await b.close();
})();
