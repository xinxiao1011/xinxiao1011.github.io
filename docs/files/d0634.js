// 最终交付图：盒台（初始 / 结束）+ 固定台（结束）+ 全景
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
  await new Promise(r => server.listen(9238, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1440, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9238/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
  });

  const shot = async (name, cx, cy, cz, dx, dy, dz) => {
    await pg.evaluate((cx, cy, cz, dx, dy, dz) => {
      const v = window.__twin;
      v.camera.position.set(cx + dx, cy + dy, cz + dz);
      v.controls.target.set(cx, cy, cz);
      v.controls.update();
    }, cx, cy, cz, dx, dy, dz);
    await new Promise(r => setTimeout(r, 400));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png'), clip: { x: 90, y: 40, width: 1120, height: 700 } });
  };

  await shot('f2_cells_init', 0.11, 2.19, -1.235, 0.02, 0.62, 0.86);
  await shot('f2_cells_init_high', 0.11, 2.19, -1.235, 0.55, 0.75, 0.55);

  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.trigger();
    let g = 0; while (fa.active && g++ < 40000) fa.update(1 / 120);
  });
  await new Promise(r => setTimeout(r, 400));

  await shot('f2_cells_end', 0.11, 2.19, -1.235, 0.02, 0.62, 0.86);
  await shot('f2_fix_end', 0.4165, 2.10, 0.1233, 0.30, 0.45, 0.55);
  await shot('f2_all_end', 0.45, 1.95, -0.45, 1.25, 0.95, 1.55);

  // 顺带核对：结束态下盒台三格 / 固定台坑的盒子数
  const r = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const rc = new THREE.Raycaster(), out = [];
    const probe = (nm, x, z) => {
      rc.set(new THREE.Vector3(x, 3.2, z), new THREE.Vector3(0, -1, 0));
      const hs = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh && h.object.visible && h.point.y > 1.9);
      out.push(nm + ' : ' + (hs.length ? hs[0].object.name + '@' + hs[0].point.y.toFixed(4) : '(空)'));
    };
    probe('盒台·第一格', 0.3004, -1.2356);
    probe('盒台·第二格', 0.1107, -1.2356);
    probe('盒台·第三格', -0.0802, -1.2356);
    probe('固定台·坑', 0.4165, 0.1233);
    return out;
  });
  console.log(r.join('\n'));

  await b.close(); server.close();
})();
