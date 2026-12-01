/* 第 156 轮 e：把部件树里「盒子台」附近的条目原样打印出来（用户是按树里的名字点的） */
const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 800 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 1200));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const rows = v.meshes.map((m, i) => ({
      i,
      name: m.name,
      cn: (m.userData && m.userData.cn) || '',
      visible: m.visible,
      mat: m.material && m.material.name,
    }));
    const hit = rows.filter(r => /盒子|工装03|工装142|工装143|盒/.test(r.name + r.cn));
    // 树 DOM 里真实的条目文字
    const dom = [...document.querySelectorAll('.tree-item, .part-item, li, .node')].map(e => e.textContent.trim()).filter(t => /盒|工装14[23]|工装03/.test(t)).slice(0, 40);
    return { hit, dom, total: rows.length };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
