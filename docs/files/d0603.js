/* 资料中心自检（第 122 轮）：验证 9 组索引、四类渲染、检索与折叠 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const PORT = 8137;
const IDX = require(path.resolve(__dirname, '../../docs/index.json'));
const OUT = path.join(__dirname, '_docs');
fs.mkdirSync(OUT, { recursive: true });

const pick = (g, pred) => IDX.items.find(i => i.group === g && (!pred || pred(i)));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: 'new',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 940 });

  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  page.on('response', r => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`); });

  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForSelector('#btn-docs', { timeout: 20000 });
  await new Promise(r => setTimeout(r, 2500));
  await page.screenshot({ path: path.join(OUT, '0_app.png') });   // 主界面（抽屉未开）
  const app = await page.evaluate(() => ({
    canvas: !!document.querySelector('canvas'),
    parts: (document.querySelector('.pcount, #part-count, [id*=count]') || {}).textContent || '',
  }));
  console.log('主界面：canvas=' + app.canvas);

  // 打开资料中心
  await page.click('#btn-docs');
  await page.waitForSelector('.doc-row', { timeout: 15000 });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(OUT, '1_list.png') });

  const stat = await page.$eval('#doc-stat', el => el.textContent);
  const groups = await page.$$eval('.doc-group', els => els.map(e => ({
    name: e.querySelector('.doc-group-h span').textContent.trim(),
    count: e.querySelector('.doc-group-h b').textContent,
    collapsed: e.classList.contains('is-collapsed'),
    rows: e.querySelectorAll('.doc-row').length,
  })));
  console.log('统计行：' + stat);
  console.log('分组：' + JSON.stringify(groups));

  // 逐类打开
  async function openItem(it, tag) {
    await page.evaluate((g) => {
      document.querySelectorAll('.doc-group.is-collapsed .doc-group-h').forEach(h => h.click());
    });
    await new Promise(r => setTimeout(r, 400));
    const ok = await page.evaluate((id) => {
      const row = document.querySelector(`.doc-row[data-id="${id}"]`);
      if (row) { row.click(); return true; }
      const more = document.querySelectorAll('.doc-more');
      more.forEach(m => m.click());          // 展开更多分页
      return !!document.querySelector(`.doc-row[data-id="${id}"]`);
    }, it.id);
    await new Promise(r => setTimeout(r, 900));
    const info = await page.evaluate(() => {
      const v = document.querySelector('#doc-view');
      return {
        title: (v.querySelector('h2') || {}).textContent,
        kind: v.querySelector('.doc-code') ? 'code'
          : v.querySelector('.doc-img') ? 'img'
            : v.querySelector('.doc-asset') ? 'asset'
              : v.querySelector('.md') ? 'markdown'
                : v.querySelector('iframe') ? 'iframe'
                  : v.querySelector('.doc-json') ? 'json' : 'other',
        len: v.querySelector('.doc-body').innerHTML.length,
      };
    });
    await page.screenshot({ path: path.join(OUT, tag + '.png') });
    console.log(`  ${tag}: ${it.ext} → ${info.kind} | ${info.title} | dom ${info.len}B | 找到行=${ok}`);
    return info.kind;
  }

  console.log('逐类渲染：');
  await openItem(pick('code', i => i.title === 'app'), '2_code');
  await openItem(pick('media'), '3_image');
  await openItem(pick('assets', i => i.url && i.ext === 'glb'), '4_asset');
  await openItem(pick('assets', i => !i.url), '5_asset_ext');
  await openItem(pick('tasklog'), '6_tasklog');
  await openItem(pick('flowdata', i => i.ext === 'html'), '7_html');

  // 检索
  await page.click('#doc-search');
  await page.type('#doc-search', '点胶', { delay: 40 });
  await new Promise(r => setTimeout(r, 2500));
  const hits = await page.$$eval('.doc-row', els => els.length);
  await page.screenshot({ path: path.join(OUT, '8_search.png') });
  console.log('检索「点胶」命中行数：' + hits);

  // 折叠大组
  await page.evaluate(() => {
    const s = document.querySelector('#doc-search');
    s.value = '';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await new Promise(r => setTimeout(r, 500));
  await page.evaluate(() => {
    const h = document.querySelector('.doc-group-h[data-g="qa"]');
    if (h && !h.closest('.doc-group').classList.contains('is-collapsed')) h.click();
  });
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: path.join(OUT, '9_collapsed.png') });

  // 大组展开 + 懒加载按钮 + 滚动位置保持
  await page.evaluate(() => {
    const h = document.querySelector('.doc-group-h[data-g="qa"]');
    if (h) h.click();
  });
  await new Promise(r => setTimeout(r, 500));
  const qaInfo = await page.evaluate(() => {
    const g = document.querySelector('.doc-group-h[data-g="qa"]').closest('.doc-group');
    return { rows: g.querySelectorAll('.doc-row').length, more: (g.querySelector('.doc-more') || {}).textContent };
  });
  console.log('质检组展开：' + qaInfo.rows + ' 行 | ' + qaInfo.more);
  await page.evaluate(() => { document.querySelector('.doc-group-h[data-g="qa"]').scrollIntoView(); });
  await new Promise(r => setTimeout(r, 300));
  await page.screenshot({ path: path.join(OUT, '10_qa_open.png') });

  const scrollOk = await page.evaluate(async () => {
    const list = document.querySelector('#doc-list');
    list.scrollTop = 900;
    const before = list.scrollTop;
    const row = list.querySelector('.doc-row');
    row.click();
    await new Promise(r => setTimeout(r, 500));
    return { before, after: document.querySelector('#doc-list').scrollTop };
  });
  console.log('滚动保持：前 ' + scrollOk.before + ' / 后 ' + scrollOk.after);

  console.log('问题日志：' + (logs.length ? '\n  ' + logs.slice(0, 12).join('\n  ') : '无'));
  await browser.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
