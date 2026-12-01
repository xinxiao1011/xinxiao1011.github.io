// 第三格 / 第一格 逐三角形体积普查：按世界三角面质心落区，列出每个 mesh 在格位内的实体量
// 目的：确认「第三格里到底有几块实体、分别是谁」，不再依赖 AABB（合批件会假阳性）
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

const CELLS = [
  { key: '第一格', x: 0.3004, z: -1.2356 },
  { key: '第二格', x: 0.1107, z: -1.2356 },
  { key: '第三格', x: -0.0802, z: -1.2356 },
];

(async () => {
  await new Promise(r => server.listen(9242, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9242/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const run = (tag) => pg.evaluate((CELLS, tag) => {
    const v = window.__twin, THREE = window.__THREE;
    const f = n => n.toFixed(4);
    const out = [];
    const HW = 0.058, HY0 = 2.00, HY1 = 2.42;   // 格位足迹半宽、y 考察带

    // 先把所有可见 mesh 收齐（判断父链可见性）
    const meshes = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      let p = o, vis = true;
      while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
      meshes.push({ o, vis });
    });

    for (const cell of CELLS) {
      const per = new Map();
      for (const { o, vis } of meshes) {
        const g = o.geometry; if (!g || !g.attributes.position) continue;
        const pos = g.attributes.position, idx = g.index;
        const m = o.matrixWorld;
        const e = m.elements;
        const n = idx ? idx.count : pos.count;
        let cnt = 0, ymin = Infinity, ymax = -Infinity;
        const a = new THREE.Vector3(), bb = new THREE.Vector3(), cc = new THREE.Vector3();
        for (let i = 0; i < n; i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          a.fromBufferAttribute(pos, i0); bb.fromBufferAttribute(pos, i1); cc.fromBufferAttribute(pos, i2);
          const cy = (a.y + bb.y + cc.y) / 3 * e[5] + (a.z + bb.z + cc.z) / 3 * e[9] + (a.x + bb.x + cc.x) / 3 * e[1] + e[13];
          if (cy < HY0 || cy > HY1) continue;
          a.applyMatrix4(m); bb.applyMatrix4(m); cc.applyMatrix4(m);
          const cx = (a.x + bb.x + cc.x) / 3, cz = (a.z + bb.z + cc.z) / 3;
          if (Math.abs(cx - cell.x) > HW || Math.abs(cz - cell.z) > HW) continue;
          cnt++;
          const ty = (a.y + bb.y + cc.y) / 3;
          if (ty < ymin) ymin = ty; if (ty > ymax) ymax = ty;
        }
        if (!cnt) continue;
        const k = (o.name || (o.parent && o.parent.name) || '?') + (vis ? '' : ' [hidden]');
        const r = per.get(k) || { cnt: 0, ymin: Infinity, ymax: -Infinity };
        r.cnt += cnt; r.ymin = Math.min(r.ymin, ymin); r.ymax = Math.max(r.ymax, ymax);
        per.set(k, r);
      }
      const rows = [...per.entries()].sort((p, q) => q[1].cnt - p[1].cnt)
        .map(([k, r]) => `    ${k.padEnd(34)} 三角=${String(r.cnt).padStart(6)}  y[${f(r.ymin)},${f(r.ymax)}]`);
      out.push(`  [${tag}] ${cell.key} (x=${cell.x})`);
      out.push(rows.length ? rows.join('\n') : '    （格内无实体）');
    }
    return out.join('\n');
  }, CELLS, tag);

  console.log('===== 流程未启动 =====');
  console.log(await run('init'));

  // 跑完整条流程
  const st = await pg.evaluate(async () => {
    const v = window.__twin;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    v.flowAction.reset();
    v.flowAction.trigger();
    const fa = v.flowAction;
    let g = 0;
    while (g++ < 60000) { const s = fa.state(); if (!s.active) break; fa.update(1 / 200); }
    const s = fa.state();
    return 'active=' + s.active + ' seg=' + s.seg + ' local=' + s.local.toFixed(3);
  });
  console.log('\n流程跑完：' + st);
  await new Promise(r => setTimeout(r, 300));
  console.log('===== 流程结束后 =====');
  console.log(await run('end'));

  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
