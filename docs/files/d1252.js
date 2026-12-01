/* probe_valvekids.js —— 挂上阀组后逐个子件量位移，看谁真的跟着法兰走了
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9608;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vk_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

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
      // 找出 scene 下所有名字里含「喷胶阀」的直属/非直属节点，看层级
      const roots = [];
      v.scene.traverse(o => {
        if (!o.name) return;
        if (/喷胶阀/.test(o.name)) {
          let top = o; while (top.parent && top.parent !== v.scene) top = top.parent;
          roots.push({ name: o.name, isMesh: !!o.isMesh, top: top.name || top.type, chainLen: (() => { let n = 0, q = o; while (q && q !== v.scene) { n++; q = q.parent; } return n; })() });
        }
      });
      const g = fa.valve;
      const meshes = [];
      g.traverse(o => { if (o.isMesh) meshes.push(o); });
      const yOf = o => { const bb = new T.Box3().setFromObject(o); return +bb.max.y.toFixed(5); };
      const before = meshes.map(yOf);
      // 贴盘 → 挂上 → 抬 0.15
      setP([-0.1701, 0.7099, 0.4231]);
      fa.setValveMounted(true);
      v.root.updateMatrixWorld(true);
      const atGrip = meshes.map(yOf);
      setP([-0.1701, 0.5864, 0.4293]);
      v.root.updateMatrixWorld(true);
      const atUp = meshes.map(yOf);
      const rows = meshes.map((o, i) => ({
        name: o.name, parent: o.parent.name || o.parent.type,
        y0: before[i], yGrip: atGrip[i], yUp: atUp[i],
        dGrip: +((atGrip[i] - before[i]) * 419.1).toFixed(2), dUp: +((atUp[i] - before[i]) * 419.1).toFixed(2),
      }));
      return { roots, valveName: g.name, valveParent: g.parent.name || g.parent.type, valveLocalScale: g.scale.toArray().map(n => +n.toFixed(4)), rows };
    });
    console.log(JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
