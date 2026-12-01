/* 第 113 轮：最左空位关键点竖直交点 + 剖面线
 * 打印若干 (x,z) 的全部面标高（相对台面 mm），用来判读坑底/销顶/开口边界
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const buf = fs.readFileSync(path.join(ROOT, 'models/plane_src.stl'));
const n = buf.readUInt32LE(80);
const T = new Float32Array(n * 9);
{ let off = 84; for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; } }

const CELL = 2.0, B = new Map(), key = (i, k) => i * 100000 + k;
for (let i = 0; i < n; i++) {
  const o = i * 9;
  const xs = [T[o], T[o + 3], T[o + 6]], zs = [T[o + 2], T[o + 5], T[o + 8]];
  const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
  const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
  for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
    const kk = key(a, b); let l = B.get(kk); if (!l) { l = []; B.set(kk, l); } l.push(i);
  }
}
function allY(x, z) {
  const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!l) return [];
  const ys = [];
  for (const i of l) {
    const o = i * 9;
    const ax = T[o], ay = T[o + 1], az = T[o + 2];
    const bx = T[o + 3], by = T[o + 4], bz = T[o + 5];
    const cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(den) < 1e-12) continue;
    const w1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
    const w2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * ay + w2 * by + w3 * cy);
  }
  ys.sort((a, b) => b - a);
  const out = [];
  for (const y of ys) if (!out.length || Math.abs(out[out.length - 1] - y) > 0.2) out.push(y);
  return out;
}
const TOP = 1078.365;

console.log('=== 关键点（相对台面 mm） ===');
const pts = [
  ['左位中心', 70, 536], ['左位中心偏左', 50, 536], ['左位中心偏右', 90, 536],
  ['坑底推断', 70, 500], ['坑底推断2', 70, 572],
  ['销1', 74, 504], ['销2', 76, 566],
  ['槽上沿', 70, 490], ['槽下沿', 70, 582],
  ['左侧壁', 40, 536], ['右侧壁', 100, 536],
  ['槽外正常面', 70, 470], ['台面参考', 70, 600],
];
for (const [nm, x, z] of pts) {
  const ys = allY(x, z);
  console.log(nm.padEnd(12) + ' (' + x + ',' + z + ') → ' +
    (ys.length ? ys.map(y => (y - TOP).toFixed(1)).join(' | ') : '（完全贯穿）'));
}

console.log('\n=== 沿 x 的剖面（z = 536，步长 2mm）===');
for (let x = 20; x <= 118; x += 2) {
  const ys = allY(x, 536);
  console.log('x ' + String(x).padStart(3) + ' → ' + (ys.length ? ys.map(y => (y - TOP).toFixed(1)).join(' | ') : '贯穿'));
}

console.log('\n=== 沿 z 的剖面（x = 70，步长 2mm）===');
for (let z = 470; z <= 602; z += 2) {
  const ys = allY(70, z);
  console.log('z ' + String(z).padStart(3) + ' → ' + (ys.length ? ys.map(y => (y - TOP).toFixed(1)).join(' | ') : '贯穿'));
}
