/** 第 140 轮：最终对照图（用户截图 / 张开 / 夹紧 / 提起 / 放带二 / 松爪） */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round140');
const b64 = (f) => fs.readFileSync(path.join(OUT, f)).toString('base64');

(async () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:#0a1017;font-family:"Microsoft YaHei",system-ui,sans-serif;padding:26px 28px 30px;width:1180px}
    h1{color:#eaf4fd;font-size:22px;font-weight:700;letter-spacing:.3px}
    .sub{color:#63839a;font-size:12.5px;margin:6px 0 18px;line-height:1.65}
    .sub b{color:#9fc6dd}
    .row{display:flex;gap:14px;margin-bottom:14px}
    .cell{background:#101a24;border:1px solid #1c3143;border-radius:11px;padding:9px 9px 11px;flex:1;min-width:0}
    .cell img{display:block;width:100%;border-radius:6px;background:#070c12}
    .tag{display:inline-block;font-size:10.5px;font-weight:700;color:#08111a;background:#79d5f4;border-radius:4px;padding:1.5px 7px;margin-bottom:8px}
    .tag.o{background:#ffb454}.tag.g{background:#43d089}.tag.b{background:#9db3c6}.tag.y{background:#ffd166}
    .cap{color:#8aa9be;font-size:11.8px;line-height:1.6;margin-top:8px}
    .cap b{color:#e2f1fc}
    .num{color:#5ee08a;font-weight:700}
    .warn{color:#ffb454;font-weight:700}
    table{border-collapse:collapse;margin-top:16px;width:100%;font-size:11.5px}
    th,td{border:1px solid #1c3143;padding:4px 7px;text-align:center;color:#9db8cb}
    th{background:#12202c;color:#cfe6f6;font-weight:600}
    td.k{text-align:left;color:#d8ebf8}
    .bad{color:#ffb454}.ok{color:#5ee08a}
    .foot{margin-top:14px;color:#5c7a90;font-size:11.5px;line-height:1.7}
    .foot b{color:#9fc6dd}
  </style></head><body>
    <h1>下料机械手 · 白色 L 形包夹指 —— 夹取动作修正</h1>
    <div class="sub">
      你指的截图里，两片白爪是<b>悬在盒子两侧</b>的（棱纹板挂在横臂外端，离盒壁 41 mm），所以看着没抓。<br>
      现在：<b>下探到位时张开 140.0 mm</b> → <b>向内收缩夹紧到 107.9 mm（每侧压进 0.95 mm）</b> →
      <b>提到传送带二、盒底坐稳后才向外张开到 144.8 mm</b>。
    </div>
    <div class="row">
      <div class="cell"><div class="tag o">你指的截图（修正前）</div><img src="data:image/png;base64,${b64('user_big.png')}">
        <div class="cap"><b class="warn">问题</b>：棱纹压板挂在横臂<b>外端</b>，内侧面在 ±95.5 mm，盒半宽只有 54.9 mm
          —— 中间空着 <b class="warn">41 mm</b>，爪口收拢也碰不到盒子。</div></div>
      <div class="cell"><div class="tag b">修正后 · 张开　140.0 mm</div><img src="data:image/png;base64,${b64('x1_open.png')}">
        <div class="cap">棱纹板换到横臂<b>内端</b>，与横臂内侧面齐平。<br>张开时每侧留 <b class="num">15.1 mm</b>，
          一眼能看出「张着口」。</div></div>
      <div class="cell"><div class="tag g">修正后 · 向内收爪夹紧　107.9 mm</div><img src="data:image/png;base64,${b64('x2_clamp.png')}">
        <div class="cap">收爪行程 <b class="num">32 mm/侧</b>：棱纹板<b>贴住盒壁</b>、每侧压进 <b class="num">0.95 mm</b>，
          横臂同时压住盒盖上沿 —— 真的咬住了。</div></div>
    </div>
    <div class="row">
      <div class="cell"><div class="tag">夹紧提起</div><img src="data:image/png;base64,${b64('x3_lift.png')}">
        <div class="cap">气缸缩回、盒子离台，爪口<b>始终保持 107.9 mm</b> 不松。</div></div>
      <div class="cell"><div class="tag">放到传送带二</div><img src="data:image/png;base64,${b64('x4_belt2.png')}">
        <div class="cap">盒底坐到带面 <b>2.0364</b>，这时爪口<b>仍是夹紧的</b>（先落稳，再松）。</div></div>
      <div class="cell"><div class="tag g">松爪 · 向外张开　144.8 mm</div><img src="data:image/png;base64,${b64('x5_release.png')}">
        <div class="cap">落稳之后才向外张开，每侧退 <b class="num">18.5 mm</b>，
          盒子留在带面上，爪再走。</div></div>
    </div>

    <table>
      <tr><th>流程九（12 段）</th><th>0 送盒</th><th>1 顶挡</th><th>2 右转准备</th><th>3 转 90°</th><th>4 下探</th><th>5 收爪</th><th>6 提起</th><th>7 转身</th><th>8 下放</th><th>9 松爪</th><th>10 送出</th><th>11 缩回</th></tr>
      <tr><td class="k">爪口开口 (mm)</td><td>88.1</td><td>88.1</td><td class="ok">88.1→139.9</td><td>140.0</td><td>140.0</td><td class="ok">140.0→107.9</td><td>107.9</td><td>107.9</td><td>107.9</td><td class="ok">107.9→144.8</td><td>144.8</td><td>144.8→88.1</td></tr>
      <tr><td class="k">每侧间隙 (mm)</td><td>-10.9</td><td>-10.9</td><td>15.1</td><td>15.1</td><td>15.1</td><td class="ok">→ -0.95</td><td class="ok">-0.95</td><td class="ok">-0.95</td><td class="ok">-0.95</td><td class="ok">→ 18.5</td><td>18.5</td><td>→ -10.9</td></tr>
    </table>
    <div class="foot">
      <b>回归</b>：十段连跑 <b>36000 帧 / 600.0 s</b>，收尾指纹与改前<b>逐位相同</b>（只动了夹具几何与爪口参数）；页面错误 0；<br>
      段边界盒子最大跳变由 <b>2.29 mm → 0</b>（松爪那一帧改成 0.22 段内平滑并位）；流程一~八的其它夹具不动（第 133 轮固定性场景 0 误差）。
    </div>
  </body></html>`;
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1180, height: 1000, deviceScaleFactor: 2 });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'sheet140.png'), fullPage: true });
  console.log('saved sheet140.png');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
