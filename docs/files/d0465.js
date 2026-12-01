/* 第 112 轮：中间空位「坑口 / 坑底 / 通孔 / 定位销」精确中心
 * 用 1mm 高度图（hmap_mid.json）逐行取边界，再按对称性拟合中心
 */
const fs = require('fs');
const path = require('path');
const H = JSON.parse(fs.readFileSync(path.join(__dirname, 'hmap_mid.json')));
const { x0, z0, step, rows } = H;
const X = i => x0 + i * step, Z = j => z0 + j * step;

function extent(pred, j) {
  const r = rows[j];
  let a = -1, b = -1;
  for (let i = 0; i < r.length; i++) if (pred(r[i])) { if (a < 0) a = i; b = i; }
  return a < 0 ? null : [X(a), X(b)];
}

const isThrough = v => v === -999;
const isRim = v => v > -1.6;            // 台面级（坑口外沿）
const isFloor = v => v > -12.6 && v < -11.4;  // 坑底平面
const notRim = v => v !== -999 && v < -1.6;

console.log('=== 坑口外沿（最外层「台面级」与「非台面级」的分界，逐行）===');
let sumCx = 0, cntCx = 0, zmin = 1e9, zmax = -1e9;
for (let j = 0; j < rows.length; j++) {
  const r = rows[j], z = Z(j);
  // 找连续「非台面」区段（坑体）
  let a = -1, b = -1;
  for (let i = 0; i < r.length; i++) if (notRim(r[i]) || isThrough(r[i])) { if (a < 0) a = i; b = i; }
  if (a < 0) continue;
  const cx = (X(a) + X(b)) / 2;
  sumCx += cx; cntCx++;
  if (z < zmin) zmin = z; if (z > zmax) zmax = z;
}
console.log(`坑体 x 中心均值 ${(sumCx / cntCx).toFixed(2)}（${cntCx} 行）  z 范围 ${zmin} ~ ${zmax} → z 中心 ${((zmin + zmax) / 2).toFixed(2)}`);

console.log('\n=== 坑底平面（−12 ±0.6）的 x/z 范围 ===');
let fx0 = 1e9, fx1 = -1e9, fz0 = 1e9, fz1 = -1e9;
for (let j = 0; j < rows.length; j++) {
  const e = extent(isFloor, j);
  if (!e) continue;
  fx0 = Math.min(fx0, e[0]); fx1 = Math.max(fx1, e[1]);
  fz0 = Math.min(fz0, Z(j)); fz1 = Math.max(fz1, Z(j));
}
console.log(`x ${fx0} ~ ${fx1}（宽 ${fx1 - fx0}，中心 ${(fx0 + fx1) / 2}）`);
console.log(`z ${fz0} ~ ${fz1}（宽 ${fz1 - fz0}，中心 ${(fz0 + fz1) / 2}）`);

console.log('\n=== 中央通孔（逐行 x 范围，排除全宽横缝 z 522~550）===');
let hx0 = 1e9, hx1 = -1e9, hz0 = 1e9, hz1 = -1e9;
for (let j = 0; j < rows.length; j++) {
  const z = Z(j);
  if (z >= 521 && z <= 551) continue;
  const e = extent(isThrough, j);
  if (!e) continue;
  hx0 = Math.min(hx0, e[0]); hx1 = Math.max(hx1, e[1]);
  hz0 = Math.min(hz0, z); hz1 = Math.max(hz1, z);
  if (z % 4 === 0) console.log(`  z ${z}  x ${e[0]} ~ ${e[1]}  中心 ${(e[0] + e[1]) / 2}`);
}
console.log(`通孔 x ${hx0} ~ ${hx1}（宽 ${hx1 - hx0}，中心 ${(hx0 + hx1) / 2}）`);
console.log(`通孔 z ${hz0} ~ ${hz1}（长 ${hz1 - hz0}，中心 ${(hz0 + hz1) / 2}）`);

console.log('\n=== 两枚定位销（台面级孤立凸起）===');
const pinRows = [];
for (let j = 0; j < rows.length; j++) {
  const r = rows[j], z = Z(j);
  if (z >= 520 && z <= 552) continue;
  // 在坑内（局部 x 190~228）找高度 > -1 的格
  let a = -1, b = -1;
  for (let i = 0; i < r.length; i++) {
    const x = X(i);
    if (x < 192 || x > 226) continue;
    if (r[i] > -1.0 && r[i] !== -999) { if (a < 0) a = i; b = i; }
  }
  if (a >= 0) pinRows.push([z, X(a), X(b), (X(a) + X(b)) / 2]);
}
let g = [];
for (const p of pinRows) {
  if (!g.length || p[0] - g[g.length - 1][g[g.length - 1].length - 1][0] > 2) g.push([p]);
  else g[g.length - 1].push(p);
}
for (const grp of g) {
  const zc = (grp[0][0] + grp[grp.length - 1][0]) / 2;
  const xc = grp.reduce((s, p) => s + p[3], 0) / grp.length;
  console.log(`销：z ${grp[0][0]}~${grp[grp.length - 1][0]}（中心 ${zc}）  x ${grp[0][1]}~${grp[0][2]}（中心 ${xc.toFixed(2)}）  直径约 ${(grp[0][2] - grp[0][1] + 1).toFixed(0)} mm`);
}
