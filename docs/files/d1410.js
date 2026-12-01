/* 第 155 轮 j：用高度着色看两条传送带顶面的真实拓扑（槽 / 凸条 / 圆弧端） */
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
    rn.setClearColor(0x101820, 1);

    const build = (node) => {
      const o = v.scene.getObjectByName(node);
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      g.computeBoundingBox();
      const bb = g.boundingBox, c = bb.getCenter(new T.Vector3());
      // 顶点按 y 着色：青(低) → 黄(高)
      const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
      const y0 = bb.min.y, dy = bb.max.y - bb.min.y;
      for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - y0) / dy;
        col[i * 3] = Math.min(1, t * 1.6);
        col[i * 3 + 1] = Math.min(1, 0.4 + t * 0.7);
        col[i * 3 + 2] = Math.max(0, 1 - t * 1.9);
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      const sc = new T.Scene();
      sc.add(new T.AmbientLight(0xffffff, 1.6));
      const dl = new T.DirectionalLight(0xffffff, 1.2); dl.position.set(2, 5, 3); sc.add(dl);
      sc.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true })));
      return { sc, c, bb };
    };
    const shootAt = (o, pos, tgt, fov, name) => {
      const cam = new T.PerspectiveCamera(fov, 1200 / 700, 0.005, 60);
      cam.position.copy(pos); cam.lookAt(tgt); cam.updateMatrixWorld(true);
      rn.render(o.sc, cam);
      out[name] = cv.toDataURL('image/png');
    };
    const V = (x, y, z) => new T.Vector3(x, y, z);

    // 台面04 世界坐标：dev(x,y,z) → world(−z, y, x)。中心 dev(0.9144,1.83,0.7506) → world(−0.7506,1.83,0.9144)
    const a = build('工作台_台面04');
    const ac = a.c;
    shootAt(a, ac.clone().add(V(0.15, 0.28, -1.15)), ac, 24, 'g04_end0');
    shootAt(a, ac.clone().add(V(0.0, 0.42, -0.05)), ac, 20, 'g04_top');

    // 台面09 中心 dev(−0.3985,1.843,2.1772) → world(−2.1772,1.843,−0.3985)
    const c9 = build('工作台_台面09');
    shootAt(c9, c9.c.clone().add(V(-0.05, 0.30, -0.95)), c9.c, 20, 'g09_end0');
    shootAt(c9, c9.c.clone().add(V(0.0, 0.40, -0.75)), c9.c, 20, 'g09_top');
    shootAt(c9, c9.c.clone().add(V(0.9, 0.16, -0.55)), c9.c, 20, 'g09_iso');
    return out;
  });

  for (const [k, v] of Object.entries(shots)) {
    fs.writeFileSync('tools/qa/_scratch/round155/' + k + '.png', Buffer.from(v.split(',')[1], 'base64'));
  }
  console.log(Object.keys(shots).join(' '));
  await b.close();
})();
