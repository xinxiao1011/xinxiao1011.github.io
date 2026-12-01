/* probe_valve_geo.js —— 点胶阀挂接几何：阀顶 / 安装盘 / 法兰面 三者的真实相对高度
 * 在「当前 vlvGrip」与「贴着安装盘 dock」两个姿态下各量一次
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9589;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vg_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const res = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, MM = 1 / 0.00238555;
      const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
      const setJ = (j1, j2, j3) => {
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j2 - j3);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j1);
        v.root.updateMatrixWorld(true);
      };
      const j6w = () => fa.rigs.J6.getWorldPosition(new T.Vector3());
      const valveGroups = () => {
        const arr = [];
        v.scene.traverse(o => { if (o.name === '回吸式点胶阀') arr.push(o); });
        return arr;
      };
      const valveMaxY = () => {
        let hi = -Infinity;
        for (const g of valveGroups()) g.traverse(o => {
          if (!o.isMesh) return;
          const bb = new T.Box3().setFromObject(o);
          if (bb.max.y > hi) hi = bb.max.y;
        });
        return hi;
      };
      const out = {};
      // 当前 vlvGrip
      setJ(-0.2097, 0.5715, 0.4246);
      const j6a = j6w();
      out.current = {
        j6: +j6a.y.toFixed(5),
        valveMaxY: +valveMaxY().toFixed(5),
        gapToValveTopMM: +((j6a.y - valveMaxY()) * MM).toFixed(2),
        discTop: 2.292,
        gapToDiscMM: +((j6a.y - 2.292) * MM).toFixed(2),
      };
      // 贴盘 dock
      setJ(-0.1701, 0.7099, 0.4231);
      const j6b = j6w();
      out.dockDisc = {
        j6: +j6b.y.toFixed(5),
        valveMaxY: +valveMaxY().toFixed(5),
        gapToValveTopMM: +((j6b.y - valveMaxY()) * MM).toFixed(2),
        gapToDiscMM: +((j6b.y - 2.292) * MM).toFixed(2),
      };
      // 阀组原点与缩放（看清 group 口径）
      const g = valveGroups()[0];
      const gp = g ? g.getWorldPosition(new T.Vector3()) : null;
      out.group = g ? { pos: [+gp.x.toFixed(5), +gp.y.toFixed(5), +gp.z.toFixed(5)], scale: +g.scale.x.toFixed(6) } : null;
      out.consts = { Z_VALVE: 0.14065, Z_VALVE_TIP: 0.27130, VALVE_TIP: 2.1283, VALVE_TOP: 2.44 };
      return out;
    });
    console.log(JSON.stringify(res, null, 1));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
