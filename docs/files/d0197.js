#!/usr/bin/env node
/*
 * 把「昨天（2026-11-30）这一轮会话里做完的任务」补录进《任务日志》包
 * ------------------------------------------------------------------
 * 为什么要单独一个脚本：tools/export_tasklog.js 是全量重建（源码目录换了会重新编号，
 * 会动到已经交付的第 1~86 轮），这里只做**增量追加**，已有文件一概不碰。
 *
 * 数据源：本会话（WorkBuddy/2026-11-30-16-44-36）的逐日记忆 2026-11-30.md
 * 产出：
 *   rounds/第NNN轮_标题.md   每轮一份（格式与第 86 轮导出的完全一致）
 *   tasklog.json            追加 round 对象（count 同步）
 *   00_任务日志总览.md        追加表格行 + 补录说明
 *   任务日志.html            顶部插一条补录横幅（不重排已有 86 张卡片）
 *
 * 用法：node tools/import_yesterday_tasks.js [--dry]
 */
const fs = require('fs');
const path = require('path');

const MEM = 'C:/Users/MECHREVO/WorkBuddy/2026-11-30-16-44-36/.workbuddy/memory/2026-11-30.md';
const SRC_LABEL = '记忆日志 2026-11-30.md';
const DATE = '2026-11-30';
const OUT = 'C:/Users/MECHREVO/Desktop/数字孪生文件夹/任务日志';
const DRY = process.argv.includes('--dry');

/* 记忆里两处轮次号与后续记录撞号（当时按「当天第几件事」随手写的），
 * 按脚本名 / 代码注释里的轮次校正：加热台面板 → 170，盒盖落位 → 171 */
const RENUMBER = { '加热台正面黑色控制面板': 170, '流程七「盒盖没盖严」的根因与修正': 171 };

/* ---------- 1. 拆节 ---------- */
function sections(text) {
  const out = [];
  let cur = null;
  for (const ln of text.replace(/\r\n/g, '\n').split('\n')) {
    if (/^##\s+/.test(ln)) { if (cur) out.push(cur); cur = { heading: ln.replace(/^##\s+/, '').trim(), body: [] }; }
    else if (cur) cur.body.push(ln);
  }
  if (cur) out.push(cur);
  return out.map(s => ({ heading: s.heading, body: s.body.join('\n').replace(/^\n+|\n+$/g, '') }));
}

/* ---------- 2. 认轮次 / 标题 ---------- */
function parse(heading) {
  const h = heading.replace(/^\d+\.\s*/, '');
  const m = h.match(/第\s*(\d{1,3})\s*(?:[~～/／、]\s*(\d{1,3}))?\s*轮/);
  if (!m) return null;
  let title = h.replace(/^数字孪生\s*[·:：]\s*/, '');
  title = title.replace(/[（(]\s*第\s*\d+\s*(?:[~～/／、]\s*\d+)?\s*轮\s*[）)]/g, '');
  title = title.replace(/^第\s*\d+\s*轮\s*[·:：、]?\s*/, '');
  title = title.replace(/^[·:：\s]+|[·:：\s]+$/g, '').trim();
  return { n: Number(m[1]), title: title || h };
}

/* ---------- 3. 收集 ---------- */
const parsed = [];
for (const s of sections(fs.readFileSync(MEM, 'utf8'))) {
  const p = parse(s.heading);
  if (!p || !s.body.trim()) { console.log('跳过（无轮次号）：' + s.heading); continue; }
  for (const [k, v] of Object.entries(RENUMBER)) if (p.title.includes(k) && p.n !== v) { console.log(`轮次校正 ${p.n} → ${v}：${p.title}`); p.n = v; }
  parsed.push({ ...p, body: s.body });
}
parsed.sort((a, b) => a.n - b.n);

/* ---------- 4. 落盘 ---------- */
const json = JSON.parse(fs.readFileSync(path.join(OUT, 'tasklog.json'), 'utf8'));
const have = new Set(json.rounds.map(r => r.round));
const pad = n => String(n).padStart(3, '0');
const safe = s => s.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 60);

