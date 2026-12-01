/* 把 solve_lift.js 的解写回 js/flowaction.js（按「表名 + 姿态名」精确匹配，只改 j2/j3/j5） */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'js/flowaction.js');
const SOL = path.join(__dirname, '_docs_lift_solved.json');

const sol = JSON.parse(fs.readFileSync(SOL, 'utf8'));
const map = new Map();
for (const p of sol.poses) {
  if (p.fail) continue;
  map.set(p.table + '|' + p.name, p);
}
console.log(`载入解：${map.size} 个姿态（目标腕高 ${sol.lift_mm} mm）`);

let src = fs.readFileSync(SRC, 'utf8');
fs.writeFileSync(SRC.replace(/\.js$/, '.js.bak123'), src, 'utf8');

let hit = 0;
const lines = src.split('\n');
let table = '';
for (let i = 0; i < lines.length; i++) {
  const mTable = lines[i].match(/^const (KF\d*) = \{/);
  if (mTable) table = mTable[1];
  const m = lines[i].match(/^(\s*(\w+):\s*\{\s*j1:\s*)(-?[\d.]+)(,\s*j2:\s*)(-?[\d.]+)(,\s*j3:\s*)(-?[\d.]+)(,\s*j5:\s*)(-?[\d.]+)(\s*\},?.*)$/);
  if (!m) continue;
  const key = table + '|' + m[2];
  const s = map.get(key);
  if (!s) continue;
  lines[i] = m[1] + m[3] + m[4] + s.j2.toFixed(4) + m[6] + s.j3.toFixed(4) + m[8] + s.j5.toFixed(4) + m[10];
  hit++;
}
src = lines.join('\n');
fs.writeFileSync(SRC, src, 'utf8');
console.log(`已写回 ${hit} 个姿态（备份 js/flowaction.js.bak123）`);
