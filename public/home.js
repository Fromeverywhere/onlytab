'use strict';

// ---------- 天气代码 -> 文案/表情 ----------
var WMO = {
  0: ['晴', '☀️'], 1: ['晴间多云', '🌤️'], 2: ['多云', '⛅'], 3: ['阴', '☁️'],
  45: ['雾', '🌫️'], 48: ['雾凇', '🌫️'],
  51: ['毛毛雨', '🌦️'], 53: ['毛毛雨', '🌦️'], 55: ['毛毛雨', '🌦️'],
  56: ['冻雨', '🌧️'], 57: ['冻雨', '🌧️'],
  61: ['小雨', '🌧️'], 63: ['中雨', '🌧️'], 65: ['大雨', '🌧️'],
  66: ['冻雨', '🌧️'], 67: ['冻雨', '🌧️'],
  71: ['小雪', '🌨️'], 73: ['中雪', '🌨️'], 75: ['大雪', '🌨️'], 77: ['雪粒', '🌨️'],
  80: ['阵雨', '🌦️'], 81: ['阵雨', '🌦️'], 82: ['强阵雨', '🌦️'],
  85: ['阵雪', '🌨️'], 86: ['阵雪', '🌨️'],
  95: ['雷阵雨', '⛈️'], 96: ['雷阵雨伴冰雹', '⛈️'], 99: ['雷阵雨伴冰雹', '⛈️']
};
function wmo(c) { return WMO[c] || ['未知', '🌡️']; }

var WEEK = ['日', '一', '二', '三', '四', '五', '六'];
var SHOW_SECONDS = true;
var MOBILE_MAX_TABS = 0;
var CONFIG = null;
var CAN_EDIT = false; // v0.3：是否已登录（可拖动排序/调整大小）
var WX_CACHE_KEY = 'onlytab_weather_cache';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 文本天气 -> 表情
function textToEmoji(t) {
  if (!t) return '🌡️';
  if (t.indexOf('雷') > -1) return '⛈️';
  if (t.indexOf('雪') > -1) return '🌨️';
  if (t.indexOf('冰雹') > -1) return '⛈️';
  if (t.indexOf('雨') > -1) return '🌧️';
  if (t.indexOf('雾') > -1 || t.indexOf('霾') > -1 || t.indexOf('沙') > -1) return '🌫️';
  if (t.indexOf('阴') > -1) return '☁️';
  if (t.indexOf('多云') > -1) return '⛅';
  if (t.indexOf('晴') > -1) return '☀️';
  return '🌡️';
}

