/**
 * 导出：把 js/flowaction.js 里的 10 条分流程（SEGS1~SEGS10）全部落地成文件
 * ---------------------------------------------------------------------------
 * 用法：node tools/export_flows.js
 * 输出目录：C:\Users\MECHREVO\Desktop\数字孪生文件夹
 *
 * 数据源（全部现读源码，不写死）：
 *   js/flowaction.js  → const SEGSn = [...]  每段 { pose, dur, grip, tool, label }
 *                       const KFn = {...}    关键帧 j1/j2/j3/j5
 *   js/orders.js      → STAGE_STEPS          工序简称 / 全名 / 工位 / 标签
 *
 * 第 96 轮：SEGS9 / SEGS10 加入后，本脚本自动从 8 条扩到 10 条；
 * 另给 P9 / P10 补了一节「工艺参数与参考依据」（REFS，取自公开资料，见文末链接）。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = 'C:/Users/MECHREVO/Desktop/数字孪生文件夹';
const SRC_FLOW = path.join(ROOT, 'js/flowaction.js');
const SRC_ORD = path.join(ROOT, 'js/orders.js');

const flowSrc = fs.readFileSync(SRC_FLOW, 'utf8');
const ordSrc = fs.readFileSync(SRC_ORD, 'utf8');

/* ---------------- 1. 工序名（orders.js STAGE_STEPS） ---------------- */
const stageSteps = [];
{
  const body = ordSrc.match(/export const STAGE_STEPS\s*=\s*\[([\s\S]*?)\n\];/);
  if (!body) throw new Error('STAGE_STEPS 未找到');
  for (const m of body[1].matchAll(/\{([\s\S]*?)\n?\s*\}/g)) {
    const o = m[1];
    const g = k => { const r = o.match(new RegExp(k + "\\s*:\\s*'([^']*)'")); return r ? r[1] : ''; };
    const arr = k => {
      const r = o.match(new RegExp(k + '\\s*:\\s*\\[([^\\]]*)\\]'));
      return r ? r[1].split(',').map(s => s.trim().replace(/^'|'$/g, '')).filter(Boolean) : [];
    };
    stageSteps.push({ key: g('key'), short: g('short'), name: g('name'), stations: arr('stations'), tags: arr('tags') });
  }
}

/* ---------------- 2. 关键帧（KFn） ---------------- */
const keyframes = {};   // KF / KF2 / ... → { poseName: {j1,j2,j3,j5} }
{
  for (const m of flowSrc.matchAll(/const (KF\d?)\s*=\s*\{([\s\S]*?)\n\};/g)) {
    const table = {};
    for (const l of m[2].split('\n')) {
      const r = l.match(/^\s*([A-Za-z_$][\w$]*)\s*:\s*\{\s*j1:\s*(-?[\d.]+)\s*,\s*j2:\s*(-?[\d.]+)\s*,\s*j3:\s*(-?[\d.]+)\s*,\s*j5:\s*(-?[\d.]+)\s*\}/);
      if (r) table[r[1]] = { j1: +r[2], j2: +r[3], j3: +r[4], j5: +r[5] };
    }
    keyframes[m[1]] = table;
  }
}

