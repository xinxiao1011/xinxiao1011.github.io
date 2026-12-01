// 台板（y 2.0790~2.1160）在吸盘那一片的「有料/无料」图 + 洞口精确边界
const fs=require('fs');
const BUF=fs.readFileSync('models/plate_src.stl');
const nT=BUF.readUInt32LE(80);
const S=2.386016545956327e-3, SZ0=445.6414490, OX=-0.9413, OY=1.6502, OZ=0.6526;
const W=(x,y,z)=>[OX+x*S, OY+y*S, OZ+(z-SZ0)*S];
const T=[]; let off=84;
for(let i=0;i<nT;i++){ off+=12; const t=[];
  for(let k=0;k<3;k++) t.push(W(BUF.readFloatLE(off+k*12),BUF.readFloatLE(off+k*12+4),BUF.readFloatLE(off+k*12+8)));
  off+=38; T.push(t); }
// 只保留与台板区间相交的三角
const PL=T.filter(t=>Math.max(t[0][1],t[1][1],t[2][1])>2.0795 && Math.min(t[0][1],t[1][1],t[2][1])<2.1160);
console.log('台板区间相关三角', PL.length);
function hit(x,z){
  for(const [a,b,c] of PL){
    const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
    if(Math.abs(d)<1e-14) continue;
    const l1=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d;
    const l2=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
    const l3=1-l1-l2;
    if(l1<-1e-9||l2<-1e-9||l3<-1e-9) continue;
    const y=l1*a[1]+l2*b[1]+l3*c[1];
    if(y>2.0795&&y<2.1160) return true;
  }
  return false;
}
const X0=-0.640,X1=-0.280,Z0=0.700,Z1=1.040,ST=0.004;
let head='            ';
for(let x=X0;x<=X1+1e-9;x+=ST) head+=(Math.round(x*1000)).toString().slice(-1);
console.log(head);
const rows=[];
for(let z=Z0;z<=Z1+1e-9;z+=ST){
  let r='z='+z.toFixed(3)+'  ';
  for(let x=X0;x<=X1+1e-9;x+=ST) r += hit(x,z)?'#':'.';
  rows.push(r);
}
console.log(rows.join('\n'));
// 洞口（无料连通区）边界：找 z=0.871 与 x=-0.4425 两条线的无料区间
function scanLine(fixed,fixedVal,from,to,isX){
  const out=[]; let st=null;
  for(let v=from;v<=to;v+=0.001){
    const x=isX?v:fixedVal, z=isX?fixedVal:v;
    const h=hit(x,z);
    if(!h&&st===null) st=v;
    if(h&&st!==null){ out.push([st,v-0.001]); st=null; }
  }
  if(st!==null) out.push([st,to]);
  return out.map(([a,b])=>(a*1000).toFixed(0)+'~'+(b*1000).toFixed(0)+'mm').join(', ');
}
console.log('\nz=0.871 沿 X 的无料区:', scanLine(0.871,0,-0.640,-0.280,true));
console.log('x=-0.4425 沿 Z 的无料区:', scanLine(-0.4425,0,0.700,1.040,false));
