// 跑完整条流程后，查盒台 / 固定台各有几只盒子，并拍全景 + 两处近景。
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

const dump = () => {
  const v = window.__twin, THREE = window.__THREE;
  const f = n => (+n).toFixed(4);
  const bb = new THREE.Box3(), c = new THREE.Vector3();
  const boxes = [];
  v.scene.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    let pp = o.parent, chainVis = true;
    while (pp) { if (!pp.visible) { chainVis = false; break; } pp = pp.parent; }
    if (!chainVis) return;
    bb.setFromObject(o);
    if (!isFinite(bb.min.y)) return;
    const h = bb.max.y - bb.min.y, w = bb.max.x - bb.min.x;
    // 只认「盒子尺寸」的块：宽 0.09~0.16、高 0.09~0.16
    if (w < 0.09 || w > 0.17 || h < 0.09 || h > 0.17) return;
    c.copy(bb.min).add(bb.max).multiplyScalar(0.5);
    boxes.push({ name: o.name || '?', x: +f(c.x), y0: +f(bb.min.y), y1: +f(bb.max.y), z: +f(c.z), h: +f(h) });
  });
  boxes.sort((a, b) => b.y0 - a.y0);
  return boxes;
};

(async () => {
  await new Promise(r => server.listen(9233, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1440, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9233/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const prep = async () => pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false); v.toggleLabels(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
  });

  const shot = async (name, cx, cy, cz, dx, dy, dz) => {
    await pg.evaluate((cx, cy, cz, dx, dy, dz) => {
      const v = window.__twin;
      v.camera.position.set(cx + dx, cy + dy, cz + dz);
      v.controls.target.set(cx, cy, cz);
      v.controls.update();
    }, cx, cy, cz, dx, dy, dz);
    await new Promise(r => setTimeout(r, 350));
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + name + '.png') });
  };

  await prep();
  console.log('--- 初始 ---');
  console.log((await pg.evaluate(dump)).map(o => `  ${o.name.padEnd(28)} c=(${o.x},${o.z}) y[${o.y0},${o.y1}] h=${o.h}`).join('\n'));
  await shot('st_0_init_cells', 0.11, 2.20, -1.235, 0.30, 0.42, 0.62);

  // 跑到结束
  const st = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.trigger();
    let g = 0;
    while (fa.active && g++ < 40000) fa.update(1 / 120);
    return { seg: fa.seg, active: fa.active, boxY: +fa.box.position.y.toFixed(4), boxVis: fa.box.visible };
  });
  console.log('\n--- 流程结束 ---', JSON.stringify(st));
  await new Promise(r => setTimeout(r, 300));
  console.log((await pg.evaluate(dump)).map(o => `  ${o.name.padEnd(28)} c=(${o.x},${o.z}) y[${o.y0},${o.y1}] h=${o.h}`).join('\n'));

  await shot('st_1_end_cells', 0.11, 2.20, -1.235, 0.30, 0.42, 0.62);
  await shot('st_2_end_fix', 0.4165, 2.10, 0.1233, 0.45, 0.40, 0.60);
  await shot('st_3_end_all', 0.5, 2.2, -0.4, 1.6, 1.1, 1.9);

  // 复位后
  await pg.evaluate(() => window.__twin.flowAction.reset());
  await new Promise(r => setTimeout(r, 300));
  console.log('\n--- 复位 ---');
  console.log((await pg.evaluate(dump)).map(o => `  ${o.name.padEnd(28)} c=(${o.x},${o.z}) y[${o.y0},${o.y1}] h=${o.h}`).join('\n'));

  await b.close(); server.close();
})();