/* ---------------- 3. 各条流程的段列表（按源码里 SEGS1…SEGSn 出现顺序） ---------------- */
const flows = [];
for (const m of flowSrc.matchAll(/const (SEGS(\d+))\s*=\s*\[([\s\S]*?)\n\];/g)) {
  const idx = +m[2];
  const body = m[3];
  const segs = [];
  for (const o of body.matchAll(/\{([^{}]*)\}/g)) {
    const t = o[1];
    const gv = k => { const r = t.match(new RegExp(k + "\\s*:\\s*([^,\\s]+)")); return r ? r[1] : null; };
    const gl = t.match(/label:\s*'([^']*)'/);
    const extra = {};
    for (const kv of t.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*(-?[\d.]+|'[^']*'|true|false)/g)) {
      if (!['pose', 'dur', 'grip', 'tool', 'label'].includes(kv[1])) extra[kv[1]] = kv[2].replace(/^'|'$/g, '');
    }
    segs.push({
      pose: gv('pose'), dur: parseFloat(gv('dur')),
      grip: gv('grip'), tool: gv('tool'),
      label: gl ? gl[1] : '', extra,
    });
  }
  // 段前的注释块 → 设计说明
  const before = flowSrc.slice(0, m.index);
  const cEnd = before.lastIndexOf('*/');
  const cStart = before.lastIndexOf('/*', cEnd);
  let note = '';
  if (cStart >= 0 && cEnd > cStart) {
    note = before.slice(cStart + 2, cEnd).split('\n')
      .map(l => l.replace(/^\s*\*\s?/, '').replace(/\s+$/, ''))
      .join('\n').trim();
  }
  /* 流程九 / 流程十 的说明被拆成了好几段注释（几何实测一块、段划分一块），中间还夹着
   * const S9 / const CHUTE10 这些常量表 —— 只取「紧邻数组的那一块」会把关键尺寸丢掉。
   * 所以这两条改成把上一个 SEGS 结束之后的所有注释块全部收进来（其它流程保持原样，
   * 免得动到已经核对过的 01~08 文档）。 */
  if (idx >= 9) {
    const prevAt = flowSrc.lastIndexOf('const SEGS', m.index - 1);
    if (prevAt >= 0) {
      const prevBodyEnd = flowSrc.indexOf('];', prevAt);
      if (prevBodyEnd >= 0 && prevBodyEnd < m.index) {
        const region = flowSrc.slice(prevBodyEnd + 2, m.index);
        const blocks = [...region.matchAll(/\/\*([\s\S]*?)\*\//g)].map(b => b[1]
          .split('\n').map(l => l.replace(/^\s*\*\s?/, '').replace(/\s+$/, '')).join('\n').trim()
        ).filter(Boolean);
        if (blocks.length) note = blocks.join('\n\n');
      }
    }
  }
  let acc = 0;
  for (const s of segs) { s.t0 = +acc.toFixed(3); acc += s.dur; s.t1 = +acc.toFixed(3); }
  const step = stageSteps[idx - 1] || { key: 'P' + idx, short: '', name: '', stations: [], tags: [] };
  flows.push({ idx, key: step.key, short: step.short, name: step.name, stations: step.stations, tags: step.tags, note, segs, total: +acc.toFixed(3) });
}
flows.sort((a, b) => a.idx - b.idx);

const grand = +flows.reduce((s, f) => s + f.total, 0).toFixed(3);
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const N = flows.length;
const LAST = CN[N - 1];                       // 末条流程的中文序号（十）
const nSegs = flows.reduce((s, f) => s + f.segs.length, 0);

/* ---------------- 4. 工具函数 ---------------- */
// 命名常量（GRIP_HEAT = 0.172 之类）→ 数值，夹持列直接显示爪口开度
const consts = {};
for (const m of flowSrc.matchAll(/^const ([A-Z][A-Z0-9_]+)\s*=\s*(-?[\d.]+)\s*;/gm)) consts[m[1]] = +m[2];
const val = v => (v === null ? null : (consts[v] !== undefined ? consts[v] : (isNaN(+v) ? v : +v)));

// 夹持列：tool=1 夹爪件已挂 / grip 有值 → 爪口开度
function holdText(s) {
  const out = [];
  if (s.tool !== null) out.push(+s.tool ? '挂夹爪' : '夹爪归位');
  if (s.grip !== null) {
    const g = val(s.grip);
    if (typeof g === 'number') out.push(g === 0 ? '松开' : g === 1 ? '夹紧' : `夹紧 ${g}`);
    else out.push(String(g));
  }
  for (const [k, v] of Object.entries(s.extra)) out.push(`${k}=${v}`);
  return out.join(' ') || '—';
}

/* 有几种流程六轴臂整场不动（全段 rest）、爪口也不参与夹持（流程九 / 十）：
 * 这时「夹持状态」列全是「松开」，读起来像是一直在松爪，反而误导 —— 记作「—」并加脚注。
 * 注意别把「用吸盘、不用爪口」的流程（五 / 七）也算进来：它们臂在动，只是夹持列本来就是 —。 */
for (const f of flows) {
  f.armIdle = f.segs.every(s => s.pose === 'KF.rest')
    && f.segs.every(s => (s.tool === null || +s.tool === 0) && (s.grip === null || val(s.grip) === 0));
}

const pad = (n, w) => String(n).padStart(w, ' ');
const fx = n => n.toFixed(3);
const d1 = n => Number(n).toFixed(1);
const baseName = f => `${String(f.idx).padStart(2, '0')}_流程${CN[f.idx - 1]}_${f.short}`;

