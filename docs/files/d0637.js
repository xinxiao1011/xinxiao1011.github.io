// 第 68 轮交付图：盒台三格（流程前/流程后）+ 固定台 + 全景，并输出盒子数值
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
  await new Promise(r => server.listen(9249, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/Twin|开挖/.test(t)) console.log('[console] ' + t); });
  await pg.goto('http://127.0.0.1:9249/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 32; v.camera.updateProjectionMatrix();
  });

  const shot = async (name, cx, cy, cz, dx, dy, dz, clip) => {
    await pg.evaluate((cx, cy, cz, dx, dy, dz) => {
      const v = window.__twin;
      v.camera.position.set(cx + dx, cy + dy, cz + dz);
      v.controls.target.set(cx, cy, cz);
      v.controls.update();
    }, cx, cy, cz, dx, dy, dz);
    await new Promise(r => setTimeout(r, 420));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png'), clip });
  };

  const dump = () => pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const L = [];
    const bb = new THREE.Box3();
    const add = (nm, o) => {
      if (!o || !o.visible) return;
      bb.setFromObject(o);
      L.push(`  ${nm.padEnd(22)} y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}]  x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}]`);
    };
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      let q = o, vis = true;
      while (q) { if (!q.visible) { vis = false; break; } q = q.parent; }
      if (!vis) return;
      if (/^补_盒台盒子_(first|second)_盒盖/.test(o.name)) add(o.name, o);
    });
    add('FLOW_BOX', v.flowAction.box);
    return L.join('\n');
  });

  const CELL_CLIP = { x: 240, y: 130, width: 780, height: 560 };
  console.log('\n=== 流程未启动 ===');
  console.log(await dump());
  await shot('h68_cells_before', 0.11, 2.22, -1.235, -0.16, 0.52, 0.72, CELL_CLIP);

  const st = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.reset();
    fa.trigger();
    let g = 0; while (fa.active && g++ < 60000) fa.update(1 / 200);
    return 'active=' + fa.active + ' cycles=' + fa.cycleCount;
  });
  console.log('\n流程跑完：' + st);
  await new Promise(r => setTimeout(r, 500));

  console.log('\n=== 流程结束后 ===');
  console.log(await dump());
  await shot('h68_cells_after', 0.11, 2.22, -1.235, -0.16, 0.52, 0.72, CELL_CLIP);
  await shot('h68_fix_after', 0.4165, 2.09, 0.1233, 0.05, 0.46, 0.62, CELL_CLIP);
  await shot('h68_wide_after', 0.42, 1.95, -0.45, 1.30, 0.98, 1.55, { x: 90, y: 40, width: 1120, height: 700 });

  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
