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
var USER_PERMS = { edit: true, upload: true }; // v1.0.3：当前账号权限（管理员恒为 true）
function permEdit() { return CAN_EDIT && USER_PERMS.edit !== false; } // 有编辑权限（登录 + 未被管理员关闭）
var EDIT_MODE = false;  // v0.5：是否处于编辑模式（登录后由左上角「编辑」按钮切换）
// v1.0：未登录访客也可拖排 / 缩放组件（改动只落 localStorage，清缓存即还原）
var GUEST_EDIT = false;
// v0.6：分页面。CONFIG.pages 里每一项都是一套独立的 标签/小组件/分组/顺序
var PAGE = null;
// v0.8：访客公开页与登录用户的分页面各记各的，避免 id 相同互相串页
var PAGE_KEY = 'onlytab_page';
// v1.1：排序/尺寸本机缓存也按身份隔离，避免访客与管理员同名页(p1)互相污染
var SCOPE_TAG = 'guest';
function pickPage(cfg) {
  var ps = (cfg && cfg.pages) || [];
  if (!ps.length) return { id: 'p1', name: '首页', tabs: [], widgets: [], groups: [], layout: { order: [] } };
  var want = '';
  try { want = localStorage.getItem(PAGE_KEY) || ''; } catch (e) {}
  var p = ps.filter(function (x) { return x.id === want; })[0];
  return p || ps[0];
}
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

// ---------- v1.0.1：内外网自适应（模式存本机，判据来自服务端 /api/netcheck） ----------
// 三态：lan(局域网) / wan(公网) / auto(自动判定)。按 SCOPE_TAG 隔离，访客与各用户互不串。
var NET_MODE = 'auto';       // 用户选择：lan | wan | auto
var NET_RESULT = 'wan';      // 当前实际生效：lan | wan（首屏先用上次结果，避免链接闪跳）
var NET_CHECK = null;        // /api/netcheck 返回
var NET_REASON = '';         // 判定依据（展示用）
var NET_WEBRTC = '';         // （兼容保留）WebRTC 拿到的本机内网 IP
var NET_ICE = null;          // v1.0.3：WebRTC/STUN 收集的双栈信号 { lanIp, pubV4, pubV6 }
var NET_GW = null;           // v1.0.5：路由器连通探测结果（true=可达）
var NET_KEY_MODE = 'onlytab_net_mode';
var NET_KEY_RESULT = 'onlytab_net_result'; // v1.0.11：记住上次的结果，本次首屏直接沿用

function netScopeKey(base) {
  // SCOPE_TAG 在 boot 里赋值（guest / admin / u:xxx）；此处做兜底
  try { return base + ':' + (typeof SCOPE_TAG !== 'undefined' && SCOPE_TAG ? SCOPE_TAG : 'guest'); }
  catch (e) { return base + ':guest'; }
}
function netGetMode() {
  try { var v = localStorage.getItem(netScopeKey(NET_KEY_MODE)); if (v === 'lan' || v === 'wan' || v === 'auto') return v; } catch (e) {}
  return 'auto';
}
function netSetMode(m) {
  NET_MODE = m;
  try { localStorage.setItem(netScopeKey(NET_KEY_MODE), m); } catch (e) {}
}
// v1.0.11：只记「上次结果」，不做网络指纹/右键固定。上次是什么，这次首屏就先用什么。
function netGetLastResult() {
  try {
    var v = localStorage.getItem(netScopeKey(NET_KEY_RESULT));
    if (v === 'lan' || v === 'wan') return v;
  } catch (e) {}
  return 'wan';
}
function netRememberResult(r) {
  try { localStorage.setItem(netScopeKey(NET_KEY_RESULT), r === 'lan' ? 'lan' : 'wan'); } catch (e) {}
}

// IPv4 CIDR 匹配
function ip4ToInt(s) {
  var p = String(s || '').split('.'); if (p.length !== 4) return -1;
  var n = 0; for (var i = 0; i < 4; i++) { var x = parseInt(p[i], 10); if (isNaN(x) || x < 0 || x > 255) return -1; n = n * 256 + x; }
  return n >>> 0;
}
function ipInCidr(ip, cidr) {
  ip = String(ip || ''); cidr = String(cidr || '');
  if (cidr.indexOf('/') < 0) return ip === cidr; // 允许填单个 IP
  var parts = cidr.split('/'); var base = ip4ToInt(parts[0]); var bits = parseInt(parts[1], 10);
  var val = ip4ToInt(ip);
  if (base < 0 || val < 0 || isNaN(bits) || bits < 0 || bits > 32) return false;
  var mask = bits === 0 ? 0 : (0xFFFFFFFF << (32 - bits)) >>> 0;
  return ((base & mask) >>> 0) === ((val & mask) >>> 0);
}
// IPv6 前缀比对：把地址压缩到「前 n 个十六进制组」再比。支持显式 prefix 或 /64。
function v6PrefixOf(addr, prefix) {
  addr = String(addr || '').toLowerCase().split('%')[0];
  if (!addr || addr.indexOf(':') < 0) return '';
  // 展开 :: 简写
  var half = addr.split('::');
  var head = half[0] ? half[0].split(':') : [];
  var tail = half.length > 1 && half[1] ? half[1].split(':') : [];
  var groups = head.concat(tail);
  var missing = 8 - groups.length;
  if (half.length > 1 && missing > 0) {
    groups = head.concat(new Array(missing).fill('0')).concat(tail);
  }
  var n = 4; // 缺省按 /64 比：同一条宽带下所有设备共享 /64，只有接口标识不同
  var m = String(prefix || '').match(/\/(\d{1,3})/);
  if (m) n = Math.max(1, Math.min(8, Math.ceil(parseInt(m[1], 10) / 16)));
  else if (prefix && /^[0-9a-f:]+$/i.test(prefix)) {
    // 用户填的是前缀串（如 240e:390:354:7d84），按其组数；但至少 4 组——
    // 只填 1~2 组（运营商级前缀）会把同运营商的所有用户都误判成内网
    n = Math.max(4, Math.min(8, prefix.split(':').filter(Boolean).length));
  }
  return groups.slice(0, n).join(':');
}
function v6Match(a, b, prefix) {
  var pa = v6PrefixOf(a, prefix), pb = v6PrefixOf(b, prefix);
  return !!(pa && pb && pa === pb);
}

// WebRTC + STUN 收集本机网络信号（v1.0.3：双栈反射，v4/v6 任一命中即可判内网）
// lanIp = host 候选里的内网 IPv4（Chrome mDNS 化时拿不到，拿不到就跳过该信号）
// pubV4 / pubV6 = STUN 反射出的公网出口（srflx）——访客走 v6 时也能拿到 v4 出口
var NET_STUN = ['stun:stun.qq.com:3478', 'stun:stun.miwifi.com:3478', 'stun:stun.l.google.com:19302'];
function netGetICE(cb) {
  try {
    var RTC = window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection;
    if (!RTC) { cb({ lanIp: '', pubV4: '', pubV6: '' }); return; }
    var pc = new RTC({ iceServers: NET_STUN.map(function (u) { return { urls: u }; }) });
    var out = { lanIp: '', pubV4: '', pubV6: '' };
    var done = false;
    function finish() { if (done) return; done = true; try { pc.close(); } catch (e) {} cb(out); }
    function priv4(ip) { return /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|127\.)/.test(ip); }
    function finishPair() { if (out.pubV4 && out.pubV6) finish(); }
    pc.createDataChannel('');
    pc.onicecandidate = function (e) {
      if (!e || !e.candidate) { finish(); return; }
      var m = String(e.candidate.candidate || '').match(/^candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (\S+)/);
      if (!m) return;
      var ip = (m[1] || '').toLowerCase(), typ = m[2];
      if (!ip || ip.indexOf('.local') > -1) return;
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
        if (typ === 'host' && priv4(ip) && !out.lanIp) out.lanIp = ip;
        if ((typ === 'srflx' || typ === 'prflx') && !priv4(ip) && !out.pubV4) out.pubV4 = ip;
      } else if (ip.indexOf(':') > -1) {
        // 排除链路本地 fe80::/10 与 ULA fc00::/7
        if ((typ === 'srflx' || typ === 'prflx') && !/^(fe80|f[cd][0-9a-f]{2}:)/i.test(ip) && !out.pubV6) out.pubV6 = ip;
      }
      finishPair();
    };
    pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () { finish(); });
    setTimeout(finish, 3500); // 兜底超时
  } catch (e) { cb({ lanIp: '', pubV4: '', pubV6: '' }); }
}

// v1.0.5：判定方式列表（控制台勾选 + 排序；留空按默认顺序全启用，兼容旧配置）
function netMethods() {
  var allowed = ['ddns', 'subnet', 'gateway'];
  var nm = (CONFIG && CONFIG.netMode) || {};
  var m = Array.isArray(nm.methods) ? nm.methods.filter(function (k) { return allowed.indexOf(k) > -1; }) : [];
  if (!m.length) m = allowed.slice();
  return m;
}
// v1.0.5：路由器连通探测（浏览器侧）。no-cors fetch 能建立连接即视为可达（不读响应内容）。
// routerHost 支持多个（逗号分隔），任一可达即算通
function netProbeRouter(timeoutMs) {
  var nm = (CONFIG && CONFIG.netMode) || {};
  var hosts = String(nm.routerHost || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  return new Promise(function (resolve) {
    if (!hosts.length) return resolve(false);
    var left = hosts.length, hit = false;
    function done(ok) { if (ok) hit = true; if (--left <= 0) resolve(hit); }
    hosts.forEach(function (h) {
      var url = /^https?:\/\//i.test(h) ? h : ('http://' + h);
      url += (url.indexOf('?') > -1 ? '&' : '?') + '_t=' + Date.now();
      try {
        var ctl = new AbortController();
        var t = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, timeoutMs || 2500);
        fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal })
          .then(function () { clearTimeout(t); done(true); })
          .catch(function () { clearTimeout(t); done(false); });
      } catch (e) { done(false); }
    });
    setTimeout(function () { resolve(hit); }, (timeoutMs || 2500) + 800); // 兜底
  });
}

// 融合判定：返回 { result, reason, signals }
// v1.0.3：ice = { lanIp, pubV4, pubV6 }。IPv4 与 IPv6 双通道都参与检测，任一命中即内网——
// 访客走 v6 时，浏览器也能经 STUN 拿到本机公网 v4 出口，弥补 DDNS AAAA 前缀过期导致 v6 判不中的情况。
// v1.0.5：按控制台配置的判定方式与优先级逐个评估（netMode.methods），gwOk = 路由器连通探测结果；
// 第一个能下结论的方式生效，全部不结论则按公网。
function computeNetResult(check, ice, gwOk) {
  ice = ice || {};
  var signals = { v6: false, v4: false, subnet: false, memory: false, gateway: false };
  var result = 'wan', reason = '未命中任何内网信号，按公网';
  var vip = String(check && check.visitorIp || '');
  var fam = check && check.visitorFamily || (vip.indexOf(':') > 0 ? 6 : 4);
  var v4 = String(check && check.ddnsV4 || '');
  var v6 = String(check && check.ddnsV6 || '');
  var prefix = String(check && check.ipv6Prefix || '');
  var subs = Array.isArray(check && check.lanSubnets) ? check.lanSubnets : [];
  var lanIp = String(ice.lanIp || '');
  var pubV4 = String(ice.pubV4 || '');
  var pubV6 = String(ice.pubV6 || '');

  // v1.0.11：已移除右键固定 / 指纹记忆；判定只走服务端配置 + 实时信号
  var fp = (fam === 6 ? v6PrefixOf(vip, prefix) : vip);
  // 疑似共享出口（CGNAT 撞 IP）：v4 命中但本机内网 IP 明确不在预设网段 → 以网段为准
  function v4Suspect() {
    return !!(lanIp && subs.length && !subs.some(function (s) { return ipInCidr(lanIp, s); }));
  }
  // 按优先级逐个评估判定方式
  var methods = netMethods();
  for (var mi = 0; mi < methods.length; mi++) {
    var mth = methods[mi];
    if (mth === 'ddns') {
      // DDNS 匹配：IPv6 前缀 / IPv4 出口，访问出口与 STUN 反射出口任一命中即可判内网
      if (v6) {
        if (fam === 6 && vip && v6Match(vip, v6, prefix)) {
          signals.v6 = true;
          return { result: 'lan', reason: 'IPv6 前缀匹配（访问出口与家里一致）', signals: signals, fp: fp };
        }
        if (pubV6 && v6Match(pubV6, v6, prefix)) {
          signals.v6 = true;
          return { result: 'lan', reason: 'IPv6 前缀匹配（本机公网出口与家里一致）', signals: signals, fp: fp };
        }
      }
      if (v4) {
        if (fam === 4 && vip && v4 === vip) {
          signals.v4 = true;
          if (v4Suspect()) return { result: 'wan', reason: '出口 IP 命中但本机 IP 不在内网段（疑似共享出口），按公网', signals: signals, fp: fp };
          return { result: 'lan', reason: '出口 IP 与 DDNS 域名一致', signals: signals, fp: fp };
        }
        if (pubV4 && v4 === pubV4) {
          signals.v4 = true;
          if (v4Suspect()) return { result: 'wan', reason: '出口 IP 命中但本机 IP 不在内网段（疑似共享出口），按公网', signals: signals, fp: fp };
          return { result: 'lan', reason: '本机公网出口与 DDNS 域名一致', signals: signals, fp: fp };
        }
      }
    } else if (mth === 'subnet') {
      // 内网段匹配：浏览器本机 IP 落在白名单网段
      if (lanIp && subs.length) {
        var hit = subs.some(function (s) { return ipInCidr(lanIp, s); });
        if (hit) {
          signals.subnet = true;
          return { result: 'lan', reason: '本机 IP 在内网段（' + lanIp + '）', signals: signals, fp: fp };
        }
      }
    } else if (mth === 'gateway') {
      // 路由器连通：能连上路由器地址即内网；连不上不下结论（可能路由器关了）
      if (gwOk === true) {
        signals.gateway = true;
        return { result: 'lan', reason: '路由器连通（' + String((CONFIG && CONFIG.netMode && CONFIG.netMode.routerHost) || '') + '）', signals: signals, fp: fp };
      }
    }
  }
  return { result: result, reason: reason, signals: signals, fp: fp };
}

// 标签按内外网选地址：缺当前侧则回退另一侧，再回退兼容 url
function netTabUrl(t) {
  if (!t) return '#';
  var lan = String(t.urlLan || ''), wan = String(t.urlWan || '');
  var want = NET_RESULT === 'lan' ? lan : wan;
  var fallback = NET_RESULT === 'lan' ? wan : lan;
  return want || fallback || String(t.url || '') || '#';
}

// 应用判定结果到界面（按钮图标 / tooltip / 主体 class）
function applyNetResult() {
  var btn = document.getElementById('netModeBtn');
  if (btn) {
    btn.dataset.mode = NET_MODE;
    // 图标 = 当前生效结果（小房子 / 地球）；AUTO 角标只在自动模式显示，不再有锁
    btn.dataset.result = NET_RESULT === 'lan' ? 'lan' : 'wan';
    var modeTxt = NET_MODE === 'lan' ? '局域网' : NET_MODE === 'wan' ? '公网' : '自动';
    var resTxt = NET_RESULT === 'lan' ? '当前：局域网' : '当前：公网';
    btn.title = '内外网：' + modeTxt + ' · ' + resTxt +
      (NET_MODE === 'auto' ? '（' + NET_REASON + '）' : '') + ' · 点击切换模式';
    btn.setAttribute('aria-label', btn.title);
    btn.classList.toggle('uncertain', NET_MODE === 'auto' && NET_RESULT === 'wan');
  }
  netRememberResult(NET_RESULT);
  document.body.classList.toggle('net-lan', NET_RESULT === 'lan');
  document.body.classList.toggle('net-wan', NET_RESULT === 'wan');
}

// 重新计算并刷新标签链接（不整页重载）
function refreshNetUrls() {
  var board = document.getElementById('board');
  if (!board) return;
  Array.prototype.forEach.call(board.querySelectorAll('a[href]'), function (a) {
    var item = a.closest('[data-tab],[data-gapp]');
    if (!item) return;
    var id = item.getAttribute('data-tab') || item.getAttribute('data-gapp');
    var t = findTab(id);
    if (t) { var u = netTabUrl(t); if (u && u !== '#') a.setAttribute('href', u); }
  });
}

// 异步初始化：拉 netcheck → WebRTC → 判定 → 渲染
async function initNetMode() {
  NET_MODE = netGetMode();
  NET_RESULT = netGetLastResult(); // 上次是什么结果，本次首屏就先用什么
  var cfgNet = (CONFIG && CONFIG.netMode) || {};
  if (!cfgNet.enabled) {
    var btn0 = document.getElementById('netModeBtn');
    if (btn0) btn0.classList.add('hidden');
    NET_RESULT = 'wan'; applyNetResult();
    return;
  }
  var btn = document.getElementById('netModeBtn');
  if (btn) btn.classList.remove('hidden');
  try {
    var token = '';
    try { token = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || ''; } catch (e) {}
    NET_CHECK = await (await fetch('/api/netcheck', { headers: token ? { 'x-admin-token': token } : {} })).json();
  } catch (e) { NET_CHECK = { enabled: true, visitorIp: '' }; }

  // 手动模式：直接采用
  if (NET_MODE !== 'auto') {
    NET_RESULT = NET_MODE;
    NET_REASON = '手动选择' + (NET_MODE === 'lan' ? '局域网' : '公网');
  } else {
    // 自动：先用服务端信号判一次，再等 WebRTC/STUN 双栈信号 + 路由器连通探测补偿重判
    var r0 = computeNetResult(NET_CHECK || {}, null, NET_GW);
    NET_RESULT = r0.result; NET_REASON = r0.reason; applyNetResult();
    var iceDone = false, gwDone = false;
    function netRerun() {
      if (!iceDone || !gwDone) return;
      var r = computeNetResult(NET_CHECK || {}, NET_ICE, NET_GW);
      NET_RESULT = r.result; NET_REASON = r.reason;
      applyNetResult(); refreshNetUrls();
    }
    netGetICE(function (ice) { NET_ICE = ice; iceDone = true; netRerun(); });
    netProbeRouter().then(function (ok) { NET_GW = ok; gwDone = true; netRerun(); });
  }
  applyNetResult();

  if (btn) {
    btn.onclick = function () {
      // 三态循环：局域网 → 公网 → 自动。只记模式，不再有右键固定。
      var next = NET_MODE === 'lan' ? 'wan' : NET_MODE === 'wan' ? 'auto' : 'lan';
      netSetMode(next);
      if (next === 'auto') {
        var r = computeNetResult(NET_CHECK || {}, NET_ICE, NET_GW);
        NET_RESULT = r.result; NET_REASON = r.reason;
      } else { NET_RESULT = next; NET_REASON = '手动选择'; }
      applyNetResult(); refreshNetUrls();
      toast('内外网模式：' + (next === 'lan' ? '局域网' : next === 'wan' ? '公网' : '自动 · ' + (NET_RESULT === 'lan' ? '局域网' : '公网')));
    };
    btn.oncontextmenu = null; // 兼容：移除旧版右键固定行为
  }
}

// ---------- v0.11：日间 / 夜间主题 ----------
// 四种模式：day(固定日间) / night(固定夜间) / auto(跟随系统) / time(自定义时段)
// 每种主题各带一套背景 + 文字颜色 + 面板明暗；左上角按钮可手动覆盖（12 小时内有效）
var THEME_ON = 'night';      // 当前生效：day | night
var THEME_MODE = 'night';    // 配置里的模式
var THEME_CFG = null;        // 当前整份 theme 配置
var THEME_OVR_KEY = 'onlytab_theme_ovr';
var THEME_OVR_TTL = 12 * 3600 * 1000;
var THEME_TICK = 0;

function themeManualOverride() {
  try {
    var o = JSON.parse(localStorage.getItem(THEME_OVR_KEY) || 'null');
    if (!o || !o.v || !o.t) return '';
    if (Date.now() - o.t > THEME_OVR_TTL) { localStorage.removeItem(THEME_OVR_KEY); return ''; }
    return (o.v === 'day' || o.v === 'night') ? o.v : '';
  } catch (e) { return ''; }
}
function setThemeOverride(v) {
  try {
    if (!v) localStorage.removeItem(THEME_OVR_KEY);
    else localStorage.setItem(THEME_OVR_KEY, JSON.stringify({ v: v, t: Date.now() }));
  } catch (e) {}
}
function hhmmToMin(v, def) {
  var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(v || ''));
  return m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : def;
}
function themeTint(name) {
  var t = THEME_CFG || {};
  var x = t[name === 'day' ? 'day' : 'night'];
  return (x && typeof x === 'object') ? x : {};
}
// 按模式算出当前应该是日间还是夜间
function resolveTheme(cfg) {
  var t = ((cfg || CONFIG || {}).style || {}).theme || {};
  THEME_CFG = t;
  THEME_MODE = t.mode || 'night';
  var ovr = themeManualOverride();
  if (ovr) return ovr;
  if (THEME_MODE === 'day') return 'day';
  if (THEME_MODE === 'auto') {
    var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    return (mq && mq.matches) ? 'night' : 'day';
  }
  if (THEME_MODE === 'time') {
    var now = new Date();
    var cur = now.getHours() * 60 + now.getMinutes();
    var a = hhmmToMin(t.dayStart, 7 * 60), b = hhmmToMin(t.dayEnd, 19 * 60);
    if (a === b) return 'day';
    // a < b 为同日区间；a > b 表示跨午夜（如 20:00~06:00 也算日间）
    return (a < b) ? ((cur >= a && cur < b) ? 'day' : 'night')
                   : ((cur >= a || cur < b) ? 'day' : 'night');
  }
  return 'night';
}
function applyTheme(cfg) {
  THEME_ON = resolveTheme(cfg);
  var on = THEME_ON, th = themeTint(on);
  document.body.classList.toggle('theme-day', on === 'day');
  document.body.classList.toggle('theme-night', on === 'night');
  document.body.classList.toggle('panel-light', (th.panel || 'dark') === 'light');
  var btn = document.getElementById('themeBtn');
  if (btn) {
    var modeTxt = themeManualOverride() ? '手动切换'
      : THEME_MODE === 'auto' ? '跟随系统'
      : THEME_MODE === 'time' ? ('自定义时段 ' + ((THEME_CFG && THEME_CFG.dayStart) || '07:00') + '~' + ((THEME_CFG && THEME_CFG.dayEnd) || '19:00'))
      : (THEME_MODE === 'day' ? '固定日间' : '固定夜间');
    btn.title = '当前：' + (on === 'day' ? '日间' : '夜间') + '（' + modeTxt + '） · 点击切换日间 / 夜间';
    btn.setAttribute('aria-label', '当前' + (on === 'day' ? '日间' : '夜间') + '样式，点击切换');
  }
}
// 时间 / 系统主题变化时自动切换（applyStyle 会重算底板等依赖面板明暗的变量）
function refreshTheme() {
  if (!CONFIG || !CONFIG.style) return false;   // 配置还没加载完，等下一轮
  var want = resolveTheme(CONFIG);
  if (want === THEME_ON) { applyTheme(CONFIG); return false; }
  applyTheme(CONFIG);
  applyBackground(CONFIG);
  applyStyle(CONFIG);
  return true;
}
function initTheme(cfg) {
  THEME_CFG = (cfg.style || {}).theme || {};
  applyTheme(cfg);
  var btn = document.getElementById('themeBtn');
  if (btn) {
    btn.addEventListener('click', function () {
      var next = (THEME_ON === 'day') ? 'night' : 'day';
      setThemeOverride(next);
      applyTheme(CONFIG);
      applyBackground(CONFIG);
      applyStyle(CONFIG);
      if (typeof relayoutGroups === 'function') relayoutGroups();
      toast(next === 'day' ? '已切换到日间样式' : '已切换到夜间样式');
    });
  }
  // 跟随系统：系统深浅色变化立即生效
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onMq = function () { if (THEME_MODE === 'auto') { setThemeOverride(''); refreshTheme(); } };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }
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

  // v0.11：当前主题自带背景时优先；inherit = 沿用下面的站点背景
  var th = themeTint(THEME_ON);
  if (th.bgMode === 'image' && th.bgImage) {
    b.backgroundImage = cssUrl(th.bgImage);
    b.backgroundSize = 'cover'; b.backgroundPosition = 'center'; b.backgroundRepeat = 'no-repeat';
    return;
  }
  if (th.bgMode === 'grad') {
    b.backgroundImage = 'linear-gradient(135deg, ' + (th.bgColor1 || '#eaf3ff') + ' 0%, ' + (th.bgColor2 || '#c3d8f7') + ' 100%)';
    return;
  }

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
var _clockFittedLen = 0;
// v1.0.7：时钟文本格式统一从这里出（渲染时就画当前时间，切页不再闪「--:-- / 加载中…」）
function fmtClockParts(withSeconds) {
  var now = new Date();
  var p = function (n) { return n < 10 ? '0' + n : '' + n; };
  var t = p(now.getHours()) + ':' + p(now.getMinutes());
  if (withSeconds || SHOW_SECONDS) t += ':' + p(now.getSeconds());
  var dTxt = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 星期' + WEEK[now.getDay()];
  return { t: t, d: dTxt };
}
// v1.0.10：倒数日文本（目标日期 YYYY-MM-DD）
function fmtCountdown(target) {
  var s = String(target || '').trim();
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (!m) return { num: '--', unit: '天', dateTxt: '请设置目标日期' };
  var y = parseInt(m[1], 10), mo = parseInt(m[2], 10) - 1, da = parseInt(m[3], 10);
  var tgt = new Date(y, mo, da);
  var now = new Date();
  var day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var diff = Math.round((tgt - day0) / 86400000);
  var dateTxt = y + '年' + (mo + 1) + '月' + da + '日';
  if (diff === 0) return { num: '今天', unit: '', dateTxt: dateTxt };
  if (diff < 0) return { num: String(-diff), unit: '天已过', dateTxt: dateTxt };
  return { num: String(diff), unit: '天', dateTxt: dateTxt };
}
// v1.0.12：七段数码管（老式计算器字体）—— 1=上下两棍、2=五棍；灭掉的段淡显
var SEG_POLY = {
  a: '1.5,0 10.5,0 8.6,2 3.4,2',
  b: '12,1.5 12,9.5 10.6,8 10.6,3',
  c: '12,10.5 12,18.5 10.6,17 10.6,12',
  d: '1.5,20 10.5,20 8.6,18 3.4,18',
  e: '0,10.5 1.4,12 1.4,17 0,18.5',
  f: '0,1.5 1.4,3 1.4,8 0,9.5',
  g: '1.2,10 3.4,8.8 8.6,8.8 10.8,10 8.6,11.2 3.4,11.2'
};
var SEG_MAP = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'
};
function segClockHTML(t) {
  var s = String(t || '');
  var DW = 12, GAP = 3, CW = 5; // 数字宽 / 间距 / 冒号宽
  var w = 0;
  var parts = [];
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i);
    if (ch === ':') {
      parts.push('<circle class="sg-on" cx="' + (w + CW / 2) + '" cy="6" r="1.5"/>' +
        '<circle class="sg-on" cx="' + (w + CW / 2) + '" cy="14" r="1.5"/>');
      w += CW + GAP;
      continue;
    }
    var on = SEG_MAP[ch];
    if (!on) { w += DW + GAP; continue; }
    for (var k = 0; k < 7; k++) {
      var seg = 'abcdefg'.charAt(k);
      parts.push('<polygon points="' + SEG_POLY[seg] + '" class="' + (on.indexOf(seg) > -1 ? 'sg-on' : 'sg-off') + '"/>');
    }
    w += DW + GAP;
  }
  if (w > GAP) w -= GAP;
  return '<svg class="wd7svg" viewBox="0 0 ' + Math.max(1, w) + ' 20" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + parts.join('') + '</svg>';
}
function tickClock() {
  var c = fmtClockParts(), t = c.t, dTxt = c.d;
  // v1.0.4：时钟/日期小组件同步刷新（顶部固定时间已删除）
  Array.prototype.forEach.call(document.querySelectorAll('.widget[data-type="clock"] .wc-time'), function (el) { el.textContent = t; });
  Array.prototype.forEach.call(document.querySelectorAll('.widget[data-type="clock"] .wc-date'), function (el) { el.textContent = dTxt; });
  // v1.0.5：文本长度变化（分钟跳动 / 秒显隐切换）时重新自动撑满字号
  if (t.length !== _clockFittedLen) { _clockFittedLen = t.length; fitClockWidgets(); }
  // v1.0.10：电子表钟（带秒）与倒数日同步刷新；v1.0.12：七段数码管渲染
  var ds = fmtClockParts(true);
  Array.prototype.forEach.call(document.querySelectorAll('.widget[data-type="clockDigital"] [data-wd7]'), function (el) { el.innerHTML = segClockHTML(ds.t); });
  Array.prototype.forEach.call(document.querySelectorAll('.widget[data-type="clockDigital"] .wd-date'), function (el) { el.textContent = ds.d; });
  Array.prototype.forEach.call(document.querySelectorAll('.board-item.widget[data-type="countdown"]'), function (item) {
    var w = findWidget((item.dataset.id || '').replace(/^w:/, ''));
    if (!w) return;
    var cd = fmtCountdown(w.target);
    var n = item.querySelector('.wcd-num'), u = item.querySelector('.wcd-unit'), dt = item.querySelector('.wcd-date');
    if (n) n.textContent = cd.num;
    if (u) u.textContent = cd.unit;
    if (dt) dt.textContent = cd.dateTxt;
  });
  tickAnalogClocks();
  // v0.11：每 20 秒检查一次主题（自定义时段到点 / 系统深浅色变化时自动切换）
  if ((++THEME_TICK % 20) === 0) refreshTheme();
}
// v1.0.10：表盘钟指针
function tickAnalogClocks() {
  var now = new Date();
  var sec = now.getSeconds() + now.getMilliseconds() / 1000;
  var min = now.getMinutes() + sec / 60;
  var hr = (now.getHours() % 12) + min / 60;
  Array.prototype.forEach.call(document.querySelectorAll('.board-item.widget[data-type="clockAnalog"]'), function (item) {
    function rot(cls, ang) {
      var el = item.querySelector(cls);
      if (el) el.setAttribute('transform', 'rotate(' + ang.toFixed(2) + ' 50 50)');
    }
    rot('.wa-hand.hh', hr * 30);
    rot('.wa-hand.mh', min * 6);
    rot('.wa-hand.sh', sec * 6);
  });
}
// v1.0.10：秒表 / 计时器 —— 本地运行状态（不落库），刷新即清零
var _swTimer = null;
function swState(item) {
  if (!item._sw) item._sw = { mode: 'idle', base: 0, startedAt: 0 }; // base=已累计 ms
  return item._sw;
}
function swFmt(ms) {
  var cs = Math.floor(ms / 10) % 100;
  var s = Math.floor(ms / 1000) % 60;
  var m = Math.floor(ms / 60000);
  var p = function (n) { return n < 10 ? '0' + n : '' + n; };
  return { main: p(m) + ':' + p(s), cs: '.' + p(cs), ms: ms };
}
function swPaint(item) {
  var st = swState(item);
  var cur = st.mode === 'run' ? (Date.now() - st.startedAt + st.base) : st.base;
  // 计时器待机时显示设定的目标时长
  if (item.dataset.type === 'timer' && st.mode === 'idle' && !st.base) cur = st.limit || timerLimit(item);
  var f = swFmt(st.mode === 'alarm' ? 0 : cur);
  var d = item.querySelector('.wt-disp');
  if (d) d.innerHTML = esc(f.main) + '<span class="wt-cs">' + esc(f.cs) + '</span>';
  var btn = item.querySelector('.wt-start');
  if (btn) btn.textContent = st.mode === 'run' ? '暂停' : (st.mode === 'idle' ? '开始' : '继续');
  item.dataset.wstate = st.mode;
}
// 重绘后初始化秒表/计时器显示
function swInitAll() {
  Array.prototype.forEach.call(document.querySelectorAll('.board-item.widget[data-type="stopwatch"],.board-item.widget[data-type="timer"]'), swPaint);
}
function swEnsureTimer() {
  if (_swTimer) return;
  _swTimer = setInterval(function () {
    var any = false;
    Array.prototype.forEach.call(document.querySelectorAll('.board-item.widget[data-type="stopwatch"],.board-item.widget[data-type="timer"]'), function (item) {
      var st = swState(item);
      if (st.mode !== 'run') return;
      any = true;
      swPaint(item);
      // 计时器到点：响铃提示 + 停表
      if (item.dataset.type === 'timer' && Date.now() - st.startedAt + st.base >= st.limit) {
        st.mode = 'alarm'; st.base = st.limit;
        swPaint(item);
        toast('⏰ 计时结束！');
        try { document.title = '⏰ 计时结束 - OnlyTab'; setTimeout(function () { document.title = document.title.replace('⏰ 计时结束 - ', ''); }, 6000); } catch (e) {}
      }
    });
    if (!any && _swTimer) { clearInterval(_swTimer); _swTimer = null; }
  }, 100);
}
function swBind() {
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.wt-btn');
    if (!b) return;
    var item = b.closest('.board-item.widget');
    if (!item || ['stopwatch', 'timer'].indexOf(item.dataset.type) < 0) return;
    var st = swState(item);
    if (b.classList.contains('wt-start')) {
      if (st.mode === 'run') { st.base = Date.now() - st.startedAt + st.base; st.mode = 'pause'; }
      else if (st.mode !== 'alarm') { st.startedAt = Date.now(); st.mode = 'run'; if (item.dataset.type === 'timer' && st.base <= 0) st.limit = timerLimit(item); }
      else { st.mode = 'idle'; st.base = 0; st.startedAt = Date.now(); if (item.dataset.type === 'timer') { st.limit = timerLimit(item); st.mode = 'run'; } }
    } else if (b.classList.contains('wt-reset')) {
      st.mode = 'idle'; st.base = 0;
      if (item.dataset.type === 'timer') st.limit = timerLimit(item);
    }
    swPaint(item);
    if (item.dataset.type === 'timer' && st.mode === 'run') swPaintTimerRemain(item);
    swEnsureTimer();
  });
  // 计时器改分钟/秒：未运行时立即刷新显示
  document.addEventListener('input', function (e) {
    if (!e.target.classList || !(e.target.classList.contains('wt-min') || e.target.classList.contains('wt-sec'))) return;
    var item = e.target.closest('.board-item.widget[data-type="timer"]');
    if (!item) return;
    var st = swState(item);
    if (st.mode === 'run' || st.mode === 'pause') return;
    st.limit = timerLimit(item);
    swPaintTimerRemain(item);
  });
  // 输入框 / 按钮不触发拖动
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.wtimer .wt-btn, .wtimer input, [data-nodrag]')) {
      e.stopPropagation();
    }
  }, true);
}
function timerLimit(item) {
  var mi = parseInt((item.querySelector('.wt-min') || {}).value, 10) || 0;
  var se = parseInt((item.querySelector('.wt-sec') || {}).value, 10) || 0;
  return Math.max(1000, (mi * 60 + se) * 1000);
}
function swPaintTimerRemain(item) {
  var st = swState(item);
  var remain = Math.max(0, (st.limit || timerLimit(item)) - (st.mode === 'run' ? Date.now() - st.startedAt + st.base : st.base));
  var f = swFmt(remain);
  var d = item.querySelector('.wt-disp');
  if (d) d.innerHTML = esc(f.main) + '<span class="wt-cs">' + esc(f.cs) + '</span>';
}

