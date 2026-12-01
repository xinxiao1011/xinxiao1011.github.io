/**
 * 把「已经完成的任务」全量导出成文件包（第 86 轮）
 * ------------------------------------------------------------
 * 数据来源（全部现读，不手写）：
 *   1. C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/芯片工作台数字孪生_交接日志.md
 *      —— 第 7~65 轮的详细记录（作者手写，含代码片段/坐标推导）
 *   2. C:/Users/MECHREVO/WorkBuddy/2026-11-20-22-08-02/.workbuddy/memory/YYYY-MM-DD.md
 *      —— 第 40~85 轮的逐日记忆（每轮一节，含验证数据与踩坑）
 * 两者按「轮次」合并：正文取更长的一份，另一份作为「补充记录」保留。
 *
 * 产出（默认写到桌面 数字孪生文件夹/任务日志）：
 *   README.md            目录说明
 *   00_任务日志总览.md     一张表看完全部轮次
 *   任务日志.html         单页可打印（Ctrl+P 出 PDF）
 *   rounds/第NNN轮_标题.md 每轮一份
 *   tasklog.json         结构化数据
 *
 * 重跑：node tools/export_tasklog.js [输出目录]
 */
const fs = require('fs');
const path = require('path');

const BASE = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46';
const HANDOVER = path.join(BASE, '芯片工作台数字孪生_交接日志.md');
const MEMDIR = 'C:/Users/MECHREVO/WorkBuddy/2026-11-20-22-08-02/.workbuddy/memory';
const MEMOLD = path.join(BASE, '.workbuddy/memory');   // 早期项目记忆（第 4~40 轮，含缺的第 39 轮）
const OUT = process.argv[2] || 'C:/Users/MECHREVO/Desktop/数字孪生文件夹/任务日志';

/* ---------------- 1. 拆节 ---------------- */
function sections(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let cur = null;
  for (const ln of lines) {
    if (/^##\s+/.test(ln)) {
      if (cur) out.push(cur);
      cur = { heading: ln.replace(/^##\s+/, '').trim(), body: [] };
    } else if (cur) {
      cur.body.push(ln);
    }
  }
  if (cur) out.push(cur);
  return out.map(s => ({ heading: s.heading, body: s.body.join('\n').replace(/^\n+|\n+$/g, '') }));
}

/* ---------------- 2. 认轮次 / 标题 / 日期 ---------------- */
const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const cn2num = s => {
  if (/^\d+$/.test(s)) return Number(s);
  if (s === '十') return 10;
  if (s.length === 2 && s[0] === '十') return 10 + CN[s[1]];
  if (s.length === 2 && s[1] === '十') return CN[s[0]] * 10;
  if (s.length === 3 && s[1] === '十') return CN[s[0]] * 10 + CN[s[2]];
  return CN[s] || null;
};

function parseHeading(h0) {
  const h = h0.replace(/^\d+\.\s*/, '');          // 交接日志里的 "## 6. 第 7 轮：…" 序号
  // 支持：第 43 轮 / 第 44/45 轮 / 14 轮 / 第四轮
  const m = h.match(/(?:第\s*)?(\d{1,2})\s*(?:[／/、]\s*(\d{1,2}))?\s*轮/)
    || h.match(/(?:第\s*)?([一二三四五六七八九十]{1,3})\s*轮/);
  if (!m) return null;
  const toNum = t => (/^\d+$/.test(t) ? Number(t) : cn2num(t));
  const nums = [toNum(m[1])].filter(n => n && n > 0 && n < 100);
  if (!nums.length) return null;
  if (m[2] && /^\d+$/.test(m[2])) {
    const n2 = Number(m[2]);
    if (n2 > 0 && n2 < 100 && n2 !== nums[0]) nums.push(n2);
  }

  // 标题 = 去掉轮次标记后的剩余文字（同时清掉空括号与首尾标点）
  let rest = h.replace(m[0], '').replace(/[（(]\s*[）)]/g, '');
  rest = rest.replace(/[（(]\s*(\d{4})-(\d{2})-(\d{2})[^）)]*[）)]/g, '');
  let date = '';
  const dm = h.match(/[（(]\s*(\d{4})-(\d{2})-(\d{2})[^）)]*[）)]/);
  if (dm) date = `${dm[1]}-${dm[2]}-${dm[3]}`;
  rest = rest.replace(/^[\s：:·\-—、）)，,。]+|[\s：:·\-—（(]+$/g, '').trim();
  rest = rest.replace(/[—\-]{2,}\s*(进行中|待续|未完成).*$/, '').trim();
  // "芯片工作台数字孪生 · ：肘部还原…" → 去掉项目名前缀，只留动作标题
  rest = rest.replace(/^(.{2,20}?)\s*·\s*[：:]\s*(.+)$/, '$2');
  // 开头的时间戳 "（11:15）" / "（11-18 22:20）"
  rest = rest.replace(/^[（(]\s*[\d\-–—\s:：.]+[）)]\s*/, '').trim();
  // 开头的小标签 "（最新）：" "（续）："
  rest = rest.replace(/^[（(][^）)]{1,8}[）)]\s*[：:]\s*/, '').trim();
  // 开头的小标签 "（最新）：" "（续）："
  rest = rest.replace(/^[（(][^）)]{1,8}[）)]\s*[：:]\s*/, '').trim();
  // 整条标题被括号包住："第 55 轮（下料机械手末端夹爪按实拍重做）"
  rest = rest.replace(/^[（(](.+)[）)]$/, '$1').trim();
  return { nums, title: rest, date };
}

