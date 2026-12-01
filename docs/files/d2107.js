/**
 * 机械臂三段式搬运动作（HMI 机械臂抓取面板「搬运」按钮触发）
 * ---------------------------------------------------------------------------
 * 用户要求：夹爪从「盒子台最右边的盒子」夹取，搬到「传送带」上（盒子落在
 * 打「摄像头」标签部件 工作台_工装67 的正下方），最后再夹起放到「固定台」
 * （工作台_工装45）上。全程由这段脚本驱动，点一下只发生一次。
 *
 * 时序（11 段）：
 *   接近盒子台 → 夹取盒子 → 夹紧提升 → 搬运至传送带 → 放置入带 → 松爪抬升
 *   → 再夹取 → 夹紧提升 → 搬运至固定台 → 放置入位 → 回位待机
 *
 * 关键帧姿态由 tools/qa/ik_test2.js 数值解 IK 得到（误差 < 2cm）。
 */
import * as THREE from 'three';

const XAX = new THREE.Vector3(1, 0, 0);
const YAX = new THREE.Vector3(0, 1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);

// 关键帧姿态（弧度），见 tools/qa/ik_test2.js
const KF = {
  rest:       { j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 },
  srcAbove:   { j1: 2.5880, j2: 0.1740, j3: 0.6030, j5: 0.7938 },   // 盒子台最右盒位上方
  srcGrip:    { j1: 2.6030, j2: 0.3600, j3: 0.6780, j5: 0.5328 },   // 夹住盒子
  beltAbove:  { j1: 0.8901, j2: 0.8640, j3: -0.2880, j5: 0.9948 },  // 传送带（摄像头正下方）上方
  beltGrip:   { j1: 0.8901, j2: 1.0080, j3: -0.2880, j5: 0.8508 },  // 盒子放上传送带
  fixAbove:   { j1: 1.0472, j2: 0.3030, j3: 0.7200, j5: 0.5478 },   // 固定台上方
  fixGrip:    { j1: 1.0472, j2: 0.5610, j3: 0.7350, j5: 0.2748 },   // 盒子放入固定台
};

// 盒子中心点（世界坐标）：
// 起点 = 盒子台最右盒位（工装143）顶面 + 半盒高
// 中继 = 传送带（台面04，摄像头 工装67 正下方）带面 + 半盒高
// 终点 = 固定台（工装45）内腔凹槽底面 + 半盒高 —— 盒子沉入托盘的凹陷空位内
const SRC_POS   = new THREE.Vector3(0.1107, 2.2423, -1.2356);
const BELT_POS  = new THREE.Vector3(0.9610, 2.0671, 0.7600);
const FIX_POS   = new THREE.Vector3(0.4165, 2.0245, 0.1233);

// 手指开合（模型单位 x 偏移）
const FINGER_OPEN  = { m: -0.004, p: 0.004 };
const FINGER_CLOSE = { m: 0.005,  p: -0.005 };

// 时间线：每段 { pose, dur, grip, label }
const SEGS = [
  { pose: KF.srcAbove,  dur: 1.5, grip: 0, label: '接近盒子台' },
  { pose: KF.srcGrip,   dur: 0.8, grip: 1, label: '夹取最右盒子' },
  { pose: KF.srcAbove,  dur: 0.8, grip: 1, label: '夹紧提升' },
  { pose: KF.beltAbove, dur: 1.7, grip: 1, label: '搬运至传送带' },
  { pose: KF.beltGrip,  dur: 0.8, grip: 0, label: '放置入带' },
  { pose: KF.beltAbove, dur: 0.6, grip: 0, label: '松爪抬升' },
  { pose: KF.beltGrip,  dur: 0.8, grip: 1, label: '再夹取盒子' },
  { pose: KF.beltAbove, dur: 0.8, grip: 1, label: '夹紧提升' },
  { pose: KF.fixAbove,  dur: 1.7, grip: 1, label: '搬运至固定台' },
  { pose: KF.fixGrip,   dur: 0.8, grip: 0, label: '放置入位' },
  { pose: KF.rest,      dur: 1.7, grip: 0, label: '回位待机' },
];

const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function lerpPose(a, b, t) {
  return { j1: lerp(a.j1, b.j1, t), j2: lerp(a.j2, b.j2, t), j3: lerp(a.j3, b.j3, t), j5: lerp(a.j5, b.j5, t) };
}

export class MultiPickPlaceAction {
  constructor(viewer) {
    this.viewer = viewer;
    this.active = false;
    this.seg = 0;
    this.t = 0;
    this.prevPose = KF.rest;
    this.prevGrip = 0;
    this.held = false;

    const r = viewer.root;
    this.rigs = {};
    for (let i = 1; i <= 6; i++) this.rigs['J' + i] = r.getObjectByName('RIG_J' + i);
    this.fingers = {
      m1: r.getObjectByName('补_夹爪_指-1'),
      p1: r.getObjectByName('补_夹爪_指1'),
      mt: r.getObjectByName('补_夹爪_爪头-1'),
      pt: r.getObjectByName('补_夹爪_爪头1'),
    };
    this.tip1 = r.getObjectByName('补_夹爪_爪头1');
    this.tipm = r.getObjectByName('补_夹爪_爪头-1');

    this.#buildBox();

    this.onStart = null;   // () => void
    this.onDone = null;    // () => void
    this.onPhase = null;   // (label, idx, total) => void
    this.onStop = null;    // () => void
    this.onReset = null;   // () => void
  }

