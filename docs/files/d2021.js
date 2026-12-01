/**
 * 第 138 轮 · 验收：改后每段实际速度，核对
 *   ① 每个换装窗口内各段速度是否一致（离散度 ≤ 2%）
 *   ② 总时长是否仍 600 s
 *   ③ 各段端点坐标是否与改前一致（只动时间、不动位置）
 */
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round138');
const DT = 1 / 60;

function load(file) {
  const raw = fs.readFileSync(path.join(OUT, file), 'utf8').trim().split('\n');
  const head = raw.shift().split(',');
  const R = raw.map(l => {
    const p = l.split(',');
    const o = {}; head.forEach((h, i) => o[h] = (h === 'lab') ? p[i] : Number(p[i]));
    return o;
  });
  const blocks = [];
  let cur = null, prevLocal = -1, prevKey = '';
  for (let i = 0; i < R.length; i++) {
    const r = R[i];
    if (!r.act) { cur = null; prevLocal = -1; prevKey = ''; continue; }
    const key = `${r.stage}_${r.seg}`;
    if (!cur || key !== prevKey || r.local < prevLocal - 0.2) {
      cur = { st: r.stage, sg: r.seg, i0: i, i1: i, lab: r.lab };
      blocks.push(cur);
    } else cur.i1 = i;
    prevKey = key; prevLocal = r.local;
  }
  for (const b of blocks) while (b.i0 < b.i1 && R[b.i0].local === 0 && R[b.i0 + 1].local === 0) b.i0++;
  const M = new Map();
  for (const b of blocks) {
    const T = (b.i1 - b.i0 + 1) * DT;
    let len = 0;
    for (let i = b.i0 + 1; i <= b.i1; i++) {
      const p = R[i - 1], q = R[i];
      len += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    }
    const a = R[b.i0], z = R[b.i1];
    const k = `${b.st}_${b.sg}`;
    if (!M.has(k)) M.set(k, {
      len, T, lab: b.lab,
      from: [a.x, a.y, a.z].map(n => +n.toFixed(5)),
      to: [z.x, z.y, z.z].map(n => +n.toFixed(5)),
      chord: Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z),
    });
  }
  return { R, M, frames: R.length, end: R[R.length - 1].el };
}

const now = load('track.csv');
const old = load('track_old.csv');

const WINDOWS = [
  [0, [0, 1, 2], '流程一·取夹爪'], [0, [15, 16, 17], '流程一·放夹爪'],
  [1, [0, 1, 2, 3], '流程二·取吸盘'], [1, [22, 23, 24, 25], '流程二·放吸盘'],
  [2, [0, 1, 2], '流程三·取喷胶'], [2, [10, 11, 12], '流程三·放喷胶'],
  [3, [0, 1, 2], '流程四·取夹爪'], [3, [24, 25, 26], '流程四·放夹爪'],
  [4, [0, 1, 2, 3], '流程五·取吸盘'], [4, [9, 10, 11, 12], '流程五·放吸盘'],
  [5, [0, 1, 2], '流程六·取夹爪'], [5, [26, 27, 28], '流程六·放夹爪'],
  [6, [0, 1, 2, 3], '流程七·取吸盘'], [6, [11, 12, 13, 14], '流程七·放吸盘'],
  [7, [0, 1, 2], '流程八·取夹爪'], [7, [13, 14, 15], '流程八·放夹爪'],
];

console.log('== 改后：窗口内速度一致性 ==');
let worst = 0, worstName = '';
for (const [st, segs, name] of WINDOWS) {
  const vs = segs.map(sg => {
    const m = now.M.get(`${st}_${sg}`);
    return { sg, v: m.len / m.T, len: m.len, T: m.T, lab: m.lab };
  });
  const mv = vs.filter(x => x.len >= 0.06).map(x => x.v);
  const mean = mv.reduce((a, b) => a + b, 0) / mv.length;
  const dev = Math.max(...mv.map(v => Math.abs(v - mean) / mean)) * 100;
  if (dev > worst) { worst = dev; worstName = name; }
  console.log(`\n【${name}】匀速 ${mean.toFixed(4)} m/s  离散 ${dev.toFixed(2)}%`);
  for (const x of vs) {
    console.log(`   seg${String(x.sg).padStart(2)}  ${x.T.toFixed(3)} s  ${(x.len * 1000).toFixed(0).padStart(5)} mm  ${x.v.toFixed(4)} m/s  ${x.lab}${x.len < 0.06 ? '  [接触]' : ''}`);
  }
}
console.log(`\n最差离散 ${worst.toFixed(2)}% （${worstName}）`);

// 位置指纹
console.log('\n== 位置指纹（每段起点坐标，改前 vs 改后）==');
let diffN = 0, maxd = 0;
for (const [st, segs] of WINDOWS) {
  for (const sg of segs) {
    const a = old.M.get(`${st}_${sg}`), b = now.M.get(`${st}_${sg}`);
    const d = Math.hypot(a.to[0] - b.to[0], a.to[1] - b.to[1], a.to[2] - b.to[2]);
    if (d > 1e-4) { diffN++; maxd = Math.max(maxd, d); console.log(`   差 ${st}_${sg} ${d.toFixed(6)}`); }
  }
}
console.log(`端点偏差 > 0.1 mm 的段数：${diffN}，最大 ${(maxd * 1000).toFixed(3)} mm`);

console.log(`\n帧数 ${now.frames}  收尾 elapsed ${now.end.toFixed(4)} s`);
