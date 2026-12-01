// 夹爪几何探针：父子链 / J6 局部矩阵 / 合批范围 / 末端放置台台面
// node probe_grip3.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9193, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9193/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, r = v.root;
    const res = { parts: [], batches: [], j6: null, tool: null };
    const chain = o => { const a = []; let p = o; while (p && p !== r.parent) { a.push(p.name || '(anon)'); p = p.parent; } return a.join(' < '); };
    for (const n of ['补_夹爪_蓝色本体', '补_夹爪_指-1', '补_夹爪_指1', '补_夹爪_爪头-1', '补_夹爪_爪头1',
      '补_夹爪_法兰', '补_夹爪_导向块', '补_夹爪_过渡块', '补_夹爪_气管接头']) {
      const o = r.getObjectByName(n);
      if (!o) { res.parts.push({ n, miss: true }); continue; }
      const sm = o.geometry.boundingBox; if (!sm) o.geometry.computeBoundingBox();
      res.parts.push({ n, chain: chain(o), visible: o.visible, pos: o.position.toArray().map(x => +x.toFixed(3)), cast: o.castShadow });
    }
    const J6 = r.getObjectByName('RIG_J6');
    res.j6 = { pos: J6.getWorldPosition(new THREE.Vector3()).toArray().map(x => +x.toFixed(4)) };
    for (const bt of (v.batches || [])) {
      if (!/夹爪|不锈钢|蓝色/.test(bt.name)) continue;
      bt.geometry.computeBoundingBox();
      const bb = bt.geometry.boundingBox;
      res.batches.push({
        name: bt.name, parent: bt.parent && bt.parent.name, verts: bt.geometry.attributes.position.count,
        min: bb.min.toArray().map(x => +x.toFixed(3)), max: bb.max.toArray().map(x => +x.toFixed(3)),
      });
    }
    const t = r.getObjectByName('工作台_工装01');
    t.geometry.computeBoundingBox();
    const bb = t.geometry.boundingBox;
    const tr = o => { const q = new THREE.Box3().setFromObject(o); return [q.min.toArray().map(x => +x.toFixed(3)), q.max.toArray().map(x => +x.toFixed(3))]; };
    res.tool = { box: tr(t), geo: [bb.min.toArray(), bb.max.toArray()] };
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); server.close();
})();
