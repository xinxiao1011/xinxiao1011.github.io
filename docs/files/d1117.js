/* 第 118 轮 · 量出「碰撞块最里面的方形区域」与摄像头（工装67）的真实几何
 * 输出：
 *   1) 工装67 摄像头的分部位（立柱 / 安装块 / 镜头）AABB
 *   2) 工装78 碰撞块的分块 AABB（左右侧挡 + 里端横挡）与方形区域边界
 *   3) 台面04（传送带一）带面高度与 x/z 范围
 *   4) 盒子当前落点 BELT_POS 的包围盒
 * 全部世界坐标（米）。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9531;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_g_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, L = [];
      const f = x => +x.toFixed(4);
      v.scene.updateMatrixWorld(true);

      const aabb = o => { const bb = new T.Box3().setFromObject(o); return { bb, s: bb.getSize(new T.Vector3()) }; };
      const dump = (label, o) => {
        const { bb, s } = aabb(o);
        L.push(`${label}  AABB x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]  尺寸 ${f(s.x)}×${f(s.y)}×${f(s.z)}  verts=${o.geometry.attributes.position.count}`);
        return bb;
      };

      // —— 1. 摄像头：把整件拆成若干竖直高度段的包围盒（看立柱多粗、安装块在哪）
      L.push('=== 1. 摄像头 工作台_工装67 ===');
      const cam = [];
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装67') cam.push(o); });
      L.push(`命中 ${cam.length} 件`);
      for (const o of cam) dump('  件', o);

      // 按三角面统计：把整件的三角面按 y 分层，每层给出 x/z 范围（看它是不是「柱 + 侧块」）
      {
        const g = cam[0].geometry, pos = g.attributes.position, mw = cam[0].matrixWorld;
        const p = new T.Vector3();
        const layers = new Map();
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(mw);
          const k = Math.floor(p.y * 20) / 20;   // 50 mm 一层
          const r = layers.get(k) || { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, n: 0 };
          r.x0 = Math.min(r.x0, p.x); r.x1 = Math.max(r.x1, p.x);
          r.z0 = Math.min(r.z0, p.z); r.z1 = Math.max(r.z1, p.z); r.n++;
          layers.set(k, r);
        }
        L.push('  按 50mm 分层（y / x 范围 / z 范围 / 顶点数）：');
        [...layers.entries()].sort((a, b) => a[0] - b[0]).forEach(([k, r]) => {
          L.push(`   y ${k.toFixed(2)}~${(k + 0.05).toFixed(2)}  x[${r.x0.toFixed(3)},${r.x1.toFixed(3)}]  z[${r.z0.toFixed(3)},${r.z1.toFixed(3)}]  n=${r.n}`);
        });
      }

      // —— 2. 碰撞块
      L.push('=== 2. 碰撞块 工作台_工装78 ===');
      const blk = [];
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装78') blk.push(o); });
      L.push(`命中 ${blk.length} 件`);
      for (const o of blk) dump('  件', o);
      if (blk.length) {
        const g = blk[0].geometry, pos = g.attributes.position, mw = blk[0].matrixWorld;
        const p = new T.Vector3();
        // 按 z 分层（看是不是两块侧挡 + 里端横挡）
        const L2 = new Map();
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(mw);
          const k = Math.floor(p.z * 100) / 100;   // 10 mm 一层
          const r = L2.get(k) || { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, n: 0 };
          r.x0 = Math.min(r.x0, p.x); r.x1 = Math.max(r.x1, p.x);
          r.y0 = Math.min(r.y0, p.y); r.y1 = Math.max(r.y1, p.y);
          L2.set(k, { ...r, n: r.n + 1 });
        }
        L.push('  按 10mm z 分层（z / x 范围 / y 范围 / 顶点数）：');
        [...L2.entries()].sort((a, b) => a[0] - b[0]).forEach(([k, r]) => {
          L.push(`   z ${k.toFixed(2)}~${(k + 0.01).toFixed(2)}  x[${r.x0.toFixed(3)},${r.x1.toFixed(3)}]  y[${r.y0.toFixed(3)},${r.y1.toFixed(3)}]  n=${r.n}`);
        });
      }

      // —— 3. 台面04（传送带一）
      L.push('=== 3. 传送带一 工作台_台面04 ===');
      const deck = [];
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_台面04') deck.push(o); });
      L.push(`命中 ${deck.length} 件`);
      for (const o of deck) dump('  件', o);
      // 沿 z 打竖射线，看带面在哪些 z 是「可放置」的（顶部高度）
      if (deck.length) {
        const rc = new T.Raycaster();
        L.push('  竖射线（x=0.916，自上而下）→ 首个命中高度：');
        const rows = [];
        for (let z = 0.30; z <= 1.75; z += 0.05) {
          rc.set(new T.Vector3(0.916, 3.2, z), new T.Vector3(0, -1, 0));
          const hits = rc.intersectObjects([...deck, ...blk], false);
          rows.push(`   z=${z.toFixed(2)}  y=${hits.length ? hits[0].point.y.toFixed(4) : 'miss'}  ${hits.length ? hits[0].object.name : ''}`);
        }
        L.push(...rows);
      }

      // —— 4. 盒子当前落点
      L.push('=== 4. 盒子（FLOW 盒）当前位姿 ===');
      const bx = [];
      v.scene.traverse(o => { if (o.isMesh && /^FLOW_盒/.test(o.name || '')) bx.push(o); });
      L.push(`FLOW_盒 命中 ${bx.length} 件`);
      for (const o of bx.slice(0, 6)) dump('  ' + o.name, o);

      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
