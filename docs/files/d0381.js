/**
 * 第 138 轮 · 写回：把 durmap.json 里的新时长写进 js/flowaction.js 的段表。
 * 只改 SEGSn 数组里第 idx 段的 dur 数值，其余一字不动。
 */
const fs = require('fs');
const path = require('path');
const P = path.join(process.cwd(), 'js/flowaction.js');
const durmap = require(path.join(process.cwd(), 'tools/qa/_scratch/round138/durmap.json'));

const lines = fs.readFileSync(P, 'utf8').split('\n');
let cur = -1, idx = 0, changed = 0;
const before = [];

for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^const SEGS(\d+) = \[/);
  if (m) { cur = parseInt(m[1], 10) - 1; idx = 0; continue; }
  if (cur >= 0 && /^\];/.test(lines[i])) { cur = -1; continue; }
  if (cur < 0) continue;
  if (!/dur:\s*[0-9.]+/.test(lines[i])) continue;

  const k = String(idx);
  const plan = durmap[String(cur)];
  if (plan && plan[k] !== undefined) {
    const old = parseFloat(lines[i].match(/dur:\s*([0-9.]+)/)[1]);
    const nv = plan[k];
    before.push({ st: cur, sg: idx, old, nv });
    lines[i] = lines[i].replace(/dur:\s*[0-9.]+/, `dur: ${nv}`);
    changed++;
  }
  idx++;
}

fs.writeFileSync(P, lines.join('\n'));

let so = 0, sn = 0;
for (const b of before) { so += b.old; sn += b.nv; }
console.log(`改写 ${changed} 段；这些段 dur 合计 ${so.toFixed(4)} → ${sn.toFixed(6)}  差 ${(sn - so).toFixed(9)}`);
