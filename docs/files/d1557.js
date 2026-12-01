// 默认视角下把吸盘点投到 stage 坐标，和 labels_dump 的 dot 对比
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 900));
  const out = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const st = v.stage.getBoundingClientRect();
    const proj = (p) => { const q = new THREE.Vector3(...p).project(v.camera); return [Math.round(q.x * 0.5 * st.width + st.width / 2), Math.round(-q.y * 0.5 * st.height + st.height / 2)]; };
    const L = v.labels.find(L => L.spec.text === '吸盘');
    const dot = L ? L.dot.getBoundingClientRect() : null;
    return {
      cup: proj([-0.443, 1.876, 0.871]),
      plateTop: proj([-0.509, 2.127, 0.867]),
      dot: dot ? [Math.round(dot.left - st.left + dot.width / 2), Math.round(dot.top - st.top + dot.height / 2)] : null,
      cam: v.camera.position.toArray().map(n => +n.toFixed(2)),
    };
  });
  console.log(JSON.stringify(out));
  await b.close();
})();
