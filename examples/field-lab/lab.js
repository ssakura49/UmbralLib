import { renderer } from './renderer.js';
import { clamp } from './math.js';
import { shelves, catalog } from './catalog.js';
const get = (s) => document.querySelector(s),
  query = new URLSearchParams(location.search);
const key = catalog.has(query.get('effect')) ? query.get('effect') : 'sixfold';
const entry = catalog.get(key);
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

function link(row, id, label, active) {
  const a = element(get(row), 'a', label);
  a.href = '?effect=' + id;
  if (active) a.setAttribute('aria-current', 'page');
}
async function main() {
  for (const [title, list] of shelves) {
    const active = entry.shelf === title;
    link('nav', list[0][0], title, active);
    if (active) for (const [id, label] of list) link('#groups', id, label, id === key);
  }
  document.title = entry.label + ' · 世界特效试验场 · UmbralLib';
  get('#error').textContent = '正在准备场景…';
  const canvas = get('canvas'),
    time = get('#clock');
  if (['binding', 'magnetic', 'burst', 'summon', 'impact'].includes(key)) canvas.width = 1280;
  if (key === 'sixfold') canvas.height = 810;
  const module = await import('./recipes/' + key + '.js');
  let recipe;
  if (module.open) {
    const stage = await module.open(canvas);
    recipe =
      entry.timeline == null ? stage : (await import('./recipes/timelines.js')).action(stage, entry.timeline);
  } else {
    const show = await renderer(canvas, key, module.engraving);
    recipe = module.create([canvas.width, canvas.height], { playing: true, tick: 0 });
    recipe.render = () => show(recipe.snap(), recipe.geometry);
    recipe.info = () => ({ views: module.views });
    recipe.marks = () => recipe.moments().map((t) => [t, 't ' + t]);
  }
  const { state, endTick } = recipe,
    variant = ['sigils', 'sixfold'].includes(key) ? 'style' : 'skill';
  const selected = Number(query.get('variant'));
  if ((entry.timeline == null || key === 'waves') && variant in state)
    state[variant] = entry.order[Number.isInteger(selected) ? selected : 0] ?? entry.order[0];
  if (key === 'waves') state.view = state.skill - 2;
  state.tick = 0;
  state.playing = true;
  let last = performance.now(),
    current;
  function draw() {
    const s = recipe.render();
    current = s;
    get('#phase').textContent = s.phase ?? entry.label;
    get('#time').textContent = state.tick.toFixed(2) + ' / ' + endTick() + ' t';
    time.value = state.tick;
    get('#play').textContent = state.playing ? '暂停' : state.tick >= endTick() ? '重播' : '播放';
    for (const b of get('#marks').children)
      if (b.tagName === 'BUTTON')
        b.setAttribute('aria-current', String(Math.abs(+b.value - state.tick) < 0.025));
    return s;
  }
  function set(change) {
    Object.assign(state, change);
    if (change.tick === 0) recipe.reset?.();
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
    const info = recipe.info(),
      index = Math.max(0, entry.order.indexOf(state[variant]));
    const variants = get('#variants');
    variants.replaceChildren();
    if (entry.variants.length > 1) {
      buttons(
        '#variants',
        '',
        entry.variants,
        (i) => {
          const patch = { [variant]: entry.order[i] };
          if (variant === 'skill') {
            Object.assign(patch, {
              route: 0,
              preset: 0,
              tick: 0,
              view: key === 'waves' ? i : 0,
              playing: true,
            });
          }
          set(patch);
          history.replaceState(null, '', '?effect=' + key + '&variant=' + i);
        },
        index
      );
    } else element(variants, 'strong', entry.label);
    const text =
      key === 'storm'
        ? [
            '落点锁定后不再跟人。观察分枝回击和焦痕退场。',
            '腰、肩与腿三层碎电；折返保留拐角，瞬移断开。',
            '各受援者的弧面朝向和刷新时间互相独立。',
          ][index]
        : key === 'sixfold'
          ? [
              '编星收在内圈，直线从六个星角伸向主印。',
              '六道弧瓣托起折星，半弧之间留出符句。',
              '交织的长星穿过两环，小弧围住阵心。',
            ][index]
          : info.fact || entry.hint;
    element(variants, 'span', text);
    buttons('#views', '机位', info.views, (i) => set({ view: i }), state.view);
    const marks = [...new Map(recipe.marks().filter(([t]) => t >= 0 && t <= endTick()))];
    buttons(
      '#marks',
      '取样',
      marks.map((m) => m[1]),
      (i) => seek(marks[i][0])
    );
    get('#marks')
      .querySelectorAll('button')
      .forEach((b, i) => {
        b.value = marks[i][0];
        b.title = 't ' + b.value;
      });
    const opts = get('#switches'),
      paths = get('#routes');
    opts.replaceChildren();
    paths.replaceChildren();
    element(opts, 'strong', '对照');
    function select(label, field, values, nums) {
      if (!values || values.length < 2) return;
      const s = element(element(paths, 'label', label), 'select', '');
      values.forEach((v, i) => (element(s, 'option', v).value = nums ? nums[i] : i));
      s.value = state[field];
      s.onchange = () => {
        const change = { [field]: +s.value };
        if (field === 'route' || field === 'preset' || field === 'needed') {
          Object.assign(change, { tick: 0, playing: true });
          if (key === 'binding' && change.route === 4) change.view = 1;
        }
        set(change);
      };
    }
    select('场景', 'route', info.scenarios);
    select('参数', 'preset', info.options);
    if (key === 'binding') {
      select('挣脱', 'needed', ['6 次', '8 次', '10 次', '12 次'], [6, 8, 10, 12]);
      if (state.route === 4) {
        element(paths, 'span', '命中后交替按 A、D');
        for (const k of ['A', 'D']) element(paths, 'button', k).onclick = () => hit(k);
      }
    }
    if (key === 'sixfold') select('配色', 'palette', ['霁蓝', '青霜', '星蓝', '琥珀']);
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

      steady: '符文常雾',
      old: '旧稿对照',
      legacy: key === 'storm' ? (state.skill === 0 ? '旧雷柱' : null) : '初版对照',
      still: '冻结雾面',
      skin: '球面流雾',
      lines: '独立旋线',
      threads: '向心流丝',
      shots: '投射反馈',
      hud: key === 'binding' ? '挣脱提示' : '准心',
      detail: '状态留痕',
      gild: '基础金边',
      ringOnly: '仅看勾线',
      mono: '同色对照',
      loopShort: '只循环动作',
    };
    if (['waves', 'wheel'].includes(key)) {
      delete labels.wall;
      delete labels.lighting;
    }
    if (entry.timeline != null) {
      delete labels.abort;
      delete labels.body;
    }
    for (const [k, v] of Object.entries(labels))
      if (k in state && v) {
        const box = element(element(opts, 'label', v), 'input', '');
        box.type = 'checkbox';
        box.checked = Boolean(state[k]);
        if (k === 'steady') box.disabled = !state.mist || !!state.quiet;
        box.onchange = () => {
          let patch = { [k]: +box.checked };
          if (key === 'sixfold' && ['abort', 'cycle'].includes(k))
            Object.assign(patch, { [k === 'abort' ? 'cycle' : 'abort']: 0, tick: 0, playing: true });
          set(patch);
        };
      }
  }
  function hit(k) {
    if (recipe.hit?.(k)) {
      controls();
      draw();
    }
  }
  function toggle() {
    if (!state.playing && state.tick >= endTick()) {
      state.tick = 0;
      recipe.reset?.();
    }
    last = performance.now();
    state.playing = !state.playing;
    draw();
  }
  const expand = get('#expand');
  if (!document.fullscreenEnabled) expand.hidden = true;
  expand.onclick = () =>
    get('#stage')
      .requestFullscreen()
      .catch(() => {
        expand.hidden = true;
      });
  time.oninput = () => seek(+time.value);
  canvas.onclick = get('#play').onclick = toggle;
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (recipe.hit && state.route === 4 && ['KeyA', 'KeyD'].includes(e.code)) {
      if (!e.repeat) hit(e.code.slice(-1));
      return;
    }
    if (e.target.matches('input,select,button,a')) return;
    if (e.code === 'Space') toggle();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      seek(state.tick + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.05 : 1));
    else return;
    e.preventDefault();
  });
  function frame(now) {
    if (state.playing && !document.hidden) {
      const end =
        state.loopShort && current?.peak > 0 && state.tick <= current.peak
          ? Math.min(current.peak, endTick())
          : endTick();
      state.tick += (clamp(now - last, 0, 100) * Number(get('#speed').value)) / 1000;
      if (state.tick >= end) {
        state.tick = 0;
        recipe.reset?.();
        if (recipe.hit) controls();
      }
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
