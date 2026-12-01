/** 第 141 轮：视觉识别投影面板 —— 交付对照图 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round141');
const b64 = (f) => fs.readFileSync(path.join(OUT, f)).toString('base64');

(async () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{background:#0a1017;font-family:"Microsoft YaHei",system-ui,sans-serif;padding:26px 28px 30px;width:1200px}
    h1{color:#eaf4fd;font-size:22px;font-weight:700;letter-spacing:.3px}
    .sub{color:#63839a;font-size:12.5px;margin:6px 0 18px;line-height:1.7}
    .sub b{color:#9fc6dd}
    .row{display:flex;gap:14px;margin-bottom:14px}
    .cell{background:#101a24;border:1px solid #1c3143;border-radius:11px;padding:9px 9px 11px;flex:1;min-width:0}
    .cell img{display:block;width:100%;border-radius:6px;background:#070c12}
    .tag{display:inline-block;font-size:10.5px;font-weight:700;color:#08111a;background:#79d5f4;border-radius:4px;padding:1.5px 7px;margin-bottom:8px}
    .tag.g{background:#43d089}.tag.r{background:#f88a8a}.tag.b{background:#9db3c6}.tag.y{background:#ffd166}
    .cap{color:#8aa9be;font-size:11.8px;line-height:1.6;margin-top:8px}
    .cap b{color:#e2f1fc}
    .num{color:#5ee08a;font-weight:700}
    table{border-collapse:collapse;margin-top:16px;width:100%;font-size:11.5px}
    th,td{border:1px solid #1c3143;padding:5px 8px;text-align:left;color:#9db8cb}
    th{background:#12202c;color:#cfe6f6;font-weight:600}
    td.c{text-align:center}
    .k{color:#d8ebf8}
    .ok{color:#5ee08a}.ng{color:#f88a8a}.cy{color:#67e8f9}
    .foot{margin-top:14px;color:#5c7a90;font-size:11.5px;line-height:1.75}
    .foot b{color:#9fc6dd}
    .foot code{color:#a8d8f0;font-family:Consolas,monospace;font-size:11px}
  </style></head><body>
    <h1>视觉识别投影面板 · 3D 视口右上角</h1>
    <div class="sub">
      把流程里<b>所有需要摄像头识别的瞬态</b>实时投影到右上角这块面板上：面板里的画面是<b>真的第二视角</b>
      （同一个渲染器、同一个场景，只把取景窗那一小块用摄像头机位重画一遍），不是贴图也不是录屏。<br>
      四个识别窗口：<b>流程一 · 盒体</b>、<b>流程二 · 芯片</b>、<b>流程四 · 散热器</b>（CAM-1，传送带上方），
      <b>流程十 · 成品盒</b>（CAM-2，传送带二正上方）。
    </div>
    <div class="row">
      <div class="cell"><div class="tag b">待机 · IDLE</div><img src="data:image/png;base64,${b64('vp_idle.png')}">
        <div class="cap">没到识别段时是待机屏：取景框、十字、网格都在，底部 <b>目标 —</b>。</div></div>
      <div class="cell"><div class="tag">识别中 · 扫描光带自上而下</div><img src="data:image/png;base64,${b64('vp_scan1b.png')}">
        <div class="cap">流程一下料识别：盒子在带面上，<b>青色识别框</b>（场景里的 <code>FLOW_SCAN</code>）套住工件，
          面板左上角走 <b class="num">识别中 79%</b>，底部进度条同步。</div></div>
      <div class="cell"><div class="tag g">识别成功 · PASS</div><img src="data:image/png;base64,${b64('vp_ok.png')}">
        <div class="cap">判定后画面上打 <b class="ok">✓ 识别成功</b>，边框/指示点转绿，
          底栏给 <b class="num">PASS 99.9%</b> 置信度，停 <b>2 s</b> 再回待机。</div></div>
    </div>
    <div class="row">
      <div class="cell"><div class="tag y">流程四 · 散热器识别</div><img src="data:image/png;base64,${b64('vp_scan4.png')}">
        <div class="cap">同一路 CAM-1，目标换成散热器；底栏自动改成 <b>目标 散热器</b>。</div></div>
      <div class="cell"><div class="tag">流程十 · CAM-2 成品识别</div><img src="data:image/png;base64,${b64('vp_scan10.png')}">
        <div class="cap">切到<b>摄像头2</b>（传送带二正上方 236 mm），俯视成品盒；右上角机位标 <b class="cy">CAM-2</b>。</div></div>
      <div class="cell"><div class="tag r">识别失败 · NG</div><img src="data:image/png;base64,${b64('vp_ng.png')}">
        <div class="cap">判定不过时红框 + <b class="ng">✕ 特征不匹配</b>，底栏 <b class="ng">NG</b>。
          判定是<b>真条件</b>（目标是否在取景框内 / 盒盖是否扣上 / 散热器是否落在带面），不是随机假报。</div></div>
    </div>

    <table>
      <tr><th style="width:110px">识别窗口</th><th style="width:70px">机位</th><th>识别对象</th><th style="width:210px">判定条件</th><th style="width:120px">面板文案</th></tr>
      <tr><td class="k">流程一 · seg 10/18</td><td class="c">CAM-1</td><td>盒体（传送带摄像头下方）</td><td>目标投影在取景框内（NDC ±0.92）</td><td class="ok">识别成功 / PASS</td></tr>
      <tr><td class="k">流程二 · seg 16/18</td><td class="c">CAM-1</td><td>芯片（盒内）</td><td>同上</td><td class="ok">识别成功 / PASS</td></tr>
      <tr><td class="k">流程四 · seg 9/16</td><td class="c">CAM-1</td><td>散热器（带面）</td><td>目标在框内 <b>且</b> 散热器落在带面 ±120 mm</td><td class="ok">识别成功 / PASS</td></tr>
      <tr><td class="k">流程十 · seg 4/13</td><td class="c">CAM-2</td><td>成品盒（连盖）</td><td>目标在框内 <b>且</b> 盒盖高度正确</td><td class="ok">识别成功 / PASS</td></tr>
    </table>

    <div class="foot">
      <b>实现要点</b>：面板用 <b>同一个 WebGLRenderer 的 scissor 裁剪区</b>做画中画（不另开第二个渲染器，
      165 万面的几何/纹理不重复上传）；取景窗在 DOM 上留透明，露出下面 canvas 的那一块。
      机位取实物包围盒实测值（CAM-1 镜头 1.046/2.545/0.760；CAM-2 镜头 0.0119/2.404/2.178），
      <b>固定机位不跟件跑</b>——件自己走进画面，才像真拍的。<br>
      <b>代价</b>：面板实时那几秒 171 → 161 fps（headless 实测，约 6%），非识别段完全不渲染。
      <b>对其它界面无影响</b>：部件标签会自动避开面板（<code>reserved</code>）、部件信息卡自动让到面板下方。
    </div>
  </body></html>`;
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 1000, deviceScaleFactor: 2 });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: path.join(OUT, 'sheet141.png'), fullPage: true });
  console.log('saved sheet141.png');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
