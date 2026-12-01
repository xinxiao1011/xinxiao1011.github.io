// 第 107 轮：place_table.glb 在台面高度上的「开口轮廓」（无面区域）扫描
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../../..');
const buf = fs.readFileSync(path.join(ROOT, 'models/place_table.glb'));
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
  return { arr: new Ctor(bin.buffer, bin.byteOffset + off, a.count * comp), n: a.count, comp };
};
const prim = json.meshes[0].primitives[0];
const P = acc(prim.attributes.POSITION), I = acc(prim.indices);
const T = [];
for (let i = 0; i < I.n; i += 3) {
  const a = I.arr[i], b = I.arr[i + 1], c = I.arr[i + 2];
  T.push([[P.arr[a * 3], P.arr[a * 3 + 1], P.arr[a * 3 + 2]], [P.arr[b * 3], P.arr[b * 3 + 1], P.arr[b * 3 + 2]], [P.arr[c * 3], P.arr[c * 3 + 1], P.arr[c * 3 + 2]]]);
}
// 2D 桶索引
const CELL = 0.01;
const key = (i, k) => i * 100000 + k;
const B = new Map();
for (const t of T) {
  const xs = t.map(v => v[0]), zs = t.map(v => v[2]);
  const i0 = Math.floor(Math.min(...xs) / CELL), i1 = Math.floor(Math.max(...xs) / CELL);
  const k0 = Math.floor(Math.min(...zs) / CELL), k1 = Math.floor(Math.max(...zs) / CELL);
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const kk = key(i, k); let l = B.get(kk); if (!l) { l = []; B.set(kk, l); } l.push(t);
  }
}
const S = 2.386016545956327e-3, TOP = 2.1202;
const tops = (x, z) => {
  const l = B.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!l) return [];
  const ys = [];
  for (const [a, b, c] of l) {
    const den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(den) < 1e-15) continue;
    const w1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / den;
    const w2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / den;
    const w3 = 1 - w1 - w2;
    if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
    ys.push(w1 * a[1] + w2 * b[1] + w3 * c[1]);
  }
  ys.sort((q, r) => r - q);
  const o = [];
  for (const y of ys) if (!o.length || Math.abs(o[o.length - 1] - y) > 1.5e-4) o.push(y);
  return o;
};
const mm = y => (y - TOP) / S;
function scan(label, x0, x1, z0, z1, step) {
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  console.log('\n=== ' + label + '  开口轮廓（step ' + (step / S).toFixed(1) + ' mm）===');
  const rows = [];
  for (let k = nz; k >= 0; k--) {
    let line = '';
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + k * step;
      const t = tops(x, z);
      const top = t.length ? mm(t[0]) : null;
      if (top === null) line += ' ';              // 全空 → 通孔
      else if (top > 2.5) line += '#';            // 高出台面（垫块/凸台）
      else if (top > -1) line += '.';             // 与台面齐平
      else if (top > -6) line += '2';             // 第一级台阶
      else if (top > -14) line += 'a';            // 第二级台阶（-12 附近）
      else line += 'b';                            // 更深
    }
    rows.push('z ' + (z0 + k * step).toFixed(3) + ' |' + line + '|');
  }
  rows.forEach(r => console.log(r));
  console.log('图例: # 高出  . 台面 2 −2mm 台阶  a −12mm 台阶  b 更深  空格 通孔');
  // 开口外接盒 + 逐列 z 范围
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9, cnt = 0;
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    const x = x0 + i * step, z = z0 + k * step;
    if (tops(x, z).length === 0) {
      cnt++;
      bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z);
    }
  }
  console.log('通孔外接盒 x ' + bx0.toFixed(4) + '~' + bx1.toFixed(4) + '（' + ((bx1 - bx0) / S).toFixed(1) + ' mm） z '
    + bz0.toFixed(4) + '~' + bz1.toFixed(4) + '（' + ((bz1 - bz0) / S).toFixed(1) + ' mm）  采样点 ' + cnt);
}
scan('吸盘位', -0.600, -0.290, 0.770, 0.980, 0.006);
scan('夹爪位', -0.300, -0.110, 0.790, 1.050, 0.006);
