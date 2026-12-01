// 第三格 / 第一格 坑内地形：15×15 竖射线，记录每个采样点的最高非我方表面，输出高度文本图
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
  await new Promise(r => server.listen(9243, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9243/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const f = n => n.toFixed(3);
    const rc = new THREE.Raycaster();
    const L = [];

    // 先把「我方盒子」全部藏起来，只看台体本身
    const hide = [];
    v.scene.traverse(o => {
      if (o.isMesh && (/^FLOW_/.test(o.name) || /^补_盒台盒子/.test(o.name))) { hide.push([o, o.visible]); o.visible = false; }
    });

    const grid = (cx, cz, hw, N) => {
      const rows = [];
      for (let j = 0; j < N; j++) {
        const row = [];
        for (let i = 0; i < N; i++) {
          const px = cx - hw + 2 * hw * i / (N - 1);
          const pz = cz - hw + 2 * hw * j / (N - 1);
          rc.set(new THREE.Vector3(px, 2.55, pz), new THREE.Vector3(0, -1, 0));
          const hits = rc.intersectObject(v.scene, true).filter(h => {
            if (!h.object.isMesh) return false;
            // 按父链名字排除我方盒子（盒体/盒盖子网格自身无名）
            let q = h.object, own = false, vis = true;
            while (q) {
              const nm = q.name || '';
              if (/^FLOW_/.test(nm) || /^补_盒台盒子/.test(nm)) own = true;
              if (!q.visible) vis = false;
              q = q.parent;
            }
            if (own || !vis) return false;
            if (h.point.y < 2.00) return false;                 // 只看盒台以上
            return true;
          });
          const h = hits[0];
          row.push(h ? { y: h.point.y, n: h.object.name || (h.object.parent && h.object.parent.name) || '?' } : null);
        }
        rows.push(row);
      }
      // 打印：数值（mm 相对 2.000）+ 名称统计
      const names = new Map();
      let ymin = Infinity, ymax = -Infinity;
      const table = rows.map(r => r.map(c => {
        if (!c) return '  --  ';
        names.set(c.n, (names.get(c.n) || 0) + 1);
        ymin = Math.min(ymin, c.y); ymax = Math.max(ymax, c.y);
        return (c.y * 1000).toFixed(0).padStart(6);
      }).join(''));
      L.push('  高度图（mm，行=z 从 − 到 +，列=x 从 − 到 +）：');
      for (const t of table) L.push('   ' + t);
      L.push(`  y 范围 ${f(ymin)} ~ ${f(ymax)}`);
      L.push('  面来源：' + [...names.entries()].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k}×${c}`).join('  '));
    };

    L.push('（我方盒子已临时隐藏）');
    L.push('===== 第三格 x=-0.0802 z=-1.2356，足迹 110mm =====');
    grid(-0.0802, -1.2356, 0.055, 9);
    L.push('');
    L.push('===== 第三格外扩到 200mm（看坑沿/坑壁）=====');
    grid(-0.0802, -1.2356, 0.10, 11);
    L.push('');
    L.push('===== 第一格 x=+0.3004 z=-1.2356 对照，足迹 110mm =====');
    grid(0.3004, -1.2356, 0.055, 9);
    return L.join('\n');
  });

  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
