/* 第 118 轮 · 臂展包络 + 盒子/摄像头重叠量
 * 1) 扫 j1/j2/j3 求 gripPoint 在「x=0.916 这条线上」能达到的最大 z（工具竖直）
 * 2) 求 x 方向能到多小（保持 z=0.76）
 * 3) 盒子当前包围盒 vs 摄像头立柱（按 50mm 分层拿柱子截面）的重叠量
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9539;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_env_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(4);
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = (j1, j2, j3) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j2 - j3);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j1);
        v.root.updateMatrixWorld(true);
      };
      const gp = () => fa.gripPoint();
      const j2p = new T.Vector3(); fa.rigs.J2.getWorldPosition(j2p);

      // ---- 1) 工作空间扫描：j1 覆盖全周，j2/j3 细扫，记录每个 (x,z) 是否有解 + 最大半径
      L.push('=== 1) 可达点扫描（工具竖直，grip 高度取 2.1293）===');
      let rmax = 0, rmaxInfo = null;
      const grid = new Map();          // "x,z" -> true
      for (let j1 = -0.2; j1 <= 1.6; j1 += 0.02) {
        for (let j2 = 0.4; j2 <= 1.85; j2 += 0.02) {
          for (let j3 = -1.6; j3 <= 0.6; j3 += 0.02) {
            setP(j1, j2, j3);
            const G = gp();
            if (Math.abs(G.y - 2.1293) > 0.012) continue;   // 只关心「放到带面」这一个高度
            const r = Math.hypot(G.x - j2p.x, G.z - j2p.z);
            if (r > rmax) { rmax = r; rmaxInfo = { j1, j2, j3, G: [G.x, G.y, G.z] }; }
            grid.set(`${Math.round(G.x / 0.02)},${Math.round(G.z / 0.02)}`, [G.x, G.z]);
          }
        }
      }
      L.push(`  最大水平半径 ${f(rmax)} 世界 = ${(rmax / 0.002386).toFixed(0)} mm 实机   @ ${JSON.stringify(rmaxInfo && { j1: f(rmaxInfo.j1), j2: f(rmaxInfo.j2), j3: f(rmaxInfo.j3), G: rmaxInfo.G.map(f) })}`);

      // 在 x≈0.916 这条线上，z 能到多少
      let zbest = -9, zbestInfo = null;
      for (const [x, z] of grid.values()) {
        if (Math.abs(x - 0.916) > 0.03 && Math.abs(x - 0.88) > 0.03) continue;
        if (z > zbest) { zbest = z; zbestInfo = [x, z]; }
      }
      L.push(`  x≈0.916/0.88 线上可达的最大 z = ${f(zbest)}  (${zbestInfo && zbestInfo.map(f)})`);

      // x 方向（保持 z 0.74~0.78）
      let xmin = 9, xmax = -9;
      for (const [x, z] of grid.values()) {
        if (Math.abs(z - 0.76) > 0.04) continue;
        xmin = Math.min(xmin, x); xmax = Math.max(xmax, x);
      }
      L.push(`  z≈0.76 时 x 可达范围 [${f(xmin)}, ${f(xmax)}]`);

      // z 方向（保持 x 0.93~0.95）
      let zmin = 9, zmax = -9;
      for (const [x, z] of grid.values()) {
        if (Math.abs(x - 0.94) > 0.04) continue;
        zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
      }
      L.push(`  x≈0.94 时 z 可达范围 [${f(zmin)}, ${f(zmax)}]`);

      // ---- 2) 盒子 vs 摄像头立柱重叠
      L.push('=== 2) 盒子（当前 z 0.76）与摄像头立柱的重叠 ===');
      const cam = [];
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装67') cam.push(o); });
      const camBB = new T.Box3().setFromObject(cam[0]);
      // 立柱本体（y 2.0~3.0 段的截面）
      const g = cam[0].geometry, pos = g.attributes.position, mw = cam[0].matrixWorld, p = new T.Vector3();
      let cx0 = 9, cx1 = -9, cz0 = 9, cz1 = -9, n = 0;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(mw);
        if (p.y < 1.72 || p.y > 3.00) continue;
        cx0 = Math.min(cx0, p.x); cx1 = Math.max(cx1, p.x);
        cz0 = Math.min(cz0, p.z); cz1 = Math.max(cz1, p.z); n++;
      }
      L.push(`  立柱（y 1.72~3.00）截面 x[${f(cx0)},${f(cx1)}] z[${f(cz0)},${f(cz1)}]  verts=${n}`);
      L.push(`  摄像头总包围盒 x[${f(camBB.min.x)},${f(camBB.max.x)}] y[${f(camBB.min.y)},${f(camBB.max.y)}] z[${f(camBB.min.z)},${f(camBB.max.z)}]`);

      const bx = fa.box;
      // 盒心放到 z 0.76
      fa.setPose({ j1: 0.8904, j2: 0.9650, j3: -0.2787, j5: 0.8845 });
      bx.position.set(0.961, 2.0673, 0.76); bx.rotation.set(0, 0, 0);
      v.scene.updateMatrixWorld(true);
      const bBB = new T.Box3().setFromObject(bx);
      L.push(`  盒子 x[${f(bBB.min.x)},${f(bBB.max.x)}] y[${f(bBB.min.y)},${f(bBB.max.y)}] z[${f(bBB.min.z)},${f(bBB.max.z)}]`);
      const ox = Math.min(bBB.max.x, cx1) - Math.max(bBB.min.x, cx0);
      const oz = Math.min(bBB.max.z, cz1) - Math.max(bBB.min.z, cz0);
      L.push(`  → 与立柱重叠：x ${f(ox)} m、z ${f(oz)} m ${ox > 0 && oz > 0 ? '【重叠！】' : '（不重叠）'}`);

      // 法兰（Φ158）在那个位置与立柱的重叠
      const fr = 0.0793;   // Φ158.5 / 2
      L.push(`  法兰 Φ158.5 边缘 x[${f(0.961 - fr)},${f(0.961 + fr)}] z[${f(0.76 - fr)},${f(0.76 + fr)}]`);
      L.push(`  → 与立柱 x 重叠 ${f(Math.min(0.961 + fr, cx1) - Math.max(0.961 - fr, cx0))} m，z 重叠 ${f(Math.min(0.76 + fr, cz1) - Math.max(0.76 - fr, cz0))} m`);

      // 结论：要让法兰不碰立柱，盒心 z 至少 / x 至多
      L.push(`  → 盒心 z 需 ≥ ${f(cz1 + fr)}（法兰后缘越过立柱）`);
      L.push(`  → 或盒心 x 需 ≤ ${f(cx0 - fr)}（法兰右缘让开立柱）`);
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
