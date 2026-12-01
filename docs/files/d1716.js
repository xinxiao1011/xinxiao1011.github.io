// 第 86 轮：任务日志 HTML 版式自检（截三屏：表头 / 列表 / 卡片）
const puppeteer = require('puppeteer-core');
const path = require('path');
const OUT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks';
const HTML = 'file:///C:/Users/MECHREVO/Desktop/' + encodeURIComponent('数字孪生文件夹') + '/' + encodeURIComponent('任务日志') + '/' + encodeURIComponent('任务日志.html');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 300000, args: ['--enable-gpu', '--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1180, height: 1500 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(HTML, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 800));
  await pg.screenshot({ path: path.join(OUT, 'tl_top.png') });
  const H = await pg.evaluate(() => document.body.scrollHeight);
  await pg.evaluate(() => window.scrollTo(0, 1400));
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'tl_mid.png') });
  await pg.evaluate(() => window.scrollTo(0, 2600));
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'tl_card.png') });
  const stat = await pg.evaluate(() => ({
    height: document.body.scrollHeight,
    cards: document.querySelectorAll('.card').length,
    rows: document.querySelectorAll('table tbody tr').length,
    emptyCards: [...document.querySelectorAll('.card')].filter(c => c.innerText.replace(/\s/g, '').length < 40).length,
  }));
  console.log('页面高度', H, JSON.stringify(stat), 'pageerror:', errs.length ? errs.join('|') : '无');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
