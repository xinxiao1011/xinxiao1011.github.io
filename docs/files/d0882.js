// 台面高度分级图（带 2D 桶索引，快版）
const fs=require('fs');
const BUF=fs.readFileSync('models/plate_src.stl');
const nT=BUF.readUInt32LE(80);
const S=2.386016545956327e-3, SZ0=445.6414490, OX=-0.9413, OY=1.6502, OZ=0.6526;
const W=(x,y,z)=>[OX+x*S, OY+y*S, OZ+(z-SZ0)*S];
const T=[]; let off=84;
for(let i=0;i<nT;i++){ off+=12; const t=[];
  for(let k=0;k<3;k++) t.push(W(BUF.readFloatLE(off+k*12),BUF.readFloatLE(off+k*12+4),BUF.readFloatLE(off+k*12+8)));
  off+=38; T.push(t); }
// 桶
const CELL=0.004, X0=-0.31,Z0=0.78,X1=-0.08,Z1=0.96;
const nx=Math.ceil((X1-X0)/CELL), nz=Math.ceil((Z1-Z0)/CELL);
const B=Array.from({length:nx*nz},()=>[]);
for(const t of T){
  const mx=Math.max(t[0][1],t[1][1],t[2][1]), mn=Math.min(t[0][1],t[1][1],t[2][1]);
  if(mx<1.99||mn>2.20) continue;
  const ax=Math.min(t[0][0],t[1][0],t[2][0]), bx=Math.max(t[0][0],t[1][0],t[2][0]);
  const az=Math.min(t[0][2],t[1][2],t[2][2]), bz=Math.max(t[0][2],t[1][2],t[2][2]);
  const i0=Math.max(0,Math.floor((ax-X0)/CELL)), i1=Math.min(nx-1,Math.floor((bx-X0)/CELL));
  const j0=Math.max(0,Math.floor((az-Z0)/CELL)), j1=Math.min(nz-1,Math.floor((bz-Z0)/CELL));
  for(let i=i0;i<=i1;i++) for(let j=j0;j<=j1;j++) B[j*nx+i].push(t);
}
function topAt(x,z,lo,hi){
  const i=Math.floor((x-X0)/CELL), j=Math.floor((z-Z0)/CELL);
  if(i<0||j<0||i>=nx||j>=nz) return null;
  let best=null;
  for(const [a,b,c] of B[j*nx+i]){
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
const code=y=>{ if(y===null) return '.'; if(y>2.1245) return 'A'; if(y>2.1180) return 'B'; if(y>2.1120) return 'C'; if(y>2.0900) return 'D'; return 'E'; };
const ST=0.002;
console.log('图例 A 顶≥2.1245（原固定盘顶） B 2.1180~2.1245（台面 2.1202） C 2.1120~2.1180（2.1155 台阶） D 2.0900~2.1120  E 更低  . 通孔');
for(let z=Z0;z<=1.00+1e-9;z+=ST){
  let r='z='+z.toFixed(3)+' ';
  for(let x=-0.308;x<=-0.082+1e-9;x+=ST) r+=code(topAt(x,z,1.995,2.200));
  console.log(r);
}
let mnx=9,mxx=-9,mnz=9,mxz=-9,n=0;
for(let z=0.74;z<=1.00;z+=0.0015) for(let x=-0.580;x<=-0.300;x+=0.0015){
  if(code(topAt(x,z,1.995,2.200))==='.'){ n++; if(x<mnx)mnx=x; if(x>mxx)mxx=x; if(z<mnz)mnz=z; if(z>mxz)mxz=z; }
}
console.log('\n通孔采样点',n,' 外接矩形 x '+mnx.toFixed(4)+'~'+mxx.toFixed(4)+'  z '+mnz.toFixed(4)+'~'+mxz.toFixed(4));
console.log('尺寸 mm', ((mxx-mnx)/S).toFixed(1),'×',((mxz-mnz)/S).toFixed(1), ' 中心', ((mnx+mxx)/2).toFixed(4), ((mnz+mxz)/2).toFixed(4));
