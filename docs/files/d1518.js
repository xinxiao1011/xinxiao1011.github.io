/* 第 163 轮 k：芯片75几何结构 + 材质详情 + 顶点y分层 */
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
    const o = v.scene.getObjectByName('工作台_工装75');
    const out = {};
    out.mat = { name: o.material?.name, color: '#'+o.material?.color?.getHexString(), rough: o.material?.roughness, metal: o.material?.metalness };
    const pos = o.geometry.attributes.position;
    // y 分层
    const yb = {};
    for (let i=0;i<pos.count;i++){
      const y = pos.getY(i);
      const k = y.toFixed(4);
      yb[k] = (yb[k]||0)+1;
    }
    out.yLayers = Object.keys(yb).sort().map(k=>({y:k, n:yb[k]}));
    // 是否有 index
    out.hasIndex = !!o.geometry.index;
    out.vertCount = pos.count;
    out.triCount = (o.geometry.index ? o.geometry.index.count : pos.count)/3;
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