const added = [];
for (const r of parsed) {
  if (have.has(r.n)) { console.log(`已有第 ${r.n} 轮，跳过`); continue; }
  const file = `第${pad(r.n)}轮_${safe(r.title)}.md`;
  const L = [
    `# 第 ${r.n} 轮 · ${r.title}`, '',
    '| 项目 | 内容 |', '|---|---|',
    `| 轮次 | 第 ${r.n} 轮 |`,
    `| 日期 | ${DATE} |`,
    '| 状态 | 已完成 |',
    `| 记录来源 | ${SRC_LABEL} |`, '',
    '## 记录正文', '', r.body.trim(), '',
  ];
  if (!DRY) fs.writeFileSync(path.join(OUT, 'rounds', file), L.join('\n'), 'utf8');
  json.rounds.push({ round: r.n, label: String(r.n), nums: [r.n], date: DATE, title: r.title,
    file: 'rounds/' + file, source: SRC_LABEL, extraSources: [], body: r.body.trim(), extras: [] });
  added.push({ n: r.n, title: r.title, file });
  console.log(`+ 第 ${r.n} 轮  ${r.title}`);
}

if (DRY) { console.log(`\n[dry] 将新增 ${added.length} 条`); process.exit(0); }

json.rounds.sort((a, b) => a.round - b.round);
json.count = json.rounds.length;
json.generatedAt = new Date().toISOString();
json.sources = [...new Set([...(json.sources || []), MEM])];
fs.writeFileSync(path.join(OUT, 'tasklog.json'), JSON.stringify(json, null, 1), 'utf8');

/* 总览：改统计行 + 追加表格行 + 补录说明 */
{
  const p = path.join(OUT, '00_任务日志总览.md');
  let md = fs.readFileSync(p, 'utf8');
  const rows = added.map(a => `| ${a.n} | ${DATE} | ${a.title.replace(/\|/g, '\\|')} | \`${a.file}\` |`).join('\n');
  md = md.replace(/\n> 第 80 轮没有独立记录/, `\n${rows}\n\n> 第 80 轮没有独立记录`);
  md = md.replace(/共 \*\*(\d+)\*\* 条任务记录/, (m0, c) => `共 **${Number(c) + added.length}** 条任务记录`);
  md = md.replace(/> \+ 第 (\d+) ~ (\d+) 轮 (\d+) 条；/, (m0, a, b, c) => `> + 第 ${a} ~ ${Math.max(Number(b), added.length ? added[added.length - 1].n : 0)} 轮 ${Number(c) + added.length} 条；`);
  md += `\n> **2026-11-30 补录 ${added.length} 条**（第 ${added[0].n}~${added[added.length - 1].n} 轮，来源：本会话逐日记忆）。\n> 记忆里「加热台面板」「盒盖落位」两处轮次号与后续记录撞号，已按脚本名/代码注释校正为第 170 / 171 轮。\n`;
  fs.writeFileSync(p, md, 'utf8');
}

/* HTML：插一条补录横幅（不动已有卡片） */
{
  const p = path.join(OUT, '任务日志.html');
  let html = fs.readFileSync(p, 'utf8');
  const MARK = '<!--yesterday-import-->';
  if (!html.includes(MARK)) {
    const banner = `${MARK}\n<div style="max-width:980px;margin:0 auto;padding:14px 28px;color:#0f1419;background:#ffd479;font:14px/1.7 'Microsoft YaHei',sans-serif">`
      + `本页为第 86 轮时的快照（86 张卡片）。2026-11-30 又补录了 ${added.length} 轮（第 ${added[0].n}~${added[added.length - 1].n} 轮：玻璃门 / 招牌 / LED 屏 / 全流程修错 / 工装142 / 摄像头 / 加热台面板 / 盒盖落位 / 夹爪标定 / 落盒贴带），详见 <code>rounds/</code> 与 <code>00_任务日志总览.md</code>。</div>`;
    html = html.replace(/<body>/, '<body>\n' + banner);
    fs.writeFileSync(p, html, 'utf8');
  }
}

console.log(`\n完成：新增 ${added.length} 条，tasklog.json 现有 ${json.count} 条`);
