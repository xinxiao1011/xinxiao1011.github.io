/* probe_before.js —— 改之前：三处「吸取」那一刻法兰面与盘面的真实关系
 * 判据：seam = J6 原点 y − 盘顶 y（正=有缝，负=陷进去）；ecc = J6 轴心到盘心的水平距离
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9587;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_bf_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const res = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, MM = 1 / 0.00238555;
      const DOCK = {
        grip: { nm: '末端放置台_夹爪01', top: 2.12740, cx: -0.20523, cz: 0.86743 },
        cup: { nm: '末端放置台_吸盘01_alu', top: 2.12812, cx: -0.44224, cz: 0.87056 },
        valve: { nm: '喷胶阀 · 安装盘', top: 2.29200, cx: -0.63471, cz: 0.87296 },
      };
      const out = [];
      // 三处各自的挂载标志与所在流程
      const CASES = [
        { key: 'grip', stage: 0, flag: 'toolHeld', label: '流程一 吸夹爪' },
        { key: 'cup', stage: 1, flag: 'vacHeld', label: '流程二 吸吸盘' },
        { key: 'valve', stage: 2, flag: 'valveHeld', label: '流程三 吸点胶阀' },
      ];
      for (const c of CASES) {
        const d = DOCK[c.key];
        fa.reset();
        fa.trigger(); fa.stage = c.stage; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        let g = 0, shot = null;
        while (fa.active && g++ < 30000) {
          const before = fa[c.flag];
          fa.update(1 / 60);
          if (!before && fa[c.flag]) {           // 刚挂上这一帧
            v.root.updateMatrixWorld(true);
            const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
            // 目标件当前顶面（挂上后可能被 attach 走了，用常量 + 当前位置兜底）
            shot = {
              seg: fa.seg, el: +fa.elapsed.toFixed(2),
              j6: [+j6.x.toFixed(5), +j6.y.toFixed(5), +j6.z.toFixed(5)],
              seamMM: +((j6.y - d.top) * MM).toFixed(2),
              eccMM: +(Math.hypot(j6.x - d.cx, j6.z - d.cz) * MM).toFixed(2),
            };
            break;
          }
          if (fa.stage !== c.stage) break;
        }
        out.push({ label: c.label, key: c.key, disk: d, at: shot });
      }
      return out;
    });
    for (const r of res) console.log(JSON.stringify(r));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
