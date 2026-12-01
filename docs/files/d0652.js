/* 第 111 轮：夹爪 ↔ 右侧位 干涉求解
 * 台体 topY(x,z) 与夹爪 botY(x,z) 同一坐标系下比较，扫 ty 找「能放进去且最沉」的高度
 */
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';

function loadSTL(p) {
  const buf = fs.readFileSync(p);
  const n = buf.readUInt32LE(80);
  const T = new Float32Array(n * 9);
  let off = 84;
  for (let i = 0; i < n; i++) {
    off += 12;
    for (let k = 0; k < 9; k++) T[i * 9 + k] = buf.readFloatLE(off + k * 4);
    off += 38;
  }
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
const grip = loadSTL(path.join(ROOT, 'models/grip_src.stl'));
const sPlate = makeSample(plate.T, makeIndex(plate.T, plate.n, 2.0));
const sGrip = makeSample(grip.T, makeIndex(grip.T, grip.n, 1.0));

const TOP = 1078.365;
const TX = 283.75, TZ = 0;

// 夹爪采样（1mm），记录局部 (x,z) 与该柱最低点
const gx0 = 0, gx1 = 50, gz0 = 495, gz1 = 577, GS = 1;
const samples = [];
for (let x = gx0; x <= gx1; x += GS) {
  for (let z = gz0; z <= gz1; z += GS) {
    const b = sGrip(x, z, false);
    if (Number.isNaN(b) || b > 9e8) continue;
    samples.push([x, z, b]);
  }
}
console.log('夹爪有效采样', samples.length);

// 台体 topY 在每个采样点（无面 = 通行）
let blocked = 0;
const rec = samples.map(([x, z, b]) => {
  const t = sPlate(x + TX, z + TZ, true);
  const free = Number.isNaN(t) || t < -9e8;
  if (!free) blocked++;
  return { x, z, b, t, free };
});
console.log('台体有面的采样点', blocked, '/', samples.length);

// 允许下沉量 = min(台体 topY - 夹爪 botY)（只算有面的点）
let minGap = 1e9, arg = null;
for (const r of rec) {
  if (r.free) continue;
  const gap = r.t - r.b;
  if (gap < minGap) { minGap = gap; arg = r; }
}
console.log(`\n无干涉时允许的最大下沉 ty = ${minGap.toFixed(2)} mm`);
console.log(`  限制点：夹爪(${arg.x}, ${arg.z}) bot ${arg.b.toFixed(1)} ↔ 台体 top ${arg.t.toFixed(1)}`);
const tRef = arg.t;
console.log(`  → 该点夹爪最低点落在 ${tRef.toFixed(1)}（相对台面 ${(tRef - TOP).toFixed(1)}）`);

// 扫 ty，统计干涉点数与深度
console.log('\n=== ty 扫描（tx=283.75, tz=0）===');
console.log(' ty    干涉点   最大穿透(mm)   说明');
for (let ty = 4; ty >= -14; ty -= 0.5) {
  let cnt = 0, worst = 0;
  for (const r of rec) {
    if (r.free) continue;
    const pen = (r.t) - (r.b + ty);
    if (pen > 0.05) { cnt++; if (pen > worst) worst = pen; }
  }
  if (ty % 1 === 0 || cnt === 0) {
    console.log(`${ty.toFixed(1).padStart(6)}  ${String(cnt).padStart(6)}   ${worst.toFixed(2).padStart(8)}    ${cnt === 0 ? '★ 完全无干涉' : ''}`);
  }
}

// 夹爪在不同 z 的最低点（看爪指是否穿过贯通孔）
console.log('\n=== 夹爪各 z 行的最低点 ===');
for (let z = 496; z <= 577; z += 6) {
  let mn = 1e9, at = null;
  for (const [x, zz, b] of samples) if (Math.abs(zz - z) < 0.6 && b < mn) { mn = b; at = x; }
  console.log(`z=${z}: min y ${mn.toFixed(1)}（台面下 ${(mn - TOP).toFixed(1)}）at x=${at}`);
}
