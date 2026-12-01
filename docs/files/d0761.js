// 第 100 轮：HMI 面板多视角出图 + 报错捕获
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9271, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 1000 });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('[' + m.type() + '] ' + m.text()); });
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9271/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const views = JSON.parse(process.argv[2] || '[]');
  for (const v of views) {
    await pg.evaluate((v) => {
      const THREE = window.__THREE, tw = window.__twin;
      if (!window.__hudHidden) {
        const st = document.createElement('style');
        st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
        document.head.appendChild(st);
        const stage = document.getElementById('stage');
        if (stage) {
          stage.style.position = 'fixed';
          stage.style.left = '0'; stage.style.top = '0';
          stage.style.width = '1360px'; stage.style.height = '880px';
          stage.style.zIndex = '1';
        }
        window.__hudHidden = true;
      }
      if (tw._fit) tw._fit();
      tw.setAnimationPlaying(false); tw.setAutoRotate(false); tw.toggleLabels(false);
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      const p = tw.scene.getObjectByName('HMI_PANEL');
      const c = new THREE.Vector3(); p.getWorldPosition(c);
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.quaternion);
      let dir;
      if (v.mode === 'fill') {
        // 让白色面板正好铺满画面（上下留 6%），便于跟实体照片做同比例对比
        dir = n.clone();
        const asp = tw.camera.aspect || 1.55;
        const halfW = 0.742 / 2 * 1.04;
        v.dist = halfW / (Math.tan((v.fov || 30) * Math.PI / 360) * asp);
      }
      if (v.mode === 'fill' || v.mode === 'front') dir = n.clone();
      else if (v.mode === 'iso') dir = n.clone().add(up.clone().multiplyScalar(0.55)).add(new THREE.Vector3(0, 0, 0.35).applyQuaternion(p.quaternion));
      else dir = new THREE.Vector3(...v.dir).normalize();
      tw.camera.fov = v.fov || 34; tw.camera.updateProjectionMatrix();
      tw.camera.position.copy(c).add(dir.normalize().multiplyScalar(v.dist || 1.5));
      tw.controls.target.copy(c).add(new THREE.Vector3(0, 0, 0).applyQuaternion(p.quaternion));
      if (v.target) tw.controls.target.copy(new THREE.Vector3(v.target[0], v.target[1], v.target[2]));
      tw.controls.update(); tw.camera.updateMatrixWorld(true);
      tw.renderer.render(tw.scene, tw.camera);
      // 输出白面板四角在画布上的像素坐标，供 Python 精确裁切
      const plate = p.children.find(o => o.geometry && o.geometry.type === 'BoxGeometry');
      plate.updateWorldMatrix(true, false);
      if (!plate.geometry.boundingBox) plate.geometry.computeBoundingBox();
      const bb = plate.geometry.boundingBox.clone();   // 用局部盒再乘 matrixWorld，否则旋转会把 AABB 撑大
      const cw = tw.renderer.domElement.width, ch = tw.renderer.domElement.height;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < 8; i++) {
        const pt = new THREE.Vector3(
          i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z)
          .applyMatrix4(plate.matrixWorld);
        pt.project(tw.camera);
        const sx = (pt.x * 0.5 + 0.5) * cw, sy = (-pt.y * 0.5 + 0.5) * ch;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
        y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      window.__plateBox = [x0, y0, x1, y1, cw, ch];
    }, v);
    const pb = await pg.evaluate(() => window.__plateBox);
    fs.writeFileSync(path.join(ROOT, '_hmi', v.name + '_box.json'), JSON.stringify(pb));
    await new Promise(r => setTimeout(r, 400));
    const el = await pg.$('canvas');
    await el.screenshot({ path: path.join(ROOT, '_checks', v.name + '.png') });
    console.log('shot', v.name);
  }
  console.log('ERRORS:', errs.length ? '\n' + errs.join('\n') : 'none');
  await b.close(); server.close();
})();
