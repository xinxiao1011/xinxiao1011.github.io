/* 第 155 轮 i：特写两条传送带的端部与中段，看清「带面」到底是凸条还是凹槽 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 800));

  const shots = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = {};
    const cv = document.createElement('canvas');
    const rn = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    rn.setSize(1200, 700, false);
    rn.outputColorSpace = T.SRGBColorSpace;
    rn.setClearColor(0x1a2430, 1);

    const build = (node) => {
      const o = v.scene.getObjectByName(node);
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.computeBoundingBox();
      const sc = new T.Scene();
      sc.add(new T.HemisphereLight(0xffffff, 0x334455, 1.8));
      const dl = new T.DirectionalLight(0xffffff, 2.4); dl.position.set(2, 5, 3); sc.add(dl);
      const dl2 = new T.DirectionalLight(0xffffff, 0.8); dl2.position.set(-3, 2, -3); sc.add(dl2);
      const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xc4c9cd, roughness: 0.45, metalness: 0.2, flatShading: true }));
      sc.add(mesh);
      return { sc, bb: g.boundingBox };
    };
    const shootAt = (sc, pos, tgt, fov, name) => {
      const cam = new T.PerspectiveCamera(fov, 1200 / 700, 0.005, 60);
      cam.position.copy(pos); cam.lookAt(tgt); cam.updateMatrixWorld(true);
      rn.render(sc, cam);
      out[name] = cv.toDataURL('image/png');
    };

    const V = (x, y, z) => new T.Vector3(x, y, z);

    // 台面04（世界系，已掉头）：dev(x,y,z) → world(−z, y, x)
    const a = build('工作台_台面04');
    shootAt(a.sc, V(-0.45, 2.35, 1.35), V(-0.75, 2.01, 1.35), 26, 'c04_endzoom');
    shootAt(a.sc, V(-0.75, 2.30, 0.35), V(-0.75, 2.01, 0.75), 26, 'c04_midzoom');

    const c = build('工作台_台面09');
    shootAt(c.sc, V(-2.06, 2.30, -1.55), V(-2.18, 2.02, -1.30), 22, 'c09_endzoom');
    shootAt(c.sc, V(-2.18, 2.28, -0.40), V(-2.18, 2.02, -0.40), 22, 'c09_midzoom');
    return out;
  });

  for (const [k, v] of Object.entries(shots)) {
    fs.writeFileSync('tools/qa/_scratch/round155/' + k + '.png', Buffer.from(v.split(',')[1], 'base64'));
  }
  console.log(Object.keys(shots).join(' '));
  await b.close();
})();