// v1.0.5：时钟小组件时间字号自动撑满 —— 按面板可用宽高算出最大字号（用户可用「字号缩放 %」调小）
// 设完再做一次回读校验，超宽就按比例回缩（首帧字体/布局未稳导致的溢出在这里兜住）
function fitClockWidgets() {
  Array.prototype.forEach.call(document.querySelectorAll('.board-item.widget[data-type="clock"]'), function (item) {
    var panel = item.querySelector('.panel'), time = item.querySelector('.wc-time');
    if (!panel || !time) return;
    var r = panel.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var scale = parseFloat(window.getComputedStyle(panel).getPropertyValue('--w-fit-scale')) || 1;
    // 先用 100px 基准测量文本占位，再按比例缩放到可用区域
    time.style.fontSize = '100px';
    var tw = time.scrollWidth, th = time.getBoundingClientRect().height;
    if (!tw || !th) return;
    var date = item.querySelector('.wc-date');
    var dh = date ? date.getBoundingClientRect().height : 0;
    var gap = parseFloat(window.getComputedStyle(item.querySelector('.wclock') || panel).rowGap) || 0;
    var availW = r.width * 0.96;
    var availH = Math.max(40, r.height - dh - gap * 2 - r.height * 0.08);
    var fs = Math.min(availW / tw * 100, availH / th * 100) * scale;
    // 回读校验：最多 3 轮，超宽按实测比例回缩
    for (var i = 0; i < 3; i++) {
      time.style.fontSize = Math.max(12, Math.floor(fs)) + 'px';
      var real = time.scrollWidth;
      if (real <= availW + 1) break;
      fs = fs * (availW / real) * 0.98;
    }
  });
}
// v1.0.5：首帧布局/字体未稳时延迟补算一次（防「刚开始溢出、切页回来又正常」）
var _fitClockTimer = null;
function scheduleFitClock() {
  clearTimeout(_fitClockTimer);
  _fitClockTimer = setTimeout(function () { fitClockWidgets(); _clockFittedLen = 0; }, 320);
}

// v1.0.4：当前分页面里放了「搜索」小组件时，隐藏顶部固定搜索栏（时间/日期已彻底删除）；
// 删掉搜索组件即恢复顶部固定显示（兜底，站点不会开天窗）
function syncTopClock() {
  var top = document.querySelector('.top');
  if (!top) return;
  var ws = (PAGE && Array.isArray(PAGE.widgets)) ? PAGE.widgets : [];
  var hasSearch = ws.some(function (w) { return w && w.type === 'search'; });
  top.classList.toggle('no-search', hasSearch);
}

