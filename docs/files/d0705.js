// 出图 + 叠加半透明包围盒（第 102 轮：定夹爪的挖除范围）
// node tools/qa/_grip102_region.js '[{"name":"r1","at":[-0.19,1.92,0.96],"dist":0.55,"dir":[0.55,0.18,0.82],"boxes":[[-0.268,1.775,0.888],[-0.118,2.076,1.038]]}]'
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
  await new Promise(r => server.listen(9315, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9315/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const views = JSON.parse(process.argv[2] || '[]');
  for (const v of views) {
    await pg.evaluate((vs) => {
      const v = JSON.parse(vs);
      const THREE = window.__THREE, tw = window.__twin;
      if (!window.__hudHidden) {
        const st = document.createElement('style');
        st.textContent = '#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
        document.head.appendChild(st);
        const stage = document.getElementById('stage');
        if (stage) { stage.style.position = 'fixed'; stage.style.left = '0'; stage.style.top = '0'; stage.style.width = '1100px'; stage.style.height = '900px'; stage.style.zIndex = '1'; }
        window.__hudHidden = true;
      }
      tw.setAnimationPlaying(false); tw.setAutoRotate(false);
      // 清掉上一轮的叠加盒
      for (const o of (window.__ovBoxes || [])) o.parent && o.parent.remove(o);
      window.__ovBoxes = [];
      tw.scene.traverse(o => { if (o.isMesh) o.visible = true; });
      for (const nm of (v.hide || [])) { const o = tw.scene.getObjectByName(nm); if (o) o.visible = false; }
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      document.querySelectorAll('.label3d').forEach(e => { e.style.display = 'none'; });
      for (const bx of (v.boxes || [])) {
        const bb = new THREE.Box3(new THREE.Vector3(...bx[0]), new THREE.Vector3(...bx[1]));
        const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
        const geo = new THREE.BoxGeometry(sz.x, sz.y, sz.z);
        const mat = new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.22, depthWrite: false });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(c);
        mesh.renderOrder = 999;
        tw.scene.add(mesh);
        const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xff2d55 }));
        line.position.copy(c);
        tw.scene.add(line);
        window.__ovBoxes.push(mesh, line);
      }
      const target = new THREE.Vector3(...(v.at || [-0.19, 1.9, 0.96]));
      const dir = new THREE.Vector3(...(v.dir || [0.5, 0.1, 0.85])).normalize();
      tw.camera.position.copy(target).addScaledVector(dir, v.dist || 0.5);
      tw.camera.lookAt(target);
      tw.camera.near = 0.01;
      tw.camera.updateProjectionMatrix();
      tw.controls.target.copy(target);
      tw.controls.update();
      tw.renderer.render(tw.scene, tw.camera);
    }, JSON.stringify(v));
    await pg.screenshot({ path: path.join(ROOT, '_checks', v.name + '.png') });
    console.log('shot', v.name);
  }
  if (errs.length) console.log(errs.slice(0, 6).join('\n'));
  await b.close(); server.close();
})();
