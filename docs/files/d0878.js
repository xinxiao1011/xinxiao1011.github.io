// 第 106 轮：台面上「固定盘那一片」的俯视高度图（找出真正的洞口轮廓）
const fs=require('fs');
const BUF=fs.readFileSync('models/plate_src.stl');
const nT=BUF.readUInt32LE(80);
const S=2.386016545956327e-3, SZ0=445.6414490, OX=-0.9413, OY=1.6502, OZ=0.6526;
const W=(x,y,z)=>[OX+x*S, OY+y*S, OZ+(z-SZ0)*S];
const T=[]; let off=84;
for(let i=0;i<nT;i++){ off+=12; const t=[];
  for(let k=0;k<3;k++) t.push(W(BUF.readFloatLE(off+k*12),BUF.readFloatLE(off+k*12+4),BUF.readFloatLE(off+k*12+8)));
  off+=38; T.push(t); }
// 只留 y 在 [2.00, 2.16] 与 [1.60,2.16] 的三角，建 2D 索引
function topAt(x,z,lo,hi){
  let best=null;
  for(const t of T){
    const [a,b,c]=t;
    if(Math.max(a[1],b[1],c[1])<lo||Math.min(a[1],b[1],c[1])>hi) continue;
    const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
    if(Math.abs(d)<1e-14) continue;
    const l1=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d;
    const l2=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
    const l3=1-l1-l2;
    if(l1<-1e-9||l2<-1e-9||l3<-1e-9) continue;
    const y=l1*a[1]+l2*b[1]+l3*c[1];
    if(y<lo||y>hi) continue;
    if(best===null||y>best) best=y;
  }
  return best;
}
const X0=-0.580,X1=-0.320,Z0=0.740,Z1=1.000,ST=0.002;
let hdr='        ';
for(let x=X0;x<=X1+1e-9;x+=ST) hdr+=((''+Math.round(x*1000)).slice(-3)).padStart(1);
console.log('=== 台面顶（2.05~2.16）高度图，x 每 2mm / z 每 2mm；"." = 没材料（=洞） ===');
console.log('   x: '+X0.toFixed(3)+' → '+X1.toFixed(3)+'   z 每行往下 +2mm');
for(let z=Z0;z<=Z1+1e-9;z+=ST){
  let row='z='+z.toFixed(3)+' ';
  for(let x=X0;x<=X1+1e-9;x+=ST){
    const y=topAt(x,z,2.050,2.1600);
    if(y===null) row+='.';
    else {
      const mm=Math.round((y-2.100)*1000);   // 相对 2.100 的 0.1mm
      row+= mm>=250?'#':(mm>=140?'9':(mm>=100?'8':(mm>=40?'5':(mm>=10?'2':'1'))));
    }
  }
  console.log(row);
}
console.log('\n图例：# 顶≥2.125（固定盘顶）  9 ≥2.114  8 ≥2.110  5 ≥2.104  2 ≥2.101  1 更低  . 洞');
