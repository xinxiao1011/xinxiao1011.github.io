/* 下料机械手朝向取证：立柱轴心 / 白色L形包夹指 / 传送带二 三者的世界几何关系 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 960 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 2000));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const g = v.scene.getObjectByName('下料机械手');
    if (!g) return ['下料机械手 未找到'];
    const bb = n => { const o = typeof n === 'string' ? v.scene.getObjectByName(n) : n; return o ? new THREE.Box3().setFromObject(o) : null; };
    const fmt = b => b ? `x ${b.min.x.toFixed(3)}~${b.max.x.toFixed(3)}  y ${b.min.y.toFixed(3)}~${b.max.y.toFixed(3)}  z ${b.min.z.toFixed(3)}~${b.max.z.toFixed(3)}  c(${((b.min.x+b.max.x)/2).toFixed(3)}, ${((b.min.y+b.max.y)/2).toFixed(3)}, ${((b.min.z+b.max.z)/2).toFixed(3)})` : 'null';

    L.push('group pos = ' + g.position.toArray().map(n=>n.toFixed(4)).join(', ') + '  rotY=' + g.rotation.y.toFixed(4) + '  scale=' + g.scale.x.toFixed(6));
    L.push('group bbox: ' + fmt(bb(g)));
    const m = v.unloadArm && v.unloadArm.meshes;
    if (m) {
      for (const k of Object.keys(m)) {
        L.push('  mesh[' + k + '] ' + m[k].name + ' : ' + fmt(bb(m[k])));
      }
    } else L.push('v.unloadArm.meshes 不可见');
    for (const n of ['工作台_台面09', '工作台_台面04', '工作台_台面01']) {
      L.push(n + ' : ' + fmt(bb(n)));
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
