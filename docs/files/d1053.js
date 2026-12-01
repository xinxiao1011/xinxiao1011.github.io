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
  await new Promise(r => server.listen(9286, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9286/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    v.scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster();
    const firstFace = (x, z, y0) => {
      rc.set(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObject(v.scene, true).filter(o => o.object.isMesh)[0];
      return h ? h.point.y : null;
    };
    L.push('=== 吸盘上方 (-0.443,0.871) 附近第一面高度（mm），5mm 步长 ===');
    L.push('    x 从 -0.53 到 -0.36，z 从 0.80 到 0.95');
    let hdr = '        ';
    for (let i = 0; i <= 17; i++) hdr += String(Math.round((-0.53 + i * 0.01) * 1000)).padStart(5);
    L.push(hdr);
    for (let j = 0; j <= 15; j++) {
      const z = 0.80 + j * 0.01;
      let row = 'z=' + Math.round(z * 1000) + ' ';
      for (let i = 0; i <= 17; i++) {
        const x = -0.53 + i * 0.01;
        const y = firstFace(x, z, 2.6);
        row += (y == null ? '  -- ' : String(Math.round(y * 1000)).padStart(5));
      }
      L.push(row);
    }

    L.push('\n=== 芯片 工装75 周围：L 挡块/凸台高度（10mm 网格，第一面） ===');
    L.push('    x 从 -0.20 到 0.04，z 从 -2.14 到 -1.90');
    hdr = '        ';
    for (let i = 0; i <= 24; i++) hdr += String(Math.round((-0.20 + i * 0.01) * 1000)).padStart(5);
    L.push(hdr);
    for (let j = 0; j <= 24; j++) {
      const z = -2.14 + j * 0.01;
      let row = 'z=' + Math.round(z * 1000) + ' ';
      for (let i = 0; i <= 24; i++) {
        const x = -0.20 + i * 0.01;
        const y = firstFace(x, z, 3.0);
        row += (y == null ? '  -- ' : String(Math.round(y * 1000)).padStart(5));
      }
      L.push(row);
    }
    // 芯片台挡块清单（y>2.39 的件）
    L.push('\n=== 芯片台区域 y>2.39 的部件 ===');
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.min.y > 2.388 && bb.max.x > -0.25 && bb.max.x < 0.45 && bb.max.z > -2.3 && bb.max.z < -1.5) {
        L.push('  ' + o.name + ' y ' + bb.min.y.toFixed(4) + '~' + bb.max.y.toFixed(4) +
          ' x ' + bb.min.x.toFixed(3) + '~' + bb.max.x.toFixed(3) + ' z ' + bb.min.z.toFixed(3) + '~' + bb.max.z.toFixed(3) +
          ' v=' + o.visible);
      }
    });
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
