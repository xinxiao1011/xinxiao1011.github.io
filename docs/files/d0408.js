/* 第 117 轮 · 臂体 vs 自己携带/挂载的部件（工具、盒子、盒盖、芯片、点胶阀…）
 * 之前所有审计都把 carry 件排除在静态集之外，所以这一类干涉从未被检查过。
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1200000, userDataDir: path.join(os.tmpdir(), 'wb_sc_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, MM = 1 / 0.00238555;
      const j1 = v.root.getObjectByName('RIG_J1');
      const arm = [];
      j1.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count >= 300) arm.push(o); });
      const fa = v.flowAction;
      const carry = [];
      for (const k of ['box', 'lid', 'chip', 'tool', 'vac', 'valve', 'heat']) {
        const r = fa[k]; if (!r || !r.isObject3D) continue;
        r.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position) carry.push({ o, tag: k }); });
      }
      // 台上被吸起/夹起的部件本体（挂载后随法兰走）——它们在场景里但会动
      for (const nm of ['viewer.gripSeated', 'viewer.cupSeated']) { }
      const extra = [];
      for (const nm of ['补_夹爪_蓝色本体', '补_夹爪_指-1', '补_夹爪_指1', '补_夹爪_爪头-1', '补_夹爪_爪头1', '补_夹爪_法兰', '补_夹爪_导向块', '补_夹爪_过渡块', '补_夹爪_气管接头']) {
        const o = v.root.getObjectByName(nm); if (o && o.isMesh) extra.push({ o, tag: 'grip:' + nm });
      }
      const W = window.__SC = { MM, arm, carry: carry.concat(extra) };

      const newOBB = () => ({ c: new T.Vector3(), h: new T.Vector3(), a: [new T.Vector3(), new T.Vector3(), new T.Vector3()] });
      const mk = (o, out) => {
        const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
        const bb = g.boundingBox;
        bb.getCenter(out.c); bb.getSize(out.h).multiplyScalar(0.5);
        const e = o.matrixWorld.elements;
        const ax = [new T.Vector3(e[0], e[1], e[2]), new T.Vector3(e[4], e[5], e[6]), new T.Vector3(e[8], e[9], e[10])];
        const sc = ax.map(t => t.length()); ax.forEach(t => t.normalize());
        out.c.applyMatrix4(o.matrixWorld);
        out.h.set(out.h.x * sc[0], out.h.y * sc[1], out.h.z * sc[2]);
        out.a[0].copy(ax[0]); out.a[1].copy(ax[1]); out.a[2].copy(ax[2]);
        return out;
      };
      const _R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], _A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const sat = (A, B) => {
        const ea = [A.h.x, A.h.y, A.h.z], eb = [B.h.x, B.h.y, B.h.z], Av = A.a, Bv = B.a;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { _R[i][j] = Av[i].dot(Bv[j]); _A[i][j] = Math.abs(_R[i][j]) + 1e-9; }
        const d = new T.Vector3().subVectors(B.c, A.c);
        const t = [d.dot(Av[0]), d.dot(Av[1]), d.dot(Av[2])];
        let best = Infinity;
        for (let i = 0; i < 3; i++) { const ov = ea[i] + eb[0] * _A[i][0] + eb[1] * _A[i][1] + eb[2] * _A[i][2] - Math.abs(t[i]); if (ov <= 0) return 0; if (ov < best) best = ov; }
        for (let j = 0; j < 3; j++) { const tb = t[0] * _R[0][j] + t[1] * _R[1][j] + t[2] * _R[2][j]; const ov = ea[0] * _A[0][j] + ea[1] * _A[1][j] + ea[2] * _A[2][j] + eb[j] - Math.abs(tb); if (ov <= 0) return 0; if (ov < best) best = ov; }
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3;
          const ra = ea[i1] * _A[i2][j] + ea[i2] * _A[i1][j], rb = eb[j1] * _A[i][j2] + eb[j2] * _A[i][j1];
          const tv = Math.abs(t[i2] * _R[i1][j] - t[i1] * _R[i2][j]);
          const ov = ra + rb - tv; if (ov <= 0) return 0; if (ov < best) best = ov;
        }
        return best;
      };
      const oA = newOBB(), oB = newOBB();
      W.scan = () => {
        v.scene.updateMatrixWorld(true);
        let best = null;
        for (const a of W.arm) {
          if (!a.visible) continue;
          mk(a, oA);
          for (const c of W.carry) {
            if (!c.o.visible) continue;
            mk(c.o, oB);
            const r = sat(oA, oB);
            if (r > 0) {
              const d = r * MM;
              if (!best || d > best.d) best = { d, arm: a.name, tag: c.tag, carry: c.o.name || c.o.type };
            }
          }
        }
        return best;
      };
    });
    for (let s = 1; s <= 10; s++) {
      const r = await pg.evaluate((s) => {
        const W = window.__SC, fa = window.__twin.flowAction;
        fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        const pairs = new Map(); let frames = 0;
        while (fa.active && frames < 8000) {
          fa.update(1 / 60); frames++;
          if (!fa.active || fa.stage !== s - 1) break;
          if (frames % 3 === 0) {
            const h = W.scan();
            if (h) {
              const k = h.arm + ' × ' + h.tag + '/' + h.carry;
              const cur = pairs.get(k) || { k, max: 0, seg: -1, el: 0, n: 0 };
              cur.n++;
              if (h.d > cur.max) { cur.max = h.d; cur.seg = fa.seg; cur.el = +fa.elapsed.toFixed(2); }
              pairs.set(k, cur);
            }
          }
        }
        return { frames, list: [...pairs.values()].sort((a, b) => b.max - a.max).slice(0, 8) };
      }, s);
      console.log(`\n=== 流程${s} 帧=${r.frames} ===`);
      if (!r.list.length) console.log('   ✓ 臂与携带件无交叠');
      for (const h of r.list) console.log(`   ${h.max.toFixed(1).padStart(7)} mm  ${h.k}  @段${h.seg} t=${h.el}`);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
