/**
 * 第 138 轮 · 运算 B：把全部 16 个「换装窗口」统一到**同一个末端线速度**。
 *
 * 为什么还要这一步：
 *   只做「窗口内按行程分配」后，窗口内已经匀速（离散 ≤0.5%），但窗口之间还差得多
 *   （取喷胶 0.241 / 放吸盘 0.378 m/s）。用户说的是「所有流程…只要在做这个动作」，
 *   所以给他一个全场唯一的 v_ref，取件和放件、八个流程完全同一个速度。
 *
 * 总时长 600 s 怎么保住：
 *   换装窗口的总实际时长 T_swap = Σ(L_move / v_ref) + n_touch × T_touch
 *   其余运动段基础时长之和 M_other 不变，则
 *     s = (600 − 35 − T_swap − 半帧) / (M_other + trans + hold)
 *   再把每段 dur 写成 T_i / s —— 总时长仍精确 600.000 s，只是缩放系数由 2.6298 微调到新值。
 */
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round138');

const V_REF = 0.30;        // 统一末端线速度（m/s）
const T_TOUCH = 1.45;      // 接触停顿（实际秒）
const WAIT = 35.0;         // 两段固定工艺等待
const TRANS = 4.9425;      // 三个过渡相位基础时长
const HOLD = 0.5;          // 直角保持
const HALF = 0.5 / 60;

// ---- 读改前轨迹（行程与 dur 无关，形状由 pose 决定） ----
const raw = fs.readFileSync(path.join(OUT, 'track_old.csv'), 'utf8').trim().split('\n');
const head = raw.shift().split(',');
const R = raw.map(l => {
  const p = l.split(',');
  const o = {}; head.forEach((h, i) => o[h] = (h === 'lab') ? p[i] : Number(p[i]));
  return o;
});
const blocks = [];
let cur = null, pl = -1, pk = '';
for (let i = 0; i < R.length; i++) {
  const r = R[i];
  if (!r.act) { cur = null; pl = -1; pk = ''; continue; }
  const key = `${r.stage}_${r.seg}`;
  if (!cur || key !== pk || r.local < pl - 0.2) { cur = { st: r.stage, sg: r.seg, i0: i, i1: i, lab: r.lab }; blocks.push(cur); }
  else cur.i1 = i;
  pk = key; pl = r.local;
}
for (const b of blocks) while (b.i0 < b.i1 && R[b.i0].local === 0 && R[b.i0 + 1].local === 0) b.i0++;
const LEN = new Map();
for (const b of blocks) {
  let len = 0;
  for (let i = b.i0 + 1; i <= b.i1; i++) {
    const p = R[i - 1], q = R[i];
    len += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
  }
  const k = `${b.st}_${b.sg}`;
  if (!LEN.has(k)) LEN.set(k, { len, lab: b.lab });
}

// ---- 原始 dur（从备份读，避免被 A 方案的值污染） ----
const src = fs.readFileSync(path.join(process.cwd(), 'js/flowaction.js.bak138'), 'utf8').split('\n');
const SD = [];
for (let i = 0; i < src.length; i++) {
  const m = src[i].match(/^const SEGS(\d+) = \[/);
  if (!m) continue;
  const arr = [];
  for (let j = i + 1; j < src.length; j++) {
    if (/^\];/.test(src[j])) break;
    const d = src[j].match(/dur:\s*([0-9.]+)/);
    if (!d) continue;
    arr.push({ dur: parseFloat(d[1]), wait: /wait:\s*true/.test(src[j]) });
  }
  SD[parseInt(m[1], 10) - 1] = arr;
}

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

// ---- 其它段（非窗口）基础时长之和 ----
const inWin = new Set();
for (const [st, segs] of WINDOWS) for (const sg of segs) inWin.add(`${st}_${sg}`);
let M_other = 0, M_swap_old = 0;
for (let st = 0; st < SD.length; st++) {
  for (let sg = 0; sg < SD[st].length; sg++) {
    if (inWin.has(`${st}_${sg}`)) M_swap_old += SD[st][sg].dur;
    else if (!SD[st][sg].wait) M_other += SD[st][sg].dur;
  }
}

// ---- 窗口内分配 ----
const plan = [];
let T_swap = 0;
for (const [st, segs, name] of WINDOWS) {
  const items = segs.map(sg => {
    const L = LEN.get(`${st}_${sg}`);
    return { sg, len: L.len, lab: L.lab, touch: L.len < 0.06 };
  });
  const Lmove = items.filter(x => !x.touch).reduce((a, b) => a + b.len, 0);
  const nT = items.filter(x => x.touch).length;
  const Tmove = Lmove / V_REF;
  const Ttot = Tmove + nT * T_TOUCH;
  T_swap += Ttot;
  for (const it of items) it.T = it.touch ? T_TOUCH : Tmove * it.len / Lmove;
  plan.push({ st, name, items, Lmove, nT, Ttot });
}

// ---- 解新的缩放系数 ----
const S = (600 - WAIT - T_swap - HALF) / (M_other + TRANS + HOLD);

// ---- 写 dur（末段吸收残差） ----
const durmap = {};
for (const w of plan) {
  durmap[w.st] = durmap[w.st] || {};
  let acc = 0;
  w.items.forEach((it, i) => {
    let d = (i === w.items.length - 1) ? (w.Ttot / S - acc) : (it.T / S);
    d = Math.round(d * 1e6) / 1e6;
    acc += d;
    durmap[w.st][it.sg] = d;
  });
}
fs.writeFileSync(path.join(OUT, 'durmap.json'), JSON.stringify(durmap, null, 1));

console.log(`统一速度 v_ref = ${V_REF} m/s   接触停顿 ${T_TOUCH} s`);
console.log(`窗口实际总时长 T_swap = ${T_swap.toFixed(3)} s（原 ${(M_swap_old * 2.6298).toFixed(3)} s）`);
console.log(`其它段基础时长 M_other = ${M_other.toFixed(4)}  (原缩放下合计 ${(M_other * 2.6298).toFixed(2)} s)`);
console.log(`新缩放系数 S = ${S.toFixed(6)}（原 2.6298）  → 其它段速度变化 ${((S / 2.6298 - 1) * 100).toFixed(2)}%`);
const check = WAIT + T_swap + S * (M_other + TRANS + HOLD);
console.log(`校验：35 + ${T_swap.toFixed(3)} + ${S.toFixed(4)}×${(M_other + TRANS + HOLD).toFixed(3)} = ${check.toFixed(4)} s`);
console.log('');
for (const w of plan) {
  const o = w.items.reduce((a, b) => a + SD[w.st][b.sg].dur, 0);
  const n = w.items.reduce((a, b) => a + durmap[w.st][b.sg], 0);
  console.log(`【${w.name}】${w.Lmove.toFixed(3)} m / ${V_REF} = ${w.Ttot.toFixed(2)} s（原 ${(o * 2.6298).toFixed(2)} s）  dur ${o.toFixed(3)}→${n.toFixed(3)}`);
  for (const it of w.items) {
    console.log(`   seg${String(it.sg).padStart(2)}  dur ${SD[w.st][it.sg].dur.toFixed(2).padStart(5)} → ${durmap[w.st][it.sg].toFixed(4).padStart(7)}  ${(it.len * 1000).toFixed(0).padStart(5)} mm  ${(it.len / it.T).toFixed(3)} m/s  ${it.lab}${it.touch ? '  [接触]' : ''}`);
  }
}