/* ---------------- 4b. 工艺参数与参考依据（只给 P9 / P10，取自公开资料） ----------------
 * 这两条是第 91~95 轮新加的后段线（传送带二 + 下料机械手 + 气缸推料 + 成品桥斜槽），
 * 参数不是拍脑袋定的，逐条对过公开资料；写进文档便于现场核对与后续改造。
 */
const REFS = {
  9: {
    notes: [
      ['带速 0.24 m/s', '轻型装配线的常规带速区间是 0.1~0.5 m/s；欧盟机械指令 2006/42/EC 要求人员可接触段的带速不超过 0.75 m/s。0.24 m/s 既在常规区间内、又低于安全上限，盒子（约 1.4 kg）不会因惯性翻倒。'],
      ['停位靠碰撞块、不靠传感器刹车', '带面打滑刹车的重复定位精度通常是 ±0.5 mm 级；本工位改成「机械挡块 + 带面持续打滑」定位，盒前沿直接顶在横挡内壁上（z 1.5685），重复性由挡块面决定，实测盒心稳定在 z 1.5135。'],
      ['顶死后必须立即停带', '盒子顶住挡块而带面继续走，等于让带面在盒底持续摩擦打滑 —— 时间一长盒底会磨白、盒体会被挤出鼓包，所以段 3 只有 0.6 s 就停带。'],
      ['漏斗形槽自动归中', '碰撞块俯视是漏斗形：两侧立边从 z 1.396 起向内收，z 1.500 以后槽宽固定 120 mm（x 0.856~0.976）。110 宽的盒子进槽后被立边自动归中到 x 0.916 —— 横向定位不依赖传送带，这是这个工位能免视觉的原因。'],
      ['伸缩气缸用「三位置」定行程', '气缸选型的通行做法是先定三个位置：完全缩回、首次接触工件、工件最终位置，再反推行程。这里对应 −50（缩回，爪底 2.1619，转臂不扫盒）/ 0（伸出到位，爪底 2.0426 = 夹取高度）/ −1.68（抬高 4.0 mm，盒底 2.0128 压实在传送带二黑胶带面上）。'],
      ['爪口 114.6 → 108.0 的过盈夹持', '盒宽 110、盖宽 108.6。爪口张开 114.6 时能套住盒体，收拢到 108.0 时两侧各压进 1 mm —— 柔性夹持靠这点过盈量产生摩擦力，压太多会把盒壁夹变形、压太少提盒时会滑。'],
    ],
    refs: [
      ['传送带速率常见范围与安全限制（ISO 5285 / CEMA / 2006/42/EC 口径）', 'https://b2bwiki.baidu.com/article/d1vkqgpftjst2bqdmkmg'],
      ['装配流水线输送线：带速 0.5~2 m/s、传感器停位 ±0.5 mm', 'https://b2bwiki.baidu.com/encyclopedic/assembly-line-conveyor'],
      ['输送机推杆/挡块的气缸选型：三位置定行程、行程余量', 'https://www.blpneumatic.com/zh-CN/news/pneumatic-cylinder-conveyor-stops-gates-pushers'],
    ],
  },
  10: {
    notes: [
      ['带速 0.16 m/s（比 P9 更慢）', '这一站要停在摄像头正下方取一帧静止图像。带速越低，刹车滑移越小，盒子在识别框里越稳；0.16 m/s 仍在轻型装配线 0.1~0.5 m/s 的常规区间内。'],
      ['摄像头净空 236 mm', '镜头底面 2.4092、盒连盖顶面 2.1726，净空 236 mm —— 大于常用 2/3" 工业镜头的最近工作距离，识别框 117 mm 见方正好把 110 的盒宽框住且不切边。'],
      ['气缸推行程按「1.5 倍工件长度」校核', '公开选型经验：推料行程应大于工件长度的 1.5 倍，保证工件完全脱离原通道。盒长 110，本工位推行程 279.4 mm ≈ 2.5 倍，留足了余量；另预留 16.4 mm 空行程（推板前缘 2.1056 → 盒近侧面 2.1220），避免推板一停就顶着盒背。'],
      ['宽推板要防偏载', '推板 120 × 110 明显宽于气缸杆径，载重点偏离杆轴会产生倾覆力矩。标准做法是让直线导轨/导向杆承担侧向力、气缸只出推力；本孪生按「单杆 + 推板」建模，实机建议补一副导向。'],
      ['成品桥 1 的 10° 斜槽', '塑料周转箱的重力滑道经验倾角是 4°~6°（20~50 kg 档），长滑道还要「前段陡、末端缓」，末端必须配挡块与缓冲。本槽水平行程只有约 0.42 m、又是钢制短槽，取 10° 让盒子在 0.31 m 内可靠下滑；末端靠 33 mm 的封口台阶（槽底 2.7550 起翘到 1.9557）挡停，落点离挡边留 0.3 mm，靠撞后 2.2 mm 回弹消能。若实机出现撞挡回弹或盒体前倾，可把坡度降到 6°~8° 并加阻尼挡块。'],
      ['推到位即抽回', '盒子越过带边（盒心 z 2.27）就开始下坠进槽，推板继续跟会压住盒背、把盒子按在槽口。所以段 9 一到「推板前缘 = 盒近侧面 2.3850」就抽回，剩下的交给重力。'],
      ['成品桥 1 槽底实测高度表', '每 5 mm 一道射线实测（x −0.404 中线）：z 2.2727~2.3400 平段 1.9949（比带面低 41 mm）→ z 2.3400~2.7550 直斜段，坡度 −0.1757（10.0°），到挡边根部 1.9222 → z 2.7550 起 33 mm 封口台阶（2.760 处 1.9417、2.770 处 1.9557）。盒心高度与倾角都按这张表算，不是拍一个固定角度。'],
    ],
    refs: [
      ['重力式滚筒下滑道：倾角 5~15°、末端缓冲挡块', 'http://m.jixie100.net/sssb/ssj/8248841.html'],
      ['流利式货架坡度选型：塑料周转箱 4°~6°，长滑道前陡后缓', 'https://www.jthuojia.com/nd.jsp?id=62'],
      ['直振送料与分料气缸：行程 ≥ 1.5 倍工件长、缓冲调节', 'https://b2bwiki.baidu.com/en/article/aw_d37e5f3a90a7a3e6a7acbb6f85a82f39'],
      ['气缸推板侧向载荷与导向结构', 'https://www.yensz.com/3962.html'],
    ],
  },
};

