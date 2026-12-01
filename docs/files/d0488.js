/* 第 112 轮：吸盘 × 台板 干涉定量检查
 * 思路：把台板网格切成 1mm 的竖直柱，记录每根柱在该平面位置上的所有面 y；
 * 再看吸盘在 y 2.0750~2.1050（坑底到台板下表面的整段）内的实体点，落在哪些柱上，
 * 若某柱在该 y 带内存在台板实体面（说明有材料），而吸盘实体点也落在该柱 → 干涉。
 */
const fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';

function loadGLB(f) {
  const buf = fs.readFileSync(f);
  let p = 12, json = null, bin = null;
  while (p < buf.length) {
    const len = buf.readUInt32LE(p), type = buf.readUInt32LE(p + 4);
    const body = buf.subarray(p + 8, p + 8 + len);
    if (type === 0x4E4F534A) json = JSON.parse(body.toString('utf8'));
    else if (type === 0x004E4942) bin = body;
    p += 8 + len;
  }
  const acc = i => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const comp = a.type === 'VEC3' ? 3 : 1;
    const Ctor = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : Uint16Array;
    return { arr: new Ctor(bin.buffer, bin.byteOffset + off, a.count * comp), n: a.count };
  };
  const prim = json.meshes[0].primitives[0];
  const P = acc(prim.attributes.POSITION), I = acc(prim.indices);
  const T = [];
  for (let i = 0; i < I.n; i += 3) {
    const a = I.arr[i], b = I.arr[i + 1], c = I.arr[i + 2];
    T.push([[P.arr[a * 3], P.arr[a * 3 + 1], P.arr[a * 3 + 2]],
            [P.arr[b * 3], P.arr[b * 3 + 1], P.arr[b * 3 + 2]],
            [P.arr[c * 3], P.arr[c * 3 + 1], P.arr[c * 3 + 2]]]);
  }
  return T;
}

const table = loadGLB(path.join(ROOT, 'models/place_plane.glb'));
const cup = loadGLB(path.join(ROOT, 'models/cup_seated.glb'));

const S = 2.386016545956327e-3, TOP = 2.1202;
const mm = y => (y - TOP) / S;

// 吸盘包围盒
let mn = [9, 9, 9], mx = [-9, -9, -9];
for (const t of cup) for (const v of t) for (let k = 0; k < 3; k++) {
  if (v[k] < mn[k]) mn[k] = v[k]; if (v[k] > mx[k]) mx[k] = v[k];
}
console.log('吸盘 bbox  y', mm(mn[1]).toFixed(1), '~', mm(mx[1]).toFixed(1), 'mm');
console.log('          x', mn[0].toFixed(4), '~', mx[0].toFixed(4), ' z', mn[2].toFixed(4), '~', mx[2].toFixed(4));

// 只看「深入台板厚度段」的部分：台板下表面 mm(-17) 到坑底 mm(-12)
const yLo = TOP + (-17 - 1) * S, yHi = TOP + (-12 + 1) * S;
console.log('检查 y 带', mm(yLo).toFixed(1), '~', mm(yHi).toFixed(1), 'mm');

// 台板：1mm 柱网格，记录落在该柱内的所有面 y（用三角形覆盖判定）
const STEP = S;               // 1 mm
const cell = (x, z) => Math.floor(x / STEP) * 100000 + Math.floor(z / STEP);
const grid = new Map();
const lo = { x: Math.min(mn[0], -0.50) - 0.01, x1: Math.max(mx[0], -0.38) + 0.01,
             z: Math.min(mn[2], 0.80) - 0.01, z1: Math.max(mx[2], 0.94) + 0.01 };
for (const t of table) {
  // 只处理与该区域相交的三角形
  const xs = t.map(v => v[0]), zs = t.map(v => v[2]);
  if (Math.max(...xs) < lo.x || Math.min(...xs) > lo.x1) continue;
  if (Math.max(...zs) < lo.z || Math.min(...zs) > lo.z1) continue;
  const i0 = Math.floor(Math.min(...xs) / STEP), i1 = Math.floor(Math.max(...xs) / STEP);
  const k0 = Math.floor(Math.min(...zs) / STEP), k1 = Math.floor(Math.max(...zs) / STEP);
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const kk = i * 100000 + k;
    let L = grid.get(kk); if (!L) { L = []; grid.set(kk, L); }
    L.push(t);
  }
}

// 竖直射线：给定 (x,z) 返回台板在该柱内所有面交点的 y
function colHits(x, z) {
  const L = grid.get(cell(x, z)); if (!L) return [];
  const ys = [];
  for (const [a, b, c] of L) {
    const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(den) < 1e-15) continue;
    const w1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
    const w2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * a[1] + w2 * b[1] + w3 * c[1]);
  }
  return ys;
}

// 吸盘：在 y 带内的三角形，取采样点（质心 + 三分点）
const probes = [];
for (const t of cup) {
  const ymin = Math.min(t[0][1], t[1][1], t[2][1]);
  const ymax = Math.max(t[0][1], t[1][1], t[2][1]);
  if (ymax < yLo || ymin > yHi) continue;
  probes.push([(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3]);
  for (const v of t) probes.push(v);
}
console.log('y 带内吸盘采样点', probes.length);

// 判据：该平面位置上，台板是否存在「夹在 y 带内」的材料（有一条面 y 在带内且柱内既有上方又有下方材料 → 实体）
let bad = 0; const badList = [];
for (const [x, y, z] of probes) {
  const ys = colHits(x, z);
  if (!ys.length) continue;
  const inBand = ys.some(v => v > yLo && v < yHi);
  if (inBand) { bad++; if (badList.length < 12) badList.push([x.toFixed(4), mm(y).toFixed(1), z.toFixed(4)]); }
}
console.log('落在「台板厚度段内仍有材料」位置的吸盘点', bad);
badList.forEach(b => console.log('   x', b[0], ' y', b[1], 'mm  z', b[2]));