// ---------- 背景 ----------
function cssUrl(u) { return 'url("' + String(u).replace(/"/g, '%22') + '")'; }
function applyBackground(cfg) {
  var s = cfg.site || {};
  if (s.title) document.title = s.title;
  var b = document.body.style;
  b.background = '';
  b.backgroundImage = ''; b.backgroundColor = '';
  b.backgroundSize = ''; b.backgroundPosition = '';
  b.backgroundRepeat = ''; b.backgroundAttachment = '';

  if (s.bgMode === 'image' && s.bgValue) {
    b.backgroundImage = cssUrl(s.bgValue);
    b.backgroundSize = 'cover'; b.backgroundPosition = 'center'; b.backgroundRepeat = 'no-repeat';
    return;
  }
  if ((s.bgMode === 'preset' || s.bgMode === 'custom') && s.bgValue) {
    var v = String(s.bgValue).trim();
    if (/^#|^rgb|^hsl/i.test(v)) b.backgroundColor = v;
    else b.backgroundImage = v;
    return;
  }
  if (s.background && /^(http|\/|data:)/.test(s.background)) {
    b.backgroundImage = cssUrl(s.background);
    b.backgroundSize = 'cover'; b.backgroundPosition = 'center'; b.backgroundRepeat = 'no-repeat';
  }
}

// ---------- 时钟 ----------
function tickClock() {
  var now = new Date();
  var p = function (n) { return n < 10 ? '0' + n : '' + n; };
  var t = p(now.getHours()) + ':' + p(now.getMinutes());
  if (SHOW_SECONDS) t += ':' + p(now.getSeconds());
  var c = document.getElementById('clock'); if (c) c.textContent = t;
  var d = document.getElementById('date');
  if (d) d.textContent = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 星期' + WEEK[now.getDay()];
}

// ---------- 搜索 ----------
function initSearch(cfg) {
  var sel = document.getElementById('engineSelect');
  sel.innerHTML = '';
  (cfg.search.engines || []).forEach(function (e) {
    var o = document.createElement('option');
    o.value = e.key; o.textContent = e.name;
    sel.appendChild(o);
  });
  var saved = localStorage.getItem('onlytab_engine');
  var def = cfg.search.defaultEngine || (cfg.search.engines[0] && cfg.search.engines[0].key);
  sel.value = (saved && cfg.search.engines.some(function (e) { return e.key === saved; })) ? saved : def;
  sel.onchange = function () { localStorage.setItem('onlytab_engine', sel.value); };
  document.getElementById('searchForm').onsubmit = function (ev) {
    ev.preventDefault();
    var q = document.getElementById('searchInput').value.trim();
    if (!q) return;
    var eng = (cfg.search.engines || []).filter(function (e) { return e.key === sel.value; })[0] || cfg.search.engines[0];
    if (!eng) return;
    var url = eng.url.replace('{q}', encodeURIComponent(q));
    if (url.indexOf(encodeURIComponent(q)) === -1) url = url + encodeURIComponent(q);
    window.location.href = url;
  };
}

// ---------- 天气（v0.3：本地缓存秒开 + 服务端持久化缓存） ----------
function paintWeather(widgetEl, d, cityLabel) {
  if (!widgetEl || !d) return;
  var cityEl = widgetEl.querySelector('.weather-city');
  var statusEl = widgetEl.querySelector('.weather-status');
  if (!cityEl) return;
  if (d.error) {
    cityEl.textContent = '天气';
    if (statusEl) statusEl.textContent = '获取失败（可在管理页指定城市 / 切换天气源）';
    return;
  }
  if (statusEl) statusEl.textContent = '';
  cityEl.textContent = cityLabel || d._city || d.city || '本地';
  var cur = d.text ? [d.text, textToEmoji(d.text)] : wmo(d.code);
  var tempEl = widgetEl.querySelector('.weather-temp');
  var descEl = widgetEl.querySelector('.weather-desc');
  var hlEl = widgetEl.querySelector('.weather-hl');
  if (tempEl) tempEl.textContent = d.temp + '°';
  if (descEl) descEl.textContent = cur[1] + ' ' + cur[0];
  if (hlEl) hlEl.textContent = '最高 ' + d.high + '° ~ 最低 ' + d.low + '°';

  var fc = widgetEl.querySelector('.forecast');
  if (fc) {
    fc.innerHTML = '';
    for (var i = 1; i <= 5 && i < (d.daily || []).length; i++) {
      var day = d.daily[i];
      var dt = new Date(day.date + (day.date.length === 10 ? 'T00:00:00' : ''));
      var wd = isNaN(dt.getTime()) ? '' : '周' + WEEK[dt.getDay()];
      var em = day.text ? textToEmoji(day.text) : wmo(day.code)[1];
      var el = document.createElement('div');
      el.className = 'fc-day';
      el.innerHTML = '<div class="d">' + wd + '</div><div class="e">' + em +
        '</div><div class="t">' + day.min + '°/' + day.max + '°</div>';
      fc.appendChild(el);
    }
  }
}

function loadCachedWeather() {
  try {
    var o = JSON.parse(localStorage.getItem(WX_CACHE_KEY) || 'null');
    if (o && o.data && (Date.now() - o.t) < 7 * 24 * 3600 * 1000) return o.data;
  } catch (e) {}
  return null;
}
function storeWeather(d) {
  try { localStorage.setItem(WX_CACHE_KEY, JSON.stringify({ t: Date.now(), data: d })); } catch (e) {}
}

function renderWeather() {
  var widgets = Array.prototype.slice.call(document.querySelectorAll('.board-item.widget[data-type="weather"]'));
  if (!widgets.length) return;
  // 1) 立即用本地缓存填充，做到秒开（配合服务端持久化缓存，重启后首屏也不空白）
  var cached = loadCachedWeather();
  if (cached) widgets.forEach(function (w) { paintWeather(w, cached); });

  // 2) 后台取服务端数据（服务端命中持久化缓存时几乎瞬时返回）
  var locOpt = {};
  try { if (window.AbortSignal && AbortSignal.timeout) locOpt.signal = AbortSignal.timeout(6000); } catch (e) {}
  fetch('/api/location', locOpt).then(function (r) { return r.json(); })
    .catch(function () { return null; })
    .then(function (loc) {
      if (loc && loc.error) loc = null;
      loc = loc || {};
      var city = loc.city || loc.name ||
                 (CONFIG && CONFIG.weather && CONFIG.weather.city) || '北京';
      return fetch('/api/weather?lat=' + encodeURIComponent(loc.lat || 0) +
        '&lon=' + encodeURIComponent(loc.lon || 0) +
        '&city=' + encodeURIComponent(city))
        .then(function (r) { return r.json(); })
        .then(function (d) { d._city = loc.name || city; return d; });
    }).then(function (d) {
      if (!d || d.error) {
        if (!cached) widgets.forEach(function (w) { paintWeather(w, { error: true }); });
        return;
      }
      storeWeather(d);
      widgets.forEach(function (w) { paintWeather(w, d); });
    }).catch(function () {
      if (!cached) widgets.forEach(function (w) { paintWeather(w, { error: true }); });
    });
}

// ---------- 样式应用 ----------
function applyStyle(cfg) {
  var s = cfg.style || {};
  var root = document.documentElement.style;
  root.setProperty('--cols', s.columns || 8);
  root.setProperty('--icon-size', (s.iconSize || 46) + 'px');
  root.setProperty('--tab-weight', s.fontWeight || 400);
  root.setProperty('--time-weight', s.timeFontWeight || 400);
  root.setProperty('--time-size', (s.timeFontSize || 76) + 'px');
  root.setProperty('--time-color', s.timeColor || '#ffffff');
  root.setProperty('--tab-color', s.tabColor || '#ffffff');
  root.setProperty('--mcols', s.mobileColumns || 4);
  root.setProperty('--micon', (s.mobileIconSize || 38) + 'px');
  root.setProperty('--mtime-size', (s.mobileTimeSize || 40) + 'px');
  root.setProperty('--mtab-font', (s.mobileTabFontSize || 12) + 'px');
  var blur = parseInt((cfg.site && cfg.site.bgBlur), 10);
  root.setProperty('--glass-blur', (isNaN(blur) ? 14 : blur) + 'px');
  // v0.4 图标分散程度 1~6：写入 --spread（影响格子间距）
  var spread = parseInt(s.iconSpread, 10); if (!spread || spread < 1) spread = 3; if (spread > 6) spread = 6;
  root.setProperty('--spread', spread);
  // 一个图标格高度：图标 + 名称 + 留白，随图标大小与分散度微调；小组件跨行据此对齐
  var iconH = parseInt(s.iconSize, 10) || 46;
  root.setProperty('--cell-h', Math.round(iconH + 34 + spread * 2) + 'px');
  var miconH = parseInt(s.mobileIconSize, 10) || 38;
  root.setProperty('--cell-h-m', Math.round(miconH + 30 + spread * 2) + 'px');
  // v0.4 背景整图特效
  var site = cfg.site || {};
  var fx = site.bgFxMode || 'none';
  var intensity = parseInt(site.bgFxIntensity, 10); if (isNaN(intensity)) intensity = 8;
  intensity = Math.max(0, Math.min(20, intensity));
  var bgFx = document.getElementById('bgFx');
  var rainFx = document.getElementById('rainFx');
  if (bgFx) { bgFx.classList.toggle('on', fx === 'blur'); }
  if (rainFx) { rainFx.classList.toggle('on', fx === 'rain'); }
  root.setProperty('--bg-fx-blur', (fx === 'blur' ? intensity : 0) + 'px');
  root.setProperty('--bg-fx-rain', (fx === 'rain' ? intensity : 0));
  MOBILE_MAX_TABS = Math.max(0, parseInt(s.mobileMaxTabs, 10) || 0);
  SHOW_SECONDS = s.showSeconds !== false;
  applyWidgetSpans();
}

// 每个小组件按自身 span/rowSpan 占用行列数（对齐图标网格）；手机端按手机列数钳制
function currentCols() {
  var isMobile = window.matchMedia('(max-width: 760px)').matches;
  return isMobile ? (CONFIG.style.mobileColumns || 4) : (CONFIG.style.columns || 8);
}
function currentRowMax() {
  // 手机端最多跨 6 行，桌面端最多 8 行
  return window.matchMedia('(max-width: 760px)').matches ? 6 : 8;
}
function applyWidgetSpans() {
  var board = document.getElementById('board');
  if (!board || !CONFIG) return;
  var cols = currentCols();
  var rowMax = currentRowMax();
  Array.prototype.forEach.call(board.querySelectorAll('.board-item.widget'), function (el) {
    var span = parseInt(el.dataset.span, 10) || 4;
    if (span < 1) span = 1; if (span > cols) span = cols;
    var rowSpan = parseInt(el.dataset.rowspan, 10) || 2;
    if (rowSpan < 1) rowSpan = 1; if (rowSpan > rowMax) rowSpan = rowMax;
    el.style.gridColumn = 'span ' + span;
    el.style.gridRow = 'span ' + rowSpan;
  });
}

// ---------- 日历 ----------
function renderCalendar() {
  var nodes = Array.prototype.slice.call(document.querySelectorAll('.board-item.widget[data-type="calendar"]'));
  if (!nodes.length) return;
  var now = new Date();
  var y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
  var lunar = window.getLunar ? window.getLunar(now) : null;
  var firstDay = new Date(y, m - 1, 1).getDay();
  var daysInMonth = new Date(y, m, 0).getDate();
  var daysPrev = new Date(y, m, 0).getDate();
  nodes.forEach(function (root) {
    var t = root.querySelector('.calendar-title'); if (t) t.textContent = y + '年' + m + '月';
    var big = root.querySelector('.calendar-big'); if (big) big.textContent = d;
    var sub = root.querySelector('.calendar-sub'); if (sub) sub.textContent = '星期' + WEEK[now.getDay()];
    var lu = root.querySelector('.calendar-lunar'); if (lu) lu.textContent = lunar ? ('农历 ' + lunar.text) : '';
    var grid = root.querySelector('.calendar-grid');
    if (!grid) return;
    grid.innerHTML = '';
    WEEK.forEach(function (w) { var h = document.createElement('div'); h.className = 'wd'; h.textContent = w; grid.appendChild(h); });
    for (var i = 0; i < 42; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      var dayNum;
      if (i < firstDay) { dayNum = daysPrev - firstDay + 1 + i; cell.classList.add('out'); }
      else if (i >= firstDay + daysInMonth) { dayNum = i - (firstDay + daysInMonth) + 1; cell.classList.add('out'); }
      else { dayNum = i - firstDay + 1; if (dayNum === d) cell.classList.add('today'); }
      cell.textContent = dayNum;
      grid.appendChild(cell);
    }
  });
}

// ---------- 图片轮播（v0.4） ----------
var _carousels = [];
function initCarousels() {
  _carousels.forEach(function (t) { clearInterval(t); });
  _carousels = [];
  Array.prototype.forEach.call(document.querySelectorAll('.wimg-carousel'), function (box) {
    var track = box.querySelector('.wimg-track');
    var dots = Array.prototype.slice.call(box.querySelectorAll('.wimg-dots i'));
    var count = parseInt(box.dataset.count, 10) || (track ? track.children.length : 0);
    var interval = Math.max(1, parseInt(box.dataset.interval, 10) || 4) * 1000;
    if (!track || count < 2) return;
    var idx = 0;
    function go(i) {
      idx = (i + count) % count;
      track.style.transform = 'translateX(-' + (idx * 100) + '%)';
      dots.forEach(function (d, j) { d.classList.toggle('active', j === idx); });
    }
    dots.forEach(function (d) { d.onclick = function () { go(parseInt(d.dataset.i, 10) || 0); }; });
    var timer = setInterval(function () { go(idx + 1); }, interval);
    _carousels.push(timer);
  });
}

// ---------- 混排面板 ----------
function iconHTML(icon, name) {
  var letter = esc((name || '?').trim().charAt(0));
  if (icon && /^(http|\/|data:)/.test(icon)) {
    return '<img src="' + esc(icon) + '" alt="" draggable="false" onerror="this.style.display=\'none\';this.parentNode.textContent=\'' +
      letter + '\'">';
  }
  return letter;
}

function resizeControls(w) {
  if (!CAN_EDIT) return '';
  return '<div class="widget-resize" title="拖动调整大小（宽高均对齐网格）">' +
    '<span class="rz-wminus" title="缩小一列">−</span>' +
    '<span class="rz-grip" title="左右拖动调宽度">⋮⋮</span>' +
    '<span class="rz-wplus" title="放大一列">＋</span>' +
    '<span class="rz-sep"></span>' +
    '<span class="rz-hminus" title="缩小一行">−</span>' +
    '<span class="rz-grip-v" title="上下拖动调高度">≣</span>' +
    '<span class="rz-hplus" title="放大一行">＋</span></div>';
}

function widgetHTML(w) {
  var id = 'w:' + w.id;
  var span = parseInt(w.span, 10) || 4;
  var rowSpan = parseInt(w.rowSpan, 10) || 2;
  var ctrl = resizeControls(w);
  if (w.type === 'weather') {
    return '<div class="board-item widget" data-id="' + esc(id) + '" data-type="weather" data-span="' + span + '" data-rowspan="' + rowSpan + '">' +
      '<div class="panel glass"><div class="weather-head">' +
        '<span class="weather-city">天气</span>' +
        '<span class="hint weather-status"></span></div>' +
      '<div class="weather-temp">--°</div>' +
      '<div class="weather-desc"></div>' +
      '<div class="weather-hl"></div>' +
      '<div class="forecast"></div></div>' + ctrl + '</div>';
  }
  if (w.type === 'image') {
    var imgs = (Array.isArray(w.images) ? w.images : []).filter(function (im) { return im && String(im.url || '').trim(); });
    var scroll = !!w.scroll;
    var interval = Math.max(1, Math.min(60, parseInt(w.scrollInterval, 10) || 4));
    var singleImg = String(w.image || '').trim();
    var singleLink = String(w.link || '').trim();
    var body = '';
    if (!imgs.length && !singleImg) {
      body = '<div class="wimg-link"><div class="wimg-ph">图片组件<br><small>在管理页设置图片</small></div></div>';
    } else if (scroll && imgs.length > 1) {
      // 多图滚动轮播：每张图独立跳转
      var slides = imgs.map(function (im) {
        var u = String(im.url).trim(), l = String(im.link || '').trim();
        var imTag = '<img src="' + esc(u) + '" alt="" draggable="false" onerror="this.style.opacity=0">';
        var inner = l
          ? '<a href="' + esc(l) + '" target="_blank" rel="noopener noreferrer" draggable="false">' + imTag + '</a>'
          : imTag;
        return '<div class="wimg-slide">' + inner + '</div>';
      }).join('');
      var dots = imgs.map(function (_, i) { return '<i data-i="' + i + '"' + (i === 0 ? ' class="active"' : '') + '></i>'; }).join('');
      body = '<div class="wimg-carousel" data-interval="' + interval + '" data-count="' + imgs.length + '">' +
        '<div class="wimg-track">' + slides + '</div><div class="wimg-dots">' + dots + '</div></div>';
    } else {
      // 单图（兼容旧字段，或使用多图里的第一张）
      var u = imgs.length ? String(imgs[0].url).trim() : singleImg;
      var l = imgs.length ? String(imgs[0].link || '').trim() : singleLink;
      var imTag2 = '<img class="wimg" src="' + esc(u) + '" alt="" draggable="false" onerror="this.style.display=\'none\'">';
      body = l
        ? '<a class="wimg-link" href="' + esc(l) + '" target="_blank" rel="noopener noreferrer" draggable="false">' + imTag2 + '</a>'
        : '<div class="wimg-link">' + imTag2 + '</div>';
    }
    return '<div class="board-item widget image-widget" data-id="' + esc(id) + '" data-type="image" data-span="' + span + '" data-rowspan="' + rowSpan + '">' +
      '<div class="panel glass">' + body + '</div>' + ctrl + '</div>';
  }
  // calendar（默认）
  return '<div class="board-item widget" data-id="' + esc(id) + '" data-type="calendar" data-span="' + span + '" data-rowspan="' + rowSpan + '">' +
    '<div class="panel glass"><div class="calendar-head">' +
      '<span class="calendar-title"></span>' +
      '<span class="hint calendar-lunar"></span></div>' +
    '<div class="calendar-big"></div>' +
    '<div class="calendar-sub"></div>' +
    '<div class="calendar-grid"></div></div>' + ctrl + '</div>';
}

function tabHTML(t, id) {
  var url = esc(t.url || '#');
  var title = esc(t.name + (t.url ? '  •  ' + t.url : ''));
  return '<div class="board-item tab" data-id="' + esc(id) + '">' +
    '<a class="hit icon-hit" href="' + url + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' + title + '">' +
      '<div class="icon">' + iconHTML(t.icon, t.name) + '</div></a>' +
    '<a class="hit name-hit" href="' + url + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' + title + '">' +
      '<div class="name">' + esc(t.name || '') + '</div></a>' +
    '</div>';
}

function validIds() {
  return (CONFIG.widgets || []).map(function (w) { return 'w:' + w.id; })
    .concat((CONFIG.tabs || []).map(function (t) { return 't:' + t.id; }));
}

function getOrder() {
  var ids = validIds();
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem('onlytab_order') || 'null'); } catch (e) {}
  if (Array.isArray(saved) && saved.length === ids.length &&
      ids.every(function (x) { return saved.indexOf(x) > -1; })) return saved;
  var o = ((CONFIG.layout && CONFIG.layout.order) || []).filter(function (x) { return ids.indexOf(x) > -1; });
  ids.forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); });
  return o;
}