/* ---------------- 3. 收集条目 ---------------- */
const entries = [];   // {nums, title, date, body, source, srcFile}
let skipped = 0;
let earlySeq = 0;      // 项目起步阶段（2026-11-16 前半段）尚未按轮编号，按出现顺序记「早期 1..N」

function push(src, srcFile, fileDate, allowEarly) {
  const raw = fs.readFileSync(src, 'utf8');
  for (const s of sections(raw)) {
    const p = parseHeading(s.heading);
    if (!p || !s.body.trim()) {
      // 首日日志里未编号的小节就是第 1~3 轮的工作，别丢
      if (allowEarly && s.body.trim().length > 200 && !/^数字孪生平台/.test(s.heading)) {
        earlySeq++;
        entries.push({
          nums: [-earlySeq], title: s.heading.replace(/^[\d.]+\s*/, '').trim(),
          date: fileDate || '', body: s.body, source: srcFile,
        });
      } else skipped++;
      continue;
    }
    entries.push({
      nums: p.nums,
      title: p.title || s.heading,
      date: p.date || fileDate || '',
      body: s.body,
      source: srcFile,
    });
  }
}

push(HANDOVER, '交接日志', '');
for (const [dir, label] of [[MEMDIR, '记忆日志'], [MEMOLD, '早期记忆']]) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter(n => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).sort()) {
    const isFirstDay = f === '2026-11-16.md';
    push(path.join(dir, f), `${label} ${f}`, f.replace('.md', ''), isFirstDay);
  }
}

/* ---------------- 4. 按轮次合并 ---------------- */
const groups = new Map();       // key = 首轮次
for (const e of entries) {
  const key = e.nums[0];
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(e);
}

/* 「第 44/45 轮」这种合写小节会把 45 认领走；交接日志里又有独立的 45 小节 → 并进同一个组，别出两条 */
const claimed = new Map();
for (const [k, list] of [...groups.entries()]) for (const e of list) for (const n of e.nums) if (n !== k) claimed.set(n, k);
for (const [n, owner] of [...claimed.entries()]) {
  if (n === owner || !groups.has(n) || !groups.has(owner)) continue;
  groups.get(owner).push(...groups.get(n));
  groups.delete(n);
  for (const [n2, o2] of claimed) if (o2 === n) claimed.set(n2, owner);
}

const rounds = [];
/* 内容重复判断：某份记录里 70% 以上的非空行已出现在正文中，就不再当"补充记录"重复贴一遍 */
function largelyCovered(short, long) {
  const L = long.replace(/\s/g, '');
  const lines = short.split('\n').map(l => l.trim()).filter(l => l.length > 8);
  if (!lines.length) return true;
  const hit = lines.filter(l => L.includes(l.replace(/\s/g, '').slice(0, Math.min(30, l.length)))).length;
  return hit / lines.length >= 0.7;
}

/* 排序值：起步阶段（负数）按 ①②③… 排在最前，正轮次从小到大 */
const sortVal = n => (n < 0 ? -1000 - n : n);
const isSupp = t => /补充|补丁|第[二三四五六七八九]次/.test(t);

