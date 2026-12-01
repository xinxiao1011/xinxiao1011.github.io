/**
 * 通用裁剪放大：node crop.js <srcImage> <x> <y> <w> <h> <scale> <out.png>
 * 用 data URI 内嵌图片（避免 file:// 加载失败），浏览器插值缩放。
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const [src, x, y, w, h, scale, out] = process.argv.slice(2);
const X = +x, Y = +y, W = +w, H = +h, S = +(scale || 2);
const ext = path.extname(src).toLowerCase();
const mime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
const b64 = fs.readFileSync(src).toString('base64');
const dataUri = `data:${mime};base64,${b64}`;

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: Math.round(W * S), height: Math.round(H * S), deviceScaleFactor: 1 });
  await pg.setContent(`<html><body style="margin:0;overflow:hidden;background:#111">
    <div style="position:absolute;left:0;top:0;width:${W * S}px;height:${H * S}px;overflow:hidden">
      <img id="im" src="${dataUri}" style="position:absolute;left:${-X * S}px;top:${-Y * S}px;transform:scale(${S});transform-origin:0 0">
    </div>
  </body></html>`, { waitUntil: 'load' });
  await pg.waitForFunction(() => { const i = document.getElementById('im'); return i && i.complete && i.naturalWidth > 0; }, { timeout: 15000 });
  const nat = await pg.evaluate(() => [document.getElementById('im').naturalWidth, document.getElementById('im').naturalHeight]);
  await new Promise(r => setTimeout(r, 300));
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  await pg.screenshot({ path: path.resolve(out) });
  await b.close();
  console.log('saved', out, 'natural', nat.join('x'));
})().catch(e => { console.error(e); process.exit(1); });
