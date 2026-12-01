/* 第 153 轮 · 成品桥 1/2/3 定位探查
   目标：确认三个「成品桥」节点的真实名称、父链、几何尺寸、世界包围盒与当前材质 */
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
  await new Promise(r => setTimeout(r, 2500));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const bb = o => {
      const b = new T.Box3().setFromObject(o);
      const s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      return {
        min: b.min.toArray().map(n => +n.toFixed(4)),
        max: b.max.toArray().map(n => +n.toFixed(4)),
        size: s.toArray().map(n => +n.toFixed(4)),
        center: c.toArray().map(n => +n.toFixed(4)),
      };
    };
    const res = { hits: [], allNames: [], counts: {} };

    const all = [];
    v.scene.traverse(o => all.push(o));
    res.counts.total = all.length;
    res.counts.mesh = all.filter(o => o.isMesh).length;

    // 名字里带「桥」的所有节点
    for (const o of all) {
      const n = o.name || '';
      if (n.includes('桥')) {
        const mats = [];
        o.traverse(x => {
          if (!x.isMesh) return;
          const ms = Array.isArray(x.material) ? x.material : [x.material];
          for (const m of ms) if (m) mats.push({
            mesh: x.name, mat: m.name, type: m.type,
            color: '#' + (m.color ? m.color.getHexString() : '-'),
            rough: m.roughness !== undefined ? +m.roughness.toFixed(2) : null,
            metal: m.metalness !== undefined ? +m.metalness.toFixed(2) : null,
            map: !!m.map, roughMap: !!m.roughnessMap, normalMap: !!m.normalMap,
          });
        });
        const par = [];
        let p = o.parent;
        while (p && par.length < 5) { par.push(p.name || p.type); p = p.parent; }
        res.hits.push({
          name: n, type: o.type, isMesh: !!o.isMesh,
          parentChain: par,
          bbox: bb(o),
          meshes: (() => { let k = 0; o.traverse(x => { if (x.isMesh) k++; }); return k; })(),
          mats,
        });
      }
    }

    // 顶层的组名，便于确认是否被合批/改名
    for (const c of v.scene.children) {
      if (c.name) res.allNames.push(c.name);
    }
    return res;
  });

  fs.writeFileSync(OUT + 'a_bridge.json', JSON.stringify(out, null, 1));
  console.log('total', out.counts.total, 'mesh', out.counts.mesh, 'hits', out.hits.length);
  for (const h of out.hits) {
    console.log('---', h.name, '|', h.type, '| meshes', h.meshes, '| parent', h.parentChain.join(' < '));
    console.log('   bbox', JSON.stringify(h.bbox));
    for (const m of h.mats.slice(0, 8)) console.log('   mat', JSON.stringify(m));
  }
  await b.close();
})();
