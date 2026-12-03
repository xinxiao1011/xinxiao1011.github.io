import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildIRB1200 } from './irb1200.js';
import { buildAbbArm } from './abbarm.js';
import { createHmiConsole } from './hmipanel.js';
import { FlowAction } from './flowaction.js';
import { buildDispenseValve } from './dispensevalve.js';
import { buildSprayValve } from './sprayvalve.js';
import { buildUnloadArm } from './unloadarm.js';
import { buildUnloadArmSTL } from './unloadarm_stl.js';
import { buildIRSensors } from './irsensor.js';
import { buildBlueBrackets } from './bluebracket.js';
import { buildLightCurtains, buildLightCurtainBeams } from './lightcurtain.js';
import { buildKaixuan } from './kaixuan.js';
import { VisionPanel } from './visionpanel.js';

/**
 * TwinViewer —— 数字孪生 3D 视图引擎
 * 全部依赖本地文件，无任何外网 CDN 请求。
 */

/**
 * 机械臂部件标注
 * node  —— 取该段最有代表性的一件
 * at    —— 锚点在该件包围盒里的相对位置（0~1），默认取顶面中心；
 *          长条件（大臂/小臂）取中段，避免两个标签都指到同一个肘部关节。
 * 锚点会随关节动画一起走，标签始终跟着部件。
 */
/* 近景只显示的主标签（第 180 轮）：机械臂七段 + 台面主要大件。
 * 相机进到 16 m 以内时其余小件标签一律隐藏 —— 近处三十多条标签必然挤成一团，
 * 落位算法在候选位之间反复切换，看起来就是「标签乱飞」。 */
const PRIMARY_TAGS = new Set(['BASE', 'J1', 'J2', 'J3', 'J4·J5', 'FLANGE', 'J6',
  'BELT', 'STAGE', 'CASSETTE', 'HMI', 'PLACE', 'HEAT', 'CAMERA']);

const ARM_LABELS = [
  // 底座 = IRB_BASE（第 37 轮按 ABB IRB 1200 真实外形重建：方底板 + 锥筒 + 轴承台，
  // 侧面接插板）。锚点取柱身中部，避开与回转座的分型线。
  { text: '底座',     tag: 'BASE',  node: 'IRB_BASE',          at: [0.5, 0.40, 0.5] },
  { text: '回转座',   tag: 'J1',    node: 'IRB_J1',            at: [0.5, 0.76, 0.5] },
  { text: '大臂',     tag: 'J2',    node: 'IRB_J2_ARM',        at: [0.5, 0.45, 0.5] },
  { text: '小臂',     tag: 'J3',    node: 'IRB_J3_FORE',       at: [0.5, 0.52, 0.5] },
  { text: '腕部',     tag: 'J4·J5', node: 'IRB_J4_WRIST',      at: [0.5, 0.62, 0.5] },
  // 法兰盘 = 腕部末端的工具安装法兰（ISO 9409-1-50-4-M6，节圆 φ50 / 4×M6 / 2×φ6H7 定位销孔，
  // 见 ABB IRB 1200 规格书与 ISO 9409-1:2004 圆形法兰标准）。模型里是重建臂的
  // IRB_J6_FLANGE（白色盘体 Φ0.1585）、IRB_J6_FLANGE_grey（上圈台阶）、
  // IRB_J6_FLANGE_dark（中心盘）三层，取白色盘体为锚点，标签挂在盘心。
  { text: '法兰盘',   tag: 'FLANGE', node: 'IRB_J6_FLANGE',    at: [0.5, 0.5, 0.5] },
  { text: '末端夹爪', tag: 'J6',    node: '补_夹爪_蓝色本体',   at: [0.5, 0.50, 0.5], hideWhen: 'grip' },
  // 传送带：锚点取带面顶面中点。overOwn 允许标签压在自己轮廓里 ——
  // 带面是个又长又扁的大盒子，投影包围盒的顶边在远端，正上方的位置必然落在盒内。
  { text: '传送带',   tag: 'BELT',  node: '工作台_台面04',      at: [0.5, 0.97, 0.5], overOwn: true },
  // 碰撞块（第 88 轮）：用户悬停截图点名 —— `工作台_工装78` 这个件叫「碰撞块」。
  // 它就是传送带末端那块**带立边的浅盘**：盘口朝上，远端一条立边把滑到尽头的料块挡住。
  // 实测（探针 tools/qa/probe_78.js，静止位姿）：世界包围盒 348 × 26 × 239 mm，
  // y 1.992 ~ 2.018，c(0.915, 2.005, 1.465)；件本身局部尺寸 146 × 11 × 100，
  // 整机 Scene 带 2.386 倍统一缩放，故世界尺寸是局部的 2.386 倍（不是这件单独放大）。
  // 旧文档（第 20 轮前后）里这份件写作「末端滑槽 146×100×11、斜置在 y −1.788」，
  // 那是上一版模型的坐标系与口径；现装配体里它平放在台面上，按用户口径改称「碰撞块」。
  // 该件已并入 BATCH 合批网格（原件 visible=false，几何与世界矩阵仍在），
  // 标签按几何包围盒 + matrixWorld 投影，不受合批影响。
  // 盘面 348 × 239 mm，默认视角投影只有 60 × 35 px，比一个标签窄得多 —— 必须 overOwn，
  // 否则会被判「压在自身轮廓内」推到臂外侧拉一条长线。
  // 还必须 ignoreParts：这块盘就压在传送带（台面04）的投影轮廓里，锚点正上方也在这个轮廓内，
  // 「引导线不许穿别的部件」这条会把所有候选位否掉 —— 实测近景（相机距件 0.9 m）时
  // 标签被甩到机台右侧、引导线 460 px（和「盖子台」「校准斜台」是同一类问题）。
  { text: '碰撞块',   tag: 'BUMPER', node: '工作台_工装78',    at: [0.5, 1, 0.5], overOwn: true, ignoreParts: true, renameCn: true },
  // 紧式夹爪（已撤销）：台面右侧导轨上的一台立式夹紧机构（底座 16 + 压板 145 + 两块竖直夹板 11/99）。
  // 这条标签的锚点换过三次，每次都落在「下料工位那套旧件」上：
  //   第 64 轮 工作台_工装19（柱顶板）→ 第 83 轮 工作台_工装11（第一片竖直夹板）
  //   → 第 83 轮末 工作台_工装99（第二片竖直夹板）。
  // 第 81 轮把 16 / 145 / 11 随下料机械手整组摘掉，第 85 轮用户又指出最后一片 99
  // 也是悬空的多余件、要求删除 —— 于是这台机构在场景里已经一件不剩，标签无件可指。
  // 保留一条指向空处的标签只会误导，故整条撤销（标签数 38 → 37）。
  // 若日后这个工位补上夹紧机构，在这里加回 { text: '紧式夹爪', tag: 'CLAMP', node: '…' } 即可。
  // 下料机械手：第 64 轮起改由 js/unloadarm.js 按实拍 1:1 重建（四槽型材立柱 + 柱脚法兰 +
  // 悬臂 + 立式滑台 + 白指），原 GLB 那组柱子/垫板已在 DROP_PARTS 里整组删除。
  // 它是程序化件、没有 GLB 节点名，所以标签在下面 buildUnloadArm 之后用 addPartLabel 挂。
  // 芯片台：四根立柱撑起的一块托板（596×740×716，顶板 y 2.39），板面 2×3 六个方坑
  // （坑底 工装75/76/77 等 88×7×88 薄片，坑边 L 挡块 工装88/96/98）。
  // 锚点取顶板上表面中心 → 标签悬在台面上方。
  { text: '芯片台',   tag: 'STAGE', node: '工作台_工装02',      at: [0.5, 1, 0.5] },
  // 盒子台（原「芯片盒台」，第 27 轮按用户叫法改名）：紧挨「芯片台」的一台矮台
  // （596×523×358，顶面 y 2.173），顶面两方盒位凸台（工装142 / 143，各 109×19×109，
  // 间距 190 mm）+ 三个 L 形挡块（工装95/87/94），四根型材腿。
  // 与「芯片台」只隔 0.26 m，两个标签会挨得很近 —— 加 overOwn 让它的首选位置
  // 变成「本体轮廓顶边正上方」，不会被挤到臂外侧去拉长线。
  { text: '盒子台', tag: 'CASSETTE', node: '工作台_工装03',   at: [0.5, 1, 0.5], overOwn: true },
  // HMI 控制台：台面后沿的一台斜面操作台（斜面屏 + 右侧 3 颗旋钮），整件一体
  // （工作台_工装71，167×251×311，顶面 y 0.936），斜面板与旋钮都没有拆分件。
  // 它紧贴台面后沿的框架，远景时很小 —— overOwn 同样必需，否则会被推到臂外侧拉长线。
  { text: 'HMI 控制台', tag: 'HMI', node: '工作台_工装71',    at: [0.5, 1, 0.5], overOwn: true },
  // 末端放置台：台面左侧的一块 362×200 放置平板（板面若干圆形定位凸台，四条腿），
  // 整件一体（工作台_工装01，y 0.692~0.892）。锚点取板面上表面中心。
  { text: '末端放置台', tag: 'PLACE', node: '工作台_工装01',  at: [0.5, 1, 0.5], overOwn: true },
  // 【第 106 轮】原来这里还有「吸盘」「夹爪」两条标签（分别锚在台板腹下 −0.443/0.871 与
  // −0.193/0.959 那两处，at 用 工装01 的相对锚点）。本轮用户要求把末端放置台上的吸盘与夹爪
  // 全部下架，两件连固定盘一起删干净了 —— 锚点已经什么都没有，标签留着只会指一团空气，
  // 所以两条一起摘掉。台面上「末端放置台」那条不受影响。
  // 【第 111 轮】夹爪重新装回来了 —— 装进末端放置台最右侧的空位（GRIP_SEATED，
  // 节点名 末端放置台_夹爪01，顶面 2.1274）。这里补一条标签，锚在该件顶面中心正上方。
  { text: '夹爪', tag: 'GRIPSEAT', node: '末端放置台_夹爪01', at: [0.5, 1, 0.5], overOwn: true },
  // 【第 112 轮】吸盘也装回来了 —— 装进末端放置台中间的空位（CUP_SEATED，
  // 节点名 末端放置台_吸盘01_alu / _rubber，轴线世界 x −0.4423 / z 0.8706，顶面 2.1281）。
  // 标签锚在铝件（吸盘体）顶面中心正上方。
  { text: '吸盘', tag: 'CUPSEAT', node: '末端放置台_吸盘01_alu', at: [0.5, 1, 0.5], overOwn: true },
  // 【第 113 轮】喷胶阀 —— 按用户 4 张实拍 1:1 重建（js/sprayvalve.js 程序化件），
  // 装进末端放置台**最左边的空位**：足板坐坑底、顶面与台面齐平，阀体朝上立起。
  // 它挂在 this.scene 下（不在 root 里），靠 #buildLabels 的 scene 兜底按节点名找到。
  { text: '喷胶阀', tag: 'SPRAY', node: '喷胶阀 · 阀体', at: [0.5, 1, 0.5], overOwn: true },
  // 三色灯：8 件一组（补_三色灯_法兰/底座/立柱/绿/黄/红/顶盖/电缆），
  // 立柱 y 0.694~1.114，灯段 1.112~1.260，顶盖顶面 y 1.270 —— 取顶盖作锚点，
  // 标签就自然落在灯头正上方，不必给这 8 件造虚拟包围盒。
  { text: '三色灯', tag: 'LAMP', node: '补_三色灯_顶盖',   at: [0.5, 1, 0.5] },
  // 成品桥：台面前沿并排三块一模一样的竖立灰板（工装35 / 36 / 37，各 191×387×506，
  // 面朝 ±x、沿 x 等距 245 mm 排列，y 1.650~2.037，板上刻着「成品桥」字样 +
  // 顶部两颗沉孔）。三块各标一条。编号方向以用户实拍为准：**画面左→右 = 3 / 2 / 1**
  // （最左 −x 那块是成品桥 3，最右 +x 那块是成品桥 1），不是按坐标升序。
  // 三者间距只有 245 mm，远景时屏幕间距不足一个标签宽 —— 必须 overOwn，
  // 让每条标签都落在自己那块板的正上方，靠落位算法上下错开，而不是被推去臂外侧拉长线。
  { text: '成品桥 3', tag: 'BR-3', node: '工作台_工装35', at: [0.5, 1, 0.5], overOwn: true },
  { text: '成品桥 2', tag: 'BR-2', node: '工作台_工装36', at: [0.5, 1, 0.5], overOwn: true },
  { text: '成品桥 1', tag: 'BR-1', node: '工作台_工装37', at: [0.5, 1, 0.5], overOwn: true },
  // 气缸：成品桥后方、架在两根横梁之间（工装57 y2.566 / 工装63 y2.008）的三根平行气缸，
  // 缸筒 45×41×432，轴线沿 z（从台前沿指向后框架），沿 x 等距约 245 mm 排列。
  // 每根只有 45 mm 粗、远景屏幕宽度不到一个标签 —— 必须 overOwn，否则会被推到臂外侧拉长线。
  // 编号方向与成品桥一致（以用户实拍为准）：**画面左→右 = 3 / 2 / 1**
  // —— 最左（−x）是气缸 3（工装32），最右（+x）是气缸 1（工装33）。
  { text: '气缸 3', tag: 'CYL-3', node: '工作台_工装32', at: [0.5, 1, 0.5], overOwn: true },
  { text: '气缸 2', tag: 'CYL-2', node: '工作台_工装31', at: [0.5, 1, 0.5], overOwn: true },
  { text: '气缸 1', tag: 'CYL-1', node: '工作台_工装33', at: [0.5, 1, 0.5], overOwn: true },
  // 传送带二：台面后沿那条长槽式输送线（工作台_台面09，1831×387×210，y 1.650~2.037，
  // 沿 x 从 −1.31 到 0.52，两端圆头端盖、两侧挡边），三根气缸的尾部正好挂在它的前挡边上
  // （缸筒 z 1.668~2.10 一直伸到挡边 2.07），所以从台前看是"一排气缸尾座压在长槽上沿"。
  // 它跟「传送带」（台面04，台面右侧那条，带料块）是一条线的前后两段，故按用户叫法命名。
  // overOwn：又是"又长又扁"的盒子，投影顶边在远端，正上方必然落在自身轮廓内。
  { text: '传送带二', tag: 'BELT2', node: '工作台_台面09', at: [0.5, 1, 0.5], overOwn: true },
  // 井升推料台：台面右侧、绿块工件所在的那台小型顶升台
  // （方块本体 工装05 262×310×430 + 四根 24×24×358 导杆 工装130/131/132/133
  //   + 顶板 工装13 24×167×167，杆顶与顶板同高 y 2.481）。
  // 锚点取顶板中心 —— 它是这组最高的一件，标签自然落在整套机构正上方；
  // 顶板只有 167 mm，远景比一个标签窄得多，必须 overOwn，否则会被推到臂外侧拉长线。
  { text: '井升推料台', tag: 'PUSH', node: '工作台_工装13', at: [0.5, 1, 0.5], overOwn: true },
  // 散热器（第 72 轮）：用户指着 工作台_工装10 的特写说「这个部件叫散热器」。
  // 它就是流程四里被气缸水平推出推料槽的那件 —— 88.3×57.3×88.3 的铝挤型材散热器，
  // 翅片沿 z 立起、沿 x 等距排列，落在顶板方孔正下方（静止 bb x 0.8631~0.9514 /
  // y 2.0272~2.0845 / z −0.2095~−0.1212，件心 0.9073/−0.1653）。
  // 【为什么不 overOwn + ignoreParts】顶板（工装13，y 2.4734~2.4925）正中有 90×90 方孔，
  // 孔位与件顶几乎完全对齐（差 2.7 mm），俯视/默认视角都能透过方孔看见件顶 ——
  // 锚点取件顶中心 (at 0.5,1,0.5)，引导线顺着方孔往上就是最短路径，不必豁免遮挡规则。
  // 【为什么 ignoreParts】件在井筒里、四周被方块本体与四根导杆围住，锚点正上方又还在
  // 推料台自己的轮廓里 —— 走常规避让规则（标签不许压部件轮廓、引导线不许穿部件）时
  // 所有候选位都被否掉，标签被甩到台面右下角，引导线拉成 199 px（实测）。
  // 豁免后气泡就贴在圆点正上方 13 px，一眼看清指的是方孔里那件散热器 ——
  // 与「吸盘 / 夹爪 / 校准斜台」同一处理方式。
  // 该件在第 71 轮已从合批里拎出来（#markHeatsink 打 noBatch），
  // 流程四里会被 FLOW_HEAT 托管搬走 —— 标签按 matrixWorld 每帧投影，会跟着件一起走。
  { text: '散热器', tag: 'SINK', node: '工作台_工装10', at: [0.5, 1, 0.5], ignoreParts: true },
  // 加热台：机械臂底座右后侧那台加热工位（工作台_工装72，整件一体 287×287×287，
  // y 1.650~1.937）：下方深色箱体（正面下沿两块小凸块）、箱顶四根短圆柱、
  // 圆柱上架一块方角带凸边的加热平板。锚点取平板顶面中心。
  // 平板 287 mm 见方，远景投影比一个标签窄，必须 overOwn，
  // 否则会被判"压在自身轮廓内"推到臂外侧拉长线。
  { text: '加热台', tag: 'HEAT', node: '工作台_工装72', at: [0.5, 1, 0.5], overOwn: true },
  // 加热台传感器：加热台正前方（z 0.41 → 0.11）那副 **U 形传感器支架**
  // （工作台_工装85，237×477×290，y 1.650~2.13）：两片竖直板隔出一道长槽夹传感器，
  // 下端收成一块带两孔的水平底板，用螺栓压在前面的横梁上。
  // 用户截图就是从支架侧面贴着台面拍的：两根平行扁条 + 中间窄缝 + 底部两孔底板 + 三角过渡。
  // 锚点取支架顶板中心；支架总宽只有 237 mm、正对镜头时更窄，必须 overOwn。
  { text: '加热台传感器', tag: 'SENSOR', node: '工作台_工装85', at: [0.5, 1, 0.5], overOwn: true },
  // 电机：台面左前角外侧、卧置的一台方形法兰电机（工作台_工装07，251×249×532，
  // c(−1.21, 1.77, 2.44)）。轴向水平、方形法兰朝 −z 端，机身圆柱面沿轴向带细散热筋，
  // 端面八角凸台 + 放射状风叶盘 —— 与用户实拍（方形法兰 + 圆筒机身 + 圆端面）一致。
  // 锚点取机身顶面、偏向台面那一端（at z=0.15）：默认视角下这台电机几乎压在画面左缘，
  // 锚点落在远端能让圆点更靠内、引导线最短（实测 240 px，居中锚点是 263 px）。
  { text: '电机', tag: 'MOTOR', node: '工作台_工装07', at: [0.5, 1, 0.15], overOwn: true },
  // 滑桥 1 / 滑桥 2：台面右后侧并排立着的两块长条桥板（533×437×172，竖立、沿 x 伸展，
  // 板底是两道 H 形支脚）。两件几何完全一致，只有 z 位置不同：工装53 在 z −1.157（靠前），
  // 工装54 在 z −1.382（靠后），相距 225 mm。
  // 编号由用户直接指定（第 32 轮截图悬停读数）：**工作台53 = 滑桥1，工作台54 = 滑桥2**，
  // 与之前"成品桥 / 气缸"按画面左→右编号的口径一致。
  // 两板只有 225 mm 间距，远景屏幕间距不足一个标签宽 —— 必须 overOwn，
  // 让两条标签各自落在自己那块板的正上方，靠落位算法上下错开。
  { text: '滑桥1', tag: 'SLIDE-1', node: '工作台_工装53', at: [0.5, 0.32, 0.5], overOwn: true },
  { text: '滑桥2', tag: 'SLIDE-2', node: '工作台_工装54', at: [0.5, 1, 0.5], overOwn: true },
  // 固定台：机械臂底座旁、传送带入料端上方的一块扁平工装板（工作台_工装45，
  // 363×98×697，y 1.959~2.058，c(0.416, 2.009, 0.122)）。用户点名此件叫「固定台」
  // （第 39 轮截图悬停读数 + 本轮再次确认）。板面带方形开孔与缺口，是放盒子的台子。
  // 锚点取板面顶面中心；它紧挨机械臂底座，远景时很小，必须 overOwn 让标签落在自身轮廓正上方。
  { text: '固定台', tag: 'FIXTURE', node: '工作台_工装45', at: [0.5, 1, 0.5], overOwn: true },
  // 盖子台（第 70 轮）：用户指着 工作台_工装45 上那张特写说 ——「这个平面叫盖子台」，
  // 并强调**只指那块平面**，不是整件（整件仍叫「固定台」，上面那条）。
  // 实测（11×11 竖射线 + 40×40 直方图）：这块板 363×98×697，顶面 95% 的面积是同一张平面
  // y=2.0100（即流程放盒子那张承料面），只有四周边沿和中后段一处凸台在 2.0578。
  // 所以锚点直接打到平面上，而不是包围盒顶心（顶心正好落在边沿/凸台上）。
  // 选点：世界 (0.500, 2.005, −0.100)，落在**主板面的中间偏后** ——
  //   · 实测这片的平面高度 2.005/2.010（板面本身有 5 mm 的浅台阶），点确实在平面上；
  //   · 板的中心被那处凸台占着（「固定台」的圆点就在凸台顶 2.0578），
  //     贴中心放点两条标签只差 9~11 px；挪到这片后相距 25 px，
  //     近景下相距 250 px 以上，两条标签分得开；
  //   · 距四周板沿 ≥60 mm，不在倒角（1.993）上。
  // at 由 matrixWorld 逆变换 + 几何包围盒归一化得到。
  // ignoreParts：同上一条，锚点正上方仍在自己轮廓内，否则会被甩到板外拉一条长线。
  { text: '盖子台', tag: 'LID', node: '工作台_工装45', at: [0.7316, 0.4640, 0.1813], ignoreParts: true },
  // 摄像头：一根竖直长立柱（工作台_工装67，549×1456×358，y 1.650~3.106，
  // c(0.961, 2.378, 0.760)），从台面一路立到高处，柱顶附近有白色方块状镜头组件。
  // 用户点名此件叫「摄像头」（本轮截图悬停读数）。锚点取柱顶中心；立柱细长，
  // 远景投影窄，必须 overOwn 让标签落在柱顶正上方、避免被推到外侧拉长线。
  { text: '摄像头', tag: 'CAMERA', node: '工作台_工装67', at: [0.5, 1, 0.5], overOwn: true },
  // 摄像头2：门框横梁上竖挂的小圆柱摄像头（工作台_工装41，68×119×70，y 2.409~2.528，
  // c(0.012, 2.469, 2.178)）。用户点名此件叫「摄像头2」（本轮截图悬停读数）。
  // 锚点取柱顶中心；零件很小（Φ约68mm），远景投影极窄，必须 overOwn 让标签落在自身轮廓正上方。
  { text: '摄像头2', tag: 'CAMERA-2', node: '工作台_工装41', at: [0.5, 1, 0.5], overOwn: true },
  // 校准斜台（第 69 轮）：用户点名 工作台_工装105 这个件叫「校准斜台」。
  // 它就是固定台旁那块**楔形斜块**：一块 240×163×454 的底板，中间竖起三角楔，
  // 斜面沿 +x 抬升（y 1.944 → 2.092），顶端收成一段 2.092 的小平台 ——
  // 是给工件/托盘做角度基准的斜面工装（实拍截图为深灰斜面 + 侧面两枚沉孔）。
  // 该件已并入 BATCH 合批网格（原件 visible=false，几何与世界矩阵仍在），
  // 标签按几何包围盒 + matrixWorld 投影，不受合批影响。
  // 锚点实测（竖射线打在斜面上，再按 matrixWorld 反算到几何包围盒比例）：
  //   斜面中段 世界 (0.450, 2.071, 0.709) → at=[0.5237, 0.7805, 0.4997]
  // 必须 ignoreParts：这块斜台长 454 mm、斜面占比大，锚点正上方仍在自己轮廓里，
  // 常规规则（标签不许压任何部件轮廓、引导线不许穿部件）会把这个位置否掉，
  // 标签被甩到左侧拉一条 277 px 的长线（实测 A/B/E 三种参数都是 277~281 px）。
  // 豁免后气泡就贴在圆点正上方 13 px（引导线 11 px），一眼看清指的是那条斜面 ——
  // 与「吸盘 / 夹爪」两条同一处理方式。
  { text: '校准斜台', tag: 'CALIB', node: '工作台_工装105', at: [0.5237, 0.7805, 0.4997], ignoreParts: true },
];

/**
 * 传送带输送
 * deck  —— 带面本体（输送皮带床体），模型坐标 y −1.870~−1.106，顶面 z 0.850
 * chips —— 带面上的料块（深灰件），这里作为“输送中的芯片”循环搬运
 *          【第 53 轮】用户点名要求删除带面上这块「小物块」→ 见 #dropBeltChips()：
 *          原件从场景移除、不再复制，带面保持空载；本表保留是为了描述来源部件
 *          （盒子台那只盒子仍克隆它们的外形，流程里的「取盒」盒子沿用它们的材质）。
 * 方向：模型 y 递减（从入料端 → 末端滑槽），换算到 three.js 局部位是 z 递增。
 */
const BELT = {
  deck: '工作台_台面04',
  chips: ['工作台_工装149', '工作台_工装140'],
  zStart: 1.125,        // 入料端（局部 z，= −模型 y）
  zEnd: 1.855,          // 出料端（末端滑槽处）
  speed: 0.10,          // m/s
  count: 4,             // 带面上同时存在的料块数
};

/**
 * 需要从场景里摘掉的部件（第 47 轮）
 * 工件_绿块 —— 井升推料台（工装05 + 四根导杆 + 顶板13）左前方那块 76 mm 见方的
 * 绿色方块（世界中心 ≈ (0.90, 2.05, −0.10)，材质 `工件_绿` #1a8557）。用户实拍
 * 指出它压在传送带/推料台边上，像多出来的异物，要求删除。
 *
 * 它是源模型自带的装饰性「工件」，与流程无关：
 *   · 夹取对象是 FlowAction 里程序化生成的盒子，不是它；
 *   · 带面循环输送的料块是 工装149 / 工装140（深灰件，见 BELT.chips）；
 *   · 没有任何标签 / 工序 / 遥测引用它（只有旧 QA 探针脚本里列过名字）。
 * 所以在合批前直接从场景图移除，并从 this.meshes 里剔除 —— 部件树、拾取、
 * 悬浮提示、标签都不会再出现它。
 */
/* 第 64 轮：整组删掉原 GLB 的「下料机械手」旧件，由 js/unloadarm.js 按实拍 1:1 重建。
 * 原旧件是：导轨上的垫板 164 → 146 → 136 → 100 → 方柱 工装34（1.9103~2.4352）→
 * 柱顶板 144/39/19。它们只是「柱子 + 平板」，与实拍的四槽型材立柱 + 柱脚法兰差得远，
 * 用户要求删掉这组、在原位重建一台 1:1 的下料机械手。
 * 保留 工装43（台面上那根 420 mm 导轨）—— 新模型的底板就压在它顶面 (y=1.6979) 上。 */
const DROP_PARTS = [
  '工件_绿块',
  '工作台_工装164', '工作台_工装146', '工作台_工装136', '工作台_工装100',
  '工作台_工装34', '工作台_工装144', '工作台_工装39', '工作台_工装19',
  /* 第 81 轮：原 GLB 在下料工位还有一套「窄滑板 工装11 + 轨块 工装145 + 旧爪指 工装16」
   * 的占位件（工装16 就是那对深灰 L 形爪，实测 179×111×231）。
   * 新模型已经按这三件的实测位置把滑台与夹爪重建出来，原件必须摘掉，
   * 否则两套爪指会互相穿插 —— 而且它们是合批网格的一部分，只能在合批前移除。 */
  '工作台_工装11', '工作台_工装145', '工作台_工装16',
  /* 第 85 轮：工装99 是一块 25.4 × 238.6 × 129.1 的竖直深灰板（世界
   * x 1256.9~1282.3 / y 2293.2~2531.8 / z 2119.4~2248.5），与 工装11 并排成对。
   * 它是那台「紧式夹爪」立式夹紧机构的第二片竖直夹板，而机构的底座 16、压板 145
   * 与第一片夹板 11 已在第 81 轮随下料机械手整组摘掉 —— 于是它成了场景里唯一
   * 一块悬空的板：底面 y2293 距台面02 顶面（y1650）有 643 mm 空档，
   * 45 mm 邻域内没有任何独立件，最近的实体是新下料机械手的立式滑台（x 1127~1181，
   * 侧向还差 76 mm）。用户指出它多余且无任何连接，故整件删除。 */
  '工作台_工装99',
  /* 第 130 轮：用户贴了两张特写截图，要求把台面上那两套「阀岛工装」整套删掉。
   * 两套是同一族东西：底座 + 一排竖直阀块（每块顶上带一个圆柱形线圈）+ 端头带孔的安装块。
   *
   *   A 组（4 阀）：底座 工装15（57×22×95，中心 0.744 / 1.676 / 2.567）
   *                + 阀块 工装22 / 24 / 25 / 27（各 100×55×18，x 0.796，
   *                  z 2.499 / 2.545 / 2.590 / 2.635，等距 45 mm）
   *                台面右前角、导轨 工装43 的里侧。
   *   B 组（6 阀）：底座 工装09（57×22×190，中心 −1.082 / 1.676 / −1.865）
   *                + 阀块 工装21 / 23 / 26 / 28 / 29 / 30（各 100×55×18，x −1.134，
   *                  z −1.955 ~ −1.683，前 4 块一排、后 2 块抬高一阶）
   *                台面左后角。
   *
   * 只删这两套本体：导轨 工装43、台面 台面01/02、以及旁边的下料机械手与信号灯都不动。
   * 已确认 js/ 与 tools/ 里没有任何代码、标签或流程引用这 12 个件名。 */
  '工作台_工装15', '工作台_工装22', '工作台_工装24', '工作台_工装25', '工作台_工装27',
  '工作台_工装09', '工作台_工装21', '工作台_工装23', '工作台_工装26', '工作台_工装28',
  '工作台_工装29', '工作台_工装30',
];

/* 第 183 轮：线上资源统一走 jsDelivr（fastly 节点）—— GitHub Pages 跨境带宽实测 ~10 KB/s，
 * jsDelivr 同文件 0.7–1.8 MB/s。本地 serve.js 会把该前缀改回 './'（离线可用，见 serve.js localize）。 */
const CDN = 'https://fastly.jsdelivr.net/gh/xinxiao1011/xinxiao1011.github.io@main/';

export class TwinViewer {
  constructor(stageEl, opts = {}) {
    this.stage = stageEl;
    this.opts = opts;           // { unloadArmAsset } —— 预载好的 STL 资产（第 84 轮）
    this.meshes = [];
    this.selected = null;
    this.wireMode = false;
    this.ready = false;
    this.labelsVisible = true;
    this.labels = null;
    this.onSelect = null;       // (mesh|null) => void
    this.onFps = null;          // (fps) => void
    this.flowAction = null;     // 统一流程动作（吸取夹爪→夹盒→传送带识别→固定台）
    this.activeOrder = 'order-1';   // 【第 139 轮】HMI 屏幕上正在执行的任务指令
    // 第 99 轮：手臂外形改成用户提供的 STL（tools/arm_from_stl.js 预烘的 GLB）
    this.armUrl = CDN + 'models/abb_arm.glb';
    this.armScene = null;
    // 第 101 轮：末端放置台腹下的吸盘换成用户提供的 STL（tools/cup_from_stl.js 预烘的 GLB）
    /* 【第 106 轮】用户要求把末端放置台上的**全部吸盘与夹爪**下架 —— 既包括第 101 / 102 轮
     * 按 STL 新加的那两件，也包括模型自带、之前只挖了一部分没清干净的旧件，一件不留。
     *
     * 做法：两路 GLB 直接置空（不请求、不建件），并给 FlowAction 一个 toolsRemoved 记号 ——
     * 它看到这个记号就不生成 FLOW_VAC / FLOW_TOOL 的几何，只留一个**空 group** 占住原来的
     * 坐标口径。之所以还要留空 group：流程二/五/七 的 IK 要 vacPoint()（吸嘴面的世界坐标）、
     * 流程一/六/八 要 gripPoint()（爪口中心），这两个点由 group 的世界位置 + 爪指包围盒给出；
     * 空 group 没有子网格 = 屏幕上什么都不出现，但取放动作的轨迹一个数都不用改。 */
    this.toolsRemoved = true;
    this.cupUrl = null;
    this.cupScene = null;
    this.gripUrl = null;
    this.gripScene = null;
    // 第 109 轮：末端放置台换成用户新导出的「末端放置台平面.STL」（tools/plane_from_stl.js 预烘）。
    // 与第 105 轮那版的关系：x/z 尺寸与摆位一模一样（362.26 × 180 mm，台面顶 2.1202），
    // 只是台面是平的 —— 原来那些穴位、安装座、坑全没了，所以台上配件一件都留不住。
    this.placeTableUrl = CDN + 'models/place_plane.glb';
    this.placeTableScene = null;
    // 第 111 轮：夹爪装进末端放置台最右边的空位（用户给 D:/WorkBuddy/芯片/夹爪.STL）。
    // 由 tools/grip_seat_from_stl.js 预烘，平移量在烘制阶段就烘进顶点（TX 283.5 / TY 0 / TZ 0），
    // 运行时只管把它整体挂到 scene 上 —— 与骨架无关，不参与流程动画。
    this.gripSeatUrl = CDN + 'models/grip_seated.glb';
    this.gripSeatScene = null;
    // 第 112 轮：吸盘装进末端放置台中间的空位（用户给 D:/WorkBuddy/芯片/吸盘.stl）。
    // 由 tools/cup_seat_from_stl.js 预烘，平移量同样烘进顶点（TX 184.15 / TY 0.3 / TZ 0），
    // 两份材质（橡胶吸嘴 / 铝件）沿用第 105 轮 cup.glb 的分色口径。
    this.cupSeatUrl = CDN + 'models/cup_seated.glb';
    this.cupSeatScene = null;
    // 第 109 轮：用户要求把「装在末端放置台上的所有部件」一起删掉。点胶阀是台上最显眼的一件
    // （竖插在工装06 的 Φ23 座孔里），这里直接不建 —— 置 true 可原样恢复（座孔 工装06 已随
    // 台体撤掉，恢复时要连它一起加回来）。
    this.KEEP_VALVE = false;

    // 第 113 轮：喷胶阀（按用户 4 张实拍 1:1 重建，js/sprayvalve.js）
    // 装配在末端放置台**最左边的空位**：足板坐进坑底、阀体朝上，出胶嘴从坑位中央的槽孔往下穿。
    // 与夹爪 / 吸盘同一套「从上方放进坑里」的方式，不挂在台板下面。
    this.SPRAY_VALVE = true;
    this.sprayValve = null;
  }

