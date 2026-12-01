// 第 106 轮：量「旧固定盘」那个洞 —— 局部台面高度 / 洞口轮廓 / 洞底
const fs=require('fs');
const BUF=fs.readFileSync('models/plate_src.stl');
const nT=BUF.readUInt32LE(80);
const S=2.386016545956327e-3, SZ0=445.6414490, OX=-0.9413, OY=1.6502, OZ=0.6526;
const W=(x,y,z)=>[OX+x*S, OY+y*S, OZ+(z-SZ0)*S];
const D=(x,y,z)=>[(x-OX)/S, (y-OY)/S, (z-OZ)/S+SZ0];
const T=[]; let off=84;
for(let i=0;i<nT;i++){ off+=12; const t=[];
  for(let k=0;k<3;k++){ t.push(W(BUF.readFloatLE(off+k*12),BUF.readFloatLE(off+k*12+4),BUF.readFloatLE(off+k*12+8))); }
  off+=38; T.push(t); }
const BD={x0:-0.5095,x1:-0.3755,z0:0.7955,z1:0.9445};
const inB=p=>p[0]>BD.x0&&p[0]<BD.x1&&p[2]>BD.z0&&p[2]<BD.z1;
// 1) 洞口周边台面高度（水平面直方图，0.1mm 桶），排除固定盘本身（y>2.1195）
console.log('=== 周边台面水平面（x −0.62~−0.27 / z 0.71~1.03，排除盒内 y>2.11）===');
const h=new Map();
for(const t of T){
  const [a,b,c]=t;
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  const L=Math.hypot(nx,ny,nz)||1; ny/=L;
  if(Math.abs(ny)<0.95) continue;
  const cx=(a[0]+b[0]+c[0])/3, cy=(a[1]+b[1]+c[1])/3, cz=(a[2]+b[2]+c[2])/3;
  if(cx<-0.62||cx>-0.27||cz<0.71||cz>1.03) continue;
  if(ny>0){ // 朝上
    if(inB([cx,cy,cz])&&cy>2.110) continue;
    const k=Math.round(cy*10000)/10;
    h.set(k,(h.get(k)||0)+1);
  }
}
[...h.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).forEach(([y,n])=>console.log('  y='+y.toFixed(1)+'  '+n+' 面'));

// 2) 竖线剖面：沿 x 扫、z 固定 = 0.871；再沿 z 扫、x 固定 = −0.4425
function col(x,z){
  const ys=[];
  for(const t of T){
    const [a,b,c]=t;
    const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
    if(Math.abs(d)<1e-14) continue;
    const l1=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d;
    const l2=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
    const l3=1-l1-l2;
    if(l1< -1e-9||l2< -1e-9||l3< -1e-9) continue;
    ys.push(l1*a[1]+l2*b[1]+l3*c[1]);
  }
  ys.sort((p,q)=>p-q);
  const iv=[]; for(const y of ys){ if(!iv.length||y-iv[iv.length-1][1]>1e-5) iv.push([y,y]); else iv[iv.length-1][1]=y; }
  return iv.map(([p,q])=>p===q?p.toFixed(4):p.toFixed(4)+'~'+q.toFixed(4)).join(' | ');
}
console.log('\n=== 沿 X 扫（z=0.871，每 2mm）===');
for(let x=-0.545;x<=-0.340;x+=0.002) console.log('  x='+x.toFixed(4)+'  '+col(x,0.871));
console.log('\n=== 沿 Z 扫（x=−0.4425，每 2mm）===');
for(let z=0.775;z<=0.970;z+=0.002) console.log('  z='+z.toFixed(4)+'  '+col(-0.4425,z));
