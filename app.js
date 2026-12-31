/* 用推 · 种草投放资产库 — 基于乐纯UI v1.1（版式参照案例笔记库 LC-8420：小红书卡片 + 笔记详情） */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var fmt = function (n) {
    if (n == null || n === '' || isNaN(Number(n))) return '—';
    n = Number(n);
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return n.toLocaleString('en-US');
  };
  var fmtRaw = function (n, dec) {
    if (n == null || n === '' || isNaN(Number(n))) return '';
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: dec == null ? 2 : dec });
  };
  var fmtCpm = function (v) {
    if (v == null || v === '' || isNaN(Number(v))) return '';
    return (Math.round(Number(v) * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
  };
  var fmtDur = function (s) {
    if (s == null || s === '') return '';
    s = Number(s);
    if (!s) return '';
    if (s > 1000) s = Math.round(s / 1000);
    if (s >= 60) return Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
    return Math.round(s) + '秒';
  };
  var firstName = function (s) {
    var t = String(s || '').replace(/^[@#\s]+/, '').trim();
    return t ? Array.from(t)[0] : '素';
  };
  var COVER_COLORS = ['#f2ece2', '#e7f0e9', '#e9eef6', '#f5e9ec', '#efeaf5', '#f1f0e4', '#e6eeee', '#f3ede8'];
  var colorOf = function (a) {
    var seed = String(a.sku || a.product || a.platform || '内容');
    var code = 0;
    for (var i = 0; i < seed.length; i++) code += seed.codePointAt(i);
    return COVER_COLORS[code % COVER_COLORS.length];
  };
  var siteBase = function () {
    return location.origin + location.pathname.replace(/[^\/]*$/, '');
  };

  var LS_KEY = 'ytal-v03-state';
  var DATA = null, ROWS = [], ROW_BY_ID = {}, AI_DATA = { items: [], meta: { categories: [] } }, CASE_DATA = { items: [], meta: {} }, sourceOpen = true, aiCat = 'all';
  var STATE = {
    q: '', type: '', sku: '', month: '', channel: '', direction: '',
    boardTab: 'all', dir: 'source-published', sideTab: 'sku', rankTab: 'hot', sort: 'hot', selected: null, favs: {}
  };

  var SORTS = [
    ['hot', '点赞最多', function (a) { return Number(a._like) || 0; }],
    ['new', '最新发布', function (a) { return String(a.date || ''); }],
    ['pv', '曝光最高', function (a) { return Number(a.pv) || 0; }],
    ['cost', '费用最高', function (a) { return Number(a.cost) || 0; }],
    ['saved', '收藏最多', function (a) { return Number(a._collect) || 0; }]
  ];
  var SORT_DEF = {};
  SORTS.forEach(function (s) { SORT_DEF[s[0]] = s; });

  function saveState() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        q: STATE.q, type: STATE.type, sku: STATE.sku, month: STATE.month, channel: STATE.channel,
        direction: STATE.direction, boardTab: STATE.boardTab, dir: STATE.dir, sideTab: STATE.sideTab,
        rankTab: STATE.rankTab, sort: STATE.sort, favs: STATE.favs
      }));
    } catch (e) {}
  }
  function loadState() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!s || typeof s !== 'object') return;
      ['q', 'type', 'sku', 'month', 'channel', 'direction', 'boardTab', 'dir', 'sideTab', 'rankTab', 'sort'].forEach(function (k) {
        if (typeof s[k] === 'string') STATE[k] = s[k];
      });
      if (s.favs && typeof s.favs === 'object') STATE.favs = s.favs;
    } catch (e) {}
  }

  /* ---------------- data load ---------------- */
  function fetchJSON(name) {
    var url = new URL(name, location.href).href + '?t=' + Date.now();
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function showLoading() {
    var sk = '<div class="lc-skel">' + new Array(8).join('<i></i>') + '</div>';
    ['dirList', 'sideList', 'feed', 'rankList'].forEach(function (id) {
      var el = $(id); if (el) el.innerHTML = sk;
    });
    var k = $('kpis');
    if (k) k.innerHTML = new Array(7).join('<div class="kpi"><span class="lab">加载中</span><span class="val">—</span><span class="sub"></span></div>');
    var fc = $('feedCount'); if (fc) fc.textContent = '';
  }
  function showError(msg) {
    var html = '<div class="lc-state err"><div class="t">资产数据加载失败</div><div class="d">' + esc(msg || '网络错误') + '；其他功能不受影响，可稍后重试。</div><div class="x" id="retryBtn">重试</div></div>';
    ['dirList', 'sideList', 'feed', 'rankList'].forEach(function (id) {
      var el = $(id); if (el) { el.classList.add('is-empty'); el.innerHTML = html; }
    });
    var k = $('kpis'); if (k) k.innerHTML = html;
    var retry = $('retryBtn');
    if (retry) retry.onclick = function () { loadAll(); };
  }
  function loadAll() {
    showLoading();
    fetchJSON('data.json').then(function (data) {
      DATA = data;
      return Promise.all([
        fetchJSON('notes.json').catch(function () { return { notes: [] }; }),
        fetchJSON('ai_collection.json').catch(function () { return { items: [], meta: { categories: [] } }; }),
        fetchJSON('cases.json').catch(function () { return { items: [], meta: {} }; })
      ]);
    }).then(function (bundle) {
      var notesDoc = bundle[0], aiDoc = bundle[1], caseDoc = bundle[2];
      AI_DATA = (aiDoc && Array.isArray(aiDoc.items)) ? aiDoc : { items: [], meta: { categories: [] } };
      if (!AI_DATA.meta) AI_DATA.meta = { categories: [] };
      CASE_DATA = (caseDoc && Array.isArray(caseDoc.items)) ? caseDoc : { items: [], meta: {} };
      if (!CASE_DATA.meta) CASE_DATA.meta = {};
      var notesMap = {};
      ((notesDoc && notesDoc.notes) || []).forEach(function (n) { if (n && n.i) notesMap[n.i] = n; });
      if (!DATA || !DATA.rows || !DATA.meta) throw new Error('数据格式错误');
      ROWS = DATA.rows.map(function (r) {
        var n = notesMap[r.id] || {};
        var has = !!n.hasContent;
        var imgs = n.imgs || [];
        var title = (n.t || '').trim() || (r.title || '').trim();
        if (!title) {
          var bits = [r.creator, r.product || r.sku];
          title = bits.filter(Boolean).join(' · ') || r.id;
        }
        var ctype = r.ctype || n.ty || '未标注';
        var tags = (n.tg && n.tg.length) ? n.tg.slice(0, 3) : [r.sku, r.channel].filter(Boolean);
        return Object.assign({}, r, {
          _n: n, _has: has, _imgs: imgs, _title: title, _ctype: ctype,
          _tags: tags,
          _like: (n.l != null ? Number(n.l) : Number(r.likes || 0)) || 0,
          _collect: (n.c != null ? Number(n.c) : Number(r.saves || 0)) || 0,
          _comment: (n.cm != null ? Number(n.cm) : Number(r.comments || 0)) || 0,
          _share: (n.sh != null ? Number(n.sh) : Number(r.interactions || 0)) || 0
        });
      });
      ROW_BY_ID = {};
      ROWS.forEach(function (r) { ROW_BY_ID[r.id] = r; });
      sanitizeState();
      renderAll();
      initScrollbars();
      var m = DATA.meta || {};
      var chip = $('chip');
      if (chip) chip.textContent = (m.version || 'v0.2') + ' · 数据至 ' + (m.asOf || m.generated || '');
      applyHash();
    }).catch(function (err) {
      showError(err && err.message ? err.message : '网络错误');
    });
  }
  function uniqVals(key) {
    var m = {};
    ROWS.forEach(function (r) { var v = r[key]; if (v != null && v !== '') m[v] = 1; });
    return Object.keys(m);
  }
  function sanitizeState() {
    var boards = ['all', 'brand', 'cut', 'video', 'normal', 'content'];
    if (boards.indexOf(STATE.boardTab) < 0) STATE.boardTab = 'all';
    if (['data', 'source-published', 'source-ai', 'pending'].indexOf(STATE.dir) < 0) STATE.dir = 'source-published';
    STATE.boardTab = 'all';
    if (['sku', 'month', 'channel', 'direction'].indexOf(STATE.sideTab) < 0) STATE.sideTab = 'sku';
    if (['hot', 'new', 'dist', 'filter'].indexOf(STATE.rankTab) < 0) STATE.rankTab = 'hot';
    if (!SORT_DEF[STATE.sort]) STATE.sort = 'hot';
    if (['', '视频', '图文'].indexOf(STATE.type) < 0) STATE.type = '';
    if (STATE.sku && uniqVals('sku').indexOf(STATE.sku) < 0) STATE.sku = '';
    if (STATE.month && uniqVals('month').indexOf(STATE.month) < 0) STATE.month = '';
    if (STATE.channel && uniqVals('channel').indexOf(STATE.channel) < 0) STATE.channel = '';
    if (STATE.direction && uniqVals('direction').indexOf(STATE.direction) < 0) STATE.direction = '';
    if (STATE.q) { var q = $('q'); if (q) q.value = STATE.q; }
  }
  function filtersActive() {
    return !!(STATE.q || STATE.type || STATE.sku || STATE.month || STATE.channel || STATE.direction);
  }
  function tabsActive() { return STATE.boardTab !== 'all'; }

  /* ---------------- filtering ---------------- */
  function matchFacets(a, exclude) {
    exclude = exclude || {};
    if (!exclude.sku && STATE.sku && a.sku !== STATE.sku) return false;
    if (!exclude.month && STATE.month && a.month !== STATE.month) return false;
    if (!exclude.channel && STATE.channel && (a.channel || '未标注') !== STATE.channel) return false;
    if (!exclude.direction && STATE.direction && (a.direction || '') !== STATE.direction) return false;
    if (STATE.type && a._ctype !== STATE.type) return false;
    return true;
  }
  function hayOf(a) {
    var n = a._n || {};
    return [a._title, n.m, a.creator, a.product, a.sku, a.direction, a.channel, a.platform, a.id,
      (n.tg || []).join(' '), a._ctype].join(' ').toLowerCase();
  }
  function activeRows() {
    if (STATE.dir === 'data' || STATE.dir === 'source-published') return ROWS;
    return [];
  }
  function dirMeta() {
    if (STATE.dir === 'data') return { name: '达人投放数据', sub: '', empty: '' };
    if (STATE.dir === 'source-published') return { name: '博主已发布内容', sub: '源素材', empty: '该目录内容尚未接入' };
    if (STATE.dir === 'source-ai') return { name: 'AI 全网搜集', sub: '源素材', empty: '该目录内容尚未接入' };
    if (STATE.dir === 'cases') return { name: '案例笔记库', sub: '', empty: '' };
    if (STATE.dir === 'pending') return { name: '待发布成片', sub: '待接入', empty: '该目录内容尚未接入' };
    return { name: '博主已发布内容', sub: '源素材', empty: '' };
  }
  function boardTitleOf() {
    if (STATE.dir === 'data') return '达人投放数据';
    if (STATE.dir === 'source-published') return '源素材 · 博主已发布内容';
    if (STATE.dir === 'source-ai') return '源素材 · AI 全网搜集';
    if (STATE.dir === 'cases') return '案例笔记库';
    if (STATE.dir === 'pending') return '待发布成片';
    return '源素材 · 博主已发布内容';
  }
  function baseRows(exclude) {
    var q = STATE.q.trim().toLowerCase();
    return activeRows().filter(function (a) {
      if (!matchFacets(a, exclude)) return false;
      if (q && hayOf(a).indexOf(q) < 0) return false;
      return true;
    });
  }
  function boardRows(sortKey, ignoreTab) {
    var list = baseRows();
    var tab = STATE.boardTab;
    if (!ignoreTab) {
      if (tab === 'brand') list = list.filter(function (a) { return a.scope === '品牌市场'; });
      else if (tab === 'cut') list = list.filter(function (a) { return a.scope === '切果NOW'; });
      else if (tab === 'video') list = list.filter(function (a) { return a._ctype === '视频'; });
      else if (tab === 'normal') list = list.filter(function (a) { return a._ctype === '图文'; });
      else if (tab === 'content') list = list.filter(function (a) { return a._has; });
    }
    var def = SORT_DEF[sortKey || STATE.sort] || SORTS[0];
    if (def[0] === 'new') {
      list.sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || '')) || (b._like - a._like);
      });
    } else {
      list.sort(function (a, b) {
        var av = def[2](a), bv = def[2](b);
        if (typeof av === 'string' || typeof bv === 'string') return String(bv).localeCompare(String(av)) || (b._like - a._like);
        return (bv - av) || (b._like - a._like);
      });
    }
    return list;
  }

  /* ---------------- render: KPI ---------------- */
  function renderKPIs() {
    var host = $('kpis'); if (!host || !DATA) return;
    var isAI = STATE.dir === 'source-ai';
    var base = isAI ? [] : baseRows();
    var videoN = base.filter(function (a) { return a._ctype === '视频'; }).length;
    var normalN = base.filter(function (a) { return a._ctype === '图文'; }).length;
    var imgN = isAI ? (AI_DATA.items || []).length : base.reduce(function (sum, a) { return sum + (a._imgs ? a._imgs.length : 0); }, 0);
    var clean = !filtersActive();
    var items = [
      ['视频笔记', fmt(videoN), '内容形式：视频', 'video', false],
      ['图文笔记', fmt(normalN), '内容形式：图文', 'normal', false],
      ['图片素材', fmt(imgN), '已入库图片', '', false]
    ];
    host.innerHTML = items.map(function (it) {
      var lab = it[0], val = it[1], sub = it[2], tab = it[3], click = it[4];
      var on = click && STATE.boardTab === tab && clean;
      return '<div class="kpi' + (on ? ' on' : '') + '"' + (click ? ' data-tab="' + tab + '"' : '') + '><span class="lab">' + esc(lab) + '</span><span class="val">' + esc(val) + '</span><span class="sub">' + esc(sub) + '</span></div>';
    }).join('');
    var sc = $('kpiScope');
    if (sc) {
      var dm = dirMeta();
      if (STATE.dir === 'source-ai') {
        sc.textContent = 'AI 全网搜集 · ' + fmt(imgN) + ' 张图';
        sc.onclick = null; sc.style.cursor = 'default';
      } else if (STATE.dir === 'pending') {
        sc.textContent = dm.name + ' · 暂无数据';
        sc.onclick = null; sc.style.cursor = 'default';
      } else {
        sc.textContent = filtersActive() || tabsActive() ? fmt(base.length) + ' 条 · 清除筛选' : fmt(base.length) + (STATE.dir === 'data' ? ' 条数据' : ' 条资产');
        sc.onclick = (filtersActive() || tabsActive()) ? clearFilters : null;
        sc.style.cursor = (filtersActive() || tabsActive()) ? 'pointer' : 'default';
      }
    }
  }

  /* ---------------- render: side directory + facets ---------------- */
  function renderSide() {
    var host = $('dirList'); if (!host || !DATA) return;
    var dm = dirMeta();
    var ds = $('dirScope'); if (ds) ds.textContent = dm.name;
    function itemHtml(d, cls) {
      var on = STATE.dir === d.id;
      var ct = (d.id === 'source-ai') ? fmt((AI_DATA.items || []).length) + ' 张图' : ((d.id === 'cases') ? fmt((CASE_DATA.items || []).length) + ' 条' : ((d.id === 'published' || d.id === 'data' || d.id === 'source-published') ? fmt(d.count) + (d.id === 'source-published' ? ' 张图' : ' 条') : '—'));
      return '<div class="dir-item' + (cls ? ' ' + cls : '') + (on ? ' on' : '') + '"' + (d.toggle ? ' data-dir-toggle="' + d.toggle + '"' : ' data-dir="' + d.id + '"') + '>' +
        '<div class="dir-top"><span class="dir-name">' + esc(d.name) + '</span><span class="dir-ct">' + ct + '</span></div></div>';
    }
    var html = '';
    html += '<div class="dir-group">' + itemHtml({ id: 'source', name: '源素材', sub: '博主已发布内容 / AI 全网搜集', count: 0, toggle: 'source' }, 'dir-parent' + (sourceOpen ? ' open' : ''));
    if (sourceOpen) {
      html += '<div class="dir-children">' +
        itemHtml({ id: 'source-published', name: '博主已发布内容', sub: '已发布博主原始素材', count: ROWS.reduce(function (n, a) { return n + ((a._imgs || []).length || 0); }, 0) }, 'child') +
        itemHtml({ id: 'source-ai', name: 'AI 全网搜集', sub: 'LC-8498 · 已分类素材', count: 0 }, 'child') +
        '</div>';
    }
    html += '</div>';
    html += itemHtml({ id: 'cases', name: '案例笔记库', sub: '', count: 0 });
    html += itemHtml({ id: 'pending', name: '待发布成片', sub: '待接入', count: 0 });
    html += itemHtml({ id: 'data', name: '达人投放数据', sub: '', count: ROWS.length });
    host.innerHTML = html;
    host.classList.remove('is-empty');
  }
  function renderFacets() {
    var host = $('sideList'); if (!host || !DATA) return;
    var key = STATE.sideTab;
    var exclude = {}; exclude[key] = 1;
    var base = baseRows(exclude);
    var counts = {};
    base.forEach(function (a) {
      var v = key === 'channel' ? (a.channel || '未标注') : a[key];
      if (key === 'direction' && !v) return;
      if (v == null || v === '') return;
      counts[v] = (counts[v] || 0) + 1;
    });
    var vals = Object.keys(counts);
    if (key === 'sku' && DATA.meta && DATA.meta.skus) {
      vals = DATA.meta.skus.filter(function (s) { return counts[s]; });
      Object.keys(counts).forEach(function (s) { if (vals.indexOf(s) < 0) vals.push(s); });
    } else if (key === 'month' && DATA.meta && DATA.meta.months) {
      vals = DATA.meta.months.filter(function (m) { return counts[m]; });
    } else {
      vals.sort(function (a, b) { return (counts[b] - counts[a]) || String(a).localeCompare(String(b), 'zh-Hans-CN'); });
    }
    var labelMap = { sku: 'SKU线', month: '月份', channel: '渠道', direction: '内容方向' };
    var total = base.length;
    var cur = STATE[key] || '';
    var rows = '<div class="srow h"><span>' + esc(labelMap[key] || '') + '</span><span class="ct">素材</span></div>';
    rows += '<div class="srow' + (cur === '' ? ' on' : '') + '" data-k=""><span class="nm">全部' + esc(labelMap[key] || '') + '</span><span class="ct">' + fmt(total) + '</span></div>';
    vals.forEach(function (v) {
      rows += '<div class="srow' + (cur === v ? ' on' : '') + '" data-k="' + esc(v) + '" title="' + esc(v) + '"><span class="nm"><i class="' + (counts[v] >= 10 ? 'ok' : '') + '"></i>' + esc(v) + '</span><span class="ct">' + fmt(counts[v]) + '</span></div>';
    });
    host.innerHTML = rows;
    host.classList.remove('is-empty');
  }

  /* ---------------- render: feed ---------------- */
  function coverHtml(a) {
    var imgs = a._imgs || [];
    var hasImg = imgs.length > 0;
    var cover = hasImg
      ? '<img src="' + esc(imgs[0]) + '" alt="" loading="lazy" onerror="this.style.display=\'none\';this.parentElement.classList.add(\'no-img\')">'
      : '';
    var plat = a.platform || '其他';
    var pcls = plat === '小红书' ? 'xhs' : plat === '抖音' ? 'douyin' : plat === '快手' ? 'kuaishou' : plat === '视频号' ? 'weixin' : 'neutral';
    var ptag = '<span class="ptag ' + pcls + '">' + esc(plat) + '</span>';
    var hot = a.hot === '是' ? '<span class="wtag">爆文</span>' : '';
    var vtag = '';
    if (a._ctype === '视频') {
      var dur = a._n && a._n.v ? (a._n.v.d || a._n.v.duration) : null;
      vtag = '<span class="vdur"><svg viewBox="0 0 8 10" aria-hidden="true"><path d="M0 0l8 5-8 5z"/></svg>' + esc(fmtDur(dur) || '视频') + '</span>';
    }
    var noContent = a._has ? '' : '<span class="htag2">未采正文</span>';
    var imgn = imgs.length > 1 ? '<span class="imgn">' + imgs.length + ' 图</span>' : '';
    return '<div class="cover ' + (hasImg ? 'has-img' : 'no-img') + '" style="background:' + colorOf(a) + '">' + cover + ptag + hot + vtag + imgn + noContent +
      '<div class="ph"><div class="ph-top"><i></i>' + esc(a.sku || '未分类') + '</div><div class="ph-txt">' + esc(a._title || '（无标题）') + '</div></div></div>';
  }
  function cpmOf(a) {
    if (a.cpm != null && a.cpm !== '' && !isNaN(Number(a.cpm))) return Number(a.cpm);
    var pv = Number(a.pv) || 0;
    var cost = a.cost;
    if (pv > 0 && cost != null && cost !== '' && !isNaN(Number(cost))) return Number(cost) / pv * 1000;
    return null;
  }
  function fmtCpm2(v) {
    if (v == null || v === '' || isNaN(Number(v))) return '—';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function numTd(v) {
    if (v == null || v === '' || isNaN(Number(v))) return '—';
    return fmtRaw(v, 0);
  }
  function renderDataTable() {
    var wrap = $('dataTableWrap'), table = $('dataTable'), meta = $('dataTableMeta');
    if (!wrap || !table) return;
    var list = baseRows().slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || '')) || String(a.id).localeCompare(String(b.id));
    });
    var fc = $('feedCount'); if (fc) fc.textContent = fmt(list.length) + ' 条';
    if (meta) meta.textContent = '共 ' + fmt(list.length) + ' 条 · 整体CPM = 总费用 / 曝光 × 1000 · 点击行可查看笔记详情';
    if (!list.length) {
      table.innerHTML = '<tbody><tr><td colspan="10"><div class="lc-state"><div class="t">当前筛选下没有数据</div><div class="d">调整筛选或清除搜索关键词后再查看。</div><div class="x" id="dataClear">清除筛选</div></div></td></tr></tbody>';
      var dc = $('dataClear'); if (dc) dc.onclick = clearFilters;
      return;
    }
    var head = '<thead><tr><th>平台</th><th>产品</th><th>发布时间</th><th>博主</th><th class="num">曝光</th><th class="num">阅读</th><th class="num">点赞</th><th class="num">收藏</th><th class="num">评论</th><th class="num">整体CPM</th></tr></thead>';
    var body = list.map(function (a) {
      var product = a.product || a.scope || a.sku || '—';
      return '<tr data-id="' + esc(a.id) + '">' +
        '<td>' + esc(a.platform || '—') + '</td>' +
        '<td class="prod" title="' + esc(product) + '">' + esc(product) + '</td>' +
        '<td class="mono">' + esc(a.date || '—') + '</td>' +
        '<td class="author" title="' + esc(a.creator || '') + '">' + esc(a.creator || '—') + '</td>' +
        '<td class="num">' + esc(numTd(a.pv)) + '</td>' +
        '<td class="num">' + esc(numTd(a.reads)) + '</td>' +
        '<td class="num">' + esc(numTd(a.likes)) + '</td>' +
        '<td class="num">' + esc(numTd(a.saves)) + '</td>' +
        '<td class="num">' + esc(numTd(a.comments)) + '</td>' +
        '<td class="num"><b>' + esc(fmtCpm2(cpmOf(a))) + '</b></td>' +
        '</tr>';
    }).join('');
    table.innerHTML = head + '<tbody>' + body + '</tbody>';
  }
  function galleryTile(a, img, idx, total) {
    var has = !!img;
    var cover = has ? '<img src="' + esc(img) + '" alt="" loading="lazy" onerror="this.style.display=\'none\';this.parentElement.classList.add(\'no-img\')">' : '';
    var badges = '<span class="gbadge">' + esc(a.platform || '其他') + '</span>';
    if (a._ctype === '视频') badges += '<span class="gbadge r">视频</span>';
    else if (total > 1 && idx != null) badges += '<span class="gbadge r">' + (idx + 1) + '/' + total + '</span>';
    else if ((a._imgs || []).length > 1) badges += '<span class="gbadge r">' + (a._imgs || []).length + ' 图</span>';
    return '<article class="gtile' + (has ? '' : ' no-img') + '" data-id="' + esc(a.id) + '" tabindex="0" title="' + esc(a._title || '') + '">' +
      '<div class="gimg" style="background:' + colorOf(a) + '">' + cover + '<div class="gbadges">' + badges + '</div></div>' +
      '<div class="gcap"><b>' + esc(a._title || '（无标题）') + '</b><span>' + esc(a.creator || (a._n && a._n.a) || '未知作者') + (a.date ? ' · ' + esc(a.date) : '') + '</span></div>' +
      '</article>';
  }
  function aiTile(it) {
    var badges = '<span class="gbadge">' + esc(it.sourceLabel || '') + ' · ' + esc(it.author || '') + '</span>' +
      '<span class="gbadge r">img' + String(it.imgIndex != null ? it.imgIndex : 0).padStart(2, '0') + '</span>';
    return '<article class="gtile ai-tile" data-ai="' + esc(it.id) + '" tabindex="0" title="' + esc(it.noteTitle || '') + '">' +
      '<div class="gimg" style="background:#f1f1f1"><img src="' + esc(it.image || '') + '" alt="" loading="lazy"><div class="gbadges">' + badges + '</div></div>' +
      '<div class="gcap"><b>' + esc(it.noteTitle || '') + '</b><span>' + esc(it.topic || '') + (it.noteDate ? ' · ' + esc(it.noteDate) : '') + '</span></div></article>';
  }
  function renderAIGallery() {
    var host = $('feed'); if (!host) return;
    var fc = $('feedCount');
    var items = AI_DATA.items || [];
    if (!items.length) {
      host.className = 'feed ai-gallery'; host.classList.add('is-empty');
      if (fc) fc.textContent = '0 张图';
      host.innerHTML = '<div class="lc-state"><div class="t">AI 全网搜集暂无素材</div><div class="d">暂未加载到 LC-8498 的素材数据。</div></div>';
      return;
    }
    var meta = AI_DATA.meta || {};
    var cats = meta.categories || [];
    if (aiCat !== 'all' && !cats.some(function (c) { return c.id === aiCat; })) aiCat = 'all';
    var html = '<div class="ai-top"><span class="ai-top-t">来源：' + esc(meta.source || 'LC-8498') + ' · ' + esc(meta.sourceTitle || '') + '</span>' +
      '<span class="ai-top-s">' + fmt(meta.sampleNotes || 0) + ' 条图文样本 / ' + fmt(items.length) + ' 张入板图</span></div>';
    html += '<div class="ai-filters"><button type="button" class="ai-filter' + (aiCat === 'all' ? ' on' : '') + '" data-ai-cat="all">全部 <em>' + fmt(items.length) + '</em></button>';
    cats.forEach(function (c) {
      var cnt = items.filter(function (x) { return x.categoryId === c.id; }).length;
      html += '<button type="button" class="ai-filter' + (aiCat === c.id ? ' on' : '') + '" data-ai-cat="' + esc(c.id) + '">' + esc(c.short || c.name) + ' <em>' + fmt(cnt) + '</em></button>';
    });
    html += '</div>';
    cats.forEach(function (c) {
      if (aiCat !== 'all' && aiCat !== c.id) return;
      var list = items.filter(function (x) { return x.categoryId === c.id; });
      html += '<section class="ai-section"><div class="ai-cat"><span class="ai-cat-n">' + esc(c.name) + '</span><span class="ai-cat-ct">' + fmt(list.length) + ' 张</span></div>';
      if (!list.length) html += '<div class="ai-empty">' + esc(c.note || '本轮暂无该类素材') + '</div>';
      else html += '<div class="ai-grid">' + list.map(function (it) { return aiTile(it); }).join('') + '</div>';
      html += '</section>';
    });
    host.className = 'feed ai-gallery';
    host.classList.remove('is-empty');
    host.innerHTML = html;
    if (fc) fc.textContent = fmt(items.length) + ' 张图';
  }
  function openAIModal(id) {
    var it = (AI_DATA.items || []).filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var modal = $('aiModal'); if (!modal) return;
    var img = $('aiModalImg'); if (img) { img.src = it.image || ''; img.alt = it.noteTitle || ''; }
    var k = $('aiModalKicker'); if (k) k.textContent = 'LC-8498 · AI 全网搜集 · ' + (it.category || '');
    var t = $('aiModalTitle'); if (t) t.textContent = it.noteTitle || '（无标题）';
    var m = $('aiModalMeta');
    if (m) m.innerHTML = '<span>' + esc(it.sourceLabel || '') + ' · ' + esc(it.author || '') + ' · img' + String(it.imgIndex != null ? it.imgIndex : 0).padStart(2, '0') + '</span>' +
      '<span>' + esc(it.noteDate || '') + '</span><span>点赞 ' + esc(it.likes || '—') + ' · 收藏 ' + esc(it.saves || '—') + '</span>' +
      (it.topic ? '<span>选题：' + esc(it.topic) + '</span>' : '');
    var n = $('aiModalNote');
    if (n) n.innerHTML = '<span class="ai-note-label">原笔记链接</span>' + (it.noteUrl ? '<a class="case-url" href="' + esc(it.noteUrl) + '" target="_blank" rel="noopener noreferrer">打开小红书笔记 ↗</a><code>' + esc(it.noteUrl) + '</code>' : '<span>—</span>');
    modal.classList.add('on'); modal.setAttribute('aria-hidden', 'false');
  }
  function closeAIModal() {
    var modal = $('aiModal'); if (!modal) return;
    modal.classList.remove('on'); modal.setAttribute('aria-hidden', 'true');
    var img = $('aiModalImg'); if (img) img.src = '';
  }
  function caseHay(a) {
    return [a.seq, a.author, a.title, a.contentType, a.date, a.topicMain, a.topicMinor, a.searchWords, a.tags, a.usable, a.relevance, a.commercial].join(' ').toLowerCase();
  }
  function caseRows() {
    var q = STATE.q.trim().toLowerCase();
    var items = CASE_DATA.items || [];
    return items.filter(function (a) {
      if (STATE.type && a.contentType !== STATE.type) return false;
      if (q && caseHay(a).indexOf(q) < 0) return false;
      return true;
    });
  }
  function renderCaseTable() {
    var table = $('caseTable'), meta = $('caseTableMeta'), fc = $('feedCount');
    if (!table) return;
    var all = CASE_DATA.items || [];
    var list = caseRows();
    if (fc) fc.textContent = fmt(list.length) + (list.length !== all.length ? ' / ' + fmt(all.length) : '') + ' 条';
    if (meta) meta.textContent = '来源：LC-8498 · 高赞笔记 ' + fmt(all.length) + ' 条 · 点击行直接跳转小红书，点“详情”看完整信息';
    if (!list.length) {
      table.innerHTML = '<tbody><tr><td colspan="15"><div class="lc-state"><div class="t">当前筛选下没有案例笔记</div><div class="d">调整搜索词或类型筛选后再查看。</div><div class="x" id="caseClear">清除筛选</div></div></td></tr></tbody>';
      var cc = $('caseClear'); if (cc) cc.onclick = clearFilters;
      return;
    }
    var head = '<thead><tr><th>序号</th><th>博主</th><th>标题</th><th>形式</th><th>发布日期</th><th class="num">点赞</th><th class="num">收藏</th><th class="num">评论</th><th class="num">转发</th><th>商业化</th><th>关联度</th><th>可做</th><th>选题方向</th><th>标签</th><th>操作</th></tr></thead>';
    var body = list.map(function (a) {
      var url = a.url || '';
      return '<tr data-case="' + esc(a.id) + '" data-url="' + esc(url) + '">' +
        '<td class="seq">' + String(a.seq || 0).padStart(3, '0') + '</td>' +
        '<td class="author" title="' + esc(a.author) + '">' + esc(a.author || '—') + '</td>' +
        '<td class="ctitle" title="' + esc(a.title) + '">' + (url ? '<a class="case-title-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(a.title || '—') + '</a>' : esc(a.title || '—')) + '</td>' +
        '<td>' + esc(a.contentType || '—') + '</td>' +
        '<td class="mono">' + esc(a.date || '—') + '</td>' +
        '<td class="num">' + esc(a.likes || '—') + '</td>' +
        '<td class="num">' + esc(a.saves || '—') + '</td>' +
        '<td class="num">' + esc(a.comments || '—') + '</td>' +
        '<td class="num">' + esc(a.shares || '—') + '</td>' +
        '<td>' + esc(a.commercial || '—') + '</td>' +
        '<td>' + esc(a.relevance || '—') + '</td>' +
        '<td>' + esc(a.usable || '—') + '</td>' +
        '<td class="topic" title="' + esc(a.topicMain) + '">' + esc(a.topicMain || '—') + '</td>' +
        '<td class="tags" title="' + esc(a.tags) + '">' + esc(a.tags || '—') + '</td>' +
        '<td class="act">' + (url ? '<a class="case-open" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">小红书 ↗</a>' : '—') + '<button class="case-detail-btn" type="button" data-case-detail="' + esc(a.id) + '">详情</button></td></tr>';
    }).join('');
    table.innerHTML = head + '<tbody>' + body + '</tbody>';
  }
  function openCaseModal(id) {
    var a = (CASE_DATA.items || []).filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    var modal = $('caseModal'); if (!modal) return;
    var k = $('caseKicker'); if (k) k.textContent = 'LC-8498 · 案例笔记库 · #' + String(a.seq || 0).padStart(3, '0');
    var t = $('caseTitle'); if (t) t.textContent = a.title || '（无标题）';
    var m = $('caseMeta');
    if (m) m.innerHTML = '<span>' + esc(a.author || '—') + '</span><span>' + esc(a.contentType || '—') + '</span><span>' + esc(a.date || '—') + '</span>' +
      '<span>点赞 ' + esc(a.likes || '—') + ' · 收藏 ' + esc(a.saves || '—') + ' · 评论 ' + esc(a.comments || '—') + ' · 转发 ' + esc(a.shares || '—') + '</span>' +
      '<span>商业化：' + esc(a.commercial || '—') + '</span><span>关联度：' + esc(a.relevance || '—') + '</span><span>可做素材：' + esc(a.usable || '—') + '</span>';
    var body = $('caseBody');
    if (body) {
      var linkHtml = a.url ? '<a class="case-url" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">打开小红书笔记 ↗</a><code>' + esc(a.url) + '</code>' : '—';
      var rows = [
        ['内容链接', linkHtml],
        ['选题方向（主）', esc(a.topicMain || '—')],
        ['次要方向', esc(a.topicMinor || '—')],
        ['命中搜索词', esc(a.searchWords || '—')],
        ['原始话题标签', esc(a.tags || '—')],
        ['使用建议', esc(a.usage || '—')],
        ['可借鉴模块', esc(a.borrow || '—')],
        ['拍摄参考', esc(a.shootRef || '—')],
        ['风险提示', esc(a.risk || '—')],
        ['商业化判断依据', esc(a.commercialBasis || '—')],
        ['判断依据', esc(a.judgeBasis || '—')]
      ];
      body.innerHTML = rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd>'; }).join('');
    }
    modal.classList.add('on'); modal.setAttribute('aria-hidden', 'false');
  }
  function closeCaseModal() {
    var modal = $('caseModal'); if (!modal) return;
    modal.classList.remove('on'); modal.setAttribute('aria-hidden', 'true');
  }
  function renderFeed() {
    var host = $('feed'); if (!host || !DATA) return;
    var isData = STATE.dir === 'data';
    var isCases = STATE.dir === 'cases';
    var dtWrap = $('dataTableWrap'), caseWrap = $('caseTableWrap'), feedWrap = $('feedWrap'), sortWrap = document.querySelector('#board .sort-wrap'), btitle = $('boardTitle');
    if (dtWrap) dtWrap.style.display = isData ? 'block' : 'none';
    if (caseWrap) caseWrap.style.display = isCases ? 'block' : 'none';
    if (feedWrap) feedWrap.style.display = (isData || isCases) ? 'none' : 'flex';
    if (sortWrap) sortWrap.style.display = (isData || isCases) ? 'none' : '';
    if (btitle) btitle.textContent = boardTitleOf();
    if (isData) { renderDataTable(); return; }
    if (isCases) { renderCaseTable(); return; }
    var isAI = STATE.dir === 'source-ai';
    if (sortWrap) sortWrap.style.display = isAI ? 'none' : '';
    if (isAI) { renderAIGallery(); return; }
    var list = boardRows();
    var isImages = STATE.dir === 'source-published';
    var fc = $('feedCount');
    if (!list.length) {
      host.className = 'feed gallery';
      host.classList.add('is-empty');
      if (STATE.dir === 'source-ai' || STATE.dir === 'pending') {
        var dm = dirMeta();
        if (fc) fc.textContent = '0 条';
        host.innerHTML = '<div class="lc-state" style="grid-column:1/-1"><div class="t">' + esc(dm.name) + '目录暂无数据</div><div class="d">' + esc(dm.empty) + '；当前仅“博主已发布内容”有 ' + fmt(ROWS.length) + ' 条素材。</div><div class="x" id="dirBack">查看博主已发布内容</div></div>';
      } else {
        if (fc) fc.textContent = '0 条';
        host.innerHTML = '<div class="lc-state" style="grid-column:1/-1"><div class="t">当前筛选下没有素材</div><div class="d">已入库 ' + fmt(activeRows().length) + ' 条素材中，同时满足当前筛选条件的是 0 条；这不代表数据缺失。</div><div class="x" id="clearBtn">清除筛选</div></div>';
      }
      return;
    }
    host.className = 'feed gallery';
    host.classList.remove('is-empty');
    if (isImages) {
      var tiles = [];
      list.forEach(function (a) {
        var imgs = a._imgs || [];
        if (imgs.length) imgs.forEach(function (rel, i) { tiles.push(galleryTile(a, rel, i, imgs.length)); });
      });
      if (!tiles.length) {
        host.classList.add('is-empty');
        if (fc) fc.textContent = '0 张图';
        host.innerHTML = '<div class="lc-state" style="grid-column:1/-1"><div class="t">该目录暂无图片</div><div class="d">当前筛选下没有可展示的图片素材。</div></div>';
        return;
      }
      if (fc) fc.textContent = fmt(tiles.length) + ' 张图';
      host.innerHTML = tiles.join('');
    } else {
      if (fc) fc.textContent = fmt(list.length) + ' 条';
      host.innerHTML = list.map(function (a) {
        var imgs = a._imgs || [];
        return galleryTile(a, imgs[0] || null);
      }).join('');
    }
  }

  /* ---------------- render: rank & distribution ---------------- */
  function renderRank() {
    var box = $('rankList'); if (!box || !DATA) return;
    var isFilter = STATE.rankTab === 'filter';
    var fp = $('filterPane');
    if (fp) fp.style.display = isFilter ? 'flex' : 'none';
    box.style.display = isFilter ? 'none' : '';
    if (isFilter) return;
    if (STATE.dir === 'source' || STATE.dir === 'pending') {
      var dm = dirMeta();
      box.classList.add('is-empty');
      box.innerHTML = '<div class="lc-state"><div class="t">' + esc(dm.name) + '目录暂无数据</div><div class="d">' + esc(dm.empty) + '。</div><div class="x" id="dirBackRank">查看博主已发布内容</div></div>';
      return;
    }
    if (STATE.rankTab === 'dist') {
      var base = baseRows();
      var byPlatform = {}, byType = {}, byTier = {};
      base.forEach(function (a) {
        var p = a.platform || '其他'; byPlatform[p] = (byPlatform[p] || 0) + 1;
        byType[a._ctype] = (byType[a._ctype] || 0) + 1;
        var t = a.tier || '未标注'; byTier[t] = (byTier[t] || 0) + 1;
      });
      function rowsOf(obj, clsMap) {
        var vals = Object.values(obj);
        var max = Math.max.apply(null, vals.concat([1]));
        return Object.entries(obj).sort(function (a, b) { return b[1] - a[1]; }).map(function (kv) {
          var k = kv[0], n = kv[1];
          var cls = clsMap && clsMap[k] ? clsMap[k] : '';
          return '<div class="dist"><span class="nm" title="' + esc(k) + '">' + esc(k) + '</span><span class="bar"><i class="' + cls + '" style="width:' + Math.max(2, Math.round(n / max * 100)) + '%"></i></span><span class="vv">' + fmt(n) + '</span></div>';
        }).join('');
      }
      box.classList.remove('is-empty');
      box.innerHTML = '<div class="section-h">平台分布</div>' + rowsOf(byPlatform, { '小红书': 'red', '抖音': 'blue' }) +
        '<div class="section-h">内容形式</div>' + rowsOf(byType, { '视频': 'red', '图文': 'blue' }) +
        '<div class="section-h">达人层级</div>' + rowsOf(byTier, {});
      return;
    }
    var list = boardRows(STATE.rankTab === 'new' ? 'new' : 'hot');
    list = list.slice(0, 60);
    if (!list.length) {
      box.classList.add('is-empty');
      box.innerHTML = '<div class="lc-state"><div class="t">当前筛选下没有排行</div><div class="d">调整左侧筛选或清除搜索关键词后再看排行。</div><div class="x" id="rankClear">清除筛选</div></div>';
      var rc = $('rankClear'); if (rc) rc.onclick = clearFilters;
      return;
    }
    box.classList.remove('is-empty');
    var isNew = STATE.rankTab === 'new';
    var head = isNew
      ? '<div class="rrow h"><span class="rk">#</span><span>最新发布</span><span class="vv">发布</span></div>'
      : '<div class="rrow h"><span class="rk">#</span><span>高赞内容</span><span class="vv">赞</span></div>';
    box.innerHTML = head + list.map(function (a, i) {
      var vv = isNew ? (String(a.date || '').slice(5, 10) || '—') : fmt(a._like);
      var rk = isNew ? (a._ctype === '视频' ? '视' : '图') : (i + 1);
      return '<div class="rrow' + (i < 3 && !isNew ? ' top' : '') + '" data-id="' + esc(a.id) + '" title="' + esc(a._title || '') + '"><span class="rk">' + rk + '</span><span class="tt">' + esc(a._title || '（无标题）') + '</span><span class="vv">' + esc(vv) + '</span></div>';
    }).join('');
  }

  /* ---------------- render all / sync ---------------- */
  function renderAll() {
    if (!DATA) return;
    renderKPIs(); renderSide(); renderFacets(); renderFeed(); renderRank();
    document.querySelectorAll('#sideTabs .lc-tab').forEach(function (t) { t.classList.toggle('on', t.dataset.t === STATE.sideTab); });
    document.querySelectorAll('#boardTabs .lc-tab').forEach(function (t) { t.classList.toggle('on', t.dataset.t === STATE.boardTab); });
    document.querySelectorAll('#rankTabs .lc-tab').forEach(function (t) { t.classList.toggle('on', t.dataset.t === STATE.rankTab); });
    $('typeLabel').textContent = STATE.type || '全部类型';
    $('sortLabel').textContent = (SORT_DEF[STATE.sort] || SORTS[0])[1];
    renderTypeMenu();
    renderSortMenu();
    refreshScrollbars();
  }
  function clearFilters() {
    STATE.q = ''; STATE.type = ''; STATE.sku = ''; STATE.month = ''; STATE.channel = ''; STATE.direction = ''; STATE.boardTab = 'all';
    var q = $('q'); if (q) q.value = '';
    closeAllPops();
    saveState();
    renderAll();
  }

  /* ---------------- type / sort menus ---------------- */
  function ckSvg() { return '<svg class="ck" viewBox="0 0 10 8" aria-hidden="true"><path d="M1 4l2.5 2.5L9 1"/></svg>'; }
  function renderTypeMenu() {
    var menu = $('typeMenu'); if (!menu) return;
    var opts = [['', '全部类型'], ['视频', '视频'], ['图文', '图文']];
    menu.innerHTML = opts.map(function (o) {
      return '<div class="dd-item' + (STATE.type === o[0] ? ' on' : '') + '" role="option" data-v="' + esc(o[0]) + '">' + esc(o[1]) + ckSvg() + '</div>';
    }).join('');
  }
  function renderSortMenu() {
    var menu = $('sortMenu'); if (!menu) return;
    menu.innerHTML = SORTS.map(function (s) {
      return '<div class="sort-item' + (STATE.sort === s[0] ? ' on' : '') + '" role="option" data-v="' + s[0] + '">' + s[1] + ckSvg() + '</div>';
    }).join('');
  }
  function closeAllPops() {
    var tm = $('typeMenu'); if (tm) tm.classList.remove('on');
    var tb = $('typeBtn'); if (tb) tb.setAttribute('aria-expanded', 'false');
    var sm = $('sortMenu'); if (sm) sm.classList.remove('on');
    var sb = $('sortBtn'); if (sb) sb.setAttribute('aria-expanded', 'false');
    var sp = $('srcPop'); if (sp) sp.classList.remove('on');
    var sbtn = $('srcBtn'); if (sbtn) sbtn.setAttribute('aria-expanded', 'false');
    var qp = $('qpop'); if (qp) qp.classList.remove('on');
  }

  /* ---------------- search ---------------- */
  function initSearch() {
    var q = $('q'), pop = $('qpop');
    if (!q || !pop) return;
    function renderPop() {
      var kw = q.value.trim().toLowerCase();
      var html = '';
      var facetsFound = [];
      [['sku', 'SKU线'], ['channel', '渠道'], ['month', '月份'], ['direction', '内容方向']].forEach(function (f) {
        var seen = {};
        activeRows().forEach(function (a) {
          var v = f[0] === 'channel' ? (a.channel || '未标注') : a[f[0]];
          if (!v) return;
          if (kw && String(v).toLowerCase().indexOf(kw) >= 0 && !seen[v]) { seen[v] = 1; facetsFound.push([f[0], v, f[1]]); }
        });
      });
      if (facetsFound.length) {
        html += '<div class="g">筛选项</div>' + facetsFound.slice(0, 6).map(function (f) {
          return '<div class="r" data-set="' + esc(f[0]) + '" data-val="' + esc(f[1]) + '"><span>' + esc(f[1]) + '</span><em>' + esc(f[2]) + '</em></div>';
        }).join('');
      }
      var matched = kw
        ? activeRows().filter(function (a) { return hayOf(a).indexOf(kw) >= 0; }).slice().sort(function (a, b) { return b._like - a._like; })
        : activeRows().slice().sort(function (a, b) { return b._like - a._like; });
      matched = matched.slice(0, 8);
      if (matched.length) {
        html += '<div class="g">' + (kw ? '内容' : '高赞内容') + '</div>' + matched.map(function (a) {
          return '<div class="r" data-id="' + esc(a.id) + '"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(a._title || '（无标题）') + '</span><em>' + esc(a.platform || '') + ' · ' + esc(fmt(a._like)) + '</em></div>';
        }).join('');
      }
      pop.innerHTML = html || '<div class="g">无匹配</div>';
      pop.classList.add('on');
    }
    q.addEventListener('focus', renderPop);
    q.addEventListener('input', function () { STATE.q = q.value; saveState(); renderPop(); renderKPIs(); renderFacets(); renderFeed(); renderRank(); });
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape') { pop.classList.remove('on'); q.blur(); } });
    pop.addEventListener('click', function (e) {
      var r = e.target.closest('.r'); if (!r) return;
      e.stopPropagation();
      if (r.dataset.id) {
        pop.classList.remove('on'); q.blur(); openDetail(r.dataset.id, true);
      } else if (r.dataset.set) {
        STATE[r.dataset.set] = r.dataset.val; q.value = ''; STATE.q = ''; pop.classList.remove('on'); q.blur(); saveState(); renderAll();
      }
    });
  }

  /* ---------------- data source panel ---------------- */
  function toggleSrc(forceOpen) {
    var pop = $('srcPop');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'srcPop'; pop.className = 'src-pop';
      var html = '<div class="g">主表与数据源</div>';
      if (DATA.xlsx) html += '<a class="srow2" href="' + esc(DATA.xlsx) + '" download><span class="sm">xlsx</span><span class="sn">下载主表 v0.2</span><span class="so up">下载</span></a>';
      html += '<div class="g">6–12 月站内看板（内置镜像）</div>';
      (DATA.sources || []).forEach(function (s) {
        html += '<a class="srow2" href="' + esc(s.url) + '" target="_blank" rel="noopener"><span class="sm">' + esc(s.label) + '</span><span class="sn">' + esc(s.name) + '</span><span class="so">站内</span></a>';
      });
      pop.innerHTML = html;
      document.body.appendChild(pop);
    }
    var btn = $('srcBtn');
    var open = forceOpen === true ? true : !pop.classList.contains('on');
    pop.classList.toggle('on', open);
    if (btn) btn.setAttribute('aria-expanded', String(open));
  }

  /* ---------------- detail ---------------- */
  function sourceOf(a) {
    if (!a || !DATA) return null;
    var list = DATA.sources || [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (a.sourceUrl && (s.original === a.sourceUrl || s.url === a.sourceUrl)) return s;
    }
    if (a.month) {
      var mm = parseInt(String(a.month).slice(5, 7), 10);
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === 'M' + mm) return list[j];
      }
    }
    return null;
  }
  function sourcePerma(s) { return s && s.url ? siteBase() + s.url : ''; }
  function metricsHtml(a) {
    var items = [['点赞', fmt(a._like)], ['收藏', fmt(a._collect)], ['评论', fmt(a._comment)], [a._has ? '转发' : '互动', fmt(a._share)]];
    return items.map(function (it) {
      return '<div class="dmetric"><span class="lab">' + esc(it[0]) + '</span><span class="val">' + esc(it[1]) + '</span></div>';
    }).join('');
  }
  function openDetail(id, pushHash) {
    if (!DATA) return;
    var a = ROW_BY_ID[id || ''];
    if (!a) return;
    STATE.selected = a.id;
    var n = a._n || {};
    var imgs = a._imgs || [];
    var src = sourceOf(a);
    $('detail').classList.add('on');
    $('detail').setAttribute('aria-hidden', 'false');
    $('dTitle').textContent = a._title || '（无标题）';
    $('dSub').textContent = [a.platform, a._ctype, a.sku, a.month].filter(Boolean).join(' · ');
    var sl = $('dSourceLink');
    if (sl) {
      if (src) {
        sl.style.display = 'inline-flex';
        sl.href = sourcePerma(src);
        sl.title = '站内镜像：' + src.name + ' · ' + src.asOf;
        sl.textContent = '当月看板（站内）';
      } else {
        sl.style.display = 'none';
      }
    }
    var plat = a.platform || '';
    var pcls = plat === '小红书' ? 'xhs' : plat === '抖音' ? 'douyin' : plat === '快手' ? 'kuaishou' : plat === '视频号' ? 'weixin' : '';
    var vparts = (n.vp && n.vp.length) ? n.vp.slice() : [];
    var vidDur = n.vd || (n.v ? (n.v.d || n.v.duration) : null);
    var videoHtml = '';
    if (vparts.length) {
      videoHtml = '<div class="dvideo-wrap">' +
        '<video id="dVideo" class="dvideo" controls playsinline preload="metadata"' + (imgs.length ? ' poster="' + esc(imgs[0]) + '"' : '') + ' src="' + esc(vparts[0]) + '">您的浏览器不支持视频播放。</video>' +
        '<div class="dvmeta"><span id="dvPart"></span><span>' + esc(fmtDur(vidDur) || '视频') + '</span></div></div>';
    } else if (a._ctype === '视频' && a._has && !imgs.length) {
      videoHtml = '<div class="dnotice">该视频暂未能内嵌：原平台链接需登录或已失效，无法重新获取视频流；以下保留已采集的正文。</div>';
    }
    var imgsHtml = imgs.length
      ? '<div class="dgal-stack" id="dGal">' + imgs.map(function (p, i) {
        return '<img src="' + esc(p) + '" alt="图片 ' + (i + 1) + ' / ' + imgs.length + '" loading="' + (i < 2 ? 'eager' : 'lazy') + '">';
      }).join('') + '</div>'
      : (vparts.length ? '' : '<div class="dmain no-img"><div class="ph"><div class="ph-top"><i></i>' + esc(a.sku || '未分类') + '</div><div class="ph-txt">' + esc(a._title || '（无标题）') + '</div></div></div>');
    var tags = (n.tg || []).filter(Boolean);
    var contentHtml;
    if (a._has) {
      var desc = (n.m || '').trim();
      contentHtml = desc
        ? '<div class="dtext">' + esc(desc) + '</div>'
        : '<div class="dnotice">该笔记正文为空（原平台未填写正文）。</div>';
    } else {
      contentHtml = '<div class="dnotice">该笔记的原平台内容暂未采集：原笔记链接已失效或笔记不可见。以下保留资产库中的基础资产信息。</div>';
    }
    var videoBadge = '';
    if (a._ctype === '视频') {
      var dur = n.v ? (n.v.d || n.v.duration) : null;
      videoBadge = '<span class="dinfo">视频<b>' + esc(fmtDur(dur) || '有') + '</b></span>';
    }
    var assetRows = [
      ['素材 ID', a.id],
      ['平台', a.platform || '—'],
      ['内容形式', a._ctype || '—'],
      ['SKU线', a.sku || '—'],
      ['产品名 / SPU', a.product || '—'],
      ['月份', a.month || '—'],
      ['发布日期', a.date || '—'],
      ['渠道', a.channel || '—'],
      ['达人层级', a.tier || '—'],
      ['粉丝数', a.fans == null ? '—' : fmtRaw(a.fans, 0)],
      ['报备 / 水下', a.reported == null || a.reported === '' ? '—' : a.reported],
      ['内容方向', a.direction || '—'],
      ['来源范围', a.scope || '—']
    ];
    function metaTable(rows) {
      return '<div class="metaTable">' + rows.map(function (r) {
        return '<div class="mrow"><span class="k">' + esc(r[0]) + '</span><span class="v" title="' + esc(r[1]) + '">' + esc(r[1]) + '</span></div>';
      }).join('') + '</div>';
    }
    var linksHtml = '<div class="metaTable">' +
      (src ? '<div class="mrow"><span class="k">当月看板（站内）</span><span class="v"><a href="' + esc(sourcePerma(src)) + '" target="_blank" rel="noopener">' + esc(src.name + ' · ' + src.asOf) + '</a></span></div>' : '') +
      (a.url ? '<div class="mrow"><span class="k">原平台链接</span><span class="v"><span class="plainurl" data-tip="原平台链接仅作记录，站内不跳转">' + esc(a.url) + '</span><button class="cp" type="button" data-copy="' + esc(a.url) + '" data-copy-label="已复制原链接">复制</button></span></div>' : '') +
      (n.nid ? '<div class="mrow"><span class="k">笔记 ID</span><span class="v" title="' + esc(n.nid) + '">' + esc(n.nid) + '</span></div>' : '') +
      '</div>';
    var body = '<div class="dgrid">' +
      '<div class="dgallery">' +
      videoHtml + imgsHtml +
      '<div class="dmetrics">' + metricsHtml(a) + '</div>' +
      '<div class="dinfo-row">' +
      '<span class="dinfo">图片<b>' + imgs.length + '</b></span>' +
      videoBadge +
      '<span class="dinfo">正文<b>' + (a._has ? '已采' : '未采') + '</b></span>' +
      '<span class="dinfo">评论<b>' + esc(fmt(a._comment)) + '</b></span>' +
      '</div></div>' +
      '<div class="dright">' +
      '<div class="dauthor"><span class="avatar">' + esc(firstName(a.creator || n.a)) + '</span><span class="who">' + esc(a.creator || n.a || '未知作者') + (plat ? '<span class="ddetail-tag ' + pcls + '">' + esc(plat) + '</span>' : '') + '</span><span class="when">' + esc(a.date || n.pd || '') + '</span></div>' +
      '<h2 class="dnote-title">' + esc(a._title || '（无标题）') + '</h2>' +
      contentHtml +
      (tags.length ? '<div class="dsection"><h4>笔记标签</h4><div class="tags">' + tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div></div>' : '') +
      '<div class="dsection"><h4>资产信息</h4>' + metaTable(assetRows) + '</div>' +
      '<div class="dsection"><h4>链接</h4>' + linksHtml + '</div>' +
      '</div></div>';
    $('dBody').innerHTML = body;
    $('dBody').scrollTop = 0;
    var vid = $('dVideo');
    if (vid && vparts.length) {
      var partIdx = 0;
      var partEl = $('dvPart');
      function syncPart() {
        if (partEl) partEl.textContent = vparts.length > 1 ? '第 ' + (partIdx + 1) + ' / ' + vparts.length + ' 段' : '视频';
      }
      syncPart();
      vid.addEventListener('ended', function () {
        if (partIdx < vparts.length - 1) {
          partIdx += 1;
          vid.src = vparts[partIdx];
          syncPart();
          var p = vid.play();
          if (p && p.catch) p.catch(function () {});
        }
      });
    }
    if (pushHash) {
      var nh = '#asset/' + encodeURIComponent(a.id);
      if (location.hash !== nh) {
        try { history.replaceState(null, '', nh); } catch (e) { location.hash = nh; }
      }
    }
  }
  function closeDetail() {
    STATE.selected = null;
    var d = $('detail'); if (d) { d.classList.remove('on'); d.setAttribute('aria-hidden', 'true'); }
    if (location.hash) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    }
  }
  function applyHash() {
    var h = location.hash || '';
    if (h.indexOf('#asset/') === 0) openDetail(decodeURIComponent(h.slice(7)), false);
    else if (h.indexOf('#n-') === 0) openDetail(decodeURIComponent(h.slice(3)), false);
  }

  /* ---------------- favorites ---------------- */
  function toggleFav(id) {
    if (STATE.favs[id]) delete STATE.favs[id]; else STATE.favs[id] = 1;
    saveState();
    renderFeed();
  }

  /* ---------------- custom scrollbars ---------------- */
  var SB_MAP = [['board', 'feedScroll'], ['rankCard', 'rankList']];
  function sbAttach(cardId, elId) {
    var card = $(cardId), el = $(elId);
    if (!card || !el || el.dataset.sb) return;
    el.dataset.sb = '1';
    var bar = document.createElement('div'); bar.className = 'sb';
    var th = document.createElement('div'); th.className = 'sb-t'; bar.appendChild(th); card.appendChild(bar);
    var timer = null;
    function show() { bar.classList.add('on'); clearTimeout(timer); timer = setTimeout(function () { bar.classList.remove('on'); }, 800); }
    function sync() {
      var r = el.getBoundingClientRect(), c = card.getBoundingClientRect();
      var ratio = el.clientHeight / Math.max(1, el.scrollHeight);
      if (ratio >= 0.999 || el.classList.contains('is-empty')) { bar.style.display = 'none'; return; }
      bar.style.display = 'block';
      var top = elId === 'feedScroll' ? (r.top - c.top) : 34;
      bar.style.top = top + 'px';
      bar.style.height = (elId === 'feedScroll' ? r.height : (r.height - 2)) + 'px';
      var h = Math.max(20, (el.clientHeight - 2) * ratio);
      th.style.height = h + 'px';
      var max = Math.max(1, r.height - 2 - h);
      var y = (el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)) * max;
      th.style.transform = 'translateY(' + y + 'px)';
    }
    el.addEventListener('scroll', function () { sync(); show(); }, { passive: true });
    card.addEventListener('mouseenter', function () { sync(); bar.classList.add('on'); });
    card.addEventListener('mouseleave', function () { bar.classList.remove('on'); });
    window.addEventListener('resize', sync);
    el._sbSync = sync;
    sync();
  }
  function initScrollbars() {
    SB_MAP.forEach(function (p) { sbAttach(p[0], p[1]); });
  }
  function refreshScrollbars() {
    SB_MAP.forEach(function (p) {
      var el = $(p[1]);
      if (el && typeof el._sbSync === 'function') setTimeout(el._sbSync, 0);
    });
  }

  /* ---------------- tooltip ---------------- */
  var TIP_TIMER = null;
  function initTip() {
    var tip = document.createElement('div');
    tip.className = 'lc-tip'; tip.id = 'tip'; document.body.appendChild(tip);
    document.addEventListener('mouseover', function (e) {
      var t = e.target.closest('[data-tip]'); if (!t) return;
      clearTimeout(TIP_TIMER);
      TIP_TIMER = setTimeout(function () {
        var s = t.getAttribute('data-tip') || ''; if (!s) return;
        tip.textContent = s; tip.classList.add('on');
        var r = t.getBoundingClientRect();
        tip.style.left = Math.round(Math.max(4, Math.min(r.left, window.innerWidth - tip.offsetWidth - 8))) + 'px';
        tip.style.top = Math.round(Math.min(r.bottom + 6, window.innerHeight - 24)) + 'px';
      }, 120);
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest('[data-tip]')) { clearTimeout(TIP_TIMER); tip.classList.remove('on'); }
    });
    document.addEventListener('scroll', function () { tip.classList.remove('on'); }, true);
  }

  /* ---------------- copy / toast ---------------- */
  function fallbackCopy(t) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-1000px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (err) { reject(err); }
    });
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).catch(function () { return fallbackCopy(t); });
    }
    return fallbackCopy(t);
  }
  var TOAST_TIMER = null;
  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('on');
    clearTimeout(TOAST_TIMER);
    TOAST_TIMER = setTimeout(function () { el.classList.remove('on'); }, 1800);
  }

  /* ---------------- global events ---------------- */
  document.addEventListener('click', function (e) {
    var cp = e.target.closest('[data-copy]');
    if (cp) {
      e.preventDefault(); e.stopPropagation();
      copyText(cp.getAttribute('data-copy')).then(function () {
        toast(cp.getAttribute('data-copy-label') || '已复制');
      }, function () { toast('复制失败，请手动选择复制'); });
      return;
    }
    if (e.target.closest('a[href]')) return;
    var kpi = e.target.closest('#kpis .kpi[data-tab]');
    if (kpi) {
      var tab = kpi.dataset.tab || '';
      if (tab === 'all') {
        clearFilters();
      } else {
        STATE.boardTab = tab;
        saveState(); closeAllPops(); renderAll();
      }
      return;
    }
    var dpt = e.target.closest('#dirList [data-dir-toggle]');
    if (dpt) {
      sourceOpen = !sourceOpen;
      renderSide();
      return;
    }
    var dit = e.target.closest('#dirList .dir-item[data-dir]');
    if (dit) {
      STATE.dir = dit.getAttribute('data-dir') || 'published';
      saveState(); closeAllPops(); renderAll();
      return;
    }
    if (e.target.closest('#dirBack') || e.target.closest('#dirBackRank')) {
      STATE.dir = 'source-published'; saveState(); closeAllPops(); renderAll();
      return;
    }
    var srow = e.target.closest('#sideList .srow[data-k]');
    if (srow) {
      STATE[STATE.sideTab] = srow.getAttribute('data-k') || '';
      saveState(); closeAllPops(); renderAll();
      return;
    }
    var st = e.target.closest('#sideTabs .lc-tab');
    if (st) { STATE.sideTab = st.dataset.t; saveState(); closeAllPops(); renderAll(); return; }
    var bt = e.target.closest('#boardTabs .lc-tab');
    if (bt) { STATE.boardTab = bt.dataset.t; saveState(); closeAllPops(); renderAll(); return; }
    var rt = e.target.closest('#rankTabs .lc-tab');
    if (rt) { STATE.rankTab = rt.dataset.t; saveState(); closeAllPops(); renderAll(); return; }
    if (e.target.closest('#aiClose')) { closeAIModal(); return; }
    if (e.target.closest('#aiModal [data-ai-close]')) { closeAIModal(); return; }
    if (e.target.closest('#caseClose')) { closeCaseModal(); return; }
    if (e.target.closest('#caseModal [data-case-close]')) { closeCaseModal(); return; }
    var cdb = e.target.closest('#caseTableWrap .case-detail-btn');
    if (cdb) { openCaseModal(cdb.getAttribute('data-case-detail')); return; }
    var ctr = e.target.closest('#caseTableWrap tbody tr[data-case]');
    if (ctr) {
      if (e.target.closest('a')) return;
      var curl = ctr.getAttribute('data-url');
      if (curl) window.open(curl, '_blank', 'noopener,noreferrer');
      return;
    }
    var af = e.target.closest('#feed .ai-filter[data-ai-cat]');
    if (af) { aiCat = af.getAttribute('data-ai-cat') || 'all'; renderAIGallery(); return; }
    var ait = e.target.closest('#feed .gtile[data-ai]');
    if (ait) { openAIModal(ait.getAttribute('data-ai')); return; }
    var dtr = e.target.closest('#dataTableWrap tbody tr[data-id]');
    if (dtr) { openDetail(dtr.dataset.id, true); return; }
    var note = e.target.closest('#feed .note, #feed .gtile');
    if (note) { openDetail(note.dataset.id, true); return; }
    var rrow = e.target.closest('#rankList .rrow[data-id]');
    if (rrow) { openDetail(rrow.dataset.id, true); return; }
    var si = e.target.closest('#sortMenu .sort-item');
    if (si) { STATE.sort = si.dataset.v; saveState(); closeAllPops(); renderAll(); return; }
    var sbtn = e.target.closest('#sortBtn');
    if (sbtn) {
      e.stopPropagation();
      var sm = $('sortMenu'); var openS = sm && !sm.classList.contains('on');
      closeAllPops();
      if (sm) { sm.classList.toggle('on', openS); sbtn.setAttribute('aria-expanded', String(openS)); }
      return;
    }
    var ti = e.target.closest('#typeMenu .dd-item');
    if (ti) {
      STATE.type = ti.dataset.v || '';
      $('typeLabel').textContent = STATE.type || '全部类型';
      saveState(); closeAllPops(); renderAll();
      return;
    }
    var tbtn = e.target.closest('#typeBtn');
    if (tbtn) {
      e.stopPropagation();
      var tm = $('typeMenu'); var openT = tm && !tm.classList.contains('on');
      closeAllPops();
      if (tm) { tm.classList.toggle('on', openT); tbtn.setAttribute('aria-expanded', String(openT)); }
      return;
    }
    var srcbtn = e.target.closest('#srcBtn');
    if (srcbtn) { e.stopPropagation(); toggleSrc(); return; }
    if (e.target.closest('#backBtn')) { closeDetail(); return; }
    if (e.target.closest('#clearBtn')) { clearFilters(); return; }
    if (e.target.closest('#retryBtn')) { loadAll(); return; }
    if (!e.target.closest('#typeDD')) { var m1 = $('typeMenu'); if (m1) m1.classList.remove('on'); var b1 = $('typeBtn'); if (b1) b1.setAttribute('aria-expanded', 'false'); }
    if (!e.target.closest('.sort-wrap')) { var m2 = $('sortMenu'); if (m2) m2.classList.remove('on'); var b2 = $('sortBtn'); if (b2) b2.setAttribute('aria-expanded', 'false'); }
    if (!e.target.closest('#srcPop') && !e.target.closest('#srcBtn')) { var sp = $('srcPop'); if (sp) sp.classList.remove('on'); var sb = $('srcBtn'); if (sb) sb.setAttribute('aria-expanded', 'false'); }
    if (!e.target.closest('#srch')) { var qp = $('qpop'); if (qp) qp.classList.remove('on'); }
  }, false);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeAIModal(); closeCaseModal(); closeAllPops(); if (STATE.selected) closeDetail(); }
    if (e.key === 'Enter' && e.target && e.target.closest) {
      var ait = e.target.closest('#feed .gtile[data-ai]');
      if (ait) { openAIModal(ait.getAttribute('data-ai')); return; }
      var note = e.target.closest('#feed .note, #feed .gtile');
      if (note) openDetail(note.dataset.id, true);
    }
  });
  window.addEventListener('hashchange', function () {
    var h = location.hash || '';
    if (h.indexOf('#asset/') === 0 || h.indexOf('#n-') === 0) { applyHash(); }
    else if (STATE.selected) { closeDetail(); }
  });

  /* ---------------- boot ---------------- */
  loadState();
  initTip();
  initSearch();
  loadAll();
})();