for (const [key, list] of [...groups.entries()].sort((a, b) => sortVal(a[0]) - sortVal(b[0]))) {
  // 正文取最长的一份，其余做「补充记录」（太短或与正文高度重复的丢弃）
  const sorted = [...list].sort((a, b) => b.body.length - a.body.length);
  const primary = sorted[0];
  const extras = sorted.slice(1).filter(x => x.body.length >= 400 && !largelyCovered(x.body, primary.body));
  const nums = [...new Set(list.flatMap(x => x.nums))].sort((a, b) => a - b);
  const date = list.map(x => x.date).filter(Boolean).sort()[0] || '';

  // 标题：排除「第 N 次补充/补丁」这类，交接日志优先，其次取最长的
  const cands = list
    .map(x => x.title)
    .filter(t => t && t.length > 1)
    .sort((a, b) => (b.length - a.length));
  const main = list
    .filter(x => x.title && x.title.length > 1 && !isSupp(x.title))
    .sort((a, b) => (b.source === '交接日志') - (a.source === '交接日志') || b.title.length - a.title.length);
  let title = (main[0] || { title: cands[0] || primary.title || '（无标题）' }).title;
  // 合写小节（44/45）：两个标题都留着，用 " / " 连起来
  if (nums.length > 1) {
    const uniq = [...new Set(main.map(x => x.title))].filter(t => t !== title).slice(0, 1);
    if (uniq.length) title = title + ' / ' + uniq[0];
  }
  rounds.push({ nums, date, title, primary, extras });
}

/* ---------------- 5. 落盘 ---------------- */
const pad = (n, w = 3) => String(n).padStart(w, '0');
const safe = s => s.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫';

const isEarly = r => r.nums[0] < 0;
const numText = n => (n < 0 ? '早期' + (CIRC[-n - 1] || -n) : String(n));
function roundLabel(r) { return r.nums.map(numText).join('·'); }
function fileOf(r) {
  return isEarly(r)
    ? `早期${pad(-r.nums[0], 2)}_${safe(r.title)}.md`
    : `第${pad(r.nums[0])}轮${r.nums.length > 1 ? '-' + pad(r.nums[1]) : ''}_${safe(r.title)}.md`;
}
function anchorOf(r) { return isEarly(r) ? 'e' + (-r.nums[0]) : 'r' + r.nums[0]; }
function titleLine(r) { return isEarly(r) ? `${numText(r.nums[0])} · ${r.title}` : `第 ${r.nums.join(' / ')} 轮 · ${r.title}`; }

fs.mkdirSync(path.join(OUT, 'rounds'), { recursive: true });
/* 清掉上一版生成的单轮文件（只认本脚本的命名规则，别的一概不碰） */
for (const f of fs.readdirSync(path.join(OUT, 'rounds'))) {
  if (/^(第[\d_]+轮|早期\d+_)/.test(f) && f.endsWith('.md')) fs.unlinkSync(path.join(OUT, 'rounds', f));
}

for (const r of rounds) {
  const L = [];
  L.push(`# ${titleLine(r)}`);
  L.push('');
  L.push(`| 项目 | 内容 |`);
  L.push(`|---|---|`);
  L.push(`| 轮次 | ${isEarly(r) ? '项目起步阶段（当时未编号，按日志顺序记）' : '第 ' + r.nums.join(' / ') + ' 轮'} |`);
  L.push(`| 日期 | ${r.date || '（记录未标注）'} |`);
  L.push(`| 状态 | 已完成 |`);
  L.push(`| 记录来源 | ${r.primary.source}${r.extras.length ? '；' + r.extras.map(e => e.source).join('；') : ''} |`);
  L.push('');
  L.push('## 记录正文');
  L.push('');
  L.push(r.primary.body.trim());
  for (const e of r.extras) {
    L.push('');
    L.push(`## 补充记录（${e.source}）`);
    L.push('');
    L.push(e.body.trim());
  }
  L.push('');
  fs.writeFileSync(path.join(OUT, 'rounds', fileOf(r)), L.join('\n'), 'utf8');
}

