/* ============================================================
 * 侧栏抽屉（第 152 轮）
 * ------------------------------------------------------------
 * 需求：左边的「模型部件树」和右边的「实时订单 / 遥测数据」默认**都不出现**，
 * 只在 3D 视口的左右边缘各留一枚竖把手；鼠标点把手才把栏拉出来，再点一次推回去。
 *
 * 实现分工：
 *   · 宽度动画交给 CSS —— `#app` 的 grid-template-columns 绑在 --w-tree / --w-data 上，
 *     收起只加一个 class 把变量归零，Chromium 直接插值，不用逐帧写 style；
 *   · 把手用 left:var(--w-tree) / right:var(--w-data) 跟着同一条曲线走，天然同步；
 *   · 这里只负责状态、无障碍属性、快捷键，以及把变化广播出去（3D 那边靠
 *     ResizeObserver 自己 resize，不需要额外通知）。
 *
 * 注意：默认收起是写在 index.html 的 class 上的，所以首帧就是收起的，
 * 不会「先展开再缩回」闪一下；这里 init 只做读状态 + 绑定。
 * ============================================================ */

const SIDES = {
  left: {
    cls: 'rail-closed-left',
    tab: 'rail-left',
    name: '模型部件树',
    key: '[',
    hint: '展开模型部件树（快捷键 [）',
  },
  right: {
    cls: 'rail-closed-right',
    tab: 'rail-right',
    name: '实时订单 / 遥测数据',
    key: ']',
    hint: '展开实时订单 / 遥测数据（快捷键 ]）',
  },
};

export function initRails() {
  const app = document.getElementById('app');
  if (!app) return null;

  const tabs = {
    left: document.getElementById(SIDES.left.tab),
    right: document.getElementById(SIDES.right.tab),
  };

  // 初始状态直接读 DOM（HTML 里已经写死收起），不写死成 false —— 以后要加「记住上次」也只需改 HTML
  const state = {
    left: !app.classList.contains(SIDES.left.cls),
    right: !app.classList.contains(SIDES.right.cls),
  };

  function paint(side) {
    const meta = SIDES[side];
    const tab = tabs[side];
    const open = state[side];
    app.classList.toggle(meta.cls, !open);
    if (!tab) return;
    tab.classList.toggle('is-open', open);
    tab.setAttribute('aria-expanded', String(open));
    tab.title = open ? `收起${meta.name}（快捷键 ${meta.key}）` : meta.hint;
  }

  function set(side, open) {
    if (!(side in state)) return null;
    const next = !!open;
    if (state[side] === next) return next;
    state[side] = next;
    paint(side);
    window.dispatchEvent(new CustomEvent('rails:change', { detail: { ...state } }));
    return next;
  }

  const toggle = side => set(side, !state[side]);

  Object.keys(SIDES).forEach(side => {
    const tab = tabs[side];
    if (!tab) return;
    tab.addEventListener('click', () => toggle(side));
    // 空格 / 回车本来就能触发 button 的 click，这里不用额外处理
    paint(side);
  });

  /* 快捷键：`[` 拉左栏、`]` 拉右栏；在输入框里打字时不抢键 */
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.key === '[') { e.preventDefault(); toggle('left'); }
    else if (e.key === ']') { e.preventDefault(); toggle('right'); }
  });

  // 给验收脚本 / 控制台留一个口子：__rails.set('left', true)
  window.__rails = { set, toggle, get state() { return { ...state }; } };
  return window.__rails;
}
