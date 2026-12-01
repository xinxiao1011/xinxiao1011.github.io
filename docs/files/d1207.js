/* round119_shift.js —— 用「临时平移摄像头」验证需要让开多少
 * 在 beltGrip / beltAbove 两个姿态下，把工装67 沿 +x 平移 δ，测全臂最近距离。
 * 只做测量，不改模型。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9569;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_sh_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(3);
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = (j1, j2, j3, j5) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, j5);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j1);
        v.root.updateMatrixWorld(true);
      };

      /* 摄像头原始三角面（世界坐标，缓存） */
      const camMesh = (() => { let m = null; v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装67') m = o; }); return m; })();
      const raw = [];
      {
        const pos = camMesh.geometry.attributes.position, idx = camMesh.geometry.index, m = camMesh.matrixWorld, p = new T.Vector3();
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const a = idx ? idx.getX(i) : i, bb = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          raw.push([p.fromBufferAttribute(pos, a).applyMatrix4(m).toArray().slice(),
                    p.fromBufferAttribute(pos, bb).applyMatrix4(m).toArray().slice(),
                    p.fromBufferAttribute(pos, c).applyMatrix4(m).toArray().slice()]);
        }
      }
      const d2seg = (p, a, b) => {
        const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
        const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
        const dd = abx * abx + aby * aby + abz * abz;
        let t = dd > 1e-12 ? (apx * abx + apy * aby + apz * abz) / dd : 0;
        t = Math.max(0, Math.min(1, t));
        const qx = a[0] + abx * t, qy = a[1] + aby * t, qz = a[2] + abz * t;
        return Math.hypot(p[0] - qx, p[1] - qy, p[2] - qz);
      };
      const d2tri = (p, t) => Math.min(d2seg(p, t[0], t[1]), d2seg(p, t[1], t[2]), d2seg(p, t[2], t[0]));

      /* 收集臂件顶点（每个都遍历，网格小） */
      const armPts = [];
      const j1n = v.root.getObjectByName('RIG_J1');
      const seen = new Set();
      j1n.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const nm = (o.name || '').replace(/_\d+$/, '');
        if (seen.has(nm)) return;
        seen.add(nm);
        armPts.push({ nm, mesh: o });
      });

      /* 只保留可能成为最近的局部区域：摄像头 x 0.85~1.30 / y 2.45~3.00 / z 0.55~0.95 */
      const rawN = raw.filter(t => t.every(q => q[0] > 0.85 && q[0] < 1.30 && q[1] > 2.45 && q[1] < 3.00 && q[2] > 0.55 && q[2] < 0.95));
      const minAt = (dx) => {
        let best = Infinity, bp = null, bn = null;
        for (const { nm, mesh } of armPts) {
          const pos = mesh.geometry.attributes.position, m = mesh.matrixWorld, p = new T.Vector3();
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(m);
            if (p.x < 0.85 || p.x > 1.15 || p.y < 2.45 || p.y > 3.00 || p.z < 0.55 || p.z > 0.95) continue;
            for (let k = 0; k < rawN.length; k++) {
              const t = rawN[k];
              const q = [t[0][0] + dx, t[0][1], t[0][2]], q1 = [t[1][0] + dx, t[1][1], t[1][2]], q2 = [t[2][0] + dx, t[2][1], t[2][2]];
              const d = d2tri([p.x, p.y, p.z], [q, q1, q2]);
              if (d < best) { best = d; bp = [p.x, p.y, p.z]; bn = nm; }
            }
          }
        }
        return { mm: +(best * 1000).toFixed(1), at: bp ? bp.map(f) : null, nm: bn };
      };
      L.push('局部三角面 ' + rawN.length + ' / 全部 ' + raw.length);

      const POSES = {
        'beltAbove': { j1: 0.8742, j2: 0.7959, j3: -0.2599, j5: 1.0347 },
        'beltGrip': { j1: 0.8742, j2: 0.9366, j3: -0.2224, j5: 0.8566 },
      };
      for (const [nm, p] of Object.entries(POSES)) {
        setP(p.j1, p.j2, p.j3, p.j5);
        L.push(`\n=== ${nm} ===`);
        for (const dx of [0, 0.02, 0.04, 0.06, 0.08, 0.12]) {
          const r = minAt(dx);
          L.push(`  摄像头 +x ${(dx * 1000).toFixed(0).padStart(3)} mm → 最近 ${String(r.mm).padStart(7)} mm  (${r.nm} @${JSON.stringify(r.at)})`);
        }
      }
      return L.join('\n');
    });

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