// 这一条流程用到哪些关键帧（按首次出现顺序，去重）
function usedPoses(f) {
  const seen = new Map();
  for (const s of f.segs) {
    const [kb, pn] = String(s.pose).split('.');
    if (!pn) continue;
    const v = (keyframes[kb] || {})[pn];
    if (!seen.has(s.pose)) seen.set(s.pose, { kb, pn, v });
  }
  return [...seen.entries()].map(([k, o]) => ({ pose: k, ...o }));
}

/* ---------------- 5. 单条流程 Markdown ---------------- */
function flowMd(f) {
  const L = [];
  L.push(`# 流程${CN[f.idx - 1]} · ${f.short}`);
  L.push('');
  L.push(`> ${f.name}`);
  L.push('');
  L.push('| 项目 | 内容 |');
  L.push('| --- | --- |');
  L.push(`| 工序编号 | ${f.key} |`);
  L.push(`| 流程序号 | 第 ${f.idx} 条 / 共 ${N} 条（流程一 ~ 流程${LAST}） |`);
  L.push(`| 段数 | ${f.segs.length} 段 |`);
  L.push(`| 本流程时长 | ${fx(f.total)} s |`);
  L.push(`| ${LAST}条合计 | ${fx(grand)} s |`);
  L.push(`| 涉及工位 | ${f.stations.join(' → ') || '—'} |`);
  L.push(`| 场景标签 | ${f.tags.join(' / ') || '—'} |`);
  L.push('');

  L.push('## 动作时序');
  L.push('');
  L.push('| # | 动作 | 关键帧 | 时长 (s) | 起始 (s) | 结束 (s) | 夹持状态 |');
  L.push('| ---: | --- | --- | ---: | ---: | ---: | --- |');
  f.segs.forEach((s, i) => {
    L.push(`| ${i + 1} | ${s.label.replace(/\|/g, '\\|')} | \`${s.pose}\` | ${d1(s.dur)} | ${fx(s.t0)} | ${fx(s.t1)} | ${f.armIdle ? '—' : holdText(s)} |`);
  });
  L.push('');
  if (f.armIdle) {
    L.push('> 本流程六轴臂全程停在 `KF.rest`、爪口不参与夹持，动作都发生在外围部件上（传送带 / 摄像头 / 气缸 / 下料机械手），故「夹持状态」列记作 —。');
    L.push('');
  }

  L.push('## 动作串（连贯读法）');
  L.push('');
  L.push(f.segs.map(s => s.label).join(' → '));
  L.push('');

  const ups = usedPoses(f);
  if (ups.length) {
    L.push('## 关键帧关节角');
    L.push('');
    L.push('> 单位 rad。J4（腕部回转）/ J6（法兰回转）在动画中恒定 0，故不列。');
    L.push('');
    L.push('| 姿态 | J1 基座 | J2 大臂 | J3 小臂 | J5 腕部俯仰 |');
    L.push('| --- | ---: | ---: | ---: | ---: |');
    for (const u of ups) {
      if (!u.v) { L.push(`| \`${u.pose}\` | — | — | — | — |`); continue; }
      L.push(`| \`${u.pose}\` | ${u.v.j1} | ${u.v.j2} | ${u.v.j3} | ${u.v.j5} |`);
    }
    L.push('');
  }

  if (f.note) {
    L.push('## 设计说明（源码注释原文）');
    L.push('');
    L.push('```text');
    L.push(f.note);
    L.push('```');
    L.push('');
  }

  const ref = REFS[f.idx];
  if (ref) {
    L.push('## 工艺参数与参考依据');
    L.push('');
    for (const [k, v] of ref.notes) {
      L.push(`- **${k}** —— ${v}`);
    }
    L.push('');
    if (ref.refs && ref.refs.length) {
      L.push('参考来源：');
      L.push('');
      ref.refs.forEach(([t, u], i) => L.push(`${i + 1}. ${t}　<${u}>`));
      L.push('');
    }
  }

  L.push('---');
  L.push('');
  L.push(`源文件：\`js/flowaction.js\` → \`const SEGS${f.idx}\`（共 ${f.segs.length} 段，合计 ${fx(f.total)} s）`);
  L.push('');
  return L.join('\n');
}

