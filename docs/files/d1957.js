// 末端放置台.STL 基础体检：面数 / 包围盒 / 连通域 / 主要水平面高度
const fs = require('fs');
const SRC = 'D:/WorkBuddy/芯片/末端放置台.STL';
const buf = fs.readFileSync(SRC);
const nTri = buf.readUInt32LE(80);
console.log('文件', (buf.length/1048576).toFixed(1), 'MB  面数', nTri, ' 期望', (buf.length-84)/50);
const V = new Float32Array(nTri*9);
let off = 84;
let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9];
for (let i=0;i<nTri;i++){
  off += 12;
  for (let k=0;k<9;k++){ const v=buf.readFloatLE(off+k*4); V[i*9+k]=v; }
  off += 36+2;
  for (let k=0;k<3;k++){
    const a=V[i*9+k*3], b=V[i*9+k*3+1], c=V[i*9+k*3+2];
    if(a<mn[0])mn[0]=a; if(a>mx[0])mx[0]=a;
    if(b<mn[1])mn[1]=b; if(b>mx[1])mx[1]=b;
    if(c<mn[2])mn[2]=c; if(c>mx[2])mx[2]=c;
  }
}
console.log('包围盒 mm', mn.map(v=>v.toFixed(2)).join(', '), '~', mx.map(v=>v.toFixed(2)).join(', '));
console.log('尺寸 mm', [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]].map(v=>v.toFixed(2)).join(' × '));
console.log('中心 mm', [(mx[0]+mn[0])/2,(mx[1]+mn[1])/2,(mx[2]+mn[2])/2].map(v=>v.toFixed(2)).join(', '));

// 顶点焊接 → 连通域（按共享顶点）
const Q=100; const key=(x,y,z)=>Math.round(x*Q)+','+Math.round(y*Q)+','+Math.round(z*Q);
const vmap=new Map(); const tri=[];
for(let i=0;i<nTri;i++){
  const ids=[];
  for(let k=0;k<3;k++){
    const x=V[i*9+k*3],y=V[i*9+k*3+1],z=V[i*9+k*3+2];
    const s=key(x,y,z); let id=vmap.get(s);
    if(id===undefined){ id=vmap.size; vmap.set(s,id); }
    ids.push(id);
  }
  tri.push(ids);
}
const nv=vmap.size;
const par=new Int32Array(nv); for(let i=0;i<nv;i++)par[i]=i;
const find=a=>{ while(par[a]!==a){ par[a]=par[par[a]]; a=par[a]; } return a; };
const uni=(a,b)=>{ a=find(a); b=find(b); if(a!==b) par[a]=b; };
for(const t of tri){ uni(t[0],t[1]); uni(t[1],t[2]); }
// 用顶点坐标复位 → 统计
const coord=new Float64Array(nv*3);
for(const [s,id] of vmap){ const p=s.split(',').map(v=>+v/Q); coord[id*3]=p[0]; coord[id*3+1]=p[1]; coord[id*3+2]=p[2]; }
const comps=new Map();
for(let i=0;i<nv;i++){ const r=find(i); if(!comps.has(r)) comps.set(r,{n:0,mn:[1e9,1e9,1e9],mx:[-1e9,-1e9,-1e9]}); const c=comps.get(r); c.n++;
  for(let a=0;a<3;a++){ const v=coord[i*3+a]; if(v<c.mn[a])c.mn[a]=v; if(v>c.mx[a])c.mx[a]=v; } }
const list=[...comps.values()].sort((a,b)=>b.n-a.n);
console.log('\n连通域', list.length, ' 顶点总数', nv);
list.slice(0,25).forEach((c,i)=>{
  const sz=[c.mx[0]-c.mn[0],c.mx[1]-c.mn[1],c.mx[2]-c.mn[2]].map(v=>v.toFixed(0));
  const ct=[(c.mx[0]+c.mn[0])/2,(c.mx[1]+c.mn[1])/2,(c.mx[2]+c.mn[2])/2].map(v=>v.toFixed(1));
  console.log('  #'+i, String(c.n).padStart(7), '尺寸', sz.join('×').padEnd(18), '中心', ct.join(', '), ' y', c.mn[1].toFixed(1)+'~'+c.mx[1].toFixed(1));
});
// 水平面直方图（法向 |ny|>0.9 的三角，按质心 y 分 1mm 桶）
const hist=new Map();
for(let i=0;i<nTri;i++){
  const ax=V[i*9],ay=V[i*9+1],az=V[i*9+2],bx=V[i*9+3],by=V[i*9+4],bz=V[i*9+5],cx=V[i*9+6],cy=V[i*9+7],cz=V[i*9+8];
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx2=cx-ax,vy2=cy-ay,vz2=cz-az;
  const nx=uy*vz2-uz*vy2,ny=uz*vx2-ux*vz2,nz=ux*vy2-uy*vx2;
  const L=Math.hypot(nx,ny,nz)||1;
  if(Math.abs(ny/L)<0.9) continue;
  const y=(ay+by+cy)/3;
  const k=Math.round(y);
  hist.set(k,(hist.get(k)||0)+1);
}
const top=[...hist.entries()].sort((a,b)=>b[1]-a[1]).slice(0,18);
console.log('\n主要水平面（1mm 桶，面数）:');
top.forEach(([y,n])=>console.log('  y='+String(y).padStart(7)+' mm  '+n+' 面'));
