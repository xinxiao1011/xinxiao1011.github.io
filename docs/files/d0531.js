/* 第 112 轮：吸盘 STL 自身结构 —— 逐 y 切片看轮廓，找顶板/定位孔/波纹管
 * 输出：
 *   1) 每 1mm 一层：x 范围、z 范围、相对台面(mm)、离轴心最大半径
 *   2) 顶部区域细扫：找两个 φ6 定位孔、找圆盘外径
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const buf = fs.readFileSync(path.join(ROOT, 'models/cup_src.stl'));
const n = buf.readUInt32LE(80);
const T = new Float32Array(n * 9);
{ let off = 84; for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; } }
const TOP = 1078.365;
const CX = 25.0, CZ = 536.999;

// 逐 y 层：找出该层横截三角形的 x/z 范围
console.log('=== 逐 1mm 水平切片轮廓（相对台面，括号内为自动轴心）===');
const ys = [];
for (let y = 978; y <= 1082; y += 1) ys.push(y);
for (const y of ys) {
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9, cnt = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    const ay = T[o + 1], by = T[o + 4], cy = T[o + 7];
    // 三角形跨越该 y 平面，取交点
    const edges = [[0, 1], [1, 2], [2, 0]];
    for (const [p, q] of edges) {
      const y0 = T[o + p * 3 + 1], y1 = T[o + q * 3 + 1];
      if ((y0 - y) * (y1 - y) > 0) continue;
      if (Math.abs(y1 - y0) < 1e-9) continue;
      const t = (y - y0) / (y1 - y0);
      if (t < -1e-9 || t > 1 + 1e-9) continue;
      const x = T[o + p * 3] + t * (T[o + q * 3] - T[o + p * 3]);
      const z = T[o + p * 3 + 2] + t * (T[o + q * 3 + 2] - T[o + p * 3 + 2]);
      if (x < mnx) mnx = x; if (x > mxx) mxx = x;
      if (z < mnz) mnz = z; if (z > mxz) mxz = z;
      cnt++;
    }
  }
  if (!cnt) { console.log(String(y).padStart(5) + ' ' + (y - TOP).toFixed(1).padStart(7) + '  （空）'); continue; }
  // 该层离轴心最大半径（用 4 个角近似）
  let r = 0;
  for (const [x, z] of [[mnx, mnz], [mnx, mxz], [mxx, mnz], [mxx, mxz]]) r = Math.max(r, Math.hypot(x - CX, z - CZ));
  console.log(String(y).padStart(5) + ' ' + (y - TOP).toFixed(1).padStart(7)
    + '  x ' + mnx.toFixed(1).padStart(6) + '~' + mxx.toFixed(1).padStart(6)
    + '  z ' + mnz.toFixed(1).padStart(6) + '~' + mxz.toFixed(1).padStart(6)
    + '  w ' + (mxx - mnx).toFixed(1).padStart(5) + ' × ' + (mxz - mnz).toFixed(1).padStart(5)
    + '  d/2 ' + ((mxx - mnx) / 2).toFixed(1) + '/' + ((mxz - mnz) / 2).toFixed(1));
}

// 顶部 1074~1082 每 0.2mm：看圆盘/凸台
console.log('\n=== 顶部细扫（1074~1082，步长 0.2mm）===');
for (let y = 1074; y <= 1081.4; y += 0.2) {
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9, cnt = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) {
      const y0 = T[o + p * 3 + 1], y1 = T[o + q * 3 + 1];
      if ((y0 - y) * (y1 - y) > 0) continue;
      if (Math.abs(y1 - y0) < 1e-9) continue;
      const t = (y - y0) / (y1 - y0);
      if (t < -1e-9 || t > 1 + 1e-9) continue;
      const x = T[o + p * 3] + t * (T[o + q * 3] - T[o + p * 3]);
      const z = T[o + p * 3 + 2] + t * (T[o + q * 3 + 2] - T[o + p * 3 + 2]);
      if (x < mnx) mnx = x; if (x > mxx) mxx = x;
      if (z < mnz) mnz = z; if (z > mxz) mxz = z;
      cnt++;
    }
  }
  if (cnt) console.log(y.toFixed(1).padStart(6) + ' ' + (y - TOP).toFixed(2).padStart(6)
    + '  x ' + mnx.toFixed(1) + '~' + mxx.toFixed(1) + '  z ' + mnz.toFixed(1) + '~' + mxz.toFixed(1)
    + '  ' + (mxx - mnx).toFixed(1) + ' × ' + (mxz - mnz).toFixed(1));
}

// 找顶板上的竖直小孔（沿 y 从上往下打射线，统计顶面以下有多少空腔）
console.log('\n=== 顶板孔位扫描（在 y=1073 平面按 1mm 网格判断是否为孔）===');
// 在 1073 高度，看该点是否有实体（用该层的水平截线近似）
console.log('（用 1075~1076 层做实体覆盖判定）');