function applyOrderToDOM(order) {
  var board = document.getElementById('board');
  order.forEach(function (id) {
    var el = board.querySelector('.board-item[data-id="' + id + '"]');
    if (el) board.appendChild(el);
  });
}

function renderBoard() {
  var board = document.getElementById('board');
  var html = '';
  (CONFIG.widgets || []).forEach(function (w) { html += widgetHTML(w); });
  (CONFIG.tabs || []).forEach(function (t) { html += tabHTML(t, 't:' + t.id); });
  board.innerHTML = html;
  applyOrderToDOM(getOrder());
  applyWidgetSpans();
}

function applyMobileLimit() {
  var board = document.getElementById('board');
  if (!board) return;
  var isMobile = window.matchMedia('(max-width: 760px)').matches;
  var limit = (isMobile && MOBILE_MAX_TABS > 0) ? MOBILE_MAX_TABS : Infinity;
  Array.prototype.forEach.call(board.querySelectorAll('.board-item.tab'), function (el, i) {
    el.style.display = (i < limit) ? '' : 'none';
  });
}

// ---------- 拖动排序（仅登录后可操作） + 大小调整 ----------
var _drag = null, _lpTimer = null, _suppressClick = false;
var _resize = null;
function itemFrom(node) { return node && node.closest ? node.closest('.board-item') : null; }
function clearDropMarks() {
  Array.prototype.forEach.call(
    document.querySelectorAll('.board-item.drop-before,.board-item.drop-after'),
    function (el) { el.classList.remove('drop-before', 'drop-after'); });
}
function toast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
}

