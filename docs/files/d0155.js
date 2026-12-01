/**
 * ABB 机械臂外形（第 99 轮：改用用户提供的 STL 模型）
 * ---------------------------------------------------------------------------
 * 背景：第 96 轮的手臂是按 ABB IRB 1200 三视图**程序化生成**的（js/irb1200.js）。
 * 用户随后提供了自己转的 `abb机器人.STL`（D:\WorkBuddy\芯片\，34.7 万面），要求
 * 「把这个模型重新装配到同一个位置上」，所以这里改成加载 STL 转出来的 GLB。
 *
 * 几何来源：`tools/arm_from_stl.js` 把 STL 按连通域拆成 9 块、归并成 8 件，并把每件的顶点
 * **换算到对应 RIG_Jn 的局部坐标系**（放大 2.3955 倍、平移到骨架位置）。
 * 因此这里只要把 mesh 挂到节点上，关节角、动画、IK、标注锚点全部照旧。
 *
 * 挂载关系（为什么腕壳挂 J3 而法兰挂 J6）：
 *   底座 → IRB_BASE_NODE（不随 J1 转）
 *   回转座 → RIG_J1
 *   大臂 → RIG_J2
 *   小臂 / 腕壳 / 腕环 → RIG_J3
 *   法兰 → RIG_J6
 * 腕壳（那截 0.5 m 长的圆筒铸件）是 J4 回转体，本来只绕小臂轴线自转；
 * 而孪生体的 J5 是「腕部俯仰」，待机姿态就要俯 90°。若把腕壳挂 J5，它会整根
 * 翻下来插进小臂里，所以腕壳留在 J3，只有法兰跟着 J6 俯仰 —— 实机上俯仰的
 * 本来就只是法兰那一小截。法兰件在腕心平面（STL z=643.5）切过一刀，
 * 后段留在小臂里，避免俯仰时从腕壳顶上戳出来。
 */

import * as THREE from 'three';

/** GLB 里的件名 → 挂到哪个骨架节点；geometry 已在该节点的局部系里 */
const MOUNT = [
  { name: 'IRB_BASE', node: 'IRB_BASE_NODE', kind: 'body', cn: '底座' },
  { name: 'IRB_J1', node: 'RIG_J1', kind: 'body', cn: '回转座' },
  { name: 'IRB_J2_ARM', node: 'RIG_J2', kind: 'body', cn: '大臂' },
  { name: 'IRB_J2_ARM_red', node: 'RIG_J2', kind: 'red', cn: '大臂·红色标识带' },
  { name: 'IRB_J3_FORE', node: 'RIG_J3', kind: 'body', cn: '小臂' },
  { name: 'IRB_J4_WRIST', node: 'RIG_J3', kind: 'body', cn: '腕部' },
  { name: 'IRB_J3_WRISTBACK', node: 'RIG_J3', kind: 'body', cn: '小臂·腕部后段' },
  { name: 'IRB_J6_FLANGE', node: 'RIG_J6', kind: 'body', cn: '法兰盘' },
];

/**
 * @param {THREE.Object3D} root 场景根（用名字找 RIG_Jn）
 * @param {Object} mats {white, grey, dark, red} 由 GLB 白件派生的同风格材质
 * @param {THREE.Object3D} armScene arm_from_stl.js 产出的 GLB 场景
 * @returns {Array<THREE.Mesh>}
 */
export function buildAbbArm(root, mats, armScene) {
  const out = [];
  if (!armScene) return out;

  const baseNode = root.getObjectByName('RIG_J1');
  // 底座：与 RIG_J1 同位置但不随它回转（原来 IRB_BASE_NODE 的位置就是 RIG_J1 的位置）
  let baseHost = root.getObjectByName('IRB_BASE_NODE');
  if (!baseHost && baseNode) {
    baseHost = new THREE.Group();
    baseHost.name = 'IRB_BASE_NODE';
    baseHost.position.copy(baseNode.position);
    (baseNode.parent || root).add(baseHost);
  }

  const body = mats.white.clone();
  body.name = 'ABB_白';
  const red = (mats.red || mats.grey).clone();
  red.name = 'ABB_红';
  if (red.color) red.color = new THREE.Color(0xc8102e);
  if (red.emissive) red.emissive = new THREE.Color(0x000000);
  if ('roughness' in red) red.roughness = 0.5;
  if ('metalness' in red) red.metalness = 0.02;

  const byName = new Map();
  armScene.traverse(o => { if (o.isMesh) byName.set(o.name, o); });

  for (const spec of MOUNT) {
    const src = byName.get(spec.name);
    if (!src) { console.warn('[ABB] GLB 缺少件：', spec.name); continue; }
    const host = spec.node === 'IRB_BASE_NODE' ? baseHost : root.getObjectByName(spec.node);
    if (!host) { console.warn('[ABB] 缺少骨架节点：', spec.node); continue; }

    const geo = src.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();

    const mat = spec.kind === 'red' ? red : body;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = spec.name;
    mesh.userData.cn = spec.cn;
    mesh.userData.irbPart = true;
    mesh.userData.noBatch = true;      // 不参与合批：要保留独立拾取与投影
    mesh.userData.matOriginal = mat;
    mesh.userData.emissiveOriginal = mat.emissive ? mat.emissive.clone() : null;
    // 腕部后段埋在腕壳里，投影没贡献还白跑一遍阴影
    mesh.castShadow = spec.name !== 'IRB_J3_WRISTBACK';
    mesh.receiveShadow = true;
    host.add(mesh);
    out.push(mesh);
  }

  return out;
}
