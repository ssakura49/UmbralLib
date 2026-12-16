// 动作只取当前源刻，旧版对照与当前版本共用锚点和机位。
function casting(skill) {
  const spec = [
    {
      color: '#82f2dc',
      view: ['战场斜视', '低侧', '第一人称', '俯视', '施法者近景', '正面'],
      route: ['双点错时', '双圈相交', '窗口末发', '登记后中断'],
      preset: ['回响延迟 10 刻', '回响延迟 16 刻'],
      default: 4,
      desc: '施法者双侧声纹亮起后，合格攻击留下定点回响。停止登记后，旧点仍按各自时间爆发。',
    },
    {
      color: '#d6a7ff',
      view: ['战场斜视', '俯视', '低侧', '第一人称', '近景跟拍', '扣环特写', '平视'],
      route: ['双路牵引', '单路断开', '无可牵引目标', '提前结束', '急转与折返'],
      preset: ['前摇 20 刻', '前摇 8 刻', '前摇 40 刻', '零前摇'],
      default: 2,
      desc: '收圈到零才接链。前两刻链身绷直，亮节向内传导。断路当刻撤链，断扣单独消散。',
    },
    {
      color: '#ffb56d',
      view: ['战场斜视', '中近景', '俯视', '低侧', '第一人称', '波前跟拍', '肩部近景', '矮墙挡脚'],
      route: ['完整施法', '预警取消', '半途中断'],
      preset: ['聚热 20 刻'],
      default: 1,
      desc: '脚边聚热，双侧火舌上提，出手回压。t20 开始扩张，t50 抵达 10 格，之后只留消散。',
    },
  ];
  const init = {
    skill: 0,
    tick: 0,
    route: 0,
    view: 4,
    preset: 0,
    day: 0,
    quiet: 0,
    lighting: 1,
    wall: 0,
    body: 1,
    old: 0,
    playing: true,
    rate: 12,
  };
  const s = { ...init, skill };
  s.view = spec[skill].default;
  function duration() {
    return s.skill === 0
      ? s.route === 3
        ? 69
        : 205 + s.preset * 6
      : s.skill === 1
        ? [20, 8, 40, 0][s.preset] + 26
        : [64, 26, 47][s.route];
  }
  function marks() {
    const w = [20, 8, 40, 0][s.preset],
      delay = s.preset ? 16 : 10;
    if (s.skill === 0 && s.route === 3)
      return [
        [34, '临界'],
        [35, '开窗'],
        [55, '首点'],
        [61, '双点'],
        [62, '打断'],
      ];
    if (s.skill === 1 && s.route === 2)
      return [
        [w - 2, '收圈'],
        [w, '范围结算'],
        [w + 2, '无可牵引目标'],
      ];
    if (s.skill === 1 && s.route === 3)
      return [
        [w - 2, '收圈'],
        [w, '接通'],
        [w + 2, '绷直'],
        [w + 8, '全断'],
        [w + 12.5, '清场'],
      ];
    if (s.skill === 2 && s.route === 1)
      return [
        [5, '聚热'],
        [12, '抬升'],
        [13, '取消'],
        [16.25, '肩火熄灭'],
        [23, '清场'],
      ];
    if (s.skill === 2 && s.route === 2)
      return [
        [18.5, '抬升'],
        [20, '回压'],
        [30, '外扩'],
        [34, '停场'],
        [44, '清场'],
      ];
    return s.skill === 0
      ? s.route === 2
        ? [
            [179, '未登记'],
            [184, '末发'],
            [185, '关窗'],
            [184 + delay, '末点爆发'],
            [185 + delay, '清场'],
          ]
        : [
            [24, '收声'],
            [34, '临界'],
            [35, '开窗'],
            [37, '上提'],
            [48, '持续'],
            [55, '首点'],
            [55 + delay, '引爆'],
            [185, '关闭'],
          ]
      : s.skill === 1
        ? [
            [w - 2, '收圈'],
            [w, '接通'],
            [w + 1, '受力'],
            [w + 2, '绷直'],
            [w + 8, '检查断路'],
            [w + 20, '撤链'],
            [w + 22, '碎扣'],
          ]
        : [
            [5, '聚热'],
            [13, '升腾'],
            [18.5, '烈焰'],
            [20, '回压'],
            [21.5, '离身'],
            [35, '火墙'],
            [52, '余烬'],
          ];
  }
  return { s, marks, duration, info: spec[skill] };
}
function pulses(skill) {
  const spec = [
    {
      color: '#ceafff',
      view: ['全场', '俯视', '低侧', '第一人称', '近景', '侧面'],
      route: ['场心上浮', '迟入离场', '头顶受阻', '主目标失效', '多人入场'],
      preset: ['30+40刻', '持续10刻', '零抬升', '长预警60刻'],
      default: 2,
      desc: '六翼在生效时翻起，变白时仍有抬升；场地关闭后才落下。',
    },
    {
      color: '#ffce72',
      view: ['斜视', '顶视', '低侧', '第一人称', '近景'],
      route: ['完整四跳', '首锁失效', '第二跳伤害受阻', '仅一人', '首跳遮挡', '密集短跳'],
      preset: ['两刻一跳', '五刻一跳', '零前摇一刻一跳'],
      default: 0,
      desc: '只标首锁。选中的一跳立即接通，细枝先灭。选中不表示伤害成功。',
    },
    {
      color: '#ffb167',
      view: ['斜俯', '贴地', '第一人称', '顶视', '跟拍'],
      route: ['步行过四波', '柱后', '遇阻中断', '双人站定'],
      preset: ['18格·40刻', '12格·40刻', '18格·36刻'],
      default: 0,
      desc: '实线标当前危险弧的两端，内侧短刻线预告下一波。两处空白为通道。旧稿与新稿时长不同。',
    },
    {
      color: '#c3e890',
      view: ['斜俯', '贴地', '第一人称', '顶视', '跟拍'],
      route: ['站立与连跳', '高度临界', '柱后', '中断', '外缘连跳', '近心起跳'],
      preset: ['18格·22刻', '12格·22刻', '18格·24刻'],
      default: 1,
      desc: '每波出发前收束一组绿光。低墙抵达脚下时已跳起；外缘只判一次，余雾不再判定。',
    },
    {
      color: '#ffba73',
      view: ['斜俯', '顶视', '低位', '第一人称中心', '第一人称界内', '第一人称界外'],
      route: ['中心站位', '首口站位', '免疫示意', '空场', '首口步行离开'],
      preset: ['12刻·3.2格', '12刻·0.25格', '12刻·8格', '15刻·3.2格', '5刻·现行间隔'],
      default: 0,
      desc: '亮口的两束引信相向烧尽。新旧默认同为 12 刻，旧稿引信只在末 5 刻缩短。可选 5 / 15 刻。',
    },
    {
      color: '#d7b6ff',
      view: ['斜俯', '低位', '第一人称', '俯视', '远距', '背视', '侧面'],
      route: ['依次推击', '柱后', '双场错时', '中断', '近中远三点'],
      preset: ['20格·间隔15刻', '14格·间隔20刻'],
      default: 5,
      desc: '四刻推至外缘。短光示意几何接触：旧稿整片同时触发，新稿随波触发。仅供时序核对。',
    },
  ];
  const init = {
    skill: 0,
    tick: 0,
    route: 0,
    view: 2,
    preset: 0,
    day: 0,
    quiet: 0,
    lighting: 1,
    wall: 0,
    body: 1,
    old: 0,
    playing: true,
    rate: 12,
    abort: 0,
  };
  const s = { ...init, skill };
  s.view = spec[skill].default;
  function plan() {
    const { skill: k, preset: p, route: r, old } = s;
    if (k === 0) {
      const a = p === 3 ? 60 : 30,
        b = a + (p === 1 ? 10 : 40);
      return [
        b + 6,
        [
          [a - 5, '预警'],
          [a, '首判'],
          [a + 2, '翻起'],
          [b - 10, '末十刻'],
          [b - 0.5, '仍上浮'],
          [b, '恢复'],
          [b + 3, '落屑'],
        ],
      ];
    }
    if (k === 1) {
      const a = p === 2 ? 0 : 15,
        d = [2, 5, 1][p];
      if ([1, 3, 4].includes(r))
        return [
          a + 3 * d + 12,
          [
            [a - 8, '锁定'],
            [r === 1 ? Math.min(8, Math.max(0, a - 1)) : a, ['', '失效', '', '首跳', '被挡'][r]],
            [a + 5, '无后续'],
          ],
        ];
      return [
        a + 3 * d + 12,
        [
          [a - 3, '首锁'],
          ...[0, 1, 2, 3].map((i) => [a + i * d, '第 ' + (i + 1) + ' 跳']),
          [a + d * 0.72, '分枝收束'],
          [a + 3 * d + 4, '熄灭'],
        ],
      ];
    }
    if (k < 4) {
      const dr = k === 2,
        a = dr ? (old ? 35 : 65) : 30,
        d = old ? 15 : dr ? (p === 2 ? 36 : 40) : p === 2 ? 24 : 22,
        R = p === 1 ? 12 : 18,
        travel = Math.ceil(R / (old ? 0.6 : dr ? 0.4 : 2 / 3)),
        e = a + 3 * d + travel + (old || dr ? 3 : 1);
      if (r === (dr ? 2 : 3))
        return [
          a + 31,
          [
            [a - 8, '预读'],
            [a, '首波'],
            [a + 24, '中断'],
          ],
        ];
      return [
        e + 10,
        [
          [a - 8, '预读'],
          ...[0, 1, 2, 3].map((i) => [a + i * d, '第 ' + (i + 1) + ' 波']),
          [a + (dr ? 20 : Math.ceil((r === 4 ? R : r === 5 ? 0.55 : 7.8) / (old ? 0.6 : 2 / 3))), '首波过身'],
          [e - 1, '末判'],
          [e, '余浪'],
        ],
      ];
    }
    if (k === 4) {
      const d = [12, 12, 12, 15, 5][p];
      return [
        35 + 3 * d + 8,
        [
          [35 - d, '引信'],
          [34, '引爆前'],
          ...[0, 1, 2, 3].map((i) => [35 + i * d, '第 ' + (i + 1) + ' 口']),
          [35 + 3 * d + 4, '合拢'],
        ],
      ];
    }
    const a = p ? 24 : 30,
      d = p ? 20 : 15;
    if (r === 3)
      return [
        a + d + 10,
        [
          [a - 4, '预警'],
          [a, '首区'],
          [a + d, '二区'],
          [a + d + 3, '中断'],
        ],
      ];
    return [
      a + d * 3 + 11 + (r === 2 ? 8 : 0),
      [
        [a - 4, '预闪'],
        [a, '首区'],
        [a + 1, '近段'],
        [a + 2, '中段'],
        [a + 4, '触边'],
        ...[1, 2, 3].map((i) => [a + i * d, '第 ' + (i + 1) + ' 区']),
      ],
    ];
  }
  function duration() {
    return plan()[0];
  }
  function marks() {
    return plan()[1]
      .sort((a, b) => a[0] - b[0])
      .filter((x, i, a) => i === 0 || x[0] !== a[i - 1][0]);
  }
  return { s, marks, duration, info: spec[skill] };
}
export function action(stage, index) {
  const { s, marks, duration, info } = index < 3 ? casting(index) : pulses(index - 3);
  return {
    state: s,
    render: () => stage.sample(s),
    check: stage.check,
    endTick: duration,
    marks,
    info: () => ({ views: info.view, scenarios: info.route, options: info.preset, fact: info.desc }),
  };
}
