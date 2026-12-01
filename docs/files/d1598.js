const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9252, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9252/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, fa = v.flowAction;
    const L = []; const bb = new THREE.Box3();
    const rep = (tag) => {
      bb.setFromObject(fa.box);
      L.push(`${tag}: FLOW_BOX visible=${fa.box.visible} y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}] x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}] z[${bb.min.z.toFixed(4)},${bb.max.z.toFixed(4)}]`);
    };
    rep('初始');
    fa.trigger(); let g = 0; while (fa.active && g++ < 60000) fa.update(1 / 200);
    rep('跑完');
    fa.reset();
    rep('复位');
    // 复位后各格是否只有一只
    const rc = new THREE.Raycaster();
    for (const c of [{ k: '第一格', x: 0.3004 }, { k: '第二格', x: 0.1107 }, { k: '第三格', x: -0.0802 }]) {
      rc.set(new THREE.Vector3(c.x, 2.40, -1.2356), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(v.scene, true).filter(o => {
        if (!o.object.isMesh) return false;
        let q = o.object, vis = true;
        while (q) { if (!q.visible) { vis = false; break; } q = q.parent; }
        return vis && o.point.y > 2.00;
      })[0];
      L.push(`  ${c.k} 最高面 y=${h ? h.point.y.toFixed(4) : '--'}  (${h ? (h.object.name || h.object.parent.name) : ''})`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