// ---------- 搜索（v0.5：引擎用图标按钮） ----------
// ---------- v0.6：搜索引擎下拉框 ----------
// v1.0.3：多实例重构——顶部搜索栏与任意「搜索」小组件共享同一份引擎列表与当前选择
//（localStorage onlytab_engine），任一实例切换引擎，全部实例同步刷新
function engineInner(e) {
  var hasIcon = e.icon && /^(http|\/|data:)/.test(e.icon);
  return hasIcon
    ? '<img src="' + esc(e.icon) + '" alt="" draggable="false" onerror="this.style.display=\'none\'">'
    : '<span class="eng-letter">' + esc((e.name || '?').trim().charAt(0)) + '</span>';
}
var SEARCH_ENGINES = [];     // 引擎列表（来自配置）
var SEARCH_CURRENT = '';     // 当前选中的引擎 key
var SEARCH_INSTANCES = [];   // 已绑定的搜索实例 { form, btn, menu, ico, input }
function searchEngineCurrent() {
  return SEARCH_ENGINES.filter(function (e) { return e.key === SEARCH_CURRENT; })[0] || SEARCH_ENGINES[0];
}
function paintSearchInstance(inst) {
  if (!inst || !inst.form || !inst.form.isConnected) return;
  var e = searchEngineCurrent();
  inst.ico.innerHTML = e ? engineInner(e) : '';
  inst.btn.title = '搜索引擎：' + (e ? (e.name || e.key) : '');
  Array.prototype.forEach.call(inst.menu.querySelectorAll('.ed-item'), function (b) {
    var on = e && b.dataset.key === e.key;
    b.classList.toggle('active', !!on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
function paintSearchAll() { SEARCH_INSTANCES.forEach(paintSearchInstance); }
function setupSearchUI(form) {
  if (!form || form.dataset.searchBound) return;
  var btn = form.querySelector('.ed-btn');
  var menu = form.querySelector('.ed-menu');
  var ico = form.querySelector('.ed-ico');
  var input = form.querySelector('input[type="text"]');
  if (!btn || !menu || !ico) return;
  form.dataset.searchBound = '1';
  var inst = { form: form, btn: btn, menu: menu, ico: ico, input: input };
  SEARCH_INSTANCES.push(inst);

  menu.innerHTML = SEARCH_ENGINES.map(function (e) {
    return '<button type="button" class="ed-item" data-key="' + esc(e.key) + '" role="option" aria-selected="false">' +
      '<span class="ei">' + engineInner(e) + '</span><span>' + esc(e.name || e.key) + '</span></button>';
  }).join('');

  var open = function (on) {
    menu.classList.toggle('show', on);
    btn.classList.toggle('open', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    // v1.0.5：下拉打开时整个小组件置顶（避免被相邻面板盖住），点外部自动收起
    var bi = form.closest('.board-item');
    if (bi) bi.classList.toggle('dd-open', on);
    if (on) {
      setTimeout(function () {
        document.addEventListener('pointerdown', function hdl(ev) {
          if (!form.contains(ev.target)) { open(false); }
          document.removeEventListener('pointerdown', hdl);
        });
      }, 0);
    }
  };
  btn.onclick = function (ev) {
    ev.stopPropagation();
    open(!menu.classList.contains('show'));
  };
  Array.prototype.forEach.call(menu.querySelectorAll('.ed-item'), function (b) {
    b.onclick = function (ev) {
      ev.stopPropagation();
      SEARCH_CURRENT = b.dataset.key;
      try { localStorage.setItem('onlytab_engine', SEARCH_CURRENT); } catch (e) {}
      paintSearchAll();
      open(false);
      if (input) input.focus();
    };
  });
  form.onsubmit = function (ev) {
    ev.preventDefault();
    var q = (input ? input.value : '').trim();
    if (!q) return;
    var eng = searchEngineCurrent();
    if (!eng) return;
    var url = String(eng.url || '').replace('{q}', encodeURIComponent(q));
    if (url.indexOf(encodeURIComponent(q)) === -1) url = url + encodeURIComponent(q);
    window.location.href = url;
  };
  paintSearchInstance(inst);
}
// 渲染 / 重排后重新绑定各「搜索」小组件实例（清掉已不在 DOM 里的旧实例）
function bindWidgetSearches() {
  SEARCH_INSTANCES = SEARCH_INSTANCES.filter(function (i) { return i.form && i.form.isConnected; });
  Array.prototype.forEach.call(document.querySelectorAll('form[data-wsearch]'), function (f) { setupSearchUI(f); });
}
// v1.0.12：待办小组件的勾选交互（登录用户直接落库；未登录只改本机视图）
function bindTodoWidgets() {
  Array.prototype.forEach.call(document.querySelectorAll('.board-item.widget[data-type="todo"]'), function (item) {
    var wid = (item.dataset.id || '').replace(/^w:/, '');
    Array.prototype.forEach.call(item.querySelectorAll('.wtd-row'), function (row) {
      var chk = row.querySelector('.wtd-chk');
      if (!chk || chk.dataset.bound) return;
      chk.dataset.bound = '1';
      chk.onclick = function (e) {
        e.stopPropagation(); e.preventDefault();
        var w = findWidget(wid);
        if (!w) return;
        if (!CAN_EDIT || !USER_PERMS.edit) { toast('登录后才能勾选待办'); return; }
        var i = parseInt(row.dataset.i, 10);
        var tds = (w.todos || []).map(function (td) { return { text: td.text, done: td.done }; });
        if (!tds[i]) return;
        tds[i].done = !tds[i].done;
        w.todos = tds;
        var list = (PAGE.widgets || []).map(function (o) {
          var n = {}; Object.keys(o).forEach(function (k) { n[k] = o[k]; });
          if (n.id === wid) n.todos = tds;
          return n;
        });
        saveWidgets(list).then(function (j) {
          if (j && j.ok) { PAGE.widgets = j.widgets || list; refreshBoard(); }
        }).catch(function () {});
      };
    });
  });
}
function initSearch(cfg) {
  SEARCH_ENGINES = (cfg.search && cfg.search.engines) || [];
  var saved = null;
  try { saved = localStorage.getItem('onlytab_engine'); } catch (e) {}
  var def = (cfg.search && cfg.search.defaultEngine) || (SEARCH_ENGINES[0] && SEARCH_ENGINES[0].key) || '';
  SEARCH_CURRENT = (saved && SEARCH_ENGINES.some(function (e) { return e.key === saved; })) ? saved : def;
  var topForm = document.getElementById('searchForm');
  if (topForm) setupSearchUI(topForm);
  document.addEventListener('click', function () {
    SEARCH_INSTANCES.forEach(function (i) {
      if (!i.form.isConnected) return;
      i.menu.classList.remove('show');
      i.btn.classList.remove('open');
      i.btn.setAttribute('aria-expanded', 'false');
    });
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      SEARCH_INSTANCES.forEach(function (i) { if (i.menu) i.menu.classList.remove('show'); });
    }
  });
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
// v1.0.11：类型内置默认样式（控制台「类型默认样式」为空时生效）。
// 时钟：恢复 1.0.0 时期的外观 —— 全透明背景、不显示名称、特粗白字 + 明显文字阴影。
// 内置不设 shadow（0 会关掉文字阴影）；面板阴影交给 CSS 默认 none，字号由 fitClockWidgets 撑满。
var BUILTIN_TYPE_STYLES = {
  clock: { bg: '#000000', bgOpacity: 0, showName: false, fontWeight: 900 }
};
function typeDefaultStyle(type) {
  // v1.0.5 bug 修复：控制台保存类型默认样式时未填的字段是空串 / -1 / 0，
  // 直接覆盖会把内置默认（时钟透明背景、无阴影、无名称）冲掉 —— 先剔除「未设置」值再合并
  var d = Object.assign({}, (CONFIG && CONFIG.widgetDefaults && CONFIG.widgetDefaults[type]) || {});
  Object.keys(d).forEach(function (k) {
    var v = d[k];
    if (v === '' || v == null) { delete d[k]; return; }
    if (typeof v !== 'number') return;
    // 服务端会给所有字段补 0/-1 这类「未设置」标记，必须剔除，
    // 否则会用 0 覆盖内置默认（如时钟 fontWeight 900 被 0 冲掉）。
    // shadow:0 = 显式「无阴影」要保留；-1 才是跟随。
    if (k === 'shadow') { if (v < 0) delete d[k]; return; }
    if (k === 'gap') { if (v < 0) delete d[k]; return; }
    // blur:0 / radius:0 是有效值（清晰 / 直角），-1 才是未设置
    if (k === 'blur' || k === 'radius') { if (v < 0) delete d[k]; return; }
    if (k === 'borderOpacity') { if (v < 0) delete d[k]; return; }
    if (k === 'bgOpacity') return;            // 0 = 全透明，有效值
    if (v === 0) delete d[k];                 // fontWeight / fontSize / scale 的 0 = 未设置
  });
  var builtin = BUILTIN_TYPE_STYLES[type] || {};
  // 用户没设背景色时，服务端补的 bgOpacity（默认 14）不该冲掉内置的透明背景
  if (builtin.bg && !d.bg && Object.prototype.hasOwnProperty.call(d, 'bgOpacity')) delete d.bgOpacity;
  return Object.assign({}, builtin, d);
}
// v1.0.4：实例样式与类型默认样式的合并（实例只覆盖已填的字段，留空 = 跟随默认）
function effectiveStyle(w) {
  var st = (w && w.style) || {};
  var def = typeDefaultStyle(w && w.type);
  var out = {};
  if (def.bg) { out.bg = def.bg; out.bgOpacity = def.bgOpacity == null ? 14 : def.bgOpacity; }
  if (def.border) { out.border = def.border; out.borderOpacity = def.borderOpacity == null || def.borderOpacity < 0 ? 100 : def.borderOpacity; }
  ['fontFamily', 'color', 'effect'].forEach(function (k) { if (def[k]) out[k] = def[k]; });
  if (parseInt(def.fontSize, 10) >= 10) out.fontSize = def.fontSize;
  if (parseInt(def.fontWeight, 10) >= 100) out.fontWeight = def.fontWeight;
  if (parseInt(def.blur, 10) >= 0) out.blur = def.blur;
  if (parseInt(def.radius, 10) >= 0) out.radius = def.radius;
  if (def.showName === true || def.showName === false) out.showName = def.showName;
  // v1.0.5：阴影档位（0-3 有效，0 = 无阴影）与时钟字号缩放（30-100）也走「类型默认 → 实例覆盖」
  if (typeof def.shadow === 'number' && def.shadow >= 0) out.shadow = def.shadow;
  if (parseInt(def.scale, 10) >= 30) out.scale = parseInt(def.scale, 10);
  // 实例覆盖（只覆盖明确填写了的字段；bgOpacity 只在 bg 已填时才有意义）
  if (st.bg) { out.bg = st.bg; out.bgOpacity = st.bgOpacity == null ? out.bgOpacity : st.bgOpacity; }
  if (st.border) { out.border = st.border; out.borderOpacity = (st.borderOpacity == null || st.borderOpacity < 0) ? out.borderOpacity : st.borderOpacity; }
  ['fontFamily', 'color', 'effect'].forEach(function (k) { if (st[k]) out[k] = st[k]; });
  if (parseInt(st.fontSize, 10) >= 10) out.fontSize = st.fontSize;
  if (parseInt(st.fontWeight, 10) >= 100) out.fontWeight = st.fontWeight;
  if (parseInt(st.blur, 10) >= 0) out.blur = st.blur;
  if (parseInt(st.radius, 10) >= 0) out.radius = st.radius;
  if (st.showName === true || st.showName === false) out.showName = st.showName;
  if (typeof st.shadow === 'number' && st.shadow >= 0) out.shadow = st.shadow;
  if (parseInt(st.scale, 10) >= 30) out.scale = parseInt(st.scale, 10);
  return out;
}
function widgetStyleAttr(w) {
  var st = effectiveStyle(w);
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
  if (st.border) {
    var bop = (st.borderOpacity == null ? 100 : st.borderOpacity) / 100;
    var brgba = hexToRgba(st.border, bop);
    if (brgba) css.push('--w-border:' + brgba);
  }
  var blur = parseInt(st.blur, 10);
  if (blur >= 0) css.push('--w-blur:' + blur + 'px');
  var radius = parseInt(st.radius, 10);
  if (radius >= 0) css.push('--w-radius:' + radius + 'px');
  // v1.0.5：阴影档位可编辑（0 = 无阴影，同时关掉时钟文字阴影）
  if (st.shadow === 0) { css.push('--w-shadow:none'); css.push('--w-tshadow:none'); }
  else if (st.shadow === 1) css.push('--w-shadow:0 4px 16px rgba(0,0,0,.18)');
  else if (st.shadow === 2) css.push('--w-shadow:0 12px 32px rgba(0,0,0,.32)');
  else if (st.shadow === 3) css.push('--w-shadow:0 20px 48px rgba(0,0,0,.48)');
  // v1.0.5：时钟字号缩放（fitClockWidgets 自动撑满后乘以该系数）
  var sc = parseInt(st.scale, 10);
  if (sc >= 30 && sc <= 100) css.push('--w-fit-scale:' + (sc / 100).toFixed(3));
  return css.length ? ' style="' + esc(css.join(';')) + '"' : '';
}
function effectClass(w) {
  var e = effectiveStyle(w).effect || 'none';
  return (e && e !== 'none') ? ' fx-' + e : '';
}

// ---------- 天气（v0.3：本地缓存秒开 + 服务端持久化缓存） ----------
// v1.0：按天气状况给面板换背景（晴 / 多云 / 阴 / 雨 / 雷 / 雪 / 雾）
function skyOf(text, code) {
  var t = String(text || '');
  var c = parseInt(code, 10);
  // 文案优先（不同天气源给的 code 与文案常不一致，文案更贴近用户看到的那句）
  if (/雷/.test(t)) return 'thunder';
  if (/雪|冰雹/.test(t)) return 'snow';
  if (/雨/.test(t)) return 'rain';
  if (/雾|霾|沙|尘/.test(t)) return 'fog';
  if (/阴/.test(t)) return 'overcast';
  if (/多云|晴间/.test(t)) return 'partly';
  if (/晴/.test(t)) return 'clear';
  if (!isNaN(c)) {
    if (c >= 95) return 'thunder';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
    if (c === 45 || c === 48) return 'fog';
    if (c === 3) return 'overcast';
    if (c === 1 || c === 2) return 'partly';
    if (c === 0) return 'clear';
  }
  return '';
}

function paintWeather(widgetEl, d, cityLabel) {
  if (!widgetEl || !d) return;
  var cityEl = widgetEl.querySelector('.weather-city');
  var statusEl = widgetEl.querySelector('.weather-status');
  if (!cityEl) return;
  var panelEl = widgetEl.querySelector('.panel') || widgetEl;
  if (d.error) {
    cityEl.textContent = '天气';
    if (statusEl) statusEl.textContent = '获取失败（可在管理页指定城市 / 切换天气源）';
    panelEl.removeAttribute('data-sky');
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
  var sky = skyOf(d.text || cur[0], d.code);
  if (sky) panelEl.setAttribute('data-sky', sky); else panelEl.removeAttribute('data-sky');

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
  // v1.0.11：顶部时钟已删，但时钟小组件仍继承这组默认值（实例样式 --w-fw/--w-color 优先覆盖）
  v['--time-weight'] = s.timeFontWeight || 400;
  v['--time-size'] = (s.timeFontSize || 80) + 'px';
  var th = themeTint(THEME_ON);
  v['--time-color'] = th.textColor || s.timeColor || '#ffffff';
  v['--tab-color'] = th.textColor || s.tabColor || '#ffffff';
  v['--mcols'] = s.mobileColumns || 4;
  v['--micon'] = (s.mobileIconSize || 38) + 'px';
  v['--mtime-size'] = (s.mobileTimeSize || 40) + 'px';
  v['--mtab-font'] = (s.mobileTabFontSize || 12) + 'px';
  var blur = parseInt(site.bgBlur, 10);
  v['--glass-blur'] = (isNaN(blur) ? 14 : blur) + 'px';
  // v0.10 图标分散程度 1~12：写入 --spread（同时放大行列间距）
  var spread = parseInt(s.iconSpread, 10); if (!spread || spread < 1) spread = 3; if (spread > 12) spread = 12;
  v['--spread'] = spread;
  // 一个图标格高度 = 上留白(10) + 图标 + 名称带；名称带 = 名称行高，
  // 所以卡片框体底边始终等于同一行图标的下沿（框外文字与图标名同一基线）
  var iconH = parseInt(s.iconSize, 10) || 46;
  var nameH1 = 30 + Math.round(spread * 0.7);
  var cellH = Math.round(iconH + 10 + nameH1);
  v['--cell-h'] = cellH + 'px';
  v['--name-h'] = nameH1 + 'px';
  var miconH = parseInt(s.mobileIconSize, 10) || 38;
  var nameH2 = 26 + Math.round(spread * 0.4);
  var cellHM = Math.round(miconH + 8 + nameH2);
  v['--cell-h-m'] = cellHM + 'px';
  v['--name-h-m'] = nameH2 + 'px';
  // v0.10 字体（存的是完整 CSS font-family 栈；空 = 系统默认）
  if (s.fontFamily) v['--font-main'] = s.fontFamily;
  if (s.timeFont) v['--font-time'] = s.timeFont;
  // v0.10 全局图标底板颜色（透明度 0 = 完全透明，即「无背景」）
  // v0.11：未指定颜色时，底板自动跟随主题面板明暗（浅色面板用深色底板，否则白底看不见）
  var ibg = s.iconBg || '';
  var ibo = (s.iconBgOpacity == null) ? 22 : parseInt(s.iconBgOpacity, 10);
  if (isNaN(ibo)) ibo = 22;
  if (ibo <= 0) v['--icon-bg'] = 'transparent';
  else if (ibg) v['--icon-bg'] = hexToRgba(ibg, ibo / 100) || 'rgba(255,255,255,.22)';
  else if ((th.panel || 'dark') === 'light') v['--icon-bg'] = 'rgba(17,32,58,' + (ibo / 100 * 0.6).toFixed(3) + ')';
  else v['--icon-bg'] = 'rgba(255,255,255,' + (ibo / 100).toFixed(2) + ')';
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
  // v0.9：小组件 / 分组名称显示开关（名字画在框外底部）
  document.body.classList.toggle('show-wname', namesShown('widget'));
  document.body.classList.toggle('show-gname', namesShown('group'));
  applyWidgetSpans();
  initRainFx(CONFIG);
}

// v0.10：名称行高直接读 CSS 变量（与 applyStyle 写入的值 / 手机端那套完全一致）
function nameH() {
  var cs = window.getComputedStyle(document.documentElement);
  var mobile = window.matchMedia('(max-width: 760px)').matches;
  var v = parseFloat(cs.getPropertyValue(mobile ? '--name-h-m' : '--name-h'));
  return isNaN(v) ? 30 : v;
}

// v0.9：是否显示小组件 / 分组名称（缺省显示）
function namesShown(kind) {
  var s = (CONFIG && CONFIG.style) || {};
  return kind === 'group' ? s.showGroupName !== false : s.showWidgetName !== false;
}

// v0.9：雨天水珠（iOS 质感）——按强度生成静态水珠 + 少量缓慢滑落的水滴
function initRainFx(cfg) {
  var box = document.getElementById('rainFx');
  if (!box) return;
  var fx = (cfg.site && cfg.site.bgFxMode) || 'none';
  var lv = parseInt(cfg.site && cfg.site.bgFxIntensity, 10);
  if (isNaN(lv)) lv = 8;
  lv = Math.max(0, Math.min(20, lv));
  if (fx !== 'rain') { box.innerHTML = ''; return; }
  var small = window.innerWidth <= 760;
  // 强度越大水珠越多（0 也保留极少量，避免完全看不出效果）
  var n = Math.round((small ? 16 : 30) + lv * (small ? 1.6 : 3.4));
  var slides = Math.max(2, Math.round(lv / 4));
  var html = '';
  for (var i = 0; i < n; i++) {
    var size = small ? (3 + Math.random() * 9) : (4 + Math.random() * 18);
    // 少量大水珠更接近 iOS 玻璃上挂着的雨滴
    if (Math.random() < 0.12) size *= 1.9;
    var x = Math.random() * 100;
    var y = Math.random() * 100;
    html += '<span class="rf-drop" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;' +
      'width:' + size.toFixed(1) + 'px;height:' + (size * (0.92 + Math.random() * 0.16)).toFixed(1) + 'px;' +
      'opacity:' + (0.5 + Math.random() * 0.5).toFixed(2) + '"></span>';
  }
  for (var k = 0; k < slides; k++) {
    var s2 = 8 + Math.random() * 14;
    html += '<span class="rf-drop slide" style="left:' + (4 + Math.random() * 92).toFixed(2) + '%;top:0;' +
      'width:' + s2.toFixed(1) + 'px;height:' + (s2 * 1.22).toFixed(1) + 'px;' +
      '--dur:' + (13 + Math.random() * 12).toFixed(1) + 's;--delay:' + (-Math.random() * 18).toFixed(1) + 's;' +
      '--dx:' + (Math.random() * 26 - 13).toFixed(1) + 'px;opacity:.9"></span>';
  }
  box.innerHTML = html;
}

// 每个小组件按自身 span/rowSpan 占用行列数（对齐图标网格）；手机端按手机列数钳制
// v1.0.7：统一手机端判断（≤760px 视为手机）
function isMobileNow() { return window.matchMedia('(max-width: 760px)').matches; }
function currentCols() {
  return isMobileNow() ? (CONFIG.style.mobileColumns || 4) : (CONFIG.style.columns || 8);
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

// ---------- 图片轮播（v0.4；v1.0 改为无限左滑） ----------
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
    // v1.0：末尾补一张「首图副本」，这样 3→1 是继续向左滑进首图，
    // 而不是把 transform 从 -200% 一路倒退回 0（旧实现会快速闪回 2、1）
    var first = track.children[0];
    if (first && track.children.length === count) {
      var clone = first.cloneNode(true);
      clone.classList.add('wimg-clone');
      clone.setAttribute('aria-hidden', 'true');
      track.appendChild(clone);
    }
    var idx = 0;
    function paint() {
      var cur = idx % count;
      dots.forEach(function (d, j) { d.classList.toggle('active', j === cur); });
    }
    function shift(to, noAnim) {
      if (noAnim) {
        track.style.transition = 'none';
        track.style.transform = 'translateX(-' + (to * 100) + '%)';
        // 强制回流，让上面的「无动画跳转」立即生效
        void track.offsetWidth;
        track.style.transition = '';
      } else {
        track.style.transition = '';
        track.style.transform = 'translateX(-' + (to * 100) + '%)';
      }
      idx = to;
      paint();
    }
    track.addEventListener('transitionend', function (e) {
      if (e.target !== track) return;
      if (idx >= count) shift(0, true);   // 滑到副本后无声切回首图
    });
    dots.forEach(function (d) {
      d.onclick = function () {
        var to = parseInt(d.dataset.i, 10) || 0;
        if (idx >= count) shift(0, true);
        shift(to);
      };
    });
    var timer = setInterval(function () {
      if (idx >= count) return;           // 正在切回首图，跳过这一拍
      shift(idx + 1);
    }, interval);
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

// v0.10：图标底板颜色 —— 单个图标可覆盖全局（tab.iconBg / tab.iconBgOpacity，-1 = 跟随全局）
function iconBgColor(bg, op) {
  var s = (CONFIG && CONFIG.style) || {};
  var hex = bg || s.iconBg || '#ffffff';
  var o = (op == null || op < 0) ? (s.iconBgOpacity == null ? 22 : parseInt(s.iconBgOpacity, 10)) : parseInt(op, 10);
  if (isNaN(o)) o = 22;
  o = Math.max(0, Math.min(100, o));
  if (o === 0) return 'transparent';
  return hexToRgba(hex, o / 100) || '';
}
function tabIconStyle(t) {
  if (!t) return '';
  var custom = t.iconBg || (t.iconBgOpacity != null && t.iconBgOpacity >= 0);
  if (!custom) return '';
  var c = iconBgColor(t.iconBg, t.iconBgOpacity);
  return c ? ' style="--icon-bg:' + c + '"' : '';
}

// v0.10：缩放把手 —— 4 个角 + 上下左右 4 条边
// v1.0.7：回退 v1.0.6 的口径 —— 缩放把手只在「编辑模式」（或访客可调整）下渲染；
// 登录但不进编辑模式时只允许右键弹窗编辑，不允许拖把手改大小
function resizeControls(w) {
  if (!((permEdit() && EDIT_MODE) || GUEST_EDIT)) return '';
  var dirs = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  return dirs.map(function (d) {
    return '<button class="rz-h ' + d + '" type="button" data-rz="' + d + '" aria-label="调整大小"></button>';
  }).join('');
}

var WIDGET_NAMES = { weather: '天气', calendar: '日历', image: '图片', clock: '时钟', search: '搜索',
  countdown: '倒数日', clockAnalog: '表盘钟', clockDigital: '电子表钟', stopwatch: '秒表', timer: '计时器',
  todo: '待办清单', anniv: '纪念日志数', notice: '公告栏', quote: '每日一言' };

function widgetHTML(w) {
  var id = 'w:' + w.id;
  var span = parseInt(w.span, 10) || 4;
  var rowSpan = parseInt(w.rowSpan, 10) || 2;
  var ctrl = resizeControls(w);
  var stAttr = widgetStyleAttr(w);
  var fx = effectClass(w);
  // v0.9：名称画在框外底部（v1.0.4：每个实例可单独关闭；全局开关仍在控制台样式页）
  var wname = String(w.name || '').trim() || WIDGET_NAMES[w.type] || '小组件';
  var showName = effectiveStyle(w).showName !== false;
  var label = showName ? '<span class="w-label" title="' + esc(wname) + '">' + esc(wname) + '</span>' : '';
  var open = '<div class="board-item widget' + (w.type === 'image' ? ' image-widget' : '') + (showName ? '' : ' no-name') + '" data-id="' + esc(id) +
    '" data-type="' + esc(w.type) + '" data-span="' + span + '" data-rowspan="' + rowSpan + '">' +
    '<div class="panel glass' + fx + '"' + stAttr + '>';
  if (w.type === 'weather') {
    return open + '<div class="weather-sky" aria-hidden="true"></div>' +
      '<div class="weather-head">' +
        '<span class="weather-city">天气</span>' +
        '<span class="hint weather-status"></span></div>' +
      '<div class="weather-temp">--°</div>' +
      '<div class="weather-desc"></div>' +
      '<div class="weather-hl"></div>' +
      '<div class="forecast"></div></div>' + label + ctrl + '</div>';
  }
  if (w.type === 'clock') {
    // v1.0.3：时钟/日期小组件——默认全透明背景（独立样式里可调背景色 / 不透明度 / 毛玻璃）
    // v1.0.7：渲染时直接画当前时间（不再显示 --:-- / 加载中…，换页时钟不闪断）
    var ck = fmtClockParts();
    return open + '<div class="wclock"><div class="wc-time">' + esc(ck.t) + '</div><div class="wc-date">' + esc(ck.d) + '</div></div></div>' + label + ctrl + '</div>';
  }
  if (w.type === 'search') {
    // v1.0.3：搜索框小组件——与顶部搜索栏同款样式（引擎下拉 + 输入 + 放大镜），
    // 默认毛玻璃背景，可在独立样式里改背景 / 不透明度 / 圆角
    return open + '<form class="search wsearch" data-wsearch="1" autocomplete="off">' +
      '<div class="engine-dd"><button class="ed-btn" type="button" aria-haspopup="listbox" aria-expanded="false" title="选择搜索引擎">' +
        '<span class="ed-ico"></span><svg class="ed-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>' +
        '<div class="ed-menu" role="listbox" aria-label="搜索引擎"></div></div>' +
      '<input type="text" placeholder="输入关键词搜索…" autocomplete="off" />' +
      '<button class="search-go" type="submit" title="搜索" aria-label="搜索">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 20.5 20.5"/></svg></button>' +
      '</form></div>' + label + ctrl + '</div>';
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
    return open + body + '</div>' + label + ctrl + '</div>';
  }
  // v1.0.10：倒数日
  if (w.type === 'countdown') {
    var cd = fmtCountdown(w.target);
    return open + '<div class="wcd"><div class="wcd-title">' + esc(String(w.title || '').trim() || '倒数日') + '</div>' +
      '<div class="wcd-num">' + esc(cd.num) + '</div>' +
      '<div class="wcd-unit">' + esc(cd.unit) + '</div>' +
      '<div class="wcd-date">' + esc(cd.dateTxt) + '</div></div></div>' + label + ctrl + '</div>';
  }
  // v1.0.10：表盘钟（SVG 指针）
  if (w.type === 'clockAnalog') {
    return open + '<div class="wanalog"><svg class="wa-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle class="wa-face" cx="50" cy="50" r="46" />' +
      Array.prototype.map.call(Array.apply(null, Array(12)), function (_, i) {
        var a = i * 30 * Math.PI / 180;
        var x1 = 50 + Math.sin(a) * (i % 3 === 0 ? 37 : 40), y1 = 50 - Math.cos(a) * (i % 3 === 0 ? 37 : 40);
        var x2 = 50 + Math.sin(a) * 43, y2 = 50 - Math.cos(a) * 43;
        return '<line class="wa-tick' + (i % 3 === 0 ? ' major' : '') + '" x1="' + x1.toFixed(2) + '" y1="' + y1.toFixed(2) + '" x2="' + x2.toFixed(2) + '" y2="' + y2.toFixed(2) + '" />';
      }).join('') +
      '<line class="wa-hand hh" x1="50" y1="50" x2="50" y2="27" />' +
      '<line class="wa-hand mh" x1="50" y1="50" x2="50" y2="18" />' +
      '<line class="wa-hand sh" x1="50" y1="55" x2="50" y2="14" />' +
      '<circle class="wa-pin" cx="50" cy="50" r="3" />' +
      '</svg></div></div>' + label + ctrl + '</div>';
  }
  // v1.0.10：电子表钟（HH:MM:SS + 日期）；v1.0.12：改用七段数码管（老式计算器字体）
  if (w.type === 'clockDigital') {
    var dck = fmtClockParts(true);
    return open + '<div class="wdigit"><div class="wd-time7" data-wd7="1">' + segClockHTML(dck.t) + '</div><div class="wd-date">' + esc(dck.d) + '</div></div></div>' + label + ctrl + '</div>';
  }
  // v1.0.10：秒表 / 计时器（本地运行，不落库）
  if (w.type === 'stopwatch') {
    return open + '<div class="wtimer" data-wstate="idle"><div class="wt-disp">00:00<span class="wt-cs">.00</span></div>' +
      '<div class="wt-btns">' +
        '<button type="button" class="wt-btn wt-start" data-nodrag="1">开始</button>' +
        '<button type="button" class="wt-btn wt-reset" data-nodrag="1">清零</button>' +
      '</div></div></div>' + label + ctrl + '</div>';
  }
  if (w.type === 'timer') {
    return open + '<div class="wtimer" data-wstate="idle"><div class="wt-disp">05:00<span class="wt-cs">.00</span></div>' +
      '<div class="wt-set"><input type="number" class="wt-min" data-nodrag="1" min="0" max="99" value="5" title="分钟" />分' +
      '<input type="number" class="wt-sec" data-nodrag="1" min="0" max="59" value="0" title="秒" />秒</div>' +
      '<div class="wt-btns">' +
        '<button type="button" class="wt-btn wt-start" data-nodrag="1">开始</button>' +
        '<button type="button" class="wt-btn wt-reset" data-nodrag="1">重置</button>' +
      '</div></div></div>' + label + ctrl + '</div>';
  }
  // ---------- v1.0.12 新增：待办清单 / 纪念日志数 / 公告栏 / 每日一言 ----------
  if (w.type === 'todo') {
    var tds = (Array.isArray(w.todos) ? w.todos : []).filter(function (td) { return td && String(td.text || '').trim(); });
    var body = tds.length
      ? tds.map(function (td, i) {
          return '<div class="wtd-row' + (td.done ? ' done' : '') + '" data-i="' + i + '">' +
            '<span class="wtd-chk" data-nodrag="1" role="checkbox" aria-checked="' + (!!td.done) + '">' + (td.done ? '✓' : '') + '</span>' +
            '<span class="wtd-txt">' + esc(String(td.text)) + '</span></div>';
        }).join('')
      : '<div class="wtd-empty">暂无待办<br><small>右键组件 → 编辑此组件 添加</small></div>';
    return open + '<div class="wtodo"><div class="wtd-head">' + esc(String(w.title || '').trim() || '待办') +
      '<span class="wtd-count">' + tds.filter(function (td) { return !td.done; }).length + ' 待办</span></div>' +
      '<div class="wtd-list">' + body + '</div></div></div>' + label + ctrl + '</div>';
  }
  if (w.type === 'anniv') {
    var anm = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(w.target || ''));
    var anNum = '--', anUnit = '天', anPre = '';
    if (anm) {
      var day0 = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
      var tgt0 = new Date(parseInt(anm[1], 10), parseInt(anm[2], 10) - 1, parseInt(anm[3], 10));
      var adiff = Math.round((tgt0 - day0) / 86400000);
      if (adiff === 0) { anNum = '今天'; anUnit = ''; }
      else if (adiff > 0) { anNum = String(adiff); anPre = '还有'; }
      else { anNum = String(-adiff); anPre = '已'; }
    }
    return open + '<div class="wanniv"><div class="wanniv-title">' + esc(String(w.title || '').trim() || '纪念日') + '</div>' +
      '<div class="wanniv-num"><span class="wanniv-pre">' + anPre + '</span>' + esc(anNum) + '<span class="wanniv-unit">' + anUnit + '</span></div>' +
      '<div class="wanniv-date">' + (anm ? esc(anm[1] + '年' + parseInt(anm[2], 10) + '月' + parseInt(anm[3], 10) + '日') : '请在编辑里设置日期') + '</div></div></div>' + label + ctrl + '</div>';
  }
  if (w.type === 'notice') {
    var lines = String(w.text || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var nbody = lines.length
      ? lines.slice(0, 8).map(function (s) { return '<div class="wnt-line"><span class="wnt-dot"></span>' + esc(s) + '</div>'; }).join('')
      : '<div class="wnt-empty">暂无公告<br><small>右键组件 → 编辑此组件 填写</small></div>';
    return open + '<div class="wnotice"><div class="wnt-head">📢 ' + esc(String(w.title || '').trim() || '公告栏') + '</div>' + nbody + '</div></div>' + label + ctrl + '</div>';
  }
  if (w.type === 'quote') {
    var qt = String(w.text || '').trim();
    return open + '<div class="wquote"><div class="wqt-mark">“</div><div class="wqt-text">' +
      (qt ? esc(qt) : '在这里写下今天的句子<br><small>右键组件 → 编辑此组件</small>') +
      '</div><div class="wqt-author">' + (w.author ? '—— ' + esc(String(w.author)) : '') + '</div></div></div>' + label + ctrl + '</div>';
  }
  // calendar（默认）
  return open + '<div class="calendar-head">' +
      '<span class="calendar-title"></span>' +
      '<span class="hint calendar-lunar"></span></div>' +
    '<div class="calendar-big"></div>' +
    '<div class="calendar-sub"></div>' +
    '<div class="calendar-grid"></div></div>' + label + ctrl + '</div>';
}

function tabHTML(t, id) {
  var realUrl = netTabUrl(t);
  var url = esc(realUrl);
  var title = esc(t.name + (realUrl && realUrl !== '#' ? '  •  ' + realUrl : ''));
  return '<div class="board-item tab" data-id="' + esc(id) + '" data-tab="' + esc(t.id) + '">' +
    '<a class="hit icon-hit" href="' + url + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' + title + '">' +
      '<div class="icon"' + tabIconStyle(t) + '>' + iconHTML(t.icon, t.name) + '</div></a>' +
    '<a class="hit name-hit" href="' + url + '" target="_blank" rel="noopener noreferrer" draggable="false" title="' + title + '">' +
      '<div class="name">' + esc(t.name || '') + '</div></a>' +
    '</div>';
}

// ---------- v0.6：分组（mTab 风格：大图标铺满 + 右下角小图标堆） ----------
// v1.0.11：分组内顺序。服务端 tabs 数组顺序即成员顺序；未同步前用本机临时顺序。
function groupOrdersKey() {
  return 'onlytab_gorder:' + SCOPE_TAG + ':' + ((PAGE && PAGE.id) || 'p1');
}
function groupOrders() {
  try {
    var o = JSON.parse(localStorage.getItem(groupOrdersKey()) || '{}');
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}
function groupOrdersSave(map) {
  try { localStorage.setItem(groupOrdersKey(), JSON.stringify(map)); } catch (e) {}
}
function clearGroupOrders() { groupOrdersSave({}); }
function groupMembers(gid) {
  var list = (PAGE.tabs || []).filter(function (t) { return t.group === gid; });
  var ids = groupOrders()[gid];
  if (!Array.isArray(ids) || !ids.length) return list;
  var by = {}, out = [];
  list.forEach(function (t) { by[t.id] = t; });
  ids.forEach(function (id) { if (by[id]) { out.push(by[id]); delete by[id]; } });
  list.forEach(function (t) { if (by[t.id]) { out.push(t); delete by[t.id]; } });
  return out;
}
// 浮层内拖动排序：只改同一分组内的顺序，写服务端（访客只写本机）
function reorderGroupMember(gid, tabId, targetId, after) {
  var tabs = (PAGE.tabs || []).slice();
  var from = -1, to = -1, i;
  for (i = 0; i < tabs.length; i++) {
    if (tabs[i].id === tabId) from = i;
    if (tabs[i].id === targetId) to = i;
  }
  if (from < 0 || to < 0 || from === to) return;
  if (tabs[from].group !== gid || tabs[to].group !== gid) return;
  var moved = tabs.splice(from, 1)[0];
  to = -1;
  for (i = 0; i < tabs.length; i++) if (tabs[i].id === targetId) { to = i; break; }
  if (to < 0) return;
  tabs.splice((after ? to + 1 : to), 0, moved);
  PAGE.tabs = tabs;
  var map = groupOrders();
  map[gid] = tabs.filter(function (t) { return t.group === gid; }).map(function (t) { return t.id; });
  groupOrdersSave(map);
  refreshBoard();
  var ov = document.getElementById('groupOverlay');
  if (ov && ov.classList.contains('show') && _goGid === gid) openGroupView(gid);
  if (!CAN_EDIT) return;
  fetch('/api/tabs', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({ pageId: PAGE.id, action: 'reorder', ids: tabs.map(function (t) { return t.id; }) }))
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.ok) {
      var m = groupOrders(); delete m[gid]; groupOrdersSave(m);
      toast('分组内顺序已保存');
    } else toast('分组内排序未保存（会话可能已失效）');
  }).catch(function () { toast('分组内排序已存本机，稍后同步'); });
}
function clampNum(v, lo, hi) { v = parseInt(v, 10); if (isNaN(v)) v = lo; return Math.max(lo, Math.min(hi, v)); }

// 网格几何：由 board 实际宽度算出「一列多宽、一行多高」，分组据此排布图标
function boardMetrics() {
  var board = document.getElementById('board');
  if (!board) return { gapX: 10, gapY: 14, cols: 8, colW: 80, cellH: 96 };
  var cs = window.getComputedStyle(board);
  var gapX = parseFloat(cs.columnGap) || 10;
  var gapY = parseFloat(cs.rowGap) || 14;
  var padL = parseFloat(cs.paddingLeft) || 0;
  var padR = parseFloat(cs.paddingRight) || 0;
  var innerW = Math.max(120, board.clientWidth - padL - padR);
  var cols = currentCols();
  var colW = Math.max(26, (innerW - (cols - 1) * gapX) / cols);
  var cellH = parseFloat(cs.gridAutoRows) || 96;
  return { gapX: gapX, gapY: gapY, cols: cols, colW: colW, cellH: cellH };
}

// 根据分组卡片大小计算：大图标列数/尺寸、能显示几个大图标、小图标堆占几列
// v1.0.7（参考小米手机文件夹 UI）：
//  · 图标尺寸只缩不涨 —— 分组里的图标 ≤ 全局图标大小，绝不放大；
//  · 有竖向空间优先换行而不是缩小图标；
//  · 放不下时进入「堆叠模式」：满尺寸、不带名称的大图标 + 右下角 2×2 小图标堆，
//    超出的大图标收进分组（点开分组才可见），一键打开不受影响。
// v1.0.8：
//  · 间距可调 —— 分组样式弹窗新增「间距」（g.style.gap，0-24px，留空 6px）；
//  · 剩余空间均匀分布（CSS space-evenly，见 .g-big）；
//  · 修复堆叠模式溢出：小堆高度精确计入行高，保证内容永不超出卡片被裁切。
function groupLayout(g, m) {
  m = m || boardMetrics();
  var span = clampNum(g.span, 1, m.cols);
  var rowSpan = clampNum(g.rowSpan, 1, currentRowMax());
  var W = span * m.colW + (span - 1) * m.gapX;
  var H = rowSpan * m.cellH + (rowSpan - 1) * m.gapY;
  var PAD = 10;
  var ROW_FIX = 16;   // 图标下方名称(gap 2 + 文字 13)的固定高度
  // v1.0.7：名称行高度 —— 分组样式可单独关闭名称显示
  var NAME_H = (namesShown('group') && effectiveStyle(g).showName !== false) ? nameH() : 0;
  var innerW = Math.max(40, W - PAD * 2);
  var innerH = Math.max(40, H - PAD * 2 - NAME_H);
  var base = parseInt((CONFIG.style || {}).iconSize, 10) || 46; // 全局图标大小 = 分组图标上限
  var n = groupMembers(g.id).length;
  // v1.0.8：图标间距可调（分组样式里的「间距」，0-24px；留空/非法 = 默认 6px）
  var uGap = parseInt((g.style || {}).gap, 10);
  var GAP = (uGap >= 0 && uGap <= 24) ? uGap : 6;
  if (!n) {
    return { span: span, rowSpan: rowSpan, cols: 1, size: Math.min(base, 46), gap: GAP,
      big: 0, small: 0, smallCols: 0, mini: 0, per: 0, sShow: 0, names: true };
  }
  // 给定列数 c 时的大图标格宽（不超过全局图标大小）
  function fitBig(c, withNames) {
    var cellW = Math.min(base, Math.floor((innerW - (c - 1) * GAP) / c));
    if (cellW < 20) return null;
    var unit = cellW + (withNames ? ROW_FIX : 0) + GAP;
    var rows = Math.ceil(n / c);
    return { cols: c, size: cellW, rows: rows, h: rows * unit - GAP };
  }
  function allBig(f, withNames) {
    return { span: span, rowSpan: rowSpan, cols: f.cols, size: f.size, gap: GAP,
      big: n, small: 0, smallCols: 0, mini: 0, per: 0, sShow: 0, names: withNames };
  }
  var cols0 = clampNum(Math.floor((innerW + GAP) / (base + GAP)), 1, 8);
  // ① 满尺寸 + 名称：只在「图标不缩小」的列数下尝试（放不下直接进入 ②，不靠缩小图标硬塞名称）
  var f1 = fitBig(cols0, true);
  if (f1 && f1.h <= innerH) return allBig(f1, true);
  // ② 满尺寸、不带名称（小米文件夹风：图标不变小，去掉名称行）；
  //    只允许有限缩小（≥ 全局图标的 72%），缩到一定程度仍放不下 → 进入堆叠模式
  var SHRINK_FLOOR = Math.max(30, Math.round(base * 0.72));
  for (var c2 = cols0; c2 <= 8; c2++) {
    var f2 = fitBig(c2, false);
    if (!f2 || f2.size < SHRINK_FLOOR) break;
    if (f2.h <= innerH) return allBig(f2, false);
  }
  // 小米式 2×N 小堆：mini 由图标格尺寸反推，堆整体不超出一个图标格（行高不被撑爆）
  // v1.0.9：堆无底框无内边距 —— PGAP 与 .g-small 的 gap(5px) 严格一致，PPAD 归零
  function pileOf(size) {
    var per = 2, PGAP = 5, PPAD_V = 0, PPAD_H = 0;
    var mini = Math.floor((size - PPAD_H * 2 - (per - 1) * PGAP) / per);
    if (mini < 11) mini = 11;
    return { per: per, mini: mini, PGAP: PGAP, PPAD_V: PPAD_V };
  }
  // ③ 堆叠模式：满尺寸不带名称的大图标 + 右下角小图标堆；
  //    小堆占一整行宽（容量最大），堆内行数封顶保证堆高 ≤ 图标格；
  //    优先选「全部可见（大图标 + 小堆）」的最大图标方案，都放不下则选可见数最多的，
  //    仍塞不下的图标收进分组浮层（点开分组可见，一键打开不受影响）。
  var best = null;
  for (var c3 = cols0; c3 <= 8; c3++) {
    var fb = fitBig(c3, false);
    if (!fb) break;
    var rowsFit = Math.max(1, Math.floor((innerH + GAP) / (fb.size + GAP)));
    var pl = pileOf(fb.size);
    // 极端小格子：mini 被钳到 11 时堆可能比图标格高 —— 行高按实际堆高算，必要时减行
    var pileH2 = Math.max(fb.size, 2 * pl.mini + (2 - 1) * pl.PGAP + pl.PPAD_V * 2);
    var extra = pileH2 - fb.size;
    while (rowsFit > 1 && rowsFit * (fb.size + GAP) - GAP + extra > innerH) rowsFit--;
    var cells = rowsFit * fb.cols;
    if (cells < fb.cols || cells >= n) continue; // 该尺寸本来就放得下（②的职责）/ 无效行数
    var k = fb.cols;                       // 小堆占一整行宽
    var perPile = k * pl.per;              // 小堆内部列数
    // 堆内行数封顶：ceil((size - 上下padding + gap) / (mini+gap))，保证堆高 ≤ 图标格
    var rowsMax = Math.max(1, Math.floor((fb.size - pl.PPAD_V * 2 + pl.PGAP) / (pl.mini + pl.PGAP)));
    var big = cells - k;
    var small = n - big;
    var sShow = Math.min(small, perPile * rowsMax);
    var cand = { span: span, rowSpan: rowSpan, cols: fb.cols, size: fb.size, gap: GAP,
      big: big, small: small, smallCols: k, mini: pl.mini, per: perPile,
      sShow: sShow, names: false };
    if (!best || big + sShow > best.big + best.sShow) best = cand;
    if (small <= sShow) { best = cand; break; } // 图标最大且全部可见 —— 直接采用
  }
  if (best) return best;
  // ④ 兜底：最多列 + 全部塞堆（极端多图标）
  var fmax = fitBig(8, false) || { cols: 8, size: 20 };
  var plx = pileOf(fmax.size);
  var rowsX = Math.max(1, Math.floor((innerH + GAP) / (fmax.size + GAP)));
  var cellsX = Math.max(0, rowsX * fmax.cols);
  var bigX = Math.max(0, cellsX - fmax.cols);
  var smallX = Math.max(1, n - bigX);
  return { span: span, rowSpan: rowSpan, cols: fmax.cols, size: fmax.size, gap: GAP,
    big: bigX, small: smallX, smallCols: fmax.cols, mini: plx.mini, per: fmax.cols * plx.per,
    sShow: Math.min(smallX, fmax.cols * plx.per * 2), names: false };
}

function groupAppHTML(t, gid, showName) {
  var realUrl = netTabUrl(t);
  return '<a class="g-app" data-gapp="' + esc(t.id) + '" data-ingroup="' + esc(gid || '') + '" href="' + esc(realUrl) +
    '" target="_blank" rel="noopener noreferrer" draggable="false" title="' +
    esc(t.name + (realUrl && realUrl !== '#' ? '  •  ' + realUrl : '')) + '">' +
    '<span class="g-ico"' + tabIconStyle(t) + '>' + iconHTML(t.icon, t.name) + '</span>' +
    (showName === false ? '' : '<span class="g-name">' + esc(t.name || '') + '</span>') + '</a>';
}

function groupHTML(g, m) {
  var mem = groupMembers(g.id);
  var L = groupLayout(g, m);
  var bigList = mem.slice(0, L.big);
  var rest = mem.slice(L.big);
  // v1.0.7：堆叠模式下大图标不带名称（参考小米文件夹）
  var showBigNames = L.names !== false;
  var bigHTML = bigList.map(function (t) { return groupAppHTML(t, g.id, showBigNames); }).join('');

  var smallHTML = '';
  if (L.small > 0 && rest.length) {
    var shown = rest.slice(0, L.sShow);
    var extra = rest.length - shown.length;
    smallHTML = '<button class="g-small" type="button" data-opengroup="' + esc(g.id) + '"' +
      ' style="grid-column:span ' + L.smallCols + ';--gs:' + L.mini + 'px;' +
      'grid-template-columns:repeat(' + L.per + ',' + L.mini + 'px)"' +
      ' title="展开分组（共 ' + mem.length + ' 个）">' +
      shown.map(function (t) {
        return '<span class="g-mini">' + iconHTML(t.icon, t.name) + '</span>';
      }).join('') +
      (extra > 0 ? '<span class="g-mini g-more">+' + extra + '</span>' : '') +
    '</button>';
  }

  // v1.0.7：分组样式（背景 / 外框 / 毛玻璃 / 圆角 / 阴影 / 特效）与每分组名称开关
  var gst = widgetStyleAttr(g);
  var gfx = effectClass(g);
  var gShowName = effectiveStyle(g).showName !== false;
  // v1.0.8：固定像素列 + 均匀分布（.g-big 用 space-evenly 把剩余空间摊到行/列间）；
  // 间距可由分组样式「间距」覆盖（g.style.gap）
  return '<div class="board-item group' + (gShowName ? '' : ' no-gname') + '" data-id="g:' + esc(g.id) + '" data-group="' + esc(g.id) +
    '" data-span="' + L.span + '" data-rowspan="' + L.rowSpan + '">' +
    '<div class="panel glass' + gfx + '"' + gst + ' data-gpanel="' + esc(g.id) + '">' +
      '<div class="g-big' + (showBigNames ? '' : ' g-nonames') + '" style="grid-template-columns:repeat(' + L.cols + ',' + L.size + 'px);gap:' + L.gap + 'px">' +
        bigHTML + smallHTML +
      '</div>' +
    '</div>' +
    // v0.9：分组名放在框外底部（双击可改名；分组样式里可单独关闭）
    '<span class="g-label" data-gname="' + esc(g.id) + '" title="双击可改名">' + esc(g.name) + '</span>' +
    resizeControls(null) + '</div>';
}

// 顶层顺序：分组 / 小组件 / 未分组标签（分组内的标签不占顶层位置）
// v1.0：访客可调整时，组件尺寸只存本机浏览器缓存
function wSizeKey() { return 'onlytab_wsize:' + SCOPE_TAG + ':' + (PAGE && PAGE.id ? PAGE.id : 'p1'); }
function loadLocalSizes() {
  try { return JSON.parse(localStorage.getItem(wSizeKey()) || '{}') || {}; } catch (e) { return {}; }
}
function saveLocalSizes(map) {
  try { localStorage.setItem(wSizeKey(), JSON.stringify(map)); } catch (e) {}
}
function applyLocalSizes() {
  if (!PAGE || !Array.isArray(PAGE.widgets)) return;
  var m = loadLocalSizes();
  if (!m || !Object.keys(m).length) return;
  PAGE.widgets.forEach(function (w) {
    var s = m[w.id];
    if (s && s.span) { w.span = s.span; w.rowSpan = s.rowSpan || w.rowSpan; }
  });
}

function validIds() {
  var ids = [];
  (PAGE.groups || []).forEach(function (g) { ids.push('g:' + g.id); });
  (PAGE.widgets || []).forEach(function (w) { ids.push('w:' + w.id); });
  (PAGE.tabs || []).forEach(function (t) { if (!t.group) ids.push('t:' + t.id); });
  return ids;
}

function orderKey() { return 'onlytab_order:' + SCOPE_TAG + ':' + (PAGE && PAGE.id ? PAGE.id : 'p1'); }

function getOrder() {
  var ids = validIds();
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(orderKey()) || 'null'); } catch (e) {}
  if (Array.isArray(saved) && saved.length === ids.length &&
      ids.every(function (x) { return saved.indexOf(x) > -1; })) return saved;
  var o = ((PAGE.layout && PAGE.layout.order) || []).filter(function (x) { return ids.indexOf(x) > -1; });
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

// ---------- v1.0.3 自由摆放：每个顶层元素存网格坐标 (x,y)，渲染时显式定位，可留空格 ----------
// 坐标系用桌面端列数（CONFIG.style.columns，默认 8）；手机端仍走自动流
function desktopCols() { return CONFIG && CONFIG.style && CONFIG.style.columns ? CONFIG.style.columns : 8; }
function posKey() { return orderKey() + ':pos'; }
// v1.0.7：当前生效的坐标存储（桌面 pos / 手机 posMobile）
function posStore() {
  return isMobileNow()
    ? { key: posKey() + ':m', field: 'posMobile' }
    : { key: posKey(), field: 'pos' };
}

function getPos() {
  // v1.0.7：手机端读独立坐标表 posMobile（4 列系），与桌面端 pos（16 列系）互不干扰
  var store = posStore();
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(store.key) || 'null'); } catch (e) {}
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
    saved = (PAGE.layout && PAGE.layout[store.field]) || {};
  }
  var out = {};
  validIds().forEach(function (id) {
    var p = saved[id];
    if (p && parseInt(p.x, 10) >= 1 && parseInt(p.y, 10) >= 1) out[id] = { x: parseInt(p.x, 10), y: parseInt(p.y, 10) };
  });
  return out;
}

// 元素占用格数（宽 span × 高 rowSpan），从当前 DOM 读（已含本机尺寸记忆与钳制）
function footOf(id) {
  var el = document.querySelector('.board-item[data-id="' + id + '"]');
  if (!el) return { s: 1, h: 1 };
  var isBig = id.indexOf('w:') === 0 || id.indexOf('g:') === 0;
  return {
    s: parseInt(el.dataset.span, 10) || (isBig ? 4 : 1),
    h: parseInt(el.dataset.rowspan, 10) || (isBig ? 2 : 1)
  };
}

// 把 order 顺序按自动流密排模拟一遍，生成初始坐标（迁移用，保持现有外观不变）
function packPositions(order, cols) {
  var grid = {};
  function free(x, y, s, h) {
    for (var r = y; r < y + h; r++) for (var c = x; c < x + s; c++) if (grid[r + ':' + c]) return false;
    return true;
  }
  function mark(x, y, s, h, id) {
    for (var r = y; r < y + h; r++) for (var c = x; c < x + s; c++) grid[r + ':' + c] = id;
  }
  var out = {};
  order.forEach(function (id) {
    var f = footOf(id);
    var s = Math.max(1, Math.min(f.s, cols));
    var h = Math.max(1, f.h);
    for (var y = 1; y <= 300 && !out[id]; y++) {
      for (var x = 1; x + s - 1 <= cols; x++) {
        if (free(x, y, s, h)) { mark(x, y, s, h, id); out[id] = { x: x, y: y }; break; }
      }
    }
    if (!out[id]) out[id] = { x: 1, y: 1 }; // 兜底（不会发生）
  });
  return out;
}

function ensurePos() {
  var ids = validIds();
  var cur = getPos();
  var complete = ids.length > 0 && ids.every(function (id) { return cur[id]; });
  if (complete) {
    // v1.0.4：即使坐标齐全也要消除历史遗留的重叠（改过尺寸 / 旧数据迁移）
    var changed = resolveOverlaps(cur, currentCols());
    return { pos: cur, migrated: changed };
  }
  var pos = packPositions(getOrder(), currentCols());
  // 已有的部分坐标保留（用户已摆过一部分，新加的元素补坐标）
  ids.forEach(function (id) { if (cur[id]) pos[id] = cur[id]; });
  resolveOverlaps(pos, desktopCols()); // v1.0.4：保留的旧坐标可能与密排结果重叠，必须消解
  return { pos: pos, migrated: true };
}

// v1.0.4：消除坐标重叠 —— 按 validIds 顺序逐个检查，与已放置元素重叠的元素
// 挪到最近的空位（横向优先，尽量少跳）。返回是否发生了挪动。
// 背景：网格显式定位允许两件东西占同一格（改尺寸、旧数据迁移、交换落点都会造成），
// 这就是「小组件相互覆盖」的根源，落位/加载后统一消解。
function resolveOverlaps(pos, cols) {
  var ids = validIds().filter(function (id) { return pos && pos[id]; });
  var placed = [];
  function clash(x, y, s, h, skip) {
    for (var i = 0; i < placed.length; i++) {
      var p = placed[i];
      if (p.id === skip) continue;
      if (x < p.x + p.s && p.x < x + s && y < p.y + p.h && p.y < y + h) return true;
    }
    return false;
  }
  var moved = false;
  ids.forEach(function (id) {
    var f = footOf(id);
    var s = Math.max(1, Math.min(f.s, cols)), h = Math.max(1, f.h);
    var p = pos[id];
    var x = Math.max(1, Math.min(p.x, Math.max(1, cols - s + 1))), y = Math.max(1, p.y);
    if (!clash(x, y, s, h, id)) {
      if (pos[id].x !== x || pos[id].y !== y) { pos[id] = { x: x, y: y }; moved = true; }
      placed.push({ id: id, x: x, y: y, s: s, h: h });
      return;
    }
    // 就近找空位（横向移动代价减半，优先塞进同一行附近）
    var best = null, bestD = Infinity;
    for (var ty = Math.max(1, y - 3); ty <= y + 40; ty++) {
      for (var tx = 1; tx + s - 1 <= cols; tx++) {
        if (clash(tx, ty, s, h, id)) continue;
        var d = Math.abs(tx - x) * 2 + Math.abs(ty - y) * 3;
        if (d < bestD) { bestD = d; best = { x: tx, y: ty }; }
      }
    }
    if (!best) best = { x: 1, y: 1 };
    pos[id] = best;
    moved = true;
    placed.push({ id: id, x: best.x, y: best.y, s: s, h: h });
  });
  return moved;
}

function applyPosToDOM() {
  var board = document.getElementById('board');
  if (!board) return;
  var isMobile = isMobileNow();
  var cols = currentCols();
  var res = ensurePos();
  var pos = res.pos;
  // v1.0.5 bug 修复：改尺寸 / 换列数后坐标可能互相压盖，落位前统一消解一遍重叠
  // v1.0.7：手机端也有独立坐标表了，重叠消解两端都跑
  var changed = res.migrated;
  if (resolveOverlaps(pos, cols)) changed = true;
  if (changed) setPos(pos, true); // 迁移 / 消重叠后落盘，之后就是稳定的自由坐标
  Array.prototype.forEach.call(board.querySelectorAll('.board-item'), function (el) {
    var id = el.dataset.id || '';
    var f = footOf(id);
    var span = Math.max(1, Math.min(f.s, cols));
    var rows = Math.max(1, f.h);
    var p = pos[id] || null; // 坐标缺项（如手机端没编辑过）→ 自动流占位
    if (p) {
      var x = Math.max(1, Math.min(p.x, cols - span + 1));
      var y = Math.max(1, p.y);
      el.style.gridColumn = x + ' / span ' + span;
      el.style.gridRow = y + ' / span ' + rows;
    } else {
      // 无坐标：自动流占位
      el.style.gridColumn = 'span ' + span;
      el.style.gridRow = 'span ' + rows;
    }
  });
  renderGhostCells(); // v1.0.4：编辑模式下重画空位虚格子
}

// v1.0.4：编辑模式下的空位虚格子 —— 把整张网格的空闲格画出来，
// 一眼能看出哪些格子可以放东西（pointer-events:none，不影响点击与拖动判定）
function renderGhostCells() {
  var board = document.getElementById('board');
  if (!board) return;
  Array.prototype.forEach.call(board.querySelectorAll('.grid-ghost'), function (el) { el.parentNode.removeChild(el); });
  if (!EDIT_MODE || window.matchMedia('(max-width: 760px)').matches) return;
  var cols = desktopCols();
  var pos = getPos();
  var occupied = {};
  var maxRow = 4;
  Object.keys(pos).forEach(function (k) {
    var p = pos[k];
    if (!p) return;
    var f = footOf(k);
    for (var yy = p.y; yy < p.y + f.h; yy++)
      for (var xx = p.x; xx < p.x + f.s; xx++) occupied[yy + ':' + xx] = 1;
    maxRow = Math.max(maxRow, p.y + f.h - 1);
  });
  // 至少铺满可视区域高度（含已滚动过的部分），再往下多铺 3 行
  var wrap = document.getElementById('boardWrap');
  var cs = window.getComputedStyle(board);
  var rowH = parseFloat(cs.gridAutoRows) || 96;
  var rowGap = parseFloat(cs.rowGap) || 10;
  if (wrap) {
    var visRows = Math.ceil((wrap.clientHeight + (wrap.scrollTop || 0)) / (rowH + rowGap));
    maxRow = Math.max(maxRow, Math.min(30, visRows));
  }
  maxRow = Math.min(maxRow + 3, 40);
  var frag = document.createDocumentFragment();
  for (var y = 1; y <= maxRow; y++) {
    for (var x = 1; x <= cols; x++) {
      if (occupied[y + ':' + x]) continue;
      var g = document.createElement('div');
      g.className = 'grid-ghost';
      g.style.gridColumn = x + ' / span 1';
      g.style.gridRow = y + ' / span 1';
      frag.appendChild(g);
    }
  }
  board.appendChild(frag);
}

// 保存坐标：本地立即生效；登录用户同步服务端（quiet=true 时不打断）
// v1.0.7：按当前端写入对应坐标表（桌面 pos / 手机 posMobile）
function setPos(pos, quiet) {
  var store = posStore();
  try { localStorage.setItem(store.key, JSON.stringify(pos)); } catch (e) {}
  PAGE.layout = PAGE.layout || {};
  PAGE.layout[store.field] = pos;
  applyPosToDOM();
  if (!CAN_EDIT) return;
  var body = scopeField({ pageId: PAGE.id });
  body[store.field] = pos;
  fetch('/api/order', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(body)
  })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j && j.ok) { localStorage.removeItem(store.key); PAGE.layout[store.field] = j[store.field] || pos; }
      else if (!quiet) toast('位置未保存（会话可能已失效，请重新登录）');
    })
    .catch(function () { if (!quiet) toast('位置已存本机，稍后同步'); });
}

