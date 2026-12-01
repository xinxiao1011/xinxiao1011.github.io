/* 把途经点写进 js/flowaction.js：
 *   ① 在每个 KF 表里插入 <名>Mid 姿态
 *   ② 在类定义前插入 LIFT_VIA 表 + liftVia() 辅助函数
 * 用法：node tools/qa/apply_lift_mid.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'js/flowaction.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '_docs_lift_mid.json'), 'utf8'));
const poses = data.poses.filter(p => !p.err && !p.skip);

let src = fs.readFileSync(SRC, 'utf8');
src = src.replace(/\.js$/, '');
const lines = fs.readFileSync(SRC, 'utf8').split('\n');

/* ① 插入姿态 */
let inserted = 0;
for (const p of poses) {
  // 定位该表内的 above 行
  let table = '', idx = -1;
  for (let i = 0; i < lines.length; i++) {
    const mt = lines[i].match(/^const (KF\d*) = \{/);
    if (mt) table = mt[1];
    if (table === p.table && new RegExp('^\\s*' + p.aboveName + ':').test(lines[i])) { idx = i; break; }
  }
  if (idx < 0) { console.log(`  ✗ 未找到 ${p.table}.${p.aboveName}`); continue; }
  if (lines[idx].includes('Mid')) continue;
  if (!/,\s*(\/\/.*)?$/.test(lines[idx])) lines[idx] = lines[idx].replace(/\s*$/, '') + ',';
  const indent = (lines[idx].match(/^\s*/) || [''])[0];
  const body = `${indent}${p.midName}: { j1: ${p.j1.toFixed(4)}, j2: ${p.j2.toFixed(4)}, j3: ${p.j3.toFixed(4)}, j5: ${p.j5.toFixed(4)} },   // 抬升途经点：离落点 ${p.mid} mm`;
  lines.splice(idx + 1, 0, body);
  inserted++;
}

/* ② 插入 LIFT_VIA 表 */
const pairs = poses.map(p => `  [KF${p.table === 'KF' ? '' : p.table.slice(2)}.${p.gripName}, KF${p.table === 'KF' ? '' : p.table.slice(2)}.${p.aboveName}, KF${p.table === 'KF' ? '' : p.table.slice(2)}.${p.midName}],`);
const block = `
/* ========================= 第 123 轮：抬升段的竖直途经点 =========================
 * 用户要求：所有流程里机械臂抬起的高度都太低，要按实拍（腕部离台面约 440 mm）抬高。
 * 抬升姿态抬高后，「取放姿态 ↔ 抬升姿态」的关节差变得很大，纯关节线性插值会在
 * **贴近工件的那一段**横向漂 6~24 mm（盒口 / 爪间余量只有 0.x mm），会啃件。
 * 对策：给每一对配一个「离落点 90 mm」的途经点（同 j1、同水平半径 = 纯竖直），
 * 插值时先竖直抬起，再上到 440 mm 转场；落点漂移回到 1 mm 内。
 * 途经点由 tools/qa/solve_lift_mid.js 解出（残差 ≤ 2.8 mm），tools/qa/check_lift_drift.js 复验。
 */
const LIFT_VIA = new Map();
[
${pairs.join('\n')}
].forEach(([g, a, m]) => {
  if (!g || !a || !m) return;
  if (!LIFT_VIA.has(g)) LIFT_VIA.set(g, new Map());
  LIFT_VIA.get(g).set(a, m);
});

/** 取放姿态 ↔ 其抬升姿态之间要走的竖直途经点；不是这种配对就返回 null */
function liftVia(from, to) {
  const m = LIFT_VIA.get(from);
  if (m && m.has(to)) return m.get(to);
  const m2 = LIFT_VIA.get(to);
  if (m2 && m2.has(from)) return m2.get(from);
  return null;
}

`;
let out = lines.join('\n');
const anchor = 'export class FlowAction {';
if (!out.includes(anchor)) throw new Error('未找到类定义锚点');
out = out.replace(anchor, block + anchor);

fs.writeFileSync(SRC, out, 'utf8');
console.log(`插入途经点 ${inserted} 个，LIFT_VIA ${pairs.length} 对`);
