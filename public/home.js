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
var CAN_EDIT = false;   // v0.3：是否已登录（管理员）
var EDIT_MODE = false;  // v0.5：是否处于编辑模式（登录后由左上角「编辑」按钮切换）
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

// ---------- 搜索（v0.5：引擎用图标按钮） ----------
function initSearch(cfg) {
  var bar = document.getElementById('engineBar');
  var list = (cfg.search && cfg.search.engines) || [];
  if (!bar) return;
  bar.innerHTML = list.map(function (e) {
    var hasIcon = e.icon && /^(http|\/|data:)/.test(e.icon);
    var inner = hasIcon
      ? '<img src="' + esc(e.icon) + '" alt="" draggable="false">'
      : '<span class="eng-letter">' + esc((e.name || '?').trim().charAt(0)) + '</span>';
    return '<button type="button" class="engine-btn" data-key="' + esc(e.key) + '" title="' + esc(e.name || '') +
      '" role="radio" aria-checked="false">' + inner + '</button>';
  }).join('');

  var saved = localStorage.getItem('onlytab_engine');
  var def = (cfg.search && cfg.search.defaultEngine) || (list[0] && list[0].key) || '';
  var cur = (saved && list.some(function (e) { return e.key === saved; })) ? saved : def;

  function select(key) {
    cur = key;
    localStorage.setItem('onlytab_engine', key);
    Array.prototype.forEach.call(bar.querySelectorAll('.engine-btn'), function (b) {
      var on = b.dataset.key === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }
  Array.prototype.forEach.call(bar.querySelectorAll('.engine-btn'), function (b) {
    b.onclick = function () { select(b.dataset.key); };
  });
  select(cur);

  var form = document.getElementById('searchForm');
  if (form) form.onsubmit = function (ev) {
    ev.preventDefault();
    var q = document.getElementById('searchInput').value.trim();
    if (!q) return;
    var eng = list.filter(function (e) { return e.key === cur; })[0] || list[0];
    if (!eng) return;
    var url = String(eng.url || '').replace('{q}', encodeURIComponent(q));
    if (url.indexOf(encodeURIComponent(q)) === -1) url = url + encodeURIComponent(q);
    window.location.href = url;
  };
}

// ---------- v0.5：基础样式变量（写入 #baseVars 样式块，便于被自定义 CSS 覆盖） ----------
function setBaseVars(map) {
  var el = document.getElementById('baseVars');
  if (!el) {
    el = document.createElement('style');
    el.id = 'baseVars';
    document.head.appendChild(el);
  }
  var lines = [];
  for (var k in map) {
    if (!Object.prototype.hasOwnProperty.call(map, k)) continue;
    if (map[k] === '' || map[k] === null || map[k] === undefined) continue;
    lines.push('  ' + k + ':' + map[k] + ';');
  }
  el.textContent = ':root{\n' + lines.join('\n') + '\n}';
  // 保证基础变量块始终排在自定义 CSS 之前，用户样式才能覆盖
  var custom = document.getElementById('customCss');
  if (custom && custom.previousElementSibling !== el) {
    el.parentNode.insertBefore(el, custom);
  }
  return el;
}

// ---------- v0.5：自定义整体样式（控制台「站点与样式」里的 CSS） ----------
function applyCustomCss(cfg) {
  var css = (cfg.site && cfg.site.customCss) || '';
  var el = document.getElementById('customCss');
  if (!css) { if (el) el.parentNode.removeChild(el); return; }
  if (!el) {
    el = document.createElement('style');
    el.id = 'customCss';
    var base = document.getElementById('baseVars');
    if (base && base.parentNode) base.parentNode.insertBefore(el, base.nextSibling);
    else document.head.appendChild(el);
  }
  el.textContent = css;
}

// ---------- v0.5：单个小组件的独立样式 ----------
function hexToRgba(hex, a) {
  var h = String(hex || '').replace('#', '');
  if (h.length !== 6) return '';
  var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
function widgetStyleAttr(w) {
  var st = (w && w.style) || {};
  var css = [];
  if (st.color) css.push('--w-color:' + st.color);
  if (st.fontFamily) css.push('--w-font:' + st.fontFamily);
  var fs = parseInt(st.fontSize, 10);
  if (fs >= 10) { css.push('--w-fs:' + fs + 'px'); css.push('--w-fs-scale:' + (fs / 14).toFixed(3)); }
  if (st.fontWeight) css.push('--w-fw:' + st.fontWeight);
  if (st.bg) {
    var op = (st.bgOpacity == null ? 14 : st.bgOpacity) / 100;
    var rgba = hexToRgba(st.bg, op);
    if (rgba) css.push('--w-bg:' + rgba);
  }
  var blur = parseInt(st.blur, 10);
  if (blur >= 0) css.push('--w-blur:' + blur + 'px');
  var radius = parseInt(st.radius, 10);
  if (radius >= 0) css.push('--w-radius:' + radius + 'px');
  return css.length ? ' style="' + esc(css.join(';')) + '"' : '';
}
function effectClass(w) {
  var e = (w && w.style && w.style.effect) || 'none';
  return (e && e !== 'none') ? ' fx-' + e : '';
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
  var site = cfg.site || {};
  // v0.5：改为注入 #baseVars 样式块，而非 <html> 内联样式，
  // 这样用户在「自定义 CSS」里写 :root{--icon-size:54px} 才能覆盖这些默认值。
  var v = {};
  v['--cols'] = s.columns || 8;
  v['--icon-size'] = (s.iconSize || 46) + 'px';
  v['--tab-weight'] = s.fontWeight || 400;
  v['--time-weight'] = s.timeFontWeight || 400;
  v['--time-size'] = (s.timeFontSize || 76) + 'px';
  v['--time-color'] = s.timeColor || '#ffffff';
  v['--tab-color'] = s.tabColor || '#ffffff';
  v['--mcols'] = s.mobileColumns || 4;
  v['--micon'] = (s.mobileIconSize || 38) + 'px';
  v['--mtime-size'] = (s.mobileTimeSize || 40) + 'px';
  v['--mtab-font'] = (s.mobileTabFontSize || 12) + 'px';
  var blur = parseInt(site.bgBlur, 10);
  v['--glass-blur'] = (isNaN(blur) ? 14 : blur) + 'px';
  // v0.4 图标分散程度 1~6：写入 --spread（影响格子间距）
  var spread = parseInt(s.iconSpread, 10); if (!spread || spread < 1) spread = 3; if (spread > 6) spread = 6;
  v['--spread'] = spread;
  // 一个图标格高度：图标 + 名称 + 留白，随图标大小与分散度微调；小组件跨行据此对齐
  var iconH = parseInt(s.iconSize, 10) || 46;
  v['--cell-h'] = Math.round(iconH + 34 + spread * 2) + 'px';
  var miconH = parseInt(s.mobileIconSize, 10) || 38;
  v['--cell-h-m'] = Math.round(miconH + 30 + spread * 2) + 'px';
  // v0.4 背景整图特效
  var fx = site.bgFxMode || 'none';
  var intensity = parseInt(site.bgFxIntensity, 10); if (isNaN(intensity)) intensity = 8;
  intensity = Math.max(0, Math.min(20, intensity));
  v['--bg-fx-blur'] = (fx === 'blur' ? intensity : 0) + 'px';
  v['--bg-fx-rain'] = (fx === 'rain' ? intensity : 0);
  setBaseVars(v);
  // 背景特效层类名（不受变量影响，单独处理）
  var bgFx = document.getElementById('bgFx');
  var rainFx = document.getElementById('rainFx');
  if (bgFx) { bgFx.classList.toggle('on', fx === 'blur'); }
  if (rainFx) { rainFx.classList.toggle('on', fx === 'rain'); }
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
  Array.prototype.forEach.call(board.querySelectorAll('.board-item.widget, .board-item.group'), function (el) {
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
  if (!CAN_EDIT || !EDIT_MODE) return '';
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
  var stAttr = widgetStyleAttr(w);
  var fx = effectClass(w);
  var open = '<div class="board-item widget' + (w.type === 'image' ? ' image-widget' : '') + '" data-id="' + esc(id) +
    '" data-type="' + esc(w.type) + '" data-span="' + span + '" data-rowspan="' + rowSpan + '">' +
    '<div class="panel glass' + fx + '"' + stAttr + '>';
  if (w.type === 'weather') {
    return open + '<div class="weather-head">' +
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
      body = '<div class="wimg-link"><div class="wimg-ph">图片组件<br><small>在控制台设置图片</small></div></div>';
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
    return open + body + '</div>' + ctrl + '</div>';
  }
  // calendar（默认）
  return open + '<div class="calendar-head">' +
      '<span class="calendar-title"></span>' +
      '<span class="hint calendar-lunar"></span></div>' +
    '<div class="calendar-big"></div>' +
    '<div class="calendar-sub"></div>' +
    '<div class="calendar-grid"></div></div>' + ctrl + '</div>';
}

function tabHTML(t, id) {
  var url = esc(t.url || '#');
  var title = esc(t.name + (t.url ? '  •  ' + t.url : ''));
  return '<div class="board-item tab" data-id="' + esc(id) + '" data-tab="' + esc(t.id) + '">' +
    '<a class="hit icon-hit" href="' + url + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' + title + '">' +
      '<div class="icon">' + iconHTML(t.icon, t.name) + '</div></a>' +
    '<a class="hit name-hit" href="' + url + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' + title + '">' +
      '<div class="name">' + esc(t.name || '') + '</div></a>' +
    '</div>';
}

// ---------- v0.5：分组 ----------
function groupMembers(gid) {
  return (CONFIG.tabs || []).filter(function (t) { return t.group === gid; });
}
function groupShape(g) {
  var n = groupMembers(g.id).length || 1;
  var cols = n <= 2 ? 2 : (n <= 9 ? 3 : 4);
  var rows = Math.max(1, Math.min(4, Math.ceil(n / cols)));
  return { cols: cols, rows: rows };
}
function groupHTML(g) {
  var mem = groupMembers(g.id);
  var sp = groupShape(g);
  var icons = mem.map(function (t) {
    return '<a class="group-item" href="' + esc(t.url || '#') + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' +
      esc(t.name + (t.url ? '  •  ' + t.url : '')) + '">' +
      '<span class="icon">' + iconHTML(t.icon, t.name) + '</span>' +
      '<span class="name">' + esc(t.name || '') + '</span></a>';
  }).join('');
  return '<div class="board-item group" data-id="g:' + esc(g.id) + '" data-group="' + esc(g.id) +
    '" data-span="' + sp.cols + '" data-rowspan="' + sp.rows + '">' +
    '<div class="panel glass">' +
      '<div class="group-head">' +
        '<span class="group-name" data-gname="' + esc(g.id) + '" title="编辑模式下双击可改名">' + esc(g.name) + '</span>' +
        '<button class="group-open" type="button" data-opengroup="' + esc(g.id) + '" title="一键打开分组内全部页面">' +
          '<svg viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M20 4l-8 8"/><path d="M18 14v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="group-grid" style="grid-template-columns:repeat(' + sp.cols + ',minmax(0,1fr))">' + icons + '</div>' +
    '</div></div>';
}

// 顶层顺序：分组 / 小组件 / 未分组标签（分组内的标签不占顶层位置）
function validIds() {
  var ids = [];
  (CONFIG.groups || []).forEach(function (g) { ids.push('g:' + g.id); });
  (CONFIG.widgets || []).forEach(function (w) { ids.push('w:' + w.id); });
  (CONFIG.tabs || []).forEach(function (t) { if (!t.group) ids.push('t:' + t.id); });
  return ids;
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

function refreshBoard() {
  renderBoard();
  applyMobileLimit();
  renderWeather();
  renderCalendar();
  initCarousels();
}

function renderBoard() {
  var board = document.getElementById('board');
  var html = '';
  (CONFIG.groups || []).forEach(function (g) { html += groupHTML(g); });
  (CONFIG.widgets || []).forEach(function (w) { html += widgetHTML(w); });
  (CONFIG.tabs || []).forEach(function (t) { if (!t.group) html += tabHTML(t, 't:' + t.id); });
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
    document.querySelectorAll('.board-item.drop-before,.board-item.drop-after,.board-item.drop-overlap,.board-item.drop-into'),
    function (el) { el.classList.remove('drop-before', 'drop-after', 'drop-overlap', 'drop-into'); });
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
  var to = order.indexOf(targetId);
  if (to < 0) return;
  // v0.5：控制台可关闭「自动补位」——关闭时与目标位置直接交换，其余图标不动
  var auto = !(CONFIG.layout && CONFIG.layout.autoCompact === false);
  if (!auto) {
    var t = order[from]; order[from] = order[to]; order[to] = t;
    setOrder(order);
    return;
  }
  order.splice(from, 1);
  to = order.indexOf(targetId);
  if (to < 0) return;
  if (after) to++;
  order.splice(to, 0, id);
  setOrder(order);
}

// ---------- v0.5：分组操作（保存到 /api/groups） ----------
function saveGroups(payload) {
  var groups = (CONFIG.groups || []).map(function (g) { return { id: g.id, name: g.name }; });
  var tabs = (CONFIG.tabs || []).map(function (t) { return { id: t.id, group: t.group || '' }; });
  return fetch('/api/groups', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify({
      groups: (payload && payload.groups) || groups,
      tabs: (payload && payload.tabs) || tabs,
      order: (payload && payload.order) || getOrder()
    })
  }).then(function (r) { return r.json(); });
}

function afterGroupsChanged(j) {
  if (!j || !j.ok) { toast('分组未保存（请重新登录）'); return; }
  CONFIG.groups = j.groups;
  CONFIG.layout.order = j.order;
  refreshBoard();
  toast('分组已保存');
}

// 把若干标签并成一个新分组（拖动重叠时触发）
function createGroupWith(tabIds, insertAfterId) {
  var used = (CONFIG.groups || []).map(function (g) { return g.id; });
  var seq = 1; while (used.indexOf('g' + seq) > -1) seq++;
  var gid = 'g' + seq;
  var before = getOrder();
  var pos = insertAfterId ? before.indexOf(insertAfterId) : -1;
  CONFIG.groups = (CONFIG.groups || []).concat([{ id: gid, name: '新建分组' }]);
  CONFIG.tabs.forEach(function (t) { if (tabIds.indexOf(t.id) > -1) t.group = gid; });
  var order = before.filter(function (x) { return tabIds.indexOf(x.replace(/^t:/, '')) < 0 && x !== 'g:' + gid; });
  if (pos < 0) order.push('g:' + gid);
  else order.splice(Math.min(pos, order.length), 0, 'g:' + gid);
  saveGroups({ order: order }).then(afterGroupsChanged).catch(function () { toast('分组未保存（网络错误）'); });
}

// 把标签拖进已有分组
function joinGroup(tabId, gid) {
  CONFIG.tabs.forEach(function (t) { if (t.id === tabId) t.group = gid; });
  var order = getOrder().filter(function (x) { return x !== 't:' + tabId; });
  saveGroups({ order: order }).then(afterGroupsChanged).catch(function () { toast('分组未保存（网络错误）'); });
}

// 双击改名 / 一键打开整组
function renameGroup(gid, name) {
  CONFIG.groups.forEach(function (g) { if (g.id === gid) g.name = name; });
  saveGroups().then(afterGroupsChanged).catch(function () { toast('改名未保存'); });
}
function openGroup(gid) {
  var mem = groupMembers(gid).filter(function (t) { return /^https?:/i.test(t.url || ''); });
  mem.forEach(function (t, i) {
    setTimeout(function () { window.open(t.url, '_blank', 'noopener'); }, i * 260);
  });
  if (!mem.length) toast('分组里没有可打开的链接');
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
    // v0.5：只有「已登录 + 编辑模式」才能拖动；点击链接/分组按钮时不进入拖动
    if (!EDIT_MODE) {
      if (e.target.closest('a,button')) return;
      toast(CAN_EDIT ? '点左上角「编辑」进入编辑模式后再拖动' : '请先在控制台登录，才能调整排序');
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
    _drag.target = null; _drag.overlap = false;
    if (over && over !== _drag.el && over.parentNode === board) {
      var r = over.getBoundingClientRect();
      var dragIsTab = _drag.id.indexOf('t:') === 0;
      var overId = over.dataset.id || '';
      var overIsTab = overId.indexOf('t:') === 0;
      var overIsGroup = overId.indexOf('g:') === 0;
      var relX = (e.clientX - r.left) / Math.max(1, r.width);
      var relY = (e.clientY - r.top) / Math.max(1, r.height);
      _drag.target = overId;
      if (dragIsTab && overIsGroup) {
        // 拖进已有分组
        over.classList.add('drop-into');
        _drag.overlap = true;
      } else if (dragIsTab && overIsTab && relY > 0.28 && relY < 0.72 && relX > 0.1 && relX < 0.9) {
        // 两个图标重叠 -> 新建分组
        over.classList.add('drop-overlap');
        _drag.overlap = true;
      } else {
        _drag.after = (e.clientX > r.left + r.width / 2);
        over.classList.add(_drag.after ? 'drop-after' : 'drop-before');
      }
    }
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
      if (_drag.target && _drag.target !== _drag.id) {
        var dragId = _drag.id, tid = _drag.target;
        var dragIsTab = dragId.indexOf('t:') === 0;
        var tidIsTab = tid.indexOf('t:') === 0;
        var tidIsGroup = tid.indexOf('g:') === 0;
        if (dragIsTab && tidIsGroup && _drag.overlap) {
          joinGroup(dragId.slice(2), tid.slice(2));
        } else if (dragIsTab && tidIsTab && _drag.overlap) {
          createGroupWith([dragId.slice(2), tid.slice(2)], tid);
        } else {
          commitMove(dragId, tid, _drag.after);
        }
      }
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
    if ((!gripW && !gripH) || !EDIT_MODE) return;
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
  // v0.5：分组右上角「一键打开整组」+ 双击分组名改名
  board.addEventListener('click', function (e) {
    var ob = e.target.closest('[data-opengroup]');
    if (!ob) return;
    e.preventDefault(); e.stopPropagation();
    openGroup(ob.dataset.opengroup);
  });
  board.addEventListener('dblclick', function (e) {
    var nm = e.target.closest('[data-gname]');
    if (!nm || !EDIT_MODE) return;
    e.preventDefault(); e.stopPropagation();
    var gid = nm.dataset.gname;
    var old = (nm.textContent || '').trim();
    nm.setAttribute('contenteditable', 'true');
    nm.focus();
    try {
      var sel = window.getSelection(); var rg = document.createRange();
      rg.selectNodeContents(nm); sel.removeAllRanges(); sel.addRange(rg);
    } catch (err) {}
    function done(save) {
      nm.removeAttribute('contenteditable');
      var v = (nm.textContent || '').trim().slice(0, 40) || old;
      nm.textContent = v;
      nm.removeEventListener('blur', onBlur);
      nm.removeEventListener('keydown', onKey);
      if (save && v !== old) renameGroup(gid, v);
    }
    function onBlur() { done(true); }
    function onKey(ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); nm.blur(); }
      if (ev.key === 'Escape') { ev.preventDefault(); done(false); }
    }
    nm.addEventListener('blur', onBlur);
    nm.addEventListener('keydown', onKey);
  });

  // 编辑模式下不响应链接跳转（避免拖动时误开页面）
  board.addEventListener('click', function (e) {
    if (!EDIT_MODE) return;
    if (e.target.closest('[data-opengroup]')) return;
    var a = e.target.closest('a');
    if (a) e.preventDefault();
  }, true);
}
// ---------- 底部 / 控制台入口 ----------
// v0.5：改为内联 SVG（原 data URI 的 %23 被二次编码，fill 变黑、图标发暗且基线错位）
var POLICE_SVG = '<svg class="beian-ico" viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M12 1.7 4 5.1v6.2c0 5.1 3.4 9.4 8 10.9 4.6-1.5 8-5.8 8-10.9V5.1L12 1.7zm0 2.4 6 2.55v5.25c0 3.9-2.5 7.2-6 8.5-3.5-1.3-6-4.6-6-8.5V6.65L12 4.1z"/>' +
  '<path d="M11.15 7.7h1.7v5.6h-1.7zM11.15 14.9h1.7v1.7h-1.7z"/>' +
  '</svg>';

function renderFooter(cfg) {
  var s = cfg.site || {};
  var parts = [];
  if (s.copyright) parts.push('<span>' + esc(s.copyright) + '</span>');
  if (s.icp) parts.push('<a href="https://beian.miit.gov.cn" target="_blank" rel="noopener">' + esc(s.icp) + '</a>');
  if (s.police) {
    var ico = (s.policeIcon !== false) ? POLICE_SVG : '';
    parts.push('<a class="beian-link" href="https://www.beian.gov.cn" target="_blank" rel="noopener">' +
      ico + '<span>' + esc(s.police) + '</span></a>');
  }
  document.getElementById('footer').innerHTML = parts.join('<span class="sep">|</span>');
}

// v0.5：左上角浮出按钮（控制台 / 编辑），只在鼠标移到左上角时出现
function initCornerActions() {
  var box = document.getElementById('cornerActions');
  var edit = document.getElementById('editBtn');
  if (!box) return;
  if (CAN_EDIT && edit) edit.classList.remove('hidden');
  document.addEventListener('mousemove', function (e) {
    var near = (e.clientX < 90 && e.clientY < 90) || box.contains(e.target);
    box.classList.toggle('show', near);
  }, { passive: true });
  document.addEventListener('mouseleave', function () { box.classList.remove('show'); });
  if (edit) edit.onclick = function (e) { e.preventDefault(); toggleEdit(); };
}

function toggleEdit() {
  if (!CAN_EDIT) { toast('请先在控制台登录'); return; }
  EDIT_MODE = !EDIT_MODE;
  document.body.classList.toggle('editing', EDIT_MODE);
  var edit = document.getElementById('editBtn');
  if (edit) {
    edit.classList.toggle('on', EDIT_MODE);
    var sp = edit.querySelector('span');
    if (sp) sp.textContent = EDIT_MODE ? '锁定' : '编辑';
    edit.title = EDIT_MODE ? '退出编辑模式' : '进入编辑模式（可拖动排序 / 调整大小 / 重叠建组）';
  }
  refreshBoard();
  toast(EDIT_MODE ? '编辑模式：拖动排序、调整大小，两个图标重叠可建分组' : '已锁定，链接可正常点击');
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
  if (!Array.isArray(CONFIG.groups)) CONFIG.groups = [];
  if (!Array.isArray(CONFIG.widgets) || !CONFIG.widgets.length) {
    CONFIG.widgets = [
      { id: 'weather', type: 'weather', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
      { id: 'calendar', type: 'calendar', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
      { id: 'image', type: 'image', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} }
    ];
  }

  // 判断登录态：登录后才会出现「编辑」按钮（v0.3 排序需登录，v0.5 还需进入编辑模式）
  var token = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || '';
  if (token) {
    try {
      var r = await fetch('/api/account', { headers: { 'x-admin-token': token } });
      CAN_EDIT = r.ok;
    } catch (e) { CAN_EDIT = false; }
  }
  if (CAN_EDIT) document.body.classList.add('can-edit');

  applyCustomCss(CONFIG);
  applyBackground(CONFIG);
  applyStyle(CONFIG);
  initSearch(CONFIG);
  renderBoard();
  applyMobileLimit();
  initBoardInteractions();
  initCornerActions();
  renderWeather();
  renderCalendar();
  initCarousels();
  renderFooter(CONFIG);

  var t = null;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () { applyWidgetSpans(); applyMobileLimit(); }, 120);
  });
}

boot();
