import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 蓝色安装支架（气缸 / 红外线传感器的「垫片」）—— 第 95 轮新增
 * ---------------------------------------------------------------------------
 * 用户拿实体照片指出：实机里每根气缸、每只红外线传感器的**身上都夹着一块蓝色折弯支架**，
 * 把件托在铝型材上；数字孪生里没有这件，气缸直接悬在型材的 T 型槽上方，看着是浮空的。
 * 要求按实体图 1:1 建出来，装到 3 根气缸 + 3 只传感器上。
 *
 * 实物结构（用户照片 3 张 + 折弯钣金支架通行做法）：
 *   · **一块 2.8 mm 厚的蓝色阳极氧化铝折弯板**：立板上开一条**上方开口的 U 形槽**，
 *     筒身从槽口落进去，再用两只 M18 锁紧螺母一前一后夹住立板 → 件被立板抱住；
 *   · 立板底部折出**一条底板**（照片里底板外缘还有一小段下翻边，是扣在型材棱上的），
 *     底板落在型材的槽底，用内六角螺钉压住；
 *   · 蓝是阳极氧化的宝蓝（照片 ≈ #2B52C8），金属感明显、不是塑料。
 *
 * 1:1 的依据：场景 1 世界单位 = 1000 mm，建模一律用**真实毫米**，group.scale = 0.001。
 * 安装面（tools/qa/probe_beam_profile.js / probe_rods.js 实测）：
 *   横梁 工作台_工装63：x −1.0147~−0.2989，y 1.9843~2.0320，z 1.8967~1.9444；
 *   顶面是**带倒扣的 T 型槽**（probe_groove_x.js 竖直 + 水平射线交叉实测）：
 *     槽颈 z 1.9130~1.9279（宽 14.9，y 2.028~2.032）、
 *     倒扣腔 z 1.9074~1.9336（宽 26.2，y 2.0174~2.028）、腔底 2.0174；
 *   两侧轨面 2.0320。三根气缸（Ø21.4 圆杆）下缘正好落在轨面 2.0320 上，
 *   跨在槽口上方 —— 这就是「看着悬空、没有垫片」的原因。
 *
 * 所以支架的底板放进 T 型槽里（槽底 2.0174 起 2.8 厚），立板从底板顶面立起来、
 * 开 U 形槽把圆杆托住；槽底与杆下缘相切，受力路径 杆 → 立板槽底 → 底板 → 槽底。
 */

const MM = 0.001;                                  // 1 真实毫米 → 世界单位

/* ---------------- 材质（按实拍色：宝蓝阳极氧化 + 镀镍螺钉） ---------------- */
const MATS = {
  blue:  new THREE.MeshStandardMaterial({ color: 0x2a4fc0, roughness: 0.52, metalness: 0.34 }),  // 蓝色阳极氧化铝（实拍 ≈ #2B52C8）
};

const NAMES = {
  blue:  '蓝色安装支架 · 折弯托板',
};

/* ---------------- 支架尺寸（真实 mm；局部原点：x=0 件轴心，y=0 轨面 2.032，z=0 槽心 1.9210） ---------------- */
const B = {
  T: 2.8,             // 板厚（实测折弯板厚度）
  FOOT_BOT: -14.6,    // T 型螺母座：底面 = 倒扣腔底 2.0174
  BASE_TOP: -5.0,     // 螺母座顶面 2.0270（藏在倒扣腔里，腔顶 2.028）
  BASE_Z: 23,         // 螺母座宽（z）—— 倒扣腔净宽 26.2，两侧各留 1.6
  COL_TOP: -2.0,      // 槽颈立柱顶 2.0300（只差 2 mm 顶到杆下缘 2.0320）
  COL_Z: 12,          // 立柱宽（z）—— 槽颈净宽 15.0，两侧各留 1.5
  WEB_Z0: 2.0,        // 立板 z 1.9230
  WEB_Z1: 4.8,        //      1.9258
  WEB_TOP: 30,        // 立板顶 2.0620（比杆顶 2.0534 高 8.6 —— 照片里立板上沿只高出件约 1/3 直径）
  R_CORNER: 4,        // 立板顶角圆角
};

