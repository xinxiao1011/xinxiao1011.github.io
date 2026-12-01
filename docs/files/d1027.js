/* 盒子/盒盖 尺寸与「进槽」间隙核对（第 91 轮） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 400));
  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [];
    const f = n => (+n).toFixed(4);
    const show = (tag, o) => {
      if (!o) { L.push(tag + ': MISSING'); return; }
      const bb = new THREE.Box3().setFromObject(o);
      L.push(tag.padEnd(14) + ' x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' (' + ((bb.max.x - bb.min.x) * 1000).toFixed(1) + ')  y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' (' + ((bb.max.y - bb.min.y) * 1000).toFixed(1) + ')  z ' + f(bb.min.z) + '~' + f(bb.max.z) + ' (' + ((bb.max.z - bb.min.z) * 1000).toFixed(1) + ')  visible=' + o.visible);
    };
    const names = [];
    v.scene.traverse(o => { if (/BOX|LID/i.test(o.name)) names.push(o.name); });
    L.push('名字含 BOX/LID: ' + names.join(', '));
    show('FLOW_BOX', v.scene.getObjectByName('FLOW_BOX'));
    show('FLOW_LID', v.scene.getObjectByName('FLOW_LID'));
    // 盒子自身几何（不含子件）
    const fb = v.scene.getObjectByName('FLOW_BOX');
    if (fb) {
      fb.updateMatrixWorld(true);
      const g = fb.geometry;
      if (g) { g.computeBoundingBox(); const bb = g.boundingBox; L.push('FLOW_BOX 几何 ' + (bb.max.x - bb.min.x).toFixed(3) + ' × ' + (bb.max.y - bb.min.y).toFixed(3) + ' × ' + (bb.max.z - bb.min.z).toFixed(3)); }
      L.push('FLOW_BOX 子件: ' + fb.children.map(c => c.name).join(', '));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
