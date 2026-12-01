// 第 105 轮：STL vs 现场景每个零件的覆盖核对 + 旧件面数统计
const fs = require('fs');
const BUF = fs.readFileSync('models/plate_src.stl');
const nT = BUF.readUInt32LE(80);
const S = 2.386016545956327e-3;
const OX = -0.9413, OY = 1.6502, OZ = 0.6526, SZ0 = 445.6414490;
const W2 = (x,y,z) => [OX + x*S, OY + y*S, OZ + (z-SZ0)*S];   // STL -> world
const D2 = (x,y,z) => [(x-OX)/S, (y-OY)/S, (z-OZ)/S + SZ0];   // world -> STL

// 预先读全部三角质心（world）
const cx = new Float64Array(nT), cy = new Float64Array(nT), cz = new Float64Array(nT);
let off = 84;
for (let i=0;i<nT;i++){
  off += 12;
  let sx=0, sy=0, sz=0;
  for (let k=0;k<3;k++){
    const x=BUF.readFloatLE(off+k*12), y=BUF.readFloatLE(off+k*12+4), z=BUF.readFloatLE(off+k*12+8);
    const w = W2(x,y,z); sx+=w[0]; sy+=w[1]; sz+=w[2];
  }
  cx[i]=sx/3; cy[i]=sy/3; cz[i]=sz/3;
  off += 36+2;
}

const PARTS = JSON.parse(fs.readFileSync('tools/qa/_scratch/round105/parts.json','utf8'));
console.log('=== 覆盖核对：每个现存零件 bbox 内 STL 有多少三角面 ===');
let miss = [];
for (const p of PARTS.sort((a,b)=>b.tris-a.tris)) {
  const [mn, mx] = p.bb;
  const m = 0.0008;   // 0.8 mm 容差
  let n = 0;
  for (let i=0;i<nT;i++) if (cx[i]>mn[0]-m && cx[i]<mx[0]+m && cy[i]>mn[1]-m && cy[i]<mx[1]+m && cz[i]>mn[2]-m && cz[i]<mx[2]+m) n++;
  const tag = n>0 ? 'OK ' : '!! ';
  if (!n) miss.push(p.n);
  console.log(' ', tag, p.n.padEnd(20), String(p.tris).padStart(7), ' 件  STL 内', String(n).padStart(6), ' 面');
}
console.log('\n未被 STL 覆盖的件：', miss.length ? miss.join('、') : '（无）');

// 三处旧件在 STL 里的面数
const boxes = {
  '旧吸盘（竖直圆柱 r<0.070，y 1.870~2.0795）': {cyl:[-0.4425, 0.871, 0.070], y:[1.870,2.0795]},
  '旧固定盘（x −0.5095~−0.3755 / y 2.0790~2.1278 / z 0.7955~0.9445）': {box:[[-0.5095,2.0790,0.7955],[-0.3755,2.1278,0.9445]]},
  '旧夹爪（x −0.272~−0.140 / y 1.740~2.0745 / z 0.845~0.985）': {box:[[-0.272,1.740,0.845],[-0.140,2.0745,0.985]]},
};
console.log('\n=== STL 里三处旧件的面数 ===');
for (const [k, v] of Object.entries(boxes)) {
  let n = 0;
  for (let i=0;i<nT;i++) {
    if (v.cyl) { const [ax,az,r]=v.cyl; if (Math.hypot(cx[i]-ax, cz[i]-az)<r && cy[i]>v.y[0] && cy[i]<v.y[1]) n++; }
    else { const [a,b]=v.box; if (cx[i]>a[0]&&cx[i]<b[0]&&cy[i]>a[1]&&cy[i]<b[1]&&cz[i]>a[2]&&cz[i]<b[2]) n++; }
  }
  console.log('  ', k, '→', n, '面');
}
// 顶部高度分布（world mm）
console.log('\n=== STL 最高一带（world y，mm 桶）===');
const h = new Map();
for (let i=0;i<nT;i++) { const k = (Math.round((cy[i]-1.6502)/S)); if (k>150) h.set(k,(h.get(k)||0)+1); }
[...h.entries()].sort((a,b)=>b[0]-a[0]).slice(0,10).forEach(([y,n])=>console.log('  STL y='+y+'mm → world '+(1.6502+y*S).toFixed(4)+'  ('+n+' 面)'));