// 自由落位：把元素放到目标格；若目标区域被占用，与占用者交换位置，
// 再整体消解一遍重叠（v1.0.4：交换后不再可能出现「盖住第三件东西」的乱跳）
function freePlace(id, cell) {
  if (!cell || !cell.x || !cell.y) return;
  var pos = getPos();
  if (!pos[id]) return;
  var cols = currentCols(); // v1.0.4：与拖动预览 / cellFromPoint 用同一套列数，避免桌面/手机口径不一致
  var f = footOf(id);
  var x = Math.max(1, Math.min(cell.x, Math.max(1, cols - f.s + 1)));
  var y = Math.max(1, cell.y);
  // 找重叠面积最大的占用者
  var occ = null, best = 0;
  Object.keys(pos).forEach(function (oid) {
    if (oid === id) return;
    var of2 = footOf(oid), p = pos[oid];
    var ox = Math.max(x, p.x), oy = Math.max(y, p.y);
    var ex = Math.min(x + f.s, p.x + of2.s), ey = Math.min(y + f.h, p.y + of2.h);
    var ov = Math.max(0, ex - ox) * Math.max(0, ey - oy);
    if (ov > best) { best = ov; occ = oid; }
  });
  var old = { x: pos[id].x, y: pos[id].y };
  var moved = old.x !== x || old.y !== y;
  pos[id] = { x: x, y: y };
  if (occ && best > 0) {
    var occFoot = footOf(occ);
    pos[occ] = {
      x: Math.max(1, Math.min(old.x, Math.max(1, cols - occFoot.s + 1))),
      y: Math.max(1, old.y)
    };
  }
  resolveOverlaps(pos, cols); // v1.0.4：交换目标如果比原位大/小，可能压到别人，统一消解
  setPos(pos);
  if (moved) { flashMoved(id); if (occ) flashMoved(occ); }
}

// 指针位置 → 网格坐标（1 基）。
// v1.0.4：允许拖到面板最后一行**下方**的空白区（面板会自动长高），横向略有容差；
// 纵向最远只到「已用最大行 + 3」，防止一下甩到几十行外的空旷区。
function cellFromPoint(x, y) {
  var board = document.getElementById('board');
  if (!board) return null;
  var r = board.getBoundingClientRect();
  if (x < r.left - 24 || x > r.right + 24 || y < r.top - 40) return null;
  var cs = window.getComputedStyle(board);
  var padL = parseFloat(cs.paddingLeft) || 0, padT = parseFloat(cs.paddingTop) || 0;
  var gapX = parseFloat(cs.columnGap) || 8, gapY = parseFloat(cs.rowGap) || 10;
  var cols = currentCols();
  var innerW = Math.max(100, r.width - padL - (parseFloat(cs.paddingRight) || 0));
  var colW = (innerW - (cols - 1) * gapX) / cols;
  var rowH = parseFloat(cs.gridAutoRows) || 96;
  var col = Math.floor((x - r.left - padL) / (colW + gapX)) + 1;
  var row = Math.floor((y - r.top - padT) / (rowH + gapY)) + 1;
  if (col < 1) col = 1; if (col > cols) col = cols;
  if (row < 1) row = 1;
  // 已用最大行（当前 DOM 显式定位的最大 grid-row 起点 + 跨度）
  var maxRow = 1;
  Array.prototype.forEach.call(board.querySelectorAll('.board-item'), function (el) {
    if (el.classList.contains('dragging')) return;
    var gy = parseInt((el.style.gridRow || '').split('/')[0], 10) || 0;
    if (gy > 0) {
      var gh = parseInt(el.dataset.rowspan, 10) || 1;
      maxRow = Math.max(maxRow, gy + gh - 1);
    }
  });
  if (row > maxRow + 3) row = maxRow + 3;
  return { x: col, y: row };
}

function refreshBoard() {
  renderBoard();
  applyMobileLimit();
  renderWeather();
  renderCalendar();
  initCarousels();
  bindWidgetSearches(); // v1.0.3：搜索小组件实例绑定（重绘后重新挂事件）
  bindTodoWidgets(); // v1.0.12：待办勾选交互
  swInitAll();       // v1.0.10：秒表/计时器显示初始化
  syncTopClock();
  tickClock();       // v1.0.7：重绘后立即校准时钟文本（渲染时已带当前时间，这里兜底）
  fitClockWidgets(); // v1.0.5：时钟字号自动撑满
  scheduleFitClock(); // v1.0.5：布局/字体稳定后延迟补算，防止首帧溢出
  _clockFittedLen = 0;
}

// 只重排分组（窗口尺寸变化时用，避免整块重绘天气/日历）
function relayoutGroups() {
  var board = document.getElementById('board');
  if (!board || !PAGE) return;
  var m = boardMetrics();
  (PAGE.groups || []).forEach(function (g) {
    var el = board.querySelector('.board-item.group[data-id="g:' + g.id + '"]');
    if (!el) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = groupHTML(g, m);
    var fresh = tmp.firstChild;
    if (fresh) el.parentNode.replaceChild(fresh, el);
  });
  applyOrderToDOM(getOrder());
  applyWidgetSpans();
}

function renderBoard() {
  var board = document.getElementById('board');
  var m = boardMetrics();
  var html = '';
  (PAGE.groups || []).forEach(function (g) { html += groupHTML(g, m); });
  (PAGE.widgets || []).forEach(function (w) { html += widgetHTML(w); });
  (PAGE.tabs || []).forEach(function (t) { if (!t.group) html += tabHTML(t, 't:' + t.id); });
  board.innerHTML = html;
  applyOrderToDOM(getOrder());
  applyWidgetSpans();
  applyPosToDOM();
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

// ---------- 拖动排序（仅编辑模式） + 大小调整 ----------
// v0.9：拖动重做 —— 跟手幽灵 + 落位回弹；分组内图标也能拖出 / 拖进别的分组
var _drag = null, _lpTimer = null, _suppressClick = false;
var _resize = null;
function itemFrom(node) { return node && node.closest ? node.closest('.board-item') : null; }
function clearDropMarks() {
  Array.prototype.forEach.call(
    document.querySelectorAll('.board-item.drop-before,.board-item.drop-after,.board-item.drop-overlap,.board-item.drop-into,.board-item.drop-hot,.board-item.drop-swap,.g-app.member-hot,.go-app.g-sort-before,.go-app.g-sort-after'),
    function (el) {
      el.classList.remove('drop-before', 'drop-after', 'drop-overlap', 'drop-into', 'drop-hot', 'drop-swap', 'member-hot', 'g-sort-before', 'g-sort-after');
    });
  var dc = document.querySelector('.board .drop-cell');
  if (dc) dc.parentNode.removeChild(dc);
}
// 自由摆放的落点预览（虚线框，占住目标格）
function dropCellEl() {
  var board = document.getElementById('board');
  var el = board.querySelector('.drop-cell');
  if (!el) {
    el = document.createElement('div');
    el.className = 'drop-cell';
    board.appendChild(el);
  }
  return el;
}
// 生成跟手的「幽灵」元素（复制真实外观，脱离布局流）
function makeGhost(src) {
  var r = src.getBoundingClientRect();
  var isApp = src.classList.contains('g-app');
  var wrap = document.createElement('div');
  wrap.className = 'drag-ghost' + (src.classList.contains('tab') ? ' tab-ghost' : '');
  var w = Math.max(44, r.width), h = Math.max(44, r.height);
  wrap.style.width = w + 'px';
  wrap.style.height = h + 'px';
  var inner = src.cloneNode(true);
  inner.classList.remove('dragging', 'member-dragging');
  var ctrl = inner.querySelector('.widget-resize');
  if (ctrl) ctrl.remove();
  inner.style.width = '100%';
  inner.style.height = '100%';
  inner.style.margin = '0';
  if (isApp) { inner.style.background = 'none'; inner.style.padding = '0'; }
  wrap.appendChild(inner);
  document.body.appendChild(wrap);
  return { el: wrap, w: w, h: h };
}
function moveGhost(g, x, y) {
  if (!g) return;
  g.el.style.transform = 'translate3d(' + (x - g.w / 2) + 'px,' + (y - g.h / 2) + 'px,0) rotate(1.6deg) scale(1.03)';
}
function dropGhost(g) {
  if (!g) return;
  var el = g.el;
  el.style.transition = 'transform .16s ease, opacity .16s ease';
  el.style.opacity = '0';
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 180);
}
// 指针最近的可落位顶层元素（拖动到空白处也能排到末尾）
function nearestItem(x, y) {
  var board = document.getElementById('board');
  if (!board) return null;
  var best = null, bestD = Infinity;
  Array.prototype.forEach.call(board.children, function (el) {
    if (!el.classList.contains('board-item')) return; // 跳过 drop-cell 等辅助元素
    if (el.classList.contains('dragging') || el.style.display === 'none') return;
    var r = el.getBoundingClientRect();
    if (!r.width) return;
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var d = Math.hypot(x - cx, y - cy);
    if (d < bestD) { bestD = d; best = el; }
  });
  return best;
}
function toast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
}

// ---------- v1.0：自定义右键菜单 ----------
var CTX_ICONS = {
  open: '<path d="M14 4h6v6"/><path d="M20 4l-8 8"/><path d="M18 13v6a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 19V8.4A1.6 1.6 0 0 1 5.6 6.8H11"/>',
  tab: '<rect x="3.5" y="5" width="17" height="14" rx="2.6"/><path d="M3.5 9.4h17"/><path d="M8.4 5v4.4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.4"/><path d="M15 9V6.4A2.4 2.4 0 0 0 12.6 4H6.4A2.4 2.4 0 0 0 4 6.4v6.2A2.4 2.4 0 0 0 6.4 15H9"/>',
  edit: '<path d="M4.5 19.5h4l10-10-4-4-10 10v4z"/><path d="M14.5 5.5l4 4"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  widget: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 14h7v6"/><path d="M14 4v6h7"/>',
  console: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><path d="M7 13.5h4.5"/>',
  size: '<path d="M4 9.5V4h5.5"/><path d="M20 14.5V20h-5.5"/><path d="M4 4l6.5 6.5"/><path d="M20 20l-6.5-6.5"/>',
  openall: '<path d="M8 8V6.2A2.2 2.2 0 0 1 10.2 4h7.6A2.2 2.2 0 0 1 20 6.2v7.6A2.2 2.2 0 0 1 17.8 16H16"/><rect x="4" y="8" width="12" height="12" rx="2.2"/>',
  group: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2.2"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="2.2"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="2.2"/><rect x="13" y="13" width="7.5" height="7.5" rx="2.2"/>',
  style: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor" stroke="none"/>'
};
var _ctxEl = null, _ctxItems = [], _ctxPos = null;

function ctxNode() {
  if (_ctxEl && _ctxEl.parentNode) return _ctxEl;
  _ctxEl = document.createElement('div');
  _ctxEl.className = 'ctx-menu';
  _ctxEl.setAttribute('role', 'menu');
  document.body.appendChild(_ctxEl);
  return _ctxEl;
}
function closeCtx() {
  if (_ctxEl) _ctxEl.classList.remove('show');
  _ctxItems = [];
  closeCtxPreview(); // v1.0.12：添加组件菜单的悬停预览一并收掉
}
function openCtx(x, y, items) {
  if (!items || !items.length) return;
  _ctxPos = { x: x, y: y }; // v1.0.5：记住位置，二级菜单（如「添加小组件」类型选择）在原位弹出
  var m = ctxNode();
  _ctxItems = items;
  m.innerHTML = items.map(function (it, i) {
    if (it.sep) return '<div class="ctx-sep"></div>';
    return '<button class="ctx-item' + (it.danger ? ' danger' : '') + '" type="button" role="menuitem" data-i="' + i + '"' +
      (it.disabled ? ' disabled' : '') + '>' +
      (it.icon ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + it.icon + '</svg>' : '') +
      '<span>' + esc(it.label) + '</span>' +
      (it.hint ? '<span class="k">' + esc(it.hint) + '</span>' : '') + '</button>';
  }).join('');
  m.style.left = '0px'; m.style.top = '0px';
  m.classList.add('show');
  var w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, window.innerHeight - h - 8)) + 'px';
  Array.prototype.forEach.call(m.querySelectorAll('.ctx-item[data-i]'), function (b) {
    b.onclick = function (ev) {
      ev.stopPropagation();
      var it = items[parseInt(b.getAttribute('data-i'), 10)];
      closeCtx();
      if (it && typeof it.act === 'function') { try { it.act(); } catch (e) {} }
    };
  });
}
function copyText(txt) {
  var s = String(txt || '');
  var ok = function () { toast('链接已复制'); };
  var bad = function () { toast('复制失败，请手动选中链接'); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(s).then(ok).catch(function () { legacyCopy(s) ? ok() : bad(); });
  } else {
    legacyCopy(s) ? ok() : bad();
  }
}
function legacyCopy(s) {
  try {
    var ta = document.createElement('textarea');
    ta.value = s;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) { return false; }
}
// 后台打开：先开空页再把原窗口抢回焦点（多数浏览器不会切走当前页）
function openBackground(url) {
  if (!url) return;
  try {
    var w = window.open('about:blank', '_blank');
    if (w && w.location) {
      w.opener = null;
      w.location.replace(url);
      try { window.focus(); } catch (e) {}
      return;
    }
  } catch (e) {}
  window.open(url, '_blank', 'noopener');
}
function gotoConsole(page) {
  location.href = '/admin' + (page ? ('#' + page) : '');
}

function tabMenuItems(t) {
  var link = netTabUrl(t);
  var items = [
    { label: '直接打开', icon: CTX_ICONS.open, act: function () { location.href = link; } },
    { label: '在新标签页后台打开', icon: CTX_ICONS.tab, act: function () { openBackground(link); } },
    { label: '复制链接', icon: CTX_ICONS.copy, act: function () { copyText(link); } }
  ];
  if (CAN_EDIT && permEdit()) {
    items.push({ sep: true });
    items.push({
      label: '编辑图标…', icon: CTX_ICONS.edit,
      act: function () { openIconEditor(t.id, t.group || ''); }
    });
    // v1.0.5：编辑模式下右键直接删除
    if (EDIT_MODE) {
      items.push({ label: '删除图标…', danger: true, act: function () { deleteTabDirect(t.id); } });
    }
  }
  return items;
}
// v1.0.5：右键直接删除图标（编辑模式）
function deleteTabDirect(id) {
  var t = findTab(id);
  if (!t) return;
  if (!confirm('删除图标「' + (t.name || '') + '」？它会被移出当前分页面。')) return;
  fetch('/api/tabs', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({ pageId: PAGE.id, action: 'delete', tab: { id: id } }))
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) { toast((j && j.error) || '删除失败'); return; }
    applyTabResult(j);
    toast('已删除');
  }).catch(function () { toast('删除失败（网络错误）'); });
}
// v1.0.5：右键直接删除小组件（编辑模式）
function deleteWidgetDirect(wid) {
  var w = findWidget(wid);
  if (!w) return;
  if (!confirm('删除小组件「' + (w.name || WIDGET_NAMES[w.type] || w.type) + '」？')) return;
  var list = (PAGE.widgets || []).filter(function (o) { return o.id !== wid; });
  saveWidgets(list).then(function (j) {
    if (j && j.ok) {
      PAGE.widgets = j.widgets || list;
      refreshBoard();
      toast('小组件已删除');
    } else toast('删除失败（请重新登录）');
  }).catch(function () { toast('删除失败（网络错误）'); });
}
// v1.0.7：只有「编辑模式」（或访客可调整）才能缩放 —— 非编辑模式下把手不可见也不可拖
function canResizeNow() { return (permEdit() && EDIT_MODE) || GUEST_EDIT; }
// v1.0.7：手机端是否允许编辑布局（控制台「允许手机端单独编辑手机端页面」开关；访客可调整不受限）
function canMobileEdit() { return GUEST_EDIT || !!(CONFIG && CONFIG.site && CONFIG.site.allowMobileEdit); }
function widgetMenuItems(w) {
  // v1.0.5：登录即可右键编辑单个组件，不再要求先进编辑模式；去掉「无法编辑」的底部弹窗
  var items = [];
  if (CAN_EDIT && permEdit()) {
    items.push({ label: '编辑此组件…', icon: CTX_ICONS.edit, act: function () { openWidgetEditor(w.id); } });
    items.push({
      label: EDIT_MODE ? '退出编辑模式（拖动 / 调整大小）' : '进入编辑模式（拖动 / 调整大小）',
      icon: CTX_ICONS.size, act: function () { toggleEdit(); }
    });
    // v1.0.5：编辑模式下右键直接删除组件
    if (EDIT_MODE) {
      items.push({ label: '删除此组件…', danger: true, act: function () { deleteWidgetDirect(w.id); } });
    }
  }
  items.push({ label: '去控制台改全局样式', icon: CTX_ICONS.console, act: function () { gotoConsole('widgets'); } });
  return items;
}
// v1.0.5：首页内联添加小组件（控制台「小组件实例」模块已删除）
// v1.0.12：新组件落在右键点击的位置（按指针算网格格心），不再自动排到队尾乱跳
function ctxCellFor(span, rowSpan) {
  if (!_ctxPos) return null;
  var cell = cellFromPoint(_ctxPos.x, _ctxPos.y);
  if (!cell) return null;
  var cols = currentCols();
  var x = cell.x - Math.floor(((span || 1) - 1) / 2);
  var y = cell.y - Math.floor(((rowSpan || 1) - 1) / 2);
  x = Math.max(1, Math.min(x, Math.max(1, cols - (span || 1) + 1)));
  y = Math.max(1, y);
  return { x: x, y: y };
}
function placeNewAtCtx(id, span, rowSpan) {
  var pc = ctxCellFor(span, rowSpan);
  if (!pc) return;
  try {
    var pos = getPos();
    pos[id] = pc;
    setPos(pos, true); // 只写本机 + layout，随下一次保存一起落库
  } catch (e) {}
}
function addWidgetInline(type) {
  if (!CAN_EDIT || !USER_PERMS.edit) { toast('当前账号没有编辑权限'); return; }
  var seq = 1, ids = (PAGE.widgets || []).map(function (w) { return w.id; });
  while (ids.indexOf('w' + seq) > -1) seq++;
  var d = { clock: { span: 6, rowSpan: 2 }, search: { span: 10, rowSpan: 1 }, weather: { span: 4, rowSpan: 3 },
    calendar: { span: 4, rowSpan: 4 }, image: { span: 4, rowSpan: 2 },
    countdown: { span: 3, rowSpan: 2 }, clockAnalog: { span: 2, rowSpan: 2 }, clockDigital: { span: 6, rowSpan: 2 },
    stopwatch: { span: 3, rowSpan: 2 }, timer: { span: 3, rowSpan: 2 },
    todo: { span: 4, rowSpan: 3 }, anniv: { span: 3, rowSpan: 2 }, notice: { span: 5, rowSpan: 3 }, quote: { span: 5, rowSpan: 2 } }[type] || { span: 4, rowSpan: 2 };
  var nw = { id: 'w' + seq, type: type, span: d.span, rowSpan: d.rowSpan, name: '',
    image: '', link: '', images: [], scroll: false, scrollInterval: 4,
    title: '', target: '', text: '', author: '', todos: [], style: {} };
  var list = (PAGE.widgets || []).concat([nw]);
  saveWidgets(list).then(function (j) {
    if (j && j.ok) {
      PAGE.widgets = j.widgets || list;
      placeNewAtCtx('w:' + nw.id, nw.span, nw.rowSpan);
      refreshBoard();
      toast('已添加' + (WIDGET_NAMES[type] || '') + '组件，右键它可编辑');
    } else toast('添加失败（请重新登录）');
  }).catch(function () { toast('添加失败（网络错误）'); });
}
// v1.0.12：各类型添加后的默认尺寸（预览缩略图也用它）
var ADD_WIDGET_SIZES = { clock: { span: 6, rowSpan: 2 }, search: { span: 10, rowSpan: 1 }, weather: { span: 4, rowSpan: 3 },
  calendar: { span: 4, rowSpan: 4 }, image: { span: 4, rowSpan: 2 },
  countdown: { span: 3, rowSpan: 2 }, clockAnalog: { span: 2, rowSpan: 2 }, clockDigital: { span: 6, rowSpan: 2 },
  stopwatch: { span: 3, rowSpan: 2 }, timer: { span: 3, rowSpan: 2 },
  todo: { span: 4, rowSpan: 3 }, anniv: { span: 3, rowSpan: 2 }, notice: { span: 5, rowSpan: 3 }, quote: { span: 5, rowSpan: 2 } };
