const fs = require('fs');
const s = fs.readFileSync('js/flowaction.js', 'utf8');
const names = ['流程一', '流程二', '流程三', '流程四', '流程五', '流程六', '流程七'];
const re = /const (SEGS\d)\s*=\s*\[([\s\S]*?)\n\];/g;
let m, total = 0, rows = [];
while ((m = re.exec(s))) {
  const durs = [...m[2].matchAll(/dur:\s*([\d.]+)/g)].map(x => +x[1]);
  const segs = [...m[2].matchAll(/label:\s*'([^']+)'/g)].map(x => x[1]);
  const d = durs.reduce((a, b) => a + b, 0);
  total += d;
  rows.push({ name: m[1], n: durs.length, dur: +d.toFixed(2), segs });
}
rows.forEach((r, i) => console.log((names[i] || r.name).padEnd(6), String(r.n).padStart(2) + ' 段', String(r.dur).padStart(7) + ' s'));
console.log('合计'.padEnd(7), String(total.toFixed(2)).padStart(7) + ' s');
console.log('\n=== 流程七分段 ===');
rows[rows.length - 1].segs.forEach((t, i) => console.log(' ' + i + ' ' + t));