function adminHeaders() {
  var token = sessionStorage.getItem('onlytab_admin_token') ||
              localStorage.getItem('onlytab_admin_token') || '';
  var headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-admin-token'] = token;
  return headers;
}

function setOrder(order) {
  var ids = validIds();
  var clean = order.filter(function (x) { return ids.indexOf(x) > -1; });
  ids.forEach(function (x) { if (clean.indexOf(x) < 0) clean.push(x); });
  localStorage.setItem('onlytab_order', JSON.stringify(clean));
  applyOrderToDOM(clean);
  fetch('/api/order', { method: 'POST', headers: adminHeaders(), body: JSON.stringify({ order: clean }) })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j.ok) { localStorage.removeItem('onlytab_order'); CONFIG.layout.order = clean; }
      else toast('排序未保存（会话可能已失效，请重新登录）');
    })
    .catch(function () { toast('排序已存本机，稍后同步'); });
}

function commitMove(id, targetId, after) {
  var order = getOrder().slice();
  var from = order.indexOf(id);
  if (from < 0) return;
  order.splice(from, 1);
  var to = order.indexOf(targetId);
  if (to < 0) return;
  if (after) to++;
  order.splice(to, 0, id);
  setOrder(order);
}

// 保存小组件实例（增删改/大小）到服务端
function saveWidgets(widgets) {
  return fetch('/api/widgets', {
    method: 'POST', headers: adminHeaders(), body: JSON.stringify({ widgets: widgets })
  }).then(function (r) { return r.json(); });
}

