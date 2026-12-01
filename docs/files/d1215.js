/* 流程十设计取证：摄像头2(工装41) / 成品桥1(工装37) / 气缸1(工装33) / 传送带二(台面09) 世界几何 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--use-angle=d3d11','--enable-gpu'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 960 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 2200));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const f = n => typeof n === 'number' ? n.toFixed(4) : n;
    const bbOf = o => new THREE.Box3().setFromObject(o);
    const show = (tag, bb) => L.push(tag + ': x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' | y ' + f(bb.min.y) + '~' + f(bb.max.y) + ' | z ' + f(bb.min.z) + '~' + f(bb.max.z) + '  c(' + f((bb.min.x+bb.max.x)/2) + ',' + f((bb.min.y+bb.max.y)/2) + ',' + f((bb.min.z+bb.max.z)/2) + ')');

    for (const n of ['工作台_工装41','工作台_工装37','工作台_工装33','工作台_台面09']) {
      const o = v.root.getObjectByName(n);
      if (!o) { L.push(n + ' 未找到'); continue; }
      L.push('--- ' + n + ' ---  mat=' + (o.material && (o.material.name || '?')) + ' tri=' + (o.geometry && o.geometry.index ? o.geometry.index.count/3 : (o.geometry?o.geometry.attributes.position.count/3:'?')) + ' visible=' + o.visible);
      show('  bbox', bbOf(o));
      const s = o.getWorldScale(new THREE.Vector3());
      L.push('  worldScale=' + s.toArray().map(f).join(','));
      if (o.geometry) {
        const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
        const bb = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
        // 按 z / x 分 6 段统计，定位结构分布
        for (const axis of ['x','z']) {
          const min = bb.min[axis], max = bb.max[axis], span = max - min;
          const bins = new Array(6).fill(0).map(() => ({ minY: Infinity, maxY: -Infinity, n: 0 }));
          const t = new THREE.Vector3();
          for (let i = 0; i < g.attributes.position.count; i++) {
            t.fromBufferAttribute(g.attributes.position, i);
            let k = Math.floor((t[axis] - min) / span * 6); k = Math.max(0, Math.min(5, k));
            bins[k].minY = Math.min(bins[k].minY, t.y); bins[k].maxY = Math.max(bins[k].maxY, t.y); bins[k].n++;
          }
          L.push('  ' + axis + ' 分 6 段:');
          bins.forEach((b2, i) => {
            if (!b2.n) { L.push('    seg' + i + ' 空'); return; }
            L.push('    ' + axis + ' ' + f(min + span*i/6) + '~' + f(min + span*(i+1)/6) + '  y ' + f(b2.minY) + '~' + f(b2.maxY) + '  顶点 ' + b2.n);
          });
        }
      }
    }

    // 相关标签
    L.push('--- 标签 ---');
    for (const e of document.querySelectorAll('.lb')) {
      const t = e.textContent.trim();
      if (/摄像头|成品桥|气缸/.test(t)) {
        const d = e.nextElementSibling && e.nextElementSibling.nextElementSibling;
        L.push(t + (d ? '   dot ' + d.style.left + '/' + d.style.top : ''));
      }
    }

    // 台面09 附近还有哪些件（判断成品桥 / 滑道位置）
    L.push('--- 台面09 周边件（z 1.9~2.6, x < 0.6）---');
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = bbOf(o);
      if (bb.min.z > 1.85 && bb.max.z < 2.75 && bb.max.x < 0.65 && bb.min.y > 1.5) {
        L.push('  ' + (o.name || '?') + '  x ' + f(bb.min.x) + '~' + f(bb.max.x) + ' z ' + f(bb.min.z) + '~' + f(bb.max.z) + ' y ' + f(bb.min.y) + '~' + f(bb.max.y));
      }
    });
    return L;
  });
  console.log(out.join('\n'));
  await b.close();
})();
