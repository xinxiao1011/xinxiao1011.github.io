// 第 75 轮：验证「暂停 = 全部件原地冻结，不复位」
// ① 数值：快进到流程四「随带输送」中段 → 暂停 → 空转 8 s → 逐项比对（应当 0 位移）
// ② 续跑：再点「启动」→ 从同一 seg/t 继续 → 跑到结束
// ③ 真实点击：面板红色「暂停」按钮 → 冻结 → 绿色「启动」按钮 → 继续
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
  await new Promise(r => server.listen(9252, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9252/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  /* ---------------- ① / ② 快进 + 冻结比对 + 续跑 ---------------- */
  const out = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = n => +n.toFixed(5);
    const wp = o => { const p = new T.Vector3().setFromMatrixPosition(o.matrixWorld); return [+p.x.toFixed(5), +p.y.toFixed(5), +p.z.toFixed(5)]; };

    // 冻结快照：关节 + 所有可动件世界位置 + 皮带相位 + 流程计时
    const snap = () => {
      v.scene.updateMatrixWorld(true);
      const js = {};
      for (let i = 1; i <= 6; i++) {
        const q = fa.rigs['J' + i].getWorldQuaternion(new T.Quaternion());
        js['J' + i] = [+q.x.toFixed(6), +q.y.toFixed(6), +q.z.toFixed(6), +q.w.toFixed(6)];
      }
      return {
        joints: js,
        box: wp(fa.box), lid: wp(fa.lid), chip: wp(fa.chip), heat: wp(fa.heatSink),
        tool: wp(fa.tool), vac: wp(fa.vac),
        belt: (v.belt ? v.belt.groups.map(g => +g.g.position.z.toFixed(5)) : []),
        grip: +(fa.gripPoint ? 1 : 1) * (+(fa.rigs.J6.getWorldPosition(new T.Vector3()).y.toFixed(5))),
        t: +fa.t.toFixed(5), seg: fa.seg, stage: fa.stage, elapsed: +fa.elapsed.toFixed(5),
        heatY: +fa.heat.position.y.toFixed(5), cyl: +(fa.cylHead ? fa.cylHead.position.z.toFixed(5) : 0),
      };
    };
    const diff = (A, B) => {
      const bad = [];
      const cmp = (k, a, b) => {
        if (Array.isArray(a)) { a.forEach((x, i) => { if (Math.abs(x - b[i]) > 0) bad.push(`${k}[${i}] ${x} → ${b[i]}`); }); }
        else if (typeof a === 'number') { if (Math.abs(a - b) > 0) bad.push(`${k} ${a} → ${b}`); }
        else if (a && typeof a === 'object') { for (const kk of Object.keys(a)) cmp(`${k}.${kk}`, a[kk], b[kk]); }
        else if (a !== b) bad.push(`${k} ${a} → ${b}`);
      };
      for (const k of Object.keys(A)) cmp(k, A[k], B[k]);
      return bad;
    };

    /* —— 全流程从零跑，快进到「流程四 seg7 随带输送」中段 —— */
    fa.reset();
    fa.trigger();
    const dt = 0.02;
    let guard = 0, hit = false;
    while (fa.active && guard++ < 8000) {
      const st = fa.state();
      if (st.stage === 3 && st.seg === 7 && st.local >= 0.45) { hit = true; break; }
      fa.update(dt);
    }
    L.push(`快进到中断点 hit=${hit}  stage=${fa.stage} seg=${fa.seg} local=${f(fa.t / 3.8)} elapsed=${f(fa.elapsed)}s`);
    L.push(`皮带 running=${!(v.belt.paused)}  散热器 y=${f(fa.heat.position.y)} z=${f(fa.heat.position.z)}`);

    const A = snap();
    const okPause = fa.stop();
    L.push(`stop() 返回 ${okPause}  active=${fa.active} paused=${fa.paused}  皮带 paused=${v.belt.paused}  beltWasRunning=${fa.beltWasRunning}`);
    const A2 = snap();
    L.push(`暂停瞬间比对（应无差）：${diff(A, A2).length ? diff(A, A2).join(' | ') : '0 项变化'}`);

    /* —— 冻结期间空转 8 s（400 帧）—— */
    for (let i = 0; i < 400; i++) fa.update(dt);
    const B = snap();
    const d = diff(A, B);
    L.push(`冻结 8 s 后比对：${d.length ? '★ ' + d.slice(0, 8).join(' | ') : '0 项变化（完全静止）'}`);
    L.push(`冻结中 state：active=${fa.state().active} paused=${fa.state().paused} seg=${fa.state().seg} elapsed=${f(fa.elapsed)}`);

    /* —— 皮带是否真的没走 —— */
    if (v.belt && v.belt.groups.length) {
      L.push(`皮带 z 相位：${A.belt.slice(0, 3).join(', ')} → ${B.belt.slice(0, 3).join(', ')}`);
    }

    /* —— 再点启动 = 继续 —— */
    const segBefore = fa.seg, tBefore = fa.t, elBefore = fa.elapsed;
    const okRes = fa.trigger();
    L.push(`续跑 trigger() 返回 ${okRes}  active=${fa.active} paused=${fa.paused}  seg ${segBefore}→${fa.seg}  t 保持=${f(fa.t)}（原 ${f(tBefore)}）elapsed 保持=${f(fa.elapsed)}（原 ${f(elBefore)}）`);
    L.push(`续跑后皮带 running=${!(v.belt.paused)}`);

    for (let i = 0; i < 40; i++) fa.update(dt);
    const C = snap();
    L.push(`续跑 0.8 s 后：seg=${fa.seg} t=${f(fa.t)} elapsed=${f(fa.elapsed)}  散热器 z ${A.heat[2]} → ${C.heat[2]}（应继续增大）`);

    /* —— 一路跑到结束 —— */
    let g2 = 0;
    while (fa.active && g2++ < 20000) fa.update(dt);
    v.scene.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(fa.heatSink);
    L.push(`--- 结束 active=${fa.active} paused=${fa.paused} cycles=${fa.cycleCount} elapsed=${f(fa.elapsed)}s`);
    L.push(`终态 散热器 bb y ${f(hb.min.y)}~${f(hb.max.y)}  x ${f(hb.min.x)}~${f(hb.max.x)}  z ${f(hb.min.z)}~${f(hb.max.z)}`);
    L.push(`终态 吸盘 挂接=${fa.vacHeld} pos=(${f(fa.vac.position.x)},${f(fa.vac.position.y)},${f(fa.vac.position.z)})  夹爪挂接=${fa.toolHeld} 压紧 k=${f(fa.bondPress)}`);
    return L;
  });

  out.forEach(l => console.log(l));

  /* ---------------- ③ 真实点击：暂停 / 继续 ---------------- */
  const clickBtn = async (key) => {
    const pt = await pg.evaluate((k) => {
      const v = window.__twin, T = window.__THREE, cam = v.camera;
      const btn = (v._hmiBtns || []).find(x => x.userData.hmiBtn === k);
      btn.updateWorldMatrix(true, false);
      const p = new T.Vector3(); btn.getWorldPosition(p);
      const r = v.renderer.domElement.getBoundingClientRect();
      p.project(cam);
      return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top };
    }, key);
    await pg.mouse.move(pt.x, pt.y); await wait(120);
    await pg.mouse.down(); await wait(70); await pg.mouse.up(); await wait(300);
    return pt;
  };

  console.log('--- 真实点击 ---');
  await pg.evaluate(() => { const v = window.__twin; v.flowAction.reset(); v.setAutoRotate(false); });
  await wait(600);
  // 相机对准面板，保证按钮可见可点
  await pg.evaluate(() => {
    const v = window.__twin, c = v.camera;
    c.fov = 30; c.updateProjectionMatrix(); c.position.set(2.55, 2.35, -0.75);
    v.controls.target.set(1.168, 2.056, -2.029); v.controls.update();
    c.lookAt(1.168, 2.056, -2.029); c.updateMatrixWorld(true);
  });
  await wait(400);
  console.log('启动按钮 ' + JSON.stringify(await clickBtn('start')));
  // 真实时间跑 6 s（进入流程一前段），再点暂停
  await wait(6000);
  const s1 = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const p = new T.Vector3().setFromMatrixPosition(fa.rigs.J6.matrixWorld);
    return { a: fa.active, pz: +p.z.toFixed(4), st: fa.stage, sg: fa.seg, el: +fa.elapsed.toFixed(2),
             box: fa.box.position.toArray().map(n => +n.toFixed(4)) };
  });
  console.log('暂停前 ' + JSON.stringify(s1));
  console.log('暂停按钮 ' + JSON.stringify(await clickBtn('stop')));
  await pg.screenshot({ path: path.join(ROOT, '_checks/pa75_paused.png') });
  const s2 = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const p = new T.Vector3().setFromMatrixPosition(fa.rigs.J6.matrixWorld);
    return { a: fa.active, pau: fa.paused, pz: +p.z.toFixed(4), st: fa.stage, sg: fa.seg, el: +fa.elapsed.toFixed(2),
             box: fa.box.position.toArray().map(n => +n.toFixed(4)), hmi: window.__twin.lastHmi || '' };
  });
  console.log('暂停瞬间 ' + JSON.stringify(s2));
  // 真实等待 4 s，看是否还在动
  await wait(4000);
  const s3 = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const p = new T.Vector3().setFromMatrixPosition(fa.rigs.J6.matrixWorld);
    return { a: fa.active, pau: fa.paused, pz: +p.z.toFixed(4), st: fa.stage, sg: fa.seg, el: +fa.elapsed.toFixed(2),
             box: fa.box.position.toArray().map(n => +n.toFixed(4)) };
  });
  console.log('暂停 4 s 后 ' + JSON.stringify(s3));
  console.log(`冻结判定：J6.z ${s2.pz} → ${s3.pz}（${s2.pz === s3.pz ? '不动 ✓' : '仍在动 ✗'}），elapsed ${s2.el} → ${s3.el}（${s2.el === s3.el ? '不走 ✓' : '仍在走 ✗'}）`);

  // 再点启动 → 继续
  console.log('继续按钮 ' + JSON.stringify(await clickBtn('start')));
  await wait(3000);
  const s4 = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const p = new T.Vector3().setFromMatrixPosition(fa.rigs.J6.matrixWorld);
    return { a: fa.active, pau: fa.paused, pz: +p.z.toFixed(4), st: fa.stage, sg: fa.seg, el: +fa.elapsed.toFixed(2) };
  });
  console.log('继续 3 s 后 ' + JSON.stringify(s4));
  console.log(`续跑判定：elapsed ${s3.el} → ${s4.el}（${s4.el > s3.el ? '已继续 ✓' : '未继续 ✗'}），stage/seg ${s3.st}/${s3.sg} → ${s4.st}/${s4.sg}`);

  // 复位一次，确认复位仍然正常
  console.log('复位按钮 ' + JSON.stringify(await clickBtn('reset')));
  await wait(800);
  const s5 = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    return { a: fa.active, pau: fa.paused, st: fa.stage, el: +fa.elapsed.toFixed(2), hmi: (document.querySelector('.hmi-state') || {}).textContent || '' };
  });
  console.log('复位后 ' + JSON.stringify(s5));
  await pg.screenshot({ path: path.join(ROOT, '_checks/pa75_reset.png') });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
