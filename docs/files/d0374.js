/**
 * 第 138 轮 · 分析 v2：按 (stage,seg) + local 回退切块，只统计 active 段。
 * 输出每段：label / 时长 / 行程 / 平均速度 / 峰值速度 / 段首末速度 / 关节角变化。
 */
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round138');
const raw = fs.readFileSync(path.join(OUT, 'track.csv'), 'utf8').trim().split('\n');
const head = raw.shift().split(',');
const R = raw.map(l => {
  const p = l.split(',');
  const o = {}; head.forEach((h, i) => o[h] = (h === 'lab') ? p[i] : Number(p[i]));
  return o;
});

const DT = 1 / 60;
const blocks = [];
let cur = null, prevLocal = -1, prevKey = '';
for (let i = 0; i < R.length; i++) {
  const r = R[i];
  if (!r.act) { cur = null; prevLocal = -1; prevKey = ''; continue; }
  const key = `${r.stage}_${r.seg}`;
  const newSeg = !cur || key !== prevKey || r.local < prevLocal - 0.2;
  if (newSeg) { cur = { stage: r.stage, seg: r.seg, i0: i, i1: i, lab: r.lab }; blocks.push(cur); }
  else cur.i1 = i;
  prevKey = key; prevLocal = r.local;
}

const rows = blocks.map(b => {
  const a = R[b.i0], z = R[b.i1];
  const T = (b.i1 - b.i0 + 1) * DT;
  let len = 0, vmax = 0;
  for (let i = b.i0 + 1; i <= b.i1; i++) {
    const p = R[i - 1], q = R[i];
    const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    len += d;
    if (d / DT > vmax) vmax = d / DT;
  }
  const chord = Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z);
  const vStart = Math.hypot(R[b.i0 + 1].x - R[b.i0].x, R[b.i0 + 1].y - R[b.i0].y, R[b.i0 + 1].z - R[b.i0].z) / DT;
  const vEnd = Math.hypot(R[b.i1].x - R[b.i1 - 1].x, R[b.i1].y - R[b.i1 - 1].y, R[b.i1].z - R[b.i1 - 1].z) / DT;
  const dj = ['j1', 'j2', 'j3', 'j5'].map(k => Math.abs(z[k] - a[k]));
  return {
    st: b.stage, sg: b.seg, lab: b.lab, frames: b.i1 - b.i0 + 1,
    T: +T.toFixed(3), chord: +chord.toFixed(4), len: +len.toFixed(4),
    vavg: +(len / T).toFixed(4), vmax: +vmax.toFixed(4),
    vStart: +vStart.toFixed(3), vEnd: +vEnd.toFixed(3),
    dJ: +dj.reduce((x, y) => x + y, 0).toFixed(3), dJmax: +Math.max(...dj).toFixed(3),
    from: [a.x, a.y, a.z].map(n => +n.toFixed(4)),
    to: [z.x, z.y, z.z].map(n => +n.toFixed(4)),
  };
});
fs.writeFileSync(path.join(OUT, 'segs2.json'), JSON.stringify(rows, null, 1));

const KEY = /夹爪|吸盘|点胶阀|安装盘|盘顶|末端放置台|对准/;
console.log('== 「换装末端执行器」相关段（act） ==');
console.log('stg seg frames     T  chord    len   vavg   vmax  vS   vE  dJmax  label');
for (const r of rows) {
  if (KEY.test(r.lab)) {
    console.log(
      String(r.st).padStart(3), String(r.sg).padStart(3), String(r.frames).padStart(6),
      r.T.toFixed(3).padStart(6), r.chord.toFixed(4).padStart(6), r.len.toFixed(4).padStart(6),
      r.vavg.toFixed(4).padStart(7), r.vmax.toFixed(4).padStart(6),
      r.vStart.toFixed(2).padStart(5), r.vEnd.toFixed(2).padStart(4),
      r.dJmax.toFixed(3).padStart(6), ' ', r.lab
    );
  }
}
console.log('\n段数', rows.length, ' 帧', R.length);