/* 总览 md */
{
  const dates = rounds.map(r => r.date).filter(Boolean).sort();
  const numbered = rounds.filter(r => !isEarly(r));
  const L = [];
  L.push('# 任务日志总览 · 芯片实验工作台数字孪生');
  L.push('');
  L.push(`> 自动汇总，共 **${rounds.length}** 条任务记录：项目起步阶段 ${rounds.length - numbered.length} 条（当时未编号）`);
  L.push(`> + 第 ${numbered[0].nums[0]} ~ ${numbered[numbered.length - 1].nums[0]} 轮 ${numbered.length} 条；`);
  L.push(`> 记录日期 ${dates[0]} ~ ${dates[dates.length - 1]}。每行「明细文件」对应 \`rounds/\` 下的一份。`);
  L.push('');
  L.push('| 轮次 | 日期 | 任务 | 明细文件 |');
  L.push('|---|---|---|---|');
  for (const r of rounds) L.push(`| ${isEarly(r) ? numText(r.nums[0]) : r.nums.join(' / ')} | ${r.date || '—'} | ${r.title.replace(/\|/g, '\\|')} | \`${fileOf(r)}\` |`);
  L.push('');
  L.push('> 第 80 轮没有独立记录：当晚工作并入第 81 轮上半段（「下料机械手末端夹爪按实体照片 1:1 补全」）。');
  L.push('');
  fs.writeFileSync(path.join(OUT, '00_任务日志总览.md'), L.join('\n'), 'utf8');
}

