/** 第 132 轮：把 flowaction.js 第 74~113 行那段「待机朝向」注释 + 常量整块换成新口径。 */
const fs = require('fs');
const p = process.argv[2];
const lines = fs.readFileSync(p, 'utf8').split('\n');
const START = 74, END = 113;      // 1-based，含
const head = lines[START - 1], tail = lines[END - 1];
if (!/^\/\* =+ 待机朝向/.test(head)) throw new Error('起始行不符: ' + head);
if (!/TURN_DUR_MIN/.test(tail)) throw new Error('结束行不符: ' + tail);

const block = `/* ============ 待机姿态：与实体机同形同位（第 132 轮重定） ============
 * 实体标准（用户 2026-11-28 实拍，放大件 tools/qa/_scratch/round132/real_arm_zoom.png）：
 * 机械臂上电停在**收拢立起**的姿态 ——
 *   ① 大臂竖直向上（J2 = 0，机械零位）；
 *   ② 小臂从肘部**继续向上**，与大臂几乎共线；
 *   ③ 腕部法兰盘**面朝上**，盘面略朝操作者一侧倾；
 *   ④ 小臂的叉形开口正对观察者（J1 让 J1 局部 +Z 对准相机方位）。
 * 画面上读作「一根竖直的柱子、顶上一只朝上的法兰」。
 *
 * 【为什么不是第 127 轮那个姿态】
 *   127 轮按「小臂顺着视线指出去」解（J2 = J3 = 0，j1 = 90° − 相机方位）：小臂是**水平**的，
 *   只是指向镜头，所以画面上被压成很短一段、法兰朝下（工具下垂）。与实体照「小臂向上、
 *   法兰朝上」差的是一个 90° 的肘弯，不是 J1 —— 用户这轮给的两张对照图差的正是这一处。
 *
 * 【J3 取 −84.62° 而不是 −90°】
 *   骨架的小臂梁中心线在腕部抬升 42.4 mm（见 irb1200.js 头注释），于是「J3 = 0 时小臂水平」
 *   实测仰角是 +5.38°，斜率与 J3 严格 1:1：小臂仰角 = J3 + 174.62°。
 *   要小臂严格竖直（仰角 90°）⇒ J3 = −84.62°。
 *   tools/qa/scan132.js 实测：该角下 foreElev = 90.00°、大臂 upperDir·(0,1,0) = 1.000。
 *
 * 【J5 取 +5°】
 *   J5 = 0 时法兰轴沿小臂延长线（此处即竖直向上）；实测 toolElev = foreElev − 4.6° − J5。
 *   取 J5 = +5° ⇒ 法兰轴仰角 80.4°，即「朝上、朝镜头倾 9.6°」—— 正是实体照里那只法兰盘
 *   的样子（看得清盘面与螺栓圆环，但明显是俯看而不是平视）。
 *
 * 【方位仍由 J1 决定，判据与 127 轮同一条，但鲁棒得多】
 *   J1 的局部 +Z 转 j1 后指向 (sin j1, 0, cos j1)，要它对准相机方位 (cos camAz, 0, sin camAz)
 *   ⇒ j1 = 90° − camAz。小臂竖直之后 J1 只决定「叉口朝哪边」，竖直分量不受它影响 ——
 *   相机方位有一点偏差，臂仍然立着；127 轮那种「一错就横躺在画面里」的放大效应没有了。
 *
 * 【固定：只解一次，之后谁也不许动它】
 *   J1 只在 resetView（标准机位）末尾解一次（snapIdle），标准机位是常量 ⇒ 值恒定；
 *   用户拖视角的整条链路上没有任何一处重算关节。J2/J3/J5 是纯常量，更不会动。
 */
const IDLE_J2 = 0;                                 // 大臂竖直（机械零位）
const IDLE_J3 = -84.62 * Math.PI / 180;            // 小臂竖直向上（含骨架 42.4 mm 偏置补偿）
const IDLE_J5 = 5.0 * Math.PI / 180;               // 法兰朝上、朝镜头倾 9.6°
const IDLE_J1 = 41.34 * Math.PI / 180;             // 待机基座角兜底（= 90° − 标准机位方位 48.66°）
/* 姿态切换观感速度：53°/s（时长按「要动的最大关节角」自适应，两个常量只作兜底） */
const TURN_RATE = 0.93;              // rad/s
const TURN_DUR_MIN = 0.5, TURN_DUR_MAX = 2.6;`;

const out = [...lines.slice(0, START - 1), ...block.split('\n'), ...lines.slice(END)];
fs.writeFileSync(p, out.join('\n'), 'utf8');
console.log('patched lines', START, '-', END, '→', block.split('\n').length, 'lines');
