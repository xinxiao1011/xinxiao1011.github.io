/* 部件树 / 悬浮提示 / 点选 是否覆盖新增件 */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 920 });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));
  const r = await pg.evaluate(() => {
    const v = window.__twin;
    const names = v.meshes.filter(m => /红外线传感器/.test(m.name)).map(m => m.name);
    return { total: v.meshes.length, ir: names.length, sample: names.slice(0, 6) };
  });
  console.log(JSON.stringify(r, null, 1));
  // 部件树搜索「红外」
  const box = await pg.$('#treeSearch, .tree-search input, input[type="search"]');
  if (box) {
    await box.click({ clickCount: 3 });
    await box.type('红外');
    await new Promise(r2 => setTimeout(r2, 600));
    const hits = await pg.evaluate(() => Array.from(document.querySelectorAll('.tree-item, .tree-leaf, li')).filter(e => /红外线传感器/.test(e.textContent)).length);
    console.log('搜索结果条数', hits);
    await pg.screenshot({ path: '_ir_tree.png' });
  } else {
    console.log('未找到搜索框');
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
