/* 第 112 轮：吸盘 ↔ 中间空位 干涉求解（沿用第 111 轮方法）
 * 目标：找「吸盘坐进中间坑、不穿透台体」的最大下沉量 ty，并核对与 CAD 原位（ty=0）的差
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';

function loadSTL(p) {
  const buf = fs.readFileSync(p);
  const n = buf.readUInt32LE(80);
  const T = new Float32Array(n * 9);
  let off = 84;
  for (let i = 0; i < n; i++) { off += 12; for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4); off += 38; }
  return { T, n };
}
function makeIndex(T, n, CELL) {
  const B = new Map(), key = (i, k) => i * 100000 + k;
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    const xs = [T[o], T[o + 3], T[o + 6]], zs = [T[o + 2], T[o + 5], T[o + 8]];
    const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
    const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
    for (let a = i0; a <= i1; a++) for (let b = k0; b <= k1; b++) {
      const kk = key(a, b); let l = B.get(kk); if (!l) { l = []; B.set(kk, l); } l.push(i);
    }
  }
  return { B, key, CELL };
}
function makeSample(T, idx) {
  const { B, key, CELL } = idx;
  return function (x, z, wantTop) {
    const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!l) return NaN;
    let best = wantTop ? -1e9 : 1e9;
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
      const y = w1 * ay + w2 * by + w3 * cy;
      if (wantTop ? y > best : y < best) best = y;
    }
    return best;
  };
}

const plate = loadSTL(path.join(ROOT, 'models/plane_src.stl'));
const cup = loadSTL(path.join(ROOT, 'models/cup_src.stl'));
const sPlate = makeSample(plate.T, makeIndex(plate.T, plate.n, 2.0));
const sCup = makeSample(cup.T, makeIndex(cup.T, cup.n, 1.0));
const TOP = 1078.365;

// 吸盘采样（1mm），记录局部 (x,z) 与该柱最低点
const samples = [];
for (let x = 0; x <= 50; x += 1) for (let z = 496; z <= 578; z += 1) {
  const b = sCup(x, z, false);
  if (Number.isNaN(b) || b > 9e8) continue;
  samples.push([x, z, b]);
}
console.log('吸盘有效采样（柱）', samples.length);

function evalAt(TX, TZ) {
  let blocked = 0, minGap = 1e9, arg = null;
  for (const [x, z, b] of samples) {
    const t = sPlate(x + TX, z + TZ, true);
    if (Number.isNaN(t) || t < -9e8) continue;  // 贯穿 → 通行
    blocked++;
    const gap = t - b;
    if (gap < minGap) { minGap = gap; arg = { x, z, b, t }; }
  }
  return { blocked, minGap, arg };
}

console.log('\n=== 平移量扫描（找「一碰即停」的 tx/tz）===');
console.log('  tx     tz   有面柱  允许下沉 ty  限制点(局部)');
for (const tx of [183, 184, 184.5, 185, 186]) {
  for (const tz of [-1.5, -1, 0, 1]) {
    const r = evalAt(tx, tz);
    console.log(`${String(tx).padStart(5)} ${String(tz).padStart(6)}  ${String(r.blocked).padStart(6)}  ${r.minGap.toFixed(2).padStart(9)}     ` +
      (r.arg ? `(${r.arg.x}, ${r.arg.z}) cup ${r.arg.b.toFixed(1)} ↔ plate ${(r.arg.t - TOP).toFixed(1)}` : '—'));
  }
}

const TX = 184, TZ = 0;
const r0 = evalAt(TX, TZ);
console.log(`\n采用 TX=${TX}, TZ=${TZ}：允许最大下沉 ty = ${r0.minGap.toFixed(2)} mm（ty 指吸盘整体相对 CAD 位的下移量）`);
console.log(`  → 若 ty=0（保持 CAD 原位），最小间隙 ${r0.minGap.toFixed(2)} mm（>0 表示悬空，<0 表示已穿透）`);

console.log('\n=== ty 扫描（tx=184, tz=0）===');
console.log('  ty    干涉柱   最大穿透(mm)    台面处板顶(mm)   说明');
for (let ty = 3; ty >= -12; ty -= 0.5) {
  let cnt = 0, worst = 0;
  for (const [x, z, b] of samples) {
    const t = sPlate(x + TX, z + TZ, true);
    if (Number.isNaN(t) || t < -9e8) continue;
    const pen = t - (b + ty);
    if (pen > 0.05) { cnt++; if (pen > worst) worst = pen; }
  }
  if (ty % 1 === 0 || cnt === 0) {
    console.log(`${ty.toFixed(1).padStart(6)} ${String(cnt).padStart(7)}   ${worst.toFixed(2).padStart(9)}   ${(ty - 2.4).toFixed(2).padStart(9)}       ${cnt === 0 ? '★ 完全无干涉' : ''}`);
  }
}

// 分 z 行看最低点，判断哪些部分穿进贯通孔
console.log('\n=== 吸盘各 z 行的最低点（局部 y − 台面）===');
for (let z = 497; z <= 577; z += 5) {
  let mn = 1e9, at = null;
  for (const [x, zz, b] of samples) if (Math.abs(zz - z) < 0.6 && b < mn) { mn = b; at = x; }
  console.log(`z=${z}: min ${(mn - TOP).toFixed(1)} mm  at x=${at}`);
}
