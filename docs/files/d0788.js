/* 第 112 轮：吸盘是否穿进台板实体（射线法，奇偶判定）
 * 只测吸盘在 y < −12.3 mm（坑底以下 = 下凸台 + 本体 + 波纹管）的部分。
 * 对每个采样点沿 +x 打一条射线，统计与台板三角形的交点个数，奇数 = 在实体内部。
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
  const out = [];
  for (const m of json.meshes) for (const prim of m.primitives) {
    const P = acc(prim.attributes.POSITION), I = acc(prim.indices);
    const T = [];
    for (let i = 0; i < I.n; i += 3) {
      const a = I.arr[i], b = I.arr[i + 1], c = I.arr[i + 2];
      T.push([[P.arr[a * 3], P.arr[a * 3 + 1], P.arr[a * 3 + 2]],
              [P.arr[b * 3], P.arr[b * 3 + 1], P.arr[b * 3 + 2]],
              [P.arr[c * 3], P.arr[c * 3 + 1], P.arr[c * 3 + 2]]]);
    }
    for (const t of T) out.push(t);
  }
  return out;
}

const table = loadGLB(path.join(ROOT, 'models/place_plane.glb'));
const cup = loadGLB(path.join(ROOT, 'models/cup_seated.glb'));
const S = 2.386016545956327e-3, TOP = 2.1202;
const mm = y => (y - TOP) / S;

const cut = TOP + (parseFloat(process.env.CUT_MM || '-12.3')) * S;     // 默认坑底以下

// 只保留吸盘在 cut 以下的三角形
const low = cup.filter(t => Math.min(t[0][1], t[1][1], t[2][1]) < cut);
console.log('吸盘 y<−12.3 的三角形', low.length, '/', cup.length);

// 采样：三角形质心 + 顶点（用内部点更准；顶点正好在表面上，改成质心与 1/10 收缩点）
const pts = [];
for (const t of low) {
  const C = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
  if (C[1] < cut) pts.push(C);
}
console.log('采样点', pts.length);

// 台板三角形水平范围索引（按 z 分桶，便于射线求交加速）
const NZ = 200;
let zmin = 9, zmax = -9;
for (const t of table) for (const v of t) { if (v[2] < zmin) zmin = v[2]; if (v[2] > zmax) zmax = v[2]; }
const dz = (zmax - zmin) / NZ;
const bucket = Array.from({ length: NZ + 1 }, () => []);
for (const t of table) {
  const a = Math.floor((Math.min(t[0][2], t[1][2], t[2][2]) - zmin) / dz);
  const b = Math.floor((Math.max(t[0][2], t[1][2], t[2][2]) - zmin) / dz);
  for (let k = Math.max(0, a); k <= Math.min(NZ, b); k++) bucket[k].push(t);
}

// 射线 +x 与三角形求交（Möller–Trumbore）
function crosses(px, py, pz, t) {
  const [v0, v1, v2] = t;
  const e1 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
  const e2 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]];
  const d = [1, 0, 0];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(a) < 1e-12) return -1;
  const f = 1 / a;
  const s = [px - v0[0], py - v0[1], pz - v0[2]];
  const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
  if (u < 0 || u > 1) return -1;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
  if (v < 0 || u + v > 1) return -1;
  const tt = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
  return tt > 0 ? tt : -1;
}

let inside = 0; const sample = [];
for (const [px, py, pz] of pts) {
  const k = Math.min(NZ, Math.max(0, Math.floor((pz - zmin) / dz)));
  let n = 0;
  for (const t of bucket[k]) if (crosses(px, py, pz, t) > 0) n++;
  if (n % 2 === 1) {
    inside++;
    if (sample.length < 10) sample.push([px.toFixed(4), mm(py).toFixed(1), pz.toFixed(4), n]);
  }
}
console.log('=== 结论 ===');
console.log('在台板实体内部的吸盘点', inside, '/', pts.length);
sample.forEach(s => console.log('   x', s[0], ' y', s[1], 'mm  z', s[2], ' 交点数', s[3]));
