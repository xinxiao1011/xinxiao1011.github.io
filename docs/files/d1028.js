// 从多个方向检验：盒子是否被别的件遮挡（射线第一命中）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const box = v.cassetteBox[0];
    const target = new THREE.Box3().setFromObject(box).getCenter(new THREE.Vector3());
    const dirs = [
      ['后上 (台后)', [0.102, 2.70, -1.86]],
      ['正上', [0.3004, 2.90, -1.2356]],
      ['前上', [0.3004, 2.60, -0.70]],
      ['左上', [-0.10, 2.70, -1.00]],
      ['右上', [0.70, 2.70, -1.00]],
      ['右侧', [0.85, 2.40, -1.24]],
    ];
    const res = [];
    for (const [name, pos] of dirs) {
      const rc = new THREE.Raycaster();
      const from = new THREE.Vector3(...pos);
      const dir = target.clone().sub(from).normalize();
      rc.set(from, dir);
      const hits = rc.intersectObject(v.scene, true).filter(h => h.object.visible && h.object.isMesh);
      const first = hits[0];
      res.push({ name, first: first ? first.object.name : null,
        dist: first ? +first.distance.toFixed(3) : null,
        isBox: first ? /补_盒台盒子/.test(first.object.name) : false,
        second: hits[1] ? hits[1].object.name : null });
    }
    return { target: target.toArray().map(x => +x.toFixed(3)), res,
      boxTop: +new THREE.Box3().setFromObject(v.cassetteBox[1]).max.y.toFixed(4) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
