/* =====================================================================
   Weather Wardrobe Engine · 天气穿搭规则引擎
   九档温度带 + 场景/风格加权 + 天气修正 + 三套变体生成
   同一套逻辑被网页平台与 weather-outfit 技能复用
   ===================================================================== */
(function (global) {
  'use strict';

  /* ---------- 九档温度带（以体感温度为准） ---------- */
  var TIERS = [
    { id: 0, lo: -99, hi: -1,  name: '严寒', fit: '三层叠穿，外面再裹一层',  note: '暴露在室外超过 20 分钟就要靠帽子手套' },
    { id: 1, lo: -1,  hi: 5,   name: '很冷', fit: '内薄外厚，线条要收',      note: '羽绒别选太蓬，短款更利落' },
    { id: 2, lo: 5,   hi: 11,  name: '冷',   fit: '上深下深，用鞋提亮',      note: '大衣配短靴，是一年里最好穿的组合' },
    { id: 3, lo: 11,  hi: 16,  name: '凉',   fit: '里浅外深，敞开穿',        note: '这一档最考验层次，别把自己裹成一块' },
    { id: 4, lo: 16,  hi: 20,  name: '微凉', fit: '上宽下窄，显高',          note: '外套能脱才是关键，室内往往比室外热' },
    { id: 5, lo: 20,  hi: 24,  name: '舒适', fit: '上浅下深，最稳',          note: '全天气温最友好的时候，可以试试亮色' },
    { id: 6, lo: 24,  hi: 28,  name: '温热', fit: '卷起袖口露手腕',          note: '面料比款式重要，纯棉亚麻优先' },
    { id: 7, lo: 28,  hi: 32,  name: '炎热', fit: '下装短一点，上装松一点',  note: '浅色反光，深色吸热，别穿全黑出门' },
    { id: 8, lo: 32,  hi: 999, name: '酷热', fit: '越少层越好，靠版型取胜',  note: '露肤是最好的散热，但记得补防晒' }
  ];

  var SCENES = [
    { key: 'commute', label: '通勤' },
    { key: 'class',   label: '上课' },
    { key: 'date',    label: '约会' },
    { key: 'sport',   label: '运动' },
    { key: 'formal',  label: '正式' },
    { key: 'home',    label: '居家' }
  ];

  var STYLES = [
    { key: 'minimal', label: '简约' },
    { key: 'smart',   label: '通勤' },
    { key: 'street',  label: '街头' },
    { key: 'preppy',  label: '学院' },
    { key: 'soft',    label: '温柔' }
  ];

  var KINDS = [
    { key: 'clear',    label: '晴' },
    { key: 'cloudy',   label: '多云' },
    { key: 'overcast', label: '阴' },
    { key: 'rain',     label: '雨' },
    { key: 'snow',     label: '雪' },
    { key: 'storm',    label: '雷阵雨' },
    { key: 'fog',      label: '雾' }
  ];

  /* ---------- 单品池 ----------
     n 名称 / c 配色 / t 适穿温度带 / s 场景加分 / y 风格加分
     flags: wp 防水 · sun 防晒 · cold 保暖件 · nocold 不保暖
  ---------------------------------- */
  var POOL = {
    top: [
      { n: '高领羊绒衫',        c: '#A8998A', t: [0, 1], s: ['commute', 'formal'], y: ['minimal', 'smart'] },
      { n: '加绒保暖内衣',      c: '#E6E1D8', t: [0, 1], s: ['commute', 'class'],   y: [] },
      { n: '厚羊毛衫',          c: '#7E6E5E', t: [0, 1, 2], s: ['commute', 'date'], y: ['preppy', 'soft'] },
      { n: '摇粒绒半拉链',      c: '#9AA08C', t: [1, 2], s: ['class', 'home'],      y: ['street'] },
      { n: '圆领针织衫',        c: '#8C8578', t: [2, 3], s: ['commute', 'date'],    y: ['soft', 'minimal'] },
      { n: '免烫衬衫',          c: '#FBFAF6', t: [2, 3, 4, 5, 6], s: ['formal', 'commute'], y: ['smart', 'minimal'] },
      { n: '高领打底',          c: '#3D3A35', t: [2, 3], s: ['commute'],            y: ['minimal'] },
      { n: '高领细针织',        c: '#6B6257', t: [2, 3, 4], s: ['formal', 'commute'], y: ['smart', 'minimal'] },
      { n: '长袖衬衫',          c: '#F2EFE6', t: [3, 4], s: ['commute', 'class'],    y: ['smart', 'preppy'] },
      { n: '薄针织开衫',        c: '#C9BEAC', t: [3, 4], s: ['date', 'class'],       y: ['soft'] },
      { n: '条纹长袖T',         c: '#E8E4DA', t: [3, 4, 5], s: ['class', 'home'],    y: ['preppy', 'street'] },
      { n: '纯棉长袖T',         c: '#EFEBE0', t: [4, 5, 6], s: ['class', 'home'],    y: ['minimal'] },
      { n: '亚麻衬衫',          c: '#D9CFBB', t: [5, 6], s: ['date', 'commute'],     y: ['soft', 'minimal'] },
      { n: '薄棉Polo',          c: '#C7CFC4', t: [5, 6], s: ['commute', 'formal'],   y: ['smart', 'preppy'] },
      { n: 'POLO衫',            c: '#B9C0B2', t: [6, 7], s: ['commute', 'formal'],   y: ['smart', 'preppy'] },
      { n: '短袖衬衫',          c: '#E7E1D2', t: [6, 7], s: ['date', 'class'],       y: ['soft', 'street'] },
      { n: '棉质短袖T',         c: '#F4F1E8', t: [6, 7, 8], s: ['class', 'home'],    y: ['minimal', 'street'] },
      { n: '速干运动T恤',       c: '#3E4A46', t: [4, 5, 6, 7, 8], s: ['sport'],      y: [], only: ['sport'] },
      { n: '速干长袖防晒衣',    c: '#E0DDD2', t: [4, 5, 6], s: ['sport'],         y: [], only: ['sport'], flags: ['sun'] },
      { n: '亚麻运动背心',      c: '#D8CFC0', t: [7, 8], s: ['sport'],            y: [], only: ['sport'] },
      { n: '亚麻短袖衬衫',      c: '#E3D9C4', t: [7, 8], s: ['date', 'commute'],     y: ['soft', 'minimal'] },
      { n: '真丝背心',          c: '#D6C4B0', t: [8], s: ['date'],                  y: ['soft'] },
      { n: '免烫短袖衬衫',      c: '#FFFFFF', t: [7, 8], s: ['formal'],           y: ['smart'] },
      { n: '卫衣',              c: '#B0B3A4', t: [4, 5, 6], s: ['home', 'class'],    y: ['street'] }
    ],
    bottom: [
      { n: '加绒打底裤',        c: '#3A3732', t: [0, 1], s: ['commute'],            y: [] },
      { n: '厚毛呢阔腿裤',      c: '#5B544C', t: [0, 1], s: ['commute'],            y: ['smart'] },
      { n: '加厚西装裤',        c: '#3F3D3A', t: [0, 1], s: ['formal', 'commute'], y: ['smart'] },
      { n: '加绒直筒牛仔裤',    c: '#3F4A5A', t: [1, 2], s: ['class', 'commute'],    y: ['street'] },
      { n: '羊毛西裤',          c: '#4A4A48', t: [1, 2, 3], s: ['formal', 'commute'], y: ['smart'] },
      { n: '直筒长裤',          c: '#6B6357', t: [2, 3], s: ['commute', 'class'],    y: ['minimal'] },
      { n: '针织长裙',          c: '#9C8B78', t: [2, 3, 4], s: ['date'],            y: ['soft'] },
      { n: '微弹直筒牛仔',      c: '#5A6472', t: [3, 4, 5], s: ['class', 'home'],    y: ['street'] },
      { n: '直筒休闲长裤',      c: '#7A7266', t: [3, 4, 5], s: ['class', 'commute'], y: ['minimal'] },
      { n: 'A字半身裙',         c: '#C0AE97', t: [4, 5, 6], s: ['date'],            y: ['soft', 'preppy'] },
      { n: '阔腿西装裤',        c: '#4E4B46', t: [4, 5, 6], s: ['formal', 'commute'], y: ['smart'] },
      { n: '九分直筒裤',        c: '#6E6A62', t: [5, 6, 7], s: ['commute', 'class'], y: ['minimal', 'smart'] },
      { n: '薄款半身短裙',      c: '#CBB79F', t: [6, 7], s: ['date'],               y: ['soft'] },
      { n: '薄阔腿裤',          c: '#A79C8C', t: [6, 7, 8], s: ['class', 'commute'],    y: ['minimal'] },
      { n: '亚麻阔腿裤',        c: '#CFC4AE', t: [8], s: ['commute', 'date'],       y: ['soft', 'minimal'] },
      { n: '百褶短裙',          c: '#D8C7B0', t: [7, 8], s: ['date', 'class'],       y: ['preppy', 'soft'] },
      { n: '亚麻短裤',          c: '#D5CBB8', t: [7, 8], s: ['home', 'class'],       y: ['minimal'] },
      { n: '运动短裤',          c: '#2F3A3F', t: [5, 6, 7, 8], s: ['sport'],        y: [], only: ['sport'] },
      { n: '瑜伽紧身裤',        c: '#3B4247', t: [4, 5, 6, 7, 8], s: ['sport'],      y: [], only: ['sport'] },
      { n: '薄款西装裤',        c: '#4A4A48', t: [7, 8], s: ['formal', 'commute'],   y: ['smart'] },
      { n: '家居束脚裤',        c: '#B6B2A6', t: [2, 3, 4, 5, 6], s: ['home'],       y: [] }
    ],
    outer: [
      { n: '长款羽绒服',        c: '#2E2C2A', t: [0, 1], s: ['commute', 'class'],    y: ['minimal'], flags: ['cold'] },
      { n: '派克大衣',          c: '#4A4E44', t: [0, 1], s: ['commute'],            y: ['street'], flags: ['cold', 'wp'] },
      { n: '短款羽绒服',        c: '#3B3835', t: [1, 2], s: ['commute', 'class'],    y: ['street'], flags: ['cold'] },
      { n: '羊毛大衣',          c: '#8A7A67', t: [1, 2, 3], s: ['commute', 'formal'], y: ['smart', 'minimal'], flags: ['cold'] },
      { n: '双面呢短外套',      c: '#6B6257', t: [2, 3], s: ['date', 'commute'],     y: ['soft'] },
      { n: '修身西装外套',      c: '#3B3835', t: [2, 3, 4], s: ['formal', 'commute'], y: ['smart'], flags: ['cold'] },
      { n: '卡其风衣',          c: '#BFAE94', t: [3, 4], s: ['commute', 'date'],     y: ['smart', 'minimal'] },
      { n: '工装夹克',          c: '#7A7358', t: [3, 4], s: ['class', 'home'],       y: ['street'] },
      { n: '牛仔外套',          c: '#6E7B8B', t: [3, 4, 5], s: ['class', 'date'],    y: ['street', 'preppy'] },
      { n: '薄西装外套',        c: '#5B5B57', t: [4, 5, 6], s: ['formal', 'commute'], y: ['smart', 'minimal'] },
      { n: '针织开衫',          c: '#C4B7A3', t: [4, 5], s: ['date', 'home'],        y: ['soft'] },
      { n: '防晒衬衫外套',      c: '#E4E0D2', t: [5, 6, 7], s: ['class', 'commute'],  y: ['minimal'], flags: ['sun'] },
      { n: '轻量防风壳',        c: '#8D9A94', t: [4, 5, 6], s: ['sport', 'home'],     y: [], flags: ['wp'] }
    ],
    shoes: [
      { n: '雪地靴',            c: '#8A6F52', t: [0, 1], s: ['commute'],            y: [], flags: ['cold', 'wp'] },
      { n: '加绒切尔西靴',      c: '#3A3330', t: [0, 1, 2], s: ['commute', 'date'],  y: ['minimal'], flags: ['cold'] },
      { n: '皮质短靴',          c: '#4A3B31', t: [1, 2, 3], s: ['commute', 'date'],  y: ['smart', 'soft'], flags: ['wp'] },
      { n: '乐福鞋',            c: '#5C4A3A', t: [2, 3, 4, 5, 6, 7], s: ['formal', 'commute'], y: ['preppy', 'smart'] },
      { n: '工装靴',            c: '#6B5A44', t: [3, 4], s: ['class', 'home'],       y: ['street'], flags: ['wp'] },
      { n: '牛津鞋',            c: '#3A3330', t: [1, 2, 3, 4], s: ['formal'],      y: ['smart'] },
      { n: '小白鞋',            c: '#F7F6F2', t: [3, 4, 5, 6, 7], s: ['class', 'date'], y: ['minimal', 'soft'] },
      { n: '帆布鞋',            c: '#E9E4D6', t: [4, 5, 6, 7], s: ['class', 'home'], y: ['street', 'preppy'] },
      { n: '德训鞋',            c: '#C9C3B4', t: [5, 6, 7], s: ['commute', 'date'],  y: ['minimal', 'smart'] },
      { n: '轻量跑鞋',          c: '#3E4A46', t: [3, 4, 5, 6, 7, 8], s: ['sport'],    y: [], only: ['sport'] },
      { n: '皮质凉拖',          c: '#6E5A45', t: [6, 7, 8], s: ['home', 'date'],     y: ['soft'] },
      { n: '凉鞋',              c: '#8A6E52', t: [7, 8], s: ['date', 'home'],        y: ['soft', 'minimal'] },
      { n: '雨靴',              c: '#46524E', t: [3, 4, 5, 6, 7], s: [],              y: [], flags: ['wp'], needRain: true }
    ],
    acc: [
      { n: '羊绒围巾',          c: '#8E8272', t: [0, 1, 2], s: ['commute', 'date'],  y: ['soft'], flags: ['cold'] },
      { n: '皮手套',            c: '#3A3330', t: [0, 1], s: ['commute'],            y: [], flags: ['cold'] },
      { n: '针织帽',            c: '#5A5348', t: [0, 1], s: ['class', 'home'],       y: ['street'], flags: ['cold'] },
      { n: '丝巾',              c: '#B8705A', t: [3, 4, 5], s: ['date', 'formal'],   y: ['soft', 'smart'] },
      { n: '帆布托特包',        c: '#C9BEAC', t: [2, 3, 4, 5, 6, 7, 8], s: ['class', 'commute'], y: ['minimal', 'preppy'] },
      { n: '皮质腋下包',        c: '#4A3B31', t: [2, 3, 4, 5, 6, 7, 8], s: ['date', 'formal'], y: ['smart', 'soft'] },
      { n: '金属细项链',        c: '#C8A87C', t: [4, 5, 6, 7, 8], s: ['date', 'formal'], y: ['minimal', 'soft'] },
      { n: '金属耳环',          c: '#C8A87C', t: [4, 5, 6, 7, 8], s: ['date'],       y: ['soft', 'street'] },
      { n: '渔夫帽',            c: '#D5C8AE', t: [5, 6, 7], s: ['class', 'date'],    y: ['street', 'preppy'] },
      { n: '墨镜',              c: '#2E2C2A', t: [6, 7, 8], s: ['date', 'commute'],  y: ['street'], flags: ['sun'] },
      { n: '折叠伞',            c: '#5C6B66', t: [0, 1, 2, 3, 4, 5, 6, 7, 8], s: [],  y: [], flags: ['rain'] },
      { n: '运动腰包',          c: '#3E4A46', t: [3, 4, 5, 6, 7, 8], s: ['sport'], y: [], only: ['sport'] }
    ]
  };

  var VARIANT_META = [
    { key: 'steady', name: '稳妥', desc: '基础款打底，闭眼穿也不会错' },
    { key: 'balance', name: '平衡', desc: '一个亮点，其余留白' },
    { key: 'bold', name: '出彩', desc: '把层次和比例都调一调' }
  ];

  var CAT_LABEL = { top: '内搭', outer: '外层', bottom: '下装', shoes: '鞋履', acc: '配饰' };

  function getTier(t) {
    for (var i = 0; i < TIERS.length; i++) {
      if (t >= TIERS[i].lo && t < TIERS[i].hi) return TIERS[i];
    }
    return t < -1 ? TIERS[0] : TIERS[8];
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function scoreItem(item, ctx, cat) {
    var s = 0;
    if (item.s && item.s.indexOf(ctx.scene) > -1) s += 6;
    if (item.y && item.y.indexOf(ctx.style) > -1) s += 4;
    if (ctx.style === 'street' && item.c && isDark(item.c)) s += 1;
    // 雨天优先防水鞋，雪天优先保暖防水
    if (ctx.kind === 'rain' || ctx.kind === 'storm' || ctx.kind === 'snow') {
      if (has(item, 'wp')) s += 8;
      if (has(item, 'cold') && !has(item, 'wp')) s -= 7;   // 雨雪天别穿羊毛大衣
      if (!has(item, 'wp')) {
        if (cat === 'shoes') s -= 6;                       // 雨天别穿不防水的鞋
        else if (cat === 'outer') s -= 4;
      }
    }
    if (ctx.kind === 'clear' && ctx.tier >= 6 && has(item, 'sun')) s += 4;
    if (ctx.tier <= 1 && has(item, 'cold')) s += 2;
    return s;
  }

  function has(item, f) { return !!(item.flags && item.flags.indexOf(f) > -1); }

  function isDark(hex) {
    var c = hex.replace('#', '');
    if (c.length !== 6) return false;
    var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    return (r * 0.299 + g * 0.587 + b * 0.114) < 110;
  }

  var WET = { rain: 1, storm: 1, snow: 1 };

  function plausible(i, ctx) {
    if (i.t.indexOf(ctx.tier) === -1) return false;
    if (i.only && i.only.indexOf(ctx.scene) === -1) return false;
    if (i.needRain && !WET[ctx.kind]) return false;
    if (has(i, 'rain') && !WET[ctx.kind]) return false;
    return true;
  }

  /* 运动 / 正式这类场景不允许串味：只在场景专属单品里选 */
  function sceneStrict(i, ctx, cat) {
    if (ctx.scene === 'sport') {
      if (cat === 'acc') return has(i, 'sun') || has(i, 'rain') || !!(i.s && i.s.indexOf('sport') > -1);
      return !!(i.s && i.s.indexOf('sport') > -1);
    }
    if (ctx.scene === 'formal') {
      return !!(i.s && i.s.indexOf('formal') > -1);
    }
    return true;
  }

  function scored(cat, ctx, rng) {
    var base = POOL[cat].filter(function (i) { return plausible(i, ctx); });
    var strict = base.filter(function (i) { return sceneStrict(i, ctx, cat); });
    var list = strict.length ? strict : base;          // 严格池为空时回退，避免无款可选
    ctx.strictUsed = !!(strict.length && strict.length < base.length);
    var withScore = list.map(function (i) { return { i: i, s: scoreItem(i, ctx, cat) + rng() * 1.6 }; });
    withScore.sort(function (a, b) { return b.s - a.s; });
    return withScore;
  }

  /* 取「高分档」：分数相近的才允许轮换，避免为凑三套而给出不合理单品 */
  function band(arr, minCount, noPad) {
    if (!arr.length) return [];
    var max = arr[0].s;
    var out = arr.filter(function (x) { return x.s >= max - 2.8; }).map(function (x) { return x.i; });
    if (noPad) return out;
    var k = 1;
    while (out.length < (minCount || 3) && k < arr.length) {
      if (out.indexOf(arr[k].i) === -1) out.push(arr[k].i);
      k++;
    }
    return out;
  }

  function at(list, i) { return list.length ? list[i % list.length] : null; }

  function build(opts) {
    opts = opts || {};
    var feel = typeof opts.feel === 'number' ? opts.feel : 22;
    var tier = getTier(feel);
    var ctx = {
      tier: tier.id,
      scene: opts.scene || 'commute',
      style: opts.style || 'minimal',
      kind: opts.kind || 'clear'
    };
    var seed = (opts.seed || 1) * 7919 + tier.id * 131 + ctx.scene.length * 17 + ctx.style.length * 7;
    var rng = mulberry32(seed);

    var strict = (ctx.scene === 'sport' || ctx.scene === 'formal');
    var bTop = band(scored('top', ctx, rng), 3, strict);
    var bBottom = band(scored('bottom', ctx, rng), 3, strict);
    var bOuter = band(scored('outer', ctx, rng), 3, strict);
    var bShoes = band(scored('shoes', ctx, rng), 3, strict);
    var bAcc = band(scored('acc', ctx, rng), 5, strict);

    var variants = VARIANT_META.map(function (meta, vi) {
      var outer;
      if (tier.id >= 7) {
        outer = { n: '不穿外套', c: null, flags: [] };
      } else {
        outer = at(bOuter, vi) || { n: '不穿外套', c: null, flags: [] };
      }
      var items = {
        top: at(bTop, vi),
        outer: outer,
        bottom: at(bBottom, vi),
        shoes: at(bShoes, vi),
        acc: (function () {
          var a = [at(bAcc, vi), at(bAcc, vi + 1)].filter(Boolean);
          return a.length === 2 && a[0].n === a[1].n ? a.slice(0, 1) : a;
        })()
      };
      // 运动场景不戴项链/耳环
      if (ctx.scene === 'sport') {
        items.acc = items.acc.filter(function (a) { return a.n !== '金属细项链' && a.n !== '金属耳环'; });
      }
      return {
        key: meta.key,
        name: meta.name,
        desc: meta.desc,
        tagline: taglineFor(tier, ctx),
        items: items,
        palette: paletteOf(items)
      };
    });

    return {
      tier: tier,
      scene: ctx.scene,
      style: ctx.style,
      kind: ctx.kind,
      feel: feel,
      variants: variants,
      tips: tipsFor(tier, ctx, opts)
    };
  }

  function taglineFor(tier, ctx) {
    var sceneLabel = '';
    SCENES.forEach(function (s) { if (s.key === ctx.scene) sceneLabel = s.label; });
    var head = { commute: '出门一整天都体面', class: '坐一天也不难受', date: '让人多看一眼',
                 sport: '动起来不闷汗', formal: '不出错是第一位', home: '舒服到不想换' }[ctx.scene] || '';
    return tier.fit + '，' + (head || '全天好穿');
  }

  function paletteOf(items) {
    var list = [];
    ['top', 'outer', 'bottom', 'shoes'].forEach(function (k) {
      if (items[k] && items[k].c) list.push(items[k].c);
    });
    (items.acc || []).forEach(function (a) { if (a.c) list.push(a.c); });
    return list.slice(0, 5);
  }

  function tipsFor(tier, ctx, opts) {
    var tips = [];
    if (typeof opts.tempMax === 'number' && typeof opts.tempMin === 'number') {
      var gap = opts.tempMax - opts.tempMin;
      if (gap >= 8) tips.push('今天温差 ' + Math.round(gap) + '℃，早晚和中午是两套穿法，外套要能脱。');
      if (typeof opts.apparent === 'number' && typeof opts.temp === 'number' && Math.abs(opts.apparent - opts.temp) >= 3) {
        tips.push('体感比气温' + (opts.apparent < opts.temp ? '低 ' : '高 ') + Math.abs(Math.round(opts.apparent - opts.temp)) + '℃，按体感穿衣。');
      }
    }
    if (ctx.kind === 'rain' || ctx.kind === 'storm') tips.push('有雨：鞋要防水，别穿拖地阔腿裤，伞放包里。');
    if (ctx.kind === 'snow') tips.push('有雪：鞋底要防滑，裤脚收口，外层防水。');
    if (ctx.kind === 'clear' && tier.id >= 6) tips.push('日晒强：帽子和墨镜比防晒霜更直接。');
    if (tier.id >= 5 && tier.id <= 6) tips.push('办公室空调通常比室外低 5℃，包里塞一件薄开衫。');
    if (ctx.scene === 'sport') tips.push('运动别穿纯棉，出汗后贴身发冷。');
    if (ctx.scene === 'formal') tips.push('正式场合配饰做减法，一身别超过两件。');
    tips.push(tier.note + '。');
    tips.push('配色守则：全身三色以内，其中一个是黑白灰米。');
    return tips;
  }

  var api = {
    TIERS: TIERS, SCENES: SCENES, STYLES: STYLES, KINDS: KINDS,
    POOL: POOL, CAT_LABEL: CAT_LABEL, VARIANT_META: VARIANT_META,
    getTier: getTier, build: build
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WW = api;
})(typeof window !== 'undefined' ? window : this);