// v1.0.12：悬停「添加小组件」菜单项时，右侧浮出该组件的实时缩略预览
var _ctxPrev = null;
function closeCtxPreview() {
  if (_ctxPrev) { _ctxPrev.parentNode.removeChild(_ctxPrev); _ctxPrev = null; }
}
function openCtxPreview(type, itemBtn) {
  closeCtxPreview();
  var d = ADD_WIDGET_SIZES[type] || { span: 4, rowSpan: 2 };
  var mock = { id: 'preview', type: type, span: d.span, rowSpan: d.rowSpan, name: '',
    image: '', link: '', images: [], scroll: false, scrollInterval: 4,
    title: '示例标题', target: '', text: '第一条示例内容\n第二条示例内容', author: '佚名',
    todos: [{ text: '示例待办一', done: false }, { text: '示例待办二', done: true }], style: {} };
  var pv = document.createElement('div');
  pv.className = 'ctx-preview';
  pv.innerHTML = '<div class="cp-tag">' + esc(WIDGET_NAMES[type] || type) + ' · ' + d.span + '×' + d.rowSpan + ' 格</div>' +
    '<div class="cp-stage">' + widgetHTML(mock) + '</div>';
  document.body.appendChild(pv);
  var r = itemBtn.getBoundingClientRect();
  var pw = pv.offsetWidth, ph = pv.offsetHeight;
  var left = r.right + 10;
  if (left + pw > window.innerWidth - 8) left = Math.max(8, r.left - pw - 10);
  var top = Math.max(8, Math.min(r.top - 8, window.innerHeight - ph - 8));
  pv.style.left = left + 'px';
  pv.style.top = top + 'px';
  requestAnimationFrame(function () { pv.classList.add('show'); });
  _ctxPrev = pv;
  Array.prototype.forEach.call(pv.querySelectorAll('.board-item'), function (el) { el.style.position = 'absolute'; });
}
function openAddWidgetMenu() {
  var p = _ctxPos || { x: window.innerWidth / 2 - 80, y: window.innerHeight / 2 - 60 };
  var items = ['clock', 'clockAnalog', 'clockDigital', 'search', 'weather', 'calendar', 'image',
    'countdown', 'todo', 'anniv', 'notice', 'quote', 'stopwatch', 'timer'].map(function (t) {
    return { label: WIDGET_NAMES[t] || t, icon: CTX_ICONS.widget, act: function () { addWidgetInline(t); } };
  });
  openCtx(p.x, p.y, items);
  // v1.0.12：hover 预览（仅精确指针设备；触摸端直接点添加）
  closeCtxPreview();
  var m = ctxNode();
  Array.prototype.forEach.call(m.querySelectorAll('.ctx-item[data-i]'), function (b) {
    var it = items[parseInt(b.getAttribute('data-i'), 10)];
    if (!it || !it.label || !WIDGET_NAMES) return;
    var type = null;
    Object.keys(WIDGET_NAMES).forEach(function (k) { if (WIDGET_NAMES[k] === it.label) type = k; });
    if (!type) return;
    b.addEventListener('mouseenter', function () { openCtxPreview(type, b); });
    b.addEventListener('mouseleave', function () { closeCtxPreview(); });
  });
  // 菜单关闭时收掉预览（closeCtx 不感知预览，这里挂一次性监听兜底）
  var obs = new MutationObserver(function () {
    if (!m.classList.contains('show')) { closeCtxPreview(); obs.disconnect(); }
  });
  obs.observe(m, { attributes: true, attributeFilter: ['class'] });
}
function groupMenuItems(g) {
  var items = [
    { label: '打开分组', icon: CTX_ICONS.group, act: function () { openGroupView(g.id); } },
    { label: '一键打开全部', icon: CTX_ICONS.openall, act: function () { openAllInGroup(g.id); } }
  ];
  if (CAN_EDIT) {
    items.push({ sep: true });
    if (permEdit()) {
      // v1.0.7：修复右键重命名失效（原来调 renameGroup 少传名称参数）
      items.push({ label: '重命名分组…', icon: CTX_ICONS.edit, act: function () {
        var v = window.prompt('分组名称', g.name || '');
        if (v !== null && String(v).trim() && String(v).trim() !== g.name) renameGroup(g.id, String(v).trim());
      } });
      // v1.0.7：分组样式弹窗（背景 / 外框 / 毛玻璃 / 圆角 / 阴影 / 特效 / 名称开关）
      items.push({ label: '编辑分组样式…', icon: CTX_ICONS.style || CTX_ICONS.edit, act: function () { openGroupStyleEditor(g.id); } });
    }
  }
  return items;
}
function blankMenuItems() {
  var items = [];
  if (CAN_EDIT) {
    if (permEdit()) {
      items.push({ label: '添加图标', icon: CTX_ICONS.plus, act: function () { openIconEditor(null, ''); } });
      items.push({ label: '添加小组件', icon: CTX_ICONS.widget, act: function () { openAddWidgetMenu(); } });
      items.push({ sep: true });
      items.push({
        label: EDIT_MODE ? '退出编辑模式' : '进入编辑模式', icon: CTX_ICONS.edit,
        act: function () { toggleEdit(); }
      });
    }
    items.push({ label: '打开控制台', icon: CTX_ICONS.console, act: function () { location.href = '/admin'; } });
  } else {
    items.push({ label: '添加图标（需登录）', icon: CTX_ICONS.plus, act: function () { location.href = '/login?next=%2Fadmin'; } });
    if (GUEST_EDIT) items.push({ label: '恢复默认布局', icon: CTX_ICONS.openall, act: function () {
      try { localStorage.removeItem(orderKey()); localStorage.removeItem(wSizeKey());
        localStorage.removeItem(posKey()); localStorage.removeItem(posKey() + ':m'); } catch (e) {}
      PAGE = pickPage(CONFIG); applyLocalSizes(); refreshBoard(); toast('已恢复默认布局');
    } });
    items.push({ sep: true });
    items.push({ label: '登录控制台', icon: CTX_ICONS.console, act: function () { location.href = '/login?next=%2Fadmin'; } });
  }
  return items;
}

function adminHeaders() {
  var token = sessionStorage.getItem('onlytab_admin_token') ||
              localStorage.getItem('onlytab_admin_token') || '';
  var headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-admin-token'] = token;
  return headers;
}

// ---------- v1.0.10：首页编辑作用域（mine 我的页 / guest 访客公开页） ----------
// 访客公开页仅管理员可编辑；切换作用域时 CONFIG.pages 指向对应容器，保存请求带 scope 字段
var HOME_SCOPE = 'mine';
var MINE_PAGES = null;   // 我的页容器（boot 时备份）
var GUEST_PAGES = [];    // 访客公开页容器（仅管理员 config 视图里有 guest.pages）
function scopeField(obj) {
  var o = obj || {};
  if (HOME_SCOPE === 'guest') o.scope = 'guest';
  return o;
}
function scopePagesNow() { return HOME_SCOPE === 'guest' ? GUEST_PAGES : (MINE_PAGES || CONFIG.pages); }
function setHomeScope(scope) {
  scope = scope === 'guest' ? 'guest' : 'mine';
  if (scope === HOME_SCOPE) return;
  if (scope === 'guest' && !(GUEST_PAGES && GUEST_PAGES.length)) { toast('访客公开页为空，可先在首页菜单里把我的页复制过去'); return; }
  HOME_SCOPE = scope;
  CONFIG.pages = scopePagesNow();
  PAGE = CONFIG.pages[0] || PAGE;
  try { localStorage.setItem(PAGE_KEY, PAGE.id); } catch (e) {}
  renderPageRail(); refreshBoard(); applyPosToDOM();
  updateEditScopeBanner();
  toast(scope === 'guest' ? '正在编辑访客公开页（改动全站可见）' : '正在编辑我的页');
}

function setOrder(order) {
  var ids = validIds();
  var clean = order.filter(function (x) { return ids.indexOf(x) > -1; });
  ids.forEach(function (x) { if (clean.indexOf(x) < 0) clean.push(x); });
  try { localStorage.setItem(orderKey(), JSON.stringify(clean)); } catch (e) {}
  applyOrderToDOM(clean);
  // v1.0：未登录访客只改本机缓存（清浏览器缓存即还原），不发请求、不弹提示
  if (!CAN_EDIT) return;
  fetch('/api/order', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({ pageId: PAGE.id, order: clean }))
  })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j.ok) { localStorage.removeItem(orderKey()); PAGE.layout.order = clean; }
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
  var auto = !(PAGE.layout && PAGE.layout.autoCompact === false);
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
  var groups = (PAGE.groups || []).map(function (g) {
    // v1.0.7：分组样式随分组一起保存
    return { id: g.id, name: g.name, span: g.span, rowSpan: g.rowSpan, style: g.style || {} };
  });
  var tabs = (PAGE.tabs || []).map(function (t) { return { id: t.id, group: t.group || '' }; });
  return fetch('/api/groups', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({
      pageId: PAGE.id,
      groups: (payload && payload.groups) || groups,
      tabs: (payload && payload.tabs) || tabs,
      order: (payload && payload.order) || getOrder()
    }))
  }).then(function (r) { return r.json(); });
}

function afterGroupsChanged(j) {
  if (!j || !j.ok) { toast('分组未保存（请重新登录）'); return; }
  PAGE.groups = j.groups;
  PAGE.layout.order = j.order;
  clearGroupOrders(); // 成员归属变了，本机临时顺序作废
  refreshBoard();
  toast('分组已保存');
}

// 把若干标签并成一个新分组（拖动重叠时触发）
function createGroupWith(tabIds, insertAfterId) {
  var used = (PAGE.groups || []).map(function (g) { return g.id; });
  var seq = 1; while (used.indexOf('g' + seq) > -1) seq++;
  var gid = 'g' + seq;
  var before = getOrder();
  var pos = insertAfterId ? before.indexOf(insertAfterId) : -1;
  // v1.0.7：先记下合并图标的坐标（分组后再取会被 getPos 当成无效 id 丢掉）
  var anchor = null;
  try {
    var pa = getPos();
    anchor = pa['t:' + tabIds[0]] || pa['t:' + tabIds[1]] || null;
  } catch (e) {}
  PAGE.groups = (PAGE.groups || []).concat([{ id: gid, name: '新建分组', span: 3, rowSpan: 2, style: {} }]);
  PAGE.tabs.forEach(function (t) { if (tabIds.indexOf(t.id) > -1) t.group = gid; });
  var order = before.filter(function (x) { return tabIds.indexOf(x.replace(/^t:/, '')) < 0 && x !== 'g:' + gid; });
  if (pos < 0) order.push('g:' + gid);
  else order.splice(Math.min(pos, order.length), 0, 'g:' + gid);
  // v1.0.7：新分组直接生成在合并图标原位置（不再跳到别处）
  try {
    if (anchor) {
      var p1 = getPos();
      var cs1 = currentCols();
      var gs1 = Math.min(3, cs1);
      p1['g:' + gid] = {
        x: Math.max(1, Math.min(anchor.x, Math.max(1, cs1 - gs1 + 1))),
        y: Math.max(1, anchor.y)
      };
      setPos(p1, true);
    }
  } catch (e) {}
  saveGroups({ order: order }).then(afterGroupsChanged).catch(function () { toast('分组未保存（网络错误）'); });
}

// 把标签拖进已有分组
function joinGroup(tabId, gid) {
  PAGE.tabs.forEach(function (t) { if (t.id === tabId) t.group = gid; });
  var order = getOrder().filter(function (x) { return x !== 't:' + tabId; });
  saveGroups({ order: order }).then(afterGroupsChanged).catch(function () { toast('分组未保存（网络错误）'); });
}

// v0.9：分组内的图标拖到外层（或拖到另一个分组）
function findTab(tabId) {
  return (PAGE.tabs || []).filter(function (t) { return t.id === tabId; })[0] || null;
}
function moveMemberToTop(tabId, targetId, after, cell) {
  var tab = findTab(tabId);
  if (!tab) return;
  tab.group = '';
  var order = getOrder().filter(function (x) { return x !== 't:' + tabId; });
  var pos = targetId ? order.indexOf(targetId) : -1;
  if (pos < 0) order.push('t:' + tabId);
  else order.splice(after ? pos + 1 : pos, 0, 't:' + tabId);
  // v1.0.11：从分组拖到网格时按指针落点写坐标；占用者让位，避免刷新后被自动流甩到别处
  if (cell) {
    try {
      var cols = currentCols();
      var id = 't:' + tabId;
      var p = getPos();
      var x = Math.max(1, Math.min(cell.x, cols)), y = Math.max(1, cell.y);
      var hit = null;
      Object.keys(p).forEach(function (oid) {
        if (oid === id) return;
        var o = p[oid];
        if (x < o.x + 1 && o.x < x + 1 && y < o.y + 1 && o.y < y + 1) hit = oid;
      });
      if (hit) {
        var hf = footOf(hit);
        var placed = false;
        for (var ty = y + 1; ty <= y + 40 && !placed; ty++) {
          for (var tx = 1; tx + hf.s - 1 <= cols; tx++) {
            var free = true;
            Object.keys(p).forEach(function (oid) {
              if (oid === hit || oid === id) return;
              var o = p[oid], of = footOf(oid);
              if (tx < o.x + of.s && o.x < tx + hf.s && ty < o.y + of.h && o.y < ty + hf.h) free = false;
            });
            if (free) { p[hit] = { x: tx, y: ty }; placed = true; break; }
          }
        }
        if (!placed) p[hit] = { x: 1, y: y + 1 };
      }
      p[id] = { x: x, y: y };
      setPos(p, true);
    } catch (e) {}
  }
  saveGroups({ order: order }).then(function (j) {
    afterGroupsChanged(j);
    if (j && j.ok) flashMoved('t:' + tabId);
  }).catch(function () { toast('未保存（网络错误）'); });
}
function moveMemberToGroup(tabId, gid) {
  var tab = findTab(tabId);
  if (!tab || tab.group === gid) return;
  tab.group = gid;
  saveGroups({}).then(function (j) {
    afterGroupsChanged(j);
    if (j && j.ok) flashMoved('g:' + gid);
  }).catch(function () { toast('未保存（网络错误）'); });
}
// 落位后的回弹动画
function flashMoved(id) {
  setTimeout(function () {
    var el = document.querySelector('.board-item[data-id="' + id + '"]');
    if (!el) return;
    el.classList.add('just-moved');
    setTimeout(function () { el.classList.remove('just-moved'); }, 420);
  }, 30);
}

// 双击改名
function renameGroup(gid, name) {
  PAGE.groups.forEach(function (g) { if (g.id === gid) g.name = name; });
  saveGroups().then(afterGroupsChanged).catch(function () { toast('改名未保存'); });
}
// v0.6：分组全屏展示（一键打开全部只在这里）
function openAllInGroup(gid) {
  var mem = groupMembers(gid).filter(function (t) { return /^https?:/i.test(netTabUrl(t)); });
  if (!mem.length) { toast('分组里没有可打开的链接'); return; }
  mem.forEach(function (t, i) {
    setTimeout(function () { window.open(netTabUrl(t), '_blank', 'noopener'); }, i * 240);
  });
  toast('正在打开 ' + mem.length + ' 个页面');
}

var _goGid = '';
var _goExitTimer = 0;   // v1.0.11：从分组大框拖出后的 1 秒回主页计时
var _goDidExit = false; // 本次拖动是否已切回主页
function openGroupView(gid) {
  var g = (PAGE.groups || []).filter(function (x) { return x.id === gid; })[0];
  if (!g) return;
  var mem = groupMembers(gid);
  _goGid = gid;
  // v0.9：分组名在页面上方正中间放大显示
  document.getElementById('goName').innerHTML = esc(g.name) +
    '<span class="go-count">' + mem.length + ' 个</span>';
  document.getElementById('goGrid').innerHTML = mem.map(function (t) {
    var realUrl = netTabUrl(t);
    return '<a class="go-app" data-gapp="' + esc(t.id) + '" data-ingroup="' + esc(gid) + '" href="' + esc(realUrl) +
      '" target="_blank" rel="noopener noreferrer" title="' +
      esc(t.name + (realUrl && realUrl !== '#' ? '  •  ' + realUrl : '')) + '">' +
      '<span class="go-ico"' + tabIconStyle(t) + '>' + iconHTML(t.icon, t.name) + '</span>' +
      '<span class="go-name">' + esc(t.name || '') + '</span></a>';
  }).join('');
  // v1.0.11 覆盖3：这里只给「期望列数」用于算面板宽度；真正的列数由 CSS auto-fit
  // 按面板实际宽度决定 —— 桌面/手机同一套逻辑，窄屏自动减列换行，不再横向溢出。
  var goCols = mem.length <= 6 ? mem.length : (mem.length <= 12 ? Math.ceil(mem.length / 2) : (mem.length <= 24 ? Math.ceil(mem.length / 3) : 8));
  document.getElementById('groupOverlay').style.setProperty('--go-cols', String(Math.max(1, Math.min(8, goCols))));
  var ov = document.getElementById('groupOverlay');
  ov.classList.add('show');
  ov.setAttribute('aria-hidden', 'false');
  document.body.classList.add('go-open');
}
function closeGroupView() {
  var ov = document.getElementById('groupOverlay');
  if (!ov) return;
  clearTimeout(_goExitTimer); _goExitTimer = 0;
  ov.classList.remove('show');
  ov.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('go-open');
  _goGid = '';
}
function initGroupOverlay() {
  var ov = document.getElementById('groupOverlay');
  if (!ov) return;
  var close = document.getElementById('goClose');
  var openAll = document.getElementById('goOpenAll');
  var title = document.getElementById('goName');
  if (close) close.onclick = closeGroupView;
  if (openAll) openAll.onclick = function () { if (_goGid) openAllInGroup(_goGid); };
  ov.addEventListener('click', function (e) {
    if (e.target === ov) closeGroupView();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ov.classList.contains('show')) closeGroupView();
  });

  // v0.10：编辑模式下分组内的图标也能编辑（单击弹层里改名 / 换图标 / 删除）
  var grid = document.getElementById('goGrid');
  grid.addEventListener('click', function (e) {
    // v1.0.11：浮层里刚拖完图标，吞掉这一次 click，防止误打开编辑弹层
    if (_suppressClick) { e.preventDefault(); e.stopPropagation(); _suppressClick = false; return; }
    if (!EDIT_MODE) return;
    var app = e.target.closest('.go-app');
    if (!app) return;
    e.preventDefault(); e.stopPropagation();
    openIconEditor(app.dataset.gapp, _goGid);
  }, true);

  // v1.0.11：浮层内拖动——拖出面板回到主页后，图标按落点继续摆放到网格
  grid.addEventListener('pointerdown', function (e) {
    if (!window.onlytabStartDrag) return;
    if (!EDIT_MODE && !GUEST_EDIT) return;
    if (isMobileNow() && !canMobileEdit()) return;
    if (e.button !== undefined && e.button !== 0) return;
    var app = e.target.closest('.go-app');
    if (!app || !app.dataset.gapp) return;
    window.onlytabStartDrag(e, 'member', app, {
      tabId: app.dataset.gapp, gid: app.dataset.ingroup || _goGid,
      fromOverlay: true
    });
  });
  grid.addEventListener('dragstart', function (e) { e.preventDefault(); });

  // v1.0.11：浮层图标右键菜单与主页一致（打开 / 复制链接 / 编辑 / 删除）
  grid.addEventListener('contextmenu', function (e) {
    var app = e.target.closest('.go-app');
    if (!app || !app.dataset.gapp) return;
    e.preventDefault(); e.stopPropagation();
    closeCtx();
    var t = findTab(app.dataset.gapp);
    if (t) openCtx(e.clientX, e.clientY, tabMenuItems(t));
  });

  // v0.10：编辑模式下点大分组名直接改名
  if (title) {
    title.addEventListener('click', function (e) {
      if (!EDIT_MODE || !_goGid) return;
      e.stopPropagation();
      editGroupTitle(title, _goGid);
    });
  }
}

// 分组名就地编辑（大标题 / 框外标签共用）
function editGroupTitle(el, gid) {
  if (!el || el.getAttribute('contenteditable') === 'true') return;
  var old = (el.textContent || '').replace(/\s*\d+\s*个$/, '').trim();
  el.setAttribute('contenteditable', 'true');
  el.textContent = old;
  el.focus();
  try {
    var sel = window.getSelection(); var rg = document.createRange();
    rg.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(rg);
  } catch (err) {}
  function done(save) {
    el.removeAttribute('contenteditable');
    var v = (el.textContent || '').trim().slice(0, 40) || old;
    el.removeEventListener('blur', onBlur);
    el.removeEventListener('keydown', onKey);
    if (save && v !== old) {
      renameGroup(gid, v);
      if (_goGid === gid) setTimeout(function () { if (_goGid === gid) openGroupView(gid); }, 460);
    } else if (!save) {
      if (_goGid === gid) openGroupView(gid); else el.textContent = old;
    }
  }
  function onBlur() { done(true); }
  function onKey(ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
    if (ev.key === 'Escape') { ev.preventDefault(); done(false); }
  }
  el.addEventListener('blur', onBlur);
  el.addEventListener('keydown', onKey);
}

// 分组卡片大小（像小组件一样缩放）
function setGroupSize(gid, span, rowSpan) {
  var cols = currentCols();
  var rowMax = currentRowMax();
  span = Math.max(1, Math.min(cols, parseInt(span, 10) || 3));
  rowSpan = Math.max(1, Math.min(rowMax, parseInt(rowSpan, 10) || 2));
  var list = (PAGE.groups || []).map(function (g) {
    var o = {}; Object.keys(g).forEach(function (k) { o[k] = g[k]; });
    if (o.id === gid) { o.span = span; o.rowSpan = rowSpan; }
    return o;
  });
  PAGE.groups = list;
  refreshBoard();
  saveGroups({ groups: list }).then(function (j) {
    if (j && j.ok) { PAGE.groups = j.groups; PAGE.layout.order = j.order || PAGE.layout.order; toast('分组大小已保存'); }
    else toast('分组大小未保存（请重新登录）');
  }).catch(function () { toast('分组大小未保存（网络错误）'); });
}

// 保存小组件实例（增删改/大小）到服务端
function saveWidgets(widgets) {
  return fetch('/api/widgets', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({ pageId: PAGE.id, widgets: widgets }))
  }).then(function (r) { return r.json(); });
}

