// 读 place_table.glb：求「吸盘位通孔」的精确外接矩形（俯视 1mm 采样，无盖板遮挡的部分也一并给出）
const fs=require('fs');
const buf=fs.readFileSync('models/place_table.glb');
const jl=buf.readUInt32LE(12);
const js=JSON.parse(buf.slice(20,20+jl).toString('utf8'));
const bin=buf.slice(20+jl+8);
function acc(i){const a=js.accessors[i],bv=js.bufferViews[a.bufferView];const off=(bv.byteOffset||0)+(a.byteOffset||0);
 const n=a.count*(a.type==='VEC3'?3:1);
 if(a.componentType===5126){const f=new Float32Array(n);for(let k=0;k<n;k++)f[k]=bin.readFloatLE(off+k*4);return f;}
 if(a.componentType===5125){const u=new Uint32Array(n);for(let k=0;k<n;k++)u[k]=bin.readUInt32LE(off+k*4);return u;}
 const u=new Uint16Array(n);for(let k=0;k<n;k++)u[k]=bin.readUInt16LE(off+k*2);return u;}
const P=js.meshes[0].primitives[0];
const pos=acc(P.attributes.POSITION), idx=acc(P.indices);
const nT=idx.length/3;
const CELL=0.004,X0=-0.62,Z0=0.72,X1=-0.08,Z1=1.10;
const nx=Math.ceil((X1-X0)/CELL),nz=Math.ceil((Z1-Z0)/CELL);
const B=Array.from({length:nx*nz},()=>[]);
for(let i=0;i<nT;i++){
  const y=[pos[idx[i*3]*3+1],pos[idx[i*3+1]*3+1],pos[idx[i*3+2]*3+1]];
  if(Math.max(...y)<2.0) continue;
  const xs=[pos[idx[i*3]*3],pos[idx[i*3+1]*3],pos[idx[i*3+2]*3]];
  const zs=[pos[idx[i*3]*3+2],pos[idx[i*3+1]*3+2],pos[idx[i*3+2]*3+2]];
  const i0=Math.max(0,Math.floor((Math.min(...xs)-X0)/CELL)),i1=Math.min(nx-1,Math.floor((Math.max(...xs)-X0)/CELL));
  const j0=Math.max(0,Math.floor((Math.min(...zs)-Z0)/CELL)),j1=Math.min(nz-1,Math.floor((Math.max(...zs)-Z0)/CELL));
  for(let a=i0;a<=i1;a++)for(let b2=j0;b2<=j1;b2++)B[b2*nx+a].push(i);
}
function topAt(x,z){
  const i=Math.floor((x-X0)/CELL),j=Math.floor((z-Z0)/CELL);
  if(i<0||j<0||i>=nx||j>=nz) return null;
  let best=null;
  for(const ti of B[j*nx+i]){
    const ax=pos[idx[ti*3]*3],ay=pos[idx[ti*3]*3+1],az=pos[idx[ti*3]*3+2];
    const bx=pos[idx[ti*3+1]*3],by=pos[idx[ti*3+1]*3+1],bz=pos[idx[ti*3+1]*3+2];
    const cx=pos[idx[ti*3+2]*3],cy=pos[idx[ti*3+2]*3+1],cz=pos[idx[ti*3+2]*3+2];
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
// 吸盘位窗口
let mnx=9,mxx=-9,mnz=9,mxz=-9,n=0;
for(let z=0.780;z<=0.960;z+=0.001) for(let x=-0.600;x<=-0.300;x+=0.001){
  if(topAt(x,z)===null){n++; if(x<mnx)mnx=x; if(x>mxx)mxx=x; if(z<mnz)mnz=z; if(z>mxz)mxz=z;}
}
console.log('吸盘位 通孔采样',n,'外接 x',mnx.toFixed(4),'~',mxx.toFixed(4),' z',mnz.toFixed(4),'~',mxz.toFixed(4));
console.log('  → 世界尺寸', (mxx-mnx).toFixed(4),'×',(mxz-mnz).toFixed(4),' = 实机', ((mxx-mnx)/2.386016545956327e-3).toFixed(1),'×',((mxz-mnz)/2.386016545956327e-3).toFixed(1),'mm');
// 夹爪位窗口
let a=9,b=-9,c=9,d=-9,m=0;
for(let z=0.780;z<=1.000;z+=0.001) for(let x=-0.310;x<=-0.090;x+=0.001){
  if(topAt(x,z)===null){m++; if(x<a)a=x; if(x>b)b=x; if(z<c)c=z; if(z>d)d=z;}
}
console.log('夹爪位 通孔采样',m,'外接 x',a.toFixed(4),'~',b.toFixed(4),' z',c.toFixed(4),'~',d.toFixed(4));
console.log('  → 实机', ((b-a)/2.386016545956327e-3).toFixed(1),'×',((d-c)/2.386016545956327e-3).toFixed(1),'mm');