/* JSON */
fs.writeFileSync(path.join(OUT, 'tasklog.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  sources: [HANDOVER, MEMDIR + '/*.md', MEMOLD + '/*.md'],
  count: rounds.length,
  rounds: rounds.map(r => ({
    round: r.nums[0], label: roundLabel(r), nums: r.nums, date: r.date, title: r.title,
    file: 'rounds/' + fileOf(r),
    source: r.primary.source,
    extraSources: r.extras.map(e => e.source),
    body: r.primary.body,
    extras: r.extras.map(e => ({ source: e.source, body: e.body })),
  })),
}, null, 1), 'utf8');

/* ---------------- 6. HTML ---------------- */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function md2html(md) {
  const lines = md.replace(/\r/g, '').split('\n');
  const out = [];
  let inCode = false, inList = false, buf = [];
  const flushList = () => { if (inList) { out.push('</ul>'); inList = false; } };
  const inline = s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  for (const raw of lines) {
    const ln = raw.replace(/\s+$/, '');
    if (/^```/.test(ln)) {
      if (inCode) { out.push('<pre>' + esc(buf.join('\n')) + '</pre>'); buf = []; }
      inCode = !inCode; flushList(); continue;
    }
    if (inCode) { buf.push(raw); continue; }
    if (/^#{3,}\s+/.test(ln)) { flushList(); out.push('<h4>' + inline(ln.replace(/^#+\s+/, '')) + '</h4>'); continue; }
    if (/^\s*[-*]\s+/.test(ln)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push('<li>' + inline(ln.replace(/^\s*[-*]\s+/, '')) + '</li>'); continue;
    }
    if (/^\s*\d+[.)]\s+/.test(ln)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push('<li>' + inline(ln.replace(/^\s*\d+[.)]\s+/, '')) + '</li>'); continue;
    }
    flushList();
    if (!ln.trim()) { out.push('<div class="gap"></div>'); continue; }
    out.push('<p>' + inline(ln) + '</p>');
  }
  if (inCode && buf.length) out.push('<pre>' + esc(buf.join('\n')) + '</pre>');
  flushList();
  return out.join('\n').replace(/(<div class="gap"><\/div>\s*){3,}/g, '<div class="gap"></div>');
}

{
  const byYear = rounds.map(r => r.date).filter(Boolean);
  const numRounds = rounds.filter(r => !isEarly(r));
  const H = [];
  H.push('<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">');
  H.push('<title>任务日志 · 芯片实验工作台数字孪生</title>');
  H.push(`<style>
:root{--bg:#0f1419;--card:#161d26;--ink:#e6edf5;--dim:#93a4b8;--line:#243040;--acc:#3ba7ff;--ok:#43d19a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.75 "Microsoft YaHei","PingFang SC",system-ui,sans-serif}
.wrap{max-width:980px;margin:0 auto;padding:44px 28px 80px}
h1{font-size:30px;margin:0 0 6px}
.sub{color:var(--dim);font-size:14px;margin-bottom:26px}
.stats{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0 30px}
.stat{flex:1 1 150px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.stat b{display:block;font-size:24px;color:var(--acc);line-height:1.2}
.stat span{color:var(--dim);font-size:12.5px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:13.5px}
th,td{padding:9px 11px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{background:#1b2531;color:var(--dim);font-weight:600;font-size:12.5px;letter-spacing:.4px}
tr:last-child td{border-bottom:none}
a{color:var(--acc);text-decoration:none}
a:hover{text-decoration:underline}
tbody tr:hover{background:#1a2431}
a{color:var(--acc);text-decoration:none}
a:hover{text-decoration:underline}
tbody tr:hover{background:#1a2431}
td.n{white-space:nowrap;color:var(--acc);font-variant-numeric:tabular-nums}
td.d{white-space:nowrap;color:var(--dim)}
.toc{margin:34px 0 8px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:22px 24px;margin:18px 0}
.card h2{font-size:20px;margin:0 0 4px}
.meta{color:var(--dim);font-size:12.5px;margin-bottom:14px}
.meta i{font-style:normal;background:#1d2a38;border:1px solid var(--line);border-radius:20px;padding:2px 9px;margin-right:7px}
.card p{margin:8px 0}
.card h4{font-size:15px;margin:18px 0 6px;color:#cfe3f7}
.card ul{margin:6px 0 6px 4px;padding-left:20px}
.card li{margin:3px 0}
code{background:#0c1218;border:1px solid var(--line);border-radius:5px;padding:1px 5px;font-size:12.5px;color:#9fd4ff}
pre{background:#0c1218;border:1px solid var(--line);border-radius:10px;padding:12px 14px;overflow:auto;font-size:12.5px;line-height:1.6}
.gap{height:6px}
hr{border:none;border-top:1px solid var(--line);margin:30px 0}
.foot{color:var(--dim);font-size:12.5px;margin-top:40px}
@media print{
  body{background:#fff;color:#111}
  .wrap{max-width:none;padding:0 6mm}
  .card,table,.stat{border-color:#ccc;background:#fff}
  th{background:#f2f2f2;color:#333}
  h1{font-size:22px} .card{page-break-inside:avoid;box-shadow:none}
  a{color:#111;text-decoration:none}
  code,pre{background:#f6f6f6;border-color:#ddd;color:#111}
}
</style></head><body><div class="wrap">`);
  H.push('<h1>任务日志 · 芯片实验工作台数字孪生</h1>');
  H.push(`<div class="sub">ABB IRB 1200 产线数字孪生项目 · 全部已完成任务（自动汇总，共 ${rounds.length} 条）</div>`);
  H.push('<div class="stats">');
  H.push(`<div class="stat"><b>${rounds.length}</b><span>已记录任务</span></div>`);
  H.push(`<div class="stat"><b>第 ${numRounds[0].nums[0]}–${numRounds[numRounds.length - 1].nums[0]}</b><span>轮次范围（另有起步期 ${rounds.length - numRounds.length} 条）</span></div>`);
  H.push(`<div class="stat"><b>${byYear.length ? byYear.sort()[0] : '—'}</b><span>最早记录</span></div>`);
  H.push(`<div class="stat"><b>${byYear.length ? byYear[byYear.length - 1] : '—'}</b><span>最新记录</span></div>`);
  H.push('</div>');

  H.push('<table><thead><tr><th style="width:74px">轮次</th><th style="width:104px">日期</th><th>任务</th></tr></thead><tbody>');
  for (const r of rounds) {
    H.push(`<tr><td class="n">${isEarly(r) ? numText(r.nums[0]) : r.nums.join(' / ')}</td><td class="d">${r.date || '—'}</td>` +
      `<td><a href="#${anchorOf(r)}">${esc(r.title)}</a></td></tr>`);
  }
  H.push('</tbody></table>');

  H.push('<div class="toc"></div>');
  for (const r of rounds) {
    H.push(`<div class="card" id="${anchorOf(r)}">`);
    H.push(`<h2>${esc(titleLine(r))}</h2>`);
    H.push(`<div class="meta"><i>${r.date || '日期未标注'}</i><i>状态：已完成</i><i>${esc(r.primary.source)}</i>${isEarly(r) ? '<i>当时未编号</i>' : ''}</div>`);
    H.push(md2html(r.primary.body));
    for (const e of r.extras) {
      H.push(`<h4>补充记录 · ${esc(e.source)}</h4>`);
      H.push(md2html(e.body));
    }
    H.push('</div>');
  }
  H.push(`<div class="foot">生成时间 ${new Date().toLocaleString('zh-CN')} · 数据来源：交接日志 + 两处项目记忆日志 · 由 tools/export_tasklog.js 自动生成</div>`);
  H.push('</div></body></html>');
  fs.writeFileSync(path.join(OUT, '任务日志.html'), H.join('\n'), 'utf8');
}

/* README */
{
  const L = [];
  L.push('# 任务日志 · 使用说明');
  L.push('');
  L.push('本文件夹是「芯片实验工作台数字孪生」项目**全部已完成任务**的日志存档。');
  L.push('');
  L.push('## 文件');
  L.push('');
  L.push('| 文件 | 用途 |');
  L.push('|---|---|');
  L.push('| `任务日志.html` | **建议先看这个**：单页网页，全部任务按轮次排开，Ctrl+P 可直接打印成 PDF |');
  L.push('| `00_任务日志总览.md` | 一览表：轮次 / 日期 / 任务 / 对应明细文件 |');
  L.push(`| \`rounds/\`（${rounds.length} 个） | 每轮一份 Markdown：记录正文 + 补充记录 |`);
  L.push('| `tasklog.json` | 结构化数据，供程序再次读取 |');
  L.push('| `README.md` | 本文件 |');
  L.push('');
  L.push('## 数据来源');
  L.push('');
  L.push('日志不是手写复述，而是从三处既有记录合并生成：');
  L.push('');
  L.push('1. `芯片工作台数字孪生_交接日志.md`（项目根目录）—— 第 7~65 轮的详细记录，含坐标推导与代码片段；');
  L.push('2. `WorkBuddy/2026-11-20-22-08-02/.workbuddy/memory/2026-11-*.md` —— 第 40 轮起的逐日记录，含验证数据与踩坑；');
  L.push('3. `WorkBuddy/2026-11-16-16-57-46/.workbuddy/memory/2026-11-*.md` —— 项目早期（第 1~40 轮）的原始日志，用来补齐交接日志之前的部分。');
  L.push('');
  L.push('同一轮次在多处都有时：正文取更长的一份，另一份作为「补充记录」附在后面，两边都不丢；');
  L.push('与正文高度重复（≥70% 的行已出现）的补充记录会自动省略，避免同一段话贴两遍。');
  L.push('');
  L.push('## 两点说明');
  L.push('');
  L.push('- **项目起步阶段**（2026-11-16 前半段，即第 1~3 轮）当时还没有按轮编号，日志里只有小节标题。');
  L.push('  这些小节按出现顺序记作「早期 ① ② ③……」，内容原样保留。');
  L.push('- **第 80 轮**没有独立记录：当晚的工作并入第 81 轮上半段（「下料机械手末端夹爪按实体照片 1:1 补全」）。');
  L.push('');
  L.push('## 重新生成');
  L.push('');
  L.push('```bash');
  L.push('cd digital-twin');
  L.push('node tools/export_tasklog.js                 # 输出到桌面 数字孪生文件夹/任务日志');
  L.push('node tools/export_tasklog.js D:/somewhere    # 或指定输出目录');
  L.push('```');
  L.push('');
  L.push('新增轮次后重跑即可，全部文件会被覆盖重建。');
  L.push('');
  fs.writeFileSync(path.join(OUT, 'README.md'), L.join('\n'), 'utf8');
}

/* ---------------- 7. 控制台报告 ---------------- */
const numR = rounds.filter(r => !isEarly(r));
console.log(`共 ${rounds.length} 条任务记录（含起步阶段 ${rounds.length - numR.length} 条）`);
console.log(`输出目录 ${OUT}`);
const covered = new Set(rounds.flatMap(r => r.nums));
const miss = [];
for (let i = 7; i <= numR[numR.length - 1].nums[0]; i++) if (!covered.has(i)) miss.push(i);
console.log('缺记录的轮次：' + (miss.length ? miss.join('、') : '无'));
for (const r of rounds.slice(0, 3)) console.log(`  样例 ${roundLabel(r)} ${r.date} ${r.title}  [${r.primary.body.length} 字]`);
console.log('  ...');
for (const r of rounds.slice(-3)) console.log(`  样例 ${roundLabel(r)} ${r.date} ${r.title}  [${r.primary.body.length} 字]`);
