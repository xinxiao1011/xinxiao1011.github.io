// 订单看板 ↔ 统一流程 联动验证 + 夹爪停放位 / 识别扫描效果
// node order_link.js
const puppeteer = require('puppeteer-core'), path = require('path'),
  http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9207, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e)));
  pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console: ' + m.text()); });
  await pg.goto('http://127.0.0.1:9207/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await sleep(800);

  // ---- ① 初始：看板待机（第 44 轮起台面不再有夹爪替身，夹爪常驻机械臂）----
  const init = await pg.evaluate(async () => {
    const THREE = window.__THREE, v = window.__twin, o = window.__orders;
    const si = v.flowAction.standIn;
    const bb = si ? new THREE.Box3().setFromObject(si) : null;
    return {
      mode: o.mode, stepIdx: o.stepIdx,
      stepText: document.getElementById('ord-step').textContent,
      src: document.getElementById('ord-src').textContent,
      standInVisible: si ? si.visible : false,
      standInMinY: bb ? +bb.min.y.toFixed(4) : null,
      standInXZ: bb ? [+((bb.min.x + bb.max.x) / 2).toFixed(3), +((bb.min.z + bb.max.z) / 2).toFixed(3)] : null,
      standInSize: bb ? bb.getSize(new THREE.Vector3()).toArray().map(n => +n.toFixed(3)) : null,
      armGripVisible: v.flowAction.gripMounted,
      units: o.totalUnits, cycles: v.flowAction.cycleCount,
    };
  });
  console.log('INIT  :', JSON.stringify(init));
  await pg.screenshot({ path: path.join(ROOT, '_checks/link_init.png') });

  // ---- ② 点 HMI 面板「启动」 ----
  const pos = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const m = v.flowPanel.mesh;
    const ux = (14 + 118) / 2 / 560, uy = 1 - (62 + 150) / 2 / 220;
    const p = new THREE.Vector3((ux - 0.5) * 0.52, (uy - 0.5) * 0.20, 0).applyMatrix4(m.matrixWorld).project(v.camera);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
  });
  await pg.mouse.move(pos.x, pos.y); await pg.mouse.down(); await pg.mouse.up();
  await sleep(300);

  // ---- ③ 实时采样：看板工序是否严格跟着动作段走 ----
  const samples = [];
  let scanShot = false;
  for (let k = 0; k < 160; k++) {
    const s = await pg.evaluate(() => {
      const v = window.__twin, a = v.flowAction, o = window.__orders;
      return {
        seg: a.active ? a.seg : -1, mode: o.mode, stepIdx: o.stepIdx,
        takt: document.getElementById('ord-takt').textContent,
        scan: !!a.scan.visible, units: o.totalUnits, cycles: a.cycleCount,
        standIn: a.standIn ? a.standIn.visible : false, grip: a.gripMounted,
        hl: [...document.querySelectorAll('.lb.is-flow')].map(e => e.dataset.tag).join(','),
      };
    });
    samples.push(s);
    if (!scanShot && s.scan) { await pg.screenshot({ path: path.join(ROOT, '_checks/link_scan.png') }); scanShot = true; }
    if (s.seg < 0 && k > 4) break;
    await sleep(150);
  }

  // 段 → 工序 映射核对
  // 说明：看板每 100 ms 刷一次、动作每帧推进，采样跨在段边界上时看板会滞后一格，
  // 因此逐样本允许「本工序 或 上一工序」；另按段取众数做严格核对。
  const MAP = [[0, 2, 0], [3, 5, 1], [6, 8, 2], [9, 9, 3], [10, 12, 4], [13, 13, 5], [14, 14, 6]];
  const mapOf = seg => { const r = MAP.find(([a, c]) => seg >= a && seg <= c); return r ? r[2] : -1; };
  const bad = [];
  for (const s of samples) {
    if (s.seg < 0) continue;
    const want = mapOf(s.seg), prev = s.seg > 0 ? mapOf(s.seg - 1) : want;
    if (s.stepIdx !== want && s.stepIdx !== prev) bad.push({ seg: s.seg, got: s.stepIdx, want });
  }
  const bySeg = {};
  for (const s of samples) { if (s.seg < 0) continue; (bySeg[s.seg] = bySeg[s.seg] || []).push(s.stepIdx); }
  const modes = Object.entries(bySeg).map(([seg, arr]) => {
    const cnt = {}; arr.forEach(v => cnt[v] = (cnt[v] || 0) + 1);
    const mode = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
    return { seg: +seg, mode: +mode, want: mapOf(+seg), ok: +mode === mapOf(+seg), n: arr.length };
  });
  const modesBad = modes.filter(m => !m.ok);
  const seenModes = [...new Set(samples.map(s => s.mode))];
  const seenSegs = [...new Set(samples.map(s => s.seg))].filter(x => x >= 0);
  console.log('SAMPLE:', JSON.stringify({
    n: samples.length, modes: seenModes, seenSegs,
    allSegsCovered: seenSegs.length === 15,
    mapped: bad.length === 0 && modesBad.length === 0, bad, modesBad,
    scanEverOn: samples.some(s => s.scan),
    standInHiddenWhileHeld: samples.filter(s => s.seg >= 1 && s.seg <= 13).every(s => !s.standIn),
    hlTags: [...new Set(samples.map(s => s.hl))],
    taktLast: samples[samples.length - 1].takt,
    unitsEnd: samples[samples.length - 1].units, cyclesEnd: samples[samples.length - 1].cycles,
  }));

  // ---- ④ 收尾：看板回到待机、夹爪替身回台面 ----
  await sleep(1200);
  const after = await pg.evaluate(() => {
    const v = window.__twin, o = window.__orders;
    return {
      mode: o.mode, stepText: document.getElementById('ord-step').textContent,
      units: o.totalUnits, done: o.current.done, cycles: v.flowAction.cycleCount,
      standInVisible: v.flowAction.standIn ? v.flowAction.standIn.visible : false, gripMounted: v.flowAction.gripMounted,
      scan: v.flowAction.scan.visible, hl: document.querySelectorAll('.lb.is-flow').length,
    };
  });
  console.log('AFTER :', JSON.stringify(after));
  await pg.screenshot({ path: path.join(ROOT, '_checks/link_after.png') });

  console.log('ERRORS:', JSON.stringify(errs));
  await b.close(); server.close();
})();
