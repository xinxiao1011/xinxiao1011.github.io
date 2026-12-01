/* 第 163 轮 a：摸清芯片台结构与现有芯片位置 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1500));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const out = {};

    // 1. 芯片台整体 工装02
    const stage = v.scene.getObjectByName('工作台_工装02') || v.root?.getObjectByName('工作台_工装02');
    if (stage) {
      const bb = new THREE.Box3().setFromObject(stage);
      out.stage02 = { name: stage.name, isMesh: stage.isMesh, visible: stage.visible,
        bbox: { min: bb.min.toArray().map(x=>+x.toFixed(4)), max: bb.max.toArray().map(x=>+x.toFixed(4)) },
        center: bb.getCenter(new THREE.Vector3()).toArray().map(x=>+x.toFixed(4)),
        parent: stage.parent?.name, matrix: stage.matrix.elements.map(x=>+x.toFixed(3)) };
      // 几何统计
      if (stage.geometry) {
        const g = stage.geometry;
        out.stage02.geo = { verts: g.attributes.position?.count, tris: (g.index? g.index.count : g.attributes.position.count)/3 };
      }
    }

    // 2. 三只芯片 工装75/76/77
    out.chips = {};
    for (const n of ['工作台_工装75','工作台_工装76','工作台_工装77']) {
      const o = v.scene.getObjectByName(n) || v.root?.getObjectByName(n);
      if (!o) { out.chips[n] = 'MISSING'; continue; }
      const bb = new THREE.Box3().setFromObject(o);
      out.chips[n] = { visible: o.visible, isMesh: o.isMesh,
        bbox: { min: bb.min.toArray().map(x=>+x.toFixed(4)), max: bb.max.toArray().map(x=>+x.toFixed(4)) },
        center: bb.getCenter(new THREE.Vector3()).toArray().map(x=>+x.toFixed(4)),
        parent: o.parent?.name, matrix: o.matrix.elements.map(x=>+x.toFixed(4)),
        mat: o.material?.name || (Array.isArray(o.material)? o.material.map(m=>m.name): '?') };
      if (o.geometry) {
        const g = o.geometry;
        out.chips[n].geo = { verts: g.attributes.position?.count, tris: (g.index? g.index.count : g.attributes.position.count)/3 };
      }
    }

    // 3. 芯片台整件所有子节点名（看看还有没有别的坑位件 / L挡块）
    out.stageChildren = [];
    if (stage && stage.parent) {
      const list = stage.parent.children.filter(c => /工装0?2|工装88|工装96|工装98|工装75|工装76|工装77/.test(c.name) || /芯片|托盘|台/.test(c.name));
      out.stageChildren = list.map(c => ({ name: c.name, isMesh: c.isMesh, visible: c.visible }));
    }
    // 4. 全场景里所有名字带 75/76/77/88/96/98 的对象
    out.related = [];
    v.scene.traverse(x => {
      if (/工装75|工装76|工装77|工装88|工装96|工装98/.test(x.name)) {
        const bb = new THREE.Box3().setFromObject(x);
        out.related.push({ name: x.name, visible: x.visible, isMesh: x.isMesh,
          center: bb.getCenter(new THREE.Vector3()).toArray().map(y=>+y.toFixed(4)),
          bbox: { min: bb.min.toArray().map(y=>+y.toFixed(4)), max: bb.max.toArray().map(y=>+y.toFixed(4)) } });
      }
    });

    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
