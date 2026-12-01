/**
 * 统一流程控制面板
 * ---------------------------------------------------------------------------
 * 用户要求：把前面几个流程合并成一个完整流程，做一块**统一的控制面板**，
 * 贴在 HMI 控制台（工作台_工装71）的有亮光斜面上，替换掉原来的两块面板。
 *
 * 面板内容（工业 HMI / ISA-101 规范）：
 *   标题「智能上下料流程」 + 状态灯（待机/吸取夹爪/夹取/识别/搬运/已完成/已急停）
 *   + 五个按钮（启动/急停/复位/传送带启动/传送带停止）
 *   + 底部 15 段工序进度条。
 *
 * 交互：点击按钮通过 raycast 命中面板 + UV 判定，映射到 FlowAction 与传送带。
 */

import * as THREE from 'three';
import { measureHmiSlope } from './hmisurface.js';

const PANEL_W = 0.52;      // 面板宽（米）
const PANEL_H = 0.20;      // 面板高（米）
const LIFT = 0.003;

const CW = 560, CH = 220;  // 画布像素

// 按钮像素区域
const BTN_START   = { x0: 14,  y0: 62, x1: 118, y1: 150 };   // 启动（绿）
const BTN_STOP    = { x0: 126, y0: 62, x1: 218, y1: 150 };   // 急停（红）
const BTN_RESET   = { x0: 226, y0: 62, x1: 318, y1: 150 };   // 复位（黄）
const BTN_BELT_ON = { x0: 326, y0: 62, x1: 442, y1: 104 };   // 传送带启动（青）
const BTN_BELT_OFF= { x0: 326, y0: 108, x1: 442, y1: 150 };  // 传送带停止（灰红）

export class FlowPanel {
  constructor(hmiMesh, scene, upOffset = 0) {
    this.hmiMesh = hmiMesh;
    this.scene = scene;
    this.state = 'idle';          // idle | running | stopped | done
    this.beltRunning = false;     // 传送带初始为停止（没指令不动）

    const geo = measureHmiSlope(hmiMesh);
    if (!geo) { this.valid = false; return; }
    this.valid = true;
    this.slope = geo;
    this.upOffset = upOffset;
    this.progress = 0;

    this.#build(geo, upOffset);
  }

  #build(geo, upOffset) {
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    this.canvas = cv;
    const ctx = cv.getContext('2d');
    this.ctx = ctx;
    this.#draw(ctx);

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texture = tex;

    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), mat);
    plane.name = 'FlowPanel';
    plane.userData.cn = '统一流程控制面板';
    plane.userData.noBatch = true;
    plane.renderOrder = 5;
    plane.castShadow = false;
    plane.receiveShadow = false;

    const m = new THREE.Matrix4().makeBasis(geo.right, geo.up, geo.normal);
    plane.quaternion.setFromRotationMatrix(m);
    plane.position.copy(geo.center).addScaledVector(geo.up, upOffset || 0).addScaledVector(geo.normal, LIFT);

    this.mesh = plane;
    this.scene.add(plane);
  }

  #draw(ctx) {
    const W = CW, H = CH;
    ctx.clearRect(0, 0, W, H);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2530');
    bg.addColorStop(0.5, '#141c26');
    bg.addColorStop(1, '#0e151d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#3b4a5a'; ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.strokeStyle = 'rgba(90,200,255,.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // 标题（左上）
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '600 22px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('智能上下料流程', 18, 30);

    // 状态灯 + 文字（右上）
    const st = this.state;
    const lamp = st === 'running' ? ['#aef6c0', '#16a34a', '运行中']
               : st === 'stopped' ? ['#ffd0d0', '#dc2626', '已急停']
               : st === 'done'    ? ['#bfe8ff', '#0ea5e9', '已完成']
               :                    ['#ffe9b8', '#d9a520', '待机'];
    ctx.save();
    const lx = W - 100, ly = 24, lr = 7;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr + 6);
    g.addColorStop(0, lamp[0]); g.addColorStop(1, lamp[1]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#d7e6f2';
    ctx.font = '500 17px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(lamp[2], lx + 13, ly + 6);
    ctx.restore();

    // 五个按钮
    this.#drawButton(ctx, BTN_START,   '启动', '#0e9f5a', '#0b7d47', '#aef6c0', st === 'running');
    this.#drawButton(ctx, BTN_STOP,    '急停', '#d23a3a', '#a82c2c', '#ffd0d0', false);
    this.#drawButton(ctx, BTN_RESET,   '复位', '#c99216', '#a8760f', '#ffe9b8', false);
    // 传送带启停（小按钮）
    this.#drawButton(ctx, BTN_BELT_ON,  '带启动', '#0e7490', '#0b5a72', '#9fe8f0', this.beltRunning, 15);
    this.#drawButton(ctx, BTN_BELT_OFF, '带停止', '#8a5a5a', '#6d4646', '#ffd0d0', !this.beltRunning, 15);

    // 工序进度条（底部）
    const px = 16, py = H - 14, pw = W - 32, ph = 7;
    ctx.fillStyle = '#1d2631';
    ctx.fillRect(px, py, pw, ph);
    const fw = pw * Math.max(0, Math.min(1, this.progress));
    const pg = ctx.createLinearGradient(px, 0, px + pw, 0);
    pg.addColorStop(0, '#22d3ee'); pg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = pg;
    ctx.fillRect(px, py, fw, ph);
    ctx.strokeStyle = 'rgba(120,140,160,.4)'; ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
  }

  #drawButton(ctx, r, label, c0, c1, ring, active, fontSize = 22) {
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    ctx.save();
    const grad = ctx.createLinearGradient(0, r.y0, 0, r.y1);
    grad.addColorStop(0, active ? c0 : '#2a3542');
    grad.addColorStop(1, active ? c1 : '#1d2631');
    ctx.fillStyle = grad;
    this.#roundRect(ctx, r.x0, r.y0, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = active ? ring : 'rgba(120,140,160,.5)';
    ctx.lineWidth = 2.5;
    this.#roundRect(ctx, r.x0, r.y0, w, h, 12);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = active ? '#ffffff' : '#8fa2b4';
    ctx.font = `700 ${fontSize}px "HarmonyOS Sans SC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 2);
    ctx.textBaseline = 'alphabetic';
  }

  #roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  hitButton(uv) {
    if (!uv) return null;
    const x = uv.x * CW, y = (1 - uv.y) * CH;
    if (this.#inRect(x, y, BTN_START))    return 'start';
    if (this.#inRect(x, y, BTN_STOP))     return 'stop';
    if (this.#inRect(x, y, BTN_RESET))    return 'reset';
    if (this.#inRect(x, y, BTN_BELT_ON))  return 'belt_on';
    if (this.#inRect(x, y, BTN_BELT_OFF)) return 'belt_off';
    return null;
  }
  #inRect(x, y, r) { return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; }

  setState(state, progress = this.progress) {
    this.state = state;
    this.progress = progress;
    this.#draw(this.ctx);
    this.texture.needsUpdate = true;
  }

  setBeltRunning(on) {
    if (this.beltRunning === on) return false;
    this.beltRunning = on;
    this.#draw(this.ctx);
    this.texture.needsUpdate = true;
    return true;
  }

  dispose() {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.scene.remove(this.mesh); }
    if (this.texture) this.texture.dispose();
  }
}
