// 台面高度分级图（找出吸盘口的真实轮廓 + 周边台阶在哪一层）
const fs=require('fs');
const BUF=fs.readFileSync('models/plate_src.stl');
const nT=BUF.readUInt32LE(80);
const S=2.386016545956327e-3, SZ0=445.6414490, OX=-0.9413, OY=1.6502, OZ=0.6526;
const W=(x,y,z)=>[OX+x*S, OY+y*S, OZ+(z-SZ0)*S];
const T=[]; let off=84;
for(let i=0;i<nT;i++){ off+=12; const t=[];
  for(let k=0;k<3;k++) t.push(W(BUF.readFloatLE(off+k*12),BUF.readFloatLE(off+k*12+4),BUF.readFloatLE(off+k*12+8)));
  off+=38; T.push(t); }
const C=T.filter(t=>Math.max(t[0][1],t[1][1],t[2][1])>1.99 && Math.min(t[0][1],t[1][1],t[2][1])<2.20);
console.log('参与三角', C.length);
function topAt(x,z,lo,hi){
  let best=null;
  for(const [a,b,c] of C){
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
const X0=-0.580,X1=-0.300,Z0=0.740,Z1=1.000,ST=0.003;
console.log('\n图例 A 顶≥2.1245（原固定盘顶）  B 2.118~2.1245（台面 2.1202）  C 2.112~2.118（2.1155 台阶）  D 2.09~2.112  E 更低  . 通孔');
for(let z=Z0;z<=Z1+1e-9;z+=ST){
  let r='z='+z.toFixed(3)+' ';
  for(let x=X0;x<=X1+1e-9;x+=ST) r+=code(topAt(x,z,1.995,2.200));
  console.log(r);
}
// 洞口（. 区）外接矩形
let mnx=9,mxx=-9,mnz=9,mxz=-9;
for(let z=Z0;z<=Z1;z+=0.002) for(let x=X0;x<=X1;x+=0.002){
  if(code(topAt(x,z,1.995,2.200))==='.'){ if(x<mnx)mnx=x; if(x>mxx)mxx=x; if(z<mnz)mnz=z; if(z>mxz)mxz=z; }
}
console.log('\n通孔外接矩形 x '+mnx.toFixed(4)+'~'+mxx.toFixed(4)+'  z '+mnz.toFixed(4)+'~'+mxz.toFixed(4));
console.log('尺寸 mm', ((mxx-mnx)/S).toFixed(1), '×', ((mxz-mnz)/S).toFixed(1));
