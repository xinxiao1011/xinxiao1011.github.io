// 每个格位中心竖射线：列出全部命中面（含被遮挡层），区分 GLB 自带块与我方盒子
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
  await new Promise(r => server.listen(9245, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9245/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const f = n => n.toFixed(4);
    const rc = new THREE.Raycaster();
    const L = [];

    // 我方盒子显隐两种状态各测一遍
    const setOwn = (vis) => {
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        let q = o, own = false;
        while (q) { if (/^FLOW_|^补_盒台盒子/.test(q.name || '')) own = true; q = q.parent; }
        if (own) o.visible = vis;
      });
    };

    const scan = (tag) => {
      L.push(`\n===== ${tag} =====`);
      for (const c of [{ k: '第一格', x: 0.3004 }, { k: '第二格', x: 0.1107 }, { k: '第三格', x: -0.0802 }]) {
        rc.set(new THREE.Vector3(c.x, 2.60, -1.2356), new THREE.Vector3(0, -1, 0));
        const hits = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.point.y > 1.95);
        const rows = hits.map(h => {
          let q = h.object, nm = '';
          while (q) { if (q.name) { nm = q.name; break; } q = q.parent; }
          return `      y=${f(h.point.y)}  ${nm}`;
        });
        L.push(`  ${c.k} (x=${c.x})：${hits.length} 层`);
        L.push(...(rows.length ? rows : ['      （无）']));
      }
    };

    setOwn(false); scan('我方盒子隐藏（只看 GLB）');
    setOwn(true);  scan('我方盒子显示（当前界面状态）');
    return L.join('\n');
  });

  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
