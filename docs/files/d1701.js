/* 第 174 轮：资料中心复查 —— 分组统计 +「昨日任务」搜索命中 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round174/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 1440, height: 900 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text().slice(0, 160)); });
  await pg.goto('http://127.0.0.1:8137/index.html#docs', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(2500);
  const stat = await pg.evaluate(() => {
    const v = window.__twin;
    const dc = v.docs || v.docsCenter || null;
    const txt = document.querySelector('#docs-panel, .docs, #doc-list')?.innerText || '';
    return { hasDocs: !!dc, head: txt.slice(0, 300).replace(/\s+/g, ' ') };
  });
  console.log('STAT ' + JSON.stringify(stat).slice(0, 400));
  await pg.screenshot({ path: OUT + 'docs_overview.png' });
  const search = async (q, name) => {
    await pg.evaluate(() => { const el = document.getElementById('doc-search'); if (el) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); } });
    await pg.click('#doc-search').catch(() => {});
    await pg.type('#doc-search', q, { delay: 30 });
    await wait(700);
    const info = await pg.evaluate(() => {
      const rows = [...document.querySelectorAll('.doc-row')];
      return { n: rows.length, first: rows.slice(0, 6).map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 80)) };
    });
    console.log('SEARCH ' + q + ' → ' + JSON.stringify(info).slice(0, 600));
    await pg.screenshot({ path: OUT + 'search_' + name + '.png' });
  };
  await search('落盒', 'luohe');
  await search('夹爪 穿模', 'grip');
  await search('盒盖 盖严', 'lid');
  await b.close();
})();
