/* 第 117 轮 · 批量重解所有 "Above" 姿态：保持法兰中心 x/z，y 抬 Δ；输出补丁表 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9538;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const LIFT = parseFloat(process.argv[2] || '40');

(async () => {
  let b = null;
  try {
    /* ---- 1) 从源码解析姿态表 ---- */
    const src = fs.readFileSync(path.join(ROOT, 'js/flowaction.js'), 'utf8');
    const tables = {};
    const re = /const\s+(KF\d*|F\d+|S9|S10)\s*=\s*\{/g;
    let m;
    while ((m = re.exec(src))) {
      const name = m[1];
      let i = re.lastIndex - 1, depth = 0, j = i;
      for (; j < src.length; j++) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') { depth--; if (!depth) break; }
      }
      const body = src.slice(i, j + 1);
      // 去掉注释
      const clean = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      let obj;
      try { obj = new Function('return (' + clean + ')')(); } catch (e) { continue; }
      tables[name] = obj;
    }
    const targets = [];
    for (const [tn, tv] of Object.entries(tables)) {
      for (const [pn, pv] of Object.entries(tv || {})) {
        if (!pv || typeof pv !== 'object') continue;
        if (!('j1' in pv && 'j2' in pv && 'j3' in pv)) continue;
        if (!/Above/i.test(pn)) continue;
        targets.push({ table: tn, pose: pn, j1: pv.j1, j2: pv.j2, j3: pv.j3, j5: pv.j5 });
      }
    }
    console.log(`解析到 ${Object.keys(tables).length} 张表，Above 姿态 ${targets.length} 个`);

    /* ---- 2) 在页面里逐个重解 ---- */
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_bl_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 800, height: 600 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(600);
    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const W = window.__BL = {};
      W.setP = (j1, j2, j3) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j2 - j3);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j1);
        v.root.updateMatrixWorld(true);
      };
      W.flange = () => { const p = new T.Vector3(); fa.rigs.J6.getWorldPosition(p); return p; };
      W.solve = (j1, j2, j3, tx, ty, tz) => {
        let p = [j1, j2, j3];
        for (let it = 0; it < 60; it++) {
          W.setP(p[0], p[1], p[2]);
          const f = W.flange();
          const ex = f.x - tx, ey = f.y - ty, ez = f.z - tz;
          if (Math.hypot(ex, ey, ez) < 1e-7) break;
          const h = 1e-4, J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          for (let k = 0; k < 3; k++) {
            const q = p.slice(); q[k] += h; W.setP(q[0], q[1], q[2]);
            const g = W.flange();
            J[0][k] = (g.x - f.x) / h; J[1][k] = (g.y - f.y) / h; J[2][k] = (g.z - f.z) / h;
          }
          const M = [[J[0][0], J[0][1], J[0][2], -ex], [J[1][0], J[1][1], J[1][2], -ey], [J[2][0], J[2][1], J[2][2], -ez]];
          for (let c = 0; c < 3; c++) {
            let piv = c;
            for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
            if (Math.abs(M[piv][c]) < 1e-12) return null;
            const t2 = M[c]; M[c] = M[piv]; M[piv] = t2;
            for (let r = 0; r < 3; r++) { if (r === c) continue; const k2 = M[r][c] / M[c][c]; for (let j2 = c; j2 < 4; j2++) M[r][j2] -= k2 * M[c][j2]; }
          }
          p = [p[0] + M[0][3] / M[0][0], p[1] + M[1][3] / M[1][1], p[2] + M[2][3] / M[2][2]];
        }
        W.setP(p[0], p[1], p[2]);
        const f = W.flange();
        return { p, err: Math.hypot(f.x - tx, f.y - ty, f.z - tz) };
      };
    });
    const solved = await pg.evaluate((targets, LIFT) => {
      const W = window.__BL, out = [];
      const up = LIFT / 418.9;
      for (const t of targets) {
        W.setP(t.j1, t.j2, t.j3);
        const p0 = W.flange();
        const s = W.solve(t.j1, t.j2, t.j3, p0.x, p0.y + up, p0.z);
        if (!s || s.err > 1e-5) { out.push({ ...t, ok: false, why: s ? 'resid ' + s.err.toExponential(2) : 'singular', y0: p0.y }); continue; }
        const [n1, n2, n3] = s.p;
        out.push({ ...t, ok: true, n1, n2, n3, n5: Math.PI / 2 - n2 - n3, y0: p0.y, x0: p0.x, z0: p0.z });
      }
      return out;
    }, targets, LIFT);

    const patch = {};
    let bad = 0;
    for (const s of solved) {
      if (!s.ok) { bad++; console.log(`✗ ${s.table}.${s.pose}  ${s.why}`); continue; }
      patch[s.table] = patch[s.table] || {};
      patch[s.table][s.pose] = { j1: s.n1, j2: s.n2, j3: s.n3, j5: s.n5 };
      console.log(`✓ ${s.table}.${s.pose}  j2 ${s.j2.toFixed(4)}→${s.n2.toFixed(4)}  j3 ${s.j3.toFixed(4)}→${s.n3.toFixed(4)}  j5 ${(s.j5 || 0).toFixed(4)}→${s.n5.toFixed(4)}  法兰y ${(s.y0 * 418.9).toFixed(0)}→${((s.y0 + LIFT / 418.9) * 418.9).toFixed(0)}mm`);
    }
    console.log(`失败 ${bad} 个`);
    fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round117/patch_above.json'), JSON.stringify(patch, null, 1));
    console.log('--- patch_above.json 已写 ---');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
