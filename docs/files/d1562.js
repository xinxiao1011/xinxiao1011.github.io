// 点检：GLB 在几个关键点上有没有料、高度多少
const fs=require('fs');
function load(p){
  const buf=fs.readFileSync(p); const jl=buf.readUInt32LE(12);
  const js=JSON.parse(buf.slice(20,20+jl).toString('utf8')); const bin=buf.slice(20+jl+8);
  const acc=i=>{const a=js.accessors[i],bv=js.bufferViews[a.bufferView];const off=(bv.byteOffset||0)+(a.byteOffset||0);
    const n=a.count*(a.type==='VEC3'?3:1);
    if(a.componentType===5126){const f=new Float32Array(n);for(let k=0;k<n;k++)f[k]=bin.readFloatLE(off+k*4);return f;}
    if(a.componentType===5125){const u=new Uint32Array(n);for(let k=0;k<n;k++)u[k]=bin.readUInt32LE(off+k*4);return u;}
    const u=new Uint16Array(n);for(let k=0;k<n;k++)u[k]=bin.readUInt16LE(off+k*2);return u;};
  const P=js.meshes[0].primitives[0];
  return {pos:acc(P.attributes.POSITION), idx:acc(P.indices)};
}
const {pos,idx}=load('models/place_table.glb');
const nT=idx.length/3;
function hits(x,z){
  const out=[];
  for(let i=0;i<nT;i++){
    const ax=pos[idx[i*3]*3],ay=pos[idx[i*3]*3+1],az=pos[idx[i*3]*3+2];
    const bx=pos[idx[i*3+1]*3],by=pos[idx[i*3+1]*3+1],bz=pos[idx[i*3+1]*3+2];
    const cx=pos[idx[i*3+2]*3],cy=pos[idx[i*3+2]*3+1],cz=pos[idx[i*3+2]*3+2];
    const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
    if(Math.abs(d)<1e-14) continue;
    const l1=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d;
    const l2=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d;
    const l3=1-l1-l2;
    if(l1<-1e-9||l2<-1e-9||l3<-1e-9) continue;
    const y=l1*ay+l2*by+l3*cy;
    if(y>1.5) out.push(y);
  }
  out.sort((a,b)=>b-a);
  return out.slice(0,5).map(v=>v.toFixed(4));
}
for(const [x,z] of [[-0.20,0.872],[-0.20,0.90],[-0.20,0.84],[-0.23,0.872],[-0.16,0.872],[-0.27,0.872],[-0.13,0.872],[-0.442,0.884],[-0.442,0.82],[-0.442,0.92]])
  console.log('('+x+', '+z+') →', JSON.stringify(hits(x,z)));
