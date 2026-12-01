/* 第 118 轮 · 最终回归：五处落点 + 加载自检 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9560;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_fin_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1440, height: 900 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    const t0 = Date.now();
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    const loadMs = Date.now() - t0;
    await wait(1500);

    const res = await pg.evaluate((loadMs) => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
      const f = x => +x.toFixed(4);
      const P = (o) => [f(o.position.x), f(o.position.y), f(o.position.z)];

      const run = (stage, stopSeg, maxF = 8000) => {
        fa.active = false;
        fa.trigger();
        fa.stage = stage; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        let g = 0;
        while (fa.active && g++ < maxF) {
          fa.update(1 / 60);
          if (fa.stage !== stage) break;
          if (fa.seg >= stopSeg) break;
        }
        return fa.seg;
      };

      // 1) 流程一：盒子放上传送带
      let seg = run(0, 9);
      L.push(`流程一 段8末  seg=${seg}  盒子 ${JSON.stringify(P(fa.box))}`);

      // 2) 流程二：芯片放到传送带
      seg = run(1, 16);
      L.push(`流程二 段15末 seg=${seg}  芯片 ${fa.chip ? JSON.stringify(P(fa.chip)) : '(无)'}`);

      // 3) 流程四：散热器送到识别位（段 8 末）
      seg = run(3, 9);
      L.push(`流程四 段8末  seg=${seg}  散热器 ${fa.heat ? JSON.stringify(P(fa.heat)) : '(无)'}`);

      // 4) 流程八：盒子落上传送带（段 11 末）
      seg = run(7, 11);
      L.push(`流程八 段11末 seg=${seg}  盒子 ${JSON.stringify(P(fa.box))}`);

      // 5) 流程九：盒子送进方形区域（段 2 末）
      seg = run(8, 3);
      L.push(`流程九 段2末  seg=${seg}  盒子 ${JSON.stringify(P(fa.box))}`);

      // 6) 臂的落点姿态：流程一 beltGrip 时，法兰中心与摄像头包围盒的水平净距
      return {
        loadMs,
        meshes: v.meshes ? v.meshes.length : null,
        labels: v.labels ? v.labels.length : null,
        fps: v.fps ? Math.round(v.fps) : null,
        lines: L,
      };
    }, loadMs);

    console.log('加载', res.loadMs + 'ms', '件', res.meshes, '标签', res.labels, '帧率', res.fps);
    for (const l of res.lines) console.log(l);
    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
