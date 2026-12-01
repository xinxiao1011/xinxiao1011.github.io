/**
 * Telemetry —— 模拟遥测数据源
 * 结构上预留了 connect(真实数据源) 的接入点：
 * 后续把 tick() 的数据替换为 MQTT / WebSocket 推送即可，UI 层无需改动。
 */

// ABB IRB 1200-5/0.9 六轴：A1 ±170°、A2 +130/-100°、A3 +70/-200°、A4 ±270°、A5 ±130°、A6 ±360°
// real:true 表示该轴在孪生模型里已建骨架、角度取自真实动画；false 表示模型未拆分该轴
export const JOINTS = [
  { key: 'J1', name: '基座回转', limit: 170, real: true },
  { key: 'J2', name: '大臂俯仰', limit: 130, real: true },
  { key: 'J3', name: '小臂俯仰', limit: 200, real: true },
  { key: 'J4', name: '腕部回转', limit: 270, real: true },
  { key: 'J5', name: '腕部俯仰', limit: 130, real: true },
  { key: 'J6', name: '法兰回转', limit: 360, real: true }
];

export const SENSORS = [
  { icon: '🌡', name: '主控电机温度', unit: '°C', base: 42, swing: 12, warn: 60, crit: 75, start: 30 },
  { icon: '🌡', name: '末端执行器温度', unit: '°C', base: 35, swing: 8, warn: 55, crit: 70, start: 25 },
  { icon: '📳', name: '末端振动速度', unit: 'mm/s', base: 1.2, swing: 0.9, warn: 2.8, crit: 4.5, start: 0 },
  { icon: '⚡', name: '驱动电流', unit: 'A', base: 3.4, swing: 1.5, warn: 6.5, crit: 9, start: 0 },
  { icon: '💨', name: '洁净室粒子数', unit: '个/L', base: 20, swing: 22, warn: 150, crit: 300, start: 0 },
  { icon: '🔊', name: '环境噪声', unit: 'dB', base: 52, swing: 6, warn: 70, crit: 85, start: 30 }
];

const INFO_EVENTS = [
  '机械臂完成一段实验动作序列，进入待机',
  '视觉检测模块完成一次芯片定位校验',
  '工作台气动夹具完成一次开合循环',
  '孪生模型与 PLC 时序同步完成',
  '末端执行器回到安全原点'
];

export class Telemetry {
  constructor(refs) {
    this.refs = refs;          // DOM 引用集合
    this.tick = 0;
    this.cycle = 0;
    this.alarmCount = 0;
    this.vibHistory = [];
    this.timer = null;
    this.onAlarm = null;
  }

  /* 构建关节 / 传感器 DOM 骨架 */
  mount() {
    const { jointGrid, sensorList } = this.refs;
    jointGrid.innerHTML = JOINTS.map(j => `
      <div class="joint">
        <div class="jn">${j.key} ${j.name}</div>
        <div class="jv" id="joint-${j.key}">0.0°</div>
      </div>`).join('');

    sensorList.innerHTML = SENSORS.map((s, i) => `
      <div class="sensor">
        <div class="ico">${s.icon}</div>
        <div class="body">
          <div class="line"><span class="name">${s.name}</span><span class="val" id="sv-${i}">-</span></div>
          <div class="meter"><i id="sb-${i}"></i></div>
        </div>
      </div>`).join('');
  }

  start() {
    this.mount();
    this.log('info', '数字孪生平台初始化完成，模型同步成功');
    this.log('info', '机械臂 IRB1200 上线，遥测通道已建立');
    this.timer = setInterval(() => this.#step(), 1000);
  }

  stop() { clearInterval(this.timer); }

  #step() {
    this.tick++;
    const t = this.tick;

    /* 关节：优先采用孪生模型真实姿态，无真实值时才用模拟曲线 */
    JOINTS.forEach((j, i) => {
      const el = document.getElementById('joint-' + j.key);
      if (!j.real) {                       // 模型未拆分该轴，不显示模拟值
        if (el) el.textContent = '0.0°';
        j.angle = 0;
        return;
      }
      if (this.realJoints && typeof this.realJoints[j.key] === 'number') {
        const v = this.realJoints[j.key];
        if (el) el.textContent = v.toFixed(1) + '°';
        j.angle = v;
        return;
      }
      const angle = (Math.sin(t * 0.075 + i * 1.25) * 0.5 + 0.5) * j.limit * 0.62 + j.limit * 0.08;
      if (el) el.textContent = angle.toFixed(1) + '°';
      j.angle = angle;
    });

    /* 传感器 */
    SENSORS.forEach((s, i) => {
      const v = s.base
        + Math.sin(t * 0.1 + i * 2.1) * s.swing * 0.45
        + (Math.random() - 0.5) * s.swing * 0.16;
      const value = Math.max(v, s.start);
      s.value = value;
      const el = document.getElementById('sv-' + i);
      const bar = document.getElementById('sb-' + i);
      if (!el) return;
      const level = value >= s.crit ? 'crit' : value >= s.warn ? 'warn' : '';
      el.textContent = value.toFixed(1) + ' ' + s.unit;
      el.className = 'val ' + (level || 'ok');
      bar.style.width = Math.min(value / (s.crit * 1.12), 1) * 100 + '%';
      bar.className = level;
    });

    if (t % 18 === 0) {
      this.cycle++;
      this.refs.kpiCycle.textContent = this.cycle;
    }
    this.refs.kpiOee.textContent = (99.2 + Math.sin(t * 0.05) * 0.6).toFixed(1) + '%';

    /* 随机事件 */
    if (t % 40 === 0 && Math.random() < 0.6) {
      const r = Math.random();
      if (r < 0.6) this.log('info', INFO_EVENTS[Math.floor(Math.random() * INFO_EVENTS.length)]);
      else if (r < 0.88) this.log('warn', '末端振动速度轻微偏高，建议观察趋势');
      else this.log('warn', '主控电机温度上升偏快，请关注散热状态');
    }

    /* 振动趋势 */
    this.vibHistory.push(Math.max(SENSORS[2].value, 0.15));
    if (this.vibHistory.length > 64) this.vibHistory.shift();
    this.drawChart();
  }

  log(level, message) {
    const { logEl } = this.refs;
    const time = new Date().toTimeString().slice(0, 8);
    const row = document.createElement('div');
    row.className = 'log-row';
    row.innerHTML = `<span class="lv ${level}">${level === 'err' ? '报警' : level === 'warn' ? '预警' : '信息'}</span>
      <span class="time">${time}</span><span class="msg">${message}</span>`;
    logEl.prepend(row);
    while (logEl.children.length > 40) logEl.lastChild.remove();
    if (level !== 'info') {
      this.alarmCount++;
      this.refs.kpiAlarm.textContent = this.alarmCount;
    }
  }

  drawChart() {
    const cv = this.refs.chart;
    if (!cv) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== w * 2) { cv.width = w * 2; cv.height = h * 2; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56,189,248,.08)';
    ctx.lineWidth = 1;
    for (let y = 4; y < h; y += 13) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const data = this.vibHistory;
    if (data.length < 2) return;

    const max = 4.5;
    const pt = i => [
      (i / (data.length - 1)) * w,
      h - Math.min(data[i] / max, 1) * (h - 6) - 3
    ];
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(34,211,238,.32)');
    grad.addColorStop(1, 'rgba(34,211,238,0)');

    ctx.beginPath();
    data.forEach((_, i) => { const [x, y] = pt(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    // 最近点
    const [lx, ly] = pt(data.length - 1);
    ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#22d3ee'; ctx.fill();
  }
}
