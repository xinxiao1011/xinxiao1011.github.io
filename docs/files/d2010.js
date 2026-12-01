/* verify119b.js —— 五处传送带落点全量实测
 *
 * 目的（回应「重新检查上一个任务中重新改的这些位置里还有没有同样的错误」）：
 *   把十条流程逐条跑完，记录所有「在传送带面上静止」的落点，
 *   检查 x 是否落在带面/槽中线（0.9149±3 mm）、z 是否在摄像头下方（0.760 一带）。
 *
 * 判据：某帧工件位置在带面足迹内（x 0.621~1.208 / z -0.161~1.662）、
 *       高度贴近带面（y 1.90~2.20）、且连续 8 帧不动 → 记为一次落点。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9564;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

const NAMES = ['流程一 上料装盒', '流程二 装夹爪', '流程三 点胶', '流程四 视觉检测', '流程五 装配压合',
  '流程六 加热固化', '流程七 二维码', '流程八 装盒', '流程九 下料', '流程十 分选'];

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_v119b_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1440, height: 900 });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);

    const all = await pg.evaluate(async (NAMES) => {
      const v = window.__twin, fa = v.flowAction;
      const IN = (x, z) => x > 0.60 && x < 1.23 && z > -0.20 && z < 1.70;
      const out = [];
      for (let s = 0; s < 10; s++) {
        fa.reset();
        await new Promise(r => setTimeout(r, 30));
        fa.trigger();
        fa.stage = s; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
        const objs = [{ n: 'box', o: fa.box }, { n: 'chip', o: fa.chip }, { n: 'heat', o: fa.heat }].filter(k => k.o);
        let prev = new Map(), still = new Map(), guard = 0, maxSeg = 0, seen = new Set();
        const rec = [];
        while (fa.active && guard++ < 40000) {
          fa.update(1 / 60);
          const segNow = fa.seg; if (segNow > maxSeg) maxSeg = segNow;
          for (const { n, o } of objs) {
            if (!o.visible) { prev.delete(n); still.delete(n); continue; }
            const p = o.position;
            const q = prev.get(n);
            if (q && Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6 && Math.abs(q.z - p.z) < 1e-6) {
              still.set(n, (still.get(n) || 0) + 1);
            } else still.set(n, 0);
            prev.set(n, { x: p.x, y: p.y, z: p.z });
            if ((still.get(n) || 0) === 8 && IN(p.x, p.z) && p.y > 1.90 && p.y < 2.25) {
              const key = n + '|' + p.x.toFixed(3) + '|' + p.z.toFixed(3);
              if (!seen.has(key)) {
                seen.add(key);
                rec.push({ obj: n, seg: segNow, x: +p.x.toFixed(4), y: +p.y.toFixed(4), z: +p.z.toFixed(4) });
              }
            }
          }
          if (fa.paused) break;
        }
        out.push({ stage: s, name: NAMES[s], maxSeg, rest: rec });
      }
      fa.reset();
      return out;
    }, NAMES);

    /* 汇总：每处落点与中线的偏差 */
    const CX = 0.9149, CZ = 0.760;
    const report = all.map(st => ({
      stage: st.stage, name: st.name, maxSeg: st.maxSeg,
      rest: st.rest.map(r => ({
        ...r,
        dxCenter: +((r.x - CX) * 1000).toFixed(1),   // mm 偏离带面/槽中线
        dzCam: +((r.z - CZ) * 1000).toFixed(1),      // mm 偏离摄像头正下方
      })),
    }));
    console.log(JSON.stringify({ points: report, errors: errs.length ? errs : 'none' }, null, 1));
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
