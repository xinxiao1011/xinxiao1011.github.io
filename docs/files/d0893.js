/* 量实物：把 276c59ff 特写载入 canvas，做颜色分割量黄色件体的真实高宽比 */
const puppeteer = require('puppeteer-core');
const fs = require('fs'); const path = require('path'); const http = require('http');
const IMG = 'D:/WX/xwechat_files/wxid_wsz5zxwbmky012_be46/temp/RWTemp/2026-11/e2c8f88a9e0feef65fc551955865a6e6/276c59ffc8646fa3f90802849c63704c.jpg';
const b64 = fs.readFileSync(IMG).toString('base64');
const srv = http.createServer((q,r)=>{ r.writeHead(200,{'Content-Type':'text/html'}); r.end('<html><body><canvas id=c></canvas></body></html>'); });
(async()=>{
  await new Promise(r=>srv.listen(9783,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox']});
  const pg=await b.newPage();
  await pg.goto('http://127.0.0.1:9783/',{waitUntil:'load'});
  const res=await pg.evaluate(async(src)=>{
    const img=new Image(); img.src=src; await img.decode();
    const W=img.naturalWidth,H=img.naturalHeight;
    const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
    const cx=cv.getContext('2d'); cx.drawImage(img,0,0);
    const d=cx.getImageData(0,0,W,H).data;
    const isY=(i)=>d[i]>120&&d[i+1]>85&&d[i+2]<95&&(d[i]-d[i+2])>60;
    const isD=(i)=>d[i]<70&&d[i+1]<70&&d[i+2]<70;
    /* 黄体 bbox */
    let x0=W,x1=-1,y0=H,y1=-1,cnt=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const i=(y*W+x)*4;
      if(isY(i)){ cnt++; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } }
    /* 逐行统计：该行黄色最左/最右、以及中间黑色窗（黄色区间之间的黑色段） */
    const rows=[];
    for(let y=y0;y<=y1;y+=Math.max(1,Math.round((y1-y0)/24))){
      let lx=-1,rx=-1,run=0,bestRun=0,runStart=-1,bestStart=-1;
      for(let x=x0;x<=x1;x++){ const i=(y*W+x)*4;
        if(isY(i)){ if(lx<0)lx=x; rx=x; if(run>bestRun){bestRun=run;bestStart=runStart;} run=0; }
        else if(isD(i)){ if(run===0)runStart=x; run++; }
      }
      if(run>bestRun){bestRun=run;bestStart=runStart;}
      rows.push({y, lx, rx, w:rx-lx+1, darkRun:bestRun, darkAt:bestStart});
    }
    /* 中段黑色的最大连续宽度（= 感光窗宽） */
    const mid=rows.filter(r=>r.y>y0+(y1-y0)*0.25&&r.y<y0+(y1-y0)*0.75);
    const winW=Math.max(...mid.map(r=>r.darkRun));
    const bodyW=Math.max(...mid.map(r=>r.w));
    return { W,H, bbox:[x0,y0,x1,y1], w:x1-x0+1, h:y1-y0+1, px:cnt, rows, winW, bodyW };
  }, 'data:image/jpeg;base64,'+b64);

  console.log(`图像 ${res.W}×${res.H}   黄色 bbox x[${res.bbox[0]},${res.bbox[2]}] y[${res.bbox[1]},${res.bbox[3]}]`);
  console.log(`黄色件体像素：宽 ${res.w}  高 ${res.h}  高宽比 ${(res.h/res.w).toFixed(3)}`);
  console.log(`中段件体宽 ${res.bodyW}  感光窗宽 ${res.winW}  窗占正面宽 ${(res.winW/res.bodyW*100).toFixed(1)}%`);
  console.log('\n逐行（y, 左, 右, 宽, 黑段宽, 黑段起点）：');
  res.rows.forEach(r=>console.log(`  y=${String(r.y).padStart(4)}  ${String(r.lx).padStart(4)}~${String(r.rx).padStart(4)}  宽=${String(r.w).padStart(4)}  黑=${String(r.darkRun).padStart(3)}  起点=${r.darkAt}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