  /* ---------- 初始化渲染环境 ---------- */
  init() {
    window.__THREE = THREE;          // 供离线取证脚本（tools/qa）使用
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x0b1220, 34, 96);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 600);
    this.camera.position.set(6, 5, 8);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.stage.appendChild(this.renderer.domElement);

    // 环境光照贴图（让原有材质颜色有正确的反射/高光）
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.maxPolarAngle = Math.PI * 0.53;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 60;
    this.controls.target.set(0, 1, 0);

    this.#addLights();
    this.#addGround();
    this.#bindPicking();
    this.#bindHover();
    this.#bindResize();
    this.#createLabelLayer();
    /* 【第 141 轮】视觉识别投影面板：3D 视口右上角，扫描那几段把摄像头实时画面投出来 */
    this.visionPanel = new VisionPanel(this);
    window.__vision = this.visionPanel;
    this.#startLoop();
  }

  /* ---------- 标注图层 ---------- */
  #createLabelLayer() {
    const layer = document.createElement('div');
    layer.className = 'lb-layer';
    layer.style.transition = 'opacity .28s ease';
    this.stage.appendChild(layer);
    this.labelLayer = layer;
  }

  /* ---------- 悬停显示零件名（便于核对零件） ---------- */
  #bindHover() {
    const el = this.renderer.domElement;
    const tip = document.createElement('div');
    tip.style.cssText = 'position:fixed;z-index:60;display:none;padding:4px 8px;border-radius:5px;' +
      'background:rgba(4,16,30,.94);border:1px solid rgba(56,189,248,.75);color:#dff4ff;' +
      'font:600 13px/1.25 "HarmonyOS Sans SC",system-ui,sans-serif;pointer-events:none;' +
      'white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.45)';
    document.body.appendChild(tip);
    this.hoverTip = tip;

    let raf = 0, px = 0, py = 0, lastName = null;
    const paint = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
      this.raycaster = this.raycaster || new THREE.Raycaster();
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = this.raycaster.intersectObjects(this.meshes, false)[0];
      if (!hit) { tip.style.display = 'none'; lastName = null; el.style.cursor = ''; return; }
      // 面板上的实体按钮不并入「HMI 控制台」，要显示自己的名字（启动 / 暂停 / 急停复位 / 自动-手动）
      const isBtn = !!(hit.object.userData && hit.object.userData.hmiBtn);
      const isHmi = !isBtn && this.#isHmi(hit.object);
      /* 【第 139 轮】屏幕上压着「订单一」卡片时，光标变手型、提示点击执行 */
      const orderId = (hit.uv && this._hmiBuilt) ? this._hmiBuilt.hitTest(hit.uv.x, hit.uv.y) : null;
      const nm = orderId ? '订单一 · 点击执行'
        : isHmi ? 'HMI 控制台'
        : (hit.object.userData.cn || hit.object.name || '(未命名)');
      el.style.cursor = (isHmi || orderId) ? 'pointer' : '';
      if (nm !== lastName) { tip.textContent = nm; lastName = nm; }
      tip.style.display = 'block';
      tip.style.left = Math.min(px + 16, window.innerWidth - tip.offsetWidth - 8) + 'px';
      tip.style.top = (py + 18) + 'px';
    };
    el.addEventListener('pointermove', e => {
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(paint);
    });
    el.addEventListener('pointerleave', () => { tip.style.display = 'none'; lastName = null; el.style.cursor = ''; });
  }

  #addLights() {
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(9, 13, 7);
    key.castShadow = true;
    // 第 99 轮：手臂换成 STL 实体后（大块平面 + 平滑法线）在 1024 阴影贴图下满身斜纹自阴影，
    // 提到 2048 并给一点 normalBias（1 cm）后才干净；其它部件观感不变。
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 60;
    const s = 14;
    key.shadow.camera.left = -s; key.shadow.camera.right = s;
    key.shadow.camera.top = s; key.shadow.camera.bottom = -s;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.01;
    this.scene.add(key);

    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85));

    const fill = new THREE.DirectionalLight(0x38bdf8, 0.55);
    fill.position.set(-9, 7, -8);
    this.scene.add(fill);

    /* 【第 148 轮】展厅暖光补光。
     * 大堂那 30 块灯膜（js/kaixuan.js）只是自发光片、不产生照明，所以柜体背光面
     * （−x / −z）只剩半球光的冷蓝，白漆门板会被看成蓝灰板 —— 实拍三张里柜子是
     * 室内暖白荧光下拍的。这里补两盏**不投影、有衰减**的暖点光，位置贴着中庭两侧
     * 的灯位（离设备 5~6 m、高 4.2 m），只做「环境反射」这一件事：
     *   · castShadow=false —— 不新增阴影，设备原有的受光/投影关系不变；
     *   · 强度低、距离衰减到 20 m —— 街景那一侧几乎感受不到。
     * 亮度是拿柜门白板（0xf0ece4）在 −x 面的实测像素调的：#7f93a5 → #cfcbc3。 */
    const lobbyFill = new THREE.DirectionalLight(0xffdfb8, 0.70);
    lobbyFill.position.set(-6, 5.5, -8.5);
    lobbyFill.castShadow = false;          // 只补亮背光面，不加第二套阴影
    this.scene.add(lobbyFill);
  }

  #addGround() {
    this.grid = new THREE.GridHelper(44, 44, 0x1e4a6e, 0x13263c);
    this.grid.position.y = -0.012;
    this.scene.add(this.grid);

    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShadowMaterial({ opacity: 0.38 })
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.receiveShadow = true;
    this.scene.add(shadowCatcher);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.1, 4.24, 72),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.006;
    this.ring = ring;
    this.scene.add(ring);
  }

  #bindResize() {
    const fit = () => {
      const w = this.stage.clientWidth || 1;
      const h = this.stage.clientHeight || 1;
      /* 第 152 轮：尺寸没变就直接返回 —— 侧栏抽屉动画期间 ResizeObserver 每帧都会响，
       * 不加这道判断会白白重算一次 camera.aspect + 重建一次 drawing buffer。 */
      if (w === this._fitW && h === this._fitH) return;
      this._fitW = w; this._fitH = h;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      /* 第 129 轮：还没被用户手动调过视角时，窗口一变就按新画幅重新取景，
       * 保证「工作台全身」在任何窗口比例下都装得下；用户一旦拖动过，就再也不动它。
       * 第 152 轮：改成按**上一次的取景档位**重算（`_ovMid`）——
       * 以前这里固定调 overviewView() 无参 = 238 m 总览，侧栏一收放（视口变宽）
       * 镜头就会被拽到 238 m 外，用户刚从设备特写切过去会莫名「被拉远」。 */
      if (this._autoFrame && this.root) {
        if (this.viewMode === 'city') this.overviewView(this._ovMid); else this.resetView();
      }
      /* 第 152 轮：setSize 会重建 drawing buffer（内容被清空），而 ResizeObserver
       * 的回调发生在这一帧的 rAF 渲染**之后** —— 不补画的话，上屏的就是一张空画布，
       * 抽屉动画期间能看到 2~3 帧整块 3D 变空。这里立刻按新尺寸再画一帧补上。 */
      this.#paintNow();
    };
    this._fit = fit;
    window.addEventListener('resize', fit);
    if (window.ResizeObserver) new ResizeObserver(fit).observe(this.stage);
    fit();
  }

  /** 立即重绘一帧（含画中画）。只在 resize / 尺寸突变这种「上一帧已经过期」的场合调用。 */
  #paintNow() {
    if (!this.root || !this.renderer) return;
    this.renderer.render(this.scene, this.camera);
    if (this.visionPanel) this.visionPanel.render(this.renderer);
  }

  #bindPicking() {
    const el = this.renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
      down = null;
      if (moved > 6) return;                     // 拖拽旋转不算点击
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1
      );
      this.raycaster = this.raycaster || new THREE.Raycaster();
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = this.raycaster.intersectObjects(this.meshes, false)[0];
      // HMI 斜面控制面板按钮：点击触发对应流程动作
      if (hit && hit.object.userData && hit.object.userData.hmiBtn) {
        this.#triggerHmiBtn(hit.object.userData.hmiBtn);
        return;
      }
      /* 【第 139 轮】HMI 屏幕：只有点中「订单一」卡片才下发订单并启动流程。
       * 射线命中会给 uv（原点在屏幕左下），交给屏幕自己做像素级矩形判定，
       * 保证「看到的那张卡片」就是「能点的那块区域」。 */
      if (hit && hit.object.userData && hit.object.userData.hmiScreen) {
        const uv = hit.uv;
        const id = (uv && this._hmiBuilt) ? this._hmiBuilt.hitTest(uv.x, uv.y) : null;
        if (id) this.#runOrder(id);
        else this.#showActionToast('屏幕上只有一条任务指令：点「<b>订单一</b>」卡片即下发并启动十段流程', true);
        return;
      }
      hit ? this.select(hit.object) : this.clearSelection();
    });
  }

  #isHmi(obj) {
    // 沿父链上溯：点中面板 / 黑框 / 屏幕 / 按钮都算在 HMI 控制台上（只用于悬停提示与光标）
    let o = obj;
    while (o) {
      if (o.name === '工作台_工装71' || o.name === 'HMI' || o.name === 'HMI_PANEL') return true;
      o = o.parent;
    }
    return false;
  }

  /* ---------- 【第 139 轮】点屏幕上的「订单一」= 下发订单并启动十段全流程 ---------- */
  #runOrder(orderId) {
    const fa = this.flowAction;
    if (!fa) return;
    const list = (this._hmiBuilt && this._hmiBuilt.orders) || [];
    const order = list.find(o => o.id === orderId) || { id: orderId, name: '订单一' };

    if (fa.active && !fa.paused) {
      const st = fa.state();
      this.#showActionToast(`<b>${order.name}</b> 正在执行 · ${st.stageName} 第 ${st.seg + 1}/${st.total} 段`, true);
      return;
    }
    this.activeOrder = order.id;
    window.__telemetry && window.__telemetry.log('info',
      `订单下发：${order.name}（${order.id}）→ 十段全流程，标准节拍 10:00，机器人随即开始执行`);
    this.#triggerHmiBtn('start');
  }

  /* ---------- HMI 斜面控制面板：按钮触发统一流程 ---------- */
  #triggerHmiBtn(action) {
    if (!this.flowAction) return;
    const fa = this.flowAction;
    if (action === 'start') {
      const resuming = fa.paused;             // 暂停中再按 = 继续，不重头开始
      const started = fa.trigger();
      if (started) {
        this.clearSelection();
        if (resuming) {
          const st = fa.state();
          this.#showActionToast(`<b>继续运行</b> · 从暂停处接着执行（${st.stageName} 第 ${st.seg + 1}/${st.total} 段）`, true);
          window.__telemetry && window.__telemetry.log('info',
            `流程继续：从 ${st.stageName} 第 ${st.seg + 1}/${st.total} 段接着执行（暂停期间未复位）`);
        } else {
          this.#showActionToast('已下发订单「<b>订单一</b>」：<b>流程一</b> 夹爪取盒 → 固定台；<b>流程二</b> 吸盘取盖 → 取芯片 → 盖子台；<b>流程三</b> 点胶阀 → 芯片涂胶；<b>流程四</b> 气缸水平推出散热器 → 传送带识别 → 斜面校准 → 贴到涂胶芯片；<b>流程五</b> 换吸盘 → 压紧散热器与芯片 → 吸盘归位；<b>流程六</b> 换夹爪 → 夹走散热器（芯片随件）→ 加热台 25 秒 → 台面01 等 10 秒 → 放进空盒；<b>流程七</b> 换吸盘 → 取盖子台盒盖 → 扣到固定台的盒子上 → 吸盘归位；<b>流程八</b> 换夹爪 → 夹住固定台上已盖盖的盒子 → 搬上传送带 → 夹爪归位；<b>流程九</b> 传送带送盒 → 撞碰撞块停位 → 下料机械手右转 90° 夹取 → 左转 90° 放上传送带二；<b>流程十</b> 传送带二送盒 → 摄像头2 识别 → 气缸1 推入成品桥1 → 顺斜槽滑到最末端', true);
          this.#updateHmiPanel('运行中', 'start');
        }
        if (this.hoverTip) this.hoverTip.style.display = 'none';
      }
    } else if (action === 'stop') {
      // 暂停：所有部件停在当前动作帧，不复位、不回位
      if (fa.stop()) {
        const st = fa.state();
        this.#showActionToast(`<b>流程已暂停</b> · 各部件停在当前位置（${st.stageName} 第 ${st.seg + 1}/${st.total} 段），点「启动」可从此处继续`, true);
        this.#updateHmiPanel('已暂停', 'stop');
        window.__telemetry && window.__telemetry.log('warn',
          `流程暂停：${st.stageName} 第 ${st.seg + 1}/${st.total} 段原地冻结（未复位），可按「启动」继续`);
      }
    } else if (action === 'reset') {
      fa.reset();
      this.#showActionToast('流程已复位', true);
      this.#updateHmiPanel('待机', 'reset');
    } else if (action === 'auto') {
      // 实体面板上的黑色转换开关：自动 / 手动。孪生体里没有真正的「手动」分支，
      // 这里只切换模式标识并给出提示，不改流程行为。
      this._hmiAuto = !this._hmiAuto;
      const mode = this._hmiAuto ? '自动' : '手动';
      this.#showActionToast(`HMI 转换开关 → <b>${mode}</b> 模式` +
        (this._hmiAuto ? '（流程按脚本自动执行）' : '（手动模式下流程仍由「启动」触发，单步操作暂未开放）'), true);
      window.__telemetry && window.__telemetry.log('info', `HMI 转换开关切到「${mode}」模式`);
    }
  }

  /* ---------- 构建 HMI 斜面控制面板（第 100 轮：按实体照片 1:1 重建） ----------
   * 面板仍贴在 HMI 控制台（工作台_工装71）的正面大斜面上：
   *   斜面法线 (0.831, 0.556, 0)，中心 (1.168, 2.056, -2.029)，铺满 0.742 × 0.443。
   *
   * 用户第 100 轮要求：把这块面板按实体 HMI 照片 1:1 重做，所有部件以照片为准。
   * 做法：
   *   1) 对实体照片做透视校正（屏幕四角最小面积矩形 → 单应矩阵 → 整幅重采样），
   *      在正视图上量出全部比例，写进 js/hmipanel.js 的 HMI_SPEC；
   *   2) 控制台本体由灰改白（实体是白色机箱）—— 材质是 143 个 mesh 共用的
   *      「新_深灰件」，所以必须 clone 一份再改，否则整站变白；
   *   3) 摘掉原模型右侧那 3 颗凸起的旧旋钮（沿面板法线 d>4mm 且落在面板 2D 范围内的
   *      三角面删掉），否则会被新的白色面板顶出来；
   *   4) 新建「白色面板 + 黑色 HMI 本体 + 屏幕 + 右侧 4 颗实体元件」。
   *
   * 实体照片上是四颗元件：急停蘑菇头（红帽/黄底圈/白色复位箭头）、黑色转换开关
   * （镀铬圈）、绿色按钮、红色按钮。原来屏幕里画的那 3 个虚拟按钮取消，功能改由
   * 实体按钮承担：绿→启动、红→暂停、急停→复位、旋钮→自动/手动。
   * 屏幕只做状态显示（跟实机一致），点击屏幕/面板仍等同「启动」，沿用原来的引导文案。
   */
  #buildHmiPanel() {
    const built = createHmiConsole({ THREE, faceW: 0.742, faceH: 0.443 });
    const g = built.group;

    // 贴到正面大斜面：正交基对齐，面板底边水平、内容正立
    g.position.set(1.168, 2.056, -2.029);
    const xAxis = new THREE.Vector3(0, 0, -1);            // 局部 +X = 视觉右（世界 -z）
    const yAxis = new THREE.Vector3(-0.5562, 0.8310, 0);  // 局部 +Y = 斜面视觉上方
    const zAxis = new THREE.Vector3(0.8310, 0.5562, 0);   // 局部 +Z = 斜面法线
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
    this.scene.add(g);
    g.updateMatrixWorld(true);

    // 控制台本体：改白 + 切除旧旋钮（要在面板坐标系建好之后，才能算法线方向的距离）
    this.#dressHmiConsole(g);

    this.hmiPanel = g;
    this._hmiBuilt = built;
    this._hmiCv = built.canvas;
    this._hmiCtx = built.ctx;
    this._hmiScreen = built.screen;
    this._hmiBtns = built.buttons;
    for (const m of built.meshes) this.meshes.push(m);
    this.#updateHmiPanel('待机', 'reset');
  }

  /* ---------- 控制台本体：由灰改白，并摘掉右侧 3 颗旧旋钮 ----------
   * 旧旋钮是 工作台_工装71 几何的一部分（整件一个 mesh），凸出斜面 4mm 以上。
   * 新的白色面板只有 16mm 厚，盖不住它们，会从面板里戳出来，所以必须从几何上删掉。
   * 删除判据：三角面重心在面板局部系里 z>4mm，且在面板 2D 范围（|x|<0.40, |y|<0.26）内。
   * 实测这一步删掉 626 / 1042 个三角面，正面本体完好（被面板完全盖住，看不到缺口）。
   */
  #dressHmiConsole(panelGroup) {
    const host = this.root.getObjectByName('工作台_工装71');
    if (!host || host.userData.hmiDressed) return;
    host.userData.hmiDressed = true;

    // 材质独立：原来是 143 个 mesh 共用的「新_深灰件」，直接改会把整站刷白
    const mat = host.material.clone();
    mat.name = 'HMI_白壳';
    if (mat.color) mat.color.setHex(0xe9e8e4);
    if ('roughness' in mat) mat.roughness = 0.62;
    if ('metalness' in mat) mat.metalness = 0.04;
    host.material = mat;

    const geo = host.geometry;
    if (!geo || !geo.attributes.position) return;
    const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
    const idx = geo.index;
    const nTri = idx ? idx.count / 3 : pos.count / 3;
    const inv = new THREE.Matrix4().copy(panelGroup.matrixWorld).invert();
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), g = new THREE.Vector3();

    const kept = [];
    let cut = 0;
    for (let t = 0; t < nTri; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
      g.copy(A).add(B).add(C).multiplyScalar(1 / 3).applyMatrix4(host.matrixWorld).applyMatrix4(inv);
      const inFace = Math.abs(g.x) < 0.40 && Math.abs(g.y) < 0.26;
      if (inFace && g.z > 0.004) { cut++; continue; }   // 旧旋钮 / 凸起条带
      kept.push(i0, i1, i2);
    }
    if (!cut) return;

    const np = new Float32Array(kept.length * 3);
    const nn = nrm ? new Float32Array(kept.length * 3) : null;
    const nu = uv ? new Float32Array(kept.length * 2) : null;
    for (let i = 0; i < kept.length; i++) {
      const v = kept[i];
      np[i * 3] = pos.getX(v); np[i * 3 + 1] = pos.getY(v); np[i * 3 + 2] = pos.getZ(v);
      if (nn) { nn[i * 3] = nrm.getX(v); nn[i * 3 + 1] = nrm.getY(v); nn[i * 3 + 2] = nrm.getZ(v); }
      if (nu) { nu[i * 2] = uv.getX(v); nu[i * 2 + 1] = uv.getY(v); }
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(np, 3));
    if (nn) ng.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    if (nu) ng.setAttribute('uv', new THREE.BufferAttribute(nu, 2));
    ng.computeBoundingBox(); ng.computeBoundingSphere();
    host.geometry = ng;
    console.info('[Twin] HMI 控制台改白：切除旧旋钮三角面', cut, '个，剩余', kept.length / 3);
  }

  /* ---------- 刷新面板状态屏（屏幕常亮，内容与实机一样只做显示） ---------- */
  #updateHmiPanel(text, state = 'reset') {
    if (this._hmiBuilt) { this._hmiBuilt.setStatus(text, state); return; }
  }

  #bindFlowAction() {
    if (!this.flowAction) return;
    // 阶段提示条
    const toast = document.createElement('div');
    toast.className = 'action-toast';
    toast.style.display = 'none';
    this.stage.appendChild(toast);
    this.actionToast = toast;
    let hideTimer = null;

    this.flowAction.onStart = () => {
      this.#showActionToast('流程启动：法兰盘接近末端放置台', true);
      window.__telemetry && window.__telemetry.log('info', '统一流程启动：流程一（夹爪取盒→固定台）');
    };
    this.flowAction.onPhase = (label, idx, total) => {
      const fa = this.flowAction;
      const sn = ['流程一', '流程二', '流程三', '流程四', '流程五', '流程六', '流程七', '流程八', '流程九', '流程十'][fa.stage] || '';
      this.#showActionToast(`<b>${sn} · ${idx + 1}/${total}</b> ${label}`, true);
      if (this._hmiBuilt) this._hmiBuilt.setPhase(sn, `${idx + 1}/${total}`, label);
    };
    /* 第 124 轮：转身相位（启动先右转 / 收尾左转回待机）单独播报，段号不动 */
    this.flowAction.onTurn = (label) => {
      this.#showActionToast(`<b>${label}</b>`, true);
      if (this._hmiBuilt) this._hmiBuilt.setPhase('', '', label);
      window.__telemetry && window.__telemetry.log('info', label);
    };
    this.flowAction.onStageChange = (stage) => {
      if (stage === 1) {
        this.#showActionToast('<b>流程一完成</b> · 直接进入流程二：吸盘取盖 → 取芯片 → 盖子台', true);
        window.__telemetry && window.__telemetry.log('info', '流程一完成，无缝衔接流程二（吸取盒盖/芯片）');
      } else if (stage === 2) {
        this.#showActionToast('<b>流程二完成</b> · 直接进入流程三：点胶阀取阀 → 芯片涂胶 → 放回', true);
        window.__telemetry && window.__telemetry.log('info', '流程二完成，无缝衔接流程三（回吸式点胶阀涂胶）');
      } else if (stage === 3) {
        this.#showActionToast('<b>流程三完成</b> · 直接进入流程四：气缸向左推出散热器 → 传送带 → 校准 → 贴装', true);
        window.__telemetry && window.__telemetry.log('info', '流程三完成，无缝衔接流程四（取散热器→校准→贴装到涂胶芯片）');
      } else if (stage === 4) {
        this.#showActionToast('<b>流程四完成</b> · 直接进入流程五：换吸盘 → 压紧散热器与芯片 → 归位', true);
        window.__telemetry && window.__telemetry.log('info', '流程四完成，无缝衔接流程五（吸盘压紧散热器与芯片）');
      } else if (stage === 5) {
        this.#showActionToast('<b>流程五完成</b> · 直接进入流程六：夹爪夹走散热器（芯片随件）→ 加热台 25 秒 → 台面01 等 10 秒 → 放进空盒', true);
        window.__telemetry && window.__telemetry.log('info', '流程五完成，无缝衔接流程六（散热器加热→静置→入盒）');
      } else if (stage === 6) {
        this.#showActionToast('<b>流程六完成</b> · 直接进入流程七：换吸盘 → 取盖子台盒盖 → 扣到固定台的盒子上 → 吸盘归位', true);
        window.__telemetry && window.__telemetry.log('info', '流程六完成，无缝衔接流程七（吸盘取盖→扣盖到固定台盒子）');
      } else if (stage === 7) {
        this.#showActionToast('<b>流程七完成</b> · 直接进入流程八：换夹爪 → 夹住固定台上已盖盖的盒子 → 搬上传送带 → 夹爪归位', true);
        window.__telemetry && window.__telemetry.log('info', '流程七完成，无缝衔接流程八（夹爪搬盒上传送带）');
      } else if (stage === 8) {
        this.#showActionToast('<b>流程八完成</b> · 直接进入流程九：传送带送盒 → 撞碰撞块停机 → 下料机械手右转 90° 夹取 → 左转 90° 放到传送带二', true);
        window.__telemetry && window.__telemetry.log('info', '流程八完成，无缝衔接流程九（传送带送盒→下料机械手夹取→放上传送带二）');
      } else if (stage === 9) {
        this.#showActionToast('<b>流程九完成</b> · 直接进入流程十：传送带二送盒 → 摄像头2 识别 → 气缸1 推入成品桥1 → 顺斜槽滑到最末端', true);
        window.__telemetry && window.__telemetry.log('info', '流程九完成，无缝衔接流程十（摄像头2识别→气缸1推入成品桥1）');
      }
    };
    this.flowAction.onToolPicked = () => {
      window.__telemetry && window.__telemetry.log('info', '夹爪部件吸取完成，已安装到法兰盘');
    };
    this.flowAction.onToolReturned = () => {
      window.__telemetry && window.__telemetry.log('info', '夹爪部件已放回末端放置台');
    };
    this.flowAction.onVacPicked = () => {
      window.__telemetry && window.__telemetry.log('info', '吸盘部件吸取完成，已安装到法兰盘');
    };
    this.flowAction.onLidSeated = () => {
      window.__telemetry && window.__telemetry.log('info', '盒盖已放到盖子台中间格');
    };
    this.flowAction.onChipSeated = () => {
      window.__telemetry && window.__telemetry.log('info', '芯片已放到盖子台最左格');
    };
    this.flowAction.onValvePicked = () => {
      window.__telemetry && window.__telemetry.log('info', '回吸式点胶阀吸取完成：法兰盘已压住阀顶，整支阀随腕部抬离座孔');
    };
    this.flowAction.onValveReturned = () => {
      window.__telemetry && window.__telemetry.log('info', '点胶阀已插回末端放置台座孔，涂胶完成');
    };
    this.flowAction.onHeatPicked = () => {
      window.__telemetry && window.__telemetry.log('info', '推料气缸伸出：散热器（工装10）被水平推出推料槽，落上传送带');
    };
    this.flowAction.onHeatCalibrated = () => {
      window.__telemetry && window.__telemetry.log('info', '散热器已贴到校准斜台斜面，位置校准完成');
    };
    this.flowAction.onHeatSeated = () => {
      window.__telemetry && window.__telemetry.log('info', '散热器已贴装到盖子台上涂满胶的芯片');
    };
    this.flowAction.onHeatBonded = () => {
      window.__telemetry && window.__telemetry.log('info', '吸盘下压 1.8 mm：散热器底面压到胶线顶（2.0184），芯片与散热器压紧完成');
    };
    this.flowAction.onBeltRun = () => {
      window.__telemetry && window.__telemetry.log('info', '摄像头识别阶段：传送带短转');
    };
    // —— 流程六：散热器加热 → 静置 → 入盒
    this.flowAction.onHeat6Picked = () => {
      window.__telemetry && window.__telemetry.log('info', '夹爪夹住盖子台上的散热器：芯片已与散热器粘合，随件一起搬走');
    };
    this.flowAction.onHeat6Heated = () => {
      window.__telemetry && window.__telemetry.log('info', '散热器已放到加热台盘面，开始加热（25 秒）');
      /* 第 168 轮：正面控制面板的数码管开始升温 25 → 120 ℃（tau 5 s，25 秒时到 119） */
      if (this.hotPanel) this.hotPanel.setTarget(120, 5.0);
    };
    this.flowAction.onHeat6HeatDone = () => {
      window.__telemetry && window.__telemetry.log('info', '加热 25 秒完成，夹爪重新夹取散热器');
      if (this.hotPanel) this.hotPanel.setTarget(25, 16.0);   // 断电自然冷却（慢）
    };
    this.flowAction.onHeat6TabPlaced = () => {
      window.__telemetry && window.__telemetry.log('info', '散热器已放到台面01（加热台前方），静置 10 秒');
    };
    this.flowAction.onHeat6TabDone = () => {
      window.__telemetry && window.__telemetry.log('info', '静置 10 秒完成，夹爪重新夹取散热器');
    };
    this.flowAction.onHeat6Boxed = () => {
      window.__telemetry && window.__telemetry.log('info', '散热器（连着芯片）已放入盖子台上的空盒');
    };
    // —— 流程七：吸盘取盖 → 扣到固定台的盒子上 → 吸盘归位
    this.flowAction.onLid7Picked = () => {
      window.__telemetry && window.__telemetry.log('info', '吸盘吸住盖子台中间格的盒盖（108.6×19.1×108.6）');
    };
    this.flowAction.onLid7Capped = () => {
      window.__telemetry && window.__telemetry.log('info', '盒盖已扣到固定台那只盒子的口沿上（盖底 2.1271 / 口沿 2.1269）');
    };
    // —— 流程八：夹住固定台上已盖盖的盒子 → 搬上传送带 → 夹爪归位
    this.flowAction.onBox8Picked = () => {
      window.__telemetry && window.__telemetry.log('info', '夹爪夹住固定台上已盖盖的盒子（外廓 109.76 / 总高 126.61，爪口 113.2 mm）');
    };
    this.flowAction.onBox8Placed = () => {
      window.__telemetry && window.__telemetry.log('info', '盒子（连着盒盖）已放到传送带带面（盒底 2.0088）');
    };
    // —— 流程九：传送带送盒 → 撞碰撞块 → 下料机械手右转 90° 夹取 → 左转 90° 放上传送带二
    this.flowAction.onBox9Picked = () => {
      window.__telemetry && window.__telemetry.log('info', '下料机械手白爪已夹住带面上的盒子（爪口 108 mm，盒 110 mm），开始随臂搬运');
    };
    this.flowAction.onBox9Placed = () => {
      window.__telemetry && window.__telemetry.log('info', '盒子已放到「传送带二」（台面09）黑胶带面上（盒底 2.0124），下料机械手收回常驻方位');
    };
    // —— 流程十：传送带二送盒 → 摄像头2 识别 → 气缸1 推入成品桥1
    this.flowAction.onBox10Scanned = () => {
      window.__telemetry && window.__telemetry.log('info', '摄像头2（工装41）识别完成：盒已判为成品，传送带二继续输送');
    };
    this.flowAction.onBox10Pushed = () => {
      window.__telemetry && window.__telemetry.log('info', '气缸1（工装33）把盒子推入「成品桥1」（工装37），推杆开始缩回');
    };
    this.flowAction.onBox10Slid = () => {
      window.__telemetry && window.__telemetry.log('info', '盒子顺成品桥1 的斜槽（10°）滑到最末端，前棱顶住末端挡边 2.7550 停住');
    };
    this.flowAction.onDone = () => {
      this.#showActionToast('流程全部完成：盒子→固定台→（散热器入盒·扣盖）→传送带→碰撞块停位→下料机械手夹取→传送带二→摄像头2 识别→气缸1 推入成品桥1→顺斜槽滑到最末端', true);
      /* 【第 139 轮】完成这一帧把屏幕计时补到终点：进度条只按 10 Hz 刷，
       * 最后一帧不一定刷得上，否则会停在「97% · 09:41」这种半路数。 */
      const dur = this.flowAction.totalDur || this.flowAction.elapsed;
      if (this._hmiBuilt) this._hmiBuilt.setProgress(1, { elapsed: dur, dur });
      this.#updateHmiPanel('完成·待机', 'reset');
      window.__telemetry && window.__telemetry.log('info', '十段流程全部完成：盒子经摄像头2 识别后由气缸1 推入「成品桥1」（工装37），顺斜槽滑到最末端挡住');
    };
    this.flowAction.onStop = () => {
      const st = this.flowAction.state();
      if (this._hmiBuilt) this._hmiBuilt.setProgress(st.elapsed / (st.duration || 600), { elapsed: st.elapsed, dur: st.duration });
    };
    this.flowAction.onReset = () => {
      if (this._hmiBuilt) this._hmiBuilt.setProgress(0, { elapsed: 0 });
    };
  }

  #showActionToast(html, autoHide = true) {
    const t = this.actionToast;
    if (!t) return;
    t.innerHTML = html;
    t.style.display = 'block';
    clearTimeout(this._toastTimer);
    if (autoHide) this._toastTimer = setTimeout(() => { t.style.display = 'none'; }, 2600);
  }

  #startLoop() {
    let frames = 0, last = performance.now();
    let firstFrame = true;
    const clock = new THREE.Clock();
    const loop = () => {
      requestAnimationFrame(loop);
      /* 【第 139 轮】dt 上限：标签页切到后台 / 长时间阻塞后，Clock.getDelta() 会返回
       * 几秒甚至几分钟的差值，直接喂给流程会让机器人「一帧瞬移几个流程」。钳住即可 —
       * 60 fps 下正常帧 16 ms，碰不到上限。
       * 【第 182 轮】上限由 50 ms 放宽到 120 ms：5× 时每帧要多算 3~5 个子步，帧率偏低的
       * 机器上帧时长会超过 50 ms，被钳掉后实际倍速会掉到 ~4.8×。120 ms 下 8 fps 以上都
       * 不丢时间，仍能挡住「切后台回来瞬移」。 */
      const dt = Math.min(clock.getDelta(), 0.12);
      if (this.mixer) this.mixer.update(dt);
      /* 第 1 帧 mixer 会把 RIG_J1~J6 写回 GLB 烘焙的旧姿态（t=0），所以零位要在这之后补一次，
       * 否则打开页面看到的还是「大臂小臂夹成锐角」的旧斜姿（见 FlowAction.applyRest）。
       * 渲染循环比 FlowAction 构造更早启动，所以要等到 flowAction 就绪那一帧才补。 */
      if (firstFrame && this.flowAction) {
        firstFrame = false;
        this.flowAction.applyRest();
      }
      // 工艺流程节拍时钟：只在动画播放时累加（与动画同为 LoopRepeat）。
      // 订单看板据此把 7 道工序对齐到真实动作相位；暂停时由看板的墙钟接管。
      if (this.animPlaying) this.flowClock = (this.flowClock || 0) + dt * (this.animSpeed || 1);
      /* 【第 182 轮】高倍速子步拆分：5× 时一帧要推进 5 倍时长，一次性丢给 update 会让
       * 段内插值跨过边界（余量只部分结转）→ 动作出现可见顿挫。这里按 ≤1/30 s 拆成多步，
       * 每步的段边界精度与 1× 完全一致，视觉上只是"更快"，不会变糙。 */
      if (this.flowAction) {
        let remain = Math.min(dt, 0.5) * (this.flowSpeed || 1);
        const SUBSTEP = 1 / 30;
        while (remain > 1e-6) {
          const step = Math.min(remain, SUBSTEP);
          this.flowAction.update(step);
          remain -= step;
        }
      }
      /* 【第 141 轮】视觉识别面板状态机：读流程 state 决定「哪一路摄像头在扫描 / 是否要出判定」 */
      if (this.visionPanel) this.visionPanel.update(dt);
      /* 【第 153 轮】裙房入口的银行式自动感应门：镜头进 18 m 就滑开，出 22 m 关上 */
      if (this.city && this.city.door) this.city.door.update(this.camera, dt);
      /* 【第 166 轮】空中花园的 LED 广告屏：字幕横向流动（左出右进） */
      if (this.city && this.city.led) this.city.led.update(dt);
      /* 【第 168 轮】加热台正面控制面板：数码管的温度跟着加热节拍走 */
      if (this.hotPanel) this.hotPanel.update(dt);
      /* 【第 139 轮】把总进度喂给 HMI 屏幕。按 ~10 Hz 节流：
       * 屏幕是 1024×600 的 canvas 贴图，每帧重绘+上传没必要，肉眼也看不出差别。 */
      if (this._hmiBuilt && this.flowAction && this.flowAction.active) {
        const tNow = performance.now();
        if (!this._hmiT || tNow - this._hmiT > 90) {
          this._hmiT = tNow;
          const st = this.flowAction.state();
          this._hmiBuilt.setProgress(st.elapsed / (st.duration || 600),
            { elapsed: st.elapsed, dur: st.duration });
        }
      }
      this.#updateBelt(dt);
      this.controls.update();
      /* 第 128/131/133 轮：待机朝向**定死**在世界坐标里 —— 拖视角只动相机，机械臂不再跟着转。
       * 朝向只在 resetView（标准机位）末尾算一次（snapIdle()），值恒定，
       * 外观是「大臂竖直 + 小臂沿 +x 伸向滑桥一侧 + 与大臂 90°」。 */
      this.renderer.render(this.scene, this.camera);
      /* 【第 141 轮】画中画：主视图画完后，用 scissor 把面板取景窗那一小块换成摄像头视角 */
      if (this.visionPanel) this.visionPanel.render(this.renderer);
      this.#updateLabels();
      if (this.ring) this.ring.material.opacity = 0.16 + Math.sin(performance.now() * 0.0018) * 0.07;
      if (this.controls && this.controls.addEventListener) {
        if (!this._camWatch) {
          this._camWatch = true;
          const save = () => { clearTimeout(this._camTimer); this._camTimer = setTimeout(() => this.#saveCamera(), 400); };
          this.controls.addEventListener('end', save);
          /* 第 129 轮：用户一动视角，「自动取景」就交权 —— 之后窗口再变也**不许**替他重摆镜头，
           * 免得他刚拖好的角度被 resize 抢走。 */
          this.controls.addEventListener('start', () => { this._autoFrame = false; });
        }
      }
      frames++;
      const now = performance.now();
      if (now - last >= 1000) {
        this.onFps && this.onFps(frames);
        frames = 0; last = now;
      }
    };
    loop();
  }

  /* ---------- 加载模型 ---------- */
  load(url, { onProgress, onStage } = {}) {
    const draco = new DRACOLoader();
    // 关键修复：解码器指向本地目录，不依赖 gstatic CDN
    draco.setDecoderPath(CDN + 'lib/draco/');
    draco.setDecoderConfig({ type: 'wasm' });

    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    return new Promise((resolve, reject) => {
      onStage && onStage('正在请求模型文件…');
      // 手臂外形（第 99 轮换成用户给的 STL，预烘成 GLB）。与主模型并行加载，
      // 失败就回退到程序化外形，不至于整个场景打不开。
      const armReq = this.armUrl
        ? new GLTFLoader().loadAsync(this.armUrl).then(g => g.scene).catch(err => {
            console.warn('[Twin] 手臂模型加载失败，回退程序化外形：', err);
            return null;
          })
        : Promise.resolve(null);
      // 吸盘 / 夹爪外形：第 106 轮随「整体下架」一起停用（cupUrl / gripUrl 已置空，
      // 这两路直接 resolve(null)），保留代码只为将来要恢复时不必重写加载链。
      const cupReq = this.cupUrl
        ? new GLTFLoader().loadAsync(this.cupUrl).then(g => g.scene).catch(err => {
            console.warn('[Twin] 吸盘模型加载失败，回退程序化替身：', err);
            return null;
          })
        : Promise.resolve(null);
      const gripReq = this.gripUrl
        ? new GLTFLoader().loadAsync(this.gripUrl).then(g => g.scene).catch(err => {
            console.warn('[Twin] 夹爪模型加载失败，回退程序化替身：', err);
            return null;
          })
        : Promise.resolve(null);
      // 末端放置台（第 105 轮：用户重新导出的整台 STL，tools/plate_from_stl.js 预烘）。
      // 失败就保留 GLB 自带的旧台体，不至于整张台消失。
      const placeReq = this.placeTableUrl
        ? new GLTFLoader().loadAsync(this.placeTableUrl).then(g => g.scene).catch(err => {
            console.warn('[Twin] 末端放置台模型加载失败，保留原模型台体：', err);
            return null;
          })
        : Promise.resolve(null);
      // 第 111 轮：静置在末端放置台最右侧空位里的夹爪（tools/grip_seat_from_stl.js 预烘）。
      // 加载失败不致命 —— 空位保持为空，其它一切照旧。
      const gripSeatReq = this.gripSeatUrl
        ? new GLTFLoader().loadAsync(this.gripSeatUrl).then(g => g.scene).catch(err => {
            console.warn('[Twin] 夹爪静置模型加载失败，空位留空：', err);
            return null;
          })
        : Promise.resolve(null);
      // 第 112 轮：静置在末端放置台中间空位里的吸盘（tools/cup_seat_from_stl.js 预烘）。
      // 加载失败不致命 —— 中间空位保持为空，其它一切照旧。
      const cupSeatReq = this.cupSeatUrl
        ? new GLTFLoader().loadAsync(this.cupSeatUrl).then(g => g.scene).catch(err => {
            console.warn('[Twin] 吸盘静置模型加载失败，中间空位留空：', err);
            return null;
          })
        : Promise.resolve(null);
      loader.load(
        url,
        gltf => {
          Promise.all([armReq, cupReq, gripReq, placeReq, gripSeatReq, cupSeatReq]).then(([armScene, cupScene, gripScene, placeScene, gripSeatScene, cupSeatScene]) => {
            onStage && onStage('正在构建场景…');
            try {
              this.armScene = armScene;
              this.cupScene = cupScene;
              this.gripScene = gripScene;
              this.placeTableScene = placeScene;
              this.gripSeatScene = gripSeatScene;
              this.cupSeatScene = cupSeatScene;
              this.#mount(gltf.scene, gltf.animations);
              draco.dispose();
              resolve(this.stats);
            } catch (err) {
              reject(err);
            }
          });
        },
        evt => {
          if (onProgress && evt.total) {
            onProgress(Math.min(evt.loaded / evt.total, 1));
          } else if (onProgress && evt.loaded) {
            onProgress(-1, evt.loaded);
          }
        },
        err => reject(err instanceof Error ? err : new Error(String(err && err.message || err)))
      );
    });
  }

  #mount(root, animations) {
    this.root = root;

    // —— 归一化：居中 + 缩放到统一大小，避免模型尺寸过大/偏移导致“看不见”
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 5.6 / maxDim;
    this.normalizeScale = scale;          // 归一化系数，用于还原真实尺寸
    root.scale.setScalar(scale);
    root.position.set(-center.x * scale, -center.y * scale + (size.y * scale) / 2 - 0.02, -center.z * scale);

    const finalBox = new THREE.Box3().setFromObject(root);
    this.modelHeight = finalBox.getSize(new THREE.Vector3()).y;
    this.modelBox = finalBox;
    this.modelRealSize = finalBox.getSize(new THREE.Vector3()).multiplyScalar(1 / scale);

    this.meshes = [];
    let tris = 0;
    const materials = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = true;
      // 记录原始材质与自发光，用于高亮后无损还原
      o.userData.matOriginal = o.material;
      o.userData.emissiveOriginal = o.material.emissive ? o.material.emissive.clone() : null;
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      materials.add(o.material.uuid);
      this.meshes.push(o);
    });

    this.scene.add(root);
    root.updateMatrixWorld(true);

    // 摘掉用户点名要删的部件（绿色料块），必须在合批之前做
    this.#dropParts();
    // 三色灯高度（第 103 轮：恢复标准 400 mm 立柱，抬回 578 mm 总高）——同样必须在合批之前
    this.#tuneLamp();

    // —— 动画必须先注册，再合并批次
    // 【坑】原先先 buildBatches 后赋值 this.animations，导致批次里 driven 集合为空，
    // 整个场景（含机械臂）被当成静态件烘死在加载姿态上：HUD 的关节角在动、模型不动。
    // 批次是按"被驱动节点"分组的，所以一定要先把动画挂上。
    this.animations = animations || [];
    // 【连带】GLB 里有一条轨道驱动被删掉的件（工件_绿块.position），
    // 节点没了 THREE.PropertyBinding 会每帧报 "No target node found"，顺手把轨道摘掉。
    this.#stripDroppedTracks();
    this.animPlaying = false;
    this.animSpeed = 1;
    this.flowSpeed = 1;        // 第 179 轮：流程速度倍率（底部滑块实时调，见 setFlowSpeed）
    /* 第 186 轮：安全光幕（安全光栅 ×4）状态 —— 遮挡信号与遮挡计数，供通信面板点位读取 */
    this.lcOccluded = false;
    this.lcTripCount = 0;
    this.lcLastTripAt = 0;
    if (this.animations.length) {
      this.mixer = new THREE.AnimationMixer(root);
      this.mixer.timeScale = 1;
      this.animActions = this.animations.map(clip => {
        const act = this.mixer.clipAction(clip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        act.play();
        act.paused = true;
        return act;
      });
      this.animDuration = Math.max(...this.animations.map(c => c.duration));
    }

    // —— 关键性能优化：静态件按材质合并成渲染批次
    // 408 个独立 mesh → 约 40 个 draw call；原始 mesh 保留（仅 visible=false）用于射线拾取
    this.#regroupColumn();     // 先修 rig：回转座改挂 RIG_J1，否则大臂一俯仰它就跟着倾倒
    this.#markBelt();          // 先挑出带面上的料块，它们要单独动，不能进合批
    this.#markStageChips();    // 芯片台上三只芯片（工装75/76/77）：流程二要单独吸走，同样不进合批
    this.#addStageChips();     // 第 163 轮：按实体图 1:1 补满芯片台空行三只芯片（合批之前）
    this.#markHeatsink();      // 推料槽里的散热器（工装10）：流程四由气缸水平推出搬走
    // 【第 105 轮】末端放置台整台换成用户重新导出的 STL —— 必须在合批之前做：
    // 旧台体是 49 个件（工装01 主体 27.9 万面 + 侧架 08 + 两条腿 61/64 + 45 颗螺钉/凸台），
    // 只有先撤掉它们，旧几何才不会被烘进 BATCH_新_深灰件。
    this.#replacePlaceTable();
    // 【第 111 轮】夹爪装进最右侧空位 —— 必须在新台体摆好之后、合批之前（虽然打了 noBatch
    // 不会被烘，但放在这里能保证它的包围盒是以新台为参照算出来的）。
    this.#addGripSeated();
    // 【第 112 轮】吸盘装进中间空位 —— 与夹爪同一个时机（新台体摆好之后、合批之前）。
    this.#addCupSeated();
    // 【第 113 轮】喷胶阀按实拍 1:1 重建，从上方放进最左位的坑里：
    // 足板（60×92×20）沿 45° 斜壁落进坑口、坐在坑内两条「台面高度」的定位台上，
    // 顶面高出台面 20 mm；阀体朝上立起，出胶嘴从足板中央垂直下穿到坑位中央通缝。
    // 坑底世界高度 = 台面 2.1202 − 12 mm；席位中心实测（局部 70.5, 536）→ 世界（−0.77309, 0.86820）。
    this.sprayValve = this.SPRAY_VALVE
      ? buildSprayValve(this, { x: -0.77309, y: 2.09157, z: 0.86820, ry: 0 })
      : null;
    if (this.sprayValve) {                      // 与夹爪 / 吸盘同格式的装配日志
      const g = this.sprayValve.group, bb = new THREE.Box3().setFromObject(g);
      let tri = 0;
      g.children.forEach(o => { if (o.geometry && o.geometry.index) tri += o.geometry.index.count / 3; });
      const f = n => n.toFixed(4);
      console.info('[Twin] 喷胶阀已装进末端放置台最左侧空位：' + g.children.length + ' 件 / ' + tri + ' 面，包围盒 '
        + [f(bb.min.x), f(bb.min.y), f(bb.min.z)].join(',') + ' ~ ' + [f(bb.max.x), f(bb.max.y), f(bb.max.z)].join(',')
        + '（最高点 ' + f(bb.max.y) + '，台面 2.1202，高出 ' + ((bb.max.y - 2.1202) / 0.002386016545956327).toFixed(1) + ' mm，含供胶管弧顶）');
    }
    // 【顺序】必须先重建手臂、把原始手臂网格从 this.meshes 里摘掉，再合批 ——
    // 反过来的话原手臂已经被烘进 BATCH，隐藏原始 mesh 也去不掉，会在新外形里露出残块。
    this.#buildArm();          // 按 ABB IRB 1200 真实外形重建手臂（原网格隐藏，骨架不动）
    this.#paintCabinet();      // 第 148 轮：柜体按实拍三张分色（白门 / 橙端柜 / 铝导轨 / 深踢脚）
    this.#paintBridges();      // 第 153 轮：成品桥 1/2/3 上粉（红 / 白 / 黑），必须在合批之前
    this.#paintBelts();        // 第 155 轮：两条传送带的「运输带」铺黑胶（独立件，不进合批）
    this.#paintCassette();     // 第 156 轮：盒子台底板白（第 157 轮改）/ 第三格盖板红 / 第二格盖板绿（合批之前）
    this.#paintStageTables();  // 第 157 轮：芯片台 工装02 的上下两座物件台上白（合批之前）
    this.#paintCalibRamp();    // 第 158 轮：校准斜台 工装105 上白（合批之前）
    this.#buildBatches();
    // 【第 142 轮】摄像头 1 的安装座整体上移 280 mm —— 必须在合批之后（要改的是 BATCH_新_结构铝
    // 里那一坨已烘平的顶点），详见方法上方的实测说明。
    this.#liftCamBracket();
    this.#paintCameras();      // 第 160/161 轮：两台摄像头上哑光黑 + 摄像头2 挡板宝蓝（切出批次，须在转位之后）
    this.#paintHotPlate();     // 第 162 轮：加热台（工装72）对照实体图 1:1 上色（顶板银 + 机身白，切出批次）
    // 【第 68 轮】盒子台第二/第三格里 GLB 自带的深灰定位凸台（高 114.5 mm）会让人看成
    // 「格子里还有一只盒子」。这里把凸台从合批网格里挖掉、补浅灰底板，让三格统一成
    // 与第一格同高的浅坑 —— 之后每格只摆一只盒子，视觉上一格一盒、高度齐平。
    this.#openCellSocket();
    // 【第 71 轮】末端放置台腹下那组吸盘要从合批里挖掉 —— 第 106 轮起这件整体下架，
    // 挖掉之后**不再补任何东西**（旧版这里会 #addCupMountPlate 补一块固定盘，已删除）。
    this.#carveVacuumCup();
    this.#carveGripperTool();   // 夹爪同理：旧件挖掉，第 106 轮起不再补新件
    this.#retireArmGripper();   // 第 106 轮：原配气爪九件退出拾取清单（对象留存供流程算爪口）
    this.#placeCassetteBox();   // 盒子台第一/第二格各摆一只常驻盒子（必须在 #buildBelt 之前克隆带面料块）
    // 第 53 轮：删掉带面上的深灰小料块（工装149 / 140）。必须在 #placeCassetteBox 克隆完
    // 几何之后、#buildBelt 复制之前执行，否则要么盒子台那只盒子丢了，要么带面上还留 4 个克隆件。
    this.#dropBeltChips();
    this.#buildBelt();         // 料块已删 → src 为空，直接返回，带面保持空载

    // 批处理之后建标注：此时原始 mesh 仍在场景图里（只是 visible=false），
    // matrixWorld 照常随关节动画更新，可以安全拿来做锚点。
    // 【顺序】必须在 buildDispenseValve / buildUnloadArm 之前 —— addPartLabel 是往
    // this.labels 里 push，而 #buildLabels 会把它清空重建；补建零件的标签在各自
    // build 完之后用 addPartLabel 追加（见下）。
    this.#buildLabels();

    // 回吸式点胶阀：装配在「末端放置台」最左侧法兰座里（流程三由法兰盘取走、涂胶、再插回）。
    // 座实测（probe_pad.js）：座面 y=2.199、中心孔 Φ40、孔底 y=2.120（深 33 mm）、
    // 孔外 4×M4 分布在 45°/135°/225°/315°、半径 15 mm —— 阀用法兰压在座面上，
    // 座圈 + 出胶组件沉进中心孔，针尖悬在孔底上方约 6 mm。
    // 【第 109 轮】它算「装在末端放置台上的部件」，随台体一起下架：KEEP_VALVE=false 时不建。
    // 不建之后 this.dispenseValve=null，FlowAction.#bindValve 会 early-return（this.valve=null），
    // setValveMounted 直接 return，valveTip() 仍按 J6 矩阵算 —— 流程不会抛异常，只是画面上无阀。
    this.dispenseValve = this.KEEP_VALVE
      ? buildDispenseValve(this, { x: -0.684, rimY: 2.199, z: 0.867 })
      : null;

    // 下料机械手（第 84 轮：换成「芯片/下料机械手.STL」重建件）
    // ---------------------------------------------------------------------------
    // 第 64 轮那台是 js/unloadarm.js 按实拍程序化建的；第 84 轮用户把它重建成了 STL，
    // 要求「删掉旧的、在原位置导入 STL、装配好、挂回标签」。
    // STL 已由 tools/stl2glb.py 按连通域拆成 15 件（立柱 / 横梁 / 滑台 / 气爪 / 两片白爪…），
    // 每件独立成网格、独立材质，部件树和点选都照旧。坐标推导见 js/unloadarm_stl.js 文件头。
    // 资产在 app.js 里预载（STL 卸不掉同步构造函数），失败时回退到旧的程序化模型。
    const stlAsset = this.opts && this.opts.unloadArmAsset;
    this.unloadArm = stlAsset
      ? buildUnloadArmSTL(this, stlAsset)
      : buildUnloadArm(this);

    // 红外线传感器 ×3（第 94 轮）：三根气缸（工装 32 / 31 / 33）右边各一只 M18 圆柱形
    // 光电开关。轴向沿 z（与气缸平行）、中心高 y 2.045、夹块骑在横梁（工装 63）顶面上。
    // 三根气缸的右缘（probe_cyl63.js 实测）：−0.8624 / −0.6013 / −0.3686，传感器轴 = 右缘 +24 mm
    // （螺母对边 24 → 外接圆 13.86，左缘离气缸 10.1 mm；夹块左缘 11 mm —— 实体照片里
    //  传感器与气缸之间本来就隔着一块支架，贴太近会糊成一根）。
    this.irSensors = buildIRSensors(this, [
      { cyl: '气缸 1', x: -0.3446 },     // 工装 33（最右）
      { cyl: '气缸 2', x: -0.5773 },     // 工装 31（中间）
      { cyl: '气缸 3', x: -0.8384 },     // 工装 32（最左）
    ]);

    // 蓝色安装支架 ×6（第 95 轮）：3 根气缸 + 3 只传感器各一只折弯托板。
    // 底板坐进横梁（工装 63）的燕尾 T 型槽（槽底 2.0174、槽口 1.9128~1.9292），
    // 立板从槽里立起来、开 U 形槽把件托住；U 槽底与件的下缘相切。
    // 杆径 / 轴线（probe_rods.js 实测）：Ø21.4，下缘 2.0320 / 2.0310 / 2.0320；
    // 传感器筒身 Ø18.9，下缘 2.0360 —— 槽底再低 1 mm，保证螺纹牙不啃槽底。
    this.blueBrackets = buildBlueBrackets(this, [
      // 三根气缸（圆杆），立板宽 44、槽 22.2（杆 21.4 + 两侧各 0.4）
      { part: '气缸 3', x: -0.8845, slotW: 22.2, slotBottom: 0.0, webW: 44 },
      { part: '气缸 2', x: -0.6245, slotW: 22.2, slotBottom: -1.0, webW: 44 },
      { part: '气缸 1', x: -0.3910, slotW: 22.2, slotBottom: 0.0, webW: 44 },
      // 三只红外线传感器，立板宽 40、槽 20.2（筒身 18.9 + 两侧各 0.65）
      { part: '红外线传感器 3', x: -0.8384, slotW: 20.2, slotBottom: 3.0, webW: 40 },
      { part: '红外线传感器 2', x: -0.5773, slotW: 20.2, slotBottom: 3.0, webW: 40 },
      { part: '红外线传感器 1', x: -0.3446, slotW: 20.2, slotBottom: 3.0, webW: 40 },
    ]);

    // 「红外线传感器」标签挂在中间那只的筒身上（三只一模一样，标一条免得那片区域挤满）。
    // 锚点取筒身顶面中点：筒身是这组里最长、辨识度最高的一件，圆点落上去不会指到气缸。
    this.addPartLabel({
      text: '红外线传感器', tag: 'IR-SENS',
      mesh: this.irSensors[1].meshes.body, at: [0.5, 1, 0.72], overOwn: true,
    });
    // 「蓝色安装支架」标签挂在中间那只（气缸 2 那只）的立板上：它正对着气缸 2 与
    // 传感器 2 中间的空处，引导线最短，也不跟 IR-SENS 抢同一点。
    this.addPartLabel({
      text: '蓝色安装支架', tag: 'BRK-BLUE',
      mesh: this.blueBrackets[1].meshes.blue, at: [0.5, 1, 0.5], overOwn: true,
    });

    // 安全光幕 ×4（第 143 轮）：装在 `台面03` 的四角长立柱上。
    // 四根柱顶面实测 138×66、顶面 y 3.320，中心见下（probe143g 射线扫顶面）。
    // 件体贴**朝台面中心的那一面**，感光窗朝内对射；整件最低点 y 2.993，
    // 件体顶比柱顶低 120 mm —— 与实体照「柱顶到件体顶端约 1.5 倍柱宽」一致。
    /* 立柱实测坐标（tools/qa/probe143l.js / probe143m.js 四向射线精测）：
       faceX = 朝台面中心那一面的世界 x；z = 顶面中心 z；顶面 y = 3.3204 */
    /* 第 186 轮：安全光幕（6 只）—— 前 / 后 / 左三个保护面；
     * HMI 触摸屏朝向右面（+x，下料机械手/加热台侧），该面不设光幕保护（操作员在那面操作）。
     *   前 面：A(x) ↔ C(x)  … 沿 x 对射（z = +1.333）
     *   后 面：B(x) ↔ D(x)  … 沿 x 对射（z = −2.557）
     *   左 面：C(z) ↔ D(z)  … 沿 z 对射（x ≈ −1.437）
     * 立柱面坐标：柱中心 ∓ 0.046（与实测 x 内侧面 1.2371 同一规律，T 槽面内缩 46 mm）。 */
    this.lightCurtains = buildLightCurtains(this, [
      /* 四角各一只（贴在柱的 ±x 面，窗朝台面中心）：A/C 守前面，B/D 守后面 */
      { tag: '立柱 A（右前）', faceX: 1.2371, z: 1.3326, face: '-x' },
      { tag: '立柱 B（右后）', faceX: 1.2371, z: -2.5567, face: '-x' },
      { tag: '立柱 C（左前）', faceX: -1.3908, z: 1.3326, face: '+x' },
      { tag: '立柱 D（左后）', faceX: -1.3908, z: -2.5567, face: '+x' },
      /* 左面的黄色光栅（贴在柱的 ±z 面，沿 z 对射）；右面（HMI 触摸屏侧）不装 */
      { tag: '立柱 C（左前）· 左面', x: -1.437, faceZ: 1.2867, face: '-z' },
      { tag: '立柱 D（左后）· 左面', x: -1.437, faceZ: -2.5108, face: '+z' },
    ]);
    /* 第 186 轮：安全光幕对射光束（正常淡青 / 遮挡亮红，见 lightcurtain.js） */
    this.lightCurtainBeams = buildLightCurtainBeams(this, this.lightCurtains);

    this.addPartLabel({
      text: '安全光幕', tag: 'LC-1',
      mesh: this.lightCurtains[0].meshes.find(m => /黄色壳体/.test(m.name)) || this.lightCurtains[0].meshes[0],
      at: [0.5, 0.62, 1], overOwn: true,
    });

    // 「下料机械手」标签挂在立柱上（原来是挂 GLB 的 工作台_工装34，该件已删）。
    // 锚点取柱身中段：避开柱顶（紧式夹爪标签在那一带），引导线也最短。
    // 第 84 轮：STL 版立柱是 26~246 本地（旧的是 89~309），比例要跟着换，
    // 否则标签会掉到柱脚、压住台面 —— 0.70 正好落回原来的世界高度 y≈2130。
    const stlAnchorY = (this.unloadArm.source === 'stl') ? 0.70 : 0.42;
    this.addPartLabel({
      text: '下料机械手', tag: 'UNLOAD',
      mesh: this.unloadArm.meshes.col, at: [0.5, stlAnchorY, 0.5], overOwn: true,
    });

    // 「下料夹爪」标签（第 52 轮起叫「夹爪」，第 56 轮改名）：用户指出「夹爪」这个名字
    // 属于末端放置台（工装01）台板下那对带沉孔 + 圆润齿纹软爪的夹指（第 58 轮修正，
    // 见 ARM_LABELS 里的 GRIP 条），下料机械手末端这组白色两指平行夹爪改用「下料夹爪」，
    // 避免两条同名标签混淆。
    // 它是程序化补建的件（不在 GLB 里、也没有 GLB 节点名），所以走 addPartLabel 直接给 mesh。
    // 第 81 轮：夹爪改成「整组平躺」后，两片白爪从 y 2154.7 一直垂到 2043.3（实测 bbox
    // 179.2 × 111.4 × 119.3，中心 y 2099）。锚点若还取 [0.5,0.5,0.5] 就正好压在爪板正面，
    // 把齿纹糊住 —— 上移到 [0.5,1,0.5]（= 爪板上沿，即气爪导轨座底面），标签正好悬在
    // 两爪正上方、不遮件，引导线也最短。
    // 第 89 轮：整机掉头后，两片白爪正好悬在「传送带二」（台面09）带面上方，
    // 锚点与标签框在屏幕上全落在传送带二那条大轮廓里 —— 「不许压住别的部件轮廓」
    // 「引导线不许穿部件」两条把所有候选位否光，标签被甩到机台左下角、引导线 479 px。
    // 夹爪只在紧贴锚点处才指得清，与「碰撞块」「盖子台」同样整体豁免。
    this.addPartLabel({ text: '下料夹爪', tag: 'GRIP-UNLOAD', mesh: this.unloadArm.meshes.pla, at: [0.5, 1, 0.5], overOwn: true, ignoreParts: true });

    // 场景：智绘龙芯（第 147 轮建立，第 177 轮双塔合并为单体）。单体 84×43 m、
    // 高 84 m；16.8 m 通高玻璃大堂把设备包在正中（世界原点不动）。
    // 全部构件 castShadow=false，不改设备受光；雾 90 m 起才压远景。
    this.city = buildKaixuan(this);

    // 统一流程动作（吸取夹爪 → 夹盒 → 传送带识别 → 固定台 → 放回夹爪）
    this.flowAction = new FlowAction(this);    this.#bindFlowAction();
    /* 第 156 轮：盒子台上第一/第二格盒子 + 第三格盒盖配色。
       必须排在 FlowAction 之后 —— FLOW_BOX 是照「第一格盒子」的材质引用克隆的，
       先染色会把流程盒一起带走（见 #paintCassetteBoxes 注释）。 */
    this.#paintCassetteBoxes();
    this.#buildHmiPanel();   // HMI 斜面 3D 控制面板（第 60 轮）
    /* 第 151 轮：整机向右掉头 90°（HMI 面由 +x 转到 +z，正对大楼入口）。
       必须放在最后 —— 所有装配件（含 FlowAction 在构造期建的流程替身）此刻都已进场景，
       一次收进 DEVICE_RIG 才不会漏件。 */
    this.#rigDevice();
    /* 第 168 轮：加热台正面黑色控制面板（必须在 #rigDevice 之后 —— 面板位置是按
       掉头后的世界坐标定的，挂到 DEVICE_RIG 下随整机一起走）。 */
    this.#buildHotPanel();

    this.ready = true;

    this.stats = {
      parts: this.meshes.length,
      materials: materials.size,
      triangles: Math.round(tris),
      size: this.modelRealSize ? [this.modelRealSize.x, this.modelRealSize.y, this.modelRealSize.z] : null
    };
    this.resetView();
    /* 【第 147 轮】首帧先按设备机位 resetView（含 snapIdle，机械臂姿态是常量），
     * 再把相机抬到「楼体总览」——只动相机，不碰姿态，所以 e2e 指纹与第 137 轮一致。
     * 场景主角现在是这栋楼，打开第一眼看到整栋楼 + 中庭里的设备。 */
    this.overviewView(true);
    /* 【第 131 轮】不再恢复「上次拖过的机位」。
     * 【第 132 轮】待机姿态改成用户指定的「大臂竖直 + 小臂水平（与大臂 90° 直角）+ 腕部随转」：
     *   三个关节是常量（J2 = 0 / J3 = +5.38° / J5 = −5.38°，第 135 轮把 J5 改成让法兰与腕部
     *   严格 180° 一条直线），j1 也是常量（+90°，与滑桥板面平行），整个姿态是世界坐标里的定值。
     * 之前这里会先把旧机位恢复回来、再按那个机位解一次 j1 —— 于是同一个页面在两次打开时
     * 姿态并不一样，再叠加「载入后又被拖过视角」，就成了用户反复看到的「又歪了」。
     * 现在：打开永远是标准机位（工作台居中、全身可见、臂顶不切框，第 129/132 轮的取景）
     * + 固定的臂，二者都是常量，第一眼一定对得上；拖视角只动相机，臂一动不动。
     * 想看别处就拖，想回标准机位点「重置视角」（只动相机，不碰臂）。 */
  }

  /* ---------- 待机朝向定死（128 轮起，134 轮定稿） ----------
   * 用户反馈：拖动视角时机械臂跟着转，像活的一样；后来又补一句「不能因为视角拖动把点位又变了」。
   * 134 轮起判据挂在**世界坐标的定件**上：小臂方位与「滑桥1/2」（工作台_工装53/54）的板面
   * （世界 x-y 平面）平行 ⇒ j1 恒为 +90°。相机、窗口比例、拖动都不参与计算。
   * 窗口改尺寸、拖视角、点重置 —— 都不会让 j1 变一个数。
   * 首帧 / resetView 各摆一次姿态（幂等），只是为了覆盖 GLB 烘焙的旧斜姿。 */
  snapIdle() {
    const fa = this.flowAction;
    if (!fa || !fa.rigs) return false;
    return fa.snapIdleTo();
  }

  /* ---------- 视角记忆（第 126 轮） ----------
   * 用户调好一个观察角度后，刷新页面会被 resetView() 打回默认 3/4 机位，
   * 于是「待机正对镜头」又对不上了。这里把相机位姿存进 localStorage，
   * 下次进来原样恢复；点「重置视角」仍然回默认机位（并覆盖存档）。 */
  #saveCamera() {
    try {
      const p = this.camera.position, t = this.controls.target;
      localStorage.setItem('twin.camera.v2', JSON.stringify({
        p: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)],
        t: [+t.x.toFixed(4), +t.y.toFixed(4), +t.z.toFixed(4)],
      }));
    } catch (_) { }
  }

  #restoreCamera() {   // 第 131 轮起 init 不再调用它（见 init 末尾注释），保留备用
    try {
      const raw = localStorage.getItem('twin.camera.v2');
      if (!raw) return false;
      const o = JSON.parse(raw);
      if (!o || !Array.isArray(o.p) || !Array.isArray(o.t)) return false;
      this.camera.position.set(o.p[0], o.p[1], o.p[2]);
      this.controls.target.set(o.t[0], o.t[1], o.t[2]);
      this.controls.update();
      this.savedCam = true;
      this._autoFrame = false;        // 有存档机位 → 窗口缩放不再自动重新取景，尊重用户调好的角度
      return true;
    } catch (_) { return false; }
  }

  /* ---------- 摘掉指定部件（第 47 轮：绿色料块） ---------- */
  #dropParts() {
    this.droppedParts = [];
    for (const n of DROP_PARTS) {
      const o = this.root.getObjectByName(n) || this.scene.getObjectByName(n);
      if (!o) { console.warn('[Twin] 待删部件不存在：', n); continue; }
      if (o.parent) o.parent.remove(o);
      // 从部件清单里剔除 → 部件树 / 拾取 / 悬浮提示都不会再列出它
      this.meshes = this.meshes.filter(m => m !== o && !this.#isDescendantOf(m, o));
      this.droppedParts.push(n);
    }
    if (this.droppedParts.length) {
      console.info('[Twin] 已移除部件：' + this.droppedParts.join('、'));
    }
  }

  #isDescendantOf(node, ancestor) {
    for (let p = node.parent; p; p = p.parent) if (p === ancestor) return true;
    return false;
  }

  /* 把指向已删部件的动画轨道一起摘掉（否则 mixer 每帧报警） */
  #stripDroppedTracks() {
    const gone = this.droppedParts || [];
    if (!gone.length || !this.animations.length) return;
    let n = 0;
    for (const clip of this.animations) {
      const keep = clip.tracks.filter(t => !gone.some(g => String(t.name).startsWith(g + '.')));
      if (keep.length !== clip.tracks.length) {
        n += clip.tracks.length - keep.length;
        clip.tracks = keep;          // 不改 duration：其余轨道的时长不变
      }
    }
    if (n) console.info('[Twin] 同步移除动画轨道 ' + n + ' 条（' + gone.join('、') + '）');
  }

  /* ---------- 摘掉传送带上的料块（第 53 轮） ----------
   * 用户截图点名：带面上那个深灰色小方块像「多出来的物块」，要求删掉。
   * 它就是带面循环输送的料块 —— 工装149（46×49×46 盒体）+ 工装140（46×8×46 盒盖），
   * #buildBelt() 会把它复制成 BELT.count=4 组 BELT_CHIP_0..3 沿带面循环（见 BELT）。
   *
   * 处理顺序（三处都踩过坑）：
   *   ① 必须在 #placeCassetteBox() 之后 —— 盒子台空格里那只盒子是克隆这两个节点的
   *      几何矩阵与材质色（#placeCassetteBox 里 new Mesh(src.geometry, mat)），先删就拿不到；
   *   ② 必须在 #buildBelt() 之前 —— 否则原件已被 attach 进 BELT_CHIP_0 组，剩下的克隆件
   *      仍会留在带面上循环；
   *   ③ 合批时这两个件本来就被 userData.beltChip 标记跳过（见 #buildBatches），
   *      所以移除后 BATCH_* 里不会留残影，也不用重建批次。
   *
   * 材质先各存一份（this.chipMats）：流程里的「取盒」盒子（flowaction.#buildBox）沿用
   * 同款深灰材质，删件之后仍能取到，盒子外观不变。
   * 没有动画轨道指向这两个节点（已核对 GLB 的 11 条 clip），所以不用摘轨道。
   */
  #dropBeltChips() {
    const mats = {};
    const gone = [];
    // 先取材质（盒盖可能是盒体的子节点，删父级后子节点也查不到了）
    for (const n of BELT.chips) {
      const o = this.root.getObjectByName(n) || this.scene.getObjectByName(n);
      if (o) mats[n] = o.material;
    }
    for (const n of BELT.chips) {
      const o = this.root.getObjectByName(n) || this.scene.getObjectByName(n);
      if (!o) { console.warn('[Twin] 传送带料块不存在：', n); continue; }
      if (o.parent) o.parent.remove(o);
      // 从部件清单里剔除 → 部件树 / 拾取 / 悬浮提示不再列出它
      this.meshes = this.meshes.filter(m => m !== o && !this.#isDescendantOf(m, o));
      gone.push(n);
    }
    this.chipMats = { body: mats[BELT.chips[0]] || null, lid: mats[BELT.chips[1]] || null };
    if (this.belt) {
      this.belt.src = [];          // #buildBelt 的守卫：src 为空直接返回
      this.belt.groups = [];
      this.belt.chipsRemoved = true;
    }
    if (gone.length) console.info('[Twin] 已移除传送带料块：' + gone.join('、'));
  }

  /* ---------- 三色灯高度（第 103 轮：增高，恢复标准 400 mm 立柱） ----------
   * 现场实测（第 50 轮 probe_lamp2.js / 本轮 _lamp103_probe.js）：
   *   三色灯总成 法兰底 y 1.6502（坐在台面 01 顶面）→ 顶盖顶 3.0293，总高 578 mm
   *     其中 法兰 Φ110×30 / 底座 Φ82×24 / 立柱 Φ20×420 / 灯头 Φ64×158（绿 48 + 黄 48 + 红 48 + 顶盖 10）
   *   第 50 轮按用户要求把立柱压到 152 mm（总高 310 mm）与「芯片台」齐平；
   *   本轮用户反馈「三色灯有点短了」要求增高 —— 恢复到 Φ60 三层塔灯的标准 400 mm 立柱。
   *
   * 为什么是 578 mm 而不是随便加长：Φ60 三层塔灯（PATLITE LR6 / 国产同类件）的
   * 标配铝型材立柱就是 400 mm，本模型原始几何正是这一规格；抬高后总高 578 mm，
   * 仍低于台面上最高的机械臂（静止时腕部顶 3.98），不会重新变成"顶到画面上沿"。
   *
   * 做法（与第 50 轮完全对称，只动灯头四件 + 立柱长度，法兰/底座/电缆不动）：
   *   ① 灯头四件（绿/黄/红/顶盖）整体平移 d（d 可正可负）；
   *   ② 立柱底面固定在法兰里不动，沿 y 伸缩，顶面始终顶着灯头底面。
   * 注意：必须在 #buildBatches() 之前执行 —— 合批会把 matrixWorld 烘进 BATCH_*，
   *      之后再改 position/scale 就不会生效了。
   *
   * 碰撞复核（本轮 _lamp103_sweep.js / _lamp103_bands.js / _lamp103_flow.js）：
   *   灯轴 (−0.6019, −2.0842) 距 J1 回转轴 727 mm、方位角 −174.1°；
   *   八条流程全部 64 个关键帧里，手臂表面距灯轴最近 164 mm（发生在 y 2.967 的腕部），
   *   灯头半径只有 32 mm → 余量 ≥130 mm；灯顶 3.0293 也低于腕部最高点，不会被"跨过去"。
   */
  #tuneLamp() {
    // 目标总高（法兰底面 → 顶盖顶面，mm）。改这一个数即可整体升降。
    // 578 = 30 法兰 + 24 底座 + 420 立柱 + 158 灯头（有 54 mm 叠进法兰/底座，故不是简单相加）
    // 允许用 window.__LAMP_H_MM 覆盖（tools/qa 出对比图用，也方便现场临时改高矮）
    const H_MM = (typeof window !== 'undefined' && +window.__LAMP_H_MM) || 578;

    const root = this.root;
    const cap = root.getObjectByName('补_三色灯_顶盖');
    const stem = root.getObjectByName('补_三色灯_立柱');
    const flange = root.getObjectByName('补_三色灯_法兰');
    if (!cap || !stem || !flange) { console.warn('[Twin] 三色灯调高：节点缺失'); return; }

    root.updateMatrixWorld(true);
    const box = (o) => new THREE.Box3().setFromObject(o);
    const kScale = new THREE.Vector3().setFromMatrixScale(cap.matrixWorld).y;   // root 归一化缩放 ≈ 2.386
    const MM = 0.00238555;

    const baseY = box(flange).min.y;                 // 法兰底面（不动）
    const topNow = box(cap).max.y;
    const topWant = baseY + H_MM * MM;
    const dWorld = topWant - topNow;                 // 需要抬升的世界高度（正=升，负=降）

    if (!stem.geometry.boundingBox) stem.geometry.computeBoundingBox();
    const gb = stem.geometry.boundingBox;
    const k0 = stem.scale.y;                         // 当前压缩比（加载时为 1）
    const hGeo = gb.max.y - gb.min.y;                // 几何本身高度（未缩放）

    // 已经等于目标高度（差 <0.5 mm）—— 不改几何，但把实测值记下来供 QA 读
    if (Math.abs(dWorld) < 0.0012) {
      this.lampDrop = {
        worldBefore: +topNow.toFixed(4), worldAfter: +topNow.toFixed(4),
        baseY: +baseY.toFixed(4), targetMM: H_MM, deltaMM: 0,
        stemMM: Math.round((hGeo * k0 * kScale) / MM),
        stemAfterMM: Math.round((hGeo * k0 * kScale) / MM),
        unchanged: true,
      };
      console.info('[Twin] 三色灯高度：已是目标 ' + H_MM + ' mm（顶面 ' + this.lampDrop.worldAfter +
        '，立柱 ' + this.lampDrop.stemMM + ' mm），未改动');
      return;
    }

    const dLocal = dWorld / kScale;                  // 换算到模型局部单位

    // ① 灯头四件整体平移
    for (const n of ['补_三色灯_绿', '补_三色灯_黄', '补_三色灯_红', '补_三色灯_顶盖']) {
      const o = root.getObjectByName(n);
      if (o) o.position.y += dLocal;
    }

    // ② 立柱：底面不动、沿 y 伸缩
    const bottomLocal = stem.position.y + gb.min.y * k0;   // 局部坐标下的柱底（保持不变）
    const k1 = Math.max(0.02, k0 + dLocal / hGeo);
    stem.scale.y = k1;
    stem.position.y = bottomLocal - gb.min.y * k1;   // 柱底仍在原处，顶部随伸缩移动

    root.updateMatrixWorld(true);
    this.lampDrop = {
      worldBefore: +topNow.toFixed(4),
      worldAfter: +box(cap).max.y.toFixed(4),
      baseY: +baseY.toFixed(4),
      targetMM: H_MM,
      deltaMM: Math.round(dWorld / MM),
      stemMM: Math.round((hGeo * k0 * kScale) / MM),
      stemAfterMM: Math.round((hGeo * k1 * kScale) / MM),
    };
    console.info('[Twin] 三色灯已调高 ' + this.lampDrop.deltaMM + ' mm：顶面 ' +
      this.lampDrop.worldBefore + ' → ' + this.lampDrop.worldAfter +
      '（目标总高 ' + H_MM + ' mm，法兰底 ' + this.lampDrop.baseY + '），立柱 ' +
      this.lampDrop.stemMM + ' → ' + this.lampDrop.stemAfterMM + ' mm');
  }

  /* ---------- 末端放置台整台换成用户给的 STL（第 105 轮 / 第 109 轮换「平面」版） ----------
   * 第 109 轮：用户要求「末端放置台 + 装在它上面的所有部件」**全部删除**（注意是所有），
   * 再按他新导出的 `末端放置台平面.STL` 在原位置重新装配（tools/plane_from_stl.js 预烘）。
   * 与第 105 轮的区别只有两条：
   *   ① 台面以上一律不留 —— 第 105 轮为了保住三块定位块加过 CEIL 2.1276 的上限，
   *      本轮撤掉这个上限，台体盒内的件一件不留；
   *   ② 台面上的配件（工装06 点胶阀座、工装89/90/91 三块定位块、整支回吸式点胶阀）
   *      全部下架 —— 判据盒盖不到 工装06（y 2.187~2.199）与点胶阀，所以按名字补一刀，
   *      点胶阀则在下面 buildDispenseValve 处直接不建（见 this.KEEP_VALVE）。
   * 用户明确说了「暂时先不管对前面建立的所有流程的影响」：流程三（点胶）此后没有实物阀，
   * 但 IK 目标点由 J6 算出（valveTip()），不会抛异常，只是画面上不再出现那支阀。
   * 要恢复点胶阀，把 viewer.js 构造函数里的 `this.KEEP_VALVE` 改成 true 即可。
   *
   * 为什么必须在合批之前撤旧件
   *   模型里这张台不是一个 mesh，而是 **49 个件**（全部材质 新_深灰件）：
   *     工作台_工装01  278,832 面  台板主体 + −x 侧两条腿
   *     工作台_工装08   16,382 面  台板腹下的小侧架
   *     工作台_工装61/64 各 2,204 面  +x 侧两条腿
   *     其余 45 件       共 16,105 面 台面上的螺钉 / 沉孔 / 定位凸台
   *   它们被 #buildBatches 烘进 BATCH_新_深灰件 之后就无法单独撤掉了，
   *   所以撤件必须发生在合批之前。
   *
   * 撤件判据：bbox 完全落在台体盒内 + 材质是 新_深灰件
   *   台体盒 = 台上件实测包围盒 x −0.9413~−0.0769 / y 1.6502~2.1274 / z 0.6526~1.0821
   *   外扩 20 mm 取包。这个判据不会误伤紧邻的件：
   *     · 工作台_台面01 / 台面03（台面与框架）横跨整张工作台 → 不完全在盒内 → 保留
   *     · 吸盘 / 夹爪（VAC_* / GRIP_*）此时还没建（FlowAction 在合批之后才 new）→ 不受影响
   *     · 工作台_工装06（点胶阀座，y 2.187~2.199）伸出盒顶 → 单独按名字补一刀（第 109 轮）
   *
   * 新台体照样挂在 this.scene 下、用场景世界坐标直接摆位（与吸盘位封板同一套口径），
   * 节点名沿用 工作台_工装01 —— ARM_LABELS 里「末端放置台」这条标签按这个名字 +
   * 相对锚点找它，包围盒与旧台逐位相同，落点一个像素都不用改。
   *
   * 旧吸盘 / 旧夹爪 / 台面上那块旧固定盘已由 tools/plate_from_stl.js 在离线阶段剔掉
   * （同一套判据），所以这里只需要把台体摆上去，#carve* 两个运行时挖除会跳过。
   */
  #replacePlaceTable() {
    const src = this.placeTableScene;
    if (!src) { console.warn('[Twin] 未拿到末端放置台 STL 资产：保留原模型台体'); return; }

    const B = { x0: -0.963, x1: -0.055, y0: 1.638, y1: 2.147, z0: 0.631, z1: 1.104 };
    // 台面上的配件（第 109 轮：跟台体一起下架）。工装06 是点胶阀座，b 盒顶 2.147 盖不到它
    // （y 2.187~2.199），只能按名字点；89/90/91 是三块定位块，盒内判据已经能盖到。
    const MOUNTED = /^工作台_工装(06|89|90|91)$/;
    const gone = [], hitList = [];
    let tris = 0;
    // 先收集、再统一摘 —— 不能在 traverse 里边遍历边 remove：父节点 children 数组会前移，
    // 紧接着的兄弟节点会被整段跳过（这一带 49 个件挨得很近，漏一个就漏一大块）。
    this.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = new THREE.Box3().setFromObject(o);
      const inBox = bb.min.x > B.x0 && bb.max.x < B.x1 && bb.min.y > B.y0 && bb.max.y < B.y1
        && bb.min.z > B.z0 && bb.max.z < B.z1;
      if (!inBox && !MOUNTED.test(o.name || '')) return;
      // 只撤 新_深灰件：这一带的其它材质件（台面 / 柜体）不可能完全落在盒内，加这层是保险
      const mn = (o.material && o.material.name) || '';
      if (mn && mn !== '新_深灰件') return;
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      gone.push(o.name);
      hitList.push(o);
    });
    for (const o of hitList) if (o.parent) o.parent.remove(o);
    // 已从场景摘掉的件 parent 变 null，直接从部件清单里剔干净（部件树 / 拾取 / 悬停都不再列出）
    this.meshes = this.meshes.filter(m => !!m.parent);
    if (!gone.length) { console.warn('[Twin] 末端放置台撤件：一个都没匹配到（坐标需复核）'); return; }

    // 摆上新台体
    const grp = new THREE.Group();
    grp.name = 'PLACE_TABLE';
    src.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = true;
      o.userData.noBatch = true;                    // 单件大网格，不进合批，保持独立可拾取
      o.userData.cn = '末端放置台';
      o.userData.matOriginal = o.material;
      o.userData.emissiveOriginal = o.material.emissive ? o.material.emissive.clone() : null;
      grp.add(o);
      if (this.meshes) this.meshes.push(o);
    });
    this.scene.add(grp);
    this.placeTable = grp;
    this.placeTableSTL = true;
    src.updateMatrixWorld(true);
    const nb = new THREE.Box3().setFromObject(grp);
    console.info('[Twin] 末端放置台（平面版）已装配：撤掉旧台体与台上配件 ' + gone.length + ' 件 / ' + tris
      + ' 个三角面，新台体 ' + (grp.children[0] && grp.children[0].geometry.index
        ? grp.children[0].geometry.index.count / 3 : 0) + ' 面，包围盒 '
      + nb.min.toArray().map(v => v.toFixed(4)).join(',') + ' ~ '
      + nb.max.toArray().map(v => v.toFixed(4)).join(','));
  }

  /* ---------- 夹爪静置装进最右侧空位（第 111 轮） ----------
   * 用户给「D:/WorkBuddy/芯片/夹爪.STL」（与第 105 轮那份 MD5 完全一致），要求
   * 「通过精准对点位，从上往下装进末端放置台最右边的空位」，并强调位置以截图为准。
   *
   * 摆位全部在离线阶段烘进顶点（tools/grip_seat_from_stl.js）：
   *   TX = 283.5 mm —— 夹爪顶板中心 x 25 → 右侧空位中心 x 308.5
   *   TY = TZ = 0  —— x/z/y 与末端放置台本就是同一套 CAD 坐标
   * 依据（实测，不是估的）：
   *   · 右侧空位 = 跑道形沉槽 x 276~340 / z 486~584 / 深 13 mm，中央贯通孔 x 280~338 / z 518~558，
   *     两枚 φ6 定位销 (x≈309, z≈505)、(x≈309, z≈565)，销顶齐台面；
   *   · 旧台（末端放置台.STL）上那具 Ø48 圆凸台，第 108 轮实测圆心世界 (x −0.205, z 0.8675)
   *     = 本坐标系 (308.5, 535.70)、顶 2.1274 —— 与夹爪顶部圆盘的圆心、顶面 (2.1274) 完全重合，
   *     说明该夹爪原本就装在最右侧这一位；
   *   · 夹爪最低点 1.7958 与第 108 轮在台板腹下扫到的悬垂件 y 1.79~1.95 / z 0.772~0.796 吻合。
   * 所以本轮是「复原它本来的装配位置」，不是重新找地方摆。
   *
   * 挂 this.scene（与 BATCH_* 同层），noBatch + 独立 userData.cn —— 可单独拾取、
   * 会进部件树，但**不进合批**，也不会被流程动画带着走。
   */
  #addGripSeated() {
    const src = this.gripSeatScene;
    if (!src) { console.warn('[Twin] 未拿到夹爪静置资产：末端放置台最右侧空位保持为空'); return; }
    const grp = new THREE.Group();
    grp.name = 'GRIP_SEATED';
    src.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = true;
      o.userData.noBatch = true;
      o.userData.cn = '夹爪';
      o.userData.matOriginal = o.material;
      o.userData.emissiveOriginal = o.material.emissive ? o.material.emissive.clone() : null;
      grp.add(o);
      if (this.meshes) this.meshes.push(o);
    });
    this.scene.add(grp);
    this.gripSeated = grp;
    src.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(grp);
    const tri = grp.children.reduce((s, o) => s + (o.isMesh && o.geometry
      ? (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3) : 0), 0);
    this.#splitGripJaws();                 // 【第 115 轮】拆出两片可动爪指
    console.info('[Twin] 夹爪已装进末端放置台最右侧空位：' + grp.children.length + ' 件 / ' + tri + ' 面，包围盒 '
      + bb.min.toArray().map(v => v.toFixed(4)).join(',') + ' ~ '
      + bb.max.toArray().map(v => v.toFixed(4)).join(',')
      + '（夹爪顶 ' + bb.max.y.toFixed(4) + '，台面 2.1202，高出 '
      + ((bb.max.y - 2.1202) / (this.normalizeScale || 1) * 1000).toFixed(1) + ' mm）');
  }

  /* ---------- 第 115 轮：把台上那只夹爪拆成「本体 + 两片爪指」 ----------
   * 用户要求（截图 Clipboard_Screenshot-1.png）：法兰把夹爪**放进 / 取出**末端放置台时，
   * 两片爪指是**向内收缩**的，否则爪指会从台板里穿出来（穿模）；真正夹取物体时，
   * 两片爪指要有明显的内外伸缩行程。
   *
   * grip_seated.glb 是 STL 直出的**整块网格**（70 092 面 / 270 个连通块），爪指与本体
   * 在拓扑上并不相连，所以可以按连通块拆开单独驱动：
   *   · 本体底面（爪指挂接面）= 台面下 80 mm（实测 y −80 mm 那一层）；
   *   · 两根指体 Φ10×56、4 块深色爪垫、以及指尖那几片钣金，**整块**都在这条面以下，
   *     且中心偏离轴线 |z| > 20 mm → 判为爪指，按中心 z 的正负分给 N / P；
   *   · 其余（Φ48 顶盘、50×80 底板、四角螺栓台、本体、挂边）一律归本体。
   * 三块**共用同一套顶点属性**、只各带自己的 index，所以拆分不增加显存；
   * 位移放在 object.position 上，绕本体局部 ±z 平移（爪指就等于在挂边上滑动）。
   */
  #splitGripJaws() {
    const grp = this.gripSeated;
    if (!grp) return;
    grp.updateMatrixWorld(true);

    const S = 2.386016545956327e-3;
    const TABLE_TOP = 2.1202;
    const PALM_Y = TABLE_TOP - 80 * S;        // 本体底面（爪指挂接面）
    const LIMIT_Y = PALM_Y + 0.0006;          // 只收「整块都在此面以下」的连通块
    const MIN_Z = 27 * S;                     // 距轴线 27 mm 以外才算爪指（指身 31~39，根部台肩 21~31 归本体）

    const src = [];
    grp.traverse(o => { if (o.isMesh) src.push(o); });
    // 夹爪轴线（世界 z）：整件在 z 上左右对称，包围盒中心就是轴线
    const bbAll = new THREE.Box3().setFromObject(grp);
    const AXIS_Z = (bbAll.min.z + bbAll.max.z) / 2;

    const body = new THREE.Group(); body.name = 'GRIP_BODY';
    const jawN = new THREE.Group(); jawN.name = 'GRIP_JAW_N';
    const jawP = new THREE.Group(); jawP.name = 'GRIP_JAW_P';
    body.userData.cn = '夹爪'; jawN.userData.cn = '夹爪·爪指'; jawP.userData.cn = '夹爪·爪指';

    const v = new THREE.Vector3();
    let nJawTri = 0, nBodyTri = 0;
    const zr = { N: [1e9, -1e9], P: [1e9, -1e9], B: [1e9, -1e9] };   // 各组 z 跨度（世界）

    for (const m of src) {
      const geo = m.geometry, pos = geo.attributes.position;
      const N = pos.count, idx = geo.index;
      const par = new Int32Array(N);
      for (let i = 0; i < N; i++) par[i] = i;
      const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
      if (idx) {
        const ia = idx.array;
        for (let t = 0; t < ia.length; t += 3) { uni(ia[t], ia[t + 1]); uni(ia[t + 1], ia[t + 2]); }
      } else {
        for (let t = 0; t < N; t += 3) { uni(t, t + 1); uni(t + 1, t + 2); }
      }

      // 逐连通块统计世界包围盒
      const info = new Map();
      for (let i = 0; i < N; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const r = find(i);
        let c = info.get(r);
        if (!c) { c = { n: 0, miny: 1e9, maxy: -1e9, minz: 1e9, maxz: -1e9, sz: 0 }; info.set(r, c); }
        c.n++;
        if (v.y < c.miny) c.miny = v.y;
        if (v.y > c.maxy) c.maxy = v.y;
        if (v.z < c.minz) c.minz = v.z;
        if (v.z > c.maxz) c.maxz = v.z;
        c.sz += v.z;
      }
      const kind = new Map();
      for (const [r, c] of info) {
        const cz = c.sz / c.n - AXIS_Z;              // 相对轴线
        const isJaw = (c.maxy < LIMIT_Y) && Math.abs(cz) > MIN_Z;
        const k = isJaw ? (cz > 0 ? 'N' : 'P') : 'B';
        kind.set(r, k);
        if (c.minz < zr[k][0]) zr[k][0] = c.minz;
        if (c.maxz > zr[k][1]) zr[k][1] = c.maxz;
      }

      // 按归属重排 index（三角形整块跟着走）
      const iB = [], iN = [], iP = [];
      const tri = idx ? idx.count : N;
      for (let t = 0; t < tri; t += 3) {
        const a = idx ? idx.array[t] : t;
        const b = idx ? idx.array[t + 1] : t + 1;
        const c = idx ? idx.array[t + 2] : t + 2;
        const k = kind.get(find(a)) || 'B';
        const dst = k === 'N' ? iN : (k === 'P' ? iP : iB);
        dst.push(a, b, c);
      }
      nJawTri += (iN.length + iP.length) / 3;
      nBodyTri += iB.length / 3;

      const mk = (name, arr, target) => {
        const g2 = new THREE.BufferGeometry();
        for (const k in geo.attributes) g2.setAttribute(k, geo.attributes[k]);
        g2.setIndex(arr);
        /* 三块共用同一套顶点属性 → computeBoundingBox() 会退化成「整件」尺寸，
         * 这里按 index 子集精确算，否则视锥剔除不准、也量不出爪指真实 z 跨度。 */
        const bb = new THREE.Box3();
        const tmp = new THREE.Vector3();
        for (let i = 0; i < arr.length; i++) {
          tmp.fromBufferAttribute(pos, arr[i]);
          bb.expandByPoint(tmp);
        }
        g2.boundingBox = bb;
        g2.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
        const mesh = new THREE.Mesh(g2, m.material);
        mesh.name = name;
        mesh.castShadow = m.castShadow; mesh.receiveShadow = m.receiveShadow;
        mesh.userData = { ...m.userData };
        target.add(mesh);
        if (this.meshes) {
          const at = this.meshes.indexOf(m);
          if (at >= 0) this.meshes.splice(at, 1, mesh); else this.meshes.push(mesh);
        }
        return mesh;
      };
      mk(m.name, iB, body);                              // 本体沿用原名（标签/部件树还认它）
      mk(m.name + '_JAW_N', iN, jawN);
      mk(m.name + '_JAW_P', iP, jawP);

      if (m.parent) m.parent.remove(m);
      const at = this.meshes ? this.meshes.indexOf(m) : -1;
      if (at >= 0) this.meshes.splice(at, 1);
      m.geometry = null;
    }

    grp.add(body); grp.add(jawN); grp.add(jawP);

    /* 爪指的自然位置与「能穿过台面孔」的收拢量，全部由几何反算，不写死：
     * 最右位贯穿孔（第 115 轮射线实测）相对席位居中轴 z −16 ~ +20 mm、x ±37 mm，
     * 两侧各有一枚凸到台面的 φ6 定位销（z ≈ ±30）。爪指收拢后 z 跨度必须落进孔内。 */
    jawN.updateMatrixWorld(true); jawP.updateMatrixWorld(true);
    const AZ = AXIS_Z;                              // 夹爪轴线（世界 z）
    const HOLE_LO = -16 * S, HOLE_HI = 20 * S;      // 贯穿孔相对轴线的 z 范围（z −16 ~ +20 mm）
    const dN = HOLE_HI - (zr.N[1] - AZ);             // N 侧允许的最大外移（≤0）
    const dP = (zr.P[0] - AZ) - HOLE_LO;             // P 侧允许的最大外移（≤0）
    const dTuck = Math.min(dN, dP, 0) - 0.0006;      // 再收 0.6 mm 留余量

    this.gripJaw = {
      n: jawN, p: jawP,
      half0: 30.4 * S,                 // 自然半内距（世界）
      zN: [zr.N[0] - AZ, zr.N[1] - AZ],   // 相对轴线（米）
      zP: [zr.P[0] - AZ, zr.P[1] - AZ],
      dTuck,                           // 收拢时的平移量（负 = 向轴线）
      gapNow: null,
      gapTuckMM: (30.4 + dTuck / S) * 2,
    };
    console.info('[Twin] 夹爪爪指已拆出：本体 ' + nBodyTri + ' 面 / 爪指 ' + nJawTri
      + ' 面；自然内距 ' + (this.gripJaw.half0 * 2 / S).toFixed(1) + ' mm，'
      + '收进台面孔的内距 ' + this.gripJaw.gapTuckMM.toFixed(1) + ' mm（孔 z −16~+20），'
      + '爪指 z 跨度 N [' + ((zr.N[0] - AZ) / S).toFixed(1) + ',' + ((zr.N[1] - AZ) / S).toFixed(1)
      + '] / P [' + ((zr.P[0] - AZ) / S).toFixed(1) + ',' + ((zr.P[1] - AZ) / S).toFixed(1) + '] mm');
  }

  /** 【第 115 轮】设置台上那只夹爪的爪指内距（真实 mm）；负值/NaN 忽略 */
  setGripJawGap(mm) {
    const j = this.gripJaw;
    if (!j || !(mm === mm)) return;
    const S = 2.386016545956327e-3;
    const d = (mm * 0.5) * S - j.half0;         // 相对自然位的内移量
    j.n.position.z = d;
    j.p.position.z = -d;
    j.gapNow = mm;
  }

  /* ---------- 吸盘装进末端放置台**中间**的空位（第 112 轮） ----------
   * 用户把 D:/WorkBuddy/芯片/吸盘.stl（与第 105 轮 models/cup_src.stl MD5 完全一致）装回台上，
   * 明确要求「装到末端放置台的中间空位、从上面往下按定位点放进去、不是连在台板下面」。
   *
   * 【位置怎么定的】tools/cup_seat_from_stl.js 在烘制阶段就把平移量乘进顶点：
   *   TX 184.15 / TY 0.3 / TZ 0
   * 依据（tools/qa/_scratch/round112/_hmap.js、_center.js、_fit.js，1 mm 高度图）：
   *   · 中间位坑口外沿 x 178~242 / z 486~586 → 中心 (209.3, 537.0)
   *   · 坑底平面 x 186~232 / z 496~577 → 中心 (209, 536.5)，标高 −12（45° 斜壁、无台阶）
   *   · 中央通孔 x 188~230 / z 512~562 → 中心 (209, 537)，完全贯穿（吸盘腹下部分从这里下去）
   *   · 两枚 φ6 定位销 (208.8, 507) / (209.0, 567)，销顶 = 台面标高
   *   · 吸盘轴线 (25.00, 537.00) → TX = 209.15 − 25.00 = 184.15，TZ = 0
   *   · TY：干涉求解显示 ty=0 时吸盘底板正好落在坑底 −12.0（最小间隙 0.00 mm），
   *     即这份 STL 的 y 本来就是「坐到坑底」的标高；抬 0.3 mm 只为避开共面 z-fighting。
   *
   * 【交叉验证】按这个位置摆出来的轴线：世界 x −0.4423 / z 0.8706，
   * 与第 105 轮在旧台上实测的吸盘圆柱轴心（−0.4425 / 0.871）差 0.2 / 0.4 mm。
   * 也就是说这不是「另找地方摆」，而是复原它原本的装配位置，而这个位置正好是中间那位。
   *
   * 挂 this.scene（与 BATCH_* 同层），noBatch + 独立 userData.cn —— 可单独拾取、
   * 进部件树，但不进合批，也不会被流程动画带着走。
   */
  #addCupSeated() {
    const src = this.cupSeatScene;
    if (!src) { console.warn('[Twin] 未拿到吸盘静置资产：末端放置台中间空位保持为空'); return; }
    const grp = new THREE.Group();
    grp.name = 'CUP_SEATED';
    // 【坑】不能在 src.traverse() 里边遍历边 grp.add(o) —— add 会把 o 从 src.children 摘走，
    // 数组前移，紧接着的兄弟节点就被整段跳过（第 105 轮撤件时踩过一次）；更糟的是 Three 的
    // traverse 内部缓存了 children.length，前移后 children[i] 会变成 undefined 直接抛
    // 「Cannot read properties of undefined (reading 'traverse')」。
    // 这份 GLB 有两个子件（铝件 + 橡胶吸嘴），所以必须先收集、再统一挂。
    const hitList = [];
    src.traverse(o => { if (o.isMesh) hitList.push(o); });
    for (const o of hitList) {
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = true;
      o.userData.noBatch = true;
      o.userData.cn = '吸盘';
      o.userData.matOriginal = o.material;
      o.userData.emissiveOriginal = o.material.emissive ? o.material.emissive.clone() : null;
      grp.add(o);
      if (this.meshes) this.meshes.push(o);
    }
    this.scene.add(grp);
    this.cupSeated = grp;
    src.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(grp);
    const tri = grp.children.reduce((s, o) => s + (o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3), 0);
    console.info('[Twin] 吸盘已装进末端放置台中间空位：' + grp.children.length + ' 件 / ' + tri + ' 面，包围盒 '
      + bb.min.toArray().map(v => v.toFixed(4)).join(',') + ' ~ '
      + bb.max.toArray().map(v => v.toFixed(4)).join(',')
      + '（吸盘顶 ' + bb.max.y.toFixed(4) + '，台面 2.1202，高出 '
      + ((bb.max.y - 2.1202) / (this.normalizeScale || 1) * 1000).toFixed(1) + ' mm）');
  }

  /* ---------- 末端放置台腹下那组「吸盘」：从合批网格里挖掉（第 71 轮） ----------
   * 流程二要让法兰盘去「吸取吸盘」再放回，所以这组吸盘必须是**可以单独搬走**的件。
   * 但它是 工作台_工装01（台板 + 四条腿 + 腹下吸盘）这个复合 mesh 的一部分，
   * 无法单独隐藏/移动 → 与盒子台格位凸台同一套处理：
   * 把落在吸盘包围盒里的三角面从合批网格里剔掉，再由 FlowAction 的 FLOW_VAC 替身顶上。
   *
   * 实测（probe_cup_tris.js 质心统计）：
   *   吸盘组 2980 个三角形，质心 x −0.4712~−0.4144 / y 1.8758~2.0450 / z 0.8181~0.9230
   *   （Φ24 吸嘴 + Φ12 颈 + U 形抱箍 + 短行程气缸，整组吊在台板腹下）
   * 台板本体在 y 2.0797~2.1274，所以上限取 2.050 绝不会伤到板。
   * 紧邻的流程一件「夹爪」（x −0.249~−0.137）不在范围内，不受影响。
   */
  #carveVacuumCup() {
    // 第 105 轮：整台已换成 STL 重建件，旧吸盘 / 旧固定盘在 tools/plate_from_stl.js 里
    // 就用同一套判据剔掉了，这里不用再挖（此时 BATCH 里已经没有这张台的任何三角面）。
    if (this.placeTableSTL) {
      console.info('[Twin] 末端放置台为 STL 重建件：旧吸盘与旧固定盘已在离线阶段剔除，跳过运行时挖除');
      return;
    }
    // 第 101 轮：吸盘换成用户给的 STL 真几何后，挖除范围改成「以吸盘轴线为心的竖直圆柱」，
    // 而不是原来的矩形盒 —— 旧件是 Ø56 的圆法兰，矩形盒（x 半宽只有 0.0325）在 x 方向
    // 盖不住它的边缘，会沿台板下表面留一圈残片；Y 上限也从 2.050 抬到 2.0795（台板下表面
    // 实测就在 y=2.0800，393 个水平面片全部落在这一层），把旧件的顶段一起清掉。
    const AX = -0.4425, AZ = 0.871;    // 吸盘轴线（FLOW_VAC 的 VAC_POS.x / .z）
    const R = 0.070;                   // 挖除半径：旧件最大 r 0.0594，留 10 mm 余量
    const Y0 = 1.870, Y1 = 2.0795;     // 1.870 = 旧吸嘴面上方 44 mm；2.0795 = 台板下表面下方 0.5 mm

    /* 【第 104 轮】旧件的「固定盘」——台面上凸起 3.3 mm 的那块环形安装板
     * （用户截图里带四个 M 沉孔、中间一个 27×27 方孔、孔壁带竖向细纹的那块）。
     * 实测（0.5 mm 分层 + 3 mm 网格）：
     *   · 顶面 y 2.1274（凸出台面 2.1195 约 3.3 mm）
     *   · 板体一路向下贯通整个台板厚度，底就是台板下表面 2.0797
     *   · 外轮廓 x −0.510~−0.375 / z 0.795~0.945（约 56 × 63 mm 圆角矩形）
     *   · 中心 27.4 × 27.4 mm 竖直通孔（每 0.5 mm 层稳定 720 个面 —— 就是截图里的竖纹）
     *   · 四角各有一根 M 沉头螺柱，从顶面一直伸到板底
     * 第 101 轮只挖到 2.0795，这块板整块留在了台面上；用户这次点名要删。
     * 盒子取「板体外轮廓内侧 0.5 mm」：挖完边界正好落在板与台面原本的台阶线上，
     * 不会把台面切出锯齿，也不会在台面上豁口子。 */
    const BD = { x0: -0.5095, x1: -0.3755, z0: 0.7955, z1: 0.9445, y0: 2.0790, y1: 2.1278 };
    const OLD = (typeof window !== 'undefined') && window.__CUP104_OLD;   // 取证开关：跳过「删旧盘」
    this.root.updateMatrixWorld(true);
    let cut = 0, cutCyl = 0, cutBoard = 0;
    this.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const m = o.matrixWorld;
      const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
      const keep = [];
      let n = 0;
      const inBox = (v) => v.x > BD.x0 && v.x < BD.x1 && v.z > BD.z0 && v.z < BD.z1
        && v.y > BD.y0 && v.y < BD.y1;
      for (let i = 0; i < idx.count; i += 3) {
        const i0 = idx.getX(i), i1 = idx.getX(i + 1), i2 = idx.getX(i + 2);
        a.fromBufferAttribute(pos, i0); b2.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
        ctr.set((a.x + b2.x + c.x) / 3, (a.y + b2.y + c.y) / 3, (a.z + b2.z + c.z) / 3).applyMatrix4(m);
        const r = Math.hypot(ctr.x - AX, ctr.z - AZ);
        const inCyl = r < R && ctr.y > Y0 && ctr.y < Y1;
        // 固定盘用「三顶点全在盒内」—— 边界上的三角形整片留下，切口落在原有棱线上，
        // 不会出现斜切的锯齿/翘片（质心判据会切一半，渲染出来就是一圈毛刺）。
        const inBoard = !OLD && inBox(a) && inBox(b2) && inBox(c);
        if (inCyl || inBoard) {
          n++;
          if (inCyl) cutCyl++; else cutBoard++;
        } else keep.push(i0, i1, i2);
      }
      if (!n) return;
      g.setIndex(keep);
      g.computeBoundingBox(); g.computeBoundingSphere();
      cut += n;
    });
    if (!cut) { console.warn('[Twin] 吸盘挖除：没有剔到三角面（坐标需复核）'); return; }
    this.scene.updateMatrixWorld(true);
    console.info('[Twin] 末端放置台腹下吸盘已挖除：剔除 ' + cut + ' 个三角面'
      + '（本体 ' + cutCyl + ' + 旧固定盘 ' + cutBoard + '，第 106 轮起不再补新件）');
  }

  /* ---------- 末端放置台腹下那具「夹爪」：挖掉模型自带的旧件（第 102 轮） ----------
   * 旧件不在 工作台_工装01 里，而是并进了合批网格 BATCH_新_深灰件（tools/qa/_grip102_hist.js
   * 实测：那一带 27006 个三角面全部属于这一个网格，工装01 里一个都没有）。
   * 实测轮廓（5 mm 一格的面格直方图）：
   *   沿 x 从 −0.245 到 −0.145（两侧立轨各约 20 mm 宽），沿 z 从 0.855 到 0.975
   *   （两只爪指分别在 z 0.86~0.88 与 0.94~0.965），顶面就贴在台板下表面 2.0745。
   * 挖除盒按这个轮廓外扩 10 mm；四边都留了余量避开：
   *   台腿（x ≈ −0.11、z ≈ 1.04）、台板本体（y ≥ 2.0745）、吸盘（z < 0.80）—— 都不在盒里。
   */
  #carveGripperTool() {
    // 第 105 轮：同上 —— 旧夹爪已在 tools/plate_from_stl.js 里离线剔除。
    if (this.placeTableSTL) {
      console.info('[Twin] 末端放置台为 STL 重建件：旧夹爪已在离线阶段剔除，跳过运行时挖除');
      return;
    }
    const B = { x0: -0.272, x1: -0.140, y0: 1.7400, y1: 2.0745, z0: 0.8450, z1: 0.9850 };
    this.root.updateMatrixWorld(true);
    let cut = 0;
    this.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const m = o.matrixWorld;
      const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
      const keep = [];
      let n = 0;
      for (let i = 0; i < idx.count; i += 3) {
        const i0 = idx.getX(i), i1 = idx.getX(i + 1), i2 = idx.getX(i + 2);
        a.fromBufferAttribute(pos, i0); b2.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
        ctr.set((a.x + b2.x + c.x) / 3, (a.y + b2.y + c.y) / 3, (a.z + b2.z + c.z) / 3).applyMatrix4(m);
        if (ctr.x > B.x0 && ctr.x < B.x1 && ctr.y > B.y0 && ctr.y < B.y1 && ctr.z > B.z0 && ctr.z < B.z1) n++;
        else keep.push(i0, i1, i2);
      }
      if (!n) return;
      g.setIndex(keep);
      g.computeBoundingBox(); g.computeBoundingSphere();
      cut += n;
    });
    if (!cut) { console.warn('[Twin] 夹爪挖除：没有剔到三角面（坐标需复核）'); return; }
    this.scene.updateMatrixWorld(true);
    console.info('[Twin] 末端放置台腹下夹爪已挖除：剔除 ' + cut + ' 个三角面（第 106 轮起不再补新件）');
  }

  /* ---------- 第 106 轮：模型自带的「补_夹爪_*」九件也从拾取清单里摘掉 ----------
   * 这九件是原始 GLB 里挂在 J6 法兰上的那只气爪（补_夹爪_蓝色本体 / 法兰 / 导向块 /
   * 过渡块 / 气管接头 / 指±1 / 爪头±1），第 71 轮起就被 visible=false 藏起来、改由流程里的
   * 替身承担，但一直还留在 viewer.meshes 里 —— 也就是说部件树的「机械臂本体」组里还挂着
   * 九行名叫「夹爪」的条目，鼠标扫过去也能选中一个看不见的东西。
   * 本轮用户要求「不能有任何残留」，所以：
   *   · 对象本身**留在场景图里**（gripPoint() 要用 爪头±1 的世界包围盒算爪口中心，
   *     流程一/六/八 把盒子挂上去靠的就是这个点，删掉对象会在 setGrip 时抛异常）；
   *   · 从 viewer.meshes 摘掉 → 部件树不再列、射线也拾不到；
   *   · visible 强制 false，配合 FlowAction 里 setGripMounted 的 toolsRemoved 判断，
   *     流程里再也不会把这只旧气爪显示出来。 */
  #retireArmGripper() {
    const gone = [];
    this.meshes = this.meshes.filter(m => {
      const hit = /^补_夹爪/.test(m.name || '');
      if (hit) { m.visible = false; gone.push(m.name); }
      return !hit;
    });
    if (gone.length) {
      console.info('[Twin] 机械臂原配气爪 ' + gone.length + ' 件已退出拾取清单（对象保留供流程算爪口，永久隐藏）');
    }
  }

  /* ---------- 盒子台格位开挖：把第二/第三格 GLB 自带的深灰定位凸台挖掉 ----------
   * 实测（tools/qa/probe_layers.js 竖射线逐层）：
   *   第一格 x=+0.3004：格内只有浅坑，坑底 2.0558、台面 2.0680 → 盒子坐 2.0678，只露约 6 mm
   *   第二格 x=+0.1107：格内还长着一只 114.5 mm 高的深灰定位凸台（工装143 顶面 2.1823）
   *   第三格 x=−0.0802：同上（工装142 顶面 2.1823）
   * 凸台与盒子同为深灰，在屏幕上就是「格子里还有一只盒子」；第三格再叠上流程盒，
   * 就成了用户看到的「两只叠一起、夹走一只还剩一只」。
   * 做法：把合批网格里「落在格位足迹内、台面以上」的三角面剔掉（只剔凸台本体，
   *      台面的大三角面质心远在格位之外，不会被误伤），再补一块浅灰底板封住开口，
   *      底板顶面 2.0558 = 第一格坑底高度 → 三格从此同构。
   */
  /**
   * 【第 142 轮】摄像头 1 的安装座绕立柱竖轴转开 90° —— 让机器人腕部壳体从它旁边走过去。
   *
   * 现象（用户截图）：下料/搬运时，白色腕部壳体（IRB_J4_WRIST，那个钟形罩）与摄像头 1
   * 的支架「始终」咬在一起，看着像穿模。
   *
   * 实测（tools/qa/probe142p/r/w，世界米）：
   *   · 取盒位 TCP (0.916, 2.129, 0.760)，工具轴竖直 → 腕心恒在 (0.916, 2.616, 0.760)，
   *     两者相差 487 mm，是「法兰→夹爪」这段固定长度 —— **这个点没有任何姿态自由度**；
   *   · 钟形罩在该高度是 φ320~400 的锥壳：y 2.58 时 x 跨 0.711~1.075，y 2.72 时 x 跨 0.574~1.027；
   *   · 摄像头那一整件（底座圆法兰 + 立柱 + 横臂 + 相机盒）实测包围盒
   *     x 0.987~1.197 / y 2.581~2.819 / z 0.700~0.820，就卡在钟罩的口里，
   *     面间距只有 0.3~1.3 mm（probe142r 逐帧扫 3.6 万帧，流程一/二/四/八共 6 个窗口）。
   *
   * 为什么不能靠「调机器人角度」解决：
   *   保住 TCP（盒子在带面上、夹爪要垂直下爪）+ 工具轴竖直，这两条一共 5 个约束，
   *   而这条臂在这一段只有 j1/j2/j3/j5 四个自由度（j4 恒 0、j6 = j1 用来锁夹爪朝向），
   *   姿态是被唯一确定的。probe142w 把「绕 TCP 俯仰」两个方向各扫到 16°：
   *   12° 才 12 mm、14° 才 28 mm，而 12° 的倾斜会让 L 形夹爪的上压板扎进盒子顶面 14 mm
   *   —— 那是「引起其它问题」，用户明确不许。
   *   底座本身挂在 40×40 立柱（中心 x 1.170 / z 0.760，y 2.0~3.106）上、悬臂伸出 200 mm，
   *   x 方向再让就撞立柱、z 方向本来就没地方 —— 它能做的调节只有「沿立柱上滑」和「绕立柱转位」。
   *
   * 先试了上滑 280 mm：失败。这条壳体的 +x 面从 y 2.55 竖直延伸到 y 2.90，上移后新位置
   *   （y 2.861）仍旧贴着壳壁，实测面间距还是 0.4 mm（verify142 第一版）。
   * 改成绕立柱转位：probe142x 从 (1.05, 0.76) 垂直下打，底座 2.581 以下直到带面 2.007 全空 ——
   *   它不站在横梁上，夹块是唯一支承，所以「绕竖轴转」在物理上是合法的调节。
   *
   * 做法：把这一坨三角面（三个顶点都落在 ROI 内的才算；竖直立柱的长三角形顶点跨出 ROI，
   *   天然不会被选中）绕 (1.170, 0.760) 的竖轴转 −90°。悬臂从 −x 摆到 +z，
   *   整件到取件轴（0.916, 0.760）的距离由 0.135 m 变成 0.27 m 开外。
   * 实测（probe142y 绕竖轴扫 −120°~+120°）：原姿态 1.0 mm，−75°/−90° 之后 64~66 mm。
   *
   * 注意：只转顶点、**不重算法线**（旋转是刚体变换，法线随旋转矩阵走的是同一套；
   *   而 computeVertexNormals 会把整批 21.5 万顶点的平滑法线重排，铝型材高光会变）；
   *   包围盒/包围球必须重算，否则视锥剔除会出错。
   */
  #liftCamBracket() {
    const ROI = { x0: 0.960, x1: 1.250, y0: 2.530, y1: 2.870, z0: 0.660, z1: 0.870 };
    const CX = 1.170, CZ = 0.760;      // 立柱轴线（40×40 型材，中心）
    const TH = -Math.PI / 2;           // −90°：悬臂从 −x 摆到 +z
    const CO = Math.cos(TH), SI = Math.sin(TH);
    const v = new THREE.Vector3();
    let verts = 0, tris = 0;
    const bb = new THREE.Box3();

    this.scene.updateMatrixWorld(true);
    this.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      /* 只处理世界矩阵＝单位阵的合批（世界坐标 == 局部坐标） */
      const e = o.matrixWorld.elements;
      const ident = Math.abs(e[0] - 1) < 1e-6 && Math.abs(e[5] - 1) < 1e-6 && Math.abs(e[10] - 1) < 1e-6
        && Math.abs(e[12]) < 1e-6 && Math.abs(e[13]) < 1e-6 && Math.abs(e[14]) < 1e-6;
      if (!ident) return;

      const hit = new Set();
      for (let i = 0; i < idx.count; i += 3) {
        let ok = true;
        for (let k = 0; k < 3; k++) {
          v.fromBufferAttribute(pos, idx.getX(i + k));
          if (v.x < ROI.x0 || v.x > ROI.x1 || v.y < ROI.y0 || v.y > ROI.y1 || v.z < ROI.z0 || v.z > ROI.z1) { ok = false; break; }
        }
        if (!ok) continue;
        tris++;
        for (let k = 0; k < 3; k++) hit.add(idx.getX(i + k));
      }
      if (!hit.size) return;
      for (const i of hit) {
        const x = pos.getX(i), z = pos.getZ(i);
        bb.expandByPoint(v.set(x, pos.getY(i), z));
        pos.setX(i, CX + (x - CX) * CO - (z - CZ) * SI);
        pos.setZ(i, CZ + (x - CX) * SI + (z - CZ) * CO);
      }
      pos.needsUpdate = true;
      g.computeBoundingBox(); g.computeBoundingSphere();
      verts += hit.size;
    });

    if (!verts) { console.warn('[Twin] 摄像头 1 安装座转位：没有匹配到顶点（ROI 可能要复核）'); return; }
    const f = n => n.toFixed(3);
    console.info('[Twin] 摄像头 1 安装座绕立柱转 −90°：' + tris + ' 面 / ' + verts + ' 顶点，原包围盒 '
      + [f(bb.min.x), f(bb.min.y), f(bb.min.z)].join(',') + ' ~ '
      + [f(bb.max.x), f(bb.max.y), f(bb.max.z)].join(','));
  }

  /* ============================================================
   * 摄像头组上色（第 160 轮：两台相机上黑；第 161 轮：摄像头2 的挡板蓝）
   * ------------------------------------------------------------
   * 第 160 轮用户给了两张截图：一张是「立柱 + 横臂 + 柱顶方块 + 底部圆法兰」的 T 形
   * 支架，一张是从横梁下面垂下来的小圆柱（两道环槽 + 顶法兰），要求两件做成黑色。
   * 第 161 轮又给一张宽扁板（两端圆角各两孔、板面分三段），指明它是
   * 「传送带2 上方摄像头的挡板」，颜色应为蓝色。
   *
   * 对应关系（第 69 轮标签已定，本轮未改；世界坐标均为第 151 轮整机掉头后）：
   *   摄像头       = 工作台_工装67，1562 面，549×1456×358（40×40 立柱 + 悬臂 + 相机盒 + Φ 底座法兰）
   *   摄像头2      = 工作台_工装41，3330 面，68×119×70（Φ68 圆柱机身 + 顶法兰 + 下沿环槽），
   *                  世界 bbox x −2.2133~−2.1438 / y 2.4092~2.5283 / z −0.0223~0.046
   *   摄像头2 挡板 = 工作台_工装49，2364 面，430×72×38 的横向宽扁板，
   *                  x −2.3902~−1.9608 / y 2.5641~2.6359 / z 0.0148~0.0531，
   *                  正压在相机2 上方、横跨门框；两端圆角 + 各两枚安装孔、板面两道拼缝
   *                  —— 与用户 144×24 px 的挡板截图（宽高比 6:1）逐项吻合。
   * 不是它的：工装14（相机2 的 73×146×72 夹持座，深灰）、工装66（门框竖板）、
   *          工装20（相机下方 421×91×179 的托板）。probe161a 四向射线与 probe161c
   *          逐件染色核实过，别顺手把门框一起染蓝。
   *
   * 三件都已烘进批次（结构铝 / 深灰件），原件 visible=false —— 直接改材质对批次无效，
   * 所以整件从批次里「切」出来，做成独立网格再上色。
   *
   * 为什么可以精确切（不用包围盒猜）：
   *   合批是按 this.meshes 顺序拼接的，#buildBatches 已把每件的三角面区间写进
   *   userData.batchSpan。摄像头2上方紧顶着横梁、挡板又贴着夹持座，按包围盒框选
   *   一定会把邻件带进来（probe160a 实测：工装41 的包围盒里落着 3816 面，
   *   而它自己只有 3330 面），按区间取就一面不差。
   *   三件必须**同一次**切：切一次就会重排批次索引、让同批次后面其它件的 span 失效；
   *   现在把 160 / 161 的所有目标件放进同一个 SPEC，切完再统一修正剩余 span。
   *
   * 为什么必须在 #liftCamBracket() 之后：
   *   第 142 轮把摄像头 1 的悬臂绕立柱转了 −90°（否则机器人的白色腕罩会穿过它），
   *   那次是直接改批次顶点。切出来的顶点必须带上这个转位，否则悬臂会弹回原位、
   *   重新插进腕罩里 —— 就是用户当初报的那个「穿模」。
   *
   * 漆面（两轮都按阳极氧化，不是喷粉）：
   *   · 相机外壳 / 支架的黑色件：6063 铝 Type II 黑色阳极氧化，膜厚 10~25 μm
   *     （MIL-PRF-8625 Type II Class 2 常写 12~18 μm），喷砂预处理得到低反射哑光，
   *     相机与光学件用它就是为了压掉杂散反光；蓝色挡板同理，是染色阳极氧化
   *     （6061/6063，哑光蓝 10~20 μm，低反射率、柔和蓝，遮光板要的就是不反光）。
   *   · 设备本机已有蓝色件：第 95 轮按实拍做的「蓝色安装支架」是宝蓝 #2B52C8，
   *     这里沿用同一色系（同一台设备的蓝件用一桶漆），不另调半档。
   *   · 渲染对应：氧化膜是半介电层，metalness 0.30~0.35（不能像裸铝 0.9）、
   *     roughness 0.42~0.52 + 拉丝微法线（tile 0.10 m）压出细微不匀，
   *     clearcoat 0.14~0.16 给一道浅浅的封孔光泽；黑件 env 0.78（太高读成灰）。
   * ============================================================ */
  #paintCameras() {
    const SPEC = [
      { node: '工作台_工装67', name: '摄像头_黑', cn: '摄像头', kind: 'black' },
      { node: '工作台_工装41', name: '摄像头2_黑', cn: '摄像头2', kind: 'black' },
      { node: '工作台_工装49', name: '摄像头2_挡板_蓝', cn: '摄像头2·挡板', kind: 'blue' },
    ];
    const BM = this.#brushMaps();
    const makeMat = (kind) => {
      const mat = kind === 'blue'
        ? new THREE.MeshStandardMaterial({
            color: 0x2a4fc0,          // 宝蓝阳极氧化（与第 95 轮蓝色安装支架同色系，实拍 ≈ #2B52C8）
            roughness: 0.50,
            metalness: 0.30,
            envMapIntensity: 0.88,
            clearcoat: 0.14,
            clearcoatRoughness: 0.36,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x191b1d,          // 哑光黑阳极氧化
            roughness: 0.42,
            metalness: 0.35,
            envMapIntensity: 0.78,
            clearcoat: 0.16,
            clearcoatRoughness: 0.34,
          });
      mat.name = kind === 'blue' ? '新_摄像头挡板_蓝' : '新_摄像头_黑';
      mat.normalMap = BM.normal;
      mat.normalScale = new THREE.Vector2(kind === 'blue' ? 0.24 : 0.30, kind === 'blue' ? 0.24 : 0.30);
      return mat;
    };
    const cut = new Map();      // batch -> Set<triIndex>
    const log = { black: [], blue: [] };

    for (const s of SPEC) {
      const o = this.scene.getObjectByName(s.node);
      const span = o && o.userData && o.userData.batchSpan;
      if (!span || !span.batch || !span.count) {
        console.warn('[Twin] 摄像头组上色：' + s.node + ' 没有合批区间，跳过');
        continue;
      }
      const bg = span.batch.geometry, idx = bg.index;
      const bpos = bg.attributes.position, bnor = bg.attributes.normal;
      const n = span.count;

      // ① 按区间把三角面抄成独立几何（顶点不去重：原法线是平滑过的，逐面抄能原样保留）
      const P = new Float32Array(n * 9), N = new Float32Array(n * 9);
      for (let t = 0; t < n; t++) {
        for (let k = 0; k < 3; k++) {
          const vi = idx.getX((span.tri + t) * 3 + k), d = (t * 3 + k) * 3;
          P[d] = bpos.getX(vi); P[d + 1] = bpos.getY(vi); P[d + 2] = bpos.getZ(vi);
          N[d] = bnor.getX(vi); N[d + 1] = bnor.getY(vi); N[d + 2] = bnor.getZ(vi);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      this.#boxUV(g, BM.tile);          // 三平面投影补 uv，给拉丝贴图用
      g.computeBoundingBox(); g.computeBoundingSphere();

      // ② 材质（每件一份：点选高亮只染被点的那一件）
      const mat = makeMat(s.kind);
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = s.name;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.matOriginal = mat;
      mesh.userData.emissiveOriginal = mat.emissive.clone();
      mesh.userData.cn = s.cn;
      // 与批次同父、同局部矩阵：批次顶点就是「批次局部坐标」，这样一像素都不会偏
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(span.batch.matrix);
      span.batch.parent.add(mesh);

      // ③ 顶替拾取表里的原件（原件在场景里留着给标签做锚点，只是不再被点选）
      const at = this.meshes.indexOf(o);
      if (at >= 0) this.meshes[at] = mesh; else this.meshes.push(mesh);
      o.userData.cn = s.cn;
      o.userData.cameraPainted = s.name;
      delete o.userData.batchSpan;      // 已切走，别留一个指向旧索引的过期区间

      if (!cut.has(span.batch)) cut.set(span.batch, new Set());
      const set = cut.get(span.batch);
      for (let t = 0; t < n; t++) set.add(span.tri + t);
      log[s.kind].push(s.name + '（' + n + ' 面）');
    }

    // ④ 把切走的三角面从批次里剔掉（否则原位置还留一份同色几何，会与独立件叠面闪烁）
    let removed = 0;
    for (const [batch, set] of cut) {
      const g = batch.geometry, idx = g.index;
      const keep = [];
      for (let t = 0, T = idx.count / 3; t < T; t++) {
        if (set.has(t)) { removed++; continue; }
        keep.push(idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2));
      }
      g.setIndex(keep);
      g.computeBoundingBox(); g.computeBoundingSphere();

      /* 索引重排后，同批次里剩下的件「第几个三角面」整体前移了。
         把它们的 batchSpan 按被删区间修正，后续任何按件取面的代码才不会取错。 */
      const drops = [...set].sort((a, b) => a - b);
      const runs = [];
      for (const t of drops) {
        const last = runs[runs.length - 1];
        if (last && last[0] + last[1] === t) last[1]++;
        else runs.push([t, 1]);
      }
      this.scene.traverse(o => {
        const sp = o.userData && o.userData.batchSpan;
        if (!sp || sp.batch !== batch) return;
        let shift = 0;
        for (const [s, c] of runs) if (sp.tri >= s + c) shift += c;
        sp.tri -= shift;
      });
    }
    console.info('[Twin] 摄像头组上色：黑 ' + log.black.join(' / ')
      + '；蓝 ' + log.blue.join(' / ') + '；批次剔除 ' + removed + ' 面'
      + '（黑 #191B1D 哑光阳极氧化 / 蓝 #2A4FC0 宝蓝阳极氧化）');
  }

  /* ============================================================
   * 加热台（工装72）对照实体图 1:1 上色（第 162 轮）
   * ------------------------------------------------------------
   * 用户贴了一张数字孪生截图 + 一张实体图（工匠仁 GJR-1010 智能恒温加热台），
   * 要求「身体部分是白色的」，对照实体图样式 1:1 渲染。
   *
   * 实体图结构（视觉模型逐区域描述）：
   *   · 顶面加热面板：一块**金属铝面板**（银白/浅金属色，实体上有焦黄助焊剂污渍，
   *     这里数字孪生呈现干净状态），四周通过四角银色螺柱架空在机身上；
   *   · 机身：**白色**（乳白/灰白）方形外壳；
   *   · 正面一块黑色控制区（数码管 + 按键 + 高温警示标）。
   *
   * 对应关系（probe162a/c 实测）：
   *   工作台_工装72：870 面 / 1804 顶点，287×287×287 方箱，原材质 新_深灰件 #61666c、
   *   visible=false（已烘进 BATCH_新_深灰件，batchSpan tri=143242 count=870）。
   *   高度分层（世界 y）：
   *     盘面顶 1.93655（= flowaction.hotTop）；顶板下沿 1.8411；机身侧面 1.6502~1.8411；
   *     底面/支脚 1.6502。即「金属顶板」1.8411~1.9366 叠在「白色机身」1.6502~1.8411 上，
   *     顶板外扩一圈（檐口）比机身宽 —— 与实体图「架空金属面板 + 白色机身」逐项吻合。
   *
   * 做法：与 #paintCameras 同一套「按 batchSpan 精确切面」机制，把这 870 面从
   *   BATCH_新_深灰件 切出来，再按三角面中心高度拆成两件分别上色：
   *     · 顶板（yc ≥ 1.840）→ 阳极氧化铝银（拉丝法线，不反光成镜）；
   *     · 机身（yc < 1.840）→ RAL 9016 白（复用 #cassettePaint('white') 同一桶，橘皮微法线）。
   *   切一次就会重排批次索引，所以切完要像 #paintCameras 那样修正剩余件的 batchSpan。
   *
   * 漆面依据（全网检索）：
   *   实验室加热台机身多为冷轧钢板/铝板喷塑或阳极氧化，白色喷塑 RAL 9016（膜厚 60~90 μm、
   *   哑光 25~35 GU）—— 与本机工装03/工装02/校准斜台同一种白，用同一桶漆不调半档。
   *   顶板是 6061 铝阳极氧化（银白、拉丝、低反射），metalness 0.6 / rough 0.38，
   *   拉丝法线 tile 0.10 m —— 不能给裸铝 0.9，否则盘面会映出机械臂成镜面。
   * ============================================================ */
  #paintHotPlate() {
    const node = '工作台_工装72';
    const o = this.scene.getObjectByName(node);
    const span = o && o.userData && o.userData.batchSpan;
    if (!span || !span.batch || !span.count) {
      console.warn('[Twin] 加热台上色：' + node + ' 没有合批区间，跳过');
      return;
    }
    const bg = span.batch.geometry, idx = bg.index;
    const bpos = bg.attributes.position, bnor = bg.attributes.normal;
    const n = span.count;
    const YC = 1.880;             // 顶板 / 机身分界：顶板下表面 y≈1.89、箱体顶面 y≈1.84，取中值 1.88
    const BM = this.#brushMaps(); // 拉丝法线（顶板）
    const PM = this.#powderMaps();// 橘皮法线（机身）

    // ① 逐面抄出 position / normal（按批次局部坐标），同时按面中心高度分到顶板 / 机身
    const topP = [], topN = [], bodyP = [], bodyN = [];
    for (let t = 0; t < n; t++) {
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
      const v0 = idx.getX((span.tri + t) * 3), v1 = idx.getX((span.tri + t) * 3 + 1), v2 = idx.getX((span.tri + t) * 3 + 2);
      a.fromBufferAttribute(bpos, v0); b.fromBufferAttribute(bpos, v1); c.fromBufferAttribute(bpos, v2);
      na.fromBufferAttribute(bnor, v0); nb.fromBufferAttribute(bnor, v1); nc.fromBufferAttribute(bnor, v2);
      const yc = (a.y + b.y + c.y) / 3;      // 批次顶点就是世界坐标（静态组，无 inv 偏移）
      const isTop = yc >= YC;
      const P = isTop ? topP : bodyP, N = isTop ? topN : bodyN;
      P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      N.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
    }

    const mkGeo = (P, N, tile) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
      this.#boxUV(g, tile);
      g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    };

    // ② 两个独立 mesh：顶板（金属银）+ 机身（白）
    const env = this.#cabinetEnv();
    const topMat = new THREE.MeshStandardMaterial({
      name: '新_加热台_顶板_银',
      color: 0xaeb3b7,          // 拉丝铝面板：参照 #paintCabinet 的「亮银型材」配方
      roughness: 0.30,          // 金属度必须贴近 1（铝 F0≈0.92，低于 0.8 会读成塑料）
      metalness: 0.96,
      roughnessMap: BM.rough,   // 拉丝粗糙度贴图（真实拉丝铝靠它出丝光，不是只有法线）
      normalMap: BM.normal,
      normalScale: new THREE.Vector2(0.30, 0.30),
      envMap: env,
      envMapIntensity: 1.05,
    });

    const bodyMat = this.#cassettePaint('white').clone();
    bodyMat.name = '新_加热台_机身_白';
    bodyMat.normalMap = PM.normal;
    bodyMat.normalScale = new THREE.Vector2(0.12, 0.12);

    const parts = [
      { geo: mkGeo(topP, topN, BM.tile),  mat: topMat,  name: '加热台_顶板',  cn: '加热台·顶板' },
      { geo: mkGeo(bodyP, bodyN, PM.tile), mat: bodyMat, name: '加热台_机身',  cn: '加热台' },
    ];
    const meshes = [];
    const log = [];
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.geo, p.mat);
      mesh.name = p.name;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.matOriginal = p.mat;
      mesh.userData.emissiveOriginal = p.mat.emissive.clone();
      mesh.userData.cn = p.cn;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(span.batch.matrix);
      span.batch.parent.add(mesh);
      meshes.push(mesh);
      log.push(p.name + '（' + (p.geo.attributes.position.count / 3) + ' 面）');
    }
    // ③ 顶替拾取表里的原件：原件占一个坑换成机身（点「加热台」选中的是机身箱体），
    //    顶板作为第二件追加（点盘面选中「加热台·顶板」）
    const at = this.meshes.indexOf(o);
    if (at >= 0) { this.meshes[at] = meshes[1]; this.meshes.push(meshes[0]); }
    o.userData.cn = '加热台';
    o.userData.hotPainted = true;
    delete o.userData.batchSpan;

    // ④ 从批次剔掉这 870 面 + 修正剩余 span
    const keep = [];
    for (let t = 0, T = idx.count / 3; t < T; t++) {
      if (t >= span.tri && t < span.tri + n) continue;
      keep.push(idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2));
    }
    bg.setIndex(keep);
    bg.computeBoundingBox(); bg.computeBoundingSphere();
    // span 修正：被删区间 [span.tri, span.tri+n) 之后的所有件前移 n
    this.scene.traverse(x => {
      const sp = x.userData && x.userData.batchSpan;
      if (sp && sp.batch === span.batch && sp.tri >= span.tri + n) sp.tri -= n;
    });
    console.info('[Twin] 加热台上色（对照实体图 1:1）：顶板 ' + topP.length / 9 + ' 面 阳极氧化银 #B9BCC0 / 机身 '
      + bodyP.length / 9 + ' 面 RAL 9016 白 #F6F7F3；批次剔除 ' + n + ' 面');
  }

  /* ============================================================
   * 加热台正面「黑色控制面板」（第 168 轮）
   * ------------------------------------------------------------
   * 用户贴了数字孪生截图 + 实体照（工匠仁 GJR-1010 智能恒温加热台）：
   * 实物机身正面右下方有一块黑色面板 —— 上面一行丝印 "Microcomputer control"、
   * 中间数码管温度窗、下面三个白色圆按键；孪生体里只有三个灰色小凸台，
   * 面板整块缺失。要求按 1:1 建在正面，位置与实体照一致。
   *
   * 定位不靠目测，全部由像素实测换算：
   * ① 实体照 1080×1919，canvas 逐像素扫描得：面板外框 x 435~679 / y 1296~1421；
   *    三个按键亮斑圆心 x 486.6 / 549.3 / 611.0（间距 62.2 px）、y≈1397、Φ39 px。
   * ② 按键在模型里是实体：工作台_工装50/51/52，Φ21.5、间距 35.8 mm ——
   *    62.2 px ↔ 35.8 mm → 0.5756 mm/px；再用直径 39 px ↔ 21.5 mm 校验得 0.551，
   *    两者差 4%，取 0.563 折中（宽度按此算）。
   * ③ 相机俯视约 23°（按键被压成 39×36，cos23°≈0.92），竖向像素要除以 0.92。
   * 换算（相对中间那只按键圆心，世界 x −0.3523 / y 1.6860）：
   *    面板宽 234 px → 135 mm；高 128 px ÷ 0.92 → 80 mm；
   *    面板左沿距按键心 64 mm、右沿 73 mm、上沿 62 mm、下沿 15 mm。
   * 于是面板中心定在（−0.3580, 1.7100）：正面 z = −0.3843（工装72 的 max.z），
   * 板厚 2.2 mm，前表面 z = −0.3819。三个按键从面板里穿出 9.2 mm —— 与实体照
   * 「按键凸出于面板」一致，所以按键（模型自带件）不用动，面板只做它们的底板。
   *
   * 数码窗的温度是活的：流程六把散热器放到盘面开始加热 → 25 ℃ 平滑升到 120 ℃；
   * 加热结束 → 回落。这块屏的用途本来就是「显示加热时的温度」。
   * ============================================================ */
  #buildHotPanel() {
    const P = {
      w: 0.135, h: 0.080,          // 面板 135 × 80 mm
      cx: -0.3580, cy: 1.7100,     // 面板中心（世界坐标，整机掉头之后）
      zFace: -0.3843,              // 工装72 正面（max.z）
      thick: 0.0022,               // 板厚 2.2 mm
      r: 0.0045,                   // 圆角 4.5 mm
      ambient: 25,                 // 待机温度
      hot: 120,                    // 加热设定温度
    };

    const CVW = 1350, CVH = 800;                 // 10 px / mm
    const cv = document.createElement('canvas');
    cv.width = CVW; cv.height = CVH;
    const g = cv.getContext('2d');

    const rr = (x, y, w, h, r) => {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    };

    /* 七段数码管：a 上 / b 右上 / c 右下 / d 下 / e 左下 / f 左上 / g 中 */
    const SEGMAP = {
      '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
      '5': 'afgcd', '6': 'afgcde', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', ' ': '',
    };
    const digit = (dx, dy, dw, dh, ch) => {
      const t = dw * 0.175, on = SEGMAP[ch] || '';
      const bars = {
        a: [dx + t * 0.6, dy, dw - t * 1.2, t],
        b: [dx + dw - t, dy + t * 0.55, t, dh / 2 - t * 1.05],
        c: [dx + dw - t, dy + dh / 2 + t * 0.5, t, dh / 2 - t * 1.05],
        d: [dx + t * 0.6, dy + dh - t, dw - t * 1.2, t],
        e: [dx, dy + dh / 2 + t * 0.5, t, dh / 2 - t * 1.05],
        f: [dx, dy + t * 0.55, t, dh / 2 - t * 1.05],
        g: [dx + t * 0.6, dy + dh / 2 - t * 0.5, dw - t * 1.2, t],
      };
      for (const k of 'abcdefg') {
        const [x, y, w, h] = bars[k];
        rr(x, y, w, Math.max(h, t * 0.9), t * 0.42);
        if (on.indexOf(k) >= 0) {
          g.fillStyle = '#ff4a26';
          g.shadowColor = 'rgba(255,88,40,0.95)';
          g.shadowBlur = 18;
          g.fill();
          g.shadowBlur = 0;
        } else {
          g.fillStyle = 'rgba(255,90,45,0.055)';   // 灭段留一点余辉，像真 LED 模组
          g.fill();
        }
      }
    };

    /* 面板正面贴图：黑底板 + 丝印 + 数码窗（每次温度变化重画一次） */
    const paint = (temp) => {
      g.clearRect(0, 0, CVW, CVH);
      g.save();
      rr(0, 0, CVW, CVH, 45);
      g.clip();

      // ① 底：深炭黑（实体照实测 #1c1e1f，自上而下留一点渐变，别做成死黑）
      const bg = g.createLinearGradient(0, 0, 0, CVH);
      bg.addColorStop(0, '#24282d');
      bg.addColorStop(0.36, '#181b1f');
      bg.addColorStop(1, '#0d0f12');
      g.fillStyle = bg;
      g.fillRect(0, 0, CVW, CVH);

      // ② 斜向柔光（注塑件的细微反光）
      const sheen = g.createLinearGradient(0, 0, CVW, CVH);
      sheen.addColorStop(0, 'rgba(255,255,255,0.055)');
      sheen.addColorStop(0.42, 'rgba(255,255,255,0.010)');
      sheen.addColorStop(1, 'rgba(255,255,255,0.026)');
      g.fillStyle = sheen;
      g.fillRect(0, 0, CVW, CVH);

      // ③ 上沿内阴影（面板是嵌在机身里的，上边缘压暗）
      const inn = g.createLinearGradient(0, 0, 0, 110);
      inn.addColorStop(0, 'rgba(0,0,0,0.42)');
      inn.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = inn;
      g.fillRect(0, 0, CVW, 110);

      // ④ 丝印：Microcomputer control（实体照上居中，字距拉开）
      g.font = '600 44px "Helvetica Neue","Segoe UI",Arial,sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      const LAB = 'Microcomputer control';
      const sp = 2.6;
      let total = 0;
      for (const ch of LAB) total += g.measureText(ch).width + sp;
      let lx = CVW / 2 - (total - sp) / 2;
      g.fillStyle = '#b9bfc5';
      for (const ch of LAB) {
        const w = g.measureText(ch).width;
        g.fillText(ch, lx + w / 2, 118);
        lx += w + sp;
      }

      // ⑤ 数码窗：比面板更暗（玻璃腔），四周一圈细灰边
      rr(330, 132, 870, 236, 16);
      g.fillStyle = '#0a0c0f';
      g.fill();
      rr(330, 132, 870, 236, 16);
      g.strokeStyle = '#343a40';
      g.lineWidth = 3;
      g.stroke();

      // ⑥ 三位数码管 + ℃
      const s = String(Math.round(temp)).padStart(3, ' ');
      const dh = 150, dw = 84, gap = 34, x0 = 470, y0 = 132 + (236 - dh) / 2 + 6;
      for (let i = 0; i < 3; i++) digit(x0 + i * (dw + gap), y0, dw, dh, s[i]);
      g.font = '700 96px "Segoe UI",Arial,sans-serif';
      g.textAlign = 'left';
      g.fillStyle = '#dfe5ea';
      g.fillText('℃', 940, y0 + dh - 10);

      g.restore();

      // ⑦ 外沿亮边（面板比机身凸起 2.2 mm，边缘必然有一道高光）
      rr(2, 2, CVW - 4, CVH - 4, 44);
      g.strokeStyle = 'rgba(126,138,148,0.50)';
      g.lineWidth = 3;
      g.stroke();

      tex.needsUpdate = true;
    };

    /* 板体：圆角矩形挤出（正面圆角 + 0.4 mm 倒角，像注塑面板） */
    const sh = new THREE.Shape();
    const w2 = P.w / 2, h2 = P.h / 2, r = P.r;
    sh.moveTo(-w2 + r, -h2);
    sh.lineTo(w2 - r, -h2);
    sh.quadraticCurveTo(w2, -h2, w2, -h2 + r);
    sh.lineTo(w2, h2 - r);
    sh.quadraticCurveTo(w2, h2, w2 - r, h2);
    sh.lineTo(-w2 + r, h2);
    sh.quadraticCurveTo(-w2, h2, -w2, h2 - r);
    sh.lineTo(-w2, -h2 + r);
    sh.quadraticCurveTo(-w2, -h2, -w2 + r, -h2);
    const plateGeo = new THREE.ExtrudeGeometry(sh, {
      depth: P.thick, curveSegments: 10, bevelEnabled: false,
    });
    plateGeo.computeVertexNormals();

    const plateMat = new THREE.MeshStandardMaterial({
      name: '新_加热台_控制面板_黑',
      color: 0x121417, roughness: 0.44, metalness: 0.06,
      envMap: this.#cabinetEnv(), envMapIntensity: 0.55,
    });

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const faceMat = new THREE.MeshStandardMaterial({
      name: '新_加热台_控制面板_面',
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.48,
      roughness: 0.34, metalness: 0.0, alphaTest: 0.5,
    });

    paint(P.ambient);

    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.name = '加热台_控制面板';
    plate.castShadow = false; plate.receiveShadow = false;
    plate.userData.cn = '加热台·控制面板';

    const face = new THREE.Mesh(new THREE.PlaneGeometry(P.w - 0.0006, P.h - 0.0006), faceMat);
    face.name = '加热台_控制面板_面';
    face.position.z = P.thick + 0.0002;
    face.castShadow = false; face.receiveShadow = false;
    face.userData.cn = '加热台·控制面板';

    const grp = new THREE.Group();
    grp.name = '加热台_控制面板组';
    grp.add(plate, face);
    grp.position.set(P.cx, P.cy, P.zFace - 0.0002);
    this.scene.updateMatrixWorld(true);
    const holder = this.deviceRig || this.root;
    if (holder.attach) holder.attach(grp); else holder.add(grp);

    /* 温度状态机：目标温度一改就指数逼近（tau 秒时间常数），只在整数位变化时重画 */
    this.hotPanel = {
      temp: P.ambient, target: P.ambient, tau: 5.0, shown: P.ambient,
      cv, tex, paint,
      setTarget(v, tau) { this.target = v; if (tau) this.tau = tau; },
      update(dt) {
        if (Math.abs(this.target - this.temp) < 0.4) {
          const n = Math.round(this.target);
          if (this.shown !== n) { this.temp = this.target; this.shown = n; this.paint(n); }
          return;
        }
        this.temp += (this.target - this.temp) * (1 - Math.exp(-dt / this.tau));
        const n = Math.round(this.temp);
        if (n !== this.shown) { this.shown = n; this.paint(this.temp); }
      },
    };

    console.info('[Twin] 加热台正面控制面板：' + (P.w * 1000) + '×' + (P.h * 1000)
      + ' mm，中心（' + P.cx + ', ' + P.cy + '）正面 z=' + P.zFace
      + '，板厚 ' + (P.thick * 1000) + ' mm；面板左/右沿 '
      + (P.cx - w2).toFixed(4) + ' / ' + (P.cx + w2).toFixed(4)
      + '，下/上沿 ' + (P.cy - h2).toFixed(4) + ' / ' + (P.cy + h2).toFixed(4));
  }

  #openCellSocket() {
    const CELLS = [{ x: 0.1107, z: -1.2356 }, { x: -0.0802, z: -1.2356 }];
    const HW = 0.058;      // 挖除半宽（格口约 120 mm，盒子 110 mm）
    const Y0 = 2.0505;     // 从坑底略上方开始挖，保住台面本体（2.0680）
    const Y1 = 2.30;

    this.root.updateMatrixWorld(true);
    let cut = 0;
    /* 【第 159 轮】挖除目标除了 BATCH_*，还要加上 工作台_工装03 本体 ——
     *   第 157 轮把 工装03 改成独立件（noBatch）之后，它就不再进批次了，
     *   而这个函数只扫 /^BATCH_/，于是它自带的三格「盒子形套壳」一直留在场景里：
     *   每格 76 面、0.7 mm 包在补件盒子外面、高与盒子齐平（实测 2.0558~2.1728，
     *   范围 1.1732~1.2925 × 格子 ±0.0597）。第 157 轮这批壳跟着底板一起被染成白色，
     *   远看就像「盒子只染了一半、侧面还是白的」—— 用户本轮截图指的就是它。
     *   几何先 clone 一份再改，避免 GLB 里可能的几何共享被牵连。 */
    const targets = [];
    this.scene.traverse(o => { if (o.isMesh && /^BATCH_/.test(o.name)) targets.push(o); });
    const plate = this.scene.getObjectByName('工作台_工装03');
    if (plate && plate.isMesh && plate.geometry && plate.geometry.index) {
      plate.geometry = plate.geometry.clone();
      targets.push(plate);
    }
    for (const o of targets) {
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) continue;
      const m = o.matrixWorld;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const ctr = new THREE.Vector3();
      const keep = [];
      let n = 0;
      for (let i = 0; i < idx.count; i += 3) {
        const i0 = idx.getX(i), i1 = idx.getX(i + 1), i2 = idx.getX(i + 2);
        a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
        ctr.set((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3).applyMatrix4(m);
        let drop = false;
        if (ctr.y > Y0 && ctr.y < Y1) {
          for (const cell of CELLS) {
            if (Math.abs(ctr.x - cell.x) < HW && Math.abs(ctr.z - cell.z) < HW) { drop = true; break; }
          }
        }
        if (drop) n++; else keep.push(i0, i1, i2);
      }
      if (!n) continue;
      g.setIndex(keep);
      g.computeBoundingBox(); g.computeBoundingSphere();
      cut += n;
    }
    /* 【第 156 轮】挖不到三角面时**也必须继续**：底板（补_盒台底板）是三格的统一坐面，
       这一轮盒子台本体 工装03 改成独立件（不进 BATCH），已经没有它的三角面可挖，
       cut = 0 是正常的 —— 旧代码在这里 return，底板不建，第二格盒子会被自己的格口框沿
       架高 12 mm（实测 2.0678 vs 第一格 2.0558）。 */
    if (!cut) console.info('[Twin] 盒子台格位开挖：本次没有需要剔除的批次三角面（本体已独立，正常）');

    // 封底板：顶面 2.0558（= 第一格坑底），比坑沿低 12 mm，视觉上与第一格完全一致
    const capMat = new THREE.MeshStandardMaterial({ color: 0xa6abb1, roughness: 0.72, metalness: 0.22 });
    const caps = [];
    for (const cell of CELLS) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.008, 0.124), capMat);
      cap.name = '补_盒台底板_' + (cell.x > 0 ? 'second' : 'third');
      cap.userData.cn = '盒子台·格位底板';
      cap.position.set(cell.x, 2.0558 - 0.004, cell.z);
      cap.castShadow = false; cap.receiveShadow = true;
      this.scene.add(cap);
      caps.push(cap);
    }
    this.cellCaps = caps;
    // 必须立刻刷新世界矩阵：紧接着 #placeCassetteBox() 会用射线打格底，
    // 新加的底板若还停在默认矩阵（原点）上，射线就会穿过它打到 2.0439 的深腔底，
    // 第二格的盒子会因此下沉 12 mm（实测踩过）。
    this.scene.updateMatrixWorld(true);
    console.info('[Twin] 盒子台格位开挖：剔除 ' + cut + ' 个三角面，两格补底板（顶面 2.0558）');
  }

  /* ---------- 盒子台格位摆盒子（第一/第二格常驻；第三格由流程夹走） ----------
   * 盒子台 = 工作台_工装03（顶面 y 2.1728），顶面并排三个格位，间距 190 mm：
   *   x ≈ −0.0802（定位凸台 工装142）、x ≈ +0.1107（定位凸台 工装143）、x ≈ +0.3004（工装74 光板）
   *
   * 【第 63 轮】用户视角是从台后往前看，屏幕左右与世界 x 相反 —— 屏幕最右 = 世界 x 最小。
   *   所以 x = −0.0802 这一格才是用户说的「第三个（最右）盒子」，流程夹取它。
   *
   * 【第 65 轮修正】用户反馈：上一轮把盒子整体从第一格挪到第三格，结果他截图里
   *   「第一格（屏幕最左 = 世界 x +0.3004）的盒子不见了」，而消失的却成了他画面最左那只。
   *   要的效果是：**两只都摆着**，流程只夹走屏幕最右（第三格）那只，第一格原地不动。
   *   → 摆了第一格 + 第三格两只。
   * 【第 67 轮再改】用户又反馈「第三格（屏幕最右）多了一个盒子，把最上面的删掉」。
   *   原因是第三格那只坐在凸台顶面（2.1823），比第一格（坑沿 2.0678）整整高 114.5 mm，
   *   看上去像在凸台上叠了第二只。
   * 【第 68 轮】用户要求「每格只能有一个盒子，像第一格那样；流程结束后第三格必须是空的」。
   *   → 先把第二/第三格的深灰凸台挖平（#openCellSocket），三格同高；
   *   → 第一格、第二格各摆一只常驻盒；第三格由 FLOW_BOX 在格位就位，被夹走后不再补回。
   *
   * 盒子几何直接克隆传送带上那对料块：工装149 盒体 + 工装140 盒盖，
   * 保证与带面上看到的盒子一模一样，只是位置换成该格中心、底面贴槽底。
   * 注意：必须在 #buildBelt() 之前克隆（之后原件会被 attach 到 BELT_CHIP_0 组里跟着动）。
   */
  #placeCassetteBox() {
    // 【第 68 轮定案】用户要求：流程跑完后「盒子台上每个格位只留一个盒子，就像第一格一样」，
    // 第三格那只必须随夹爪走到固定台。上一轮看到第三格「始终多一只」，根因是格子里
    // GLB 自带的深灰定位凸台（见 #openCellSocket）被误当成盒子。
    // 现在第二/第三格凸台已挖平，于是三格同构：
    //   第一格 x=+0.3004 → 常驻盒（永不动）
    //   第二格 x=+0.1107 → 常驻盒（永不动）
    //   第三格 x=−0.0802 → 流程盒 FLOW_BOX（FlowAction 负责显示/夹走/复位）
    const CELLS = [
      { key: 'first',  x:  0.3004, z: -1.2356, cn: '盒子台·第一格盒子（常驻）' },
      { key: 'second', x:  0.1107, z: -1.2356, cn: '盒子台·第二格盒子（常驻）' },
    ];
    const base = this.root.getObjectByName('工作台_工装03');    // 盒子台
    const body = this.root.getObjectByName('工作台_工装149');   // 带面料块：盒体
    const lid = this.root.getObjectByName('工作台_工装140');    // 带面料块：盒盖
    if (!base || !body || !lid) { console.warn('[Twin] 盒子台空格：节点缺失'); return; }

    this.root.updateMatrixWorld(true);
    const baseTop = new THREE.Box3().setFromObject(base).max.y;
    const bb = new THREE.Box3().setFromObject(body);
    this.cassetteBox = [];        // 第三格：由 FLOW_BOX 承担（流程夹取/复位时显示）
    this.cassetteBoxKeep = [];    // 第一、第二格：常驻，永不动

    for (const cell of CELLS) {
      // 【第 66 轮定案】盒底坐面 = 盒子「足迹范围内最高的那个面」，用 5×5 采样取 max：
      //   · 凸台未开挖时第三格会取到凸台顶 2.1823；第 68 轮挖平后三格一致
      //   · 第一/第二格：足迹压在格口框沿上（坑底 2.0558 更低）→ 2.0678
      // 上一版用 Math.max(中心射线, 台面 bbox.max=2.1728) 兜底，第一格因此被抬到 2.1728，
      // 盒底离真实台面 105 mm —— 悬空。改成取足迹 max 后，两格都真正落在支撑面上，
      // 既不插进凸台，也不会浮在坑口上方。
      // 【第 68 轮】坐面改取「格位中心竖直向下」的面 —— 三格开挖后都是平底浅坑，
      // 中心射线拿到的就是真实承料底面（2.0558），三只盒子完全同高。
      // 注意：Raycaster 不顾 visible=false，必须自己沿父链判断可见性，
      //       否则会命中 GLB 里那些已合批的隐藏原件（工装142/143 的凸台顶），
      //       把盒子又架到 2.1823 上去 —— 上一版第二格就是这么架空的。
      const rc = new THREE.Raycaster();
      rc.set(new THREE.Vector3(cell.x, baseTop + 0.2, cell.z), new THREE.Vector3(0, -1, 0));
      const hit = rc.intersectObject(this.scene, true).find(o => {
        if (!o.object.isMesh) return false;
        let q = o.object, vis = true;
        while (q) { if (!q.visible) { vis = false; break; } q = q.parent; }
        if (!vis) return false;
        if (o.object.userData && o.object.userData.lidPlate) return false;   // 格口盖板不是坐面
        return !/^补_盒台盒子/.test(o.object.name);   // 排除已摆好的兄弟盒子
      });
      /* 【第 156 轮】第二/第三格下面铺着 #openCellSocket 的补底板（顶面 2.0558），
         它才是这三格的统一坐面。底板 工装03 这一轮改成了独立件（不再被挖），
         它的原格口框沿（2.0678）会挡在补底板上方，射线会先把第二格盒子架高 12 mm
         —— 所以有补底板时直接用底板顶面，保证三格同高。 */
      const cap = (this.cellCaps || []).find(c =>
        Math.abs(c.position.x - cell.x) < 0.01 && Math.abs(c.position.z - cell.z) < 0.01);
      const floorY = cap ? cap.position.y + 0.004 : (hit ? hit.point.y : baseTop);

      const dx = cell.x - (bb.min.x + bb.max.x) / 2;   // 水平居中到格位
      const dz = cell.z - (bb.min.z + bb.max.z) / 2;
      const dy = floorY - bb.min.y;                    // 盒底贴槽底
      const move = new THREE.Matrix4().makeTranslation(dx, dy, dz);
      const bucket = this.cassetteBoxKeep;

      for (const [src, tag] of [[body, '盒体'], [lid, '盒盖']]) {
        // 【坑 1】直接 clone 原材质渲染不出来：源材质带 GLB 的贴图/顶点色设置，克隆后在这个
        // 场景里被完全吃掉 → 改为按原色新建标准材质。
        // 【坑 2】原色 #61666c 在场景强光下会被照到 (141,151,162)，与盒子台面板
        // (147,155,165) 几乎同色，肉眼完全看不出盒子在格子里 → 颜色乘 0.78 压暗一档，
        // 既保持"传送带上那种深灰盒子"的观感，又能在浅灰台面上看出轮廓。
        const sm = src.material || {};
        const mat = new THREE.MeshStandardMaterial({
          color: sm.color ? sm.color.clone().multiplyScalar(0.78) : 0x4b4f54,
          roughness: 0.62,
          metalness: 0.15,
        });
        const m = new THREE.Mesh(src.geometry, mat);
        m.name = '补_盒台盒子_' + cell.key + '_' + tag;
        m.userData.cn = cell.cn + (tag === '盒盖' ? ' · 盖' : '');
        m.matrixAutoUpdate = false;
        m.matrix.copy(src.matrixWorld).premultiply(move);   // 世界矩阵 + 平移
        m.castShadow = true;
        m.receiveShadow = true;
        this.scene.add(m);
        this.meshes.push(m);                                // 进部件树，可点选 / 悬浮提示
        bucket.push(m);
      }

      const nb = new THREE.Box3().setFromObject(bucket[bucket.length - 1]);
      console.info('[Twin] 盒子台『' + (cell.key === 'first' ? '第一格' : '第二格') + '（常驻）』放盒子：中心 x=' +
        cell.x.toFixed(4) + ' z=' + cell.z.toFixed(4) + '，槽底 y=' + floorY.toFixed(4) +
        '，盒顶 y=' + nb.max.y.toFixed(4) + '；第三格由流程盒就位');
    }
  }

  /* ---------- 芯片台上那三只「芯片」：不进合批，流程二才能单独吸走 ----------
   * 芯片台（工作台_工装02）顶板 y 2.3899，板面 2×3 六个方形凸台，其中一排三只
   * 88.3×7.2×88.3 的薄片就是芯片：工装75 / 76 / 77，顶面 2.3851（比凸台面低 4.8 mm，
   * 正好嵌在浅坑里）。用户视角从台后看，世界 x 越大越靠左 ——
   * 所以「从左往右第三个 / 最右边」= 世界 x 最小的 **工装75**（x −0.0782）。
   *
   * 它们默认会被 #buildBatches 合进 BATCH_*（visible=false），合批后就没法单独移动了。
   * 这里在合批之前打 noBatch 标记，让三只芯片保持独立 mesh：
   *   · 76 / 77 原地不动，只是保持可见；
   *   · 75 由流程二（FlowAction#takeChip）挂到自己身上搬走，复位时按保存的矩阵放回。
   */
  #markStageChips() {
    this.stageChips = [];
    this.stageChip = null;
    for (const n of ['工作台_工装75', '工作台_工装76', '工作台_工装77']) {
      const o = this.root.getObjectByName(n) || this.scene.getObjectByName(n);
      if (!o) { console.warn('[Twin] 芯片件缺失：', n); continue; }
      o.userData.noBatch = true;    // 不参与合批
      o.visible = true;             // 不合批就不会被藏起来
      if (!o.castShadow) { o.castShadow = true; o.receiveShadow = true; }
      this.stageChips.push(o);
      if (n === '工作台_工装75') {
        this.stageChip = o;
        // 原始局部矩阵（复位用）：工装75 是 scene 的直接子节点，几何烘在局部坐标里，
        // 所以「回到原位」只能靠这份矩阵，不能靠 position.set。
        this.stageChipHome = o.matrix.clone();
      }
      if (!this.meshes.includes(o)) this.meshes.push(o);
    }
    if (this.stageChip) {
      const bb = new THREE.Box3().setFromObject(this.stageChip);
      console.info('[Twin] 芯片（工装75）就位吸附面 y=' + bb.max.y.toFixed(4) +
        '，中心 ' + bb.getCenter(new THREE.Vector3()).toArray().map(v => v.toFixed(3)).join(', '));
    }
  }

  /* ---------- 芯片台补满：按实体图 1:1 新建两只芯片放进两个空坑位（第 163 轮） ----------
   * 芯片台（工作台_工装02）是一个 mesh 里叠放两座一模一样的台子，每座 3 列坑位：
   *   · 上层台（y≈2.38）：三只芯片 工装75/76/77 已占满三列（局部 x 0.5995/0.6785/0.7585，
   *     局部 z 中心 0.3258、世界 x≈2.023）；
   *   · 下层台（y≈2.06）：只有一只芯片 工装74（局部 x 0.7595、局部 z 中心 0.4758、
   *     世界 x≈1.665），**第 1、2 列（局部 x 0.5995 / 0.6785）是空坑位**。
   * 用户截图点名这两个空坑位「装上芯片就行」。
   *
   * 实体图是一颗 Intel LGA115x 桌面 CPU：深绿 PCB 基板 + 中央一块银色金属散热顶盖（IHS，
   * 四角切角的八边形、占基板约 70%）。这里按 1:1 用程序化几何重建：
   *   · 基板：88.3×88.3×1.5 mm 深绿 PCB 薄板（墨绿，哑光）；
   *   · 顶盖：约 62×62 mm 八边形银色拉丝金属盖，厚 5.7 mm，居中凸起（复用加热台顶板的
   *     拉丝铝配方：color #aeb3b7 / rough 0.30 / metal 0.96 + 拉丝 roughnessMap/normalMap）。
   *   总厚 7.2 mm —— 与原有芯片工装74/75/76/77 完全一致，顶面/底面精确对齐坑位。
   *
   * 坐标全部用 root（Group "Scene"）局部系，与工装74 同一套（geometry 烘在局部坐标、
   * object 矩阵为单位阵）：
   *   · 两列 x 中心 0.5995 / 0.6785（与工装75/76 逐列对齐）；
   *   · 空坑位 z 中心 0.475826、y 底面 0.870013 / 顶面 0.873012（与工装74 完全一致）。
   *
   * 挂 this.root（与工装74 同父级），noBatch + 独立 userData.cn/matOriginal —— 可单独拾取、
   * 进部件树，但不进合批、也不会被流程动画带着走。
   */
  #addStageChips() {
    // mm → root 局部单位：world(米) = local × 2.386，故 1 mm = 0.001/2.386 local
    const mm = 0.001 / 2.386016545956327;
    const env = this.#cabinetEnv();
    const BM = this.#brushMaps();      // 拉丝铝 roughnessMap / normalMap（复用加热台顶板配方）

    // 深绿 PCB 基板材质（墨绿、哑光，实体图 LGA 基板）
    const pcbMat = new THREE.MeshStandardMaterial({
      name: '新_芯片_基板_深绿PCB',
      color: 0x1a3b27,
      roughness: 0.52,
      metalness: 0.06,
      envMap: env,
      envMapIntensity: 0.55,
    });
    // 银色金属顶盖（IHS）材质：拉丝铝，F0≈0.92 必须 metalness 近 1
    const ihsMat = new THREE.MeshStandardMaterial({
      name: '新_芯片_顶盖_拉丝银',
      color: 0xaeb3b7,
      roughness: 0.30,
      metalness: 0.96,
      roughnessMap: BM.rough,
      normalMap: BM.normal,
      normalScale: new THREE.Vector2(0.30, 0.30),
      envMap: env,
      envMapIntensity: 1.05,
    });

    // 八边形顶盖 Shape（62 mm 方形、四角各切 10 mm，即实体图 IHS 的缺角轮廓）
    const half = 62 * mm / 2;          // 31 mm 半宽
    const cut = 10 * mm;               // 切角 10 mm
    const shape = new THREE.Shape();
    shape.moveTo(-half + cut, -half);
    shape.lineTo(half - cut, -half);
    shape.lineTo(half, -half + cut);
    shape.lineTo(half, half - cut);
    shape.lineTo(half - cut, half);
    shape.lineTo(-half + cut, half);
    shape.lineTo(-half, half - cut);
    shape.lineTo(-half, -half + cut);
    shape.closePath();
    // 沿 +z 挤出顶盖厚度，再 rotateX(-90°) 让挤出面转成水平（+z → +y）
    const ihsGeo = new THREE.ExtrudeGeometry(shape, { depth: 5.7 * mm, bevelEnabled: false });
    ihsGeo.rotateX(-Math.PI / 2);

    const pcbGeo = new THREE.BoxGeometry(88.3 * mm, 1.5 * mm, 88.3 * mm);

    const done = [];
    const cols = [0.5995, 0.6785];        // 下层台第 1、2 列（第 3 列已有工装74）
    const z = 0.475826;                   // 下层台芯片行中心（与工装74 一致）
    const yBase = 0.870013;               // 坑底（芯片底面，与工装74 底面一致）
    const pcbThick = 1.5 * mm;            // 基板厚
    cols.forEach((x, i) => {
      const grp = new THREE.Group();
      grp.name = '芯片台_空坑芯片' + (i + 1);

      const pcb = new THREE.Mesh(pcbGeo, pcbMat);
      pcb.name = '芯片台_空坑芯片' + (i + 1) + '_基板';
      pcb.userData.noBatch = true;
      pcb.userData.cn = '芯片';
      pcb.userData.matOriginal = pcbMat;
      pcb.userData.emissiveOriginal = pcbMat.emissive ? pcbMat.emissive.clone() : null;
      pcb.castShadow = true; pcb.receiveShadow = true;
      pcb.position.set(x, yBase + pcbThick / 2, z);          // 基板底面贴坑底
      grp.add(pcb);

      const ihs = new THREE.Mesh(ihsGeo, ihsMat);
      ihs.name = '芯片台_空坑芯片' + (i + 1) + '_顶盖';
      ihs.userData.noBatch = true;
      ihs.userData.cn = '芯片·散热顶盖';
      ihs.userData.matOriginal = ihsMat;
      ihs.userData.emissiveOriginal = ihsMat.emissive ? ihsMat.emissive.clone() : null;
      ihs.castShadow = true; ihs.receiveShadow = true;
      ihs.position.set(x, yBase + pcbThick, z);   // ExtrudeGeometry 底面在 y=0：顶盖底面贴基板顶面、顶面与芯片顶面齐平
      grp.add(ihs);

      this.root.add(grp);
      this.meshes.push(pcb, ihs);
      done.push(grp.name);
    });
    console.info('[Twin] 芯片台下层台两个空坑位已补满 ' + cols.length + ' 只芯片（按实体图 1:1：深绿 PCB + 银色拉丝顶盖）：'
      + done.join(' / '));
  }

  /* ---------- 井升推料台里的散热器（工装10） ----------
   * 流程四由「推料气缸」（flowaction #buildAirCyl 新建）沿 +z 水平推出推料槽，
   * 越过块前脸后落 18.4 mm 到传送带，再送去校准斜台 / 盖子台。
   * 它是 88.3×57.3×88.3 的带翅片方块，静止时坐在 工装05 两条侧轨上
   * （实测 x 0.8631~0.9514 / y 2.0272~2.0845 / z −0.2095~−0.1212，轨顶 = 件底 2.0272）。
   * 件前后 ±z 完全贯通（推料槽），±x 在 70 mm 处是槽壁 —— 水平推出是唯一可行路径；
   * 件上方 2.1155 是盖板、下方 2.0272 是侧轨，滚/推都不会碰。
   * 必须在 #buildBatches() 之前打 noBatch，否则合批后再也没法单独搬它。
   */
  #markHeatsink() {
    this.heatSink = null;
    const o = this.root.getObjectByName('工作台_工装10') || this.scene.getObjectByName('工作台_工装10');
    if (!o) { console.warn('[Twin] 散热器（工装10）缺失'); return; }
    o.userData.noBatch = true;
    o.visible = true;
    if (!o.castShadow) { o.castShadow = true; o.receiveShadow = true; }
    this.heatSink = o;
    // 原始局部矩阵（复位用）：与工装75 同一套处理 —— 几何烘在局部坐标里
    this.heatSinkHome = o.matrix.clone();
    if (!this.meshes.includes(o)) this.meshes.push(o);
    const bb = new THREE.Box3().setFromObject(o);
    console.info('[Twin] 散热器（工装10）就位：中心 ' +
      bb.getCenter(new THREE.Vector3()).toArray().map(v => v.toFixed(3)).join(', ') +
      '，y ' + bb.min.y.toFixed(4) + '~' + bb.max.y.toFixed(4));
  }

  /* ---------- 传送带：挑出带面上的料块 ---------- */
  #markBelt() {
    // 传送带默认停止：没有面板指令就不动（统一由流程控制面板启停）
    this.belt = { groups: [], t: 0, zStart: BELT.zStart, zEnd: BELT.zEnd, speed: BELT.speed, paused: true };
    const src = [];
    for (const n of BELT.chips) {
      const o = this.root.getObjectByName(n);
      if (!o) { console.warn('[Twin] 传送带料块缺失：', n); continue; }
      o.userData.beltChip = true;
      o.visible = true;                 // 不参与合批 → 保持可见
      src.push(o);
    }
    this.belt.src = src;
  }

  /* ---------- 传送带：复制料块并循环输送 ---------- */
  #buildBelt() {
    const src = this.belt && this.belt.src;
    if (!src || !src.length) return;

    this.root.updateMatrixWorld(true);
    const parent = src[0].parent || this.root;
    const invPar = parent.matrixWorld.clone().invert();

    // 原件相对父级的变换（合批前的位置），克隆件照此摆放
    const local = src.map(m => invPar.clone().multiply(m.matrixWorld));
    // 料块几何是“烘在局部坐标里”的（节点矩阵可能为单位阵），
    // 所以基准位置要用世界包围盒中心换算回父级坐标，不能只看矩阵平移量。
    const box = new THREE.Box3().setFromObject(src[0]);
    const centerLocal = box.getCenter(new THREE.Vector3()).applyMatrix4(invPar);
    const baseZ = centerLocal.z;
    this.belt.baseZ = baseZ;
    const travel = this.belt.zEnd - this.belt.zStart;

    const groups = [];
    for (let i = 0; i < BELT.count; i++) {
      const g = new THREE.Group();
      g.name = 'BELT_CHIP_' + i;
      parent.add(g);

      if (i === 0) {
        // 第一块直接沿用模型里的原件（attach 保持世界位置不变）
        src.forEach(m => g.attach(m));
      } else {
        local.forEach((mx, k) => {
          const m = new THREE.Mesh(src[k].geometry, src[k].material);
          m.name = src[k].name + '_clone' + i;
          m.matrixAutoUpdate = false;
          m.matrix.copy(mx);
          m.castShadow = false;
          m.receiveShadow = false;
          m.userData.beltChip = true;
          g.add(m);
        });
      }
      groups.push({ g, phase: i / BELT.count });
    }
    this.belt.groups = groups;
    this.belt.travel = travel;
    this.#updateBelt(0);
  }

  /* ---------- 传送带：每帧推进（输送速度恒定，与机械臂动作互不影响） ---------- */
  #updateBelt(dt) {
    const B = this.belt;
    if (!B || !B.groups.length || B.paused) return;
    B.t += dt || 0;
    const travel = B.travel || (B.zEnd - B.zStart);
    const offset0 = B.zStart - B.baseZ;
    for (const c of B.groups) {
      const s = ((B.t * B.speed / travel) + c.phase) % 1;
      c.g.position.z = offset0 + s * travel;
    }
  }

  /* ---------- 合并批次（渲染优化，不影响拾取） ---------- */
  /**
   * 修正 rig 层级：这套 GLB 里 RIG_J1 名下**一个网格都没有**，
   * 回转座（机械臂_大臂02 —— 底座上带两侧颊板的那个 yoke）被绑在 RIG_J2 下，
   * 于是大臂一俯仰，回转座就跟着倾倒、从固定的底座上掀起来（像断了一节）。
   * 这里把回转座、以及完全落在它包围盒内的小件（轴盖、螺钉）改挂到 RIG_J1，
   * 让它只跟随 J1 回转；大臂本体（机械臂_大臂01）仍留在 J2。
   */
  #regroupColumn() {
    const j1 = this.root.getObjectByName('RIG_J1');
    const j2 = this.root.getObjectByName('RIG_J2');
    const yoke = this.root.getObjectByName('机械臂_大臂02');
    if (!j1 || !j2 || !yoke || yoke.parent === j1) return;

    this.root.updateMatrixWorld(true);
    // 世界坐标下取回转座包围盒，外扩 2 cm 作容差
    const box = new THREE.Box3().setFromObject(yoke).expandByScalar(0.02);
    const move = [yoke];
    for (const c of j2.children.slice()) {
      if (!c.isMesh || c === yoke) continue;
      if (c.name === '机械臂_大臂01') continue;          // 大臂本体必须跟 J2
      const bb = new THREE.Box3().setFromObject(c);
      if (!bb.isEmpty() && box.containsBox(bb)) move.push(c);
    }
    for (const m of move) j1.attach(m);                  // attach：保持世界位姿不变
    this.columnParts = move.map(m => m.name);
    console.info('[Twin] 回转座改挂 RIG_J1：', this.columnParts.join(', '));
  }

  /* ---------- 机械臂外形：按 ABB IRB 1200-5/0.9 实机三视图重建 ---------- */
  /**
   * 第 37 轮曾按「大致印象」做过一版，第 96 轮用户对着实机照片指出模样不对
   * （肩部像花瓶、大臂是圆头扁板、肘部支出一个大圆桶、腕部与小臂错开 42 mm），
   * 于是按实体铭牌型号 **IRB 1200-5/0.9**（臂展 0.9 m / 负载 5 kg / 本体 54 kg）
   * 的三视图重做，几何全部在 js/irb1200.js 里参数化生成：
   *
   *   · 底座：方底板（四角地脚螺栓沉孔）→ 圆筒（中部一道分型槽）→ 顶部唇口；
   *   · 回转座：带竖直分型面的铸件，Z 向鼓起成髋、X 向收窄，顶部一圈轴承座；
   *   · 大臂：轴头两侧 Ø0.285 圆形端盖（12 颗内六角螺栓 + 中央凸台，实机最抢眼
   *     的特征），方箱梁 + 肘头，外侧贴红色标识带；
   *   · 小臂：叉形（两块圆盘端盖抱住肘头）+ 过渡铸件 + 细长梁，梁中心线在腕部
   *     抬升 42.4 mm（骨架给定的偏置）；
   *   · 腕部：J4 回转筒 + J5 双颊叉 + 法兰盘；黑色波纹管沿腰侧→大臂→小臂走线。
   *
   * 每个零件挂在对应的 RIG_Jn 局部坐标里，**骨架、关节角、动画、标注锚点全不动**；
   * 原始手臂网格只隐藏、不删除（悬停读数、部件树仍按原名可查），也不参与合批。
   *
   * 关节链（GLB 原始尺寸，m）：J1→J2 = 0.402，J2→J3 = 0.448，
   * J3→腕心 = 0.451，腕心→法兰 = 0.083 —— 新外形的关节中心全部压在这些点上。
   * 外形自检：node tools/qa/check_irb1200.js
   */
  #buildArm() {
    const ref = this.root.getObjectByName('机械臂_大臂01') || this.root.getObjectByName('工作台_工装04');
    if (!ref) return;
    const white = ref.material;

    const mk = (name, tint, rough, metal) => {
      const m = white.clone();
      m.name = name;
      if (m.color) m.color = m.color.clone().multiplyScalar(tint);
      if ('roughness' in m) m.roughness = rough;
      if ('metalness' in m) m.metalness = metal;
      if (m.emissive) m.emissive = new THREE.Color(0x000000);
      return m;
    };
    // 主白件保持原材质（用户要求保留原始颜色），灰件略深，深色件做螺栓/密封圈
    const mats = {
      white: white,
      grey: mk('IRB1200_灰', 0.92, 0.55, 0.05),
      dark: mk('IRB1200_深', 0.26, 0.7, 0.2),
    };

    // 隐藏原始手臂（含关节件），并从拾取/合批列表里摘掉
    const OLD = /^(机械臂_|关节_肘圆柱|工作台_工装04$)/;
    const drop = new Set();
    this.root.traverse(o => {
      if (!o.isMesh) return;
      if (!OLD.test(o.name || '')) return;
      o.visible = false;
      o.castShadow = false;
      drop.add(o);
    });
    this.meshes = this.meshes.filter(m => !drop.has(m));

    // 第 99 轮：优先用用户提供的 STL 外形（models/abb_arm.glb）；没加载上才回退程序化 IRB1200
    const parts = this.armScene
      ? buildAbbArm(this.root, mats, this.armScene)
      : buildIRB1200(this.root, mats);
    for (const m of parts) {
      m.userData.matOriginal = m.material;
      m.userData.emissiveOriginal = m.material.emissive ? m.material.emissive.clone() : null;
      this.meshes.push(m);
    }
    this.armParts = parts.map(m => m.name);
    this.armHidden = [...drop].map(m => m.name);
    console.info('[Twin] IRB1200 外形重建：新建', parts.length, '件，隐藏原手臂', drop.size, '件');
  }

  /* ============================================================
   * 柜体分色（第 148 轮）
   * ------------------------------------------------------------
   * 用户给了三张实拍：柜体不是深灰黑箱，而是
   *   · 大面积**暖白/浅灰白**烤漆门板（略带米调，不是纯白）
   *   · 一个**橙红（陶土橙）端柜**：端面整片橙 + 长边最靠端的一跨橙
   *   · 门与门、门与抽屉之间是**深色缝**，上下压**银灰铝型材**导轨
   *   · 拉手 / 铰链 / 锁芯是**不锈钢/镀铬**，不是柜体色
   *   · 柜子**坐在深色踢脚**上（底部一圈暗带）
   * 原来 48 个分件共用 `新_柜体深灰`（#33373c），所以整台柜子是一块黑板。
   *
   * 做法：合批之前按件替换材质（白/橙/钢/暗/缝 五种）。合批按材质 uuid 分桶，
   * 于是柜体从 1 个批次变成约 5 个 —— draw call 只多 4 个。
   * 再补三样实拍里有、模型里没有的细节（都是薄板/方管，同样进合批）：
   *   · +x 长边右侧抽屉区的两道横缝 + 边框缝（原来那一段是两块整板，读不出抽屉）
   *   · 双开门与抽屉的**拉手**（12 mm 方钢 + 两个垫脚）
   *   · 端柜立面的一道竖缝（实拍端面是双门）
   *
   * 坐标全部按世界坐标写（root 有 2.386 倍缩放，必须在烘焙前用世界值）。
   * 柜体实测包络：x −1.51 ~ 1.37、y 0 ~ 1.60、z −2.80 ~ 2.80。
   * ============================================================ */
  /* ============================================================
   * 铝型材表面贴图（第 150 轮，程序生成，无外部资源）
   * ------------------------------------------------------------
   * 真实拉丝阳极氧化铝的三个特征，这里逐一落到参数上：
   *   ① 发丝：沿板材长边连续、行间 ±8% 的细密明暗（只进 roughness，不进 albedo ——
   *      铝的拉丝细节几乎全在镜面通道，写进底色会变成"脏"）；
   *   ② 斑驳：低频、大尺度的光泽不匀（0.026 / 0.018 两级），避免大面积死板；
   *   ③ 微法线：由发丝高度沿 V 差分得到，幅度极小（normalScale 0.3），
   *      只用来让高光边缘"毛"一点，不能做成灯芯绒。
   * 平铺：行内沿 U 恒定 + 低频用整数周期正弦 → 四边无缝；UV 见 #boxUV（tile 0.10 m ≈ 0.2 mm/发丝）。
   * ============================================================ */
  #brushMaps() {
    if (this._brush) return this._brush;
    const S = 512;
    const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

    // ① 逐行发丝：1 px 行 + 偶发亮丝 / 暗丝带
    //    幅度只取 ±4%：真实拉丝在 1 m 视距下是「丝光」而不是能数出来的条纹，
    //    第一版 ±7.5% + 强低频斑驳直接读成木纹，这里整体压掉一半。
    const rows = new Float32Array(S);
    for (let y = 0; y < S; y++) {
      let v = 0.56 + (hash(y + 1) - 0.5) * 0.070;
      if (hash(y * 3.7 + 11) > 0.86) v += 0.028;
      if (hash(y * 7.3 + 29) < 0.10) v -= 0.024;
      rows[y] = v;
    }
    /* 循环平滑两遍：让首行与末行自然接上，否则 tile 边界每 0.10 m 会出现一道横向接缝
       （第一版 tile 0.30 m 时看不出来，收细到 0.10 m 后必须处理）。 */
    for (let it = 0; it < 2; it++) {
      const t = rows.slice();
      for (let y = 0; y < S; y++) {
        rows[y] = 0.5 * t[y] + 0.25 * t[(y - 1 + S) % S] + 0.25 * t[(y + 1) % S];
      }
    }
    // ② 低频斑驳（整数周期，四边可平铺）：幅度压到 0.008/0.005，
    //    只负责让大面积光泽「不匀」，不能形成可见的木纹带。
    const H = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const low = 0.008 * Math.sin(2 * Math.PI * u * 2 + 0.7) * Math.sin(2 * Math.PI * v * 3 + 1.1)
                  + 0.005 * Math.sin(2 * Math.PI * u * 5 + 0.3) * Math.sin(2 * Math.PI * v * 7 + 2.0);
        H[y * S + x] = Math.max(0.38, Math.min(0.72, rows[y] + low));
      }
    }
    // ③ 写图：roughness（.g 有效）与切线空间法线
    const mk = (fill) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const ctx = cv.getContext('2d');
      const img = ctx.createImageData(S, S);
      fill(img.data);
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      return t;
    };
    const rough = mk(d => {
      for (let i = 0; i < S * S; i++) {
        const g = Math.round(H[i] * 255);
        d[i * 4] = g; d[i * 4 + 1] = g; d[i * 4 + 2] = g; d[i * 4 + 3] = 255;
      }
    });
    const K = 7.0;                      // 差分增益：越小越平，7 对应"指尖能摸出方向"的级别
    const normal = mk(d => {
      for (let y = 0; y < S; y++) {
        const yp = (y + 1) % S, ym = (y - 1 + S) % S;
        for (let x = 0; x < S; x++) {
          const dh = H[yp * S + x] - H[ym * S + x];
          const ny = -dh * K, nz = 1, l = Math.hypot(ny, nz);
          const i = (y * S + x) * 4;
          d[i]     = 128;                                   // nx = 0
          d[i + 1] = Math.round((ny / l * 0.5 + 0.5) * 255);
          d[i + 2] = Math.round((nz / l * 0.5 + 0.5) * 255);
          d[i + 3] = 255;
        }
      }
    });
    this._brush = { rough, normal, tile: 0.10 };
    console.info('[Twin] 铝型材贴图：' + S + '² 拉丝 roughness + 微法线，tile 0.10 m / 约 0.2 mm 一根发丝');
    return this._brush;
  }

  /* 粉末喷涂「橘皮」微法线（第 154 轮）
     静电粉末固化时树脂流平不充分，表面会留下 50~100 μm、波长 3~7 mm 的缓起伏，
     业内叫「橘皮」。它不是缺陷，而是喷粉件区别于喷漆 / 塑料的识别特征：
     大块平板正对光源时，因为橘皮而微微「起绒」，不会糊成一片死白。
     这里生成一张很弱的高度场（3 组整数周期正弦 + 稀疏颗粒，四边可平铺），
     沿 U/V 中心差分求切线空间法线。tile 0.07 m ⇒ 一个起伏约 5~7 mm。
     幅度刻意压住：正常视距下只应感觉到「表面不是镜子」，不应看出凹凸。 */
  #powderMaps() {
    if (this._powder) return this._powder;
    const S = 256;
    const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const H = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++) {
        const u = x / S;
        H[y * S + x] = 0.5
          + 0.055 * Math.sin(2 * Math.PI * u * 6 + 0.9) * Math.sin(2 * Math.PI * v * 7 + 0.4)
          + 0.040 * Math.sin(2 * Math.PI * (u * 11 + v * 8) + 1.7)
          + 0.026 * Math.sin(2 * Math.PI * (u * 19 - v * 16) + 2.3)
          + 0.010 * (hash(x * 1.7 + y * 31.3) - 0.5);
      }
    }
    const data = new Uint8Array(S * S * 4);
    const K = 2.4;                                   // 差分系数：越大起伏越明显
    for (let y = 0; y < S; y++) {
      const yn = (y + 1) % S, yp = (y - 1 + S) % S;
      for (let x = 0; x < S; x++) {
        const xn = (x + 1) % S, xp = (x - 1 + S) % S;
        const du = H[y * S + xn] - H[y * S + xp];
        const dv = H[yp * S + x] - H[yn * S + x];
        const nx = -du * K, ny = -dv * K, nz = 1;
        const l = Math.hypot(nx, ny, nz);
        const i = (y * S + x) * 4;
        data[i]     = Math.round((nx / l * 0.5 + 0.5) * 255);
        data[i + 1] = Math.round((ny / l * 0.5 + 0.5) * 255);
        data[i + 2] = Math.round((nz / l * 0.5 + 0.5) * 255);
        data[i + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    this._powder = { normal: tex, tile: 0.07 };
    console.info('[Twin] 粉末喷涂橘皮法线：' + S + '²，tile 0.07 m / 起伏约 5~7 mm');
    return this._powder;
  }

  /* 三平面 box 投影 UV（第 150 轮）
     合批后的几何只剩 position/normal（原 GLB 柜体也没有 uv），按面法线主轴选投影平面：
       ±X 面 → (z, y)   ±Y 面 → (x, z)   ±Z 面 → (x, y)
     再乘 1/tile —— 合批坐标已经是世界米，所以板面多大、纹理密度就多密，不会一块板拉花。 */
  #boxUV(geo, tile = 0.10) {
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    if (!pos || !nor) return;
    const n = pos.count, uv = new Float32Array(n * 2), s = 1 / tile;
    for (let i = 0; i < n; i++) {
      const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
      let u, v;
      if (ax >= ay && ax >= az) { u = pos.getZ(i); v = pos.getY(i); }
      else if (ay >= az) { u = pos.getX(i); v = pos.getZ(i); }
      else { u = pos.getX(i); v = pos.getY(i); }
      uv[i * 2] = u * s; uv[i * 2 + 1] = v * s;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  /* 柜体专用环境（第 150 轮，PMREM）
     金属件的亮度与质感几乎全部来自环境反射，而 scene.environment 用的 RoomEnvironment
     是个半开放暗房间（平均辐射 ~0.15），朝 +x 的柜门只能反射到暗侧 → 白铝直接被压成中灰。
     这里单独给柜体烘一个「摄影棚」：浅灰内壁 + 顶部大柔光箱 + 左暖右冷两块侧光板，
     让拉丝面出现沿水平方向的条状高光，同时不影响场景里任何其它物体的光照。 */
  #cabinetEnv() {
    if (this._cabEnv) return this._cabEnv;
    const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
    const s = new THREE.Scene();
    const panel = (w, h, col, p) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }),
      );
      m.position.set(p[0], p[1], p[2]);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    // 内壁：中性浅灰（漫射底）
    s.add(new THREE.Mesh(
      new THREE.SphereGeometry(12, 32, 20),
      new THREE.MeshBasicMaterial({ color: lin(0.28, 0.30, 0.31), side: THREE.BackSide }),
    ));
    panel(7.0, 3.4, lin(6.2, 6.2, 5.9), [0, 9.6, 0.4]);       // 顶棚柔光箱（主高光带）
    panel(4.6, 3.0, lin(1.70, 1.52, 1.26), [-8.2, 3.0, 4.6]);  // 左前暖补光
    panel(3.2, 4.2, lin(1.25, 1.50, 1.78), [8.6, 3.4, 1.4]);   // 右侧冷窗光
    /* 正面一块中等亮度柔光板（第 150 轮补）：+x 朝向的柜门反射方向朝 −x，
       没有这块板时平板门只能反射到暗侧内壁，整面会「均匀地灰」、读不出金属；
       加上它，门板正面才有一块被糊开的亮区 + 四周渐暗 —— 这是铝板最典型的读法。 */
    panel(5.0, 3.0, lin(1.05, 1.06, 1.08), [-8.6, 3.4, 3.2]);
    /* 地面：柜门（竖直面）的反射方向略朝下，真实照片里门板下半截反射的是浅色地砖 ——
       没有这块「地面」，下半截只能反射暗内壁，门板会均匀发灰。 */
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.MeshBasicMaterial({ color: lin(0.62, 0.63, 0.64) }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -7;
    s.add(ground);

    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = pm.fromScene(s, 0.02);
    this._cabRT = rt;                 // 保留 renderTarget 引用，避免 framebuffer 被提前回收
    this._cabEnv = rt.texture;
    pm.dispose();
    s.traverse(o => {
      if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
    });
    console.info('[Twin] 柜体专用环境：顶部柔光箱 + 左暖右冷侧光（PMREM），仅用于铝型材柜体');
    return this._cabEnv;
  }

  #paintCabinet() {
    /* 【第 150 轮】整台设备的柜体改为**铝型材**：6063-T5 挤压型材 + 阳极氧化。
     * 依据（公开资料）：
     *   · GB/T 5237.1 装饰型材，氧化膜 Aa10~Aa15（平均 10~15 μm），封孔后呈哑光银白；
     *   · 哑光阳极氧化 Ra 0.8~1.6 μm、拉丝面 Ra≈0.4 μm —— 对应 PBR roughness 0.25~0.45；
     *   · 实测金属 F0：铝 ≈ (0.913, 0.921, 0.925) 线性，sRGB 约 245/246/246，金属度必须贴近 1，
     *     低于 0.8 会立刻读成塑料（见 pbr-values / UE brushed metal 条）。
     * 做法：五种颜色关系不动（用户上一轮已按实拍确认白门 / 橙端柜 / 银导轨 / 深踢脚），
     * 只把「漆面」换成「阳极氧化铝」——低粗糙 + 高金属度 + 沿 U 的细拉丝 + 由拉丝差分出的
     * 微法线；橙色是电解着色的阳极氧化橙（#b85a31 ~ RAL 2004 一档），不是喷漆。
     * 贴图见 #brushMaps()，UV 由 #boxUV() 按世界尺度重算（原几何没有 uv）。 */
    const BR = this.#brushMaps();
    const ENV = this.#cabinetEnv();
    const alu = (name, color, rough, metal, env, emis) => {
      const m = new THREE.MeshStandardMaterial({
        name, color, roughness: rough, metalness: metal,
        roughnessMap: BR.rough, normalMap: BR.normal,
        normalScale: new THREE.Vector2(0.30, 0.30),
        envMap: ENV, envMapIntensity: env, emissive: emis, emissiveIntensity: 1.0,
      });
      m.userData.anodized = true;      // 让 #buildBatches 事后补 UV
      return m;
    };
    const M = {
      // 银白阳极氧化（哑光）：roughnessMap 均值 0.56 → 有效 0.36
      // 金属的亮度全靠环境反射，RoomEnvironment 平均只有 0.5 上下，env 必须拉到 1.7 才回到「白铝」；
      // albedo 取 0.95 线性（铝 F0 0.913），是这一档里最亮、又不会过曝的位置。
      white: alu('新_柜体白', 0xeaeceb, 0.45, 0.90, 1.05, 0x141514),
      // 电解着色阳极氧化橙：albedo 即 F0，橙色本身会吸掉绿蓝，必须比目标色更亮更饱和
      orange: alu('新_柜体橙', 0xce6837, 0.55, 0.84, 1.00, 0x180703),
      // 亮银型材（导轨 / 拉手 / 铰链）：机械拉丝 + 封孔，比板面光、比板面暗一点才拉得开层次
      steel: alu('新_柜体钢', 0xa9afb2, 0.30, 0.96, 1.05, 0x121313),
      // 深灰阳极氧化（踢脚 / 电气盒）
      dark: alu('新_柜体暗', 0x3a3f44, 0.55, 0.78, 0.85, 0x0a0c0e),
      // 门缝：黑缝里是侧壁阴影，保持近黑、少反射
      seam: alu('新_柜体缝', 0x14181a, 0.80, 0.60, 0.40, 0x000000),
    };

    const DARK_BY_NAME = new Set(['工作台_柜体02']);   // 端头那只黑色电气盒（实拍照片 3）
    const WHITE_BY_NAME = new Set(['工作台_柜体03']);  // +x 抽屉区中间那道凹横梁（刷白 → 连续抽屉）

    let nW = 0, nO = 0, nS = 0, nD = 0;
    for (const m of this.meshes) {
      if (!m.isMesh || !m.material || m.material.name !== '新_柜体深灰') continue;
      const bb = new THREE.Box3().setFromObject(m);
      const sz = bb.getSize(new THREE.Vector3());
      const c = bb.getCenter(new THREE.Vector3());
      const mx = Math.max(sz.x, sz.y, sz.z);
      const mn = Math.min(sz.x, sz.y, sz.z);

      let mat = M.white;
      if (WHITE_BY_NAME.has(m.name)) mat = M.white;
      else if (DARK_BY_NAME.has(m.name)) mat = M.dark;
      else if (mx < 0.16) mat = M.steel;                                  // 拉手 / 铰链 / 锁芯
      else if (c.y < 0.06) mat = M.dark;                                  // 踢脚 / 底板
      else if (mn < 0.10 && (sz.y < 0.30 || (sz.x < 0.20 && sz.z < 0.20))) {
        mat = M.steel;                                                    // 铝型材导轨 / 立柱
      } else if (c.z > 1.34) mat = M.orange;                              // +z 端柜（端面整面橙，见下）

      m.material = mat;
      m.userData.matOriginal = mat;
      m.userData.emissiveOriginal = mat.emissive ? mat.emissive.clone() : null;
      if (mat === M.white) nW++; else if (mat === M.orange) nO++;
      else if (mat === M.steel) nS++; else nD++;
    }

    /* 补件工具：世界坐标直接进 scene（root 的缩放管不到这里），并登记进 this.meshes
       让 #buildBatches 按材质合成两个批次。 */
    const add = (mat, w, h, d, x, y, z, name) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(x, y, z);
      mesh.name = name;
      mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.updateMatrixWorld(true);
      this.scene.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };

    /* ① 抽屉区（+x 长边、z −2.52 ~ −0.58）加两道横缝 + 两侧竖缝：
       这一段原本是 0.87 + 0.585 两块整板，读不出「三只抽屉」。 */
    const SX = 1.3565, SD = 0.006;
    for (const y of [0.545, 1.045]) add(M.seam, SD, 0.013, 1.945, SX, y, -1.549, '柜体_抽屉缝');
    for (const z of [-2.517, -0.581]) add(M.seam, SD, 1.50, 0.013, SX, 0.79, z, '柜体_抽屉边缝');

    /* ② 拉手：双开门两只竖把手（对缝两侧），抽屉三只横把手（12 mm 方钢 + 两只垫脚） */
    const handleV = (x, z) => {
      add(M.steel, 0.022, 0.36, 0.026, x, 0.86, z, '柜体_门拉手');
      for (const dy of [0.14, -0.14]) add(M.steel, 0.030, 0.024, 0.022, x - 0.014, 0.86 + dy, z, '柜体_拉手垫');
    };
    handleV(1.392, 0.492);      // 门 34（z 0.40 ~ 1.30）的合页对侧
    handleV(1.392, 0.302);      // 门 37（z −0.51 ~ 0.39）
    for (const y of [0.29, 0.80, 1.31]) {
      add(M.steel, 0.022, 0.026, 0.44, 1.392, y, -1.549, '柜体_抽屉拉手');
      for (const dz of [0.16, -0.16]) add(M.steel, 0.030, 0.022, 0.026, 1.378, y, -1.549 + dz, '柜体_拉手垫');
    }

    /* ③ 端柜立面（+z，2.53 × 1.60）：**整面橙**（用户复核：这一面全橙）。
       端面板本体（柜体41）已随端柜一起刷橙，这里只保留一樘门的分缝、拉手与铰链 ——
       实拍照片 2 里端面就是一整片橙板，左边一列铰链、右边一樘门带竖拉手。 */
    /* 端面门的铰链 ×3（实拍照片 2/3 里门边一列银铰链），挂在门轴一侧 */
    for (const hy of [0.30, 0.80, 1.30]) {
      add(M.steel, 0.036, 0.105, 0.020, -1.235, hy, 2.807, '柜体_端门铰链');
    }
    add(M.steel, 0.022, 0.36, 0.026, 0.30, 0.86, 2.806, '柜体_端门拉手');
    for (const dy of [0.14, -0.14]) add(M.steel, 0.022, 0.024, 0.030, 0.30, 0.86 + dy, 2.795, '柜体_拉手垫');
    add(M.seam, 0.012, 1.52, 0.007, 0.193, 0.795, 2.8035, '柜体_端门缝');

    /* ④ 踢脚：柜底一圈 90 mm 深色收边，压掉「柜子浮在地面光带上」的那条亮缝 */
    add(M.dark, 2.94, 0.115, 5.72, -0.07, 0.0575, 0.0, '柜体_踢脚');

    console.info('[Twin] 柜体分色：白 ' + nW + ' / 橙 ' + nO + ' / 钢 ' + nS + ' / 暗 ' + nD +
      ' 件；补抽屉缝 4、拉手 5、端门缝 1');
  }

  /* ============================================================
   * 成品桥 1 / 2 / 3 配色（第 153 轮）
   * ------------------------------------------------------------
   * 用户指定（不可改）：**成品桥1 = 红、成品桥2 = 白、成品桥3 = 黑**。
   * 对应关系按第 25 轮「编号方向对调」实测，不是按 x 升序：
   *   成品桥1 = 工作台_工装37（最右，x −0.393）
   *   成品桥2 = 工作台_工装36（中间，x −0.638）
   *   成品桥3 = 工作台_工装35（最左，x −0.883）
   *
   * 工艺依据（公开资料）：
   *   · 基材 6063-T5 挤压型材，前处理（脱脂 / 碱洗 / 铬化）后**静电粉末喷涂**，
   *     聚酯粉末、干膜 60~90 μm、60° 光泽 20~40 GU（哑光）——这是工业设备彩色铝件的主流做法；
   *   · 色号取 RAL Classic：3020 交通红 #C1121C、9016 交通白 #F0F2EE、9005 墨黑 #1D1D1D；
   *   · 粉末涂层是**介电层**，金属度应接近 0（不是金属漆），颜色因此不会被金属反射吃掉，
   *     红就是红、白就是白 —— 这点和第 150 轮柜体（裸阳极氧化铝，metalness 0.9）完全不同。
   *
   * 为什么必须打 noBatch 并单独给材质：
   *   这些件本来共用一个 `新_深灰件` 材质，会在 #buildBatches 里被烘进
   *   `BATCH_新_深灰件`（130 万顶点那一批），烘完只剩一个顶点缓冲，再也无法单独改色。
   *   在合批之前换成独立材质 + noBatch，各自成一个 draw call，
   *   几何、位置、拾取、标签锚点全都不动。
   *
   * 【第 154 轮】追加两件「滑桥」（用户截图指定：两个滑桥部件都是白色）：
   *   滑桥1 = 工作台_工装53、滑桥2 = 工作台_工装54（第 33 轮用户直给的编号）。
   *   两件几何 172 × 438 × 534 mm，并排立在工作台右后侧、板面法线沿 ±x。
   *   与成品桥2 用同一档白色（RAL 9016 交通白 / 静电粉末喷涂）—— 同一台设备上的
   *   白色件应当是同一桶粉，参数不另立一套，只是环境强度按这个位置的受光微调。
   * ============================================================ */
  #paintBridges() {
    const SPEC = [
      // 红：RAL 3020 / 半哑光 30~40 GU。红对亮度最敏感，环境强度压低一点避免过曝成橙。
      { node: '工作台_工装37', cn: '成品桥1', color: 0xc1121c, rough: 0.36, metal: 0.10, env: 0.88, emis: 0x160202, cc: 0.55, ccr: 0.30 },
      // 白：RAL 9016 / 哑光。白件在室内会整体偏灰，靠较高的环境强度把亮度拉回来。
      { node: '工作台_工装36', cn: '成品桥2', color: 0xf0f2ee, rough: 0.40, metal: 0.06, env: 0.98, emis: 0x0f0f0f, cc: 0.45, ccr: 0.32 },
      // 黑：RAL 9005 / 半光。黑件反射最弱，清漆层给它的边缘一道柔和高光，才读得出「黑漆」而不是一个洞。
      { node: '工作台_工装35', cn: '成品桥3', color: 0x1d1d1d, rough: 0.28, metal: 0.16, env: 1.22, emis: 0x050505, cc: 0.75, ccr: 0.24 },

      /* ---- 第 154 轮：滑桥 1 / 2 = 白色（RAL 9016，与成品桥2 同一桶粉）----
       * 这两片立在台面右后侧（世界 x ≈ +1.16 / +1.38、z ≈ +0.67），板面法线沿 ±x：
       * 朝 −x 的那面正对柜体棚的正面柔光板，朝 +x 的那面反射右侧冷窗，两面本来就有亮度差，
       * 不必再额外提 env；反而提太高会让薄板边缘打出白边、看着像塑料片。 */
      // 滑桥是薄板件，板面大、没有内部转折，同样的白在它身上会比成品桥更「糊」；
      // 因此 albedo 取到 9016 的上限、env 略提，并用较低的 clearcoat 保住槽口的边缘线。
      { node: '工作台_工装53', cn: '滑桥1', color: 0xf7f8f5, rough: 0.44, metal: 0.05, env: 1.06, emis: 0x121212, cc: 0.42, ccr: 0.33, powder: true },
      { node: '工作台_工装54', cn: '滑桥2', color: 0xf7f8f5, rough: 0.44, metal: 0.05, env: 1.06, emis: 0x121212, cc: 0.42, ccr: 0.33, powder: true },
    ];
    const ENV = this.#cabinetEnv();      // 复用柜体那套摄影棚环境：只影响反射，不改场景光照
    const done = [];
    for (const s of SPEC) {
      const m = (this.root && this.root.getObjectByName(s.node))
        || (this.scene && this.scene.getObjectByName(s.node));
      if (!m || !m.isMesh) { console.warn('[Twin] 上粉缺件：', s.node); continue; }
      m.userData.noBatch = true;         // 不进合批，保持可单独改色 / 拾取
      /* 用 MeshPhysicalMaterial 而不是 Standard：粉末涂层表面有一层交联后的树脂膜，
         表现为「底色哑光 + 一层很淡的清漆高光」。clearcoat 只加镜面反射项、
         不改变底色，所以红仍是红、白仍是白，只是边角多一道柔和反光，不至于像塑料。 */
      const mat = new THREE.MeshPhysicalMaterial({
        name: '新_' + s.cn,
        color: s.color,
        roughness: s.rough,
        metalness: s.metal,
        envMap: ENV,
        envMapIntensity: s.env,
        emissive: s.emis,
        emissiveIntensity: 1.0,
        clearcoat: s.cc,
        clearcoatRoughness: s.ccr,
      });
      /* 滑桥是两片大平板，光秃秃的白在棚里会糊成一块；补橘皮微法线（见 #powderMaps）。
         原几何没有 uv，先按世界尺度做三平面投影再挂图，纹理由此跟真实尺寸走。 */
      if (s.powder) {
        const PM = this.#powderMaps();
        this.#boxUV(m.geometry, PM.tile);
        mat.normalMap = PM.normal;
        mat.normalScale = new THREE.Vector2(0.24, 0.24);
        mat.needsUpdate = true;
      }
      m.material = mat;
      m.userData.matOriginal = mat;      // 拾取高亮克隆的是这一份，否则一点树就退回深灰
      m.visible = true;
      m.castShadow = false;
      m.receiveShadow = false;
      done.push(s.cn + '(' + s.node + ')');
    }
    console.info('[Twin] 上粉配色：' + done.join(' / ') + '；喷雾 RAL3020/9016/9005（滑桥 1/2 = 9016 白）');
  }

  /* ============================================================
   * 传送带「运输带」上黑胶（第 155 轮）
   * ------------------------------------------------------------
   * 用户：「这两个传送带上运输物体的运输带都是黑色的，给带面做个颜色渲染」。
   * 两个件是 传送带 = 工作台_台面04、传送带二 = 工作台_台面09
   * （第 25 轮标签表 + 第 9 轮流程说明；传送带二就是流程九落盒的那条长槽线）。
   *
   * 实测带床断面（probe155a/m 射线 + 平面切割，设备坐标，已含掉头前的世界系）：
   *   台面04：整体 0.587 × 0.360 × 1.823，顶面分三段 —— 左导轨 2.0065（x 0.7354~0.8309）、
   *           中间带面 2.0088（x 0.8309~0.9979，宽 167）、右导轨 2.0065（x 0.9979~1.0933）；
   *           带面沿 z 从 −0.0977 到 1.5951，两端各留 60 mm 端板。
   *   台面09：整体 1.832 × 0.386 × 0.210，顶面同理 —— 两侧台肩 2.0081（各 36 mm）、
   *           中间带面 2.0105（z 2.1177~2.2369，宽 119），沿 x −1.3017~0.5046。
   *   两条带面都比两侧导轨**高约 2.3 mm**（皮带绕在带床上，本来就该略微凸出），
   *   所以只需要在原位铺一条 5 mm 厚的黑胶带，不必改机型、不必改流程高度。
   *
   * 为什么用「贴一条独立带面」而不是给部件换材质：
   *   这两件已经被烘进 `BATCH_新_结构铝`（第 150 轮），运行期换材质对批次无效（第 153 轮同款坑）；
   *   而且整件刷黑会把两侧铝导轨一起吃掉 —— 用户要的是「运输带」黑，不是整条输送线黑。
   *
   * 材质参照真实工业皮带（PVC / NBR 黑色输送带，邵氏 A 55~65，哑光）：
   *   · 反照率极低（sRGB ≈ #26282b，线性 ~0.02）—— 亮度几乎全靠高光，所以必须有法线 +
   *     环境反射，否则会读成一个黑洞（第 153 轮成品桥3 黑件的教训）；
   *   · 表面是压延橡胶的细颗粒 + 背面布纹压痕（波长 1~2 mm），roughness 0.55~0.85；
   *   · 顶面有一层很淡的清漆感（橡胶出模后的「亮面」），clearcoat 0.25 只加镜面、不动底色。
   * 贴图全部程序生成（见 #beltMaps），无外部资源；两条带共用一套材质，+2 draw call。
   * ============================================================ */
  /* 黑胶带贴图：反照率 / 粗糙度 / 微法线，四边可平铺 */
  #beltMaps() {
    if (this._belt) return this._belt;
    const S = 512;
    const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    /* 可平铺的「值噪声」：格点数 N，坐标按 N 取模 → 四边天然接得上。
       相比逐像素哈希，它的最小特征 = tile/N，不会在屏幕上打出一层会闪的椒盐。 */
    const vnoise = (x, y, N) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const sm = t => t * t * (3 - 2 * t);
      const h = (i, j) => hash((((i % N) + N) % N) * 57.31 + (((j % N) + N) % N) * 131.7 + N * 7.7);
      const u = sm(xf), v = sm(yf);
      const a = h(xi, yi), b2 = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
      return (a * (1 - u) + b2 * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    };
    /* 高度场：三层值噪声（5 cm / 1.2 cm / 3 mm）。
     * 真皮带工作面在 0.3~2 m 视距下几乎没有「花纹」，能看见的只是贴合不匀造成的
     * 大尺度缓起伏 —— 那一层才是让黑色不死板的东西；细颗粒只保留一点点，
     * 用来在掠射角上把高光「磨毛」。第一版做过 96 周期的斜向布纹，屏幕上读成
     * 碳纤维编织布，已删。 */
    const H = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++) {
        const u = x / S;
        H[y * S + x] = 0.5
          + 0.26 * (vnoise(u * 6, v * 6, 6) - 0.5)
          + 0.11 * (vnoise(u * 24, v * 24, 24) - 0.5)
          + 0.035 * (vnoise(u * 96, v * 96, 96) - 0.5);
      }
    }
    const mk = (fill) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const ctx = cv.getContext('2d');
      const img = ctx.createImageData(S, S);
      fill(img.data);
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      return t;
    };
    /* 反照率：本体 #26282b，只跟着低频起伏走 ±5。皮带面上不该有可见的「斑点」，
       黑得干净反而更像橡胶；脏污 / 磨白一概不加（没有实拍依据就是造假）。 */
    const albedo = mk(d => {
      for (let i = 0; i < S * S; i++) {
        const h = H[i] - 0.5;
        d[i * 4]     = Math.max(12, Math.min(52, 31 + h * 26));
        d[i * 4 + 1] = Math.max(12, Math.min(54, 32 + h * 26));
        d[i * 4 + 2] = Math.max(13, Math.min(56, 34 + h * 26));
        d[i * 4 + 3] = 255;
      }
    });
    albedo.colorSpace = THREE.SRGBColorSpace;
    /* 粗糙度：工作面被物料磨得略亮（0.52），起伏的凹处更哑（0.72） */
    const rough = mk(d => {
      for (let i = 0; i < S * S; i++) {
        const g = Math.round((0.62 + (0.5 - H[i]) * 0.55) * 255);
        d[i * 4] = g; d[i * 4 + 1] = g; d[i * 4 + 2] = g; d[i * 4 + 3] = 255;
      }
    });
    const K = 3.2;
    const normal = mk(d => {
      for (let y = 0; y < S; y++) {
        const yp = (y + 1) % S, ym = (y - 1 + S) % S;
        for (let x = 0; x < S; x++) {
          const xn = (x + 1) % S, xp = (x - 1 + S) % S;
          const du = H[y * S + xn] - H[y * S + xp];
          const dv = H[yp * S + x] - H[ym * S + x];
          const nx = -du * K, ny = -dv * K, nz = 1, ln = Math.hypot(nx, ny, nz);
          const i = (y * S + x) * 4;
          d[i]     = Math.round((nx / ln * 0.5 + 0.5) * 255);
          d[i + 1] = Math.round((ny / ln * 0.5 + 0.5) * 255);
          d[i + 2] = Math.round((nz / ln * 0.5 + 0.5) * 255);
          d[i + 3] = 255;
        }
      }
    });
    this._belt = { albedo, rough, normal, tile: 0.30 };
    console.info('[Twin] 运输带贴图：' + S + '² 橡胶颗粒 + 布纹压痕，tile 0.30 m');
    return this._belt;
  }

  #paintBelts() {
    const BM = this.#beltMaps();
    const ENV = this.#cabinetEnv();
    const mat = new THREE.MeshPhysicalMaterial({
      name: '新_运输带',
      color: 0xffffff,                  // 底色全部由 map 给（见 #beltMaps）
      map: BM.albedo,
      roughness: 0.58,
      roughnessMap: BM.rough,
      metalness: 0.0,
      normalMap: BM.normal,
      normalScale: new THREE.Vector2(0.60, 0.60),
      envMap: ENV, envMapIntensity: 0.62,
      emissive: 0x070809, emissiveIntensity: 1.0,
      clearcoat: 0.34, clearcoatRoughness: 0.42,
    });

    /* 带面矩形（设备坐标 = 掉头前的世界系，rig 局部系与它重合）
     *   x/z 是带面四边，top 是原带面标高；带顶再抬 1.2 mm，避免与原面共面闪烁。
     *   厚度 5 mm：PVC 输送带常见 3~6 mm，从这里读刚好是一层「皮」，不至于变实心块。 */
    const SPEC = [
      { cn: '传送带',   node: '工作台_台面04', x: [0.8309, 0.9979], z: [-0.0977, 1.5951], top: 2.0088 },
      { cn: '传送带二', node: '工作台_台面09', x: [-1.3017, 0.5046], z: [2.1177, 2.2369], top: 2.0105 },
    ];
    const T = 0.005, LIFT = 0.0012;
    const done = [];
    for (const s of SPEC) {
      const alongZ = (s.node === '工作台_台面04');           // 台面04 带面沿 z，台面09 沿 x
      const W = alongZ ? (s.x[1] - s.x[0]) : (s.z[1] - s.z[0]);   // 横向带宽
      const L = alongZ ? (s.z[1] - s.z[0]) : (s.x[1] - s.x[0]);   // 纵向带长

      /* 圆角矩形轮廓 + 0.8 mm 倒角：真皮带边是圆的，直角板会读成「贴纸」 */
      const r = Math.min(0.010, W * 0.22);
      const sh = new THREE.Shape();
      const hw = W / 2, hl = L / 2;
      sh.moveTo(-hw + r, -hl);
      sh.lineTo(hw - r, -hl); sh.quadraticCurveTo(hw, -hl, hw, -hl + r);
      sh.lineTo(hw, hl - r); sh.quadraticCurveTo(hw, hl, hw - r, hl);
      sh.lineTo(-hw + r, hl); sh.quadraticCurveTo(-hw, hl, -hw, hl - r);
      sh.lineTo(-hw, -hl + r); sh.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth: T, bevelEnabled: true, bevelThickness: 0.0007, bevelSize: 0.0007,
        bevelSegments: 1, curveSegments: 3,
      });
      // 平放：轮廓的 y → z，挤出方向 z → y（+5 mm → 顶面），再让顶面对齐 0
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, -T, 0);
      geo.computeVertexNormals();
      this.#boxUV(geo, BM.tile);        // 法线朝上的面自动取 (x,z) 投影

      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'BLT_运输带_' + s.cn;
      mesh.userData.beltBand = true;
      mesh.userData.cn = s.cn + '·运输带';
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.position.set((s.x[0] + s.x[1]) / 2, s.top + LIFT, (s.z[0] + s.z[1]) / 2);
      if (!alongZ) mesh.rotation.y = Math.PI / 2;   // 台面09 带面沿 x 走
      mesh.updateMatrixWorld(true);
      this.scene.add(mesh);             // 不 push 进 this.meshes：不进合批、不挡点选（点下去还是选到台面04/09）
      done.push(s.cn + ' ' + (W * 1000).toFixed(0) + '×' + (L * 1000).toFixed(0) + ' mm');
    }
    console.info('[Twin] 运输带上黑胶：' + done.join(' / ') + '（PVC 黑带 #26282B，' + (T * 1000) + ' mm 厚）');
  }

  /* ============================================================
   * 盒子台三格上色（第 156 轮）
   * ------------------------------------------------------------
   * 用户点名六件（截图 = 盒子台俯视，三只盒子坐在同一块底板上）：
   *   第一格盒子（补_盒台盒子_first_盒体）＋ 第一格盒子·盖（…_first_盒盖） → 绿色
   *   第二格盒子（补_盒台盒子_second_盒体）                               → 绿色
   *   工装143（第二格格口盖板）                                           → 绿色
   *   工装142（第三格格口盖板）                                           → 红色
   *   工装03 （盒子台底板）                                               → 红色
   *
   * 实测（probe156a/c/d，均为世界系包围盒）：
   *   · 工装03  1.089~1.447 × 1.650~2.173 × −0.196~0.400，94 260 面 —— 就是那块带三条腿的底板；
   *   · 工装142 / 143 各 188 面、109 × 19 × 109，躺在 2.1632~2.1823 —— 这个高度与尺寸跟盒盖
   *     完全一致（盒盖 108.6 × 19.1 × 108.6），位置又正好压在第三格 / 第二格的盒盖下面，
   *     所以它们就是模型里那两格的「格口盖板」，用户按树里的名字点的也是它们。
   *
   * 三件都在 `BATCH_新_深灰件` 里（visible=false，第 150 轮烘进去的），运行期改材质对批次无效
   * —— 沿用第 153 轮成品桥的办法：合批前打 noBatch + 独立 MeshPhysicalMaterial。
   *
   * 【为什么盒子不在这里上色】三只盒子里，第三格那只就是 FlowAction 的 FLOW_BOX，而
   *   FlowAction.#buildBox 是按「第一格盒子」的 geometry + **material 引用**克隆的 ——
   *   在这里改第一格的材质会把流程盒一起染绿。所以盒子放到 #paintCassetteBoxes()
   *   （FlowAction 构造之后、用新材质实例替换）里上色，只动盒子台上的三只。
   * ============================================================ */
  #cassettePaint(kind) {
    if (this._cassMat && this._cassMat[kind]) return this._cassMat[kind];
    const ENV = this.#cabinetEnv();
    /* 绿 = RAL 6032 信号绿（#2E7F45），红 = RAL 3020 交通红（#C1121C，与成品桥1 同一桶粉）。
       两色都按「静电粉末喷涂 + 一层交联树脂膜」给参数：底色哑光、clearcoat 只添一道边角高光。 */
    const P = {
      green: { color: 0x24703c, rough: 0.50, metal: 0.05, env: 0.70, emis: 0x010f08, cc: 0.20, ccr: 0.40 },
      red:   { color: 0xa80f16, rough: 0.50, metal: 0.08, env: 0.62, emis: 0x0f0202, cc: 0.26, ccr: 0.36 },
      /* 白 = RAL 9016 交通白（第 157 轮）。数值沿用第 154 轮两条滑桥的实测结论：
         大平板正对顶光会被压暗一档，所以底色取 #F6F7F3（比 9016 的 #F1F1F0 亮一点），
         env 给到 1.05 才能让竖板与顶面同时读出「白」而不是灰。 */
      white: { color: 0xf6f7f3, rough: 0.44, metal: 0.05, env: 1.05, emis: 0x101010, cc: 0.40, ccr: 0.33 },
    }[kind];
    if (!P) return null;
    const mat = new THREE.MeshPhysicalMaterial({
      name: '新_盒台_' + kind,
      color: P.color,
      roughness: P.rough,
      metalness: P.metal,
      envMap: ENV,
      envMapIntensity: P.env,
      emissive: P.emis,
      emissiveIntensity: 1.0,
      clearcoat: P.cc,
      clearcoatRoughness: P.ccr,
    });
    this._cassMat = this._cassMat || {};
    this._cassMat[kind] = mat;
    return mat;
  }

  #paintCassette() {
    const SPEC = [
      /* 【第 157 轮】工装03 由红改白 —— 用户把「三块物件台」一起点名，
         说它们的本色是白的（见 #paintStageTables 注释），以最新指令为准。 */
      { node: '工作台_工装03',  cn: '盒子台底板', kind: 'white', powder: true },
      /* 【第 168 轮】工装142 隐藏（原「第三格盖板」）。
       * 实测（probe_slot2，世界系包围盒）：
       *   工装142  1.1813~1.2899 × 2.1632~2.1823 × −0.1345~−0.0259，
       *   即 108.6 × 19.1 × 108.6、正落在第三格中心 −0.0802 上；
       *   而 FLOW_BOX 自带的「流程盒_盒盖」是 108.6 × 19.1 × 108.6，位置一模一样
       *   （第二格 工装143 与 补_盒台盒子_second_盒盖 也是同一对重叠件）。
       * 也就是说 142 并不是独立的台面构件，它就是**流程盒那只盒盖的重复件**：
       *   · 盒子在格位时，两件完全重合（旧注释才要「与 142 同色，重合处不闪」）；
       *   · 流程一夹走盒子后，盒盖跟着 FLOW_BOX 走了，142 原地留在 2.1632 悬空
       *     —— 用户截图里「被抓走的空位上还剩一个红色零件」就是它。
       * 处理：只把 142 藏掉。第三格的红色盒盖由流程盒自带的那只承担，外观不变；
       *   142 照样打 noBatch（否则会被 #buildBatches 烘进 BATCH_新_深灰件 反而又显示出来），
       *   不建材质、不入部件树的可见列表，夹取/复位/其余九段流程一概不受影响。 */
      { node: '工作台_工装142', cn: '第三格盖板', kind: 'red',   powder: false, hide: true },
      { node: '工作台_工装143', cn: '第二格盖板', kind: 'green', powder: false },
    ];
    const PM = this.#powderMaps();
    const done = [];
    for (const s of SPEC) {
      const m = (this.root && this.root.getObjectByName(s.node))
        || (this.scene && this.scene.getObjectByName(s.node));
      if (!m || !m.isMesh) { console.warn('[Twin] 盒台上色缺件：', s.node); continue; }
      if (s.hide) {
        m.userData.noBatch = true;        // 必须先挡住合批，否则合批后 visible 又被烘回来
        m.visible = false;
        m.castShadow = false;
        m.receiveShadow = false;
        done.push(s.cn + '(' + s.node + ')=隐藏');
        continue;
      }
      m.userData.noBatch = true;          // 不进合批，保持独立可改色 / 可拾取
      const mat = this.#cassettePaint(s.kind).clone();   // 每件一份，互不牵连
      mat.name = '新_盒台_' + s.cn;
      /* 底板 358 × 596 是一整块平板，光溜溜的红会糊成一片；补橘皮微法线（第 154 轮同一套图） */
      if (s.powder) {
        this.#boxUV(m.geometry, PM.tile);
        mat.normalMap = PM.normal;
        mat.normalScale = new THREE.Vector2(0.12, 0.12);
        mat.needsUpdate = true;
      }
      m.material = mat;
      m.userData.matOriginal = mat;       // 拾取高亮的底片，否则一点树就退回深灰
      m.userData.lidPlate = /工装14[23]$/.test(s.node);   // 格口盖板：不参与「盒底坐面」射线
      m.visible = true;
      m.receiveShadow = true;
      done.push(s.cn + '(' + s.node + ')=' + s.kind);
    }
    console.info('[Twin] 盒子台上色：' + done.join(' / ') + '（RAL 9016 白 / RAL 6032 绿 / RAL 3020 红）');
  }

  /* ============================================================
   * 芯片台（工装02）两块物件台上白（第 157 轮）
   * ------------------------------------------------------------
   * 用户截图里「三块物件台」并排：左边一块是盒子台底板（工装03），
   * 右边两块其实是**同一个部件 工装02** —— 它是一支 mesh 里装了两座一模一样的台子：
   *
   *   probe157e/f 实测（世界系，顶面按法线朝上分层）：
   *     下层台  板面 2.0678，x 1.5187~1.8766，板 0.1746 m²（701 面）+ 侧壁 1.650~2.068
   *     上层台  板面 2.3899，x 1.8766~2.2345，板 0.1746 m²（701 面）+ 侧壁 1.650~2.390
   *   两座台子各 2×3 六个方形凸台（凸台面 2.0558 / 2.3780），上层那三只 88×7×88 的
   *   浅坑里坐着芯片 工装75/76/77（顶 2.3851），所以看上去就像「两块板」。
   *
   * 用户说的「三块」= 工装03（1 块）+ 工装02（2 块），点名「工装03 和 工装02」正好对上。
   *
   * 做法与第 153/156 轮同一套：合批前打 noBatch + 独立白色粉末喷涂材质
   * （底色 #F6F7F3，橘皮微法线复用第 154 轮的 #powderMaps，tile 0.07 m）。
   * 整件一起白 —— 上下两座台子的侧壁与顶板本来就是同一件漆，分色反而会露出接缝。
   * ============================================================ */
  #paintStageTables() {
    const PM = this.#powderMaps();
    const done = [];
    for (const node of ['工作台_工装02']) {
      const m = (this.root && this.root.getObjectByName(node))
        || (this.scene && this.scene.getObjectByName(node));
      if (!m || !m.isMesh) { console.warn('[Twin] 物件台上色缺件：', node); continue; }
      m.userData.noBatch = true;                 // 不进 BATCH_新_深灰件
      const mat = this.#cassettePaint('white').clone();
      mat.name = '新_台板_' + node;
      this.#boxUV(m.geometry, PM.tile);
      mat.normalMap = PM.normal;
      mat.normalScale = new THREE.Vector2(0.16, 0.16);
      mat.needsUpdate = true;
      m.material = mat;
      m.userData.matOriginal = mat;              // 拾取高亮的底片，否则一点树就退回深灰
      m.visible = true;
      m.castShadow = true;
      m.receiveShadow = true;
      done.push(node);
    }
    console.info('[Twin] 芯片台（工装02，上下两座物件台）上白：' + done.join(' / ') + '（RAL 9016 #F6F7F3）');
  }

  /* ============================================================
   * 校准斜台（工作台_工装105）上白（第 158 轮）
   * ------------------------------------------------------------
   * 用户截图 = 校准斜台特写（深灰斜面 + 侧面两枚沉孔 + 下方黑支腿），
   * 要求「打上校准斜台标签的这个部件」整件改白 —— 也就是标签表里 tag=CALIB 那条。
   *
   * probe158a 实测（世界系）：
   *   工装105  388 面 / 920 顶点，x −0.9362~−0.4821 / y 1.9437~2.1070 / z 0.3243~0.5643，
   *   材质 新_深灰件 #61666c，visible=false —— 已被第 150 轮烘进 BATCH_新_深灰件。
   *   斜面法线 (0.0055, 0.6421, −0.7666) → 约 40° 的斜块，与标签注释里的
   *   「454×240×163 楔形斜块」完全对得上；截图里那两根黑支腿不属于它（是台面03 的立柱）。
   *
   * 做法跟第 153/156/157 轮同一条路，不能省：
   *   · 合批网格 BATCH_新_深灰件 已经把它的 388 面烘进去了，运行期改原件材质对批次毫无作用；
   *   · 直接 visible=true 会跟批次里同一份几何叠面（第 157 轮 工装02 就这么闪过）。
   *   所以必须在 #buildBatches() **之前**打 userData.noBatch，让这 388 面不进批次，
   *   场景里只剩这一份，才能单独上色、单独拾取、单独回退。
   *
   * 白漆直接复用第 157 轮那桶 RAL 9016（#F6F7F3 / rough 0.44 / env 1.05 / cc 0.40），
   * 同一批喷涂件必须同色 —— 它跟 工装03、工装02 三件并排出现，色号差一点就一白一灰。
   * 斜面是大面积单色,再补一层橘皮微法线（#powderMaps，tile 0.07 m）免得糊成塑料片。
   * 两枚沉孔是几何，材质换色不影响。
   * ============================================================ */
  #paintCalibRamp() {
    const PM = this.#powderMaps();
    const node = '工作台_工装105';
    const m = (this.root && this.root.getObjectByName(node))
      || (this.scene && this.scene.getObjectByName(node));
    if (!m || !m.isMesh) { console.warn('[Twin] 校准斜台上色缺件：', node); return; }

    m.userData.noBatch = true;                  // 不进 BATCH_新_深灰件（否则叠面闪烁）
    const mat = this.#cassettePaint('white').clone();
    mat.name = '新_斜台_白';
    this.#boxUV(m.geometry, PM.tile);           // 原几何没有 uv，三平面投影补齐
    mat.normalMap = PM.normal;
    mat.normalScale = new THREE.Vector2(0.14, 0.14);
    mat.needsUpdate = true;

    m.material = mat;
    m.userData.matOriginal = mat;               // 拾取高亮的底片，否则一点树就退回深灰
    m.visible = true;
    /* 只收影、不投影：它原本在批次里（批次的 castShadow=false），一旦开了投影，
       周围那些同样没影的深灰工装里就它自己拖一条影子，反而突兀。 */
    m.castShadow = false;
    m.receiveShadow = true;

    console.info('[Twin] 校准斜台（工作台_工装105）上白：388 面 / 454×240×163 楔形斜块（RAL 9016 #F6F7F3）');
  }

  /* 盒子台上那三只盒子：第一 / 第二格常驻盒 + 第三格 FLOW_BOX。
   * 必须在 FlowAction 构造之后调用 —— 那时 FLOW_BOX 已经按「第一格」的材质引用克隆完了，
   * 这里用**新的材质实例**替换盒子台上的四件，流程盒不会跟着变色（它的材质还是旧的）。
   *
   * 【第 159 轮】第三格整盒上红：
   *   第 156 轮只把 FLOW_BOX 的**盒盖**（188 面）换成红色 —— 因为 142 与它完全重合，
   *   不同色会交替闪烁。但盒体（64 面，原色 #565b60 深灰）没动，于是画面上就是
   *   「红盖 + 灰身」，用户截图里点名的那只盒子正是它。
   *   本轮把盒体也上同一桶 RAL 3020 红 —— 与 142 一致，整盒通体一色。
   *
   *   顺带修一个拾取坑：FLOW_BOX 的两个子网格原来**没有名字、也不在 this.meshes 里**，
   *   点灰色盒体会被射线穿过去，落到下面的白色底板 工作台_工装03 上 ——
   *   用户截图里说「工装03 的全身该是红的」，实际点中的是这只盒子的盒体，
   *   信息卡却显示工装03。本轮给两块子网格命名并登记进 this.meshes，
   *   之后点它选中的就是盒子本体（流程盒_盒体 / 流程盒_盒盖）。
   */
  #paintCassetteBoxes() {
    const SPEC = { first: 'green', second: 'green' };   // 第一格体+盖、第二格体+盖 → 绿
    const log = [];
    for (const m of this.cassetteBoxKeep || []) {
      if (!m || !m.isMesh) continue;
      const key = /_first_/.test(m.name) ? 'first' : (/_second_/.test(m.name) ? 'second' : 'none');
      const kind = SPEC[key];
      if (!kind) continue;
      const mat = this.#cassettePaint(kind).clone();
      mat.name = '新_盒台_' + (/_盒盖$/.test(m.name) ? '盒盖' : '盒体') + '_' + key;
      m.material = mat;
      m.userData.matOriginal = mat;
      log.push(m.name);
    }
    // 第三格：FLOW_BOX 盒体（64 面）+ 盒盖（188 面）整盒上红 —— 与 142 同色，重合处不闪
    const fb = this.scene.getObjectByName('FLOW_BOX');
    if (fb) {
      this.scene.updateMatrixWorld(true);
      for (const c of fb.children) {
        if (!c.isMesh || !c.geometry) continue;
        const tri = c.geometry.index ? c.geometry.index.count / 3
          : (c.geometry.attributes.position ? c.geometry.attributes.position.count / 3 : 0);
        const isLid = tri === 188;
        const mat = this.#cassettePaint('red').clone();
        mat.name = '新_盒台_流程盒' + (isLid ? '盖' : '体');
        c.material = mat;
        c.userData.matOriginal = mat;       // 点选高亮后取消要能退回红
        c.name = isLid ? '流程盒_盒盖' : '流程盒_盒体';
        if (!this.meshes.includes(c)) this.meshes.push(c);   // 可点选 / 可悬浮，别穿到 工装03
        log.push(c.name);
      }
    }
    console.info('[Twin] 盒子台盒子配色：' + log.join(' / '));
  }

  /* ============================================================
   * 整机掉头（第 151 轮）
   * ------------------------------------------------------------
   * 用户要求：设备向右转 90°，让「HMI 屏幕那一面」正对大楼入口（+z 的 19.3 m 门洞），
   * 整台机器在大堂里横着摆。
   *
   * 关键：这台设备的件分两处住 ——
   *   · `this.root`（GLB：台面、机械臂骨架、柜体分件）；
   *   · 一票直接 `scene.add` 的世界坐标件（柜体补件、5 个合批桶、下料机械手、安全光幕、
   *     喷胶阀、红外传感器、蓝色支架、HMI 面板，以及 FlowAction 在构造期建的 14 个流程替身）。
   * 只转 root 会把柜体和流程件留在原地，所以先把「除楼体 / 灯光 / 地面以外的全部顶层节点」
   * 收进一个 DEVICE_RIG，再转这个 rig。
   *
   * 为什么 rig 转完流程动画仍然对得上：
   *   所有流程件的坐标常量（SRC_POS / BELT_POS / CHIP_SEAT / TOOL_HOME …）本来就是
   *   **设备坐标**；以前设备在世界原点、零旋转，所以设备坐标 = 世界坐标。rig 的局部坐标系
   *   正好等于旋转前的世界坐标系，因此这些常量继续写进 position 就是 rig 局部坐标，
   *   rig 一转件跟着走 —— 流程代码一行都不用改。
   *
   * 角度：−90°（俯视顺时针 = 用户说的「向右」）。绕 Y 的映射是 (x,z) → (−z, x)，
   * 于是 +x（HMI 面法线的水平分量）→ +z（大门方向），长轴 z → −x（横着摆）。
   * 展区发光边框是 10.6 × 11.2 m 的近正方形（kaixuan.js 展区边框），设备转完
   * 5.6 × 2.88 仍在框内 —— 边框 / 四根灯柱 / 光池都不动。
   * ============================================================ */
  #rigDevice() {
    const rig = new THREE.Group();
    rig.name = 'DEVICE_RIG';
    this.scene.add(rig);

    const size = new THREE.Vector3();
    const stay = [];
    let n = 0;
    for (const o of [...this.scene.children]) {
      if (o === rig) continue;
      if (o.isLight) { stay.push(o.type); continue; }
      if (o.type === 'GridHelper') { stay.push('GridHelper'); continue; }
      if ((o.name || '').startsWith('KX_')) continue;          // 楼体 / 展区 / 广场
      if (o.isMesh) {
        new THREE.Box3().setFromObject(o).getSize(size);
        if (size.y < 0.12 && Math.max(size.x, size.z) > 8) { stay.push(o.name || '地面'); continue; }
      }
      rig.attach(o);        // attach 保持世界变换 → 局部坐标恰好等于旋转前的世界坐标
      n++;
    }

    rig.rotation.y = -Math.PI / 2;
    rig.updateMatrixWorld(true);
    this.deviceRig = rig;
    console.info('[Twin] 整机掉头 −90°：' + n + ' 个顶层节点收进 DEVICE_RIG（HMI 面 → +z 正对入口）；'
      + '留在世界坐标的 ' + stay.length + ' 个：' + stay.join('、'));
  }

  #buildBatches() {
    // 被动画直接驱动的节点（轨道目标），它们自身不能合并
    const driven = new Set();
    for (const clip of (this.animations || [])) {
      for (const tr of clip.tracks) {
        const nm = tr.name.split('.')[0];
        if (nm) driven.add(nm);
      }
    }
    // 找到某个 mesh 最近的“刚性组”：被驱动的最近祖先，或 STATIC
    const groupOf = m => {
      let p = m;
      while (p) {
        if (p.name && driven.has(p.name)) return p;      // 该件随此节点整体运动
        p = p.parent;
      }
      return null;                                       // 完全静态
    };

    const buckets = new Map();
    for (const m of this.meshes) {
      if (!m.isMesh || !m.geometry || !m.material) continue;
      if (m.userData.beltChip) continue;                  // 带面料块单独动，不参与合批
      if (m.userData.noBatch) continue;                   // 手臂新外形：保留投影/单独拾取，不进合批
      const g = groupOf(m);
      const key = (g ? g.uuid : 'STATIC') + '|' + m.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { node: g, list: [] });
      buckets.get(key).list.push(m);
    }

    this.batches = [];
    let mergedCount = 0;
    for (const [, { node, list }] of buckets) {
      if (list.length < 2) continue;
      const anyNonIndexed = list.some(m => !m.geometry.index);
      const inv = node ? node.matrixWorld.clone().invert() : null;
      const geos = [];
      const spans = [];                 // 第 160 轮：记每个源件在合并几何里的三角面区间
      for (const m of list) {
        let g = m.geometry.clone();
        for (const name of Object.keys(g.attributes)) {
          if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (anyNonIndexed && g.index) g = g.toNonIndexed();
        // 烘进“相对刚性组”的坐标：组内变换相同，因此可安全合并
        g.applyMatrix4(inv ? inv.clone().multiply(m.matrixWorld) : m.matrixWorld);
        geos.push(g);
        spans.push({ m, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 });
      }
      let merged = null;
      try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
      geos.forEach(g => g.dispose());
      if (!merged) continue;

      /* 第 150 轮：铝型材批次在合批后补三平面 UV —— 合批时只保 position/normal，
         而柜体原几何本来也没有 uv，所以贴图必须在这里生成（tile 0.10 m，世界尺度）。 */
      if (list[0].material && list[0].material.userData && list[0].material.userData.anodized) {
        this.#boxUV(merged, this._brush ? this._brush.tile : 0.10);
      }

      const mesh = new THREE.Mesh(merged, list[0].material);
      mesh.name = 'BATCH_' + ((list[0].material && list[0].material.name) || 'mat');
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.userData.isBatch = true;
      if (node) { mesh.matrixAutoUpdate = false; node.add(mesh); }
      else this.scene.add(mesh);
      this.batches.push(mesh);

      /* 第 160 轮：把每个源件在合并几何里的三角面起止记到 userData.batchSpan。
         mergeGeometries 是**按 list 顺序**拼接的，所以「第几个三角面属于哪件」是确定的；
         摄像头（工装67 / 工装41）要在合批之后整件切成独立网格单独上色，靠它精确取面，
         不用按包围盒猜（包围盒会把贴着它的横梁、上方压板一起框进来）。 */
      if (merged.index) {
        let t0 = 0;
        for (const sp of spans) {
          sp.m.userData.batchSpan = { batch: mesh, tri: t0, count: sp.tris };
          t0 += sp.tris;
        }
      }

      list.forEach(m => { m.visible = false; m.castShadow = false; m.receiveShadow = false; });
      mergedCount += list.length;
    }
    this.batchStats = { merged: mergedCount, batches: this.batches.length };
  }

  /* ---------- 机械臂标注：建 DOM ---------- */
  #buildLabels() {
    if (!this.labelLayer) return;
    this.labelLayer.innerHTML = '';
    this.labels = [];

    for (const spec of ARM_LABELS) {
      // 第 105 轮：末端放置台整台换成 STL 重建件后挂在 this.scene 下（不在 root 里），
      // 所以查不到时再往 scene 找一遍 —— 与 #dropParts 同一套兜底口径。
      const mesh = (this.root && this.root.getObjectByName(spec.node))
        || (this.scene && this.scene.getObjectByName(spec.node));
      if (!mesh || !mesh.geometry) {
        console.warn('[Twin] 标注目标缺失：', spec.node);
        continue;
      }
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();

      // renameCn（第 88 轮）：用户点名的件，除了挂气泡标签，还把显示名一并改掉 ——
      // 部件树 / 悬停读数 / 信息卡标题都读 userData.cn（见 app.js:207/233/278）。
      // 只对显式标注的条目生效，不批量改其它 37 条标签，避免牵连。
      if (spec.renameCn) mesh.userData.cn = spec.text;

      const el = document.createElement('div');
      el.className = 'lb';
      if (spec.tag) el.dataset.tag = spec.tag;   // 工艺流程联动：按 tag 高亮当前工位
      el.innerHTML = `<span>${spec.text}</span>${spec.tag ? `<em>${spec.tag}</em>` : ''}`;
      const stem = document.createElement('i');
      stem.className = 'lb-stem';
      const dot = document.createElement('i');
      dot.className = 'lb-dot';
      this.labelLayer.append(el, stem, dot);

      this.labels.push({ spec, mesh, bb: mesh.geometry.boundingBox, el, stem, dot, w: 0, h: 0 });
    }

    // 量一次尺寸（字体已就绪，之后不再触发布局计算）
    for (const L of this.labels) {
      L.w = L.el.offsetWidth;
      L.h = L.el.offsetHeight;
    }
    this.labelsVisible ? (this.labelLayer.style.display = '') : (this.labelLayer.style.display = 'none');
  }

  /* ---------- 机械臂标注：每帧投影 ---------- */
  #updateLabels() {
    if (!this.labels || !this.labels.length || !this.labelsVisible) return;
    /* 【第 147 轮】楼体总览时把标签整层淡出：设备中心在世界原点，相机离原点 > 45 m
     * 就是「在看楼」，这时四十多条标签会在 200 m 外糊满一整面幕墙。
     * 22 m 以内（设备特写 / 大堂近处）照常显示。
     * 【第 180 轮】阈值抬到 26 m：中景机位距原点约 21 m，原阈值 22 正好在边界上，
     * 滚轮一推整层标签就闪没。另加「近景只留主标签」，见下。 */
    const camDist = this.camera.position.length();
    const far = camDist > 26;
    this.labelLayer.style.opacity = far ? '0' : '1';
    this.labelLayer.style.pointerEvents = far ? 'none' : '';
    if (far) return;
    const nearView = camDist < 16;
    const W = this.stage.clientWidth;
    const H = this.stage.clientHeight;
    if (!W || !H) return;

    const v = new THREE.Vector3();
    const GAP = 13;

    /* --- 第一遍：算出每个部件的屏幕包围盒、锚点，并合并出整条臂的屏幕范围 --- */
    const arm = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    const items = [];

    for (const L of this.labels) {
      const bb = L.bb;
      // 「末端夹爪」标签跟随夹爪本体：静止态夹爪收起时标签也一并隐藏（第 45 轮）
      if (L.spec.hideWhen === 'grip' && !(this.flowAction && this.flowAction.gripMounted)) {
        L.el.style.display = 'none';
        L.stem.style.display = 'none';
        L.dot.style.display = 'none';
        L.hidden = true;
        continue;
      }
      // 第 180 轮：近景只显示主标签（机械臂 + 台面大件），其余小件隐藏
      if (nearView && !PRIMARY_TAGS.has(L.spec.tag)) {
        L.el.style.display = 'none';
        L.stem.style.display = 'none';
        L.dot.style.display = 'none';
        L.hidden = true;
        continue;
      }
      const mw = L.mesh.matrixWorld;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, visible = true;

      for (let i = 0; i < 8; i++) {
        v.set(
          (i & 1) ? bb.max.x : bb.min.x,
          (i & 2) ? bb.max.y : bb.min.y,
          (i & 4) ? bb.max.z : bb.min.z
        ).applyMatrix4(mw).project(this.camera);
        if (v.z > 1) { visible = false; break; }        // 跑到相机后面
        const sx = (v.x * 0.5 + 0.5) * W;
        const sy = (-v.y * 0.5 + 0.5) * H;
        if (sx < x0) x0 = sx;
        if (sx > x1) x1 = sx;
        if (sy < y0) y0 = sy;
        if (sy > y1) y1 = sy;
      }

      // 整块投影明显在视口外就整个藏掉
      if (!visible || x1 < -260 || x0 > W + 260 || y1 < -260 || y0 > H + 260) {
        L.el.style.display = 'none';
        L.stem.style.display = 'none';
        L.dot.style.display = 'none';
        L.hidden = true;
        continue;
      }

      // 锚点：包围盒里的相对位置（长条件取中段，短条件取顶部）
      const t = L.spec.at || [0.5, 1, 0.5];
      v.set(
        bb.min.x + (bb.max.x - bb.min.x) * t[0],
        bb.min.y + (bb.max.y - bb.min.y) * t[1],
        bb.min.z + (bb.max.z - bb.min.z) * t[2]
      ).applyMatrix4(mw).project(this.camera);
      const ax = (v.x * 0.5 + 0.5) * W;
      const ay = (-v.y * 0.5 + 0.5) * H;

      /* 【第 141 轮】被视觉识别投影面板压住的标签一并藏掉 —— 面板取景窗在 DOM 上是透明的，
       * 标签（在 canvas 之上、面板之下）飘进那块矩形会盖住摄像头画面。 */
      if (this.visionPanel && this.visionPanel.covers(ax, ay)) {
        L.el.style.display = 'none';
        L.stem.style.display = 'none';
        L.dot.style.display = 'none';
        L.hidden = true;
        continue;
      }

      if (ax < -40 || ax > W + 40 || ay < -40 || ay > H + 40) {
        L.el.style.display = 'none';
        L.stem.style.display = 'none';
        L.dot.style.display = 'none';
        L.hidden = true;
        continue;
      }

      // 传送带这类大件不能并入“整条臂”的范围，否则退让排布会被推到很远
      if (!L.spec.overOwn) {
        arm.x0 = Math.min(arm.x0, x0); arm.x1 = Math.max(arm.x1, x1);
        arm.y0 = Math.min(arm.y0, y0); arm.y1 = Math.max(arm.y1, y1);
      }
      items.push({ L, ax, ay, px0: x0, px1: x1, py0: y0, py1: y1, id: items.length });
    }
    if (!items.length) return;
    this._armBox = arm;

    /* --- 第二遍：落位。优先部件正上方；挡到别的部件时贴近本件左右侧 ---
       避让只针对“每个部件自己的轮廓”，不用整条臂的外包框，
       否则标签会被整体推到臂外侧，引导线互相交叉。 */
    const placed = [];
    const parts = items.map(it => ({ x0: it.px0 - 3, x1: it.px1 + 3, y0: it.py0 - 3, y1: it.py1 + 3 }));
    const hitRect = (r, list) => list.find(p => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0);

    // 舞台上固定的 UI 浮层（左上角数据、底部工具栏、部件信息卡）：标签不要压上去
    const reserved = [];
    {
      const sr = this.stage.getBoundingClientRect();
      for (const sel of ['.hud', '.toolbar', '#card-info', '#vision-panel']) {
        const el = this.stage.querySelector(sel);
        if (!el || !el.offsetParent) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        reserved.push({
          x0: r.left - sr.left - 6, x1: r.left - sr.left + r.width + 6,
          y0: r.top - sr.top - 6, y1: r.top - sr.top + r.height + 6,
        });
      }
    }

    // 引导线是否横穿别的部件（穿过夹爪/大臂会让人看不出指的是哪一段）
    const segCross = (x0, y0, x1, y1, own) => {
      for (let i = 0; i < parts.length; i++) {
        if (parts[i] === own) continue;
        const p = parts[i];
        for (let t = 0.12; t <= 0.9; t += 0.078) {
          const px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
          if (px > p.x0 && px < p.x1 && py > p.y0 && py < p.y1) return true;
        }
      }
      return false;
    };

    // 从上到下依次落位：靠上的部件先占正上方空间，减少互相挤压
    const order = items.slice().sort((a, b) => (a.ay - b.ay) || (a.id - b.id));

    for (const it of order) {
      const { L, ax, ay, px0, px1, py0 } = it;
      const own = parts[it.id];
      const w = L.w, h = L.h;
      // extraGap（第 54 轮）：被标的小件本身只有几十像素宽（例如放置台腹下的吸盘），
      // 标签按默认 13 px 贴上去会把圆盘整个盖住；这类件抬高一点，圆点才露得出来。
      const Gy = GAP + (L.spec.extraGap || 0);
      const CAND = [];
      const put = (x, y) => CAND.push([x, y]);

      // overOwn 的大件（传送带）优先放到自身轮廓的外沿正上方，免得压住自己
      if (L.spec.overOwn) {
        put(ax, py0 - GAP);                       // 轮廓顶边外
        put(ax, py0 - GAP - 26);
        put(ax, ay - Gy);
      } else {
        put(ax, ay - Gy);                         // 1) 锚点正上方
        put(ax, py0 - GAP);                       // 2) 本件轮廓正上方
      }
      for (const k of [1, 2]) {                 // 3) 正上方左右微错
        put(ax - (w / 2 + 16) * k, ay - Gy);
        put(ax + (w / 2 + 16) * k, ay - Gy);
      }
      for (const dy of [0, -26, 26, -52, 52]) { // 4) 紧贴本件左右两侧，引导线最短
        put(px0 - w / 2 - 12, ay + h / 2 - 2 + dy);
        put(px1 + w / 2 + 12, ay + h / 2 - 2 + dy);
      }
      for (const k of [1, 2, 3]) put(ax, ay - Gy - 34 * k);   // 5) 兜底：正上方往上摞

      let left = ax, top = ay - Gy, best = null;
      for (const [cx, cy] of CAND) {
        const l = Math.min(Math.max(cx, w / 2 + 6), W - w / 2 - 6);
        if (Math.abs(l - cx) > 40) continue;              // 被视口挤太狠，这一侧放不下
        const r = { x0: l - w / 2, x1: l + w / 2, y0: cy - h, y1: cy };
        if (r.x0 < 4 || r.y0 < 4 || r.y1 > H - 4) continue;
        if (hitRect(r, placed) || hitRect(r, reserved)) continue;
        // ignoreParts（第 54 轮）：小件被大件整个包住时（放置台腹下的吸盘），
        // 「不许压住任何部件轮廓」「引导线不许穿部件」这两条会把所有候选位否决掉，
        // 最后被甩到整条臂外侧。这类件只在"紧贴自己的锚点"处标得清，故整体豁免。
        if (!L.spec.overOwn && !L.spec.ignoreParts && hitRect(r, parts)) continue;   // 传送带这种“本来就在本体上方”的除外
        if (!L.spec.ignoreParts && segCross(ax, ay, l, cy, own)) continue;        // 引导线别横穿别的部件
        left = l; top = cy; best = r; break;
      }
      // 视口太挤（例如整机远景）：退到整条臂的外侧，竖着摞，别压住本体
      if (!best) {
        const armCX = (arm.x0 + arm.x1) / 2;
        const sides = (ax < armCX) ? [-1, 1] : [1, -1];
        for (const sgn of sides) {
          const cx = sgn < 0 ? (arm.x0 - 14 - w / 2) : (arm.x1 + 14 + w / 2);
          const l = Math.min(Math.max(cx, w / 2 + 6), W - w / 2 - 6);
          for (let k = 0; k <= 7; k++) {
            for (const dir of (k === 0 ? [0] : [1, -1])) {
              const cy = ay + h / 2 - 2 + dir * k * (h + 7);
              const r = { x0: l - w / 2, x1: l + w / 2, y0: cy - h, y1: cy };
              if (r.x0 < 4 || r.y0 < 4 || r.y1 > H - 4) continue;
              if (hitRect(r, placed) || hitRect(r, reserved)) continue;
              left = l; top = cy; best = r; break;
            }
            if (best) break;
          }
          if (best) break;
        }
      }
      if (!best) {                                        // 最后兜底：只避标签，别再叠字
        for (const [cx, cy] of CAND) {
          const l = Math.min(Math.max(cx, w / 2 + 6), W - w / 2 - 6);
          if (Math.abs(l - cx) > 70) continue;
          const r = { x0: l - w / 2, x1: l + w / 2, y0: cy - h, y1: cy };
          if (r.x0 < 4 || r.y0 < 4 || r.y1 > H - 4) continue;
          if (hitRect(r, placed)) continue;
          left = l; top = cy; best = r; break;
        }
      }
      if (!best) {                                        // 实在放不下：宁可隐藏，也不硬塞到画面外乱跳
        L.el.style.display = 'none';
        L.stem.style.display = 'none';
        L.dot.style.display = 'none';
        L.hidden = true;
        continue;
      }
      placed.push(best);

      /* 【第 180 轮】位置平滑：布局每帧重算，候选位一换标签就瞬移，肉眼看就是「乱飞」。
       * 做 0.35 缓动 + 单帧 60 px 限速；被隐藏过的标签重新出现时直接落到新位置，不作插值。 */
      let sl = left, st = top;
      if (L.sx !== undefined && !L.hidden) {
        sl = L.sx + (left - L.sx) * 0.35;
        st = L.sy + (top - L.sy) * 0.35;
        const ddx = sl - L.sx, ddy = st - L.sy, dd = Math.hypot(ddx, ddy);
        if (dd > 60) { sl = L.sx + ddx / dd * 60; st = L.sy + ddy / dd * 60; }
      }
      L.sx = sl; L.sy = st;

      L.el.style.display = '';
      L.stem.style.display = '';
      L.dot.style.display = '';
      L.el.style.left = sl.toFixed(1) + 'px';
      L.el.style.top = st.toFixed(1) + 'px';
      L.dot.style.left = ax.toFixed(1) + 'px';
      L.dot.style.top = ay.toFixed(1) + 'px';

      // 引导线：锚点 → 标签底边中点（可倾斜）
      const dx = sl - ax, dy = st - ay;
      const len = Math.hypot(dx, dy);
      L.stem.style.left = ax.toFixed(1) + 'px';
      L.stem.style.top = ay.toFixed(1) + 'px';
      L.stem.style.height = Math.max(len - 2, 0).toFixed(1) + 'px';
      L.stem.style.transform = `rotate(${Math.atan2(-dx, dy).toFixed(4)}rad)`;
      L.hidden = false;
    }
  }

  /* ---------- 标注开关 ---------- */
  toggleLabels(on) {
    this.labelsVisible = (on === undefined) ? !this.labelsVisible : !!on;
    if (this.labelLayer) this.labelLayer.style.display = this.labelsVisible ? '' : 'none';
    return this.labelsVisible;
  }

  /* ---------- 硬件能力判定（决定加载高模还是低模） ---------- */
  hardwareTier() {
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '';
      this.gpuName = name;
      const weak = /intel|swiftshader|software|basic render|llvmpipe|mali|adreno|powervr/i.test(name);
      return weak ? 'low' : 'high';
    } catch (e) {
      return 'low';
    }
  }

  /* ---------- 视角 ---------- */

  /** 取景对象：**工作台全体**的紧包围盒（第 129 轮）。
   *  以前 resetView 用的是 root 的整体包围盒，竖直方向被机械臂（顶到 3.98）撑高，
   *  相机远近又只按「体对角线 × 0.94」粗估 —— 窗口一窄工作台就被裁掉、还偏到右半边。
   *  这里只取 `工作台_*` 这些台体/工装件（机械臂站在台面上，天然被包住）。 */
  #frameBox() {
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    this.root.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.visible) return;
      if (!/^工作台/.test(o.name || '')) return;
      box.union(tmp.setFromObject(o));
    });
    if (box.isEmpty()) box.setFromObject(this.root);
    return box;
  }

  /** 机械臂最高点（世界 y）—— 第 132 轮新增。
   *  小臂改成水平之后臂顶仍在 3.9 左右（大臂 0.45 + 肘头 + 腕部块），比工作台台面高出一截；
   *  取景盒若只按台体算，画面顶部仍可能把肘/腕切掉。这里只取一个高度，水平中心仍以台体为准。 */
  #armTopY() {
    const fa = this.flowAction;
    if (!fa || !fa.rigs) return -Infinity;
    const box = new THREE.Box3();
    for (const k of ['J1', 'J2', 'J3', 'J4', 'J5', 'J6']) {
      const o = fa.rigs[k];
      if (o) box.expandByObject(o);
    }
    return box.isEmpty() ? -Infinity : box.max.y;
  }

  /** 把工作台摆到画面正中、整台装下（第 129 轮）：
   *  ① 目标点 = 工作台包围盒中心 → 台体在画面里居中（不再偏右、不再半边出框）；
   *  ② 远近用二分求「8 个角点刚好落进 90% 画幅」的距离 —— 长宽比一变它自己跟着变，
   *     所以 16:9 的桌面窗口和竖屏窄窗口都能看到工作台全身。
   *  第 132 轮：机械臂顶（肘头 3.68 + 腕部块）比台体高，取景点里补 4 个「臂顶」角点（只往上加约束，
   *  目标点不动）—— 台体仍在画面中部，臂顶也不会被切出画外。 */
  resetView() {
    if (!this.root) return;
    const box = this.#frameBox();
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const diag = size.length();
    const dir = new THREE.Vector3(0.54, 0.42, 0.68).normalize();   // 保持原来的 3/4 方位，只调距离
    const pts = [];
    for (let i = 0; i < 8; i++) {
      pts.push(new THREE.Vector3(
        c.x + (i & 1 ? size.x / 2 : -size.x / 2),
        c.y + (i & 2 ? size.y / 2 : -size.y / 2),
        c.z + (i & 4 ? size.z / 2 : -size.z / 2),
      ));
    }
    const topY = this.#armTopY();
    if (topY > c.y + size.y / 2) {
      for (let i = 0; i < 4; i++) {
        pts.push(new THREE.Vector3(
          c.x + (i & 1 ? size.x / 2 : -size.x / 2),
          topY + 0.03,
          c.z + (i & 2 ? size.z / 2 : -size.z / 2),
        ));
      }
    }
    const cam = this.camera;
    const v = new THREE.Vector3();
    const MARGIN = 0.90;                       // 四边各留 5% 余量
    const spread = (dist) => {                 // 该距离下 8 个角点最大的归一化偏移（1 = 贴边）
      cam.position.copy(c).addScaledVector(dir, dist);
      cam.lookAt(c);
      cam.updateMatrixWorld(true);
      let m = 0;
      for (const p of pts) {
        v.copy(p).project(cam);
        m = Math.max(m, Math.abs(v.x), Math.abs(v.y));
      }
      return m;
    };
    let lo = diag * 0.2, hi = diag * 12;       // spread 随距离单调下降 → 二分即可
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (spread(mid) > MARGIN) lo = mid; else hi = mid;
    }
    cam.position.copy(c).addScaledVector(dir, hi);
    cam.lookAt(c);
    this.controls.target.copy(c);
    cam.near = Math.max(diag / 400, 0.05); cam.far = diag * 12;
    cam.updateProjectionMatrix();
    this.controls.update();
    /* 第 128/129 轮：重置视角**只动相机**，不该顺手把机械臂转一圈。
     * 第 131 轮补充：这里只按「标准机位」把待机朝向对齐一次（snapIdle）——
     * 标准机位是常量（方位由 bench 包围盒与默认方向决定），所以这个角在同一个窗口尺寸下
     * 永远是同一个值，不会因为用户拖过视角而变化；拖视角的过程中**不会**再触发。
     * 这样「打开 → 取景 → 臂对准」是同一个原子动作，第一眼必然对得上。
     * `_autoFrame` 交给窗口 resize 用：从此窗口怎么变都重新取景，直到用户自己拖视角。 */
    this._autoFrame = true;
    this.viewMode = 'bench';
    this.snapIdle();
  }

  /* ---------- 楼体总览（第 147 轮） ----------
   * 把 84 × 43 m、84 m 高的单体大楼整体装进画面：与 resetView 同一套「二分求距离」，
   * 只是取景盒换成建筑外廓、方向换成 20° 俯角的三分之四。**只动相机**，
   * 不碰机械臂姿态（snapIdle 只在 resetView 里跑一次），所以 e2e 指纹不受影响。 */
  /* mid = true 时给「设备中景」：同样的方位、同样的目标点，只把距离压到 44 m。
     这是打开页面时的第一眼 —— 用户要的是「设备才是主体」，一进来就得看见设备；
     想看整栋楼，滚轮往后一推就是总览（或点「楼体总览」）。 */
  overviewView(mid) {
    if (!this.city) return this.resetView();
    const K = this.city.KX;
    /* 第 152 轮：记住当前档位（中景 / 总览）。侧栏收放会改变视口宽高比，
       resize 里要按同一档位重算，不能一律退回总览。 */
    this._ovMid = !!mid;

    /* 【第 147 轮 · 修正】目标点放在**设备**上（0, 6, 0），不是楼的几何中心。
     * 上一版 target 在 43 m 高的楼腰上 —— 滚轮怎么推都绕着楼转，设备永远在画面
     * 最下面几个像素里，用户「放大缩小都看不到设备」。
     * 现在：视线整体压到设备高度，取景盒仍是整栋楼（所以第一眼是场景全貌），
     * 但滚轮一推近，相机就沿着这条视线直奔设备 —— 拉近即是设备特写。 */
    const target = mid
      ? new THREE.Vector3(0, 2.2, 0)     // 中景：正对设备主体
      : new THREE.Vector3(0, 3.2, 0);    // 总览：略抬，兼顾楼顶
    const box = new THREE.Box3(
      new THREE.Vector3(K.X0 - 4, -0.5, K.Z0 - 4),
      new THREE.Vector3(K.X1 + 4, K.TOP + K.PAR + 2.5, K.Z1 + 8)
    );

    /* 两个方位：
       · 总览（mid=false）—— 偏正面、约 8° 俯角，整栋楼竖着立在街上；
       · 中景（mid=true） —— 与「设备特写」同一个 3/4 方位，只是拉到 26 m：
         设备占画面一半，周围能看到大堂、玻璃、灯柱。这才是打开页面该看到的东西。 */
    const dir = mid
      ? new THREE.Vector3(0.54, 0.42, 0.68).normalize()
      : new THREE.Vector3(0.38, 0.13, 0.91).normalize();
    /* 只取「看得见的轮廓」：顶面 4 角 + 靠相机一侧的 2 个底角。
       把底面**后**角也算进去会把距离顶到 260 m（那个角在楼背后、根本看不见），
       结果整栋楼缩成画面里一小块，设备只剩二十几个像素。 */
    const corners = [];
    for (const x of [box.min.x, box.max.x]) {
      for (const z of [box.min.z, box.max.z]) {
        corners.push(new THREE.Vector3(x, box.max.y, z));
      }
    }
    for (const x of [box.min.x, box.max.x]) {
      corners.push(new THREE.Vector3(x, -0.5, box.max.z));
    }
    const cam = this.camera;
    const v = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const spread = (dist) => {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld(true);
      cam.getWorldDirection(fwd);
      let m = 0;
      for (const p of corners) {
        /* 相机贴近时楼顶角会跑到相机背后，Vector3.project 对 w<0 的点会镜像出
           小坐标、被误判成「不裁」—— 第 177 轮实测二分因此收敛到 20 m，楼体
           总览变成了设备特写。背后的角直接判超界。 */
        tmp.copy(p).sub(cam.position);
        if (tmp.dot(fwd) <= 0) return 2;
        v.copy(p).project(cam);
        m = Math.max(m, Math.abs(v.x), Math.abs(v.y));
      }
      return m;
    };
    let dist = 21;
    if (!mid) {
      let lo = 20, hi = 900;
      for (let i = 0; i < 40; i++) {
        const k = (lo + hi) / 2;
        if (spread(k) > 0.94) lo = k; else hi = k;
      }
      /* 二分给的距离是「一点不裁」的最小值（约 256 m，楼只占四成）。
         第 177 轮合并成 84 m 宽单体后，238 m 处 spread 1.032 会切掉楼顶 3%，
         上限抬到 260 m —— 84 m 高的楼顶 / 楼底完整入画。 */
      dist = Math.min(hi, 260);
    }
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.lookAt(target);
    this.controls.target.copy(target);
    cam.near = 0.08; cam.far = 2400;
    cam.updateProjectionMatrix();
    this.controls.update();
    this.viewMode = 'city';
    this._autoFrame = true;
  }

  focusOn(mesh) {
    const box = new THREE.Box3().setFromObject(mesh);
    this.controls.target.lerp(box.getCenter(new THREE.Vector3()), 0.85);
  }

  /* ---------- 选择与高亮 ---------- */
  select(mesh) {
    if (!mesh) return this.clearSelection();
    if (this.selected === mesh) { this.onSelect && this.onSelect(mesh); return; }
    this.clearSelection();

    // 程序化生成的网格（HMI 面板等）没有走批处理流程，没有 matOriginal，不能换材质
    if (!mesh.userData.matOriginal) {
      this.selected = mesh;
      this.onSelect && this.onSelect(mesh);
      return;
    }
    const mat = mesh.userData.matOriginal.clone();
    if (mat.emissive) {
      mat.emissive = new THREE.Color(0x22d3ee);
      mat.emissiveIntensity = 0.85;
    }
    if ('color' in mat) mat.color = mat.color.clone().lerp(new THREE.Color(0x22d3ee), 0.18);
    mesh.material = mat;
    mesh.userData.matHighlight = mat;
    this.selected = mesh;
    if (mesh.visible) { if (this.selBox) this.selBox.visible = false; }
    else this.#showSelectBox(mesh);
    this.onSelect && this.onSelect(mesh);
  }

  clearSelection() {
    if (this.selBox) this.selBox.visible = false;
    if (this.selected) {
      if (this.selected.userData.matOriginal) {
        this.selected.material = this.selected.userData.matOriginal;
        this.selected.userData.matHighlight = null;
      }
      this.selected = null;
      this.onSelect && this.onSelect(null);
    }
  }

  /* 被合并批次的部件不可见，用青色包围盒标出位置，保证点击后有可视反馈 */
  #showSelectBox(mesh) {
    const box = new THREE.Box3().setFromObject(mesh);
    if (!this.selBox) {
      const b = new THREE.Box3Helper(box, 0x22d3ee);
      b.material.depthTest = false;
      b.material.transparent = true;
      b.material.opacity = 0.95;
      b.renderOrder = 999;
      this.selBox = b;
      this.scene.add(b);
    }
    this.selBox.box.copy(box);
    this.selBox.visible = true;
  }

  /* ---------- 工具栏 ---------- */
  toggleWireframe() {
    this.wireMode = !this.wireMode;
    this.meshes.forEach(m => {
      m.material.wireframe = this.wireMode;
      if (m.userData.matHighlight) m.userData.matHighlight.wireframe = this.wireMode;
    });
    // 材质可能被多个网格共享，统一再设一次
    const seen = new Set();
    this.meshes.forEach(m => {
      if (seen.has(m.material)) return;
      seen.add(m.material);
      m.material.wireframe = this.wireMode;
    });
    return this.wireMode;
  }

  setAutoRotate(on, speed = 1.1) {
    this.controls.autoRotate = on;
    this.controls.autoRotateSpeed = speed;
  }

  /* ---------- 动作动画控制 ---------- */
  setAnimationPlaying(on) {
    if (!this.animActions) return false;
    this.animPlaying = !!on;
    this.animActions.forEach(a => { a.paused = !on; });
    return this.animPlaying;
  }

  setAnimationSpeed(s) {
    this.animSpeed = s;
    if (this.mixer) this.mixer.timeScale = s;
  }

  /** 【第 179 轮】流程速度倍率：同时改脚本流程（FlowAction.update 的 dt）与 GLB 循环动画，
   *  由底部「速度」滑块实时调节；范围 0.25–5×（第 182 轮：上限由 3× 提到 5×）。 */
  setFlowSpeed(s) {
    const v = Math.min(5, Math.max(0.25, Number(s) || 1));
    this.flowSpeed = v;
    this.animSpeed = v;
    if (this.mixer) this.mixer.timeScale = v;
    return v;
  }

  restartAnimation() {
    if (!this.mixer) return;
    this.animActions.forEach(a => { a.time = 0; a.paused = !this.animPlaying; });
    this.mixer.setTime(0);
  }

  /** 【第 186 轮】安全光幕（安全光栅 ×4）的遮挡状态。
   *  实体：台面03 四角立柱上的四只黄色安全光幕（见 lightcurtain.js），A/B/C/D 两两对射。
   *  这里只做两件真实的事：① 报警/运行指示灯改亮度（3D 现场感）；② 记录遮挡次数与时刻
   *  （供通信配置面板的 LC.TripCount / LC.LastTrip 点位读取）。
   *  遮挡信号本身由通信面板的「强制 IO」或后续真实网关写入，不在此处伪造。 */
  setLightCurtainOccluded(on) {
    const v = !!on;
    if (v === this.lcOccluded) return v;
    this.lcOccluded = v;
    if (v) {
      this.lcTripCount = (this.lcTripCount || 0) + 1;
      this.lcLastTripAt = Date.now();
    }
    for (const lc of (this.lightCurtains || [])) {
      for (const m of lc.meshes) {
        if (/报警指示灯/.test(m.name)) {
          m.material.emissiveIntensity = v ? 4.2 : 1.4;
        } else if (/运行指示灯/.test(m.name)) {
          m.material.emissiveIntensity = v ? 0.12 : 1.6;
        }
      }
    }
    /* 对射光束 / 保护面：正常淡青几乎隐形，遮挡时整片泛红（远景也能看出保护区被挡） */
    const lcb = this.lightCurtainBeams;
    if (lcb) {
      if (lcb.material) {
        lcb.material.color.setHex(v ? 0xff2020 : 0x22d3ee);
        lcb.material.opacity = v ? 0.85 : 0.16;
      }
      if (lcb.planeMat) {
        lcb.planeMat.color.setHex(v ? 0xff2020 : 0x22d3ee);
        lcb.planeMat.opacity = v ? 0.28 : 0.035;
      }
    }
    return v;
  }

  /** 安全光幕汇总状态：供监控看板 / 通信面板读取（不复制内部状态） */
  lightCurtainState() {
    return {
      occluded: !!this.lcOccluded,
      trips: this.lcTripCount || 0,
      lastTripAt: this.lcLastTripAt || 0,
      enabled: true,
      units: (this.lightCurtains || []).map(lc => lc.tag),
    };
  }

  /** 安全光栅布局说明（第 186 轮）：6 只，前 / 后 / 左三个保护面；HMI 触摸屏朝向右面，该面不设光幕 */
  lightCurtainInfo() {
    const n = (this.lightCurtains || []).length;
    return '安全光栅 ' + n + ' 只 · 保护面：前 / 后 / 左（HMI 触摸屏朝向右面，右面不设光幕）';
  }

  /* ---------- 工艺流程联动（第 38 轮） ----------
   * 给「实时订单」看板读取动画节拍：clock 是单调递增的累计秒数（不 wrap），
   * 看板用 floor(clock/duration) 数循环、用 (clock%duration)/duration 取相位，
   * 从而把 7 道工序精确对齐到 240 帧动作序列。 */
  readFlow() {
    return {
      playing: !!this.animPlaying,
      speed: this.flowSpeed || this.animSpeed || 1,
      duration: this.animDuration || 10,
      clock: this.flowClock || 0,
      // 统一流程（HMI「启动」→ 15 段脚本动作）的实时相位与完工计数。
      // 订单看板优先用它：3D 动作与看板工序严格同源，不再靠墙钟推算。
      action: this.flowAction ? this.flowAction.state() : null,
    };
  }

  /** 运行时追加一条标注（程序化生成的零件没有 GLB 节点名，直接给 mesh）
   *  spec: { text, tag?, mesh, node?, at?, overOwn? } —— 结构与 ARM_LABELS 一致。 */
  addPartLabel(spec) {
    if (!this.labelLayer) return null;
    const mesh = spec.mesh || (this.root && this.root.getObjectByName(spec.node));
    if (!mesh || !mesh.geometry) { console.warn('[Twin] 标注目标缺失：', spec.node || spec.text); return null; }
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();

    const el = document.createElement('div');
    el.className = 'lb';
    if (spec.tag) el.dataset.tag = spec.tag;
    el.innerHTML = `<span>${spec.text}</span>${spec.tag ? `<em>${spec.tag}</em>` : ''}`;
    const stem = document.createElement('i');
    stem.className = 'lb-stem';
    const dot = document.createElement('i');
    dot.className = 'lb-dot';
    this.labelLayer.append(el, stem, dot);

    const L = { spec, mesh, bb: mesh.geometry.boundingBox, el, stem, dot, w: el.offsetWidth, h: el.offsetHeight };
    this.labels.push(L);
    return L;
  }

  /** 高亮当前工序对应的 3D 工位标签（传 tags 数组，来自 orders.js FLOW_STEPS） */
  setFlowStations(tags) {
    const set = new Set(tags || []);
    for (const L of this.labels || []) {
      L.el.classList.toggle('is-flow', set.has(L.spec.tag));
    }
  }

  /* 读取关节真实姿态（用于遥测面板显示真实值而非模拟值） */
  readJointAngles() {
    const out = {};
    const map = { J1: 'RIG_J1', J2: 'RIG_J2', J3: 'RIG_J3', J4: 'RIG_J4', J5: 'RIG_J5', J6: 'RIG_J6' };
    if (!this.root) return out;
    for (const [k, n] of Object.entries(map)) {
      const o = this.root.getObjectByName(n);
      if (!o) continue;
      const q = o.quaternion;
      const ang = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
      const ax = Math.abs(q.x), ay = Math.abs(q.y), az = Math.abs(q.z);
      let s = 1;
      if (ax >= ay && ax >= az) s = Math.sign(q.x) || 1;
      else if (ay >= az) s = Math.sign(q.y) || 1;
      else s = Math.sign(q.z) || 1;
      out[k] = (ang * 180) / Math.PI * s;
    }
    return out;
  }

  /* 自适应画质：低帧率设备上关闭阴影并降低渲染分辨率 */
  setLowQuality(on) {
    if (on) {
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(1);
      if (this.grid) {
        this.grid.material.opacity = 0.55;
        this.grid.material.transparent = true;
      }
      const dirKey = this.scene.children.find(o => o.isDirectionalLight && o.castShadow);
      if (dirKey) dirKey.castShadow = false;
      // 保留环境贴图：金属材质（metalness=1）没有环境反射会整片发黑
      // 性能模式的收益主要来自「关阴影 + 低模 + 像素比 1」
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
      this.lowQuality = true;
    } else {
      this.renderer.shadowMap.enabled = true;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      if (this.envTexture) this.scene.environment = this.envTexture;
      this.lowQuality = false;
    }
    this._fit && this._fit();
    if (this.meshes) this.meshes.forEach(m => { m.material.needsUpdate = true; });
  }

  /* ---------- 部件统计（给部件树用） ---------- */
  measure(mesh) {
    const box = new THREE.Box3().setFromObject(mesh);
    const s = box.getSize(new THREE.Vector3());
    const g = mesh.geometry;
    const k = this.normalizeScale ? 1 / this.normalizeScale : 1;   // 还原到模型原始单位（Blender 默认为米）
    return {
      name: mesh.name,
      triangles: Math.round(g.index ? g.index.count / 3 : g.attributes.position.count / 3),
      material: (mesh.material && mesh.material.name) || '默认材质',
      size: [s.x * k, s.y * k, s.z * k].map(v => v.toFixed(2)).join(' × '),
      centerY: (box.min.y + box.max.y) / 2,
      realSize: new THREE.Vector3(s.x * k, s.y * k, s.z * k)
    };
  }
}