/* ---------------- 折弯板：立板（带 U 形开口槽）+ 底板 ---------------- */
function webShape(w, slotW, slotBottom) {
  const hw = w / 2, hs = slotW / 2, r = B.R_CORNER;
  const y0 = B.COL_TOP, y1 = B.WEB_TOP;
  const s = new THREE.Shape();
  s.moveTo(-hw, y0);
  s.lineTo(-hw, y1 - r);
  s.quadraticCurveTo(-hw, y1, -hw + r, y1);       // 左上圆角
  s.lineTo(-hs, y1);
  s.lineTo(-hs, slotBottom + hs);                 // 槽左壁（直段）
  s.absarc(0, slotBottom + hs, hs, Math.PI, Math.PI * 2, false);   // 槽底半圆
  s.lineTo(hs, y1);                               // 槽右壁（absarc 已到 (hs, slotBottom+hs)）
  s.lineTo(hw - r, y1);
  s.quadraticCurveTo(hw, y1, hw, y1 - r);         // 右上圆角
  s.lineTo(hw, y0);
  s.closePath();
  return s;
}

const flat = g => (g.index ? g.toNonIndexed() : g);

function plateGeometry(w, slotW, slotBottom) {
  const web = new THREE.ExtrudeGeometry(webShape(w, slotW, slotBottom), {
    depth: B.T, bevelEnabled: false, curveSegments: 16,
  });
  web.translate(0, 0, B.WEB_Z0);                  // 挤出方向 +z → 放到立板位置

  // 垫块做成「T 型螺母座」两段：倒扣腔里的宽座 + 穿过槽颈的立柱（实机就是一块 T 型螺母）
  const seat = new THREE.BoxGeometry(w, B.BASE_TOP - B.FOOT_BOT, B.BASE_Z);
  seat.translate(0, (B.FOOT_BOT + B.BASE_TOP) / 2, 0);
  const col = new THREE.BoxGeometry(w, B.COL_TOP - B.BASE_TOP, B.COL_Z);
  col.translate(0, (B.BASE_TOP + B.COL_TOP) / 2, 0);
  const block = mergeGeometries([flat(seat), flat(col)], false);

  // ExtrudeGeometry 是非索引的、BoxGeometry 是索引的 —— mergeGeometries 要求二者一致，
  // 统一转成非索引再合批（这块总共几百个三角面，转不转都无所谓）。
  return mergeGeometries([flat(web), block], false);
}

/**
 * 装 6 只（3 根气缸 + 3 只红外线传感器）。
 * @param {TwinViewer} viewer
 * @param {Array<{part:string, x:number, slotW:number, slotBottom:number, webW:number, note?:string}>} list
 *        x          件轴心世界 x（m）
 *        slotW      U 形槽宽（mm）= 件外径 + 0.8 余量
 *        slotBottom 槽底相对轨面（mm）：杆件取「杆下缘 − 2.032」，传感器取「筒身下缘 − 2.032 − 1」
 *        webW       立板宽（mm）
 */
export function buildBlueBrackets(viewer, list) {
  const RAIL_TOP = 2.032;          // 横梁轨面
  const GROOVE_Z = 1.9210;         // 燕尾槽中心

  const out = [];
  for (const spec of list) {
    const group = new THREE.Group();
    group.name = '蓝色安装支架 · ' + spec.part;

    const plateGeo = plateGeometry(spec.webW, spec.slotW, spec.slotBottom);
    const meshes = {};
    const defs = [['blue', plateGeo, NAMES.blue]];
    for (const [key, geo, cn] of defs) {
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, MATS[key]);
      mesh.name = cn + '（' + spec.part + '）';
      mesh.userData.cn = mesh.name;
      mesh.castShadow = true;      // 折弯板有体积、又在件下方，投影能看出「托住」的关系
      mesh.receiveShadow = true;
      group.add(mesh);
      meshes[key] = mesh;
    }

    group.scale.setScalar(MM);
    group.position.set(spec.x, RAIL_TOP, GROOVE_Z);
    viewer.scene.add(group);       // 世界坐标，不挂 root（root 自带 normalizeScale）
    group.updateMatrixWorld(true);
    for (const m of group.children) viewer.meshes.push(m);

    out.push({ group, meshes, part: spec.part });
  }

  console.info('[Twin] 蓝色安装支架 ×' + out.length + ' 装配完成：' +
    out.map(o => o.part + ' @x ' + o.group.position.x.toFixed(4)).join(' / '));
  return out;
}
