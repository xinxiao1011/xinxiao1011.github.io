/** 第 140 轮：对照图（用户截图 / 新·张开 / 新·夹紧 / 新·提起 / 新·放带二 / 新·松爪） */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round140');
const b64 = (f) => fs.readFileSync(path.join(OUT, f)).toString('base64');

(async () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:#0b1017;font-family:"Microsoft YaHei",system-ui,sans-serif;padding:24px 26px 28px}
    h1{color:#e8f2fb;font-size:21px;font-weight:700;margin-bottom:5px}
    .sub{color:#5f7d93;font-size:12.5px;margin-bottom:16px;line-height:1.5}
    .row{display:flex;gap:14px;margin-bottom:14px}
    .cell{background:#111a24;border:1px solid #1d3346;border-radius:10px;padding:9px;flex:1}
    .cell img{display:block;width:100%;border-radius:6px}
    .tag{display:inline-block;font-size:10.5px;font-weight:700;color:#0b1017;background:#7fd8f7;border-radius:4px;padding:1px 6px;margin-bottom:7px}
    .tag.g{background:#2ecc71}.tag.o{background:#ffb84d}.tag.b{background:#9fb4c7}
    .cap{color:#88a7bb;font-size:11.5px;line-height:1.55;margin-top:7px}
    .cap b{color:#dcecf9}
    .num{color:#5ee08a}
  </style></head><body>
    <h1>下料机械手 · 白色 L 形包夹指：夹取动作修正</h1>
    <div class="sub">
      上排：你指的截图（爪片挂在横臂<b>外端</b>，离盒壁 41 mm）→ 修正后同一机位的<b>张开</b>与<b>夹紧</b>。<br>
      下排：提起 / 放到传送带二 / 松爪张开。开口 140.0 → 107.9 mm，行程 16.1 mm/侧，夹紧压量 0.95 mm/侧。
    </div>
    <div class="row">
      <div class="cell"><div class="tag o">你指的截图（修正前）</div><img src="data:image/png;base64,${b64('user_big.png')}">
        <div class="cap"><b>问题</b>：棱纹板挂在横臂外端，与盒壁有 41 mm 空隙 —— 看着没夹住。</div></div>
      <div class="cell"><div class="tag b">修正后 · 张开 140.0 mm</div><img src="data:image/png;base64,${b64('p1_open.png')}">
        <div class="cap">爪片整体退到盒壁外 <b>15.1 mm</b>，等待下探到位。</div></div>
      <div class="cell"><div class="tag g">修正后 · 夹紧 107.9 mm</div><img src="data:image/png;base64,${b64('p2_clamp.png')}">
        <div class="cap">棱纹板<b>贴住盒壁</b>，每侧压进 <b class="num">0.95 mm</b>；横臂同时压住盒盖上沿。</div></div>
    </div>
    <div class="row">
      <div class="cell"><div class="tag">提起盒子</div><img src="data:image/png;base64,${b64('p3_lift.png')}">
        <div class="cap">夹紧状态保持不松，盒子随爪离台。</div></div>
      <div class="cell"><div class="tag">放到传送带二</div><img src="data:image/png;base64,${b64('p4_at_belt2.png')}">
        <div class="cap">盒底坐到带面（2.0364），爪口仍是夹紧的。</div></div>
      <div class="cell"><div class="tag">松爪 · 向外张开 144.8 mm</div><img src="data:image/png;base64,${b64('p5_release.png')}">
        <div class="cap">落稳后爪子才向外张开，每侧退 <b>18.5 mm</b>。</div></div>
    </div>
  </body></html>`;
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1080, height: 900, deviceScaleFactor: 2 });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'sheet140.png'), fullPage: true });
  console.log('saved sheet140.png');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