function setWidgetSize(widgetId, span, rowSpan) {
  var cols = currentCols();
  var rowMax = currentRowMax();
  span = Math.max(1, Math.min(cols, parseInt(span, 10) || 4));
  rowSpan = Math.max(1, Math.min(rowMax, parseInt(rowSpan, 10) || 2));
  var list = (CONFIG.widgets || []).map(function (w) {
    var o = {}; Object.keys(w).forEach(function (k) { o[k] = w[k]; });
    if (o.id === widgetId) { o.span = span; o.rowSpan = rowSpan; }
    return o;
  });
  var el = document.querySelector('.board-item.widget[data-id="w:' + widgetId + '"]');
  if (el) { el.dataset.span = span; el.dataset.rowspan = rowSpan; el.style.gridColumn = 'span ' + span; el.style.gridRow = 'span ' + rowSpan; }
  CONFIG.widgets = list;
  saveWidgets(list).then(function (j) {
    if (j && j.ok) { CONFIG.layout.order = j.order || CONFIG.layout.order; toast('大小已保存'); }
    else toast('大小未保存（请重新登录）');
  }).catch(function () { toast('大小未保存（网络错误）'); });
}
// 兼容旧调用
function setWidgetSpan(widgetId, span) {
  var el = document.querySelector('.board-item.widget[data-id="w:' + widgetId + '"]');
  setWidgetSize(widgetId, span, el ? (parseInt(el.dataset.rowspan, 10) || 2) : 2);
}

