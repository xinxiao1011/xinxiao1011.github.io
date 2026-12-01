/* regression120.js —— 十条流程连跑回归（第 120 轮）
 * 检查：① 全程无 pageerror ② 十个 stage 都跑到 ③ 三件工具最终回到原位 ④ 全程关节无 NaN
 * ⑤ 记录流程三挂阀/涂胶、流程二挂吸盘时刻的世界高度，便于对比
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9610;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1800000, userDataDir: path.join(os.tmpdir(), 'wb_rg_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 640 });
    const errs = [];
    pg.on('pageerror', e => { errs.push(e.message); console.log('[pageerror]', e.message); });
    pg.on('console', m => { const t = m.text(); if (/吸上法兰|贴合缝|NaN|错误|Error/.test(t)) console.log('  [page]', t); });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const L = [];
      let grip = null, cup = null;
      v.scene.traverse(o => { if (o.name === 'GRIP_SEATED') grip = o; if (o.name === 'CUP_SEATED') cup = o; });
      const vg = fa.valve;
      const homeOf = o => { o.updateMatrixWorld(true); const m = o.matrixWorld.elements; return m.slice(); };
      const h0 = { grip: homeOf(grip), cup: homeOf(cup), valve: homeOf(vg) };
      const cmp = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
      const start = fa.trigger();
      L.push('trigger=' + start);
      let guard = 0, lastStage = -1, lastSeg = -1;
      const marks = [];
      let nan = 0;
      while (fa.active && guard < 120000) {
        fa.update(1 / 60);
        if (fa.stage !== lastStage) {
          lastStage = fa.stage; lastSeg = fa.seg;
          L.push('  stage ' + (fa.stage + 1) + ' @frame ' + guard);
        }
        if ((fa.stage === 2 || fa.stage === 1) && fa.seg !== lastSeg) {
          if (fa.valveHeld && fa.stage === 2) {
            v.root.updateMatrixWorld(true);
            const p = fa.rigs.J6.getWorldPosition(new T.Vector3());
            marks.push('  流程三 挂阀 j6y=' + p.y.toFixed(5) + ' 针尖=' + fa.valveTip().toArray().map(n => n.toFixed(3)).join(','));
          }
          if (fa.vacHeld && fa.stage === 1) {
            v.root.updateMatrixWorld(true);
            const p = fa.rigs.J6.getWorldPosition(new T.Vector3());
            marks.push('  流程二 挂吸盘 j6y=' + p.y.toFixed(5));
          }
        }
        lastSeg = fa.seg;
        const j = fa.rigs.J6.getWorldPosition(new T.Vector3());
        if (!isFinite(j.x) || !isFinite(j.y) || !isFinite(j.z)) nan++;
        guard++;
      }
      const uniq = [...new Set(marks)];
      return {
        frames: guard, activeEnd: fa.active, nanFrames: nan,
        stages: L.filter(s => /stage/.test(s)),
        marks: uniq,
        back: {
          gripMM: +(cmp(h0.grip, homeOf(grip)) * 419.1).toFixed(3),
          cupMM: +(cmp(h0.cup, homeOf(cup)) * 419.1).toFixed(3),
          valveMM: +(cmp(h0.valve, homeOf(vg)) * 419.1).toFixed(3),
        },
        logs: L,
      };
    });
    console.log(JSON.stringify(out, null, 1));
    console.log('pageerrors:', errs.length, errs.slice(0, 3));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
