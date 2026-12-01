/* probe_tools.js —— 弄清「夹爪 / 吸盘 / 点胶阀」三件在当前场景里到底是谁在动
 * 1) fa.vac / FLOW_GRIP / fa.valve 的父链、可见性、子网格数
 * 2) viewer.toolsRemoved 是否为真
 * 3) 跑流程二 i=4（已挂吸盘）与流程一 i=3（已挂夹爪），看三件的世界 y 是否变化
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9601;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_tl_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const chainOf = o => { const c = []; let q = o; while (q) { c.push(q.name || q.type); if (q.parent === v.scene) break; q = q.parent; } return c.join(' < '); };
      const cnt = o => { let n = 0; o.traverse(x => { if (x.isMesh) n++; }); return n; };
      const yOf = o => { const b = new T.Box3().setFromObject(o); return (b.min.y === Infinity) ? null : [+b.min.y.toFixed(5), +b.max.y.toFixed(5)]; };

      let grip = null; v.scene.traverse(o => { if (o.name === 'FLOW_GRIP') grip = o; });
      const r = {
        toolsRemoved: !!(v.viewer && v.viewer.toolsRemoved),
        vac: { chain: chainOf(fa.vac), vis: fa.vac.visible, meshes: cnt(fa.vac), y: yOf(fa.vac) },
        grip: grip ? { chain: chainOf(grip), vis: grip.visible, meshes: cnt(grip), y: yOf(grip) } : null,
        valve: fa.valve ? { chain: chainOf(fa.valve), vis: fa.valve.visible, meshes: cnt(fa.valve), y: yOf(fa.valve) } : null,
      };
      // 三件 CAD 原件
      const cad = {};
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        const n = o.name || '';
        if (/^(末端放置台_夹爪01|末端放置台_吸盘01_alu|喷胶阀 · 安装盘)$/.test(n)) {
          let q = o; while (q.parent && q.parent !== v.scene) q = q.parent;
          cad[n] = { y: yOf(o), topParent: q.name || q.type };
        }
      });
      r.cad = cad;
      return r;
    });
    console.log('=== 静态 ===');
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'tools.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
