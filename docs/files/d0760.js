// 第 100 轮：点击四颗实体按钮，验证功能映射（绿=启动 红=暂停 急停=复位 旋钮=自动/手动）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9291, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 860 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9291/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  // 先把镜头摆到面板正前方
  await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.setAnimationPlaying(false); v.setAutoRotate(false);
    const p = v.scene.getObjectByName('HMI_PANEL');
    const c = new THREE.Vector3(); p.getWorldPosition(c);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quaternion);
    v.camera.position.copy(c).add(n.multiplyScalar(1.3));
    v.controls.target.copy(c); v.controls.update(); v.camera.updateMatrixWorld(true);
  });
  await sleep(400);

  const pos = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const p = v.scene.getObjectByName('HMI_PANEL');
    const el = v.renderer.domElement, r = el.getBoundingClientRect();
    const out = {};
    p.traverse(o => {
      const k = o.userData && o.userData.hmiBtn;
      if (k && !out[k]) {
        const w = new THREE.Vector3(); o.getWorldPosition(w); w.project(v.camera);
        out[k] = [r.left + (w.x * 0.5 + 0.5) * r.width, r.top + (-w.y * 0.5 + 0.5) * r.height];
      }
    });
    const s = v.scene.getObjectByName('HMI_PANEL').children.find(o => o.userData && o.userData.hmiScreen);
    if (s) { const w = new THREE.Vector3(); s.getWorldPosition(w); w.project(v.camera); out._screen = [r.left + (w.x * 0.5 + 0.5) * r.width, r.top + (-w.y * 0.5 + 0.5) * r.height]; }
    return out;
  });
  console.log('button screen pos:', JSON.stringify(pos));

  const state = () => pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    const t = document.querySelector('.action-toast');
    return { active: !!fa.active, paused: !!fa.paused, stage: (fa.state && fa.state().stageName) || '', toast: t && t.style.display !== 'none' ? t.textContent.slice(0, 40) : '' };
  });

  const click = async (k) => { await pg.mouse.click(pos[k][0], pos[k][1]); await sleep(700); };

  console.log('初始       ', JSON.stringify(await state()));
  await click('start'); console.log('点绿键     ', JSON.stringify(await state()));
  await sleep(2200);
  console.log('2.9s 后    ', JSON.stringify(await state()));
  await click('stop'); console.log('点红键     ', JSON.stringify(await state()));
  await click('reset'); console.log('点急停     ', JSON.stringify(await state()));
  await click('auto'); console.log('转旋钮     ', JSON.stringify(await state()));
  await click('auto'); console.log('再转回来   ', JSON.stringify(await state()));
  await click('_screen'); console.log('点屏幕     ', JSON.stringify(await state()));

  console.log('JS 报错:', errs.length ? errs.join(' | ') : '无');
  await b.close(); server.close();
})();
