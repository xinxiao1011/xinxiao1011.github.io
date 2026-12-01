/* 第 163 轮 c：搞清楚工装02 的坐标变换关系（局部几何 vs 世界） */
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

    // 找所有叫 工作台_工装02 的对象
    out.all02 = [];
    v.scene.traverse(x => {
      if (x.name === '工作台_工装02') {
        out.all02.push({ isMesh: x.isMesh, visible: x.visible, parent: x.parent?.name,
          matrixWorld: x.matrixWorld.elements.map(y=>+y.toFixed(3)),
          position: x.position.toArray().map(y=>+y.toFixed(3)) });
      }
    });
    if (v.root) v.root.traverse(x => {
      if (x.name === '工作台_工装02') {
        out.all02.push({ INROOT: true, isMesh: x.isMesh, visible: x.visible, parent: x.parent?.name,
          matrixWorld: x.matrixWorld.elements.map(y=>+y.toFixed(3)),
          position: x.position.toArray().map(y=>+y.toFixed(3)) });
      }
    });

    // 直接读 scene 里这个 mesh 的几何坐标范围
    const stage = v.scene.getObjectByName('工作台_工装02');
    if (stage && stage.isMesh) {
      const g = stage.geometry;
      const pos = g.attributes.position;
      let xmin=1e9,xmax=-1e9,ymin=1e9,ymax=-1e9,zmin=1e9,zmax=-1e9;
      for (let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i); xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);}
      out.localGeo = { xmin:+xmin.toFixed(4),xmax:+xmax.toFixed(4),ymin:+ymin.toFixed(4),ymax:+ymax.toFixed(4),zmin:+zmin.toFixed(4),zmax:+zmax.toFixed(4), verts: pos.count };
      out.stage_matrix = stage.matrix.elements.map(y=>+y.toFixed(4));
      out.stage_matrixWorld = stage.matrixWorld.elements.map(y=>+y.toFixed(4));
      out.stage_position = stage.position.toArray().map(y=>+y.toFixed(4));
      // 是否在 scene.children 里
      out.inSceneChildren = v.scene.children.includes(stage);
    }

    // 三只芯片的局部几何坐标 vs 世界 bbox
    out.chipDetail = {};
    for (const n of ['工作台_工装75','工作台_工装76','工作台_工装77']) {
      const o = v.scene.getObjectByName(n);
      if (!o) { out.chipDetail[n]='MISSING'; continue; }
      const g = o.geometry; const pos = g.attributes.position;
      let xmin=1e9,xmax=-1e9,ymin=1e9,ymax=-1e9,zmin=1e9,zmax=-1e9;
      for (let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i); xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);}
      out.chipDetail[n] = { local:{xmin:+xmin.toFixed(4),xmax:+xmax.toFixed(4),ymin:+ymin.toFixed(4),ymax:+ymax.toFixed(4),zmin:+zmin.toFixed(4),zmax:+zmax.toFixed(4)},
        matrixWorld: o.matrixWorld.elements.map(y=>+y.toFixed(4)), position: o.position.toArray().map(y=>+y.toFixed(4)) };
    }

    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
