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
  await new Promise(r => server.listen(9282, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9282/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    v.scene.updateMatrixWorld(true);
    const m45 = v.root.getObjectByName('工作台_工装45');
    const pos = m45.geometry.attributes.position, idx = m45.geometry.index;
    const M = m45.matrixWorld;
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    // 三角形质心 y 直方图
    const hist = {};
    const tris = [];
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i)); b2.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
      ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3).applyMatrix4(M);
      const k = (Math.round(ctr.y * 1000) / 1000).toFixed(3);
      hist[k] = (hist[k] || 0) + 1;
      tris.push({ y: ctr.y, x: ctr.x, z: ctr.z });
    }
    L.push('=== 工装45 三角形质心 y 直方图（前 20） ===');
    Object.entries(hist).sort((p, q) => +q[1] - +p[1]).slice(0, 20).forEach(([k, n]) => L.push('  y=' + k + '  n=' + n));
    // 只看顶面附近（y>2.0）的质心，按 5mm 网格聚成 ASCII 图（用最低 y 表示刻线）
    const X0 = 0.2344, X1 = 0.5974, Z0 = -0.2263, Z1 = 0.4704;
    const NX = 36, NZ = 40;
    const grid = Array.from({ length: NZ }, () => new Array(NX).fill(null));
    for (const t of tris) {
      if (t.y < 1.99) continue;
      const i = Math.min(NX - 1, Math.max(0, Math.floor((t.x - X0) / (X1 - X0) * NX)));
      const j = Math.min(NZ - 1, Math.max(0, Math.floor((t.z - Z0) / (Z1 - Z0) * NZ)));
      if (grid[j][i] == null || t.y < grid[j][i]) grid[j][i] = t.y;
    }
    L.push('\n=== 工装45 顶面最低质心图（. = <2.008 刻线，空格=无面，数字=2.010，H=2.058 凸台）===');
    L.push('     x: ' + X0.toFixed(3) + ' -> ' + X1.toFixed(3) + '  每列 ' + ((X1 - X0) / NX * 1000).toFixed(1) + 'mm');
    for (let j = 0; j < NZ; j++) {
      let row = '';
      for (let i = 0; i < NX; i++) {
        const y = grid[j][i];
        row += y == null ? ' ' : (y < 2.008 ? '.' : (y > 2.02 ? 'H' : '#'));
      }
      L.push('z=' + (Z0 + (j + 0.5) / NZ * (Z1 - Z0)).toFixed(3) + ' |' + row + '|');
    }
    // 精扫：沿 z 在几个 x 上找刻线（y 突降区间）
    L.push('\n=== 刻线扫（x 固定，z 0.4mm 步长，列出 y<2.0085 的 z 区间）===');
    const rc = new THREE.Raycaster();
    for (const x of [0.28, 0.35, 0.42, 0.50, 0.56]) {
      const dips = [];
      let cur = null;
      for (let z = Z0; z <= Z1; z += 0.0004) {
        rc.set(new THREE.Vector3(x, 2.2, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(m45, true).filter(o => o.object.isMesh)[0];
        const y = h ? h.point.y : null;
        if (y != null && y < 2.0085) {
          if (!cur) cur = { z0: z, z1: z, y };
          else { cur.z1 = z; cur.y = Math.min(cur.y, y); }
        } else if (cur) { dips.push(cur); cur = null; }
      }
      if (cur) dips.push(cur);
      L.push('x=' + x + ' → ' + dips.map(d => '[' + d.z0.toFixed(3) + '~' + d.z1.toFixed(3) + ' y=' + (d.y * 1000).toFixed(1) + ']').join(' '));
    }
    L.push('\n=== 刻线扫（z 固定，x 0.4mm 步长） ===');
    for (const z of [-0.18, -0.10, -0.02, 0.06, 0.14, 0.22, 0.30, 0.38, 0.44]) {
      const dips = [];
      let cur = null;
      for (let x = X0; x <= X1; x += 0.0004) {
        rc.set(new THREE.Vector3(x, 2.2, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObject(m45, true).filter(o => o.object.isMesh)[0];
        const y = h ? h.point.y : null;
        if (y != null && y < 2.0085) {
          if (!cur) cur = { x0: x, x1: x, y };
          else { cur.x1 = x; cur.y = Math.min(cur.y, y); }
        } else if (cur) { dips.push(cur); cur = null; }
      }
      if (cur) dips.push(cur);
      L.push('z=' + z + ' → ' + dips.map(d => '[' + d.x0.toFixed(3) + '~' + d.x1.toFixed(3) + ' y=' + (d.y * 1000).toFixed(1) + ']').join(' '));
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
