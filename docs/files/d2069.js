/**
 * 夹爪取放动作（HMI 控制台触发）
 * ---------------------------------------------------------------------------
 * 用户要求：点击 HMI 控制台（工作台_工装71）后，机械臂夹爪从「传送带」上
 * 夹起一个「盒子」，搬运并放入「固定台」，全程由这段脚本驱动，点一下只发生一次。
 *
 * 实现要点：
 *   1. 机械臂是 GLB 自带 rig（RIG_J1..J6）。J1 = 绕 Y 回转，J2/J3 = 绕 X 俯仰，
 *      J5 = 腕部绕 X，J4/J6 = 绕 Z 滚转。这里不依赖 GLB 循环动画，而是直接
 *      对关节四元数做关键帧插值 —— 关键帧姿态由 tools/qa/ik_test.js 用
 *      「场景图当正运动学」数值解 IK 得到（误差 ~1cm）。
 *   2. 夹爪手指（补_夹爪_指±1 / 爪头±1）靠 position.x 开合，配合盒子「被夹住」。
 *   3. 盒子（传送带料块的同款深灰方盒）在夹紧后跟随夹爪，松开后落在固定台盒位。
 *
 * 时序（段 → 目标姿态 → 时长）：
 *   接近 → 夹取 → 提升 → 搬运 → 放置 → 抬升 → 回位
 */
import * as THREE from 'three';

const XAX = new THREE.Vector3(1, 0, 0);
const YAX = new THREE.Vector3(0, 1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);

// 关键帧姿态（弧度），见 tools/qa/ik_test.js
const KF = {
  rest:       { j1: 0.2098, j2: -0.2738, j3: 0.6670, j5: 1.1776 },
  pickAbove:  { j1: 1.2716, j2: 0.5700, j3: 0.2600, j5: 0.7408 },
  pickGrip:   { j1: 1.2716, j2: 0.7300, j3: 0.2600, j5: 0.5808 },
  placeAbove: { j1: 2.5981, j2: 0.2000, j3: 0.6300, j5: 0.7408 },
  placeGrip:  { j1: 2.5981, j2: 0.3750, j3: 0.6650, j5: 0.5308 },
};

// 盒子中心点（世界坐标）：传送带上料块中心 → 固定台盒位 143 上表面
const PICK_POS  = new THREE.Vector3(0.9099, 2.0673, 0.0525);
const PLACE_POS = new THREE.Vector3(0.1107, 2.2408, -1.2356);

// 手指开合（模型单位 x 偏移）。开 = 静止位姿；合 = 各自向内收紧夹住盒身。
const FINGER_OPEN  = { m: -0.004, p: 0.004 };
const FINGER_CLOSE = { m: 0.005,  p: -0.005 };

// 时间线：每段 { pose, dur, grip, label }
const SEGS = [
  { pose: KF.pickAbove,  dur: 1.5, grip: 0, label: '接近传送带' },
  { pose: KF.pickGrip,   dur: 0.8, grip: 1, label: '夹取盒子' },
  { pose: KF.pickAbove,  dur: 0.8, grip: 1, label: '夹紧提升' },
  { pose: KF.placeAbove, dur: 1.7, grip: 1, label: '搬运至固定台' },
  { pose: KF.placeGrip,  dur: 0.8, grip: 0, label: '放置入位' },
  { pose: KF.placeAbove, dur: 0.6, grip: 0, label: '松爪抬升' },
  { pose: KF.rest,       dur: 1.7, grip: 0, label: '回位待机' },
];

const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function lerpPose(a, b, t) {
  return { j1: lerp(a.j1, b.j1, t), j2: lerp(a.j2, b.j2, t), j3: lerp(a.j3, b.j3, t), j5: lerp(a.j5, b.j5, t) };
}

export class PickPlaceAction {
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

    // 事件回调（app.js 用于日志 / 提示）
    this.onStart = null;   // () => void
    this.onDone = null;    // () => void
    this.onPhase = null;   // (label, idx, total) => void
    this.onStop = null;    // () => void   —— 急停
    this.onReset = null;   // () => void   —— 复位
  }

  #buildBox() {
    const r = this.viewer.root;
    const src149 = r.getObjectByName('工作台_工装149');
    const src140 = r.getObjectByName('工作台_工装140');
    const bodyMat = src149 ? src149.material : new THREE.MeshStandardMaterial({ color: 0x22262b });
    const lidMat = src140 ? src140.material : bodyMat;

    const g = new THREE.Group();
    g.name = 'ACTION_BOX';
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
    const q = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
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
    // 停掉 GLB 循环动画并归零，避免两个驱动源打架，动作统一从待机位出发
    v.setAnimationPlaying(false);
    if (v.mixer) v.mixer.setTime(0);

    this.active = true;
    this.seg = 0;
    this.t = 0;
    this.prevPose = KF.rest;
    this.prevGrip = 0;
    this.held = false;

    this.box.visible = true;
    this.box.position.copy(PICK_POS);
    if (v.belt) v.belt.paused = true;   // 动作期间暂停输送，避免料块穿模

    this.setPose(KF.rest);
    this.setGrip(0);
    this.onStart && this.onStart();
    this.onPhase && this.onPhase(SEGS[0].label, 0, SEGS.length);
    return true;
  }

  /** 急停：中止当前动作，机械臂回待机位、松爪、盒子退回传送带，输送恢复 */
  stop() {
    if (!this.active) return false;
    this.active = false;
    this.seg = 0;
    this.t = 0;
    this.held = false;
    this.setPose(KF.rest);
    this.setGrip(0);
    this.box.visible = false;
    this.box.position.copy(PICK_POS);
    if (this.viewer.belt) this.viewer.belt.paused = false;
    this.onStop && this.onStop();
    return true;
  }

  /** 复位：动作未进行时也把机械臂摆回待机位、清掉盒子（幂等） */
  reset() {
    this.active = false;
    this.seg = 0;
    this.t = 0;
    this.held = false;
    this.setPose(KF.rest);
    this.setGrip(0);
    this.box.visible = false;
    this.box.position.copy(PICK_POS);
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

    // 段切换：抓 / 放的瞬间
    this.prevPose = seg.pose;
    this.prevGrip = seg.grip;
    this.seg += 1;
    this.t = 0;

    if (this.seg === 2) this.held = true;                                  // 已夹紧 → 盒子跟随
    if (this.seg === 5) { this.held = false; this.box.position.copy(PLACE_POS); }  // 已松开 → 落位

    if (this.seg >= SEGS.length) {
      this.active = false;
      // 盒子留在固定台，保持可见，供用户确认放置结果；下次触发时再回到传送带
      if (this.viewer.belt) this.viewer.belt.paused = false;   // 输送恢复
      this.onDone && this.onDone();
      return;
    }
    this.onPhase && this.onPhase(SEGS[this.seg].label, this.seg, SEGS.length);
  }
}
