// 第 75 轮补充：在「工件被吸/被夹/被压」三个阶段分别暂停 → 冻结 3 s → 续跑，检查
//  ① 冻结期间被搬运件也完全不动；② 续跑第 1 帧没有跳变；③ 三种中断都能跑完全流程。
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9253, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9253/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => +n.toFixed(5);
    const pos = o => { const p = new T.Vector3().setFromMatrixPosition(o.matrixWorld); return [p.x, p.y, p.z]; };
    const maxd = (A, B) => Math.max(...A.map((a, i) => Math.abs(a - B[i])));

    const snap = () => {
      v.scene.updateMatrixWorld(true);
      const j = [];
      for (let i = 1; i <= 6; i++) { const p = new T.Vector3().setFromMatrixPosition(fa.rigs['J' + i].matrixWorld); j.push(p.x, p.y, p.z); }
      return {
        j, box: pos(fa.box), lid: pos(fa.lid), chip: pos(fa.chip), heat: pos(fa.heatSink),
        tool: pos(fa.tool), vac: pos(fa.vac), valve: pos(fa.valve),
        grip: [fa.rigs.J6.getWorldPosition(new T.Vector3()).y],
        glue: [fa.glueProgress, fa.glue.scale.y, fa.glue.position.y],
        cyl: [fa.cylHead ? fa.cylHead.position.z : 0],
        t: fa.t, el: fa.elapsed, st: fa.stage, sg: fa.seg,
      };
    };

    // 逐字段求最大位移（关节 / 各件 / 胶 / 气缸）
    const walk = (A, B) => {
      let m = 0, where = '';
      for (const k of ['j', 'box', 'lid', 'chip', 'heat', 'tool', 'vac', 'valve', 'grip', 'glue', 'cyl']) {
        const d = maxd(A[k], B[k]); if (d > m) { m = d; where = k; }
      }
      return { m: +m.toFixed(6), where };
    };

    const points = [
      { name: '流程二 · 盒盖被吸盘吸住搬运', stage: 1, seg: 6, local: 0.5 },
      { name: '流程四 · 散热器被夹爪夹住搬运', stage: 3, seg: 13, local: 0.5 },
      { name: '流程五 · 吸盘下压压紧中', stage: 4, seg: 8, local: 0.4 },
    ];

    for (const P of points) {
      // 每次从零跑到指定暂停点
      fa.reset(); fa.trigger();
      let g = 0, ok = false;
      while (fa.active && g++ < 12000) {
        const s = fa.state();
        if (s.stage === P.stage && s.seg === P.seg && s.local >= P.local) { ok = true; break; }
        fa.update(0.02);
      }
      // 先量一帧「没有暂停时」的正常帧位移作为对照
      const N0 = snap();
      fa.update(0.02);
      const A = snap();
      const dNormal = walk(N0, A);

      fa.stop();
      for (let i = 0; i < 150; i++) fa.update(0.02);      // 冻结 3 s
      const B = snap();
      const dFreeze = walk(A, B);

      // 续跑：先用 dt=0 走一帧 —— 若状态真被复位，姿态会立刻跳到流程一开头，位移巨大。
      fa.trigger();
      fa.update(0);
      const C0 = snap();
      const dZero = walk(B, C0);
      // 再走一帧正常时间，和「正常帧位移」比对（仅作参考，位移会随相位略有变化）
      fa.update(0.02);
      const C = snap();
      const dJump = walk(C0, C);

      // 跑完
      let g2 = 0;
      while (fa.active && g2++ < 20000) fa.update(0.02);

      L.push(`【${P.name}】hit=${ok}  stage=${A.st}/seg=${A.sg} t=${f(A.t)} el=${f(A.el)}s`);
      L.push(`   暂停→冻结3s 最大位移 ${dFreeze.m} m (${dFreeze.where})  →  ${dFreeze.m === 0 ? '完全静止 ✓' : '仍在动 ✗'}`);
      L.push(`   续跑 dt=0 帧位移 ${dZero.m} m (${dZero.where})  →  ${dZero.m < 1e-6 ? '状态连续、无复位 ✓' : '疑似复位 ✗'}`);
      L.push(`   续跑 0.02s 帧位移 ${dJump.m} m（该段正常帧速 ${dNormal.m} m/帧，同相位下浮动正常）`);
      L.push(`   续跑后跑完：active=${fa.active} elapsed=${f(fa.elapsed)}s cycles=${fa.cycleCount}`);
    }
    return L;
  });

  out.forEach(l => console.log(l));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
