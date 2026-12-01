/* probe_after.js —— 三处「法兰贴合」改动后的实测复验
 * 用真实的 setXxxMounted 走一遍，量：贴合缝（J6 原点 − 件顶面）、横向偏心、工具是否真的被带走
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9603;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_pa_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    pg.on('console', m => { const t = m.text(); if (/吸上法兰|贴合缝/.test(t)) console.log('  [page]', t); });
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
      const W2MM = 1000 / 2.386016545956327;
      const j6 = () => new T.Vector3(0, 0, 0).applyMatrix4(fa.rigs.J6.matrixWorld);
      const bbox = o => { const bb = new T.Box3().setFromObject(o); return { top: bb.max.y, cx: (bb.min.x + bb.max.x) / 2, cz: (bb.min.z + bb.max.z) / 2, y0: bb.min.y, y1: bb.max.y }; };

      const r = {};
      /* ① 夹爪（参照，已合格） */
      let grip = null; v.scene.traverse(o => { if (o.name === 'GRIP_SEATED') grip = o; });
      setP([0.1756, 0.8525, 0.3973]);
      let a = bbox(grip), p0 = j6();
      fa.setToolMounted(true); v.root.updateMatrixWorld(true);
      let m = bbox(grip), p1 = j6();
      r.grip = { pose: 'KF.toolGrip', seamMM: +((p0.y - a.top) * W2MM).toFixed(3), eccMM: +(Math.hypot(a.cx - p0.x, a.cz - p0.z) * W2MM).toFixed(3), liftedMM: +((m.top - a.top) * W2MM).toFixed(3) };
      fa.setToolMounted(false); v.root.updateMatrixWorld(true);

      /* ② 吸盘 */
      let cup = null; v.scene.traverse(o => { if (o.name === 'CUP_SEATED') cup = o; });
      setP([-0.0157, 0.8455, 0.4156]);
      a = bbox(cup); p0 = j6();
      fa.setVacMounted(true); v.root.updateMatrixWorld(true);
      m = bbox(cup);
      r.cup = { pose: 'KF2.vacIn', seamMM: +((p0.y - a.top) * W2MM).toFixed(3), eccMM: +(Math.hypot(a.cx - p0.x, a.cz - p0.z) * W2MM).toFixed(3), jumpMM: +((m.top - a.top) * W2MM).toFixed(3) };
      // 抬起 55 mm 后吸盘是否跟着走
      setP([-0.0157, 0.7119, 0.4443]); v.root.updateMatrixWorld(true);
      const m2 = bbox(cup);
      r.cup.riseWithFlangeMM = +((m2.top - a.top) * W2MM).toFixed(1);
      fa.setVacMounted(false); v.root.updateMatrixWorld(true);
      const back = bbox(cup);
      r.cup.homeErrMM = +((back.top - a.top) * W2MM).toFixed(3);

      /* ③ 点胶阀 */
      const vg = fa.valve;
      setP([-0.1701, 0.7099, 0.4231]);
      a = bbox(vg); p0 = j6();
      const topY = 2.29200;
      fa.setValveMounted(true); v.root.updateMatrixWorld(true);
      m = bbox(vg);
      const tp = fa.valveTip();
      r.valve = {
        pose: 'KF3.vlvGrip', found: !!vg, seamMM: +((p0.y - topY) * W2MM).toFixed(3),
        eccMM: +(Math.hypot(-0.63471 - p0.x, 0.87296 - p0.z) * W2MM).toFixed(3),
        jumpMM: +((m.y1 - a.y1) * W2MM).toFixed(3),
        tipLocal: fa.valveTipLocal ? fa.valveTipLocal.toArray().map(n => +n.toFixed(6)) : null,
        tipAtGrip: [+tp.x.toFixed(4), +tp.y.toFixed(4), +tp.z.toFixed(4)],
        tipSeamToDiscMM: +((tp.y - 1.80048) * W2MM).toFixed(2),
      };
      // 抬 160 mm 后阀是否跟着走
      setP([-0.1701, 0.5864, 0.4293]); v.root.updateMatrixWorld(true);
      const m3 = bbox(vg);
      r.valve.riseWithFlangeMM = +((m3.y1 - a.y1) * W2MM).toFixed(1);
      // 涂胶时针尖落点
      const GQ = [[1.3740, 0.4294, 0.6046], [1.3836, 0.4642, 0.5450], [1.3359, 0.4716, 0.5322], [1.3240, 0.4372, 0.5914]];
      r.valve.glueCorners = GQ.map(q => { setP(q); const t = fa.valveTip(); return [+t.x.toFixed(4), +t.y.toFixed(4), +t.z.toFixed(4)]; });
      setP([1.3544, 0.3774, 0.5562]); const t2 = fa.valveTip();
      r.valve.glueUp = [+t2.x.toFixed(4), +t2.y.toFixed(4), +t2.z.toFixed(4)];
      fa.setValveMounted(false); v.root.updateMatrixWorld(true);
      const backV = bbox(vg);
      r.valve.homeErrMM = +((backV.y1 - a.y1) * W2MM).toFixed(3);
      return r;
    });
    console.log(JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(__dirname, 'after.json'), JSON.stringify(out, null, 1));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
