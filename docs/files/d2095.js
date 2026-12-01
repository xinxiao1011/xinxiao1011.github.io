/**
 * HMI 斜面几何测量（共享工具）
 * ---------------------------------------------------------------------------
 * HMI 控制台（工作台_工装71）是一台整件一体的斜面操作台，斜面屏 + 右侧旋钮
 * 都烘在同一个网格里。要在它上面贴控制面板，必须从网格里动态量出斜面本体：
 *   - normal：斜面外法线（世界坐标）
 *   - center：屏幕本体那层平坦表面的面积加权面心
 *   - up / right：面内两正交主轴（up=爬坡方向，right=面内横向）
 *   - w / h：屏幕带在 right / up 方向的世界跨度
 *
 * 两个坑（务必保留）：
 *   1. 斜面朝向不能按「面积最大的面」选——机身背板那 2 个大三角形面积最大，
 *      要按「min(|nx|,|ny|) 对角线程度」选真正的斜面屏（法线 (0.831,0.556,0)）。
 *   2. 斜面不是单一平面——屏幕内凹、旋钮凸出、边框外凸。直接取所有斜面三角形
 *      面积加权中心会落到屏幕后方被遮挡；要按「深度直方图取面积最大深度带」
 *      定位屏幕本体表面。
 */
import * as THREE from 'three';

export function measureHmiSlope(mesh) {
  const g = mesh.geometry;
  if (!g || !g.attributes.position) return null;
  mesh.updateWorldMatrix(true, false);
  const mw = mesh.matrixWorld;
  const pos = g.attributes.position, idx = g.index;
  const tri = idx ? idx.count : pos.count;

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const n = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();

  // 第一遍：找面积最大的「对角线」朝向（斜面屏）
  const buckets = new Map();
  for (let i = 0; i < tri; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, cc = idx ? idx.getX(i + 2) : i + 2;
    vA.fromBufferAttribute(pos, a); vB.fromBufferAttribute(pos, b); vC.fromBufferAttribute(pos, cc);
    ab.subVectors(vB, vA); ac.subVectors(vC, vA);
    n.crossVectors(ab, ac); const area = n.length() / 2;
    if (area < 1e-9) continue;
    n.normalize();
    const key = Math.round(n.x) + ',' + Math.round(n.y) + ',' + Math.round(n.z);
    if (!buckets.has(key)) buckets.set(key, { n: new THREE.Vector3(0,0,0), a: 0 });
    const bkt = buckets.get(key);
    bkt.n.addScaledVector(n, area); bkt.a += area;
  }

  let best = null, bestScore = -1;
  for (const b of buckets.values()) {
    const n0 = b.n.clone().normalize();
    const diag = Math.min(Math.abs(n0.x), Math.abs(n0.y));
    const score = diag * (b.a > 0.01 ? 1 : 0.3);
    if (score > bestScore) { bestScore = score; best = b; }
  }
  if (!best) return null;

  const normal = best.n.clone().normalize().transformDirection(mw).normalize();

  // 面内 up（爬坡方向，y>0）与 right
  const horiz = new THREE.Vector3(normal.x, 0, normal.z);
  let up;
  if (horiz.lengthSq() < 1e-6) {
    up = new THREE.Vector3(0, 1, 0);
  } else {
    horiz.normalize();
    up = new THREE.Vector3(-horiz.z, 0, horiz.x).cross(normal);
    if (up.y < 0) up.negate();
    up.normalize();
  }
  const right = new THREE.Vector3().crossVectors(up, normal).normalize();

  // 第二遍：收集所有「接近斜面法线」的三角形，做深度直方图找屏幕本体表面
  const pts = [];
  let minD = Infinity, maxD = -Infinity;
  for (let i = 0; i < tri; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, cc = idx ? idx.getX(i + 2) : i + 2;
    vA.fromBufferAttribute(pos, a); vB.fromBufferAttribute(pos, b); vC.fromBufferAttribute(pos, cc);
    ab.subVectors(vB, vA); ac.subVectors(vC, vA);
    n.crossVectors(ab, ac); const area = n.length() / 2;
    if (area < 1e-9) continue;
    n.normalize();
    if (n.dot(normal) < 0.7) continue;
    c.copy(vA).add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
    const d = c.dot(normal);
    if (d < minD) minD = d; if (d > maxD) maxD = d;
    pts.push({ c: c.clone(), d, a: area });
  }
  if (pts.length < 3) return null;

  const NB = 24, hist = new Array(NB).fill(0);
  for (const p of pts) {
    const k = Math.min(NB - 1, Math.max(0, Math.floor((p.d - minD) / (maxD - minD) * NB)));
    hist[k] += p.a;
  }
  let peak = -1, peakA = -1;
  for (let k = 0; k < NB; k++) if (hist[k] > peakA) { peakA = hist[k]; peak = k; }
  const bandLo = minD + (maxD - minD) * peak / NB;
  const bandHi = minD + (maxD - minD) * (peak + 1) / NB;

  let sx = 0, sy = 0, sz = 0, sa = 0;
  let minU = Infinity, maxU = -Infinity, minR = Infinity, maxR = -Infinity;
  for (const p of pts) {
    if (p.d < bandLo || p.d > bandHi) continue;
    sx += p.c.x * p.a; sy += p.c.y * p.a; sz += p.c.z * p.a; sa += p.a;
    const u = p.c.dot(up), r = p.c.dot(right);
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (r < minR) minR = r; if (r > maxR) maxR = r;
  }
  if (sa < 1e-6) return null;
  const center = new THREE.Vector3(sx / sa, sy / sa, sz / sa);

  return { center, normal, up, right, w: maxR - minR, h: maxU - minU };
}