  #buildBox() {
    const r = this.viewer.root;
    const src149 = r.getObjectByName('工作台_工装149');
    const src140 = r.getObjectByName('工作台_工装140');
    const bodyMat = src149 ? src149.material : new THREE.MeshStandardMaterial({ color: 0x22262b });
    const lidMat = src140 ? src140.material : bodyMat;

    const g = new THREE.Group();
    g.name = 'ACTION_BOX2';
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.117, 0.11), bodyMat);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.11), lidMat);
    body.castShadow = true; body.receiveShadow = true;
    lid.castShadow = true; lid.receiveShadow = true;
    lid.position.y = 0.117 / 2 + 0.02 / 2;
    g.add(body); g.add(lid);
    g.visible = false;
    this.viewer.scene.add(g);
    this.box = g;
  }

  /** 夹持点 = 两个指尖包围盒中心的中点（世界坐标） */
  gripPoint() {
    const c1 = new THREE.Box3().setFromObject(this.tip1).getCenter(new THREE.Vector3());
    const c2 = new THREE.Box3().setFromObject(this.tipm).getCenter(new THREE.Vector3());
    return c1.add(c2).multiplyScalar(0.5);
  }

  setPose(p) {
    this.rigs.J1.quaternion.setFromAxisAngle(YAX, p.j1);
    this.rigs.J2.quaternion.setFromAxisAngle(XAX, p.j2);
    this.rigs.J3.quaternion.setFromAxisAngle(XAX, p.j3);
    this.rigs.J5.quaternion.setFromAxisAngle(XAX, p.j5);
    this.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
    this.rigs.J6.quaternion.setFromAxisAngle(ZAX, 0);
    this.viewer.root.updateMatrixWorld(true);
  }

  setGrip(g) {
    const x = (a, b) => lerp(a, b, g);
    this.fingers.m1.position.x = x(FINGER_OPEN.m, FINGER_CLOSE.m);
    this.fingers.p1.position.x = x(FINGER_OPEN.p, FINGER_CLOSE.p);
    this.fingers.mt.position.x = x(FINGER_OPEN.m, FINGER_CLOSE.m);
    this.fingers.pt.position.x = x(FINGER_OPEN.p, FINGER_CLOSE.p);
  }

  trigger() {
    if (this.active) return false;
    const v = this.viewer;
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);

    this.active = true;
    this.seg = 0;
    this.t = 0;
    this.prevPose = KF.rest;
    this.prevGrip = 0;
    this.held = false;

    this.box.visible = true;
    this.box.position.copy(SRC_POS);
    if (v.belt) v.belt.paused = true;

    this.setPose(KF.rest);
    this.setGrip(0);
    this.onStart && this.onStart();
    this.onPhase && this.onPhase(SEGS[0].label, 0, SEGS.length);
    return true;
  }

  stop() {
    if (!this.active) return false;
    this.active = false;
    this.seg = 0;
    this.t = 0;
    this.held = false;
    this.setPose(KF.rest);
    this.setGrip(0);
    this.box.visible = false;
    this.box.position.copy(SRC_POS);
    if (this.viewer.belt) this.viewer.belt.paused = false;
    this.onStop && this.onStop();
    return true;
  }

  reset() {
    this.active = false;
    this.seg = 0;
    this.t = 0;
    this.held = false;
    this.setPose(KF.rest);
    this.setGrip(0);
    this.box.visible = false;
    this.box.position.copy(SRC_POS);
    if (this.viewer.belt) this.viewer.belt.paused = false;
    this.onReset && this.onReset();
  }

  update(dt) {
    if (!this.active) return;
    const seg = SEGS[this.seg];
    if (!seg) { this.active = false; return; }

    this.t += dt;
    const local = Math.min(this.t / seg.dur, 1);
    const e = easeInOut(local);

    this.setPose(lerpPose(this.prevPose, seg.pose, e));
    this.setGrip(lerp(this.prevGrip, seg.grip, local));
    if (this.held) this.box.position.copy(this.gripPoint());

    if (local < 1) return;

    this.prevPose = seg.pose;
    this.prevGrip = seg.grip;
    this.seg += 1;
    this.t = 0;

    // 抓 / 放的关键瞬间
    if (this.seg === 2) this.held = true;                          // 第一次夹紧 → 盒子跟随
    if (this.seg === 5) { this.held = false; this.box.position.copy(BELT_POS); }   // 放入传送带
    if (this.seg === 7) this.held = true;                          // 再夹取 → 盒子跟随
    if (this.seg === 10) { this.held = false; this.box.position.copy(FIX_POS); }   // 放入固定台

    if (this.seg >= SEGS.length) {
      this.active = false;
      if (this.viewer.belt) this.viewer.belt.paused = false;
      this.onDone && this.onDone();
      return;
    }
    this.onPhase && this.onPhase(SEGS[this.seg].label, this.seg, SEGS.length);
  }
}