function setWidgetSize(widgetId, span, rowSpan) {
  var cols = currentCols();
  var rowMax = currentRowMax();
  span = Math.max(1, Math.min(cols, parseInt(span, 10) || 4));
  rowSpan = Math.max(1, Math.min(rowMax, parseInt(rowSpan, 10) || 2));
  var list = (PAGE.widgets || []).map(function (w) {
    var o = {}; Object.keys(w).forEach(function (k) { o[k] = w[k]; });
    if (o.id === widgetId) { o.span = span; o.rowSpan = rowSpan; }
    return o;
  });
  var el = document.querySelector('.board-item.widget[data-id="w:' + widgetId + '"]');
  if (el) { el.dataset.span = span; el.dataset.rowspan = rowSpan; }
  applyPosToDOM(); // 大小变了要按坐标重新定位（钳制列边界）
  PAGE.widgets = list;
  // v1.0：访客调整只存本机浏览器缓存
  if (!CAN_EDIT) {
    var lm = loadLocalSizes();
    lm[widgetId] = { span: span, rowSpan: rowSpan };
    saveLocalSizes(lm);
    toast('大小已保存在本机浏览器（清缓存后会还原）');
    return;
  }
  saveWidgets(list).then(function (j) {
    if (j && j.ok) { PAGE.layout.order = j.order || PAGE.layout.order; toast('大小已保存'); }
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

  // v0.9：进入拖动状态（pointerdown 只记录起点，移动超过 7px 才真正开始）
  function startDrag(e, kind, el, extra) {
    clearTimeout(_goExitTimer); _goExitTimer = 0; _goDidExit = false;
    _drag = {
      kind: kind, el: el, src: el, ghost: null,
      x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY,
      pid: e.pointerId, touch: e.pointerType === 'touch',
      active: false, armed: false, target: null, after: false, mode: ''
    };
    if (extra) { for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) _drag[k] = extra[k]; }
    if (_drag.touch) {
      _lpTimer = setTimeout(function () {
        if (_drag) { _drag.armed = true; _drag.el.classList.add('drag-ready'); }
      }, 220);
    }
  }
  // v1.0.11：分组浮层里的图标也复用同一套拖动状态机
  window.onlytabStartDrag = startDrag;

  // 拖动过程中计算落点并高亮
  function highlightDrop(x, y) {
    clearDropMarks();
    _drag.target = null; _drag.after = false; _drag.mode = ''; _drag.cell = null;
    _drag.stayInGroup = false;
    // v1.0.11：浮层内 / 浮层外分开处理。浮层外要临时放行指针命中，才能看到主页网格。
    var ovForDrag = document.getElementById('groupOverlay');
    var gridForDrag = document.getElementById('goGrid');
    var panelForDrag = gridForDrag ? gridForDrag.closest('.go-panel') : null;
    var insideGo = false;
    if (_drag.fromOverlay && panelForDrag) {
      var pr = panelForDrag.getBoundingClientRect();
      insideGo = x >= pr.left - 10 && x <= pr.right + 10 && y >= pr.top - 10 && y <= pr.bottom + 10;
    }
    // 拖出大框满 1 秒 → 自动切回主页；期间回到框内则取消
    if (_drag.fromOverlay && !_goDidExit) {
      if (insideGo) {
        clearTimeout(_goExitTimer); _goExitTimer = 0;
      } else if (!_goExitTimer) {
        _goExitTimer = setTimeout(function () {
          _goExitTimer = 0;
          if (!_drag || !_drag.fromOverlay || _goDidExit) return;
          _goDidExit = true;
          closeGroupView();
          toast('已回到主页，松手即可放下');
        }, 1000);
      }
    }
    var oldPE = null;
    if (_drag.fromOverlay && ovForDrag && (!insideGo || _goDidExit)) {
      oldPE = ovForDrag.style.pointerEvents;
      ovForDrag.style.pointerEvents = 'none';
    }
    var under = document.elementFromPoint(x, y);
    if (ovForDrag && oldPE !== null) ovForDrag.style.pointerEvents = oldPE;
    if (!under) return;
    var gpanel = under.closest('[data-gpanel]');
    var overItem = itemFrom(under);
    var overId = overItem ? (overItem.dataset.id || '') : '';

    // 1) 拖动「分组内图标」
    if (_drag.kind === 'member') {
      // 浮层大框内部：拖动即排序（松手写回分组内的图标顺序）
      if (_drag.fromOverlay && insideGo && !_goDidExit) {
        _drag.stayInGroup = true;
        var appEl = under.closest ? under.closest('.go-app') : null;
        if (appEl && appEl.dataset.gapp && appEl.dataset.gapp !== _drag.tabId) {
          var ar = appEl.getBoundingClientRect();
          _drag.mode = 'gsort';
          _drag.groupTarget = appEl.dataset.gapp;
          _drag.after = (x - ar.left) / Math.max(1, ar.width) > 0.5;
          appEl.classList.add(_drag.after ? 'g-sort-after' : 'g-sort-before');
        }
        return;
      }
      var gid = gpanel ? gpanel.dataset.gpanel : (overId.indexOf('g:') === 0 ? overId.slice(2) : '');
      if (gid) {
        if (gid === _drag.gid && !_goDidExit) return; // 还停在原分组里：不做任何提示
        var gel = document.querySelector('.board-item.group[data-id="g:' + gid + '"]');
        if (gel) gel.classList.add('drop-into');
        _drag.target = 'g:' + gid; _drag.mode = 'into';
        return;
      }
      // v1.0.11：从分组里拖到网格 —— 按指针所在格 + 中心点吸附，不再盲目追加到末尾
      var mCell = cellFromPoint(x, y);
      if (mCell) {
        var mf = { s: 1, h: 1 };
        mCell = { x: Math.max(1, Math.min(mCell.x, Math.max(1, currentCols() - mf.s + 1))), y: Math.max(1, mCell.y) };
        _drag.cell = mCell;
        var mpv = dropCellEl();
        mpv.style.gridColumn = mCell.x + ' / span ' + mf.s;
        mpv.style.gridRow = mCell.y + ' / span ' + mf.h;
        mpv.style.display = '';
      }
      return;
    }

    // 2) v1.0.3 自由摆放：顶层元素拖动 → 计算目标格，显示虚线预览（可留空格，不自动排序）
    var cell = cellFromPoint(x, y);
    if (!cell) return; // 拖出面板：不落位
    var f = footOf(_drag.id || '');
    var cols = currentCols();
    // v1.0.5：以中心点为原点 —— 幽灵跟随指针居中显示，落位也按指针所在格为组件中心格
    cell = { x: cell.x - Math.floor((f.s - 1) / 2), y: cell.y - Math.floor((f.h - 1) / 2) };
    cell = { x: Math.max(1, Math.min(cell.x, Math.max(1, cols - f.s + 1))), y: Math.max(1, cell.y) };

    // 特殊交互优先：图标叠图标建组 / 图标拖进分组（仅图标）
    if (_drag.kind === 'tab' && overItem && overItem !== _drag.el) {
      var r = overItem.getBoundingClientRect();
      var relX = (x - r.left) / Math.max(1, r.width);
      var relY = (y - r.top) / Math.max(1, r.height);
      if (overId.indexOf('t:') === 0 && relY > 0.28 && relY < 0.72 && relX > 0.1 && relX < 0.9) {
        overItem.classList.add('drop-overlap', 'drop-hot');
        _drag.target = overId; _drag.mode = 'merge';
        return;
      }
      if (overId.indexOf('g:') === 0) {
        overItem.classList.add('drop-into');
        _drag.target = overId; _drag.mode = 'into';
        return;
      }
    }

    _drag.cell = cell;
    // v1.0.4：目标格被占用时，给占用者一个「交换」高亮，落点更明确（松手两件互换）
    var pos = getPos();
    var f2 = footOf(_drag.id || '');
    var occEl = null;
    Object.keys(pos).forEach(function (oid) {
      if (oid === _drag.id) return;
      var p = pos[oid], of2 = footOf(oid);
      if (cell.x < p.x + of2.s && p.x < cell.x + f2.s && cell.y < p.y + of2.h && p.y < cell.y + f2.h) {
        var el = board.querySelector('.board-item[data-id="' + oid.replace(/"/g, '') + '"]');
        if (el) occEl = el;
      }
    });
    if (occEl && occEl !== _drag.el) occEl.classList.add('drop-swap');
    var pv = dropCellEl();
    pv.style.gridColumn = cell.x + ' / span ' + f.s;
    pv.style.gridRow = cell.y + ' / span ' + f.h;
    pv.style.display = '';
  }

  board.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.rz-h, .widget-resize, .rz-grip, .rz-grip-v')) return;
    var item = itemFrom(e.target);
    if (!item) return;
    // v1.0：编辑模式可拖动；未登录时若站点放开「访客可调整」，也允许拖动（只写本机缓存，不再弹提示）
    if (!EDIT_MODE && !GUEST_EDIT) return;
    // v1.0.7：手机端拖动需要站点开启「允许手机端单独编辑」（4 列坐标独立存放，防止打乱电脑端布局）
    if (isMobileNow() && !canMobileEdit()) return;
    if (e.button !== undefined && e.button !== 0) return;
    var app = e.target.closest('.g-app');
    if (app && app.dataset.gapp) {
      // 分组内图标：单独作为拖动源，可以拖到外层或别的分组
      startDrag(e, 'member', app, { tabId: app.dataset.gapp, gid: app.dataset.ingroup || '', groupEl: item });
      return;
    }
    var id = item.dataset.id || '';
    var kind = id.indexOf('g:') === 0 ? 'group' : (id.indexOf('w:') === 0 ? 'widget' : 'tab');
    startDrag(e, kind, item, { id: id });
  });
  board.addEventListener('dragstart', function (e) { e.preventDefault(); });

  window.addEventListener('pointermove', function (e) {
    if (!_drag || e.pointerId !== _drag.pid) return;
    var dist = Math.hypot(e.clientX - _drag.x, e.clientY - _drag.y);
    if (!_drag.active) {
      if (_drag.touch && !_drag.armed) return;
      if (dist < 7) return;
      _drag.active = true;
      _drag.ghost = makeGhost(_drag.src);
      _drag.el.classList.add(_drag.kind === 'member' ? 'member-dragging' : 'dragging');
      _drag.el.classList.remove('drag-ready');
      document.body.classList.add('dragging-active');
    }
    if (e.cancelable) e.preventDefault();
    _drag.lx = e.clientX; _drag.ly = e.clientY;
    moveGhost(_drag.ghost, e.clientX, e.clientY);
    highlightDrop(e.clientX, e.clientY);
  }, { passive: false });

  window.addEventListener('touchmove', function (e) {
    if (_drag && _drag.active && e.cancelable) e.preventDefault();
  }, { passive: false });

  function inBoard(x, y) {
    var r = board.getBoundingClientRect();
    return x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 24 && y <= r.bottom + 24;
  }

  function finishDrag() {
    clearTimeout(_lpTimer);
    clearTimeout(_goExitTimer); _goExitTimer = 0;
    if (!_drag) return;
    var d = _drag;
    if (d.active) {
      _suppressClick = true;
      // 浮层里松手后不一定有 click 落到面板上，兜底复位避免吞掉下一次点击
      setTimeout(function () { _suppressClick = false; }, 80);
      clearDropMarks();
      d.el.classList.remove('dragging', 'drag-ready', 'member-dragging');
      document.body.classList.remove('dragging-active');
      dropGhost(d.ghost);
      if (!CAN_EDIT) {
        // v1.0：访客模式 —— 顶层元素自由摆放（只写本机缓存）；分组内图标仍走换位
        if (d.kind !== 'member') { if (d.cell) freePlace(d.id, d.cell); }
        else if (d.target && d.target !== d.id) commitMove(d.id, d.target, d.after);
      } else if (d.kind === 'member') {
        if (d.fromOverlay && d.stayInGroup && !d.mode) {
          // 在浮层大框内原样放下：什么都不做（不关浮层、不改归属）
        } else if (d.mode === 'gsort' && d.groupTarget) {
          // 浮层大框内部：只在分组内换位，不跳回主页
          reorderGroupMember(d.gid, d.tabId, d.groupTarget, d.after);
        } else {
          // 拖出大框满 1 秒时已自动回主页；未到 1 秒松手则在这里补关
          var leftOverlay = !!(d.fromOverlay && !_goDidExit && (!d.target || d.target.slice(2) !== d.gid));
          if (leftOverlay) closeGroupView();
          if (d.mode === 'into' && d.target) moveMemberToGroup(d.tabId, d.target.slice(2));
          else if (d.mode === 'slot' && d.target) moveMemberToTop(d.tabId, d.target, d.after, d.cell);
          else if (d.cell) moveMemberToTop(d.tabId, null, true, d.cell);
          else if (!d.target && inBoard(d.lx, d.ly)) moveMemberToTop(d.tabId, null, true);
        }
      } else if (d.kind === 'tab' && d.mode === 'into') {
        joinGroup(d.id.slice(2), d.target.slice(2));
      } else if (d.kind === 'tab' && d.mode === 'merge') {
        createGroupWith([d.id.slice(2), d.target.slice(2)], d.target);
      } else if (d.cell) {
        freePlace(d.id, d.cell); // v1.0.3：自由摆放（保留空格，占用则交换）
      }
    } else if (d.armed) {
      d.el.classList.remove('drag-ready');
    }
    _drag = null;
  }
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', function () {
    clearTimeout(_lpTimer);
    clearTimeout(_goExitTimer); _goExitTimer = 0;
    if (!_drag) return;
    if (_drag.ghost) dropGhost(_drag.ghost);
    _drag.el.classList.remove('dragging', 'drag-ready', 'member-dragging');
    document.body.classList.remove('dragging-active');
    clearDropMarks();
    _drag = null;
  });
  board.addEventListener('click', function (e) {
    if (_suppressClick) { e.preventDefault(); e.stopPropagation(); _suppressClick = false; }
  }, true);

  // v0.10：缩放 —— 8 个把手（4 角 + 4 边），按网格列/行吸附，拖动时显示「宽 × 高」徽标
  function boardStep() {
    var r = board.getBoundingClientRect();
    var cs = window.getComputedStyle(board);
    var padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
    var gapX = parseFloat(cs.columnGap) || 10, gapY = parseFloat(cs.rowGap) || 14;
    var cols = currentCols();
    var innerW = Math.max(100, r.width - padL - padR);
    var colW = (innerW - (cols - 1) * gapX) / cols;
    var rowH = parseFloat(cs.gridAutoRows) || 96;
    return { colStep: Math.max(20, colW + gapX), rowStep: Math.max(20, rowH + gapY) };
  }
  board.addEventListener('pointerdown', function (e) {
    var h = e.target.closest('.rz-h');
    if (!h || !canResizeNow()) return;
    // v1.0.7：手机端缩放同样受「允许手机端单独编辑」开关限制
    if (isMobileNow() && !canMobileEdit()) return;
    var item = h.closest('.board-item');
    if (!item) return;
    e.preventDefault(); e.stopPropagation();
    var st = boardStep();
    // v1.0.6：记住显式网格起点（自由摆放时是 "x / span N"；自动流是 "span N" → 0）。
    // 之前缩放时直接覆写成 'span N'，把起点弄丢 → 拉左 / 上边时组件整体回流，右 / 下边反而缩进去
    var gc = item.style.gridColumn || '';
    var gr = item.style.gridRow || '';
    _resize = {
      id: item.dataset.id, dir: h.dataset.rz || 'se',
      isGroup: (item.dataset.id || '').indexOf('g:') === 0,
      startX: e.clientX, startY: e.clientY,
      startSpan: parseInt(item.dataset.span, 10) || 4,
      startRowSpan: parseInt(item.dataset.rowspan, 10) || 2,
      colStart: parseInt(gc.split('/')[0], 10) || 0,
      rowStart: parseInt(gr.split('/')[0], 10) || 0,
      newCol: 0, newRow: 0,
      colStep: st.colStep, rowStep: st.rowStep, pid: e.pointerId,
      el: item, span: 0, rowSpan: 0, badge: null
    };
    item.classList.add('resizing');
    var badge = document.createElement('div');
    badge.className = 'rz-badge';
    badge.textContent = (_resize.startSpan) + ' × ' + (_resize.startRowSpan);
    item.appendChild(badge);
    _resize.badge = badge;
  });
  window.addEventListener('pointermove', function (e) {
    if (!_resize || e.pointerId !== _resize.pid) return;
    if (e.cancelable) e.preventDefault();
    var d = _resize, dir = d.dir;
    var ds = 0, dr = 0;
    if (dir.indexOf('e') > -1) ds = Math.round((e.clientX - d.startX) / d.colStep);
    if (dir.indexOf('w') > -1) ds = -Math.round((e.clientX - d.startX) / d.colStep);
    if (dir.indexOf('s') > -1) dr = Math.round((e.clientY - d.startY) / d.rowStep);
    if (dir.indexOf('n') > -1) dr = -Math.round((e.clientY - d.startY) / d.rowStep);
    var span = Math.max(1, Math.min(currentCols(), d.startSpan + ds));
    var rowSpan = Math.max(1, Math.min(currentRowMax(), d.startRowSpan + dr));
    if (span === d.span && rowSpan === d.rowSpan) return;
    d.span = span; d.rowSpan = rowSpan;
    // v1.0.6：保留显式起点；拉左 / 上边（w / n）时按「对边不动」反推新起点，右边 / 下边不再缩回去
    var cols = currentCols();
    var cs = d.colStart, rs = d.rowStart;
    if (cs > 0 && dir.indexOf('w') > -1) cs = d.colStart - (span - d.startSpan);
    if (cs > 0) cs = Math.max(1, Math.min(cs, cols - span + 1));
    if (rs > 0 && dir.indexOf('n') > -1) rs = d.rowStart - (rowSpan - d.startRowSpan);
    if (rs > 0) rs = Math.max(1, rs);
    d.newCol = cs; d.newRow = rs;
    d.el.dataset.span = span; d.el.dataset.rowspan = rowSpan;
    if (cs > 0) d.el.style.gridColumn = cs + ' / span ' + span;
    else d.el.style.gridColumn = 'span ' + span;
    if (rs > 0) d.el.style.gridRow = rs + ' / span ' + rowSpan;
    else d.el.style.gridRow = 'span ' + rowSpan;
    if (d.badge) d.badge.textContent = span + ' × ' + rowSpan;
  }, { passive: false });
  window.addEventListener('pointerup', function () {
    if (!_resize) return;
    var d = _resize;
    _resize = null;
    d.el.classList.remove('resizing');
    if (d.badge && d.badge.parentNode) d.badge.parentNode.removeChild(d.badge);
    if (!d.span) return;  // 只是点了一下把手，不触发保存
    // v1.0.6：拉左 / 上边改变了显式起点 → 先把新坐标落盘（否则 applyPosToDOM 会按旧坐标弹回去）
    if ((d.colStart > 0 || d.rowStart > 0)) {
      var pos = getPos();
      var p0 = pos[d.id];
      if (p0) {
        var nx = d.colStart > 0 ? d.newCol : p0.x;
        var ny = d.rowStart > 0 ? d.newRow : p0.y;
        if (nx !== p0.x || ny !== p0.y) { pos[d.id] = { x: nx, y: ny }; setPos(pos, true); }
      }
    }
    if (d.isGroup) setGroupSize(d.id.slice(2), d.span, d.rowSpan);
    else setWidgetSize(d.id.replace(/^w:/, ''), d.span, d.rowSpan);
  });
  // v0.6：点小图标 / 分组空白处 → 全屏展示分组；点大图标 → 正常跳转
  board.addEventListener('click', function (e) {
    // v0.11：编辑态点分组任意处都能打开浮层（组内图标只能在浮层里编辑，之前完全进不去）；
    // 拖动 / 缩放结束后的 click 已被 _suppressClick 在捕获阶段吞掉，不会误开
    if (EDIT_MODE) {
      if (e.target.closest('.rz-h')) return;
      var panel0 = e.target.closest('[data-gpanel]');
      if (panel0) {
        e.preventDefault(); e.stopPropagation();
        openGroupView(panel0.dataset.gpanel);
      }
      return;
    }
    var small = e.target.closest('.g-small');
    if (small) {
      e.preventDefault(); e.stopPropagation();
      openGroupView(small.dataset.opengroup);
      return;
    }
    if (e.target.closest('.g-app')) return;   // 大图标走原生链接
    var panel = e.target.closest('[data-gpanel]');
    if (panel) {
      e.preventDefault(); e.stopPropagation();
      openGroupView(panel.dataset.gpanel);
    }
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
    var a = e.target.closest('a');
    if (a) e.preventDefault();
  }, true);

  // v0.10：编辑模式下单击图标 → 打开「编辑图标」弹层（名称 / 网址 / 图标 / 底板颜色 / 分组）
  board.addEventListener('click', function (e) {
    if (!EDIT_MODE || _suppressClick) return;
    if (e.target.closest('.rz-h, .g-small')) return;
    var app = e.target.closest('.g-app');
    if (app && app.dataset.gapp) {
      e.preventDefault(); e.stopPropagation();
      openIconEditor(app.dataset.gapp, app.dataset.ingroup || '');
      return;
    }
    var item = itemFrom(e.target);
    if (!item) return;
    var id = item.dataset.id || '';
    if (id.indexOf('t:') === 0) {
      e.preventDefault(); e.stopPropagation();
      openIconEditor(id.slice(2), '');
    }
  }, true);

  // v1.0：自定义右键菜单（图标 / 分组 / 小组件 / 空白处各一套）
  function boardContextMenu(e) {
    if (e.target.closest('.ctx-menu, .iemodal, .group-overlay, .tour-root')) return;
    var area = e.target.closest('#board, #boardWrap');
    if (!area) return;
    e.preventDefault();
    closeCtx();
    var app = e.target.closest('.g-app');
    if (app && app.dataset.gapp) {
      var at = findTab(app.dataset.gapp);
      if (at) { openCtx(e.clientX, e.clientY, tabMenuItems(at)); return; }
    }
    var item = itemFrom(e.target);
    var id = item ? (item.dataset.id || '') : '';
    if (id.indexOf('t:') === 0) {
      var t = findTab(id.slice(2));
      if (t) { openCtx(e.clientX, e.clientY, tabMenuItems(t)); return; }
    }
    if (id.indexOf('w:') === 0) {
      var w = (PAGE.widgets || []).filter(function (x) { return 'w:' + x.id === id; })[0];
      openCtx(e.clientX, e.clientY, widgetMenuItems(w || {}));
      return;
    }
    if (id.indexOf('g:') === 0) {
      var g = (PAGE.groups || []).filter(function (x) { return 'g:' + x.id === id; })[0];
      if (g) { openCtx(e.clientX, e.clientY, groupMenuItems(g)); return; }
    }
    openCtx(e.clientX, e.clientY, blankMenuItems());
  }
  document.addEventListener('contextmenu', boardContextMenu);
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.ctx-menu')) closeCtx();
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeCtx();
  });
  window.addEventListener('scroll', closeCtx, true);
  window.addEventListener('resize', closeCtx);
  window.addEventListener('blur', closeCtx);
}
// ---------- 底部 / 控制台入口 ----------
// v0.6：改用公安部备案官方图标（beian.gov.cn/img/ghs.png，已本地化到 /icons/ghs.png）
// 官方写法是 img + 文字并排；这里用 flex 对齐，尺寸保持 20×20
function renderFooter(cfg) {
  var s = cfg.site || {};
  var parts = [];
  if (s.copyright) parts.push('<span>' + esc(s.copyright) + '</span>');
  if (s.icp) parts.push('<a href="https://beian.miit.gov.cn" target="_blank" rel="noopener">' + esc(s.icp) + '</a>');
  if (s.police) {
    var ico = (s.policeIcon !== false)
      ? '<img class="beian-ico" src="/icons/ghs.png" alt="" />'
      : '';
    parts.push('<a class="beian-link" href="https://www.beian.gov.cn/portal/registerSystemInfo" target="_blank" rel="noopener">' +
      ico + '<span>' + esc(s.police) + '</span></a>');
  }
  document.getElementById('footer').innerHTML = parts.join('<span class="sep">|</span>');
}

// ---------- v0.6：左侧分页面切换栏（v0.7：支持图标 + 靠近才滑出） ----------
function pageIconCell(p) {
  var html = (window.pageIconHTML ? window.pageIconHTML(p.icon) : '');
  if (html) return '<span class="pr-ico">' + html + '</span>';
  var ch = window.pageFallbackChar ? window.pageFallbackChar(p.name) : String(p.name || '页').charAt(0);
  return '<span class="pr-ch">' + esc(ch) + '</span>';
}

function renderPageRail() {
  var rail = document.getElementById('pageRail');
  if (!rail) return;
  var ps = (CONFIG && CONFIG.pages) || [];
  var html = ps.map(function (p) {
    return '<button class="pr-btn' + (PAGE && p.id === PAGE.id ? ' active' : '') + '" type="button" data-page="' +
      esc(p.id) + '" aria-label="' + esc(p.name) + '" aria-current="' + (PAGE && p.id === PAGE.id ? 'true' : 'false') + '">' +
      pageIconCell(p) + '<span class="pr-tip">' + esc(p.name) + '</span></button>';
  }).join('');
  if (EDIT_MODE) html += '<button class="pr-btn pr-add" id="pageAdd" type="button" title="新建分页面">＋</button>';
  rail.innerHTML = html;

  Array.prototype.forEach.call(rail.querySelectorAll('[data-page]'), function (b) {
    b.onclick = function () { switchPage(b.dataset.page); };
    b.ondblclick = function (e) {
      if (!EDIT_MODE) return;
      e.preventDefault(); e.stopPropagation();
      renamePage(b.dataset.page);
    };
  });
  var add = document.getElementById('pageAdd');
  if (add) add.onclick = addPage;
}

// v0.7：分页栏与左上角按钮共用一套「靠近边缘才呼出」的逻辑（v0.8 合并到 initEdgeReveal）
function initPageRail() {
  var rail = document.getElementById('pageRail');
  if (!rail) return;
  // v1.0.5：手机端分页栏不再常驻（隐藏，左右滑动切换分页面）；桌面端由边缘感应呼出
}

function switchPage(pid, dir) {
  if (!pid || (PAGE && pid === PAGE.id)) return;
  var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
  if (!p) return;
  PAGE = p;
  try { localStorage.setItem(PAGE_KEY, pid); } catch (e) {}
  updateEditScopeBanner(); // v1.0.6：编辑模式中切页 → 横幅同步显示正在编辑哪一页
  renderPageRail();
  refreshBoard();
  // v0.7：切页回到顶部，并给一点竖向滑动反馈
  var wrap = document.getElementById('boardWrap');
  if (wrap) {
    wrap.scrollTop = 0;
    // scrollTop 本来就是 0 时浏览器不派发 scroll 事件，这里手动通知头部复位
    try { window.dispatchEvent(new Event('onlytab:scrolltop')); } catch (e) {}
  }
  var b = document.getElementById('board');
  if (b) {
    b.classList.remove('pg-next', 'pg-prev');
    void b.offsetWidth;
    b.classList.add(dir === -1 ? 'pg-prev' : 'pg-next');
    // v0.8：动效放慢（与 style.css 的 .68s 动画一致）
    setTimeout(function () { b.classList.remove('pg-next', 'pg-prev'); }, 760);
  }
}

// v0.7：滚轮翻页——面板还能滚就先滚内容，滚到顶/底后继续滚即切换分页面
var _wheelAcc = 0, _wheelLock = 0, _wheelTimer = null;
function stepPage(dir) {
  var ps = (CONFIG && CONFIG.pages) || [];
  var i = -1;
  for (var k = 0; k < ps.length; k++) { if (PAGE && ps[k].id === PAGE.id) { i = k; break; } }
  var j = i + dir;
  if (i < 0 || j < 0 || j >= ps.length) return false;
  switchPage(ps[j].id, dir);
  return true;
}
function initPageWheel() {
  var wrap = document.getElementById('boardWrap');
  if (!wrap) return;
  wrap.addEventListener('wheel', function (e) {
    if (EDIT_MODE) return;
    var ov = document.getElementById('groupOverlay');
    if (ov && ov.classList.contains('show')) return;
    var dy = e.deltaY || 0;
    if (!dy || e.ctrlKey) return;
    var max = wrap.scrollHeight - wrap.clientHeight;
    if (max > 2) {
      var atTop = wrap.scrollTop <= 0;
      var atBot = wrap.scrollTop >= max - 1;
      // 还能往这个方向滚：交给浏览器原生滚动
      if ((dy > 0 && !atBot) || (dy < 0 && !atTop)) { _wheelAcc = 0; return; }
    }
    var now = Date.now();
    if (now < _wheelLock) return;
    if ((_wheelAcc > 0 && dy < 0) || (_wheelAcc < 0 && dy > 0)) _wheelAcc = 0;
    _wheelAcc += dy;
    clearTimeout(_wheelTimer);
    _wheelTimer = setTimeout(function () { _wheelAcc = 0; }, 340);
    if (Math.abs(_wheelAcc) < 150) return;
    var dir = _wheelAcc > 0 ? 1 : -1;
    _wheelAcc = 0;
    // v0.8：切页后冷却 1s，配合更慢的过渡，避免连续滚轮连翻好几页
    if (stepPage(dir)) _wheelLock = now + 1000;
  }, { passive: true });
}

// v1.0.5：手机端左右滑动切换分页面（分页栏已隐藏）。横向位移明显大于纵向且速度够快才触发，
// 不干扰图标点击 / 拖动 / 输入框；切页后冷却 1s 防连翻
var _swipeLock = 0, _railHideTimer = null;
function showMobileRail() {
  if (window.innerWidth > 760) return;
  var rail = document.getElementById('pageRail');
  if (!rail) return;
  rail.classList.add('show');
  clearTimeout(_railHideTimer);
  // v1.0.11：手机端分页栏只在滑动翻页前后短暂出现，随后自动缩回
  _railHideTimer = setTimeout(function () { rail.classList.remove('show'); }, 2800);
}
function initPageSwipe() {
  var wrap = document.getElementById('boardWrap');
  if (!wrap) return;
  var sx = 0, sy = 0, st = 0, target = null;
  wrap.addEventListener('touchstart', function (e) {
    if (window.innerWidth > 760) { st = 0; return; }
    showMobileRail();
    if (_drag && _drag.active) { st = 0; return; }
    var t = e.touches[0];
    sx = t.clientX; sy = t.clientY; st = Date.now(); target = e.target;
  }, { passive: true });
  wrap.addEventListener('touchend', function (e) {
    if (!st || window.innerWidth > 760) { st = 0; return; }
    var t = e.changedTouches[0];
    var dx = t.clientX - sx, dy = t.clientY - sy, dt = Date.now() - st;
    st = 0;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || dt > 650) return;
    if (target && target.closest && target.closest('input,textarea,select,a,button,.ctx-menu,.iemodal,.group-overlay,.rz-h,.widget-resize')) return;
    if (EDIT_MODE && itemFrom(target)) return; // 编辑模式下图标拖动优先
    var now = Date.now();
    if (now < _swipeLock) return;
    if (stepPage(dx < 0 ? 1 : -1)) { _swipeLock = now + 900; showMobileRail(); }
  }, { passive: true });
}

// v0.7：时间/日期固定在上方，面板向下滚动时头部收紧，给内容让空间
function initScrollFx() {
  var wrap = document.getElementById('boardWrap');
  var top = document.querySelector('.top');
  if (!wrap || !top) return;
  var on = false;
  // v0.11：滞回阈值——下滑超过 72px 才收紧，回到 20px 以内才恢复，
  // 避免停在阈值附近时头部来回切换（表现为时间栏上下跳动）
  wrap.addEventListener('scroll', function () {
    var y = wrap.scrollTop;
    var next = on ? (y > 20) : (y > 72);
    if (next !== on) { on = next; top.classList.toggle('compact', next); }
  }, { passive: true });
  // 分页面切换 / 内容变化后归位时同步头部状态
  window.addEventListener('onlytab:scrolltop', function () {
    if (on) { on = false; top.classList.remove('compact'); }
  });
}

function addPage() {
  var name = window.prompt('新分页面名称（可留空，默认「页面N」）', '');
  if (name === null) return; // 取消
  fetch('/api/pages', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({ action: 'add', name: String(name || '').trim() }))
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) { toast((j && j.error) || '新建失败'); return; }
    CONFIG.pages = j.pages;
    var p = j.pages.filter(function (x) { return x.id === j.pageId; })[0];
    if (p) { PAGE = p; try { localStorage.setItem(PAGE_KEY, p.id); } catch (e) {} }
    renderPageRail(); refreshBoard(); updateEditScopeBanner();
    toast('已新建分页面，右键它可编辑名称 / 图标');
  }).catch(function () { toast('新建失败（网络错误）'); });
}

