// 流程一回归 + 复位恢复 + HMI 面板检查
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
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
(async () => {
  await new Promise(r => server.listen(9293, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 850 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9293/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));

  const camSet = async (tgt, h, pos) => {
    await pg.evaluate(({ tgt, h, pos }) => {
      const v = window.__twin, cam = v.camera;
      const d = Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]);
      cam.fov = 2 * Math.atan((h / 2) / d) * 180 / Math.PI;
      cam.updateProjectionMatrix();
      cam.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.controls.update();
      cam.lookAt(tgt[0], tgt[1], tgt[2]);
    }, { tgt, h, pos });
    await new Promise(r => setTimeout(r, 250));
  };
  const jump = (stage, seg, frac) => pg.evaluate(({ stage, seg, frac }) => {
    const fa = window.__twin.flowAction;
    if (!fa.active) fa.trigger();
    let g = 0;
    while (fa.active && g < 20000) {
      fa.update(0.05); g++;
      if (fa.stage === stage && fa.seg === seg) break;
      if (fa.stage > stage) break;
    }
    if (frac) {
      const durs = [1.6, 0.9, 0.8, 1.8, 0.8, 0.8, 1.8, 0.8, 0.6, 1.6, 0.8, 0.8, 1.8, 0.8, 0.8, 1.8, 0.9, 1.7];
      const d2 = [1.5, 0.9, 0.8, 1.8, 0.9, 0.8, 1.6, 0.9, 0.7, 1.9, 1.0, 0.8, 1.9, 1.0, 0.7, 1.6, 0.9, 0.8, 1.7, 0.9, 0.7, 1.8, 0.9, 1.7];
      fa.update((fa.stage === 0 ? durs : d2)[fa.seg] * frac);
    }
    return { stage: fa.stage, seg: fa.seg };
  }, { stage, seg, frac });

  // HMI 面板近景
  await pg.evaluate(() => { const v = window.__twin; if (v.labelLayer) v.labelLayer.style.display = 'none'; });
  await camSet([1.168, 2.056, -2.029], 0.62, [1.95, 2.32, -1.72]);
  await pg.screenshot({ path: ROOT + '/_p2c_hmi.png' });

  // 流程一：夹盒
  await jump(0, 4, 0.95);
  await camSet([-0.08, 2.20, -1.235], 0.85, [-0.82, 2.95, -0.55]);
  await pg.screenshot({ path: ROOT + '/_p2c_f1_grip.png' });

  // 流程一：放固定台
  await jump(0, 13, 0.95);
  await camSet([0.416, 2.16, 0.123], 0.85, [1.10, 2.86, 0.78]);
  await pg.screenshot({ path: ROOT + '/_p2c_f1_fix.png' });

  // 流程一结束时刻（box 里应仍是 2 个 mesh：盒体 + 盒盖）
  await jump(0, 17, 0.98);
  const mid = await pg.evaluate(() => {
    const fa = window.__twin.flowAction, THREE = window.__THREE;
    return {
      stage: fa.stage, seg: fa.seg,
      boxKids: fa.box.children.length,
      lidParent: fa.boxLid ? (fa.boxLid.parent && fa.boxLid.parent.name) : null,
      boxPos: fa.box.position.toArray().map(x => +x.toFixed(3)),
      lidVisible: fa.lid.visible, chipVisible: fa.chip.visible,
    };
  });
  console.log('流程一结束: ' + JSON.stringify(mid));

  // 跑完全部
  await jump(1, 23, 1.02);
  const done = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    return { active: fa.active, stage: fa.stage, seg: fa.seg, cycles: fa.cycleCount };
  });
  console.log('全部完成: ' + JSON.stringify(done));

  // 复位
  const after = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, fa = v.flowAction, L = [];
    fa.reset();
    v.scene.updateMatrixWorld(true);
    const f = x => (+x).toFixed(4);
    const box = o => { const b = new THREE.Box3().setFromObject(o); return '[' + f(b.min.y) + '~' + f(b.max.y) + ']'; };
    L.push('box kids=' + fa.box.children.length + ' y' + box(fa.box) + ' pos=' + fa.box.position.toArray().map(f));
    L.push('lid.visible=' + fa.lid.visible + ' kids=' + fa.lid.children.length);
    L.push('chip.visible=' + fa.chip.visible + ' kids=' + fa.chip.children.length);
    const st = v.stageChip;
    L.push('工装75 y' + box(st) + ' visible=' + st.visible + ' parent=' + (st.parent && st.parent.name));
    L.push('vac y' + box(fa.vac) + ' pos=' + fa.vac.position.toArray().map(f));
    L.push('tool y' + box(fa.tool) + ' pos=' + fa.tool.position.toArray().map(f));
    // 芯片台三只芯片 y 是否一致
    L.push('三芯片顶面: ' + ['工作台_工装75', '工作台_工装76', '工作台_工装77'].map(n => f(new THREE.Box3().setFromObject(v.root.getObjectByName(n)).max.y)).join(' / '));
    return L.join('\n');
  });
  console.log(after);
  await camSet([0.10, 2.20, -1.60], 1.5, [0.90, 2.95, -0.50]);
  await pg.screenshot({ path: ROOT + '/_p2c_reset.png' });
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
