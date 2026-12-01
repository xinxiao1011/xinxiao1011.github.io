/* 第 117 轮 · 全量相交审计：所有可动件（臂 + 末端工具 + 被搬运件） vs 所有静态件
 * 与 audit_arm.js 的区别：不按顶点数过滤、不排除 FLOW_*，逐对记录前 N 名。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9523;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.argv[2] ? process.argv[2].split(',').map(Number) : null;

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1800000, userDataDir: path.join(os.tmpdir(), 'wb_au2_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      const MM = 1 / 0.00238555;
      const W = window.__AUD2 = { MM };
      const j1 = v.root.getObjectByName('RIG_J1');
      const armSet = new Set(); j1.traverse(o => armSet.add(o));
      const baseN = v.root.getObjectByName('IRB_BASE_NODE');
      const baseSet = new Set(); if (baseN) baseN.traverse(o => baseSet.add(o));

      // 可动件 = 臂子树 + 被搬运件（FLOW 的 box/lid/chip/tool/vac/valve 载体）
      const fa = v.flowAction;
      const carryRoots = [];
      for (const k of ['box', 'lid', 'chip', 'tool', 'vac', 'valve', 'heat', 'cassetteBox']) {
        const o = fa[k]; if (o && o.isObject3D) carryRoots.push(o);
      }
      const carrySet = new Set(); carryRoots.forEach(r => r.traverse(o => carrySet.add(o)));

      const mov = [], movTag = [];
      j1.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        mov.push(o); movTag.push('ARM');
      });
      carryRoots.forEach(r => r.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        mov.push(o); movTag.push('CARRY:' + (r.name || r.type));
      }));
      W.mov = mov; W.movTag = movTag;

      const stat = [];
      const seenName = new Set();
      v.scene.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        if (armSet.has(o) || baseSet.has(o) || carrySet.has(o)) return;
        const nm = o.name || '';
        if (/^BATCH_|^LABEL_|^FLOW_/.test(nm)) return;
        if (/^补_盒台盒子/.test(nm)) return;
        if (v.droppedParts && v.droppedParts.indexOf(nm) >= 0) return;
        // 同名件只留一件（合并前的原件与偶发重名）
        if (nm && seenName.has(nm)) return;
        if (nm) seenName.add(nm);
        stat.push(o);
      });
      W.stat = stat;
      W.statBB = stat.map(o => new T.Box3().setFromObject(o));

      const newOBB = () => ({ c: new T.Vector3(), h: new T.Vector3(), a: [new T.Vector3(), new T.Vector3(), new T.Vector3()] });
      const mkOBB = (o, out) => {
        const g = o.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const bb = g.boundingBox;
        const c = bb.getCenter(new T.Vector3()), h = bb.getSize(new T.Vector3()).multiplyScalar(0.5);
        const e = o.matrixWorld.elements;
        const ax = [new T.Vector3(e[0], e[1], e[2]), new T.Vector3(e[4], e[5], e[6]), new T.Vector3(e[8], e[9], e[10])];
        const sc = ax.map(a => a.length()); ax.forEach(a => a.normalize());
        out.c.copy(c).applyMatrix4(o.matrixWorld);
        out.h.set(h.x * sc[0], h.y * sc[1], h.z * sc[2]);
        out.a[0].copy(ax[0]); out.a[1].copy(ax[1]); out.a[2].copy(ax[2]);
        return out;
      };
      const obbFromBox = (bb, out) => {
        bb.getCenter(out.c); bb.getSize(out.h).multiplyScalar(0.5);
        out.h.x = Math.max(out.h.x, 1e-6); out.h.y = Math.max(out.h.y, 1e-6); out.h.z = Math.max(out.h.z, 1e-6);
        out.a[0].set(1, 0, 0); out.a[1].set(0, 1, 0); out.a[2].set(0, 0, 1);
        return out;
      };
      const _R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], _A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const sat = (A, B) => {
        const ea = [A.h.x, A.h.y, A.h.z], eb = [B.h.x, B.h.y, B.h.z];
        const Av = A.a, Bv = B.a;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { _R[i][j] = Av[i].dot(Bv[j]); _A[i][j] = Math.abs(_R[i][j]) + 1e-9; }
        const d = new T.Vector3().subVectors(B.c, A.c);
        const t = [d.dot(Av[0]), d.dot(Av[1]), d.dot(Av[2])];
        let best = Infinity;
        for (let i = 0; i < 3; i++) {
          const ra = ea[i], rb = eb[0] * _A[i][0] + eb[1] * _A[i][1] + eb[2] * _A[i][2];
          const ov = ra + rb - Math.abs(t[i]);
          if (ov <= 0) return { hit: false, depth: ov };
          if (ov < best) best = ov;
        }
        for (let j = 0; j < 3; j++) {
          const ra = ea[0] * _A[0][j] + ea[1] * _A[1][j] + ea[2] * _A[2][j], rb = eb[j];
          const tb = t[0] * _R[0][j] + t[1] * _R[1][j] + t[2] * _R[2][j];
          const ov = ra + rb - Math.abs(tb);
          if (ov <= 0) return { hit: false, depth: ov };
          if (ov < best) best = ov;
        }
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3;
          const ra = ea[i1] * _A[i2][j] + ea[i2] * _A[i1][j];
          const rb = eb[j1] * _A[i][j2] + eb[j2] * _A[i][j1];
          const tv = Math.abs(t[i2] * _R[i1][j] - t[i1] * _R[i2][j]);
          const ov = ra + rb - tv;
          if (ov <= 0) return { hit: false, depth: ov };
          if (ov < best) best = ov;
        }
        return { hit: true, depth: best };
      };

      const oA = newOBB(), oB = newOBB();
      W.scan = () => {
        v.scene.updateMatrixWorld(true);
        const hits = [];
        for (let i = 0; i < W.mov.length; i++) {
          const a = W.mov[i];
          if (!a.visible) continue;
          if (a.parent && a.parent.visible === false) continue;
          mkOBB(a, oA);
          const rr = oA.h.length();
          const ab = new T.Box3(new T.Vector3(oA.c.x - rr, oA.c.y - rr, oA.c.z - rr), new T.Vector3(oA.c.x + rr, oA.c.y + rr, oA.c.z + rr));
          for (let k = 0; k < W.stat.length; k++) {
            if (!ab.intersectsBox(W.statBB[k])) continue;
            obbFromBox(W.statBB[k], oB);
            const r = sat(oA, oB);
            if (r.hit) hits.push({ tag: W.movTag[i], arm: a.name || a.type, part: W.stat[k].name || '(无名)', d: r.depth * MM });
          }
        }
        hits.sort((x, y) => y.d - x.d);
        return hits;
      };
    });

    const res = [];
    for (let s = 1; s <= 10; s++) {
      if (ONLY && ONLY.indexOf(s) < 0) continue;
      const r = await pg.evaluate((s) => {
        const fa = window.__twin.flowAction, W = window.__AUD2;
        fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        const pairs = new Map(); let frames = 0;
        while (fa.active && frames < 6000) {
          fa.update(1 / 60); frames++;
          if (!fa.active || fa.stage !== s - 1) break;
          if (frames % 2 === 0) {
            for (const h of W.scan()) {
              const k = h.tag + ' | ' + h.arm + ' × ' + h.part;
              const cur = pairs.get(k) || { k, max: 0, seg: -1, el: 0, n: 0 };
              cur.n++;
              if (h.d > cur.max) { cur.max = h.d; cur.seg = fa.seg; cur.el = +fa.elapsed.toFixed(2); }
              pairs.set(k, cur);
            }
          }
        }
        return { frames, list: [...pairs.values()].sort((a, b) => b.max - a.max).slice(0, 12) };
      }, s);
      res.push({ stage: s, ...r });
      console.log(`\n=== 流程${s}  帧=${r.frames} ===`);
      if (!r.list.length) console.log('   无相交');
      for (const h of r.list) console.log(`   ${h.max.toFixed(1).padStart(7)} mm  ${h.k}   @段${h.seg} t=${h.el}`);
    }
    fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round117/audit_all.json'), JSON.stringify(res, null, 1));
    console.log('\n--- saved audit_all.json ---');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
