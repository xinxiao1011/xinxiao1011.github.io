/* 第 163 轮 m：查工装02 和芯片75 的完整父链 + root 结构 */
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
    const chain = (o) => {
      const arr = [];
      let p = o;
      while (p) { arr.push(p.name || p.type); p = p.parent; }
      return arr;
    };
    const stage = v.scene.getObjectByName('工作台_工装02');
    const chip75 = v.scene.getObjectByName('工作台_工装75');
    out.stage_chain = stage ? chain(stage) : 'MISSING';
    out.chip75_chain = chip75 ? chain(chip75) : 'MISSING';
    out.root = { name: v.root?.name, type: v.root?.type, isScene: v.root?.isScene, children: v.root?.children.length };
    out.scene = { name: v.scene?.name, type: v.scene?.type, children: v.scene?.children.length };
    // scene 直接子节点名（前40个）
    out.sceneChildren = v.scene.children.slice(0, 60).map(c => c.name || c.type);
    // root 直接子节点名（前40个）
    out.rootChildren = v.root ? v.root.children.slice(0, 60).map(c => c.name || c.type) : [];
    // 是否 scene === root
    out.sameScene = (v.scene === v.root);
    return out;
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})();