/* ---------------- 6. 总览 Markdown ---------------- */
function overviewMd() {
  const L = [];
  L.push('# 数字孪生 · 分流程总览');
  L.push('');
  L.push('芯片实验工作台数字孪生平台，一次「启动」= 流程一 → 流程' + LAST + ' ' + LAST + '段连贯执行（上一段跑完直接接下一段，动画等最后一段跑完才结束）。');
  L.push('');
  L.push(`- 流程条数：**${N}**`);
  L.push(`- 段数合计：**${nSegs}**`);
  L.push(`- 时长合计：**${fx(grand)} s**（${Math.floor(grand / 60)} 分 ${(grand % 60).toFixed(1)} 秒）`);
  L.push('');
  L.push('## 一览');
  L.push('');
  L.push('| # | 工序 | 流程 | 内容 | 段数 | 时长 (s) | 占比 |');
  L.push('| ---: | --- | --- | --- | ---: | ---: | ---: |');
  for (const f of flows) {
    L.push(`| ${f.idx} | ${f.key} | 流程${CN[f.idx - 1]} · ${f.short} | ${f.name} | ${f.segs.length} | ${fx(f.total)} | ${(f.total / grand * 100).toFixed(1)}% |`);
  }
  L.push('');
  L.push('## 时间轴');
  L.push('');
  let acc = 0;
  L.push('| 流程 | 起点 (s) | 终点 (s) |');
  L.push('| --- | ---: | ---: |');
  for (const f of flows) { L.push(`| 流程${CN[f.idx - 1]} · ${f.short} | ${fx(acc)} | ${fx(acc + f.total)} |`); acc += f.total; }
  L.push('');
  L.push('## 长时间段（≥ 5 s，基本都是工艺等待）');
  L.push('');
  L.push('| 流程 | # | 动作 | 时长 (s) |');
  L.push('| --- | ---: | --- | ---: |');
  for (const f of flows) {
    f.segs.forEach((s, i) => { if (s.dur >= 5) L.push(`| 流程${CN[f.idx - 1]} | ${i + 1} | ${s.label} | ${s.dur} |`); });
  }
  L.push('');
  const firstMd = baseName(flows[0]) + '.md';
  const lastMd = baseName(flows[N - 1]) + '.md';
  L.push(`明细见同目录 \`${firstMd}\` ~ \`${lastMd}\`，结构化数据见 \`flow_data.json\`。`);
  L.push('');
  return L.join('\n');
}

