/* probe_mate.js —— 量「法兰底面」与「三处法兰盘顶面」的真实几何
 *
 * 1) 法兰（J6 子树）底面的径向剖面：每个半径带上最低点相对 J6 原点的高度
 * 2) 夹爪盘 / 吸盘盘 / 喷胶阀安装盘：竖直射线栅格 → 顶面高度、圆心、外径、中央孔
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9583;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_m_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    /* ---------- 1. 法兰底面径向剖面 ---------- */
    const flange = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      // 零位（工具轴竖直）
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, 0.2098);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, 0);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, 0);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, 0);
      v.root.updateMatrixWorld(true);
      const J6 = fa.rigs.J6;
      const o = J6.getWorldPosition(new T.Vector3());

      // J6 子树里的网格清单
      const subs = [];
      J6.traverse(m => {
        if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
        const bb = new T.Box3().setFromObject(m);
        const sz = bb.getSize(new T.Vector3());
        if (sz.length() < 1e-4) return;
        subs.push({ name: m.name || '(无名)', bb: [bb.min.y, bb.max.y], sz: [+sz.x.toFixed(4), +sz.y.toFixed(4), +sz.z.toFixed(4)] });
      });

      // 径向剖面：每 2 mm 一圈，8 个方位取最低
      const rc = new T.Raycaster(); rc.firstHitOnly = false;
      const prof = [];
      const MM = 1 / 0.00238555;
      for (let rm = 0; rm <= 90; rm += 2) {
        let lo = Infinity;
        for (let a = 0; a < 8; a++) {
          const th = a * Math.PI / 4;
          const px = o.x + (rm / MM) * Math.cos(th), pz = o.z + (rm / MM) * Math.sin(th);
          rc.set(new T.Vector3(px, o.y + 0.25, pz), new T.Vector3(0, -1, 0));
          const hit = rc.intersectObject(J6, true).filter(h => h.object.isMesh && h.object.visible);
          for (const h of hit) { const dy = (h.point.y - o.y) * MM; if (dy < lo) lo = dy; }
        }
        prof.push({ r: rm, dyMM: lo === Infinity ? null : +lo.toFixed(2) });
      }
      return { j6: [+o.x.toFixed(5), +o.y.toFixed(5), +o.z.toFixed(5)], subs, prof };
    });
    console.log('=== 法兰（J6）原点 ' + JSON.stringify(flange.j6));
    for (const s of flange.subs) console.log(`   ${s.name.padEnd(20)} y ${s.bb[0].toFixed(4)}~${s.bb[1].toFixed(4)}  尺寸 ${s.sz.join(' × ')}`);
    console.log('   底面径向剖面（dy = 相对 J6 原点的 mm）:');
    console.log('   ' + flange.prof.map(p => `${p.r}:${p.dyMM}`).join('  '));

    /* ---------- 2. 三处法兰盘 ---------- */
    const seats = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, MM = 1 / 0.00238555;
      v.scene.updateMatrixWorld(true);
      const rc = new T.Raycaster();
      const TARGETS = ['末端放置台_夹爪01', '末端放置台_吸盘01_alu', '喷胶阀 · 安装盘'];
      const res = [];
      for (const nm of TARGETS) {
        let obj = null;
        v.scene.traverse(o => { if (o.isMesh && o.name === nm) obj = o; });
        if (!obj) { res.push({ name: nm, err: 'not found' }); continue; }
        const bb = new T.Box3().setFromObject(obj);
        const STEP = 2 / MM;                       // 2 mm
        const hits = [];                            // {x,z,y}
        for (let x = bb.min.x; x <= bb.max.x; x += STEP) {
          for (let z = bb.min.z; z <= bb.max.z; z += STEP) {
            rc.set(new T.Vector3(x, bb.max.y + 0.15, z), new T.Vector3(0, -1, 0));
            const h = rc.intersectObject(obj, false);
            if (!h.length) continue;
            hits.push({ x, z, y: h[0].point.y });
          }
        }
        if (!hits.length) { res.push({ name: nm, err: 'no hits' }); continue; }
        const ymax = Math.max(...hits.map(h => h.y));
        // 顶面带（最高点下 0.4 mm 内）→ 圆心与半径
        const band = hits.filter(h => ymax - h.y < 0.4 / MM);
        const cx = band.reduce((s, h) => s + h.x, 0) / band.length;
        const cz = band.reduce((s, h) => s + h.z, 0) / band.length;
        const rs = band.map(h => Math.hypot(h.x - cx, h.z - cz));
        rs.sort((a, b) => a - b);
        const rOut = rs[rs.length - 1] * MM;
        // 半径分布（每 2 mm 一档，统计最高面是否存在）
        const hist = {};
        for (const r of rs) { const k = Math.round(r * MM / 2) * 2; hist[k] = (hist[k] || 0) + 1; }
        // 中央：沿中心竖射线，看有没有贯穿孔（射线穿过该件）
        rc.set(new T.Vector3(cx, bb.max.y + 0.15, cz), new T.Vector3(0, -1, 0));
        const centerHit = rc.intersectObject(obj, false);
        res.push({
          name: nm,
          topY: +ymax.toFixed(5),
          center: [+cx.toFixed(5), +cz.toFixed(5)],
          rOutMM: +rOut.toFixed(1),
          bandN: band.length, hitN: hits.length,
          hist: Object.keys(hist).map(Number).sort((a, b) => a - b).map(k => k + ':' + hist[k]).join(' '),
          centerTop: centerHit.length ? +(centerHit[0].point.y).toFixed(5) : null,
          centerHits: centerHit.length,
        });
      }
      return res;
    });
    console.log('\n=== 三处法兰盘');
    for (const s of seats) console.log('   ' + JSON.stringify(s));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