function initBoardInteractions() {
  var board = document.getElementById('board');

  // 拖动排序：仅登录可用；未登录时点击提示
  board.addEventListener('pointerdown', function (e) {
    var item = itemFrom(e.target);
    if (!item) return;
    // 大小控件区域不触发拖动
    if (e.target.closest('.widget-resize')) return;
    if (!CAN_EDIT) {
      toast('请先在管理页登录，才能调整排序');
      return;
    }
    if (e.button !== undefined && e.button !== 0) return;
    _drag = {
      id: item.dataset.id, x: e.clientX, y: e.clientY, el: item, pid: e.pointerId,
      touch: e.pointerType === 'touch', active: false, armed: false,
      target: null, after: false
    };
    if (_drag.touch) {
      _lpTimer = setTimeout(function () {
        if (_drag) { _drag.armed = true; _drag.el.classList.add('drag-ready'); }
      }, 220);
    }
  });
  board.addEventListener('dragstart', function (e) { e.preventDefault(); });

  window.addEventListener('pointermove', function (e) {
    if (!_drag || e.pointerId !== _drag.pid) return;
    var dist = Math.hypot(e.clientX - _drag.x, e.clientY - _drag.y);
    if (!_drag.active) {
      if (_drag.touch && !_drag.armed) return;
      if (dist < 7) return;
      _drag.active = true;
      _drag.el.classList.add('dragging');
      _drag.el.classList.remove('drag-ready');
      document.body.classList.add('dragging-active');
    }
    if (e.cancelable) e.preventDefault();
    var under = document.elementFromPoint(e.clientX, e.clientY);
    var over = itemFrom(under);
    clearDropMarks();
    if (over && over !== _drag.el && over.parentNode === board) {
      var r = over.getBoundingClientRect();
      _drag.target = over.dataset.id;
      _drag.after = (e.clientX > r.left + r.width / 2);
      over.classList.add(_drag.after ? 'drop-after' : 'drop-before');
    } else { _drag.target = null; }
  }, { passive: false });

  window.addEventListener('touchmove', function (e) {
    if (_drag && _drag.active && e.cancelable) e.preventDefault();
  }, { passive: false });

  function finishDrag() {
    clearTimeout(_lpTimer);
    if (!_drag) return;
    if (_drag.active) {
      _suppressClick = true;
      clearDropMarks();
      _drag.el.classList.remove('dragging', 'drag-ready');
      document.body.classList.remove('dragging-active');
      if (_drag.target && _drag.target !== _drag.id) commitMove(_drag.id, _drag.target, _drag.after);
    } else if (_drag.armed) {
      _drag.el.classList.remove('drag-ready');
    }
    _drag = null;
  }
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', function () {
    clearTimeout(_lpTimer);
    if (_drag) {
      _drag.el.classList.remove('dragging', 'drag-ready');
      document.body.classList.remove('dragging-active');
      clearDropMarks(); _drag = null;
    }
  });
  board.addEventListener('click', function (e) {
    if (_suppressClick) { e.preventDefault(); e.stopPropagation(); _suppressClick = false; }
  }, true);

  // 大小调整：宽/高 − ＋ 按钮 + grip 拖动（按格子吸附）
  board.addEventListener('click', function (e) {
    var wm = e.target.closest('.rz-wminus'), wp = e.target.closest('.rz-wplus');
    var hm = e.target.closest('.rz-hminus'), hp = e.target.closest('.rz-hplus');
    if (!wm && !wp && !hm && !hp) return;
    e.preventDefault(); e.stopPropagation();
    var item = e.target.closest('.board-item.widget');
    if (!item) return;
    var wid = (item.dataset.id || '').replace(/^w:/, '');
    var span = parseInt(item.dataset.span, 10) || 4;
    var rowSpan = parseInt(item.dataset.rowspan, 10) || 2;
    if (wm || wp) span += (wp ? 1 : -1);
    if (hm || hp) rowSpan += (hp ? 1 : -1);
    setWidgetSize(wid, span, rowSpan);
  });

  board.addEventListener('pointerdown', function (e) {
    var gripW = e.target.closest('.rz-grip');
    var gripH = e.target.closest('.rz-grip-v');
    if ((!gripW && !gripH) || !CAN_EDIT) return;
    var item = gripW ? gripW.closest('.board-item.widget') : gripH.closest('.board-item.widget');
    if (!item) return;
    e.preventDefault(); e.stopPropagation();
    var boardRect = board.getBoundingClientRect();
    var css = window.getComputedStyle(board);
    var cols = currentCols();
    var colW = boardRect.width / cols;
    var rowH = parseFloat(css.gridAutoRows) || 96;
    var rowGap = parseFloat(css.rowGap) || 14;
    _resize = { wid: (item.dataset.id || '').replace(/^w:/, ''),
      startX: e.clientX, startY: e.clientY,
      startSpan: parseInt(item.dataset.span, 10) || 4,
      startRowSpan: parseInt(item.dataset.rowspan, 10) || 2,
      colW: colW, rowUnit: rowH + rowGap, vertical: !!gripH, pid: e.pointerId };
  });
  window.addEventListener('pointermove', function (e) {
    if (!_resize || e.pointerId !== _resize.pid) return;
    e.preventDefault();
    var el = document.querySelector('.board-item.widget[data-id="w:' + _resize.wid + '"]');
    if (!el) return;
    if (_resize.vertical) {
      var dRow = Math.round((e.clientY - _resize.startY) / (_resize.rowUnit || 96));
      var r = Math.max(1, Math.min(currentRowMax(), _resize.startRowSpan + dRow));
      el.dataset.rowspan = r; el.style.gridRow = 'span ' + r;
    } else {
      var dCol = Math.round((e.clientX - _resize.startX) / (_resize.colW || 60));
      var s = Math.max(1, Math.min(currentCols(), _resize.startSpan + dCol));
      el.dataset.span = s; el.style.gridColumn = 'span ' + s;
    }
  }, { passive: false });
  window.addEventListener('pointerup', function () {
    if (!_resize) return;
    var el = document.querySelector('.board-item.widget[data-id="w:' + _resize.wid + '"]');
    if (el) setWidgetSize(_resize.wid, parseInt(el.dataset.span, 10) || 4, parseInt(el.dataset.rowspan, 10) || 2);
    _resize = null;
  });
}

