/* 第 116 轮 · 横梁端头射线探测：杆轴(y266.5,z±12)上哪些件有料、梁内是否空心 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9511;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_r116_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 760 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 800));
    await pg.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0';
      s.style.width = '1000px'; s.style.height = '760px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      // 退回 STL 出厂姿态（末端不外移），并藏掉「横梁加长段」
      const arm = v.unloadArm;
      arm.endParts.forEach(m => { m.position.x = 0; });
      arm.lowerParts.forEach(m => { m.position.y = 0; });
      arm.jawParts.forEach(j => { j.m.position.z = 0; });
      arm.group.children.forEach(c => { if (c.name.indexOf('横梁加长段') >= 0) c.visible = false; });
      arm.group.updateMatrixWorld(true);
      // 只留下料机械手
      const keep = new Set(); arm.group.traverse(o => keep.add(o));
      v.scene.traverse(o => { if (o.isMesh) { let p = o, ok = false; while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; } o.visible = ok; } });
      window.__arm = arm;
    });

    const rays = await pg.evaluate(() => {
      const THREE = window.__THREE, arm = window.__arm;
      const group = arm.group;
      const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
      const rc = new THREE.Raycaster();
      const out = [];
      const parts = arm.group.children.filter(c => c.isMesh && c.geometry && c.visible);
      // 局部 → 世界
      const toW = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld);
      const dirW = new THREE.Vector3(-1, 0, 0).transformDirection(group.matrixWorld);
      for (const y of [250, 256, 262, 266.5, 270, 274, 278]) {
        for (const z of [0, 12, -12]) {
          const org = toW(420, y, z);
          rc.set(org, dirW);
          rc.near = 0; rc.far = 1000;
          const hits = rc.intersectObjects(parts, false)
            .map(h => ({ n: h.object.name.replace('下料机械手 · ', ''), d: Math.round((420 - h.distance / 0.00238555) * 10) / 10 }))
            .sort((a, b2) => b2.d - a.d);
          // 压缩成「件名 进~出」
          const seg = [];
          for (const h of hits) {
            const last = seg[seg.length - 1];
            if (last && last.n === h.n && Math.abs(last.x1 - h.d) < 0.8) last.x1 = h.d;
            else seg.push({ n: h.n, x1: h.d, x0: h.d });
          }
          out.push({ y, z, seg: seg.map(s => `${s.n}[${s.x0}→${s.x1}]`) });
        }
      }
      return out;
    });
    for (const r of rays) console.log(`y=${r.y} z=${r.z}:`, r.seg.join('  '));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
