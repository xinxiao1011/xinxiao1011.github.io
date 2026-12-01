/** 统计 js/flowaction.js 里各段流程（SEGS1~SEGS10）的时长合计 */
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../../js/flowaction.js', 'utf8').split('\n');
const marks = [];
for (let i = 0; i < src.length; i++) {
  const m = src[i].match(/^const (SEGS\d+) = \[/);
  if (m) marks.push({ name: m[1], line: i });
}
const rows = [];
let total = 0;
for (let k = 0; k < marks.length; k++) {
  const a = marks[k].line;
  const b = k + 1 < marks.length ? marks[k + 1].line : src.length;
  let sum = 0, n = 0, miss = 0;
  for (let i = a; i < b; i++) {
    if (!/pose:/.test(src[i])) continue;
    n++;
    const m = src[i].match(/dur:\s*([0-9.]+)/);
    if (m) sum += parseFloat(m[1]); else miss++;
  }
  rows.push({ stage: marks[k].name, segs: n, sum: +sum.toFixed(2), miss });
  total += sum;
}
console.table(rows);
console.log('段表总时长 =', total.toFixed(2), 's');
