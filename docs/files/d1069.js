/* probe_cup.js —— 吸盘（STL 替身）与三个圆盘法兰的精确高度关系
 * 1) VACUUM_CUP 的世界 y 范围（吸嘴面 / 安装板顶面）、group 原点
 * 2) 挂到 J6 后：安装板顶面 vs J6 法兰面（Ω52 平底）
 * 3) 夹爪替身同样量一遍（作为已验证合格的参照）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9600;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_cup_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setP = p => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
        v.root.updateMatrixWorld(true);
      };
      const bbOf = o => { const b = new T.Box3().setFromObject(o); return { y: [+b.min.y.toFixed(5), +b.max.y.toFixed(5)], x: [+b.min.x.toFixed(4), +b.max.x.toFixed(4)], z: [+b.min.z.toFixed(4), +b.max.z.toFixed(4)] }; };

      v.root.updateMatrixWorld(true);
      // 吸盘静止态
      const vacBB = bbOf(fa.vac);
      const vacPos = fa.vac.position.toArray().map(n => +n.toFixed(5));
      // 三个圆盘
      const discs = {};
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        const n = o.name || '';
        if (/夹爪01|吸盘01_alu|安装盘/.test(n)) { discs[n] = bbOf(o); }
      });
      // 夹爪替身
      let grip = null; v.scene.traverse(o => { if (o.name === 'FLOW_GRIP') grip = o; });
      const gripBB = grip ? bbOf(grip) : null;

      // 挂上吸盘：用旧的 vacGrip 姿态
      const j6yAt = p => { setP(p); return +new T.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld).y.toFixed(5); };
      const CUP_J = [0.0157, 0.8455, 0.4156];   // 之前解的「贴盘」姿态附近
      setP(CUP_J);
      const j6y0 = j6yAt(CUP_J);
      fa.setVacMounted(true);
      v.root.updateMatrixWorld(true);
      const mountedBB = bbOf(fa.vac);
      const vacLocal = fa.vac.position.toArray().map(n => +n.toFixed(6));
      fa.setVacMounted(false);
      v.root.updateMatrixWorld(true);

      return {
        vacParked: { groupPos: vacPos, bb: vacBB, plateTopMinusOrigin: +(vacBB.y[1] - vacPos[1]).toFixed(5), nozzleMinusOrigin: +(vacBB.y[0] - vacPos[1]).toFixed(5) },
        discs, gripBB,
        vacMounted: { j6y: j6y0, bb: mountedBB, plateTopMinusJ6: +(mountedBB.y[1] - j6y0).toFixed(5), nozzleMinusJ6: +(mountedBB.y[0] - j6y0).toFixed(5), localPos: vacLocal },
      };
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'cup.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
