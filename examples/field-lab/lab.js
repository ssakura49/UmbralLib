import { renderer } from './renderer.js';
import { clamp } from './math.js';

const groups = {
  rays: ['双射线', ['猎杀射线', '裁决射线'], '瞄准细线、贯通、撞点与擦过'],
  column: ['落柱', ['移动追踪', '固定目标'], '向下发射、束尾下落、顶球破碎'],
  emission: ['外放', ['烈焰', '剧毒'], '赤道火墙与贴地喷雾'],
  vortex: ['内收', ['吸血', '磁力'], '吸入退场与回流方向'],
  rupture: ['震荡', ['逐点爆破'], '相邻弧交接、逐段愈合'],
  sigils: ['法阵', ['静界', '六曜', '断锋'], '固定刻纹、反向流光与纹上薄雾'],
};
const get = (s) => document.querySelector(s),
  name = new URLSearchParams(location.search).get('effect');
const key = Object.hasOwn(groups, name) ? name : 'sigils';
function element(parent, tag, label) {
  const el = document.createElement(tag);
  el.textContent = label;
  parent.append(el);
  return el;
}
function buttons(id, label, items, onClick, selection) {
  const row = get(id);
  row.replaceChildren();
  if (label) element(row, 'strong', label);
  items.forEach((text, i) => {
    const b = element(row, 'button', text);
    if (selection != null) b.setAttribute('aria-pressed', String(i === selection));
    b.onclick = () => onClick(i);
  });
}
async function main() {
  for (const [id, [label]] of Object.entries(groups)) {
    const a = element(get('nav'), 'a', label);
    a.href = '?effect=' + id;
    if (id === key) a.setAttribute('aria-current', 'page');
  }
  get('#error').textContent = '正在准备场景…';
  const canvas = get('canvas'),
    time = get('#clock'),
    module = await import('./recipes/' + key + '.js');
  const show = await renderer(canvas, key, module.engraving),
    recipe = module.create([canvas.width, canvas.height], { playing: true, tick: 0 });
  const { state, snap, geometry, moments, endTick } = recipe,
    variant = key === 'sigils' ? 'style' : 'skill';
  let last = performance.now();
  function draw() {
    const s = show(snap(), geometry);
    get('#phase').textContent = s.phase;
    get('#time').textContent = state.tick.toFixed(2) + ' / ' + endTick() + ' t';
    time.value = state.tick;
    get('#play').textContent = state.playing ? '暂停' : '播放';
    return s;
  }
  function set(change) {
    Object.assign(state, change);
    state.tick = clamp(state.tick, 0, endTick());
    last = performance.now();
    controls();
    return draw();
  }
  function seek(t) {
    state.playing = false;
    state.tick = clamp(t, 0, endTick());
    return draw();
  }
  function controls() {
    time.max = endTick();
    buttons('#variants', '', groups[key][1], (i) => set({ [variant]: i }), state[variant]);
    element(get('#variants'), 'span', groups[key][2]);
    buttons('#views', '机位', module.views, (i) => set({ view: i }), state.view);
    const marks = moments();
    buttons(
      '#marks',
      '取样',
      marks.map((t) => 't ' + t),
      (i) => seek(marks[i])
    );
    const opts = get('#switches');
    opts.replaceChildren();
    element(opts, 'strong', '对照');
    function select(label, field, values) {
      const s = element(element(opts, 'label', label), 'select', '');
      values.forEach((v) => element(s, 'option', v));
      s.selectedIndex = state[field];
      s.onchange = () => set({ [field]: s.selectedIndex });
    }
    if (key === 'rays') select('模糊', 'mode', ['关闭', '只受击', '受击与擦过']);

    if (key === 'emission') select('路径', 'route', recipe.routeNames[state.skill]);
    if (key === 'vortex') select('路径', 'route', ['交锋', '空场', state.skill ? '免牵引' : '满血', '中断']);
    if (key === 'rupture') select('路径', 'route', ['交锋', '空场', '施法者侧移', '中断']);
    if (key === 'sigils') select('配色', 'palette', ['原配色', '青霜', '星蓝', '琥珀']);
    const labels = {
      day: '白天',
      wall: '前景遮挡',
      body: '人形',
      water: '水面底色',
      protection: '近端降亮',
      lighting: '环境受光',
      sparks: '碎光与尘粒',
      runes: '范围提示',
      quiet: '基础层',
      long: '完整时长',
      spin: '旋转流光',
      mist: '能量光雾',
      cycle: '常驻',
      abort: '中断',
      large: { emission: '大体型', vortex: '三团重叠', rupture: '目标横穿' }[key],
    };
    for (const [k, v] of Object.entries(labels))
      if (k in state && v) {
        const box = element(element(opts, 'label', v), 'input', '');
        box.type = 'checkbox';
        box.checked = Boolean(state[k]);
        box.onchange = () => set({ [k]: +box.checked });
      }
  }
  function toggle() {
    last = performance.now();
    state.playing = !state.playing;
    draw();
  }
  time.oninput = () => seek(+time.value);
  canvas.onclick = get('#play').onclick = toggle;
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('input,select,button,a')) return;
    if (e.code === 'Space') toggle();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      seek(state.tick + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.05 : 1));
    else return;
    e.preventDefault();
  });
  function frame(now) {
    if (state.playing && !document.hidden) {
      state.tick =
        (state.tick + (clamp(now - last, 0, 100) * Number(get('#speed').value)) / 1000) % endTick();
      draw();
    }
    last = now;
    requestAnimationFrame(frame);
  }
  get('#error').textContent = '';
  controls();
  draw();
  window.demo = { ...recipe, set, seek, canvas };
  requestAnimationFrame(frame);
}
main().catch((err) => {
  get('#error').textContent = err.message;
  console.error(err);
});
