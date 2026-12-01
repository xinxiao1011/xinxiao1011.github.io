/**
 * 第 130 轮验证：两套阀岛是否已从场景 / 部件表 / 拾取里消失。
 *   node tools/qa/verify_drop130.js
 * 产物：_scratch/round130/after_full.png（整画布）、after_cropA/B.png（两处特写）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round130');
const PORT = 9553;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const GONE = ['工装15', '工装22', '工装24', '工装25', '工装27',
  '工装09', '工装21', '工装23', '工装26', '工装28', '工装29', '工装30']
  .map(n => '工作台_' + n);

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  const logs = [];
  pg.on('console', m => logs.push(m.type() + ': ' + m.text()));
  pg.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await pg.setViewport({ width: 1600, height: 1200 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=${Date.now()}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const info = await pg.evaluate((GONE) => {
    const v = window.__twin;
    v.setAutoRotate(false);
    v.labelLayer.style.display = 'none';
    const present = [];
    for (const n of GONE) {
      if (v.scene.getObjectByName(n)) present.push(n);
      const still = v.meshes.find(m => m.name === n);
      if (still) present.push(n + '(仍在拾取表)');
    }
    const names = new Set(v.meshes.map(m => m.name));
    const r2 = v.renderer.domElement.getBoundingClientRect();
    return {
      dropped: v.droppedParts ? v.droppedParts.length : -1,
      droppedNames: v.droppedParts || [],
      stillPresent: present,
      meshCount: v.meshes.length,
      uniqueNames: names.size,
      rect: [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)],
    };
  }, GONE);

  console.log('droppedParts 数量:', info.dropped);
  console.log('本次新增移除:', info.droppedNames.filter(n => /工装(09|15|2[1-9]|30)$/.test(n)).join(' ') || '(无)');
  console.log('仍然存在:', info.stillPresent.length ? info.stillPresent.join(', ') : '无（全部已删）');
  console.log('拾取表网格数:', info.meshCount, ' 件名数:', info.uniqueNames);
  const bad = logs.filter(l => /待删部件不存在|pageerror|Error|error:/i.test(l) && !/GPU|WebGL|fallback|deprecat/i.test(l));
  console.log('异常日志:', bad.length ? bad.slice(0, 6) : '无');

  const [rx, ry, rw, rh] = info.rect;
  await pg.screenshot({ path: path.join(OUT, 'after_full.png'), clip: { x: rx, y: ry, width: rw, height: rh } });
  await b.close(); srv.close();
})();
