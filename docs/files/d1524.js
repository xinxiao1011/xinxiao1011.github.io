/* 第 163 轮 q：检查新芯片渲染状态 + 全场景芯片数量 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1600, height: 900 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1800));
  const info = await pg.evaluate(() => {
    const v = window.__twin;
    const THREE = window.__THREE;
    const out = { newChips: [], oldChips: [] };
    v.root.traverse(o => {
      if (o.name && o.name.startsWith('芯片台_空行芯片') && o.isMesh) {
        out.newChips.push({ name: o.name, visible: o.visible, mat: o.material?.name, color: o.material?.color ? '#'+o.material.color.getHexString() : '?',
          parent: o.parent?.name, parentVisible: o.parent?.visible });
      }
      if (/^工作台_工装7[567]$/.test(o.name) && o.isMesh) {
        out.oldChips.push({ name: o.name, visible: o.visible, mat: o.material?.name, parent: o.parent?.name });
      }
    });
    // 父链 visible 检查
    const g1 = v.root.getObjectByName('芯片台_空行芯片1');
    out.g1_chain = [];
    let p = g1;
    while (p) { out.g1_chain.push({ name: p.name || p.type, visible: p.visible }); p = p.parent; }
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
