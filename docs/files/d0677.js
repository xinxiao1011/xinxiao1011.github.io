// 直接读 models/place_table.glb，做俯视高度网格（带桶索引，纯 Node，秒级）
const fs=require('fs');
const buf=fs.readFileSync('models/place_table.glb');
const jl=buf.readUInt32LE(12);
const js=JSON.parse(buf.slice(20,20+jl).toString('utf8'));
const binOff=20+jl+8;
const bin=buf.slice(binOff);
function acc(i){
  const a=js.accessors[i], bv=js.bufferViews[a.bufferView];
  const off=(bv.byteOffset||0)+(a.byteOffset||0);
  const n=a.count*(a.type==='VEC3'?3:1);
  if(a.componentType===5126){ const f=new Float32Array(n); for(let k=0;k<n;k++) f[k]=bin.readFloatLE(off+k*4); return f; }
  if(a.componentType===5125){ const u=new Uint32Array(n); for(let k=0;k<n;k++) u[k]=bin.readUInt32LE(off+k*4); return u; }
  const u=new Uint16Array(n); for(let k=0;k<n;k++) u[k]=bin.readUInt16LE(off+k*2); return u;
}
const P=js.meshes[0].primitives[0];
const pos=acc(P.attributes.POSITION), idx=acc(P.indices);
const nT=idx.length/3;
const T=new Float64Array(nT*9);
for(let i=0;i<nT;i++) for(let k=0;k<3;k++){
  const v=idx[i*3+k];
  T[i*9+k*3]=pos[v*3]; T[i*9+k*3+1]=pos[v*3+1]; T[i*9+k*3+2]=pos[v*3+2];
}
console.log('三角',nT);
const CELL=0.004, X0=-0.62,Z0=0.72,X1=-0.08,Z1=1.10;
const nx=Math.ceil((X1-X0)/CELL), nz=Math.ceil((Z1-Z0)/CELL);
const B=Array.from({length:nx*nz},()=>[]);
for(let i=0;i<nT;i++){
  const y0=T[i*9+1],y1=T[i*9+4],y2=T[i*9+7];
  if(Math.max(y0,y1,y2)<2.0) continue;
  const xs=[T[i*9],T[i*9+3],T[i*9+6]], zs=[T[i*9+2],T[i*9+5],T[i*9+8]];
  const i0=Math.max(0,Math.floor((Math.min(...xs)-X0)/CELL)), i1=Math.min(nx-1,Math.floor((Math.max(...xs)-X0)/CELL));
  const j0=Math.max(0,Math.floor((Math.min(...zs)-Z0)/CELL)), j1=Math.min(nz-1,Math.floor((Math.max(...zs)-Z0)/CELL));
  for(let a=i0;a<=i1;a++) for(let b2=j0;b2<=j1;b2++) B[b2*nx+a].push(i);
}
function topAt(x,z){
  const i=Math.floor((x-X0)/CELL), j=Math.floor((z-Z0)/CELL);
  if(i<0||j<0||i>=nx||j>=nz) return null;
  let best=null;
  for(const ti of B[j*nx+i]){
    const ax=T[ti*9],ay=T[ti*9+1],az=T[ti*9+2],bx=T[ti*9+3],by=T[ti*9+4],bz=T[ti*9+5],cx=T[ti*9+6],cy=T[ti*9+7],cz=T[ti*9+8];
    const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
    if(Math.abs(d)<1e-14) continue;
    const l1=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d;
    const l2=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d;
    const l3=1-l1-l2;
    if(l1<-1e-9||l2<-1e-9||l3<-1e-9) continue;
    const y=l1*ay+l2*by+l3*cy;
    if(y<2.0) continue;
    if(best===null||y>best) best=y;
  }
  return best;
}
const code=y=>y===null?'.':(y>2.1245?'A':(y>2.1190?'B':(y>2.1000?'C':'D')));
let holes=0,tot=0,mn=9,mx=-9;
console.log('\n=== 吸盘位（2mm，x −0.578→−0.312）A>2.1245 B>2.1190 C>2.1000 D 更低 . 通孔 ===');
for(let z=0.822;z<=0.950;z+=0.002){
  let r='z='+z.toFixed(3)+' ';
  for(let x=-0.578;x<=-0.312;x+=0.002){ const y=topAt(x,z); tot++; if(y===null)holes++; else {if(y<mn)mn=y; if(y>mx)mx=y;} r+=code(y); }
  console.log(r);
}
console.log('\n采样',tot,' 通孔',holes,' 命中高度',mn===9?'-':mn.toFixed(4),'~',mx===-9?'-':mx.toFixed(4));
let h2=0,t2=0,m2=9,x2=-9;
console.log('\n=== 夹爪位（4mm，x −0.290→−0.110）E 2.0800~2.1000 ===');
for(let z=0.800;z<=1.030;z+=0.004){
  let r='z='+z.toFixed(3)+' ';
  for(let x=-0.290;x<=-0.110;x+=0.004){ const y=topAt(x,z); t2++; if(y===null)h2++; else {if(y<m2)m2=y; if(y>x2)x2=y;} r+= y===null?'.':(y>2.1245?'A':(y>2.1190?'B':(y>2.1000?'C':(y>2.0800?'E':'D')))); }
  console.log(r);
}
console.log('\n采样',t2,' 通孔',h2,' 命中高度',m2===9?'-':m2.toFixed(4),'~',x2===-9?'-':x2.toFixed(4));