function pagesPost(body, okMsg) {
  return fetch('/api/pages', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField(body))
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) { toast((j && j.error) || '操作失败'); return null; }
    CONFIG.pages = j.pages;
    if (body && body.pageId && j.pages) {
      PAGE = j.pages.filter(function (x) { return x.id === PAGE.id; })[0] || j.pages[0];
      try { localStorage.setItem(PAGE_KEY, PAGE.id); } catch (e) {}
    } else if (j.pageId) {
      PAGE = j.pages.filter(function (x) { return x.id === j.pageId; })[0] || j.pages[0];
      try { localStorage.setItem(PAGE_KEY, PAGE.id); } catch (e) {}
    }
    renderPageRail(); refreshBoard(); updateEditScopeBanner();
    if (okMsg) toast(okMsg);
    return j;
  }).catch(function () { toast('操作失败（网络错误）'); return null; });
}

function renamePage(pid) {
  var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
  if (!p) return;
  var name = window.prompt('分页面名称', p.name);
  if (name === null) return;
  var v = String(name).trim().slice(0, 24) || p.name;
  pagesPost({ action: 'rename', pageId: pid, name: v }, '已改名');
}

// v1.0.10：分页面右键菜单
function deletePage(pid) {
  var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
  if (!p) return;
  if (!confirm('删除分页面「' + (p.name || pid) + '」？里面的标签、组件与分组会一起删除。')) return;
  pagesPost({ action: 'delete', pageId: pid }, '已删除分页面');
}
function movePage(pid, dir) {
  pagesPost({ action: 'move', pageId: pid, dir: dir }, dir < 0 ? '已移动到前一页' : '已移动到后一页');
}
function copyPage(pid, fromScope) {
  var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
  var name = window.prompt('复制为新页面，名称：', p ? (p.name + ' 副本') : '');
  if (name === null) return;
  var body = { action: 'copy', srcId: pid, name: String(name).trim().slice(0, 24) };
  if (fromScope === 'guest' && HOME_SCOPE === 'mine') body.scope = 'guest'; // 源是访客页
  // 注意：copy 的目标始终是当前作用域，源页用 srcId + 源作用域区分
  if (fromScope === 'guest' && HOME_SCOPE === 'guest') body.scope = 'guest';
  pagesPost(body, '已复制分页面');
}
function pageIconPrompt(pid) {
  var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
  if (!p) return;
  // v1.0.11：先问 icons+ 一级域名（自动识别当前图标域名），留空再走原来的手填地址
  var guess = window.IconPlusUI ? window.IconPlusUI.domainFrom(p.icon || '') : '';
  var d = window.prompt('icons+ 匹配：填一级域名（如 github.com；已自动识别当前图标域名），留空则手动填图标地址', guess);
  if (d === null) return;
  var matched = d.trim() && window.IconPlusUI ? window.IconPlusUI.url(d.trim()) : '';
  if (d.trim() && !matched) { toast('icons+ 还没配置好，去控制台「icons+ 适配」填 base 和 token'); return; }
  var v = matched || window.prompt('页面图标地址（/icons/xxx.png、https://... 或 preset:home / preset:grid / preset:star 等）', p.icon || '');
  if (v === null) return;
  pagesPost({ action: 'rename', pageId: pid, icon: String(v).trim().slice(0, 500) }, '已更新页面图标');
}
function pageMenuItems(pid) {
  if (!CAN_EDIT || !permEdit()) return null;
  var ps = (CONFIG.pages || []);
  var idx = -1;
  for (var k = 0; k < ps.length; k++) { if (ps[k].id === pid) { idx = k; break; } }
  var items = [
    { label: '编辑页面名称…', icon: CTX_ICONS.edit, act: function () { renamePage(pid); } },
    { label: '编辑页面图标…', icon: CTX_ICONS.style || CTX_ICONS.edit, act: function () { pageIconPrompt(pid); } },
    { sep: true },
    { label: '复制此页面…', icon: CTX_ICONS.copy, act: function () { copyPage(pid, HOME_SCOPE); } },
    // v1.0.11：电脑端上下翻页、手机端左右翻页，统一用「前/后一页」避免方向歧义
    { label: '移动到前一页', icon: CTX_ICONS.openall, act: function () { movePage(pid, -1); }, disabled: idx <= 0 },
    { label: '移动到后一页', icon: CTX_ICONS.openall, act: function () { movePage(pid, 1); }, disabled: idx < 0 || idx >= ps.length - 1 }
  ];
  // 管理员在「我的页」作用域里可把分页面复制到访客公开页
  if (CAN_EDIT && USER_PERMS.edit !== false && meIsAdmin()) {
    items.push({ label: '复制到访客公开页', icon: CTX_ICONS.openall, act: function () { copyPageToGuest(pid); } });
  }
  items.push({ sep: true });
  items.push({ label: '新建分页面', icon: CTX_ICONS.plus, act: function () { addPage(); } });
  if (ps.length > 1) items.push({ label: '删除此页面…', danger: true, act: function () { deletePage(pid); } });
  return items;
}
function meIsAdmin() {
  try {
    var t = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || '';
    return !!t && document.body.classList.contains('role-admin');
  } catch (e) { return false; }
}
function copyPageToGuest(pid) {
  var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
  var name = window.prompt('复制到访客公开页，页面名称：', p ? p.name : '');
  if (name === null) return;
  // 目标 scope=guest：服务端把源页（mine 的 srcId）复制进访客公开页
  fetch('/api/pages', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify({ scope: 'guest', action: 'copy', srcId: pid, srcScope: 'mine', name: String(name).trim().slice(0, 24) })
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.ok) toast('已复制到访客公开页');
    else toast((j && j.error) || '复制失败');
  }).catch(function () { toast('复制失败（网络错误）'); });
}
// v1.0.10：分页面按钮右键菜单（编辑模式 / 有编辑权限时）
function initRailMenu() {
  var rail = document.getElementById('pageRail');
  if (!rail) return;
  rail.addEventListener('contextmenu', function (e) {
    var b = e.target.closest && e.target.closest('[data-page]');
    if (!b) return;
    if (!CAN_EDIT || !permEdit()) return;
    e.preventDefault(); e.stopPropagation();
    var items = pageMenuItems(b.dataset.page);
    if (items) openCtx(e.clientX, e.clientY, items);
  });
}

// v0.8：左上角只保留「头像（已登录）/ 登录」和「编辑」两个按钮，点头像直接进控制台
function renderCorner(me) {
  var edit = document.getElementById('editBtn');
  var login = document.getElementById('loginBtn');
  var avatar = document.getElementById('avatarBtn');
  // v1.0.3：没有编辑权限的普通用户不显示「编辑」按钮（头像 / 控制台入口保留）
  if (CAN_EDIT && permEdit() && edit) edit.classList.remove('hidden');
  if (CAN_EDIT) {
    if (login) login.classList.add('hidden');
    if (avatar) {
      avatar.classList.remove('hidden');
      avatar.title = (me && me.user ? me.user : '已登录') + ' · 控制台';
      var img = document.getElementById('avatarImg');
      var ch = document.getElementById('avatarCh');
      var a = String((me && me.avatar) || '');
      if (img && ch) {
        if (a) {
          img.src = a; img.classList.remove('hidden'); ch.classList.add('hidden');
        } else {
          img.classList.add('hidden'); img.removeAttribute('src');
          ch.classList.remove('hidden');
          ch.textContent = String((me && me.user) || '?').trim().charAt(0).toUpperCase();
        }
      }
    }
  } else {
    if (login) login.classList.remove('hidden');
    if (avatar) avatar.classList.add('hidden');
  }
}

// v0.8：左侧分页栏与左上角按钮同时呼出、同一动效；感应区更大，回退隐藏延时更久
var _edgeHideTimer = null;
// v1.0.5：手机端左上角按钮 4 秒无操作自动隐藏，触屏一下重新呼出
var _mobileHideTimer = null;
function scheduleMobileHide() {
  clearTimeout(_mobileHideTimer);
  _mobileHideTimer = setTimeout(function () {
    if (window.innerWidth > 760 || EDIT_MODE) return;
    var box = document.getElementById('cornerActions');
    if (box) box.classList.remove('show');
  }, 4000);
}
function setEdge(show) {
  var box = document.getElementById('cornerActions');
  var rail = document.getElementById('pageRail');
  if (window.innerWidth <= 760) {
    // 手机端：分页栏已隐藏（左右滑动切页），左上角按钮触屏呼出、4 秒后自动隐藏
    if (show && box) box.classList.add('show');
    if (show) scheduleMobileHide();
    return;
  }
  clearTimeout(_edgeHideTimer);
  _edgeHideTimer = null;
  if (show) {
    if (box) box.classList.add('show');
    if (rail) rail.classList.add('show');
    return;
  }
  // 回退隐藏延时（鼠标离开边缘后 720ms 再收起）
  _edgeHideTimer = setTimeout(function () {
    if (EDIT_MODE) return;
    if (box) box.classList.remove('show');
    if (rail) rail.classList.remove('show');
  }, 720);
}
function initEdgeReveal() {
  var box = document.getElementById('cornerActions');
  var rail = document.getElementById('pageRail');
  document.addEventListener('mousemove', function (e) {
    if (window.innerWidth <= 760) { setEdge(false); return; }
    var nearCorner = e.clientX <= 168 && e.clientY <= 168; // 左上角按钮感应区
    var nearLeft = e.clientX <= 112;                        // 左侧分页栏感应区
    var inside = (box && box.contains(e.target)) || (rail && rail.contains(e.target));
    setEdge(nearCorner || nearLeft || inside || EDIT_MODE);
  }, { passive: true });
  document.addEventListener('mouseleave', function () {
    if (!EDIT_MODE) setEdge(false);
  });
  // v1.0.5：手机端任意触屏呼出左上角按钮（4 秒无操作自动隐藏）
  document.addEventListener('touchstart', function () {
    if (window.innerWidth <= 760) setEdge(true);
  }, { passive: true });
  if (window.innerWidth <= 760) setEdge(true);
}

function initCornerActions(me) {
  renderCorner(me);
  var edit = document.getElementById('editBtn');
  if (edit) edit.onclick = function (e) { e.preventDefault(); toggleEdit(); };
  // v1.0.6：编辑横幅上的「退出」按钮
  var esb = document.getElementById('editScopeClose');
  if (esb) esb.onclick = function (e) { e.preventDefault(); if (EDIT_MODE) toggleEdit(); };
  initEdgeReveal();
}

// v1.0.6：编辑模式右上角常驻横幅（与控制台 scopeBanner 同款）——进入全局编辑模式即出现，
// 提示正在编辑哪个作用域的哪一页；点「退出」或再次点编辑按钮结束
// v1.0.10：横幅内嵌作用域 + 分页面下拉框，编辑模式里直接切换编辑目标
function updateEditScopeBanner() {
  var b = document.getElementById('editScopeBanner');
  if (!b) return;
  if (!EDIT_MODE) { b.classList.add('hidden'); return; }
  var guestScope = !CAN_EDIT || !!(CONFIG && CONFIG.guestMode);
  if (CAN_EDIT) guestScope = (HOME_SCOPE === 'guest'); // 管理员以横幅下拉框的选择为准
  b.dataset.scope = guestScope ? 'guest' : 'mine';
  var t = document.getElementById('editScopeTxt');
  if (t) {
    var scopeTxt = guestScope ? '访客公开页' : '我的页';
    var pageName = (PAGE && (PAGE.name || PAGE.id)) || '';
    t.innerHTML = '编辑「<b>' + esc(scopeTxt) + '</b>」· ' + esc(pageName);
  }
  // 同步下拉框
  var sel = document.getElementById('editScopeSel');
  if (sel) {
    sel.classList.toggle('hidden', !CAN_EDIT || !meIsAdmin());
    sel.value = guestScope ? 'guest' : 'mine';
  }
  var psel = document.getElementById('editPageSel');
  if (psel) {
    var ps = (CONFIG.pages || []);
    psel.innerHTML = ps.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (PAGE && p.id === PAGE.id ? ' selected' : '') + '>' + esc(p.name || p.id) + '</option>';
    }).join('');
    psel.classList.toggle('hidden', !EDIT_MODE || ps.length <= 1);
  }
  b.classList.remove('hidden');
}
function initEditScopeSel() {
  var sel = document.getElementById('editScopeSel');
  if (sel) sel.onchange = function () { setHomeScope(sel.value); };
  var psel = document.getElementById('editPageSel');
  if (psel) psel.onchange = function () { switchPage(psel.value); };
}

function toggleEdit() {
  if (!CAN_EDIT) { toast('请先在控制台登录'); return; }
  // v1.0.3：被管理员关闭编辑权限的账号不能进入编辑模式
  if (CAN_EDIT && !USER_PERMS.edit) { toast('当前账号没有编辑权限，请联系管理员开启'); return; }
  EDIT_MODE = !EDIT_MODE;
  document.body.classList.toggle('editing', EDIT_MODE);
  var edit = document.getElementById('editBtn');
  if (edit) {
    edit.classList.toggle('on', EDIT_MODE);
    edit.title = EDIT_MODE ? '退出编辑模式' : '编辑模式（拖动排序 / 调整大小 / 重叠建组）';
  }
  // v1.0.10：退出编辑模式时从访客页回到我的页，避免正常浏览停留在访客数据上
  if (!EDIT_MODE && HOME_SCOPE === 'guest') setHomeScope('mine');
  updateEditScopeBanner(); // v1.0.6：进入 / 退出编辑模式时同步右上角横幅
  renderPageRail();
  setEdge(EDIT_MODE);
  refreshBoard();
  toast(EDIT_MODE ? '编辑模式：拖动排序、调整大小，两个图标重叠可建分组' : '已锁定，链接可正常点击');
}

// ---------- v0.10：首页图标编辑弹层（单击图标 / 右键新增 / 分组内编辑） ----------
var _ie = { tabId: '', gid: '', isNew: true };
function presetList() {
  var list = (CONFIG && Array.isArray(CONFIG.presets)) ? CONFIG.presets : [];
  return list.filter(function (p) { return p && p.name && p.url; });
}
function ieEl(id) { return document.getElementById(id); }
function iePaint() {
  var name = ieEl('ieName').value.trim();
  var icon = ieEl('ieIcon').value.trim();
  var on = ieEl('ieBgOn').checked;
  var bg = ieEl('ieBg').value;
  var op = parseInt(ieEl('ieBgOp').value, 10);
  if (isNaN(op)) op = 22;
  var prev = ieEl('iePrev');
  prev.innerHTML = iconHTML(icon, name);
  var c = on ? iconBgColor(bg, op) : iconBgColor('', -1);
  prev.style.setProperty('--icon-bg', c || 'transparent');
  ieEl('ieBgVal').textContent = op + '%';
  ieEl('ieBg').disabled = !on;
  ieEl('ieBgOp').disabled = !on;
}
function openIconEditor(tabId, gid) {
  // v1.0.5：登录且有编辑权限即可编辑，不再要求先进入编辑模式（也不再弹底部提示）
  if (!CAN_EDIT || !USER_PERMS.edit) { toast('当前账号没有编辑权限'); return; }
  var t = tabId ? findTab(tabId) : null;
  _ie.tabId = t ? t.id : '';
  _ie.isNew = !t;
  _ie.gid = (t && t.group) || gid || '';

  ieEl('ieTitle').textContent = t ? '编辑图标' : '添加图标';
  ieEl('ieName').value = t ? (t.name || '') : '';
  // v1.0.1：内外网双地址（功能开启时显示双栏，否则单栏）
  var netOn = !!(CONFIG && CONFIG.netMode && CONFIG.netMode.enabled);
  var single = ieEl('ieUrlSingleWrap'), dual = ieEl('ieUrlDualWrap');
  if (single) single.style.display = netOn ? 'none' : '';
  if (dual) dual.style.display = netOn ? '' : 'none';
  if (netOn) {
    ieEl('ieUrlLan').value = t ? (t.urlLan || t.url || '') : '';
    ieEl('ieUrlWan').value = t ? (t.urlWan || t.url || '') : '';
  } else {
    ieEl('ieUrl').value = t ? (t.url || '') : '';
  }
  ieEl('ieIcon').value = t ? (t.icon || '') : '';

  var st = (CONFIG && CONFIG.style) || {};
  var custom = !!(t && (t.iconBg || (t.iconBgOpacity != null && t.iconBgOpacity >= 0)));
  ieEl('ieBgOn').checked = custom;
  ieEl('ieBg').value = (t && t.iconBg) || st.iconBg || '#ffffff';
  var op = (t && t.iconBgOpacity != null && t.iconBgOpacity >= 0)
    ? t.iconBgOpacity : (st.iconBgOpacity == null ? 22 : st.iconBgOpacity);
  ieEl('ieBgOp').value = String(op);

  var sel = ieEl('ieGroup');
  sel.innerHTML = '<option value="">（不分组）</option>' + (PAGE.groups || []).map(function (g) {
    return '<option value="' + esc(g.id) + '">' + esc(g.name) + '</option>';
  }).join('');
  sel.value = _ie.gid;

  ieEl('ieDel').style.display = t ? '' : 'none';
  ieEl('ieHint').textContent = t ? '' : '选一个预设图标，填好名称与网址后点保存即可放到桌面';

  var box = ieEl('iePresets');
  var list = presetList();
  box.innerHTML = list.length
    ? list.map(function (p, i) {
        return '<button class="p" type="button" data-p="' + i + '" title="' + esc(p.name) + '">' +
          '<img src="' + esc(p.url) + '" alt="" loading="lazy" />' +
          '<span>' + esc(p.name) + '</span></button>';
      }).join('')
    : '<div class="ie-hint" style="padding:10px;">还没有预设图标，去控制台「预设管理」里加几个</div>';
  Array.prototype.forEach.call(box.querySelectorAll('[data-p]'), function (b) {
    b.onclick = function () {
      var p = list[parseInt(b.dataset.p, 10)];
      if (!p) return;
      ieEl('ieIcon').value = p.url;
      if (!ieEl('ieName').value.trim()) ieEl('ieName').value = p.name;
      iePaint();
      var netOnNow = !!(CONFIG && CONFIG.netMode && CONFIG.netMode.enabled);
      ieEl(netOnNow ? 'ieUrlLan' : 'ieUrl').focus();
    };
  });

  iePaint();
  ieEl('ieModal').classList.add('show');
  ieEl('ieModal').setAttribute('aria-hidden', 'false');
  setTimeout(function () { if (_ie.isNew) ieEl('ieName').focus(); }, 120);
}
function closeIconEditor() {
  var m = ieEl('ieModal');
  if (!m) return;
  m.classList.remove('show');
  m.setAttribute('aria-hidden', 'true');
}
function applyTabResult(j) {
  if (!j) return;
  if (Array.isArray(j.tabs)) PAGE.tabs = j.tabs;
  if (Array.isArray(j.groups)) PAGE.groups = j.groups;
  if (Array.isArray(j.order)) { PAGE.layout = PAGE.layout || {}; PAGE.layout.order = j.order; }
  refreshBoard();
  if (_goGid && document.getElementById('groupOverlay').classList.contains('show')) openGroupView(_goGid);
}
function saveIconEditor() {
  var name = ieEl('ieName').value.trim().slice(0, 20);
  var icon = ieEl('ieIcon').value.trim();
  if (!name) { ieEl('ieHint').textContent = '请填写名称'; ieEl('ieName').focus(); return; }
  if (icon && !/^(https?:\/\/|\/|data:image\/)/i.test(icon)) icon = '';
  var netOn = !!(CONFIG && CONFIG.netMode && CONFIG.netMode.enabled);
  var urlLan, urlWan, url;
  var norm = function (v) { v = String(v || '').trim(); if (v && !/^(https?:\/\/|\/)/i.test(v)) v = 'https://' + v; return v.slice(0, 800); };
  if (netOn) {
    urlLan = norm(ieEl('ieUrlLan').value);
    urlWan = norm(ieEl('ieUrlWan').value);
    if (!urlLan && !urlWan) { ieEl('ieHint').textContent = '内外网地址至少填一项'; (ieEl('ieUrlLan') || ieEl('ieUrlWan')).focus(); return; }
    url = urlWan || urlLan;
  } else {
    url = norm(ieEl('ieUrl').value);
    urlLan = url; urlWan = url;
  }
  var on = ieEl('ieBgOn').checked;
  var op = parseInt(ieEl('ieBgOp').value, 10);
  if (isNaN(op)) op = 22;
  var body = {
    pageId: PAGE.id,
    action: _ie.isNew ? 'add' : 'update',
    tab: {
      id: _ie.tabId, name: name, url: url, urlLan: urlLan, urlWan: urlWan, icon: icon,
      group: ieEl('ieGroup').value || '',
      iconBg: on ? ieEl('ieBg').value : '',
      iconBgOpacity: on ? op : -1
    }
  };
  var btn = ieEl('ieSave');
  btn.disabled = true;
  var oldTabIds = _ie.isNew ? (PAGE.tabs || []).map(function (t) { return t.id; }) : null;
  fetch('/api/tabs', { method: 'POST', headers: adminHeaders(), body: JSON.stringify(scopeField(body)) })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      btn.disabled = false;
      if (!j || !j.ok) { ieEl('ieHint').textContent = (j && j.error) || '保存失败'; return; }
      // v1.0.12：新增图标落在右键点击的位置（先写坐标再重绘，避免默认排到队尾乱跳）
      if (_ie.isNew && oldTabIds) {
        var nt = (j.tabs || []).filter(function (t) { return oldTabIds.indexOf(t.id) === -1; })[0];
        if (nt) placeNewAtCtx('t:' + nt.id, 1, 1);
      }
      applyTabResult(j);
      closeIconEditor();
      toast(_ie.isNew ? '已添加图标' : '已保存');
    })
    .catch(function () { btn.disabled = false; ieEl('ieHint').textContent = '保存失败（网络错误）'; });
}
function deleteIcon() {
  if (!_ie.tabId) return;
  var t = findTab(_ie.tabId);
  if (!confirm('删除图标「' + ((t && t.name) || '') + '」？')) return;
  fetch('/api/tabs', {
    method: 'POST', headers: adminHeaders(),
    body: JSON.stringify(scopeField({ pageId: PAGE.id, action: 'delete', tab: { id: _ie.tabId } }))
  }).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) { ieEl('ieHint').textContent = (j && j.error) || '删除失败'; return; }
    applyTabResult(j);
    closeIconEditor();
    toast('已删除');
  }).catch(function () { ieEl('ieHint').textContent = '删除失败（网络错误）'; });
}
function initIconEditor() {
  var m = ieEl('ieModal');
  if (!m) return;
  ieEl('ieClose').onclick = closeIconEditor;
  ieEl('ieSave').onclick = saveIconEditor;
  ieEl('ieDel').onclick = deleteIcon;
  m.addEventListener('click', function (e) { if (e.target === m) closeIconEditor(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && m.classList.contains('show')) closeIconEditor();
  });
  ['ieName', 'ieIcon'].forEach(function (k) {
    ieEl(k).addEventListener('input', iePaint);
  });
  ieEl('ieBgOn').addEventListener('change', iePaint);
  ieEl('ieBg').addEventListener('input', iePaint);
  ieEl('ieBgOp').addEventListener('input', iePaint);
  ieEl('ieName').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveIconEditor(); } });
  ieEl('ieUrl').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveIconEditor(); } });
  ['ieUrlLan', 'ieUrlWan'].forEach(function (k) {
    if (ieEl(k)) ieEl(k).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveIconEditor(); } });
  });
}