// ---------- 底部 / 管理入口 ----------
var POLICE_ICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23fff"><path d="M12 1.6 3.5 5v6.2c0 5.3 3.6 9.7 8.5 11.2 4.9-1.5 8.5-5.9 8.5-11.2V5L12 1.6zm0 2.3 6.3 2.6v5C18.3 14.9 15.6 18.6 12 19.9 8.4 18.6 5.7 14.9 5.7 11.4V6.5L12 3.9zm-1 4.1v6.3h2V8H11z"/></svg>'
);
function renderFooter(cfg) {
  var s = cfg.site || {};
  var parts = [];
  if (s.copyright) parts.push('<span>' + esc(s.copyright) + '</span>');
  if (s.icp) parts.push('<a href="https://beian.miit.gov.cn" target="_blank" rel="noopener">' + esc(s.icp) + '</a>');
  if (s.police) {
    var ico = (s.policeIcon !== false)
      ? '<img src="' + POLICE_ICON + '" alt="" style="width:14px;height:14px;vertical-align:-2px;">'
      : '';
    parts.push('<a class="beian-link" href="https://www.beian.gov.cn" target="_blank" rel="noopener">' + ico + esc(s.police) + '</a>');
  }
  document.getElementById('footer').innerHTML = parts.join('<span class="sep">|</span>');
}