/* ---------------- 7. 一页 HTML（可打印） ---------------- */
function overviewHtml() {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const secs = flows.map(f => {
    const rows = f.segs.map((s, i) =>
      `<tr><td class="n">${i + 1}</td><td>${esc(s.label)}</td><td class="mono">${esc(s.pose)}</td>`
      + `<td class="n">${d1(s.dur)}</td><td class="n">${fx(s.t0)}</td><td class="tiny">${f.armIdle ? '—' : esc(holdText(s))}</td></tr>`).join('');
    return `<section>
  <h2><span class="badge">${f.key}</span> 流程${CN[f.idx - 1]} · ${esc(f.short)}
    <small>${f.segs.length} 段 / ${fx(f.total)} s / ${(f.total / grand * 100).toFixed(1)}%</small></h2>
  <p class="sub">${esc(f.name)}　<span class="tags">${f.stations.map(esc).join(' → ')}</span></p>
  <table><thead><tr><th>#</th><th>动作</th><th>关键帧</th><th>时长 s</th><th>起始 s</th><th>夹持</th></tr></thead>
  <tbody>${rows}</tbody></table>
</section>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>数字孪生 · 分流程总览</title>
<style>
  :root{--ink:#0f172a;--mid:#475569;--line:#dbe3ee;--bg:#f6f8fb;--acc:#0e7490;}
  *{box-sizing:border-box}
  body{margin:0;padding:40px 32px 72px;background:var(--bg);color:var(--ink);
       font:14px/1.7 "Microsoft YaHei","PingFang SC","Segoe UI",system-ui,sans-serif}
  .wrap{max-width:1000px;margin:0 auto}
  h1{font-size:26px;margin:0 0 6px;letter-spacing:.5px}
  .lead{color:var(--mid);margin:0 0 22px;font-size:13.5px}
  .kpi{display:flex;gap:14px;flex-wrap:wrap;margin:0 0 30px}
  .kpi div{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 18px;min-width:130px}
  .kpi b{display:block;font-size:22px;color:var(--acc);line-height:1.25}
  .kpi span{font-size:12px;color:var(--mid)}
  section{background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px 22px 8px;margin:0 0 18px}
  h2{font-size:17px;margin:0 0 2px;display:flex;align-items:center;gap:8px}
  h2 small{font-weight:400;color:var(--mid);font-size:12px;margin-left:auto}
  .badge{background:var(--acc);color:#fff;border-radius:6px;font-size:12px;padding:2px 8px;letter-spacing:.5px}
  .sub{margin:0 0 12px;color:var(--mid);font-size:12.5px}
  .tags{color:#0e7490}
  table{width:100%;border-collapse:collapse;font-size:12.5px}
  th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
  th{background:#f0f4f9;font-weight:600;color:var(--mid);font-size:12px}
  td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  td.mono{font-family:Consolas,Menlo,monospace;font-size:11.5px;color:#334155}
  td.tiny{font-family:Consolas,Menlo,monospace;font-size:11px;color:#94a3b8}
  tr:last-child td{border-bottom:none}
  footer{margin-top:26px;color:#94a3b8;font-size:12px;text-align:center}
  @media print{body{background:#fff;padding:0}.kpi div,section{break-inside:avoid}}
</style></head><body><div class="wrap">
<h1>数字孪生 · 分流程总览</h1>
<p class="lead">芯片实验工作台数字孪生平台　·　一次「启动」= 流程一 → 流程${LAST} 共 ${N} 条分流程、${nSegs} 段动作，连贯执行不中断</p>
<div class="kpi">
  <div><b>${N}</b><span>分流程</span></div>
  <div><b>${nSegs}</b><span>动作段</span></div>
  <div><b>${fx(grand)} s</b><span>总时长（${(grand / 60).toFixed(1)} 分）</span></div>
</div>
${secs}
<footer>数据由 js/flowaction.js 的 SEGS1~SEGS${N} 与 js/orders.js 的 STAGE_STEPS 直接导出</footer>
</div></body></html>`;
}

/* ---------------- 8. README ---------------- */
function readmeMd() {
  const L = [];
  L.push('# 数字孪生 · 分流程文件包');
  L.push('');
  L.push(`导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`);
  L.push('');
  L.push(`本目录是「芯片实验工作台数字孪生平台」里 ${N} 条分流程的完整存档。`);
  L.push('');
  L.push('## 目录');
  L.push('');
  L.push('| 文件 | 内容 |');
  L.push('| --- | --- |');
  L.push(`| \`00_流程总览.md\` | ${LAST}条流程一览表、时间轴、长时段清单 |`);
  L.push('| `流程总览.html` | 同上，网页版（浏览器打开，可直接打印成 PDF） |');
  for (const f of flows) L.push(`| \`${baseName(f)}.md\` | 流程${CN[f.idx - 1]} · ${f.short}（${f.segs.length} 段 / ${fx(f.total)} s）逐段动作表 + 关键帧关节角 |`);
  L.push('| `flow_data.json` | 全部数据（段、时长、时刻、关键帧），可供程序再读取 |');
  L.push('');
  L.push('## 怎么用');
  L.push('');
  L.push('1. 想快速看全貌 → 双击 `流程总览.html`；');
  L.push('2. 想逐段核对某一条流程 → 打开对应的 `0N_流程X_XX.md`；');
  L.push('3. 想接进别的程序 / 重新生成 → 读 `flow_data.json`。');
  L.push('');
  L.push('## 说明');
  L.push('');
  L.push('- 每个「段」= 机械臂从上一个关键帧姿态运动到本段关键帧姿态一次，`时长` 是该段动画秒数；');
  L.push('- `起始 / 结束` 是相对**本条流程开头**的累计秒数；');
  L.push('- `关键帧` 列是源码里的姿态名（`KF.xxx` / `KF6.xxx` 等），关节角表在每份文件下方；');
  L.push('- `夹持` 列：`挂夹爪` = 夹爪件已吸到法兰上、`夹爪归位` = 已放回；`夹紧 0.172` = 手指夹紧（0.172 是源码里的爪口参数）、`松开` = 松开；');
  L.push('- `09 / 10` 两份另带「工艺参数与参考依据」一节：把带速、停位方式、气缸行程、斜槽坡度这些参数对着公开资料核了一遍，文末附来源链接；');
  L.push(`- ${LAST}条流程首尾相接，总时长 ` + fx(grand) + ' s，与界面「生产进度」里的节拍一致。');
  L.push('');
  return L.join('\n');
}

/* ---------------- 9. 落盘 ---------------- */
fs.mkdirSync(OUT, { recursive: true });
const written = [];
const w = (name, text) => { const p = path.join(OUT, name); fs.writeFileSync(p, text, 'utf8'); written.push(name); };

w('README.md', readmeMd());
w('00_流程总览.md', overviewMd());
w('流程总览.html', overviewHtml());
for (const f of flows) w(baseName(f) + '.md', flowMd(f));

w('flow_data.json', JSON.stringify({
  generatedAt: new Date().toISOString(),
  source: [`js/flowaction.js (SEGS1~SEGS${N}, KF*)`, 'js/orders.js (STAGE_STEPS)'],
  totalDuration: grand,
  totalSegs: nSegs,
  flows: flows.map(f => ({
    index: f.idx, stageName: `流程${CN[f.idx - 1]}`, key: f.key, short: f.short, title: f.name,
    stations: f.stations, tags: f.tags, segCount: f.segs.length, duration: f.total,
    segs: f.segs.map((s, i) => ({
      i: i + 1, label: s.label, pose: s.pose, dur: s.dur, t0: s.t0, t1: s.t1,
      grip: s.grip === null ? null : val(s.grip), tool: s.tool === null ? null : +s.tool,
      ...(Object.keys(s.extra).length ? { extra: s.extra } : {}),
      keyframe: (keyframes[String(s.pose).split('.')[0]] || {})[String(s.pose).split('.')[1]] || null,
    })),
  })),
  keyframes,
}, null, 2), 'utf8');

/* ---------------- 10. 自检 ---------------- */
console.log('输出目录：' + OUT);
for (const n of written) console.log('  ✓ ' + n + '   ' + (fs.statSync(path.join(OUT, n)).size / 1024).toFixed(1) + ' KB');
console.log('');
console.log('流程 | 工序 | 段数 | 时长 s');
for (const f of flows) console.log(`  流程${CN[f.idx - 1]} ${f.key} ${f.short.padEnd(4)} ${pad(f.segs.length, 3)} 段  ${fx(f.total)}`);
console.log(`  合计 ${pad(flows.reduce((s, f) => s + f.segs.length, 0), 3)} 段  ${fx(grand)} s`);
