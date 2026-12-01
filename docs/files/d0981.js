/**
 * 第 138 轮 · 运算：把「吸取 / 放回 末端执行器」的每个动作窗口，按**实际末端行程**重新分配时长。
 *
 * 目标：
 *   1) 窗口内各段末端线速度完全一致（消除「先匀速后加速」）；
 *   2) 窗口总时长**一分不改** ⇒ Σdur 不变 ⇒ MOTION_SCALE 不变 ⇒ 总时长仍 600.000 s；
 *   3) 行程 < 60 mm 的「贴合微动段」给固定停顿时长，不按行程除（否则会一闪而过）。
 *
 * 输出：tools/qa/_scratch/round138/dur_plan.json
 */
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.cwd(), 'tools/qa/_scratch/round138');
const DT = 1 / 60;

// ---------- 1. 读轨迹 ----------
const raw = fs.readFileSync(path.join(OUT, 'track.csv'), 'utf8').trim().split('\n');
const head = raw.shift().split(',');
const R = raw.map(l => {
  const p = l.split(',');
  const o = {}; head.forEach((h, i) => o[h] = (h === 'lab') ? p[i] : Number(p[i]));
  return o;
});

// 切块：act 且 local>0 起算（剔除前导相位那段 local 恒 0 的帧）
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
// 起点后移到第一个 local>0 的帧（剔除前导）
for (const b of blocks) while (b.i0 < b.i1 && R[b.i0].local === 0 && R[b.i0 + 1].local === 0) b.i0++;

const M = new Map();   // `${st}_${sg}` -> {len,T,chord,lab}
for (const b of blocks) {
  const T = (b.i1 - b.i0 + 1) * DT;
  let len = 0;
  for (let i = b.i0 + 1; i <= b.i1; i++) {
    const p = R[i - 1], q = R[i];
    len += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
  }
  const a = R[b.i0], z = R[b.i1];
  const chord = Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z);
  const k = `${b.st}_${b.sg}`;
  if (!M.has(k)) M.set(k, { len, T, chord, lab: b.lab, st: b.st, sg: b.sg });
}

// ---------- 2. 现有 dur（从源码解析，保持与代码一致） ----------
const src = fs.readFileSync(path.join(process.cwd(), 'js/flowaction.js'), 'utf8').split('\n');
const STAGE_DUR = [];   // STAGE_DUR[stage][seg] = dur
for (let i = 0; i < src.length; i++) {
  const m = src[i].match(/^const SEGS(\d+) = \[/);
  if (!m) continue;
  const arr = [];
  for (let j = i + 1; j < src.length; j++) {
    if (/^\];/.test(src[j])) break;
    const d = src[j].match(/dur:\s*([0-9.]+)/);
    if (d) arr.push(parseFloat(d[1]));
  }
  STAGE_DUR[parseInt(m[1], 10) - 1] = arr;
}

// ---------- 3. 窗口表 ----------
const WINDOWS = [
  [0, [0, 1, 2], '流程一·取夹爪'],
  [0, [15, 16, 17], '流程一·放夹爪'],
  [1, [0, 1, 2, 3], '流程二·取吸盘'],
  [1, [22, 23, 24, 25], '流程二·放吸盘'],
  [2, [0, 1, 2], '流程三·取喷胶'],
  [2, [10, 11, 12], '流程三·放喷胶'],
  [3, [0, 1, 2], '流程四·取夹爪'],
  [3, [24, 25, 26], '流程四·放夹爪'],
  [4, [0, 1, 2, 3], '流程五·取吸盘'],
  [4, [9, 10, 11, 12], '流程五·放吸盘'],
  [5, [0, 1, 2], '流程六·取夹爪'],
  [5, [26, 27, 28], '流程六·放夹爪'],
  [6, [0, 1, 2, 3], '流程七·取吸盘'],
  [6, [11, 12, 13, 14], '流程七·放吸盘'],
  [7, [0, 1, 2], '流程八·取夹爪'],
  [7, [13, 14, 15], '流程八·放夹爪'],
];

const TOUCH_LEN = 0.06;      // 行程 < 60 mm 视为「贴合微动」
const TOUCH_SEC = 0.55;      // 基础秒（实际 0.55×MOTION_SCALE ≈ 1.45 s，够一次真空建立）
const SCALE = 2.629795;      // 现 MOTION_SCALE（只用于报告实际秒）