// ---------- v1.0.4：小组件右键弹窗编辑（单个实例） ----------
var _we = { wid: '' };
var WE_FONTS = [
  { v: '', n: '跟随类型默认' },
  { v: 'PingFang SC', n: '苹方' },
  { v: 'Microsoft YaHei', n: '微软雅黑' },
  { v: 'SimHei', n: '黑体' },
  { v: 'SimSun', n: '宋体' },
  { v: 'Georgia, serif', n: '衬线 / Georgia' },
  { v: 'ui-monospace, Menlo, Consolas, monospace', n: '等宽' }
];
var WE_WEIGHTS = [
  { v: '', n: '跟随类型默认' }, { v: 300, n: '细 300' }, { v: 400, n: '常规 400' },
  { v: 500, n: '中等 500' }, { v: 600, n: '加粗 600' }, { v: 700, n: '特粗 700' }
];
var WE_EFFECTS = [
  { v: 'none', n: '跟随类型默认' }, { v: 'none2', n: '无特效' },
  { v: 'glow', n: '柔光' }, { v: 'shadow', n: '投影' }, { v: 'neon', n: '霓虹' }
];
function weEl(id) { return document.getElementById(id); }
function findWidget(id) {
  return (PAGE.widgets || []).filter(function (w) { return w && w.id === id; })[0] || null;
}
function weFillSel(sel, list, cur) {
  sel.innerHTML = list.map(function (o) {
    return '<option value="' + esc(o.v) + '"' + (String(o.v) === String(cur == null ? '' : cur) ? ' selected' : '') + '>' + esc(o.n) + '</option>';
  }).join('');
}
function weSyncColor(colorInput, hexInput, val) {
  if (val) { colorInput.value = val; hexInput.value = val; }
  else { hexInput.value = ''; colorInput.value = '#000000'; } // v1.0.7：未设置时归位到默认黑，配合 hexOf 当作「未填」
}
// 「特效」下拉里用 none2 表示「显式无特效」，存库时还原成 none
function weEffectVal() {
  var v = weEl('weEffect').value;
  return v === 'none2' ? 'none' : v;
}
// v1.0.12：把「跟随」选项 / 输入框的占位符动态标注成当前实际生效的参数
function weSetFollowOpt(sel, suffix) {
  var o = sel && sel.querySelector('option[value=""]');
  if (!o) return;
  o.textContent = o.textContent.split('（当前')[0] + (suffix ? '（当前：' + suffix + '）' : '');
}
function weFollowNotes(w, eff) {
  var fxName = { glow: '柔光', shadow: '投影', neon: '霓虹' };
  weSetFollowOpt(weEl('weFont'), eff.fontFamily || '全局字体');
  weSetFollowOpt(weEl('weWeight'), '字重 ' + (eff.fontWeight || 400));
  weSetFollowOpt(weEl('weEffect'), eff.effect && eff.effect !== 'none' ? (fxName[eff.effect] || eff.effect) : '无特效');
  var shO = weEl('weShadow') && weEl('weShadow').querySelector('option[value=""]');
  if (shO) shO.textContent = '跟随（当前：' + (typeof eff.shadow === 'number' ? ['无阴影', '浅阴影', '中阴影', '深阴影'][eff.shadow] : '全局阴影') + '）';
  weEl('weFontSize').placeholder = eff.fontSize ? '当前 ' + eff.fontSize + 'px' : '跟随';
  weEl('weBlur').placeholder = (parseInt(eff.blur, 10) >= 0) ? '当前 ' + eff.blur + 'px' : '全局毛玻璃';
  weEl('weRadius').placeholder = (parseInt(eff.radius, 10) >= 0) ? '当前 ' + eff.radius + 'px' : '全局圆角';
  var parts = [];
  if (eff.color) parts.push('颜色 ' + eff.color);
  if (eff.bg) parts.push('背景 ' + eff.bg + ' @ ' + (eff.bgOpacity == null ? 14 : eff.bgOpacity) + '%');
  if (eff.border) parts.push('外框 ' + eff.border + ' @ ' + (eff.borderOpacity == null ? 100 : eff.borderOpacity) + '%');
  parts.push('圆角 ' + (parseInt(eff.radius, 10) >= 0 ? eff.radius + 'px' : '全局'));
  var fh = weEl('weFollowHint');
  if (fh) fh.textContent = '当前生效：' + parts.join(' · ');
}
// v1.0.12：待办清单编辑行（勾选 + 文本 + 删除）
function weTodoRow(text, done) {
  var row = document.createElement('div');
  row.className = 'we-todo-row';
  row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:5px';
  var chk = document.createElement('input');
  chk.type = 'checkbox'; chk.className = 'wt-done'; chk.checked = !!done;
  chk.style.cssText = 'width:16px;height:16px;flex:0 0 auto';
  var t = document.createElement('input');
  t.type = 'text'; t.className = 'wt-txt'; t.placeholder = '待办内容（留空删除）'; t.maxLength = 60;
  t.style.cssText = 'flex:1;min-width:0;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#fff;font-size:13px';
  t.value = String(text || '');
  var del = document.createElement('button');
  del.type = 'button'; del.className = 'ie-btn ghost sm wt-del'; del.textContent = '删';
  del.style.cssText = 'flex:0 0 auto;padding:4px 9px';
  del.onclick = function () { row.parentNode.removeChild(row); };
  row.appendChild(chk); row.appendChild(t); row.appendChild(del);
  return row;
}
function renderWeTodos(list) {
  var box = weEl('weTodos');
  if (!box) return;
  box.innerHTML = '';
  (list || []).forEach(function (td) { box.appendChild(weTodoRow(td && td.text, td && td.done)); });
}
function openWidgetEditor(wid) {
  if (!CAN_EDIT || !USER_PERMS.edit) { toast('当前账号没有编辑权限'); return; }
  var w = findWidget(wid); if (!w) return;
  _we.wid = wid;
  var eff = effectiveStyle(w);
  var st = w.style || {};
  weEl('weTitle').textContent = '编辑小组件：' + (WIDGET_NAMES[w.type] || w.type);
  weEl('weName').value = w.name || '';
  weEl('weNameOn').checked = (st.showName === true || st.showName === false) ? st.showName : (eff.showName !== false);
  var spanOpts = '';
  for (var c = 1; c <= 16; c++) spanOpts += '<option value="' + c + '"' + ((parseInt(w.span, 10) || 4) === c ? ' selected' : '') + '>' + c + ' 列</option>';
  weEl('weSpan').innerHTML = spanOpts;
  var rowOpts = '';
  for (var r = 1; r <= 8; r++) rowOpts += '<option value="' + r + '"' + ((parseInt(w.rowSpan, 10) || 2) === r ? ' selected' : '') + '>' + r + ' 行</option>';
  weEl('weRowSpan').innerHTML = rowOpts;
  var isImg = w.type === 'image';
  weEl('weImageWrap').style.display = isImg ? '' : 'none';
  if (isImg) {
    weEl('weImage').value = w.image || '';
    weEl('weLink').value = w.link || '';
  }
  // v1.0.10：倒数日的标题与目标日期
  var isCd = w.type === 'countdown';
  weEl('weCdWrap').style.display = isCd ? '' : 'none';
  if (isCd) {
    weEl('weCdTitle').value = w.title || '';
    weEl('weCdDate').value = String(w.target || '').slice(0, 10);
  }
  // v1.0.12：纪念日志数 / 待办清单 / 公告栏 / 每日一言
  var isAn = w.type === 'anniv';
  weEl('weAnWrap').style.display = isAn ? '' : 'none';
  if (isAn) {
    weEl('weAnTitle').value = w.title || '';
    weEl('weAnDate').value = String(w.target || '').slice(0, 10);
  }
  var isTodo = w.type === 'todo';
  weEl('weTodoWrap').style.display = isTodo ? '' : 'none';
  if (isTodo) renderWeTodos(Array.isArray(w.todos) ? w.todos : []);
  var isNotice = w.type === 'notice';
  weEl('weNoticeWrap').style.display = isNotice ? '' : 'none';
  if (isNotice) {
    weEl('weNoticeTitle').value = w.title || '';
    weEl('weNoticeText').value = String(w.text || '');
  }
  var isQuote = w.type === 'quote';
  weEl('weQuoteWrap').style.display = isQuote ? '' : 'none';
  if (isQuote) {
    weEl('weQuoteText').value = String(w.text || '');
    weEl('weQuoteAuthor').value = String(w.author || '');
  }
  weFillSel(weEl('weFont'), WE_FONTS, st.fontFamily || '');
  weFillSel(weEl('weWeight'), WE_WEIGHTS, parseInt(st.fontWeight, 10) >= 100 ? st.fontWeight : '');
  // 特效：实例填了 glow/shadow/neon → 直接选；填了 none 且类型默认有特效 → 选「无特效」
  var effFx = st.effect && st.effect !== 'none' ? st.effect : (st.effect === 'none' && eff.effect && eff.effect !== 'none' ? 'none2' : '');
  weFillSel(weEl('weEffect'), WE_EFFECTS, effFx);
  weSyncColor(weEl('weColor'), weEl('weColorHex'), st.color || '');
  weSyncColor(weEl('weBg'), weEl('weBgHex'), st.bg || '');
  weEl('weBgOp').value = st.bg ? (st.bgOpacity == null ? 14 : st.bgOpacity) : (eff.bgOpacity == null ? 14 : eff.bgOpacity);
  weEl('weBgOpVal').textContent = weEl('weBgOp').value + '%';
  weSyncColor(weEl('weBorder'), weEl('weBorderHex'), st.border || '');
  weEl('weBorderOp').value = st.border ? ((st.borderOpacity == null || st.borderOpacity < 0) ? 100 : st.borderOpacity) : (eff.border ? (eff.borderOpacity == null ? 100 : eff.borderOpacity) : 100);
  weEl('weBorderOpVal').textContent = weEl('weBorderOp').value + '%';
  weEl('weFontSize').value = parseInt(st.fontSize, 10) >= 10 ? st.fontSize : '';
  weEl('weBlur').value = parseInt(st.blur, 10) >= 0 ? st.blur : '';
  weEl('weRadius').value = parseInt(st.radius, 10) >= 0 ? st.radius : '';
  // v1.0.5：阴影档位；时钟类型用「字号缩放」替代 px 字号
  var shv = parseInt(st.shadow, 10);
  weEl('weShadow').value = (shv >= 0 && shv <= 3) ? String(shv) : '';
  var isClock = w.type === 'clock';
  weEl('weScaleWrap').style.display = isClock ? '' : 'none';
  weEl('weFontSize').parentNode.style.display = isClock ? 'none' : '';
  weEl('weScale').value = isClock && parseInt(st.scale, 10) >= 30 ? parseInt(st.scale, 10) : '';
  // v1.0.5：多图轮播编辑（控制台「小组件实例」模块已删除，移到这里）
  if (isImg) {
    weEl('weScroll').checked = !!w.scroll;
    weEl('weInterval').value = Math.max(1, Math.min(60, parseInt(w.scrollInterval, 10) || 4));
    renderWeImgs(Array.isArray(w.images) ? w.images : []);
  }
  weEl('weHint').textContent = '';
  weFollowNotes(w, eff); // v1.0.12：「跟随」选项标注当前实际生效的参数
  var m = weEl('weModal');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
}
function closeWidgetEditor() {
  var m = weEl('weModal');
  m.classList.remove('show');
  m.setAttribute('aria-hidden', 'true');
  _we.wid = '';
}
function saveWidgetEditor() {
  var w = findWidget(_we.wid);
  if (!w) { closeWidgetEditor(); return; }
  function num(el, lo, hi, dflt) {
    var v = parseInt(el.value, 10);
    if (isNaN(v)) return dflt;
    return Math.max(lo, Math.min(hi, v));
  }
  function hexOf(input, hexInput, orig) {
    var v = String(hexInput.value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
    // 只点了取色器没填 hex 也认；但取色器的默认 #000000 在「原本未设置」时不算填写
    //（v1.0.7 修复：一打开弹窗就保存会莫名带出黑色外框 / 黑色背景）
    var iv = String(input.value || '').toLowerCase();
    if (/^#[0-9a-fA-F]{6}$/.test(iv)) {
      if (!orig && iv === '#000000') return '';
      return iv;
    }
    return '';
  }
  var wStyle0 = w.style || {};
  var st = {
    fontFamily: weEl('weFont').value || '',
    fontWeight: parseInt(weEl('weWeight').value, 10) >= 100 ? parseInt(weEl('weWeight').value, 10) : 0,
    fontSize: num(weEl('weFontSize'), 10, 40, 0),
    color: hexOf(weEl('weColor'), weEl('weColorHex'), wStyle0.color || ''),
    bg: hexOf(weEl('weBg'), weEl('weBgHex'), wStyle0.bg || ''),
    bgOpacity: Math.max(0, Math.min(100, parseInt(weEl('weBgOp').value, 10) || 0)),
    blur: weEl('weBlur').value === '' ? -1 : num(weEl('weBlur'), 0, 40, -1),
    radius: weEl('weRadius').value === '' ? -1 : num(weEl('weRadius'), 0, 40, -1),
    effect: weEffectVal() || 'none',
    border: hexOf(weEl('weBorder'), weEl('weBorderHex'), wStyle0.border || ''),
    borderOpacity: weEl('weBorder').value || weEl('weBorderHex').value
      ? Math.max(0, Math.min(100, parseInt(weEl('weBorderOp').value, 10) || 0)) : -1,
    shadow: weEl('weShadow').value === '' ? -1 : num(weEl('weShadow'), 0, 3, -1),
    scale: w.type === 'clock' ? (weEl('weScale').value === '' ? 0 : num(weEl('weScale'), 30, 100, 0)) : 0,
    showName: !!weEl('weNameOn').checked
  };
  // v1.0.5：多图轮播收集（有地址的行才算）
  var imgs = [];
  Array.prototype.forEach.call(weEl('weImgs').children, function (row) {
    var u = String(row.querySelector('.wi-url').value || '').trim();
    if (u) imgs.push({ url: u, link: String(row.querySelector('.wi-link').value || '').trim() });
  });
  var list = (PAGE.widgets || []).map(function (o) {
    var n = {}; Object.keys(o).forEach(function (k) { n[k] = o[k]; });
    if (n.id === w.id) {
      n.name = weEl('weName').value.trim().slice(0, 40);
      n.span = Math.max(1, Math.min(16, parseInt(weEl('weSpan').value, 10) || 4));
      n.rowSpan = Math.max(1, Math.min(8, parseInt(weEl('weRowSpan').value, 10) || 2));
      if (w.type === 'image') {
        n.image = weEl('weImage').value.trim();
        n.link = weEl('weLink').value.trim();
        n.images = imgs;
        n.scroll = !!weEl('weScroll').checked;
        n.scrollInterval = Math.max(1, Math.min(60, parseInt(weEl('weInterval').value, 10) || 4));
      }
      if (w.type === 'countdown') {
        n.title = weEl('weCdTitle').value.trim().slice(0, 60);
        n.target = String(weEl('weCdDate').value || '').trim();
      }
      // v1.0.12：纪念日志数 / 待办清单 / 公告栏 / 每日一言
      if (w.type === 'anniv') {
        n.title = weEl('weAnTitle').value.trim().slice(0, 60);
        n.target = String(weEl('weAnDate').value || '').trim();
      }
      if (w.type === 'todo') {
        var tds = [];
        Array.prototype.forEach.call(weEl('weTodos').children, function (row) {
          var txt = String(row.querySelector('.wt-txt').value || '').trim();
          if (txt) tds.push({ text: txt, done: !!row.querySelector('.wt-done').checked });
        });
        n.todos = tds;
      }
      if (w.type === 'notice') {
        n.title = weEl('weNoticeTitle').value.trim().slice(0, 20);
        n.text = String(weEl('weNoticeText').value || '').slice(0, 2000);
      }
      if (w.type === 'quote') {
        n.text = String(weEl('weQuoteText').value || '').trim().slice(0, 200);
        n.author = weEl('weQuoteAuthor').value.trim().slice(0, 30);
      }
      n.style = st;
    }
    return n;
  });
  saveWidgets(list).then(function (j) {
    if (j && j.ok) {
      PAGE.widgets = j.widgets || list;
      if (j.order) PAGE.layout.order = j.order;
      closeWidgetEditor();
      refreshBoard();
      toast('小组件已保存');
    } else {
      weEl('weHint').textContent = '保存失败（请重新登录）';
    }
  }).catch(function () { weEl('weHint').textContent = '保存失败（网络错误）'; });
}
function initWidgetEditor() {
  var m = weEl('weModal');
  if (!m) return;
  weEl('weClose').onclick = closeWidgetEditor;
  weEl('weSave').onclick = saveWidgetEditor;
  m.addEventListener('click', function (e) { if (e.target === m) closeWidgetEditor(); });
  weEl('weBgOp').addEventListener('input', function () { weEl('weBgOpVal').textContent = weEl('weBgOp').value + '%'; });
  weEl('weBorderOp').addEventListener('input', function () { weEl('weBorderOpVal').textContent = weEl('weBorderOp').value + '%'; });
  weEl('weColor').addEventListener('input', function () { weEl('weColorHex').value = weEl('weColor').value; });
  weEl('weBg').addEventListener('input', function () { weEl('weBgHex').value = weEl('weBg').value; });
  weEl('weBorder').addEventListener('input', function () { weEl('weBorderHex').value = weEl('weBorder').value; });
  // v1.0.5：多图轮播「+ 添加图片」
  weEl('weImgAdd').onclick = function () { weEl('weImgs').appendChild(weImgRow('', '')); };
  // v1.0.12：待办「+ 添加待办」
  var todoAdd = weEl('weTodoAdd');
  if (todoAdd) todoAdd.onclick = function () { weEl('weTodos').appendChild(weTodoRow('', false)); };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && m.classList.contains('show')) closeWidgetEditor();
  });
}
// v1.0.5：多图轮播行（URL + 跳转 + 删除）
function weImgRow(url, link) {
  var row = document.createElement('div');
  row.className = 'we-img-row';
  row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:5px';
  var u = document.createElement('input');
  u.type = 'text'; u.className = 'wi-url'; u.placeholder = '图片地址 https://...';
  u.style.cssText = 'flex:2;min-width:0;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#fff;font-size:13px';
  u.value = String(url || '');
  var l = document.createElement('input');
  l.type = 'text'; l.className = 'wi-link'; l.placeholder = '点击跳转（留空不可点）';
  l.style.cssText = 'flex:1;min-width:0;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#fff;font-size:13px';
  l.value = String(link || '');
  var del = document.createElement('button');
  del.type = 'button'; del.textContent = '✕'; del.title = '删除这张图';
  del.style.cssText = 'flex:0 0 auto;width:26px;height:26px;border-radius:8px;border:1px solid rgba(255,120,120,.4);background:rgba(255,80,80,.15);color:#ff9c9c;cursor:pointer';
  del.onclick = function () { row.parentNode.removeChild(row); };
  row.appendChild(u); row.appendChild(l); row.appendChild(del);
  return row;
}
function renderWeImgs(imgs) {
  var box = weEl('weImgs');
  box.innerHTML = '';
  (imgs || []).forEach(function (im) {
    if (im && String(im.url || '').trim()) box.appendChild(weImgRow(im.url, im.link));
  });
}

// ---------- v1.0.7：分组右键编辑弹层（名称 / 显示开关 / 独立样式） ----------
var _ge = { gid: '' };
function geEl(id) { return document.getElementById(id); }
function findGroup(id) {
  return (PAGE.groups || []).filter(function (g) { return g && g.id === id; })[0] || null;
}
function openGroupStyleEditor(gid) {
  if (!CAN_EDIT || !USER_PERMS.edit) { toast('当前账号没有编辑权限'); return; }
  var g = findGroup(gid); if (!g) return;
  _ge.gid = gid;
  var st = g.style || {};
  geEl('geTitle').textContent = '编辑分组：' + (g.name || '新建分组');
  geEl('geName').value = g.name || '';
  geEl('geNameOn').checked = st.showName !== false;
  geEl('geEffect').value = st.effect && st.effect !== 'none' ? st.effect : (st.effect === 'none' ? 'none2' : '');
  var shv = parseInt(st.shadow, 10);
  geEl('geShadow').value = (shv >= 0 && shv <= 3) ? String(shv) : '';
  weSyncColor(geEl('geBg'), geEl('geBgHex'), st.bg || '');
  geEl('geBgOp').value = st.bg ? (st.bgOpacity == null ? 14 : st.bgOpacity) : 14;
  geEl('geBgOpVal').textContent = geEl('geBgOp').value + '%';
  weSyncColor(geEl('geBorder'), geEl('geBorderHex'), st.border || '');
  var bop = (st.borderOpacity == null || st.borderOpacity < 0) ? 100 : st.borderOpacity;
  geEl('geBorderOp').value = st.border ? bop : 100;
  geEl('geBorderOpVal').textContent = geEl('geBorderOp').value + '%';
  geEl('geBlur').value = parseInt(st.blur, 10) >= 0 ? st.blur : '';
  geEl('geRadius').value = parseInt(st.radius, 10) >= 0 ? st.radius : '';
  geEl('geGap').value = parseInt((g.style || {}).gap, 10) >= 0 ? g.style.gap : '';
  geEl('geHint').textContent = '';
  var m = geEl('geModal');
  m.classList.add('show');
  m.setAttribute('aria-hidden', 'false');
}
function closeGroupStyleEditor() {
  var m = geEl('geModal');
  if (!m) return;
  m.classList.remove('show');
  m.setAttribute('aria-hidden', 'true');
  _ge.gid = '';
}
function saveGroupStyleEditor() {
  var g = findGroup(_ge.gid);
  if (!g) { closeGroupStyleEditor(); return; }
  function num(el, lo, hi, dflt) {
    var v = parseInt(el.value, 10);
    if (isNaN(v)) return dflt;
    return Math.max(lo, Math.min(hi, v));
  }
  function hexOf(input, hexInput, orig) {
    var v = String(hexInput.value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
    var iv = String(input.value || '').toLowerCase();
    if (/^#[0-9a-fA-F]{6}$/.test(iv)) {
      if (!orig && iv === '#000000') return ''; // 取色器默认黑 = 未设置
      return iv;
    }
    return '';
  }
  var st = {
    fontFamily: '', fontWeight: 0, fontSize: 0, color: '',
    bg: hexOf(geEl('geBg'), geEl('geBgHex'), (g.style && g.style.bg) || ''),
    bgOpacity: Math.max(0, Math.min(100, parseInt(geEl('geBgOp').value, 10) || 0)),
    blur: geEl('geBlur').value === '' ? -1 : num(geEl('geBlur'), 0, 40, -1),
    radius: geEl('geRadius').value === '' ? -1 : num(geEl('geRadius'), 0, 40, -1),
    gap: geEl('geGap').value === '' ? -1 : num(geEl('geGap'), 0, 24, -1),
    effect: (function () { var v = geEl('geEffect').value; return v === 'none2' ? 'none' : (v || 'none'); })(),
    border: hexOf(geEl('geBorder'), geEl('geBorderHex'), (g.style && g.style.border) || ''),
    borderOpacity: geEl('geBorder').value || geEl('geBorderHex').value
      ? Math.max(0, Math.min(100, parseInt(geEl('geBorderOp').value, 10) || 0)) : -1,
    shadow: geEl('geShadow').value === '' ? -1 : num(geEl('geShadow'), 0, 3, -1),
    scale: 0,
    showName: !!geEl('geNameOn').checked
  };
  var newName = geEl('geName').value.trim().slice(0, 40);
  var list = (PAGE.groups || []).map(function (o) {
    var n = {}; Object.keys(o).forEach(function (k) { n[k] = o[k]; });
    if (n.id === g.id) { n.name = newName || n.name; n.style = st; }
    return n;
  });
  PAGE.groups = list;
  saveGroups({ groups: list.map(function (x) {
    return { id: x.id, name: x.name, span: x.span, rowSpan: x.rowSpan, style: x.style || {} };
  }) }).then(function (j) {
    if (j && j.ok) {
      PAGE.groups = j.groups;
      closeGroupStyleEditor();
      refreshBoard();
      toast('分组样式已保存');
    } else geEl('geHint').textContent = '保存失败（请重新登录）';
  }).catch(function () { geEl('geHint').textContent = '保存失败（网络错误）'; });
}
function initGroupStyleEditor() {
  var m = geEl('geModal');
  if (!m) return;
  geEl('geClose').onclick = closeGroupStyleEditor;
  geEl('geSave').onclick = saveGroupStyleEditor;
  m.addEventListener('click', function (e) { if (e.target === m) closeGroupStyleEditor(); });
  geEl('geBgOp').addEventListener('input', function () { geEl('geBgOpVal').textContent = geEl('geBgOp').value + '%'; });
  geEl('geBorderOp').addEventListener('input', function () { geEl('geBorderOpVal').textContent = geEl('geBorderOp').value + '%'; });
  geEl('geBg').addEventListener('input', function () { geEl('geBgHex').value = geEl('geBg').value; });
  geEl('geBorder').addEventListener('input', function () { geEl('geBorderHex').value = geEl('geBorder').value; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && m.classList.contains('show')) closeGroupStyleEditor();
  });
}

// ---------- v1.0：开站指引（首页新手引导） ----------
function homeTourSteps(me) {
  var steps = [
    {
      sel: '#themeBtn', pad: 8, radius: 999,
      title: '日间 / 夜间，一键切换',
      desc: '左上角这颗按钮随时切样式。想固定时段（比如 19:00 后自动进夜间）或让日间 / 夜间各用一套背景与文字颜色，去控制台「<b>站点与样式 → 主题模式</b>」。'
    },
    {
      sel: '#searchForm', pad: 6,
      title: '搜索就在手边',
      desc: '点搜索框左边的图标可切换<b>百度 / 必应 / Google / 搜狗 / 360</b>，用哪几个、默认用哪个，都在控制台「<b>搜索引擎</b>」里增删。'
    },
    {
      sel: '#board .board-item.widget', pad: 8,
      title: '日历 / 天气 / 图片轮播',
      desc: '小组件可以多个实例、自由摆放。<b>右键组件</b>能调整大小，内容与控制台「<b>小组件</b>」页对应（天气可指定城市、图片可多图轮播并各自配跳转）。'
    },
    {
      sel: '#board .board-item.tab', pad: 8,
      title: '图标：右键有更多操作',
      desc: '右键图标可以<b>直接打开 / 新标签页后台打开 / 复制链接</b>；空白处右键能添加图标。登录后开启编辑模式，还能拖动排序、把两个图标叠在一起建成分组。'
    },
    {
      sel: me ? '#avatarBtn' : '#loginBtn', pad: 8, radius: 999,
      title: me ? '头像进控制台' : '登录后才能真正拥有它',
      desc: me
        ? '点头像进入控制台：分页面、小组件、标签、主题、备份都在里面，改完即刻生效。'
        : '默认账号 <b>admin / OnlyTab</b>，登录后点左上角头像进控制台，把图标、背景、组件换成你自己的。'
    }
  ];
  // v1.0.1：功能开启时，紧跟主题按钮后加一步内外网说明
  if (CONFIG && CONFIG.netMode && CONFIG.netMode.enabled) {
    steps.splice(1, 0, {
      sel: '#netModeBtn', pad: 8, radius: 999,
      title: '内外网一键切换（新）',
      desc: '这颗按钮在<b>局域网 / 公网 / 自动</b>间循环：在家自动用内网地址、在外用公网地址。标签配了两套网址才能生效，配置与判据都在控制台「<b>内外网自适应</b>」页。右键按钮可记住当前网络。'
    });
  }
  // 手机端没有常驻的角落按钮组，最后一步改成「打开控制台」
  if (window.innerWidth <= 760) {
    steps[steps.length - 1].sel = '#themeBtn';
    steps[steps.length - 1].title = '从左上角开始';
    steps[steps.length - 1].desc = me
      ? '点左上角的样式按钮可切换昼夜；控制台入口在头像里。'
      : '点左上角可以切换昼夜样式；登录后（admin / OnlyTab）即可进控制台改成你自己的。';
  }
  return steps;
}

function initHomeTour(me) {
  if (!window.OnlyTabTour || EDIT_MODE) return;
  var g = (CONFIG && CONFIG.guide) || {};
  var mode = g.home || 'first';
  var force = /[?&]tour=1/.test(location.search);
  if (!force) {
    if (mode === 'off') return;
    try {
      if (mode === 'always') {
        if (sessionStorage.getItem('onlytab_tour_home:done') === '1') return;
      } else if (localStorage.getItem('onlytab_tour_home') === '1') return;
    } catch (e) {}
  }
  setTimeout(function () {
    if (EDIT_MODE) return;
    window.OnlyTabTour.start(homeTourSteps(me), {
      kicker: '开站指引',
      doneText: '开始使用',
      key: mode === 'always' ? '' : 'onlytab_tour_home',
      onDone: function () {
        if (mode === 'always') { try { sessionStorage.setItem('onlytab_tour_home:done', '1'); } catch (e) {} }
      }
    });
  }, 1000);
}

// ---------- 启动 ----------
async function boot() {
  tickClock();
  setInterval(tickClock, 1000);

  // v0.7：先确认登录态。管理员看公开页，普通用户登录后换成自己的分页面
  var me = null;
  var token = '';
  try { token = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || ''; } catch (e) {}
  if (token) {
    try {
      var mr = await fetch('/api/me', { headers: { 'x-admin-token': token } });
      if (mr.ok) {
        me = await mr.json();
        CAN_EDIT = true;
        // v1.0.3：普通用户可被管理员单独关闭编辑 / 上传权限
        if (me.perms) USER_PERMS = { edit: me.perms.edit !== false, upload: me.perms.upload !== false };
      }
      else if (mr.status === 401) {
        try { sessionStorage.removeItem('onlytab_admin_token'); localStorage.removeItem('onlytab_admin_token'); } catch (e) {}
      }
    } catch (e) { CAN_EDIT = false; }
  }

  try {
    CONFIG = await (await fetch('/api/config', {
      headers: token ? { 'x-admin-token': token } : {}
    })).json();
  } catch (e) { CONFIG = null; }
  if (!CONFIG) CONFIG = { site: {}, search: { engines: [] }, weather: {}, pages: [] };
  if (!CONFIG.style) CONFIG.style = {};
  // v1.0.11：icons+ 适配配置（服务端下发，token 只在图片 URL 中出现）
  if (window.IconPlusUI) window.IconPlusUI.configure(CONFIG.iconsplus);
  // v0.8：访客公开页与登录用户各用一份本地记忆，避免同名分页面互相串页
  SCOPE_TAG = me ? (me.role === 'admin' ? 'admin' : 'u:' + String(me.user || 'user')) : 'guest';
  NET_RESULT = netGetLastResult(); // 首屏就按上次结果渲染链接，异步判定有变化再刷新
  PAGE_KEY = 'onlytab_page:' + (me ? String(me.user || 'user') : 'guest');
  if (me && Array.isArray(me.pages) && me.pages.length) {
    CONFIG.pages = me.pages;
    CONFIG.guestMode = false;
    if (me.role === 'user') document.body.classList.add('role-user');
  }
  // v1.0.10：作用域编辑 —— 我的页容器备份 + 管理员加载访客公开页容器
  MINE_PAGES = CONFIG.pages;
  document.body.classList.toggle('role-admin', !!(me && me.role === 'admin'));
  if (me && me.role === 'admin' && CONFIG.guest && Array.isArray(CONFIG.guest.pages)) {
    GUEST_PAGES = CONFIG.guest.pages;
  }
  if (!Array.isArray(CONFIG.pages) || !CONFIG.pages.length) {
    CONFIG.pages = [{ id: 'p1', name: '首页', icon: 'preset:home', tabs: [], widgets: [], groups: [], layout: { order: [] } }];
  }
  PAGE = pickPage(CONFIG);
  if (!Array.isArray(PAGE.tabs)) PAGE.tabs = [];
  if (!Array.isArray(PAGE.widgets)) PAGE.widgets = [];
  if (!Array.isArray(PAGE.groups)) PAGE.groups = [];
  if (!PAGE.layout) PAGE.layout = { order: [] };
  PAGE.tabs.forEach(function (t, i) { if (!t.id) t.id = 't' + (i + 1); });

  // v1.0：未登录 + 站点允许「访客可调整」→ 可拖排 / 缩放（只写本机缓存）
  GUEST_EDIT = !CAN_EDIT && !!(CONFIG.site && CONFIG.site.guestEdit);
  if (GUEST_EDIT) document.body.classList.add('guest-edit');
  applyLocalSizes();

  if (CAN_EDIT) document.body.classList.add('can-edit');
  document.documentElement.classList.toggle('has-session', !!me);

  applyCustomCss(CONFIG);
  initTheme(CONFIG);          // v0.11：先定当前主题（日间/夜间），背景与颜色再据此渲染
  applyBackground(CONFIG);
  applyStyle(CONFIG);
  initSearch(CONFIG);
  renderPageRail();
  renderBoard();
  applyMobileLimit();
  applyPosToDOM();   // v1.0.3：自由摆放坐标（首次加载会把现有布局迁移成网格坐标）
  syncTopClock();    // v1.0.3：boot 里必须同步一次顶部隐藏，否则首次加载顶栏不隐藏
  initBoardInteractions();
  initCornerActions(me);
  initNetMode();          // v1.0.1：内外网模式（拉取判据 → 判定 → 刷新标签链接）
  initPageRail();
  initPageWheel();
  initPageSwipe(); // v1.0.5：手机端左右滑动切换分页面
  initScrollFx();
  initGroupOverlay();
  initIconEditor();
  initWidgetEditor(); // v1.0.4：小组件右键弹窗编辑
  // v1.0.11：图标 / 图片编辑弹层里的 icons+ 域名匹配行
  if (window.IconPlusUI) window.IconPlusUI.bindAll(document, function (u, d, row, err) {
    if (err) toast(err); else toast('已匹配 icons+ 图标：' + d);
  });
  initGroupStyleEditor(); // v1.0.7：分组右键样式/名称弹窗
  swBind();          // v1.0.10：秒表/计时器按钮与拖动隔离
  initRailMenu();    // v1.0.10：分页面按钮右键菜单
  initEditScopeSel(); // v1.0.10：编辑横幅作用域/页面下拉
  renderWeather();
  renderCalendar();
  initCarousels();
  renderFooter(CONFIG);
  initHomeTour(me);

  // v1.0.12：控制台「分页面 → 编辑这一页」跳转 —— 切到对应页并自动开启编辑模式
  try {
    var eg = JSON.parse(localStorage.getItem('onlytab_edit_goto') || 'null');
    if (eg && eg.pageId && Date.now() - (eg.ts || 0) < 60000) {
      localStorage.removeItem('onlytab_edit_goto');
      if (CAN_EDIT && USER_PERMS.edit) {
        if (eg.scope === 'guest' && HOME_SCOPE !== 'guest') setHomeScope('guest');
        if (!PAGE || eg.pageId !== PAGE.id) switchPage(eg.pageId);
        if (!EDIT_MODE) toggleEdit();
        toast('正在编辑「' + ((PAGE && PAGE.name) || eg.pageId) + '」，改完记得在控制台点保存');
      }
    }
  } catch (e) {}

  var t = null;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () {
      applyWidgetSpans(); applyMobileLimit(); relayoutGroups(); renderPageRail();
      applyPosToDOM(); // 尺寸变化后坐标需按新列数重新钳制
      fitClockWidgets(); // v1.0.5：时钟字号随窗口重算
    }, 140);
  });
  // v1.0.5：字体加载完成后字号测量才准，补一次撑满
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitClockWidgets(); scheduleFitClock(); });
}

boot();