function addAdminLink() {
  var a = document.createElement('a');
  a.href = '/admin'; a.title = '管理'; a.textContent = '⚙';
  a.style.cssText = 'position:fixed;left:14px;top:14px;width:38px;height:38px;' +
    'display:flex;align-items:center;justify-content:center;border-radius:50%;' +
    'background:var(--glass);border:1px solid var(--glass-border);color:#fff;' +
    'backdrop-filter:blur(10px);font-size:18px;cursor:pointer;z-index:50;';
  document.body.appendChild(a);
}

// ---------- 启动 ----------
async function boot() {
  tickClock();
  setInterval(tickClock, 1000);
  try { CONFIG = await (await fetch('/api/config')).json(); }
  catch (e) { CONFIG = null; }
  if (!CONFIG) CONFIG = { site: {}, search: { engines: [] }, weather: {}, tabs: [], layout: {}, widgets: [] };
  if (!CONFIG.tabs) CONFIG.tabs = [];
  CONFIG.tabs.forEach(function (t, i) { if (!t.id) t.id = 't' + (i + 1); });
  if (!CONFIG.style) CONFIG.style = {};
  if (!CONFIG.layout) CONFIG.layout = { order: [] };
  if (!Array.isArray(CONFIG.widgets) || !CONFIG.widgets.length) {
    CONFIG.widgets = [
      { id: 'weather', type: 'weather', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4 },
      { id: 'calendar', type: 'calendar', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4 },
      { id: 'image', type: 'image', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4 }
    ];
  }

  // 判断登录态：决定是否可以拖动排序 / 调整大小（v0.3 排序需登录）
  var token = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || '';
  if (token) {
    try {
      var r = await fetch('/api/account', { headers: { 'x-admin-token': token } });
      CAN_EDIT = r.ok;
    } catch (e) { CAN_EDIT = false; }
  }
  if (CAN_EDIT) document.body.classList.add('can-edit');

  applyBackground(CONFIG);
  applyStyle(CONFIG);
  initSearch(CONFIG);
  renderBoard();
  applyMobileLimit();
  initBoardInteractions();
  renderWeather();
  renderCalendar();
  initCarousels();
  renderFooter(CONFIG);
  addAdminLink();

  var t = null;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () { applyWidgetSpans(); applyMobileLimit(); }, 120);
  });
}

boot();
