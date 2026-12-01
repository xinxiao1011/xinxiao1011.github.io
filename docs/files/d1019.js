/* 第 118 轮 · 列出传送带一末端（碰撞块方形区域）范围内的所有静态件，并给盒子的真实尺寸 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9532;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_q_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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

      // 带面末端 600×600 范围内的静态件（按名字去重，排除合并批次）
      L.push('=== 带面末端 x[0.55,1.30] z[1.15,1.75] y[1.95,2.10] 内的件 ===');
      const seen = new Set(), rows = [];
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const nm = o.name || '';
        if (!nm || /^BATCH_|^LABEL_|^FLOW_/.test(nm)) return;
        if (seen.has(nm)) return;
        const bb = new T.Box3().setFromObject(o);
        if (bb.max.x < 0.55 || bb.min.x > 1.30) return;
        if (bb.max.z < 1.15 || bb.min.z > 1.75) return;
        if (bb.max.y < 1.95 || bb.min.y > 2.10) return;
        seen.add(nm);
        rows.push([nm, bb, o]);
      });
      rows.sort((a, b) => a[1].min.z - b[1].min.z);
      for (const [nm, bb, o] of rows) {
        L.push(`  ${nm.padEnd(16)} x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}]  尺寸 ${f(bb.max.x - bb.min.x)}×${f(bb.max.y - bb.min.y)}×${f(bb.max.z - bb.min.z)} vis=${o.visible} verts=${o.geometry.attributes.position.count}`);
      }

      // 盒子：看 flow 里 box 对象叫什么
      L.push('=== 流程盒子对象 ===');
      const fa = v.flowAction;
      const bx = fa && fa.box;
      if (bx) {
        const bb = new T.Box3().setFromObject(bx);
        L.push(`  box.name=${bx.name || '(无名)'} type=${bx.type} 子件=${bx.children.length}`);
        L.push(`  AABB x[${f(bb.min.x)},${f(bb.max.x)}] y[${f(bb.min.y)},${f(bb.max.y)}] z[${f(bb.min.z)},${f(bb.max.z)}] 尺寸 ${f(bb.max.x - bb.min.x)}×${f(bb.max.y - bb.min.y)}×${f(bb.max.z - bb.min.z)}`);
        L.push(`  position ${f(bx.position.x)}, ${f(bx.position.y)}, ${f(bx.position.z)}`);
        bx.traverse(o => { if (o.isMesh) L.push(`   子 ${o.name} verts=${o.geometry.attributes.position.count}`); });
      } else L.push('  flowAction.box 不存在');

      // 传送带一 带面沿 z 的顶面剖面已经知道 —— 这里看「两侧有没有护栏」：
      L.push('=== 带面两侧（x=0.65 / x=1.18）竖射线 ===');
      const rc = new T.Raycaster();
      for (const x of [0.64, 0.66, 1.17, 1.19]) {
        const zs = [];
        for (let z = 0.20; z <= 1.70; z += 0.10) {
          rc.set(new T.Vector3(x, 2.6, z), new T.Vector3(0, -1, 0));
          const hits = rc.intersectObject(v.scene, true).filter(h => h.object.name && !/^LABEL_|^FLOW_/.test(h.object.name));
          zs.push(`${z.toFixed(1)}:${hits.length ? hits[0].point.y.toFixed(3) : '-'}`);
        }
        L.push(`  x=${x}  ${zs.join(' ')}`);
      }
      return L.join('\n');
    });
    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
