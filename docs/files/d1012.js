// 探针：把 工装16 / 工装11 的顶点云投影成 ASCII 占位图，直读三维形状
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9329, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9329/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const pick = n => { let r = null; v.scene.traverse(o => { if (o.name === n) r = o; }); return r; };
    const W = 54, H = 26;

    const ascii = (P, axes, flipY) => {
      const [ax, ay] = axes;                          // 两个索引：0=x 1=y 2=z
      const xs = P.map(p => p[ax]), ys = P.map(p => p[ay]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      const y0 = Math.min(...ys), y1 = Math.max(...ys);
      const g = Array.from({ length: H }, () => new Array(W).fill('.'));
      for (const p of P) {
        const u = Math.floor((p[ax] - x0) / (x1 - x0) * (W - 1));
        let w = Math.floor((p[ay] - y0) / (y1 - y0) * (H - 1));
        if (flipY) w = H - 1 - w;
        if (g[w] && g[w][u] !== undefined) g[w][u] = '#';
      }
      const head = `  范围 ${ax === 0 ? 'x' : ax === 1 ? 'y' : 'z'} ${Math.round(x0 * 1000)}~${Math.round(x1 * 1000)}  |  ${ay === 0 ? 'x' : ay === 1 ? 'y' : 'z'} ${Math.round(y0 * 1000)}~${Math.round(y1 * 1000)}`;
      return head + '\n' + g.map((r, i) => String(i).padStart(2) + ' ' + r.join('')).join('\n');
    };

    const res = {};
    for (const nm of ['工作台_工装16', '工作台_工装11']) {
      const m = pick(nm); if (!m) { res[nm] = 'not found'; continue; }
      const g = m.geometry, pos = g.attributes.position, tmp = new TH.Vector3();
      const P = [];
      for (let i = 0; i < pos.count; i++) { tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); P.push([tmp.x, tmp.y, tmp.z]); }
      res[nm] = {
        n: P.length,
        front: ascii(P, [0, 1], true),   // 沿 -z 看：x 横、y 竖
        side: ascii(P, [2, 1], true),    // 沿 +x 看：z 横、y 竖
        top: ascii(P, [0, 2], false),    // 俯视：x 横、z 竖
      };
    }
    return res;
  });

  for (const k in out) {
    console.log('\n############ ' + k + '  顶点 ' + out[k].n + ' ############');
    console.log('\n--- 正视 (-z)：x 横 / y 竖 ---\n' + out[k].front);
    console.log('\n--- 侧视 (+x)：z 横 / y 竖 ---\n' + out[k].side);
    console.log('\n--- 俯视 (+y)：x 横 / z 竖 ---\n' + out[k].top);
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
