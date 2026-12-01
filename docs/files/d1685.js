/** 第 139 轮：对照图（左 = 用户截图原屏幕，右 = 新屏幕「订单一」） */
const puppeteer = require('puppeteer-core');
const path = require('path'); const fs = require('fs');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round139');
const b64 = (f) => fs.readFileSync(path.join(OUT, f)).toString('base64');

(async () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:#0b1017;font-family:"Microsoft YaHei",system-ui,sans-serif;padding:28px 32px 34px}
    h1{color:#e8f2fb;font-size:22px;font-weight:700;letter-spacing:.5px;margin-bottom:6px}
    .sub{color:#5f7d93;font-size:13px;margin-bottom:20px}
    .row{display:flex;gap:26px;align-items:flex-start}
    .card{background:#111a24;border:1px solid #1d3346;border-radius:12px;padding:12px}
    .card img{display:block;width:100%;border-radius:8px}
    .cap{color:#7fa8bf;font-size:13px;margin-top:10px;line-height:1.55}
    .cap b{color:#d8ecfa}
    .a{flex:0 0 330px}.b{flex:0 0 600px}
    .tag{display:inline-block;font-size:11px;color:#0b1017;background:#7fd8f7;border-radius:4px;padding:1px 7px;margin-bottom:8px;font-weight:700}
  </style></head><body>
    <h1>HMI 屏幕 · 任务指令「订单一」</h1>
    <div class="sub">左：你给的截图（原屏幕待机画面）　右：改造后同一块屏幕（点卡片即启动十段全流程）</div>
    <div class="row">
      <div class="card a"><div class="tag">你的截图</div><img src="data:image/png;base64,${b64('user_ref.png')}">
        <div class="cap"><b>原屏幕</b>：标题条 + 大字「待机」+ 灰色提示行 + 底部按键。<br>看不出「这条产线在做什么订单」。</div></div>
      <div class="card b"><div class="tag">改造后</div><img src="data:image/png;base64,${b64('s139_idle.png')}">
        <div class="cap"><b>新增「任务指令」区</b>：一条 <b>订单一</b> 卡片，写明 10 道工序 / 标准节拍 10:00，右侧 <b>▶ 执行</b>。<br>
        点卡片 → 机器人开始跑设计好的十段总流程；运行中卡片转绿、按钮变「● 运行中」，下方大字/进度条/计时同步。</div></div>
    </div>
  </body></html>`;
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1030, height: 760, deviceScaleFactor: 2 });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'sheet139.png'), fullPage: true });
  console.log('saved sheet139.png');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
