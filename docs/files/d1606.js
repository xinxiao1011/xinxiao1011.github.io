// 打印 RIG_J1..J6 的世界位姿、父子关系与名下网格
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9176, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9176/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const L = [];
    const f = n => n.toFixed(4);
    for (let i = 1; i <= 6; i++) {
      const j = v.root.getObjectByName('RIG_J' + i);
      if (!j) { L.push('J' + i + ' MISSING'); continue; }
      j.updateWorldMatrix(true, false);
      const p = j.getWorldPosition(new j.position.constructor());
      const e = j.matrixWorld.elements;
      L.push(`J${i} parent=${j.parent.name || '(root)'} pos=(${f(p.x)},${f(p.y)},${f(p.z)}) localPos=(${f(j.position.x)},${f(j.position.y)},${f(j.position.z)}) rot=(${f(j.rotation.x)},${f(j.rotation.y)},${f(j.rotation.z)})`);
      L.push(`   axisX=(${f(e[0])},${f(e[1])},${f(e[2])}) axisY=(${f(e[4])},${f(e[5])},${f(e[6])}) axisZ=(${f(e[8])},${f(e[9])},${f(e[10])})`);
      const kids = [];
      j.children.forEach(c => {
        if (c.isMesh) {
          if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
          const bb = c.geometry.boundingBox.clone().applyMatrix4(c.matrixWorld);
          kids.push(`mesh ${c.name} [${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}]~[${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)}]`);
        } else {
          kids.push(`node ${c.name} (${c.children.length})`);
        }
      });
      L.push('   ' + kids.join('\n   '));
    }
    // 动画轨道
    (v.animations || []).forEach((c, ci) => {
      L.push(`CLIP#${ci} ${c.name} dur=${c.duration.toFixed(2)} tracks=${c.tracks.length}`);
      c.tracks.slice(0, 40).forEach(t => L.push('   ' + t.name + ' n=' + t.times.length + ' first=' + t.values.slice(0, 4).map(x => x.toFixed(3)).join(',')));
    });
    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/rig.txt'), out);
  console.log(out.slice(0, 6000));
  await b.close(); server.close();
})();
