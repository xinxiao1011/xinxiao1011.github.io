/* 第 155 轮 f：用离屏渲染单独看两条传送带（克隆几何 + 新渲染器，不干扰主循环） */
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
  await new Promise(r => setTimeout(r, 1000));

  const shots = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = {};
    const cv = document.createElement('canvas');
    const rn = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    rn.setSize(1200, 700, false);
    rn.outputColorSpace = T.SRGBColorSpace;
    rn.setClearColor(0x1a2430, 1);

    const shoot = (node, views) => {
      const o = v.scene.getObjectByName(node);
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.computeBoundingBox();
      const bb = g.boundingBox, c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3());
      const r = 0.5 * Math.hypot(s.x, s.y, s.z);

      const sc = new T.Scene();
      sc.add(new T.HemisphereLight(0xffffff, 0x445566, 2.2));
      const dl = new T.DirectionalLight(0xffffff, 2.0); dl.position.set(3, 6, 4); sc.add(dl);
      const dl2 = new T.DirectionalLight(0xffffff, 0.9); dl2.position.set(-4, 3, -3); sc.add(dl2);
      const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xb9bfc4, roughness: 0.55, metalness: 0.15 }));
      sc.add(mesh);
      // 参考地面网格
      const cam = new T.PerspectiveCamera(35, 1200 / 700, 0.01, 100);
      for (const [name, az, el] of views) {
        const dist = r * 1.35 / Math.sin(17.5 * Math.PI / 180) * 0.78;
        const dir = new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
        cam.position.copy(c).addScaledVector(dir, dist);
        cam.lookAt(c); cam.updateMatrixWorld(true);
        rn.render(sc, cam);
        out[name] = cv.toDataURL('image/png');
      }
    };

    shoot('工作台_台面04', [
      ['a04_top', -Math.PI / 2, 1.5],
      ['a04_iso', -2.3, 0.5],
      ['a04_iso2', -0.85, 0.42],
      ['a04_end', Math.PI, 0.22],
    ]);
    shoot('工作台_台面09', [
      ['b09_top', -Math.PI / 2, 1.5],
      ['b09_iso', 2.6, 0.45],
      ['b09_iso2', 0.5, 0.4],
      ['b09_end', 0, 0.2],
    ]);
    return out;
  });

  for (const [k, v] of Object.entries(shots)) {
    fs.writeFileSync('tools/qa/_scratch/round155/' + k + '.png', Buffer.from(v.split(',')[1], 'base64'));
  }
  console.log(Object.keys(shots).join(' '));
  await b.close();
})();