const plan = [];
for (const [st, segs, name] of WINDOWS) {
  const items = segs.map(sg => {
    const m = M.get(`${st}_${sg}`);
    if (!m) throw new Error(`缺段 ${st}_${sg}`);
    return { sg, dur: STAGE_DUR[st][sg], len: m.len, T: m.T, lab: m.lab, len0: m.len };
  });
  const Dsum = items.reduce((a, b) => a + b.dur, 0);
  const touch = items.filter(x => x.len < TOUCH_LEN);
  const moving = items.filter(x => x.len >= TOUCH_LEN);

  // 微动段给固定份额，其余按行程
  const nTouch = touch.length;
  const touchDur = nTouch ? Math.min(TOUCH_SEC, Dsum * 0.35) : 0;   // 单段封顶
  const touchTotal = touchDur * nTouch;
  const Lsum = moving.reduce((a, b) => a + b.len, 0);
  const moveTotal = Dsum - touchTotal;

  for (const it of items) {
    const isT = it.len < TOUCH_LEN;
    it.newDur = isT ? touchDur : moveTotal * it.len / Lsum;
    it.kind = isT ? 'touch' : 'move';
  }

  const vNow = items.map(it => it.len / it.T);
  plan.push({
    name, stage: st, segs,
    Dsum: +Dsum.toFixed(4),
    Lsum: +items.reduce((a, b) => a + b.len, 0).toFixed(4),
    items: items.map(it => ({
      sg: it.sg, lab: it.lab, kind: it.kind,
      len: +it.len.toFixed(4),
      durOld: it.dur, durNew: +it.newDur.toFixed(4),
      vOld: +(it.len / it.T).toFixed(4),
      vNew: +(it.len / (it.newDur * SCALE)).toFixed(4),
    })),
    vUniform: +(Lsum / ((moveTotal) * SCALE)).toFixed(4),
  });
}

fs.writeFileSync(path.join(OUT, 'dur_plan.json'), JSON.stringify(plan, null, 1));

// ---------- 3b. 生成「写回代码」用的精确 dur 表（6 位小数 + 末段吸收残差） ----------
const durmap = {};
for (const [st, segs, name] of WINDOWS) {
  const items = segs.map(sg => {
    const m = M.get(`${st}_${sg}`);
    return { sg, dur: STAGE_DUR[st][sg], len: m.len };
  });
  const Dsum = items.reduce((a, b) => a + b.dur, 0);
  const touch = items.filter(x => x.len < TOUCH_LEN);
  const moving = items.filter(x => x.len >= TOUCH_LEN);
  const nTouch = touch.length;
  const touchDur = nTouch ? Math.min(TOUCH_SEC, Dsum * 0.35) : 0;
  const Lsum = moving.reduce((a, b) => a + b.len, 0);
  const moveTotal = Dsum - touchDur * nTouch;
  if (!durmap[st]) durmap[st] = {};
  let acc = 0;
  items.forEach((it, i) => {
    const isT = it.len < TOUCH_LEN;
    let v;
    if (i === items.length - 1) v = Dsum - acc;              // 末段吸收残差，保证 Σ 精确
    else v = isT ? touchDur : moveTotal * it.len / Lsum;
    v = Math.round(v * 1e6) / 1e6;
    acc += v;
    durmap[st][it.sg] = v;
  });
}
fs.writeFileSync(path.join(OUT, 'durmap.json'), JSON.stringify(durmap, null, 1));

// ---------- 4. 打印 ----------
let sumOld = 0, sumNew = 0;
for (const w of plan) {
  console.log(`\n【${w.name}】行程 ${w.Lsum} m · 统一速度 ${w.vUniform} m/s · 窗口时长 ${(w.Dsum * SCALE).toFixed(2)} s（不变）`);
  console.log('  seg  旧dur  新dur | 旧速度 新速度 | 行程(mm)  label');
  for (const it of w.items) {
    console.log(
      `  ${String(it.sg).padStart(3)}  ${it.durOld.toFixed(2).padStart(5)} ${it.durNew.toFixed(3).padStart(6)}`
      + ` | ${it.vOld.toFixed(3).padStart(5)} ${it.vNew.toFixed(3).padStart(5)} | ${(it.len * 1000).toFixed(0).padStart(6)}   ${it.lab}${it.kind === 'touch' ? '  [接触停顿]' : ''}`
    );
  }
  const o = w.items.reduce((a, b) => a + b.durOld, 0), n = w.items.reduce((a, b) => a + b.durNew, 0);
  sumOld += o; sumNew += n;
  console.log(`      小计 dur ${o.toFixed(3)} → ${n.toFixed(3)}  ${Math.abs(o - n) < 1e-6 ? '✓ 不变' : '✗ 变了'}`);
}
console.log(`\n全部窗口 dur 合计 ${sumOld.toFixed(4)} → ${sumNew.toFixed(4)}  差 ${(sumNew - sumOld).toFixed(6)}`);
