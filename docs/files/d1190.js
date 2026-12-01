const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9234,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:800});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message));
 await pg.goto('http://127.0.0.1:9234/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1000);
 const r=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,f=n=>+n.toFixed(4),L=[];
  const rc=new T.Raycaster();
  const B=v.batches||[];
  // 顶板方孔：在 y=2.483 平面上，沿 x / z 扫描是否有实体（向下打 2.6→2.40 之间是否含顶板）
  const hasTop=(x,z)=>{
    rc.set(new T.Vector3(x,2.60,z),new T.Vector3(0,-1,0));
    const h=rc.intersectObjects(B,true).filter(k=>k.object.isMesh&&k.point.y>2.45&&k.point.y<2.52);
    return h.length>0;
  };
  let sx=[],sz=[];
  for(let x=0.820;x<=1.000;x+=0.005) sx.push([f(x), hasTop(x,-0.165)?1:0]);
  for(let z=-0.255;z<=-0.070;z+=0.005) sz.push([f(z), hasTop(0.907,z)?1:0]);
  const gaps=(arr)=>{ // 找 0 的连续区间
    const out=[];let s=null;
    arr.forEach(([k,v],i)=>{ if(v===0&&s===null)s=k; if(v===1&&s!==null){out.push([s,arr[i-1][0]]);s=null;} });
    if(s!==null)out.push([s,arr[arr.length-1][0]]);
    return out;
  };
  L.push('顶板 y=2.483 沿 x 的空缺区间: '+JSON.stringify(gaps(sx)));
  L.push('顶板 y=2.483 沿 z 的空缺区间: '+JSON.stringify(gaps(sz)));
  // 散热器正上方到 3.0 的遮挡（只取 <2.45 的命中）
  rc.set(new T.Vector3(0.907,3.0,-0.165),new T.Vector3(0,-1,0));
  const up=rc.intersectObjects(B,true).filter(k=>k.object.isMesh&&k.point.y<2.45).slice(0,4).map(k=>f(k.point.y));
  L.push('散热器正上方(3.0→)命中 y<2.45: '+JSON.stringify(up));
  // 散热器外形：翅片方向 —— 沿 x / z 各取一条水平线，看厚度变化
  const sliceX=[],sliceZ=[];
  for(let x=0.860;x<=0.955;x+=0.003){
    rc.set(new T.Vector3(x,2.055,-0.165),new T.Vector3(0,0,1));
    const h=rc.intersectObjects(B,true).filter(k=>k.object.isMesh&&k.point.z>-0.25&&k.point.z<-0.10);
    sliceX.push([f(x),h.length]);
  }
  for(let z=-0.215;z<=-0.115;z+=0.003){
    rc.set(new T.Vector3(0.907,2.055,z),new T.Vector3(1,0,0));
    const h=rc.intersectObjects(B,true).filter(k=>k.object.isMesh&&k.point.x>0.85&&k.point.x<0.97);
    sliceZ.push([f(z),h.length]);
  }
  L.push('散热器 0.055 高度 x 扫描命中数: '+JSON.stringify(sliceX.filter((_,i)=>i%3===0)));
  L.push('散热器 0.055 高度 z 扫描命中数: '+JSON.stringify(sliceZ.filter((_,i)=>i%3===0)));
  // 散热器顶面竖直射线（判断上方有没有翅片顶）
  rc.set(new T.Vector3(0.907,2.2,-0.165),new T.Vector3(0,-1,0));
  const top=rc.intersectObjects(B,true).filter(k=>k.object.isMesh&&k.point.y>2.0&&k.point.y<2.15).slice(0,6).map(k=>f(k.point.y));
  L.push('散热器中心向下 y 命中: '+JSON.stringify(top));
  return L.join('\n');
 });
 console.log(r);
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
