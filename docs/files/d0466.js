/**
 * 第 138 轮 · 出图：把「吸取末端执行器」四个窗口的末端速度剖面画出来（改前 vs 改后）。
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round138');
const DT = 1 / 60;

function load(file) {
  const raw = fs.readFileSync(path.join(OUT, file), 'utf8').trim().split('\n');
  const head = raw.shift().split(',');
  return raw.map(l => {
    const p = l.split(',');
    const o = {}; head.forEach((h, i) => o[h] = (h === 'lab') ? p[i] : Number(p[i]));
    return o;
  });
}

function windowSpeed(R, st, segs) {
  // 段在时间上一定连续：起点 = 第一个 local>0 的帧（跳过前导），终点 = 最后一个匹配帧
  const cand = [];
  for (let i = 0; i < R.length; i++) {
    if (R[i].act && R[i].stage === st && segs.includes(R[i].seg) && R[i].local > 0) cand.push(i);
  }
  const i0 = cand[0], i1 = cand[cand.length - 1];

  const pts = [];
  const segStat = [];
  let curSeg = R[i0].seg, accLen = 0, accT = 0;
  for (let i = i0; i <= i1; i++) {
    if (i === i0) { pts.push([0, 0]); continue; }
    const p = R[i - 1], q = R[i];
    const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    pts.push([(i - i0) * DT, d / DT]);
    accLen += d; accT += DT;
    if (R[i].seg !== curSeg || i === i1) {
      segStat.push({ seg: curSeg, len: +accLen.toFixed(4), T: +accT.toFixed(3), v: +(accLen / accT).toFixed(4) });
      curSeg = R[i].seg; accLen = 0; accT = 0;
    }
  }
  return { pts, segStat };
}

const nowR = load('track.csv');
const oldR = load('track_old.csv');

const CASES = [
  { st: 0, segs: [0, 1, 2], name: '流程一 · 取夹爪', sub: '法兰盘 → 夹爪件 → 吸走' },
  { st: 1, segs: [0, 1, 2, 3], name: '流程二 · 取吸盘', sub: '含「贴住盘顶」接触停顿' },
  { st: 2, segs: [0, 1, 2], name: '流程三 · 取喷胶', sub: '法兰盘 → 点胶阀安装盘 → 吸走' },
  { st: 1, segs: [22, 23, 24, 25], name: '流程二 · 放回吸盘', sub: '返回 → 压回盘顶 → 退出' },
];

const data = CASES.map(c => ({
  name: c.name, sub: c.sub,
  old: windowSpeed(oldR, c.st, c.segs),
  now: windowSpeed(nowR, c.st, c.segs),
}));
fs.writeFileSync(path.join(OUT, 'speed.json'), JSON.stringify(data));

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#f6f7f9;font-family:"Microsoft YaHei",system-ui,sans-serif;color:#1d2129}
  .wrap{padding:18px 20px 8px}
  h1{font-size:19px;margin:0 0 4px;font-weight:600}
  .hint{font-size:12px;color:#6b7280;margin-bottom:14px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px 12px 6px}
  .t{font-size:14px;font-weight:600}
  .s{font-size:11px;color:#6b7280;margin:2px 0 8px}
  canvas{display:block;width:100%;height:190px}
  .lg{font-size:11px;color:#6b7280;margin-top:6px;display:flex;gap:14px}
  .dot{display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-right:5px}
</style></head><body><div class="wrap">
<h1>末端执行器「吸取 / 放回」动作 · 末端线速度剖面</h1>
<div class="hint">纵轴 = 法兰中心的实际移动速度（m/s）；横轴 = 该动作内的秒数。灰 = 改动前，蓝 = 改动后。</div>
<div class="grid">
${data.map((d, i) => `<div class="card"><div class="t">${d.name}</div><div class="s">${d.sub}</div>
<canvas id="c${i}" width="640" height="380"></canvas>
<div class="lg"><span><i class="dot" style="background:#9ca3af"></i>改动前</span><span><i class="dot" style="background:#2563eb"></i>改动后</span><span id="stat${i}" style="margin-left:auto"></span></div></div>`).join('')}
</div></div>
<script>
const D=${JSON.stringify(data)};
function draw(id, d){
  const cv=document.getElementById(id), ctx=cv.getContext('2d');
  const W=cv.width,H=cv.height, L=52,R=16,T=14,B=34;
  ctx.clearRect(0,0,W,H);
  const all=[...d.old.pts,...d.now.pts];
  const tmax=Math.max(...all.map(p=>p[0]));
  const vmax=Math.max(...all.map(p=>p[1]));
  const yTop=Math.ceil(vmax*10)/10+0.05;
  const X=t=>L+(W-L-R)*t/tmax, Y=v=>H-B-(H-T-B)*v/yTop;
  // 网格
  ctx.strokeStyle='#eef0f3'; ctx.lineWidth=1;
  for(let i=0;i<=4;i++){const v=yTop*i/4;ctx.beginPath();ctx.moveTo(L,Y(v));ctx.lineTo(W-R,Y(v));ctx.stroke();}
  ctx.fillStyle='#9ca3af'; ctx.font='11px sans-serif'; ctx.textAlign='right';
  for(let i=0;i<=4;i++){const v=yTop*i/4;ctx.fillText(v.toFixed(2),L-8,Y(v)+4);}
  ctx.textAlign='center';
  const nt=4;
  for(let i=0;i<=nt;i++){const t=tmax*i/nt;ctx.fillText(t.toFixed(1)+'s',X(t),H-12);}
  // 轴
  ctx.strokeStyle='#d1d5db';ctx.beginPath();ctx.moveTo(L,H-B);ctx.lineTo(W-R,H-B);ctx.stroke();
  // 均值线
  function line(pts,color,w,dash){
    ctx.save();ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash||[]);
    ctx.beginPath();pts.forEach((p,i)=>{const x=X(p[0]),y=Y(p[1]);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
    ctx.stroke();ctx.restore();
  }
  line(d.old.pts,'#9ca3af',1.6,[4,3]);
  line(d.now.pts,'#2563eb',2.2);
  ctx.restore&&0;
  // 统计
  const mv=d.now.segStat.filter(s=>s.len>=0.06).map(s=>s.v);
  const mean=mv.reduce((a,b)=>a+b,0)/mv.length;
  const dev=Math.max(...mv.map(v=>Math.abs(v-mean)/mean))*100;
  document.getElementById('stat'+id.slice(1)).textContent='各段均速 '+mean.toFixed(3)+' m/s · 离散 '+dev.toFixed(2)+'%';
}
D.forEach((d,i)=>draw('c'+i,d));
</script></body></html>`;

fs.writeFileSync(path.join(OUT, 'speed.html'), html);

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1360, height: 900, deviceScaleFactor: 2 });
  await pg.goto('file://' + path.join(OUT, 'speed.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 600));
  await pg.screenshot({ path: path.join(OUT, 'speed_profile.png'), fullPage: true });
  console.log('saved speed_profile.png');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
