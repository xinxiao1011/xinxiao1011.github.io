// 三色灯各节点的局部变换 + 局部几何包围盒（判断几何是否带世界偏移）
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin; v.root.updateMatrixWorld(true);
    const SP = 0.00238555;
    const names = ['补_三色灯_法兰','补_三色灯_底座','补_三色灯_立柱','补_三色灯_绿','补_三色灯_黄','补_三色灯_红','补_三色灯_顶盖','补_三色灯_电缆'];
    const rows = names.map(n => {
      const o = v.root.getObjectByName(n); if (!o) return { n, missing: true };
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const gb = o.geometry.boundingBox;
      const wb = new THREE.Box3().setFromObject(o);
      return { n, type: o.type,
        pos: o.position.toArray().map(x => +x.toFixed(4)),
        scl: o.scale.toArray().map(x => +x.toFixed(4)),
        rot: [o.rotation.x, o.rotation.y, o.rotation.z].map(x => +x.toFixed(3)),
        local: [gb.min.y, gb.max.y].map(x => +x.toFixed(4)),
        localMM: Math.round((gb.max.y - gb.min.y) / SP),
        worldY: [+wb.min.y.toFixed(4), +wb.max.y.toFixed(4)],
        visible: o.visible,
        matWorldScaleY: +new THREE.Vector3().setFromMatrixScale(o.matrixWorld).y.toFixed(4),
        batch: o.userData.batched === true,
      };
    });
    // 芯片台实测
    const st = v.root.getObjectByName('工作台_工装02');
    const sb = new THREE.Box3().setFromObject(st);
    return { rows, stage: { y: [+sb.min.y.toFixed(4), +sb.max.y.toFixed(4)],
      mm: sb.getSize(new THREE.Vector3()).toArray().map(x => Math.round(x / SP)) },
      rootScale: v.root.scale.x };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
