'use strict';

var TOKEN = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || '';
var CURRENT_USER = '';
var MY_ROLE = 'admin'; // v0.7：admin | user
var MY_AVATAR = '';    // v0.8：当前账号头像
var CONFIG = null;
// v0.8：管理员自己的分页面与访客公开页是两套独立数据
var MINE_PAGES = [];
var GUEST_PAGES = [];
var SCOPE = 'mine'; // mine | guest
var EP_SCOPE = 'mine'; // v0.9：EP 当前属于哪个作用域（避免两个作用域互相点亮「正在编辑」）
var REGS = [];      // v0.8：待审批注册

// 背景预设（5 个渐变方案）
var BG_PRESETS = [
  'linear-gradient(135deg,#1e3c72 0%,#2a5298 50%,#6dd5ed 100%)',
  'linear-gradient(135deg,#667eea 0%,#764ba2 100%)',
  'linear-gradient(135deg,#f6d365 0%,#fda085 100%)',
  'linear-gradient(135deg,#43e97b 0%,#38f9d7 100%)',
  'linear-gradient(135deg,#0f2027 0%,#203a43 50%,#2c5364 100%)'
];
var BG_PRESET_LABELS = ['深蓝', '紫粉', '日落', '薄荷', '暗夜'];
// v0.10：5 张本地壁纸（public/bg，随镜像一起打包，离线也能用）+ 3 张在线图床
// v0.10：全部换成本地壁纸（public/bg），不再依赖境外图床，国内网络也能秒开
var BG_IMAGES = ['/bg/dawn.jpg', '/bg/linen.jpg', '/bg/aurora.jpg', '/bg/dusk.jpg', '/bg/sakura.jpg', '/bg/ink.jpg', '/bg/nebula.jpg'];
var BG_IMAGE_LABELS = ['晨雾', '亚麻', '极光', '暮色', '樱粉', '水墨', '星云'];
// 预设图标：已保存到本地 public/icons，直接走 /icons/xxx.png，不再依赖图床
// v0.9：内置一套作为初始值，之后可在控制台里新增 / 修改 / 删除，结果存 config.presets
var BUILTIN_PRESETS = [
  { name: '百度', url: '/icons/baidu.png' },
  { name: 'Google', url: '/icons/google.png' },
  { name: 'GitHub', url: '/icons/github.png' },
  { name: '哔哩哔哩', url: '/icons/bilibili.png' },
  { name: 'YouTube', url: '/icons/youtube.png' },
  { name: 'ChatGPT', url: '/icons/chatgpt.png' },
  { name: 'DeepSeek', url: '/icons/deepseek.png' },
  { name: 'Claude', url: '/icons/claude.png' },
  { name: 'Gemini', url: '/icons/gemini.png' },
  { name: 'Notion', url: '/icons/notion.png' },
  { name: 'Telegram', url: '/icons/telegram.png' },
  { name: '豆瓣', url: '/icons/douban.png' },
  { name: '百度地图', url: '/icons/baidumap.png' },
  { name: 'CloudFlare', url: '/icons/cloudflare.png' },
  { name: 'Docker', url: '/icons/docker.png' },
  { name: 'HomeAssistant', url: '/icons/homeassistant.png' },
  { name: 'Vaultwarden', url: '/icons/vaultwarden.png' },
  { name: '天气', url: '/icons/weather.png' },
  { name: 'immich', url: '/icons/immich.png' },
  { name: 'Netflix', url: '/icons/netflix.png' },
  // v0.3 新增 43 个
  { name: 'Cursor', url: '/icons/cursor.png' },
  { name: 'Kimi', url: '/icons/kimi.png' },
  { name: '通义千问', url: '/icons/qwen.png' },
  { name: '豆包', url: '/icons/doubao.png' },
  { name: 'Grok', url: '/icons/grok.png' },
  { name: 'Manus', url: '/icons/manus.png' },
  { name: 'Perplexity', url: '/icons/perplexity.png' },
  { name: 'NVIDIA', url: '/icons/nvidia.png' },
  { name: 'HuggingFace', url: '/icons/huggingface.png' },
  { name: '魔搭', url: '/icons/modelscope.png' },
  { name: 'Ollama', url: '/icons/ollama.png' },
  { name: 'VS Code', url: '/icons/vscode.png' },
  { name: 'AWS', url: '/icons/aws.png' },
  { name: '阿里云', url: '/icons/aliyun.png' },
  { name: '腾讯云', url: '/icons/tencentcloud.png' },
  { name: '华为云', url: '/icons/huawei.png' },
  { name: '1Panel', url: '/icons/1panel.png' },
  { name: 'AList', url: '/icons/alist.png' },
  { name: 'AdGuard', url: '/icons/adguard.png' },
  { name: 'Emby', url: '/icons/emby.png' },
  { name: 'Jellyfin', url: '/icons/jellyfin.png' },
  { name: 'Gitea', url: '/icons/gitea.png' },
  { name: 'Grafana', url: '/icons/grafana.png' },
  { name: 'Nextcloud', url: '/icons/nextcloud.png' },
  { name: 'Node.js', url: '/icons/nodejs.png' },
  { name: 'Python', url: '/icons/python.png' },
  { name: 'PostgreSQL', url: '/icons/postgresql.png' },
  { name: 'MySQL', url: '/icons/mysql.png' },
  { name: '青龙', url: '/icons/qinglong.png' },
  { name: 'Uptime Kuma', url: '/icons/uptimekuma.png' },
  { name: 'Tailscale', url: '/icons/tailscale.png' },
  { name: 'RustDesk', url: '/icons/rustdesk.png' },
  { name: 'WordPress', url: '/icons/wordpress.png' },
  { name: 'qBittorrent', url: '/icons/qbittorrent.png' },
  { name: '飞牛 NAS', url: '/icons/fnos.png' },
  { name: '绿联 NAS', url: '/icons/ugos.png' },
  { name: '群晖', url: '/icons/synology.png' },
  { name: 'OpenWrt', url: '/icons/openwrt.png' },
  { name: 'Ubuntu', url: '/icons/ubuntu.png' },
  { name: '115网盘', url: '/icons/115.png' },
  { name: 'PayPal', url: '/icons/paypal.png' },
  { name: 'FlowUs', url: '/icons/flowus.png' },
  { name: '哪吒监控', url: '/icons/nezha.png' }
];
// 当前生效的预设图标库（可从 config.presets 覆盖）
var PRESET_ICONS = BUILTIN_PRESETS.slice();
function clonePresets(list) {
  return (Array.isArray(list) ? list : []).filter(function (p) { return p && p.name && p.url; })
    .map(function (p) { return { name: String(p.name), url: String(p.url) }; });
}
// 从服务端配置恢复预设图标库（空 = 用内置）
function syncPresetsFromConfig() {
  var list = (CONFIG && Array.isArray(CONFIG.presets)) ? clonePresets(CONFIG.presets) : [];
  PRESET_ICONS = list.length ? list : BUILTIN_PRESETS.slice();
}

// v0.10：字体候选（存的是完整 CSS font-family 栈，直接写进 --font-main / --font-time）
var FONT_MAIN = [
  ['系统默认（苹方 / 微软雅黑）', ''],
  ['微软雅黑 / 苹方', '"Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif'],
  ['思源黑体 / Noto Sans SC', '"Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'],
  ['苹方 PingFang SC（macOS 原生）', '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'],
  ['等线 DengXian（细净）', '"DengXian", "等线", "PingFang SC", "Microsoft YaHei", sans-serif'],
  ['宋体 / SimSun（衬线）', '"Songti SC", "SimSun", "宋体", "Noto Serif SC", Georgia, serif'],
  ['楷体 / Kaiti（手写感）', '"Kaiti SC", "KaiTi", "楷体", "STKaiti", serif'],
  ['仿宋 / FangSong', '"FangSong", "仿宋", "STFangsong", serif'],
  ['等宽 Consolas / JetBrains Mono', 'Consolas, "JetBrains Mono", "Cascadia Mono", "Courier New", monospace']
];
var FONT_TIME = [
  ['跟随整页字体', ''],
  ['细体 Segoe UI Light', '"Segoe UI Light", "Segoe UI", "Helvetica Neue", sans-serif'],
  ['Bahnschrift（数字科技感）', '"Bahnschrift", "DIN Alternate", "Segoe UI", sans-serif'],
  ['Arial Black（粗壮）', '"Arial Black", Arial, sans-serif'],
  ['Georgia（衬线）', '"Georgia", "Times New Roman", "Songti SC", serif'],
  ['Consolas（等宽数字）', 'Consolas, "SF Mono", "Courier New", monospace'],
  ['Impact（超粗）', 'Impact, "Arial Black", sans-serif']
];
// v1.0.11：「跟随系统 / 跟随全局 / 沿用站点」都把当前实际值写在括号里，避免看不懂跟随的是什么
function sysPrefersDark() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); }
  catch (e) { return false; }
}
function sysFontLabel() {
  var ua = String(navigator.userAgent || ''), pf = String(navigator.platform || '');
  if (/iPhone|iPad|iPod/i.test(ua)) return '苹方 PingFang SC';
  if (/Android/i.test(ua)) return '系统无衬线（Noto Sans）';
  if (/Mac/i.test(pf) || /Mac OS X/i.test(ua)) return '苹方 PingFang SC';
  if (/Windows/i.test(pf) || /Windows/i.test(ua)) return '微软雅黑 / Segoe UI';
  if (/Linux/i.test(pf)) return '系统无衬线（Noto Sans）';
  return '浏览器默认 sans-serif';
}
function mainFontLabel() {
  var v = ((CONFIG && CONFIG.style) || {}).fontFamily || '';
  for (var i = 0; i < FONT_MAIN.length; i++) if (FONT_MAIN[i][1] === v) return FONT_MAIN[i][0];
  return sysFontLabel();
}
function currentThemeTextLabel() {
  var t = themeCfg();
  var mode = t.mode || 'night';
  var side = mode === 'day' ? 'day' : mode === 'night' ? 'night'
    : (mode === 'auto' ? (sysPrefersDark() ? 'night' : 'day')
      : (typeof isDayTimeNow === 'function' ? (isDayTimeNow() ? 'day' : 'night') : 'night'));
  var s = (t[side] || {});
  return (side === 'day' ? '日间' : '夜间') + '文字色 ' + (s.textColor || '跟随全局');
}
function siteBgLabel() {
  var s = (CONFIG && CONFIG.site) || {};
  var m = s.bgMode || 'default';
  if (m === 'image') return '图片 ' + (s.bgImage || '未设置');
  if (m === 'grad') return '渐变 ' + (s.bgColor1 || '') + ' → ' + (s.bgColor2 || '');
  if (m === 'preset') return '预设壁纸 ' + (s.bgValue || '');
  return '默认渐变';
}
function sysHint(kind) {
  if (kind === 'theme') return '（当前系统：' + (sysPrefersDark() ? '深色' : '浅色') + '）';
  if (kind === 'sitebg') return '（当前：' + siteBgLabel() + '）';
  if (kind === 'sysfont') return '（当前系统：' + sysFontLabel() + '）';
  if (kind === 'mainfont') return '（当前：' + mainFontLabel() + '）';
  if (kind === 'themetext') return '（当前：' + currentThemeTextLabel() + '）';
  return '';
}
function refreshSysHints() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-syshint]'), function (el) {
    var hint = sysHint(el.getAttribute('data-syshint'));
    if (el.tagName === 'OPTION') {
      var base = el.getAttribute('data-sysbase');
      if (base === null) { base = el.textContent; el.setAttribute('data-sysbase', base); }
      el.textContent = base + ' ' + hint;
    } else {
      el.textContent = ' ' + hint;
    }
  });
  // 字体下拉的首项也随当前字体 / 系统变化
  var a = document.getElementById('styleFontMain'), b = document.getElementById('styleFontTime');
  if (a && a.options.length) a.options[0].textContent = '系统默认' + sysHint('sysfont');
  if (b && b.options.length) b.options[0].textContent = '跟随整页字体' + sysHint('mainfont');
}
function fillFontSelects() {
  var a = document.getElementById('styleFontMain');
  if (a && !a.options.length) {
    a.innerHTML = FONT_MAIN.map(function (f, i) {
      var label = !f[1] ? ('系统默认' + sysHint('sysfont')) : f[0];
      return '<option value="' + escapeAttr(f[1]) + '">' + escapeHtml(label) + '</option>';
    }).join('');
  }
  var b = document.getElementById('styleFontTime');
  if (b && !b.options.length) {
    b.innerHTML = FONT_TIME.map(function (f, i) {
      var label = !f[1] ? ('跟随整页字体' + sysHint('mainfont')) : f[0];
      return '<option value="' + escapeAttr(f[1]) + '">' + escapeHtml(label) + '</option>';
    }).join('');
  }
}
// 系统深浅色改变时即时刷新所有括号说明
try {
  var _schemeMq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  if (_schemeMq) {
    if (_schemeMq.addEventListener) _schemeMq.addEventListener('change', refreshSysHints);
    else if (_schemeMq.addListener) _schemeMq.addListener(refreshSysHints);
  }
} catch (e) {}

// 与服务端默认一致的兜底默认（用于「恢复默认」）
var DEFAULTS = {
  site: { title: 'OnlyTab', copyright: 'OnlyTab © 2026 Fromeverywhere', icp: '', police: '', policeIcon: true, background: '',
    bgMode: 'default', bgValue: '', bgColor1: '#1e3c72', bgColor2: '#6dd5ed', bgImage: '', bgBlur: 14,
    bgFxMode: 'none', bgFxIntensity: 8, customCss: '', guestEdit: false, allowMobileEdit: false },
  guide: { home: 'first', admin: 'first' },
  search: {
    defaultEngine: 'baidu',
    engines: [
      { key: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd={q}', icon: '/icons/baidu.png' },
      { key: 'bing', name: '必应', url: 'https://www.bing.com/search?q={q}', icon: '/icons/engine-bing.svg' },
      { key: 'google', name: 'Google', url: 'https://www.google.com/search?q={q}', icon: '/icons/google.png' },
      { key: 'sogou', name: '搜狗', url: 'https://www.sogou.com/web?query={q}', icon: '/icons/engine-sogou.svg' },
      { key: 'so', name: '360', url: 'https://www.so.com/s?q={q}', icon: '/icons/engine-360.svg' }
    ]
  },
  weather: { mode: 'auto', city: '', provider: 'chinaweather', qweatherPrivateKey: '', qweatherKid: '', qweatherProjectId: '' },
  // v1.0.11：icons+ 调用配置
  iconsplus: { base: 'https://icons.325hub.top', apiPath: '/api/icon', token: '', format: '' },
  style: { columns: 16, iconSize: 46, fontWeight: 400, showSeconds: true,
    timeFontWeight: 400, timeFontSize: 80, timeColor: '#ffffff', tabColor: '#ffffff',
    iconSpread: 3, mobileColumns: 4, mobileIconSize: 38,
    mobileTimeSize: 40, mobileTabFontSize: 12, mobileMaxTabs: 0,
    iconBg: '', iconBgOpacity: 22, fontFamily: '', timeFont: '',
    showWidgetName: true, showGroupName: true,
    theme: {
      mode: 'night', dayStart: '07:00', dayEnd: '19:00',
      day: { bgMode: 'image', bgImage: '/bg/dawn.jpg', bgColor1: '#f0f7ff', bgColor2: '#c2d7f0', textColor: '#16203a', panel: 'light' },
      night: { bgMode: 'inherit', bgImage: '', bgColor1: '#0f1b2d', bgColor2: '#1b3a5c', textColor: '', panel: 'dark' }
    } },
  layout: { order: [
    't:t1','t:t2','t:t3','t:t4','t:t5','t:t6','t:t7','t:t8','t:t9','t:t10','t:t11','t:t12',
    't:t13','t:t14','t:t15','t:t16','t:t17','t:t18','t:t19','t:t20','t:t21','t:t22','t:t23','t:t24',
    'w:weather','w:calendar','w:image'
  ], publicReorder: false, autoCompact: true },
  groups: [],
  widgets: [
    { id: 'weather', type: 'weather', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
    { id: 'calendar', type: 'calendar', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
    { id: 'image', type: 'image', span: 4, rowSpan: 2, image: 'https://picsum.photos/seed/onlytab-widget/800/420', link: '', images: [], scroll: false, scrollInterval: 4, style: {} }
  ],
  tabs: [
    { id: 't1', name: '百度', url: 'https://www.baidu.com', icon: '/icons/baidu.png' },
    { id: 't2', name: 'Google', url: 'https://www.google.com', icon: '/icons/google.png' },
    { id: 't3', name: 'GitHub', url: 'https://github.com', icon: '/icons/github.png' },
    { id: 't4', name: '哔哩哔哩', url: 'https://www.bilibili.com', icon: '/icons/bilibili.png' },
    { id: 't5', name: 'YouTube', url: 'https://www.youtube.com', icon: '/icons/youtube.png' },
    { id: 't6', name: 'ChatGPT', url: 'https://chatgpt.com', icon: '/icons/chatgpt.png' },
    { id: 't7', name: 'DeepSeek', url: 'https://www.deepseek.com', icon: '/icons/deepseek.png' },
    { id: 't8', name: 'Claude', url: 'https://claude.ai', icon: '/icons/claude.png' },
    { id: 't9', name: 'Gemini', url: 'https://gemini.google.com', icon: '/icons/gemini.png' },
    { id: 't10', name: 'Grok', url: 'https://grok.com', icon: '/icons/grok.png' },
    { id: 't11', name: '通义千问', url: 'https://tongyi.aliyun.com', icon: '/icons/qwen.png' },
    { id: 't12', name: '豆包', url: 'https://www.doubao.com', icon: '/icons/doubao.png' },
    { id: 't13', name: 'Kimi', url: 'https://www.kimi.com', icon: '/icons/kimi.png' },
    { id: 't14', name: 'Notion', url: 'https://www.notion.so', icon: '/icons/notion.png' },
    { id: 't15', name: 'Telegram', url: 'https://web.telegram.org', icon: '/icons/telegram.png' },
    { id: 't16', name: '豆瓣', url: 'https://www.douban.com', icon: '/icons/douban.png' },
    { id: 't17', name: '百度地图', url: 'https://map.baidu.com', icon: '/icons/baidumap.png' },
    { id: 't18', name: 'Cloudflare', url: 'https://dash.cloudflare.com', icon: '/icons/cloudflare.png' },
    { id: 't19', name: 'Docker', url: 'https://hub.docker.com', icon: '/icons/docker.png' },
    { id: 't20', name: 'GitHub Copilot', url: 'https://github.com/features/copilot', icon: '/icons/cursor.png' },
    { id: 't21', name: 'VS Code', url: 'https://code.visualstudio.com', icon: '/icons/vscode.png' },
    { id: 't22', name: 'Gitee', url: 'https://gitee.com', icon: '/icons/gitea.png' },
    { id: 't23', name: '飞牛 NAS', url: 'https://www.fnnas.com', icon: '/icons/fnos.png' },
    { id: 't24', name: '绿联 NAS', url: 'https://www.ugnas.com', icon: '/icons/ugos.png' }
  ]
};

// ---------- 子页面导航 ----------
// v0.10：面板式布局 —— 顶栏标题 / 副标题随菜单切换
var PAGE_META = {
  site: ['主题与样式', '主题预设、背景特效、站点标题、字号字体与布局'],
  iconsplus: ['icons+ 适配', 'icons+ 图标 API 域名、路径与只读调用 token'],
  search: ['搜索引擎', '默认引擎与自定义搜索链接'],
  pages: ['分页面', '像浏览器标签页一样分屏，访客公开页与我的分页面互不影响'],
  widgets: ['小组件', '类型默认样式（全局）——添加 / 编辑组件在首页右键操作，时钟默认全透明无阴影无名称'],
  tabs: ['标签清单', '逐条改名称与网址，图标颜色去首页编辑模式里改'],
  presets: ['预设管理', '预设图标库的增删改与 Excel 导入导出'],
  net: ['内外网自适应', '标签双地址、三态切换与自动判定（DDNS / IPv6 / 内网段）'],
  accounts: ['账号与用户', '登录账号、头像、注册审批与普通用户'],
  backup: ['备份与恢复', '配置导出导入与全局默认']
};
function switchPage(name) {
  Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) {
    b.classList.toggle('active', b.dataset.page === name);
  });
  Array.prototype.forEach.call(document.querySelectorAll('.page'), function (s) {
    s.classList.toggle('hidden', s.dataset.page !== name);
  });
  // v1.0.3：内外网页有自己的「保存网络设置」，隐藏底部全局保存栏，避免同屏两个保存按钮
  var sb = document.querySelector('.savebar');
  if (sb) sb.classList.toggle('hidden', name === 'net');
  var meta = PAGE_META[name] || ['控制台', ''];
  var t = document.getElementById('pageTitle');
  var sub = document.getElementById('pageSub');
  if (t) t.textContent = meta[0];
  if (sub) sub.textContent = meta[1];
  var c = document.querySelector('.content');
  if (c) c.scrollTop = 0;
  // 手机端：选完菜单项后自动收起抽屉
  document.body.classList.remove('side-open');
}
document.getElementById('nav').addEventListener('click', function (e) {
  var b = e.target.closest('.nav button');
  if (b) switchPage(b.dataset.page);
});

// 手机端左侧抽屉菜单：汉堡开合 / 遮罩关闭 / Esc 关闭
(function () {
  var menuBtn = document.getElementById('menuBtn');
  var mask = document.getElementById('sideMask');
  if (menuBtn) menuBtn.addEventListener('click', function () {
    document.body.classList.toggle('side-open');
  });
  if (mask) mask.addEventListener('click', function () {
    document.body.classList.remove('side-open');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.body.classList.remove('side-open');
  });
})();

// ---------- API ----------
async function api(path, method, body) {
  var headers = { 'Content-Type': 'application/json' };
  if (TOKEN) headers['x-admin-token'] = TOKEN;
  var opt = { method: method || 'GET', headers: headers };
  if (body !== undefined) opt.body = JSON.stringify(body);
  var res = await fetch(path, opt);
  if (res.status === 401) { showLogin(true); throw new Error('unauthorized'); }
  return res;
}
function showLogin(show) {
  // v0.7：控制台不再内置登录框，未登录统一跳转独立登录页
  if (show) goLogin();
}
function goLogin() {
  var next = '/admin';
  try { location.replace('/login?next=' + encodeURIComponent(next)); } catch (e) { location.href = '/login'; }
}

// v0.7：登录由 /login 页面完成，控制台只负责校验会话
async function doLogin() { goLogin(); }

// ---------- 修改账号 / 头像 ----------
function renderAccAvatar() {
  var box = document.getElementById('accAvatarPrev');
  if (!box) return;
  if (MY_AVATAR) {
    box.innerHTML = '<img src="' + escapeAttr(MY_AVATAR) + '" alt="" onerror="this.style.display=\'none\'">';
  } else {
    box.textContent = String(CURRENT_USER || '?').trim().charAt(0).toUpperCase();
  }
  var inp = document.getElementById('accAvatar');
  if (inp && document.activeElement !== inp) inp.value = MY_AVATAR;
}

document.getElementById('accBtn').onclick = async function () {
  var nu = document.getElementById('accUser').value.trim();
  var np = document.getElementById('accPass').value;
  var av = document.getElementById('accAvatar').value.trim();
  var status = document.getElementById('accStatus');
  status.style.color = '#dc2626';
  if (!nu) { status.textContent = '用户名不能为空'; return; }
  if (np && np.length < 6) { status.textContent = '密码至少 6 位'; return; }
  try {
    var j = await (await api('/api/account', 'POST', { user: nu, pass: np, avatar: av })).json();
    if (j.ok) {
      MY_AVATAR = j.avatar || '';
      CURRENT_USER = nu;
      renderAccAvatar();
      document.getElementById('accPass').value = '';
      if (j.relogin) {
        status.style.color = '#16a34a'; status.textContent = '已修改，请重新登录';
        TOKEN = '';
        try { sessionStorage.removeItem('onlytab_admin_token'); localStorage.removeItem('onlytab_admin_token'); } catch (e) {}
        setTimeout(function () { goLogin(); }, 900);
      } else {
        status.style.color = '#16a34a'; status.textContent = '账号设置已保存 ✓';
      }
    } else status.textContent = j.error || '修改失败';
  } catch (e) { status.textContent = '修改失败：' + e.message; }
};

(function bindAccAvatar() {
  var up = document.getElementById('accAvatarUp');
  var clr = document.getElementById('accAvatarClear');
  var file = document.getElementById('accAvatarFile');
  var inp = document.getElementById('accAvatar');
  if (inp) inp.oninput = function () { MY_AVATAR = inp.value.trim(); renderAccAvatarVisualOnly(); };
  function renderAccAvatarVisualOnly() {
    var box = document.getElementById('accAvatarPrev');
    if (!box) return;
    if (MY_AVATAR) box.innerHTML = '<img src="' + escapeAttr(MY_AVATAR) + '" alt="" onerror="this.style.display=\'none\'">';
    else box.textContent = String(CURRENT_USER || '?').trim().charAt(0).toUpperCase();
  }
  if (up && file) {
    up.onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      up.textContent = '上传中…';
      uploadFile(f).then(function (url) {
        MY_AVATAR = url;
        if (inp) inp.value = url;
        renderAccAvatarVisualOnly();
        up.textContent = '⬆ 上传图片';
        var st = document.getElementById('accStatus');
        if (st) { st.style.color = '#16a34a'; st.textContent = '头像已上传，点「保存账号设置」生效'; }
      }).catch(function (e) {
        up.textContent = '⬆ 上传图片';
        alert('上传失败：' + e.message);
      });
    };
  }
  if (clr) clr.onclick = function () {
    MY_AVATAR = '';
    if (inp) inp.value = '';
    renderAccAvatarVisualOnly();
    var st = document.getElementById('accStatus');
    if (st) { st.style.color = '#16a34a'; st.textContent = '已改为用户名首字，点「保存账号设置」生效'; }
  };
})();

// ---------- 上传 ----------
function uploadFile(file) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      api('/api/upload', 'POST', { filename: file.name, data: reader.result })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j.ok) resolve(j.url); else reject(new Error(j.error || 'upload failed')); })
        .catch(reject);
    };
    reader.onerror = function () { reject(new Error('read failed')); };
    reader.readAsDataURL(file);
  });
}
function bindUpload(btnId, fileId, onDone) {
  var btn = document.getElementById(btnId);
  var inp = document.getElementById(fileId);
  var original = btn.textContent;
  function handle(file) {
    if (!file) return;
    btn.textContent = '上传中…';
    uploadFile(file).then(function (url) {
      onDone(url); btn.textContent = '上传成功 ✓';
      setTimeout(function () { btn.textContent = original; }, 1800);
    }).catch(function (e) {
      btn.textContent = '上传失败'; alert('上传失败：' + e.message);
      setTimeout(function () { btn.textContent = original; }, 1800);
    });
  }
  btn.onclick = function (e) { e.stopPropagation(); inp.click(); };
  inp.onchange = function () { if (inp.files && inp.files[0]) handle(inp.files[0]); inp.value = ''; };
  var zone = document.getElementById('bgUploadZone');
  if (zone) {
    zone.addEventListener('click', function (e) { if (e.target.closest('button,img')) return; inp.click(); });
    zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('over'); });
    zone.addEventListener('drop', function (e) {
      e.preventDefault(); zone.classList.remove('over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]);
    });
  }
}

// ---------- 工具 ----------
function escapeAttr(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function move(arr, i, dir) { var j = i + dir; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
function normHex(v) {
  if (!v) return '';
  v = String(v).trim();
  if (/^#([0-9a-fA-F]{6})$/.test(v)) return v.toLowerCase();
  if (/^#([0-9a-fA-F]{3})$/.test(v)) return '#' + v.slice(1).split('').map(function (c) { return c + c; }).join('').toLowerCase();
  return '';
}
function toColorInput(v) { return normHex(v) || '#ffffff'; }
function clampNum(v, lo, hi, def) {
  var n = parseInt(v, 10);
  return isNaN(n) ? def : Math.max(lo, Math.min(hi, n));
}
function iconPreview(icon, name) {
  var letter = escapeHtml((name || '?').trim().charAt(0));
  if (icon && /^(http|\/|data:)/.test(icon)) {
    return '<img src="' + icon.replace(/"/g, '%22') + '" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display=\'none\';this.parentNode.textContent=\'' + letter + '\'">';
  }
  return letter;
}
function setStatus(msg, ok) {
  var s = document.getElementById('status');
  s.textContent = msg; s.style.color = ok ? '#16a34a' : '#dc2626';
  if (msg) setTimeout(function () { s.textContent = DIRTY ? '有未保存的修改' : ''; }, 3000);
}

// ---------- v0.5：居中提示 / 未保存提醒 / 退出登录 ----------
var DIRTY = false;
function markDirty() {
  DIRTY = true;
  var s = document.getElementById('status');
  if (s && !s.textContent) { s.textContent = '有未保存的修改'; s.style.color = '#d97706'; }
}
function clearDirty() {
  DIRTY = false;
  var s = document.getElementById('status');
  if (s) s.textContent = '';
}
function toastCenter(title, sub, isErr) {
  var box = document.getElementById('toastCenter');
  if (!box) return;
  document.getElementById('tcTitle').textContent = title || '保存成功';
  document.getElementById('tcSub').textContent = sub || '';
  box.classList.toggle('err', !!isErr);
  box.classList.add('show');
  clearTimeout(box._t);
  box._t = setTimeout(function () { box.classList.remove('show'); }, isErr ? 3400 : 1700);
}
// 任何表单改动都标记为「未保存」
document.addEventListener('input', function (e) {
  if (!e.target.closest || !e.target.closest('.admin')) return;
  if (e.target.id === 'loginUser' || e.target.id === 'loginPass') return;
  markDirty();
}, true);
document.addEventListener('change', function (e) {
  if (!e.target.closest || !e.target.closest('.admin')) return;
  if (e.target.id === 'loginUser' || e.target.id === 'loginPass') return;
  markDirty();
}, true);
window.addEventListener('beforeunload', function (e) {
  if (!DIRTY) return;
  e.preventDefault();
  e.returnValue = '有未保存的修改，确定离开？';
  return e.returnValue;
});

document.getElementById('homeBtn').onclick = function () {
  if (DIRTY && !confirm('有未保存的修改，仍要返回首页吗？')) return;
  DIRTY = false;
  window.location.href = '/';
};
document.getElementById('logoutBtn').onclick = async function () {
  if (DIRTY && !confirm('有未保存的修改，退出后不会保存，确定退出？')) return;
  try {
    await fetch('/api/logout', { method: 'POST', headers: { 'x-admin-token': TOKEN } });
  } catch (e) { /* 离线也允许本地退出 */ }
  TOKEN = ''; CURRENT_USER = '';
  try {
    sessionStorage.removeItem('onlytab_admin_token');
    localStorage.removeItem('onlytab_admin_token');
  } catch (e) {}
  clearDirty();
  // v0.8：退出登录回到主页（不再停留在控制台）
  window.location.replace('/');
};

// ---------- v0.5：分组 ----------
function groupOptions(cur) {
  var opts = '<option value="">（不分组）</option>';
  (EP.groups || []).forEach(function (g) {
    opts += '<option value="' + escapeAttr(g.id) + '"' + (cur === g.id ? ' selected' : '') + '>' + escapeHtml(g.name) + '</option>';
  });
  return opts;
}
function rebuildOrder() {
  var valid = topLevelIds();
  var order = ((EP.layout && EP.layout.order) || []).filter(function (x) { return valid.indexOf(x) > -1; });
  order = order.filter(function (x, i) { return order.indexOf(x) === i; });
  valid.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });
  EP.layout = EP.layout || {};
  EP.layout.order = order;
}
function renderGroupList() {
  var box = document.getElementById('groupList');
  if (!box) return;
  var gs = EP.groups || [];
  if (!gs.length) {
    box.innerHTML = '<div class="hint" style="font-size:12px;">还没有分组。到首页点左上角「编辑」，把两个图标拖到重叠即可新建分组（默认名「新建分组」）。</div>';
    return;
  }
  box.innerHTML = gs.map(function (g, i) {
    var mem = (EP.tabs || []).filter(function (t) { return t.group === g.id; });
    var sp = parseInt(g.span, 10) || 3, rs = parseInt(g.rowSpan, 10) || 2;
    var wSel = '', hSel = '';
    for (var w = 1; w <= 12; w++) wSel += '<option value="' + w + '"' + (w === sp ? ' selected' : '') + '>' + w + '</option>';
    for (var h = 1; h <= 6; h++) hSel += '<option value="' + h + '"' + (h === rs ? ' selected' : '') + '>' + h + '</option>';
    return '<div class="gedit">' +
      '<div class="ghd"><span class="gtag">' + escapeHtml(g.id) + '</span>' +
        '<input type="text" class="g-name" data-i="' + i + '" value="' + escapeAttr(g.name) + '" style="flex:1;padding:5px 8px;font-size:13px;">' +
        '<button class="btn danger sm" type="button" data-gdel="' + i + '">解散</button></div>' +
      '<div class="gsize"><span style="font-size:11.5px;color:#5b6b82;">所在分页面：<b style="color:#243b5e;">' + escapeHtml(EP.name || EP.id) + '</b></span>' +
        '<span style="font-size:11.5px;color:#5b6b82;">卡片</span>' +
        '<span style="font-size:11.5px;color:#5b6b82;">宽</span>' +
        '<select class="g-span" data-i="' + i + '">' + wSel + '</select>' +
        '<span style="font-size:11.5px;color:#5b6b82;">高</span>' +
        '<select class="g-rows" data-i="' + i + '">' + hSel + '</select>' +
        '<span style="font-size:11px;color:#8a9ab0;">（也可在首页编辑模式拖右下角缩放）</span></div>' +
      '<div class="gmems">' + (mem.length
        ? mem.map(function (t) { return escapeHtml(t.name || t.id); }).join(' · ') + '（' + mem.length + ' 个）'
        : '（空）') + '</div>' +
    '</div>';
  }).join('');
  box.querySelectorAll('.g-span').forEach(function (sel) {
    sel.onchange = function () {
      var g = EP.groups[+sel.dataset.i]; if (!g) return;
      g.span = Math.max(1, Math.min(12, parseInt(sel.value, 10) || 3));
      markDirty();
    };
  });
  box.querySelectorAll('.g-rows').forEach(function (sel) {
    sel.onchange = function () {
      var g = EP.groups[+sel.dataset.i]; if (!g) return;
      g.rowSpan = Math.max(1, Math.min(6, parseInt(sel.value, 10) || 2));
      markDirty();
    };
  });
  box.querySelectorAll('.g-name').forEach(function (inp) {
    inp.oninput = function () { EP.groups[+inp.dataset.i].name = inp.value; markDirty(); };
    // 失焦后刷新标签页里的分组下拉文案（改名不影响当前焦点）
    inp.onchange = function () { renderTabs(); };
  });
  box.querySelectorAll('[data-gdel]').forEach(function (b) {
    b.onclick = function () {
      var idx = +b.dataset.gdel;
      var g = EP.groups[idx];
      if (!g) return;
      if (!confirm('解散分组「' + g.name + '」？组内标签会回到首页正常排列。')) return;
      EP.tabs.forEach(function (t) { if (t.group === g.id) t.group = ''; });
      EP.groups.splice(idx, 1);
      rebuildOrder();
      renderAll();
      setStatus('分组已解散，点「保存」生效', true);
    };
  });
}

// ---------- 渲染：标签清单（v1.0.12：跨分页面 + 一行标注页面/分组 + 搜索/排序/筛选） ----------
var _tagFilter = { q: '', page: '', group: '', sort: 'default' };
function rebuildOrderFor(page) {
  var valid = (page.groups || []).map(function (g) { return 'g:' + g.id; })
    .concat((page.widgets || []).map(function (w) { return 'w:' + w.id; }))
    .concat((page.tabs || []).filter(function (t) { return !t.group; }).map(function (t) { return 't:' + t.id; }));
  var order = ((page.layout && page.layout.order) || []).filter(function (x) { return valid.indexOf(x) > -1; });
  order = order.filter(function (x, i) { return order.indexOf(x) === i; });
  valid.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });
  page.layout = page.layout || {};
  page.layout.order = order;
}
function renderTabs() {
  var box = document.getElementById('tabs');
  if (!box) return;
  var netOn = !!(CONFIG && CONFIG.netMode && CONFIG.netMode.enabled);
  // ---- 工具栏（搜索 / 排序 / 筛选） ----
  var pages = CONFIG.pages || [];
  var selPage = document.getElementById('tabFilterPage');
  if (selPage) {
    var curP = _tagFilter.page;
    selPage.innerHTML = '<option value="">全部分页面</option>' + pages.map(function (p) {
      return '<option value="' + escapeAttr(p.id) + '"' + (curP === p.id ? ' selected' : '') + '>' + escapeHtml(p.name || p.id) + '</option>';
    }).join('');
    selPage.onchange = function () { _tagFilter.page = selPage.value; renderTabs(); };
  }
  var allGroups = [];
  pages.forEach(function (p) { (p.groups || []).forEach(function (g) { allGroups.push({ key: p.id + '|' + g.id, label: (p.name || p.id) + ' · ' + (g.name || g.id) }); }); });
  var selGroup = document.getElementById('tabFilterGroup');
  if (selGroup) {
    var curG = _tagFilter.group;
    var has = allGroups.some(function (g) { return g.key === curG; });
    if (curG && curG !== '__none__' && !has) curG = _tagFilter.group = '';
    selGroup.innerHTML = '<option value="">全部分组</option><option value="__none__"' + (curG === '__none__' ? ' selected' : '') + '>（未分组）</option>' +
      allGroups.map(function (g) {
        return '<option value="' + escapeAttr(g.key) + '"' + (curG === g.key ? ' selected' : '') + '>' + escapeHtml(g.label) + '</option>';
      }).join('');
    selGroup.onchange = function () { _tagFilter.group = selGroup.value; renderTabs(); };
  }
  var selSort = document.getElementById('tabSort');
  if (selSort) selSort.onchange = function () { _tagFilter.sort = selSort.value; renderTabs(); };
  var inpQ = document.getElementById('tabSearch');
  if (inpQ) inpQ.oninput = function () { _tagFilter.q = inpQ.value.trim().toLowerCase(); renderTabs(); };
  // ---- 汇总所有分页面里的标签 ----
  var rows = [];
  pages.forEach(function (p) {
    var gname = {};
    (p.groups || []).forEach(function (g) { gname[g.id] = g.name || g.id; });
    (p.tabs || []).forEach(function (t, ti) { rows.push({ p: p, t: t, ti: ti, gname: gname[t.group] || '' }); });
  });
  // 筛选 + 搜索
  var q = _tagFilter.q;
  rows = rows.filter(function (r) {
    if (_tagFilter.page && r.p.id !== _tagFilter.page) return false;
    if (_tagFilter.group === '__none__' && r.t.group) return false;
    if (_tagFilter.group && _tagFilter.group !== '__none__' && (r.p.id + '|' + r.t.group) !== _tagFilter.group) return false;
    if (q && ((r.t.name || '').toLowerCase().indexOf(q) < 0 && String(r.t.url || '').toLowerCase().indexOf(q) < 0)) return false;
    return true;
  });
  // 排序
  if (_tagFilter.sort === 'name') rows.sort(function (a, b) { return String(a.t.name || '').localeCompare(String(b.t.name || ''), 'zh'); });
  else if (_tagFilter.sort === 'page') rows.sort(function (a, b) { return String(a.p.name || '').localeCompare(String(b.p.name || ''), 'zh') || String(a.t.name || '').localeCompare(String(b.t.name || ''), 'zh'); });
  else if (_tagFilter.sort === 'group') rows.sort(function (a, b) { return String(a.gname).localeCompare(String(b.gname), 'zh') || String(a.t.name || '').localeCompare(String(b.t.name || ''), 'zh'); });
  var cntEl = document.getElementById('tabCount');
  if (cntEl) {
    var total = 0; pages.forEach(function (p) { total += (p.tabs || []).length; });
    cntEl.textContent = rows.length === total ? ('共 ' + total + ' 个标签') : ('筛出 ' + rows.length + ' / ' + total + ' 个');
  }
  // ---- 渲染卡片 ----
  box.innerHTML = rows.map(function (r) {
    var i = r.ti;
    var urlInputs = netOn
      ? '<input type="text" placeholder="内网地址（在家用）" value="' + escapeAttr(r.t.urlLan || r.t.url || '') + '" data-r="' + r.p.id + '|' + i + '" class="t-url-lan" style="width:100%;margin-bottom:6px">' +
        '<input type="text" placeholder="公网地址（在外用）" value="' + escapeAttr(r.t.urlWan || r.t.url || '') + '" data-r="' + r.p.id + '|' + i + '" class="t-url-wan" style="width:100%;margin-bottom:6px">'
      : '<input type="text" placeholder="跳转 URL（https://...）" value="' + escapeAttr(r.t.url) + '" data-r="' + r.p.id + '|' + i + '" class="t-url" style="width:100%;margin-bottom:6px">';
    var gOpts = '<option value="">（不分组）</option>' + (r.p.groups || []).map(function (g) {
      return '<option value="' + escapeAttr(g.id) + '"' + (r.t.group === g.id ? ' selected' : '') + '>' + escapeHtml(g.name || g.id) + '</option>';
    }).join('');
    return '<div class="tedit">' +
      '<div class="trow">' +
        '<div class="ic">' + iconPreview(r.t.icon, r.t.name) + '</div>' +
        '<input type="text" placeholder="名称" value="' + escapeAttr(r.t.name) + '" data-r="' + r.p.id + '|' + i + '" class="t-name" style="flex:1">' +
      '</div>' +
      '<div class="tmeta" style="font-size:11.5px;color:#5b6b82;margin:2px 0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
        '分页面：<b>' + escapeHtml(r.p.name || r.p.id) + '</b> · 分组：<b>' + (r.gname ? escapeHtml(r.gname) : '（未分组）') + '</b>' +
      '</div>' +
      urlInputs +
      '<select class="t-group" data-r="' + r.p.id + '|' + i + '" style="width:100%;margin-bottom:6px">' + gOpts + '</select>' +
      '<div class="mini">' +
        '<button class="btn ghost sm" type="button" data-up="' + r.p.id + '|' + i + '">↑</button>' +
        '<button class="btn ghost sm" type="button" data-down="' + r.p.id + '|' + i + '">↓</button>' +
        '<button class="btn danger sm" type="button" data-del="' + r.p.id + '|' + i + '">删</button>' +
      '</div>' +
    '</div>';
  }).join('');
  // ---- 事件绑定（统一按 pageId|tabIndex 寻址） ----
  function findRow(key) {
    var sep = key.indexOf('|');
    var pid = key.slice(0, sep), idx = parseInt(key.slice(sep + 1), 10);
    var p = (CONFIG.pages || []).filter(function (x) { return x.id === pid; })[0];
    if (!p || !p.tabs || !p.tabs[idx]) return null;
    return { p: p, t: p.tabs[idx], i: idx };
  }
  box.querySelectorAll('.t-name').forEach(function (el) {
    el.oninput = function (e) {
      var r = findRow(el.dataset.r);
      if (!r) return;
      r.t.name = e.target.value;
      var card = el.closest('.tedit'), ic = card && card.querySelector('.ic');
      if (ic) ic.innerHTML = iconPreview(r.t.icon, r.t.name);
      markDirty();
    };
  });
  var u1 = box.querySelectorAll('.t-url');
  u1.forEach(function (el) { el.oninput = function (e) { var r = findRow(el.dataset.r); if (r) { r.t.url = e.target.value; markDirty(); } }; });
  box.querySelectorAll('.t-url-lan').forEach(function (el) {
    el.oninput = function (e) { var r = findRow(el.dataset.r); if (!r) return; r.t.urlLan = e.target.value; r.t.url = r.t.urlWan || r.t.urlLan || r.t.url; markDirty(); };
  });
  box.querySelectorAll('.t-url-wan').forEach(function (el) {
    el.oninput = function (e) { var r = findRow(el.dataset.r); if (!r) return; r.t.urlWan = e.target.value; r.t.url = r.t.urlWan || r.t.urlLan || r.t.url; markDirty(); };
  });
  box.querySelectorAll('.t-group').forEach(function (el) {
    el.onchange = function () {
      var r = findRow(el.dataset.r); if (!r) return;
      r.t.group = el.value;
      rebuildOrderFor(r.p);
      renderTabs(); renderGroupList();
      markDirty();
      setStatus(el.value ? '已加入分组，点「保存」生效' : '已移出分组，点「保存」生效', true);
    };
  });
  function moveTab(key, dir) {
    var r = findRow(key); if (!r) return;
    var j = r.i + dir;
    if (j < 0 || j >= r.p.tabs.length) return;
    var tmp = r.p.tabs[r.i]; r.p.tabs[r.i] = r.p.tabs[j]; r.p.tabs[j] = tmp;
    rebuildOrderFor(r.p);
    renderTabs(); markDirty();
  }
  box.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { moveTab(b.dataset.up, -1); }; });
  box.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { moveTab(b.dataset.down, 1); }; });
  box.querySelectorAll('[data-del]').forEach(function (b) {
    b.onclick = function () {
      var r = findRow(b.dataset.del); if (!r) return;
      r.p.tabs.splice(r.i, 1);
      rebuildOrderFor(r.p);
      renderTabs(); renderGroupList(); markDirty();
    };
  });
}

// ---------- 小组件标签 / 字体等公共定义（实例编辑已移到首页右键弹窗） ----------
var WIDGET_LABELS = { weather: '天气', calendar: '日历', image: '图片', clock: '时钟', search: '搜索框',
  countdown: '倒数日', clockAnalog: '表盘钟', clockDigital: '电子表钟', stopwatch: '秒表', timer: '计时器',
  todo: '待办清单', anniv: '纪念日志数', notice: '公告栏', quote: '每日一言' };
var FONT_CHOICES = [
  { v: '', n: '跟随全局' },
  { v: 'PingFang SC', n: '苹方' },
  { v: 'Microsoft YaHei', n: '微软雅黑' },
  { v: 'SimHei', n: '黑体' },
  { v: 'SimSun', n: '宋体' },
  { v: 'Georgia, serif', n: '衬线 / Georgia' },
  { v: 'ui-monospace, Menlo, Consolas, monospace', n: '等宽' }
];
var EFFECT_CHOICES = [
  { v: 'none', n: '无特效' }, { v: 'glow', n: '柔光' },
  { v: 'shadow', n: '投影' }, { v: 'neon', n: '霓虹' }
];
// v1.0.4：小组件「类型默认样式」面板 —— 全局生效，存 CONFIG.widgetDefaults[type]。
// 首页实例样式留空的字段跟随这里；实例可在首页右键弹窗里单独覆盖。
function typeDefaultStyleObj(t) {
  CONFIG.widgetDefaults = CONFIG.widgetDefaults || {};
  if (!CONFIG.widgetDefaults[t] || typeof CONFIG.widgetDefaults[t] !== 'object' || Array.isArray(CONFIG.widgetDefaults[t])) {
    CONFIG.widgetDefaults[t] = { fontFamily: '', fontWeight: 0, fontSize: 0, color: '', bg: '', bgOpacity: 14, blur: -1, radius: -1, effect: 'none', border: '', borderOpacity: -1, shadow: -1, scale: 0, showName: null };
  }
  return CONFIG.widgetDefaults[t];
}
function typeStyleBlockHtml(t) {
  var st = typeDefaultStyleObj(t);
  function sel(list, cur) {
    return list.map(function (o) {
      var n = o.n;
      if (o.v === '') n += sysHint('mainfont'); // 跟随全局 → 写明当前全局字体
      return '<option value="' + escapeAttr(o.v) + '"' + (String(o.v) === String(cur || '') ? ' selected' : '') + '>' + escapeHtml(n) + '</option>';
    }).join('');
  }
  var fw = parseInt(st.fontWeight, 10) || 0;
  var weightOpts = [{ v: 0, n: '跟随主题（当前：' + (((CONFIG && CONFIG.style) || {}).timeFontWeight || 400) + '）' }, { v: 300, n: '细 300' }, { v: 400, n: '常规 400' },
    { v: 500, n: '中等 500' }, { v: 600, n: '加粗 600' }, { v: 700, n: '特粗 700' }]
    .map(function (o) { return '<option value="' + o.v + '"' + (fw === o.v ? ' selected' : '') + '>' + o.n + '</option>'; }).join('');
  var color = st.color || '';
  var bg = st.bg || '';
  var border = st.border || '';
  var bgop = st.bgOpacity == null ? 14 : st.bgOpacity;
  var bop = (st.borderOpacity == null || st.borderOpacity < 0) ? 100 : st.borderOpacity;
  var blur = st.blur == null ? -1 : st.blur;
  var radius = st.radius == null ? -1 : st.radius;
  var followThemeHint = '留空=跟随主题 ' + sysHint('themetext');
  return '<div class="grid2" style="margin-top:8px;">' +
      '<div><label class="wlabel">字体</label><select class="td-font" data-t="' + t + '">' + sel(FONT_CHOICES, st.fontFamily || '') + '</select></div>' +
      '<div><label class="wlabel">字体颜色</label><div class="color-row">' +
        '<input type="color" class="td-color" data-t="' + t + '" value="' + (color || '#ffffff') + '">' +
        '<input type="text" class="td-color-hex" data-t="' + t + '" maxlength="7" value="' + escapeAttr(color) + '" placeholder="' + followThemeHint + '"></div></div>' +
    '</div>' +
    '<div class="grid3">' +
      '<div><label class="wlabel">字号 (px)</label><input type="number" class="td-size" data-t="' + t + '" min="10" max="40" step="1" value="' + (parseInt(st.fontSize, 10) || '') + '" placeholder="14"></div>' +
      '<div><label class="wlabel">粗细</label><select class="td-weight" data-t="' + t + '">' + weightOpts + '</select></div>' +
      '<div><label class="wlabel">圆角 (px)</label><input type="number" class="td-radius" data-t="' + t + '" min="0" max="40" step="1" value="' + (radius >= 0 ? radius : '') + '" placeholder="16"></div>' +
    '</div>' +
    '<div class="grid2">' +
      '<div><label class="wlabel">背景色</label><div class="color-row">' +
        '<input type="color" class="td-bg" data-t="' + t + '" value="' + (bg || '#1e3c72') + '">' +
        '<input type="text" class="td-bg-hex" data-t="' + t + '" maxlength="7" value="' + escapeAttr(bg) + '" placeholder="' + followThemeHint + '"></div></div>' +
      '<div><label class="wlabel">背景不透明度 %</label><div class="mini-row">' +
        '<input type="range" class="td-bgop" data-t="' + t + '" min="0" max="100" step="1" value="' + bgop + '">' +
        '<input type="number" class="td-bgop-num" data-t="' + t + '" min="0" max="100" step="1" value="' + bgop + '"></div></div>' +
    '</div>' +
    '<div class="grid2">' +
      '<div><label class="wlabel">外框颜色</label><div class="color-row">' +
        '<input type="color" class="td-border" data-t="' + t + '" value="' + (border || '#ffffff') + '">' +
        '<input type="text" class="td-border-hex" data-t="' + t + '" maxlength="7" value="' + escapeAttr(border) + '" placeholder="' + followThemeHint + '"></div></div>' +
      '<div><label class="wlabel">外框不透明度 %</label><div class="mini-row">' +
        '<input type="range" class="td-bop" data-t="' + t + '" min="0" max="100" step="1" value="' + bop + '">' +
        '<input type="number" class="td-bop-num" data-t="' + t + '" min="0" max="100" step="1" value="' + bop + '"></div></div>' +
    '</div>' +
    '<div class="grid2">' +
      '<div><label class="wlabel">毛玻璃 (px，0 = 清晰)</label><div class="mini-row">' +
        '<input type="range" class="td-blur" data-t="' + t + '" min="0" max="40" step="1" value="' + (blur >= 0 ? blur : 14) + '">' +
        '<input type="number" class="td-blur-num" data-t="' + t + '" min="0" max="40" step="1" value="' + (blur >= 0 ? blur : 14) + '"></div></div>' +
      '<div><label class="wlabel">特效</label><select class="td-effect" data-t="' + t + '">' + sel(EFFECT_CHOICES, st.effect || 'none') + '</select></div>' +
    '</div>' +
    '<div class="grid2">' +
      '<div><label class="wlabel">阴影档位</label><select class="td-shadow" data-t="' + t + '">' +
        [{ v: -1, n: '跟随（1.0.0 文字阴影）' }, { v: 0, n: '无阴影' }, { v: 1, n: '浅阴影' }, { v: 2, n: '中阴影' }, { v: 3, n: '深阴影' }]
          .map(function (o) { return '<option value="' + o.v + '"' + ((parseInt(st.shadow, 10) < 0 ? -1 : parseInt(st.shadow, 10)) === o.v ? ' selected' : '') + '>' + o.n + '</option>'; }).join('') +
      '</select></div>' +
      (t === 'clock' ? '<div><label class="wlabel">字号缩放 (%，100 = 自动撑满)</label><input type="number" class="td-scale" data-t="' + t + '" min="30" max="100" step="1" value="' + (parseInt(st.scale, 10) >= 30 ? parseInt(st.scale, 10) : '') + '" placeholder="100"></div>' : '') +
    '</div>' +
    '<div class="hint" style="font-size:11.5px;margin-top:6px;">留空 = 跟随主题；首页实例留空的字段跟随这里。时钟默认沿用 1.0.0 的特粗白字 + 文字阴影。改完点底部「保存」。</div>';
}
function bindTypeStyleBlock(scope, t) {
  var st = typeDefaultStyleObj(t);
  function q(cls) { return scope.querySelector('.' + cls + '[data-t="' + t + '"]'); }
  function dirty() { markDirty(); }
  var f = q('td-font'); if (f) f.onchange = function () { st.fontFamily = f.value; dirty(); };
  var c = q('td-color'), ch = q('td-color-hex');
  if (c && ch) {
    c.oninput = function () { ch.value = c.value; st.color = c.value; dirty(); };
    ch.oninput = function () { var n = normHex(ch.value); if (n) c.value = n; st.color = n || ''; dirty(); };
  }
  var sz = q('td-size'); if (sz) sz.oninput = function () { st.fontSize = parseInt(sz.value, 10) || 0; dirty(); };
  var wt = q('td-weight'); if (wt) wt.onchange = function () { st.fontWeight = parseInt(wt.value, 10) || 0; dirty(); };
  var rd = q('td-radius'); if (rd) rd.oninput = function () { st.radius = (rd.value === '' ? -1 : Math.max(0, Math.min(40, parseInt(rd.value, 10) || 0))); dirty(); };
  var b = q('td-bg'), bh = q('td-bg-hex');
  if (b && bh) {
    b.oninput = function () { bh.value = b.value; st.bg = b.value; dirty(); };
    bh.oninput = function () { var n = normHex(bh.value); if (n) b.value = n; st.bg = n || ''; dirty(); };
  }
  var bo = q('td-bgop'), bon = q('td-bgop-num');
  if (bo && bon) {
    bo.oninput = function () { bon.value = bo.value; st.bgOpacity = parseInt(bo.value, 10) || 0; dirty(); };
    bon.oninput = function () { var v = Math.max(0, Math.min(100, parseInt(bon.value, 10) || 0)); bo.value = v; st.bgOpacity = v; dirty(); };
  }
  var bd = q('td-border'), bdh = q('td-border-hex');
  if (bd && bdh) {
    bd.oninput = function () { bdh.value = bd.value; st.border = bd.value; if ((st.borderOpacity == null || st.borderOpacity < 0)) st.borderOpacity = 100; dirty(); };
    bdh.oninput = function () { var n = normHex(bdh.value); if (n) bd.value = n; st.border = n || ''; dirty(); };
  }
  var bop = q('td-bop'), bopn = q('td-bop-num');
  if (bop && bopn) {
    bop.oninput = function () { bopn.value = bop.value; st.borderOpacity = parseInt(bop.value, 10) || 0; dirty(); };
    bopn.oninput = function () { var v = Math.max(0, Math.min(100, parseInt(bopn.value, 10) || 0)); bop.value = v; st.borderOpacity = v; dirty(); };
  }
  var bl = q('td-blur'), bln = q('td-blur-num');
  if (bl && bln) {
    bl.oninput = function () { bln.value = bl.value; st.blur = parseInt(bl.value, 10) || 0; dirty(); };
    bln.oninput = function () { var v = Math.max(0, Math.min(40, parseInt(bln.value, 10) || 0)); bl.value = v; st.blur = v; dirty(); };
  }
  var ef = q('td-effect'); if (ef) ef.onchange = function () { st.effect = ef.value; dirty(); };
  var sh = q('td-shadow'); if (sh) sh.onchange = function () { st.shadow = parseInt(sh.value, 10); dirty(); };
  var sc = q('td-scale'); if (sc) sc.oninput = function () { st.scale = parseInt(sc.value, 10) || 0; dirty(); };
  var nm = q('td-name'); if (nm) nm.onchange = function () { st.showName = !!nm.checked; dirty(); };
}
function renderTypeDefaults() {
  var box = document.getElementById('typeDefaultsBox');
  if (!box) return;
  var card = document.getElementById('typeDefaultsCard');
  if (MY_ROLE !== 'admin') {
    if (card) card.style.display = 'none'; // 类型默认样式是全局配置，仅管理员可改
    return;
  }
  if (card) card.style.display = '';
  var TYPES = ['clock', 'clockDigital', 'clockAnalog', 'search', 'weather', 'calendar', 'image', 'countdown', 'todo', 'anniv', 'notice', 'quote', 'stopwatch', 'timer'];
  // v1.0.11：全部类型平铺成卡片，默认收起；点标题展开样式。展开状态记在 box.dataset.open
  // v1.0.12：标题右侧加实时缩略预览（按该类型默认样式渲染，改样式后重绘即更新）
  var openT = box.dataset.open || '';
  var counts = widgetTypeCounts();
  box.innerHTML = TYPES.map(function (t) {
    var st = typeDefaultStyleObj(t);
    var n = counts[t] || 0;
    var open = (t === openT);
    return '<div class="wedit td-card' + (open ? ' open' : '') + '" data-card="' + t + '">' +
      '<div class="whd td-card-hd" data-toggle="' + t + '" role="button" tabindex="0">' +
        '<div class="wtype">' + (WIDGET_LABELS[t] || t) +
          ' <span class="badge">已添加 ' + n + ' 个</span></div>' +
        '<div class="td-prev">' + tdPreviewHtml(t) + '</div>' +
        '<span class="td-arrow">' + (open ? '▾' : '▸') + '</span></div>' +
      '<div class="td-card-bd"' + (open ? '' : ' style="display:none"') + '>' +
        '<label style="margin:4px 0 2px;font-size:12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;">' +
        '<input type="checkbox" class="td-name" data-t="' + t + '"' + (st.showName === false ? '' : ' checked') + '> 显示名称</label>' +
        typeStyleBlockHtml(t) +
        '<div style="margin-top:10px;text-align:right;">' +
          '<button class="btn ghost sm" type="button" data-reset-type="' + t + '">恢复默认样式</button></div>' +
      '</div></div>';
  }).join('');
  // v1.0.12：天气组件设置（定位 / 城市 / 数据源 / 和风凭据）收进「天气」这张卡里；
  // 管理员视角下独立卡隐藏；非管理员（类型卡不可见）保留原来的独立天气卡
  var wcfg = document.getElementById('weatherCfg');
  var wcard = document.getElementById('weatherCard');
  var wbox = box.querySelector('[data-card="weather"] .td-card-bd');
  if (wcfg && wbox) {
    wbox.appendChild(wcfg);
    if (wcard) wcard.style.display = 'none';
  } else if (wcard) {
    wcard.style.display = '';
  }
  TYPES.forEach(function (t) {
    var card = box.querySelector('[data-card="' + t + '"]');
    if (!card) return;
    bindTypeStyleBlock(card, t);
    var hd = card.querySelector('[data-toggle="' + t + '"]');
    if (hd) hd.onclick = function () {
      var open = box.dataset.open === t;
      box.dataset.open = open ? '' : t;
      Array.prototype.forEach.call(box.querySelectorAll('.td-card'), function (c) {
        var ct = c.getAttribute('data-card');
        var isOpen = !open && ct === t;
        c.classList.toggle('open', isOpen);
        var bd = c.querySelector('.td-card-bd'), ar = c.querySelector('.td-arrow');
        if (bd) bd.style.display = isOpen ? '' : 'none';
        if (ar) ar.textContent = isOpen ? '▾' : '▸';
      });
    };
    var rb = card.querySelector('[data-reset-type="' + t + '"]');
    if (rb) rb.onclick = function () {
      if (!confirm('把「' + (WIDGET_LABELS[t] || t) + '」默认样式恢复为内置默认？点右下角保存后生效。')) return;
      delete CONFIG.widgetDefaults[t];
      typeDefaultStyleObj(t);
      markDirty();
      setStatus('「' + (WIDGET_LABELS[t] || t) + '」已恢复内置样式，点保存生效', true);
      renderTypeDefaults();
    };
  });
}
// v1.0.12：类型卡右侧的实时缩略预览 —— 按该类型当前默认样式渲染
function tdPreviewHtml(t) {
  var st = typeDefaultStyleObj(t);
  var css = [];
  if (st.bg) css.push('background:' + st.bg);
  if (st.border) css.push('border:1px solid ' + st.border);
  if (parseInt(st.radius, 10) >= 0) css.push('border-radius:' + st.radius + 'px');
  if (st.color) css.push('color:' + st.color);
  if (parseInt(st.fontWeight, 10) >= 100) css.push('font-weight:' + st.fontWeight);
  var num = function (s) { return String(s).replace(/[^0-9:.\-度天个已还有今]/g, ''); };
  var inner = '';
  switch (t) {
    case 'clock': inner = '<b style="font-size:26px;letter-spacing:.04em">14:08</b><small>11月23日 星期一</small>'; break;
    case 'clockDigital': inner = '<b style="font-family:ui-monospace,Consolas,monospace;font-size:22px;letter-spacing:.06em">21:47:05</b><small>2026-11-23 MON</small>'; break;
    case 'clockAnalog': inner = '<svg viewBox="0 0 40 40" style="width:44px;height:44px"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="2.5"/><line x1="20" y1="20" x2="20" y2="11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><line x1="20" y1="20" x2="27" y2="24" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="20" y1="20" x2="16" y2="30" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".8"/></svg>'; break;
    case 'search': inner = '<div style="display:flex;align-items:center;gap:6px;border:1px solid rgba(127,158,199,.5);border-radius:999px;padding:5px 10px;font-size:11px;opacity:.9"><span>🔍</span><span>输入关键词搜索…</span></div>'; break;
    case 'weather': inner = '<b style="font-size:24px">12°</b><small>多云 · 杭州<br>21/16° 东南风2级</small>'; break;
    case 'calendar': inner = '<b style="font-size:24px">23</b><small>2026年11月 · 三十</small>'; break;
    case 'image': inner = '<div style="width:100%;height:70%;border-radius:8px;background:linear-gradient(135deg,#3b82f6,#22d3ee);display:flex;align-items:center;justify-content:center;font-size:11px;opacity:.92">图片轮播</div>'; break;
    case 'countdown': inner = '<small>距离春节</small><b style="font-size:24px">86 天</b><small>2027-02-17</small>'; break;
    case 'todo': inner = '<div style="width:100%;display:flex;flex-direction:column;gap:4px;font-size:11px;text-align:left"><span>☑ 部署 v1.0.12</span><span>☐ 写周报</span><span>☐ 整理书签</span></div>'; break;
    case 'anniv': inner = '<small>上线日</small><b style="font-size:22px">已 365 天</b><small>2025-11-23</small>'; break;
    case 'notice': inner = '<div style="width:100%;text-align:left;font-size:11px;line-height:1.6"><b>📢 公告栏</b><br>· 周五 20:00 停机维护<br>· 新版已发布</div>'; break;
    case 'quote': inner = '<div style="width:100%;text-align:left;font-size:11px;line-height:1.6"><b style="font-size:16px">“</b>把喜欢的句子放在桌面上<br><span style="opacity:.7">—— 佚名</span></div>'; break;
    case 'stopwatch': inner = '<b style="font-family:ui-monospace,Consolas,monospace;font-size:22px">00:00.00</b><small>开始 · 清零</small>'; break;
    case 'timer': inner = '<b style="font-family:ui-monospace,Consolas,monospace;font-size:22px">05:00</b><small>开始 · 重置</small>'; break;
    default: inner = '<small>预览</small>';
  }
  return '<div class="td-prev-stage" style="' + css.join(';') + '">' + inner + '</div>';
}
// ---------- v1.0.11：各样式卡独立「恢复默认样式」 ----------
// 关键：恢复前先把所有表单当前值收进 CONFIG（readSite/readTheme 会读整页表单），
// 这样别的卡里「未保存的修改」不会被重绘冲掉；再只覆盖目标卡的字段并重绘全部表单。
function readAllFormsQuiet() {
  try { readSite(); } catch (e) {}
}
var RESET_CARD_FIELDS = {
  site: function (c, d) { ['title','copyright','icp','police','policeIcon','background','bgMode','bgValue','bgColor1','bgColor2','bgImage','bgBlur','bgFxMode','bgFxIntensity'].forEach(function (k) {
    if (d.site && d.site[k] !== undefined) c.site[k] = JSON.parse(JSON.stringify(d.site[k]));
  }); },
  theme: function (c, d) { c.style.theme = JSON.parse(JSON.stringify((d.style && d.style.theme) || THEME_FALLBACK)); },
  desktop: function (c, d) { ['columns','iconSize','fontWeight','showSeconds','tabColor','iconSpread','fontFamily','timeFont','iconBg','iconBgOpacity','showWidgetName','showGroupName'].forEach(function (k) {
    if (d.style && d.style[k] !== undefined) c.style[k] = JSON.parse(JSON.stringify(d.style[k]));
  }); },
  mobile: function (c, d) { ['mobileColumns','mobileIconSize','mobileTabFontSize','mobileMaxTabs'].forEach(function (k) {
    if (d.style && d.style[k] !== undefined) c.style[k] = JSON.parse(JSON.stringify(d.style[k]));
  }); },
  css: function (c, d) { c.site.customCss = ''; },
  bg: function (c, d) { ['background','bgMode','bgValue','bgColor1','bgColor2','bgImage','bgBlur','bgFxMode','bgFxIntensity'].forEach(function (k) {
    if (d.site && d.site[k] !== undefined) c.site[k] = JSON.parse(JSON.stringify(d.site[k]));
  }); },
  fx: function (c, d) { ['bgFxMode','bgFxIntensity','bgBlur'].forEach(function (k) {
    if (d.site && d.site[k] !== undefined) c.site[k] = JSON.parse(JSON.stringify(d.site[k]));
  }); },
  search: function (c, d) { c.search = JSON.parse(JSON.stringify(d.search)); },
  iconsplus: function (c, d) { c.iconsplus = JSON.parse(JSON.stringify(d.iconsplus)); }
};
function resetStyleCard(key, label) {
  if (!confirm('把「' + label + '」恢复为默认样式？其它框里未保存的修改会保留，点右下角「保存」后一起生效。')) return;
  readAllFormsQuiet();
  var fn = RESET_CARD_FIELDS[key];
  if (!fn) return;
  fn(CONFIG, DEFAULTS);
  if (key === 'iconsplus' && window.IconPlusUI) window.IconPlusUI.configure(CONFIG.iconsplus);
  renderAll();
  if (window.IconPlusUI) window.IconPlusUI.bindAll(document, ipMatchNotice);
  markDirty();
  setStatus('「' + label + '」已恢复默认，点右下角保存生效', true);
}
function injectResetButtons() {
  var CARDS = [
    ['站点与底部信息', 'site', '站点与底部信息'],
    ['主题模式', 'theme', '主题模式'],
    ['样式 · 桌面端', 'desktop', '桌面端样式'],
    ['样式 · 手机端', 'mobile', '手机端样式'],
    ['自定义 CSS', 'css', '自定义 CSS'],
    ['背景模式', 'bg', '背景模式'],
    ['背景整图特效', 'fx', '背景特效'],
    ['搜索引擎', 'search', '搜索引擎'],
    ['icons+', 'iconsplus', 'icons+ 适配']
  ];
  Array.prototype.forEach.call(document.querySelectorAll('.card'), function (card) {
    var h2 = card.querySelector('h2');
    if (!h2 || h2.querySelector('.card-reset')) return;
    var title = h2.textContent || '';
    for (var i = 0; i < CARDS.length; i++) {
      if (title.indexOf(CARDS[i][0]) < 0) continue;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost sm card-reset';
      b.style.cssText = 'margin-left:auto;font-size:11px;';
      b.textContent = '恢复默认样式';
      b.setAttribute('data-reset-card', CARDS[i][1]);
      b.setAttribute('data-reset-label', CARDS[i][2]);
      h2.appendChild(b);
      b.onclick = function () { resetStyleCard(this.getAttribute('data-reset-card'), this.getAttribute('data-reset-label')); };
      break;
    }
  });
}
// 统计各类型小组件在「我的页 + 访客页」所有分页里的实例数量
function widgetTypeCounts() {
  // 同一分页会被多个列表引用，按「分页 id + 组件 id」去重
  var lists = [MINE_PAGES, GUEST_PAGES, CONFIG.pages, CONFIG.guest && CONFIG.guest.pages];
  var seen = {}, tally = {};
  lists.forEach(function (pages) {
    (pages || []).forEach(function (p) {
      (p.widgets || []).forEach(function (w) {
        if (!w || !w.type) return;
        var key = String(p.id || '') + ':' + String(w.id || '');
        if (seen[key]) return;
        seen[key] = 1;
        tally[w.type] = (tally[w.type] || 0) + 1;
      });
    });
  });
  return tally;
}
// ---------- 渲染：引擎 ----------
function renderEngines() {
  var box = document.getElementById('engines');
  box.innerHTML = '';
  CONFIG.search.engines.forEach(function (e, i) {
    var item = document.createElement('div');
    item.className = 'item';
    item.innerHTML =
      '<div class="row">' +
        '<div style="flex:0 0 56px"><label>图标</label>' +
          '<div class="ic" style="width:38px;height:38px;" id="engprev-' + i + '">' + iconPreview(e.icon, e.name) + '</div></div>' +
        '<div style="flex:1"><label>图标地址（留空则显示名称首字）</label>' +
          '<input type="text" value="' + escapeAttr(e.icon || '') + '" data-i="' + i + '" class="e-icon" placeholder="/icons/xxx.png"></div>' +
        '<div><label>名称</label><input type="text" value="' + escapeAttr(e.name) + '" data-i="' + i + '" class="e-name"></div>' +
        '<div><label>Key</label><input type="text" value="' + escapeAttr(e.key) + '" data-i="' + i + '" class="e-key"></div>' +
      '</div>' +
      '<label>搜索链接（用 {q} 表示关键词）</label>' +
      '<input type="text" value="' + escapeAttr(e.url) + '" data-i="' + i + '" class="e-url">' +
      '<div class="ip-row" data-ip-target=".e-icon" data-ip-domain=".e-ip-domain" data-ip-sources=".e-url">' +
        '<input type="text" class="e-ip-domain ip-domain" placeholder="icons+ 匹配域名（自动识别搜索网址）" />' +
        '<button class="btn ghost sm ip-match" type="button">icons+ 匹配 →</button>' +
      '</div>' +
      '<div class="actions"><button class="btn danger sm" type="button" data-del="' + i + '">删除</button></div>';
    box.appendChild(item);
    if (window.IconPlusUI) window.IconPlusUI.bind(item, ipMatchNotice);
    item.querySelector('.e-name').oninput = function (ev) { CONFIG.search.engines[i].name = ev.target.value; document.getElementById('engprev-' + i).innerHTML = iconPreview(CONFIG.search.engines[i].icon, ev.target.value); };
    item.querySelector('.e-key').oninput = function (ev) { CONFIG.search.engines[i].key = ev.target.value; };
    item.querySelector('.e-url').oninput = function (ev) { CONFIG.search.engines[i].url = ev.target.value; };
    item.querySelector('.e-icon').oninput = function (ev) {
      CONFIG.search.engines[i].icon = ev.target.value.trim();
      document.getElementById('engprev-' + i).innerHTML = iconPreview(CONFIG.search.engines[i].icon, CONFIG.search.engines[i].name);
    };
  });
  box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { CONFIG.search.engines.splice(+b.dataset.del, 1); renderEngines(); fillDefaultEngine(); }; });
}
function fillDefaultEngine() {
  var sel = document.getElementById('searchDefault');
  sel.innerHTML = '';
  CONFIG.search.engines.forEach(function (e) {
    var o = document.createElement('option'); o.value = e.key; o.textContent = e.name; sel.appendChild(o);
  });
  if (CONFIG.search.engines.some(function (e) { return e.key === CONFIG.search.defaultEngine; })) sel.value = CONFIG.search.defaultEngine;
  else if (CONFIG.search.engines[0]) sel.value = CONFIG.search.engines[0].key;
}

// ---------- 背景模式 / 色板 ----------
var _selPreset = '', _selImage = '';
function getBgMode() {
  var r = document.querySelector('input[name="bgMode"]:checked');
  return r ? r.value : 'default';
}
function setBgMode(m) {
  var r = document.querySelector('input[name="bgMode"][value="' + m + '"]');
  if (r) r.checked = true;
  applyBgMode();
}
function applyBgMode() {
  var m = getBgMode();
  Array.prototype.forEach.call(document.querySelectorAll('.mode-card'), function (c) {
    c.classList.toggle('active', c.dataset.mode === m);
  });
  Array.prototype.forEach.call(document.querySelectorAll('.bg-section'), function (sec) {
    var off = sec.dataset.for !== m;
    sec.classList.toggle('disabled', off);
    Array.prototype.forEach.call(sec.querySelectorAll('input,select,button,textarea'), function (el) {
      if (el.type !== 'file') el.disabled = off;
    });
  });
}
function onBgModeChange() {
  var m = getBgMode();
  if (m === 'preset' && !_selPreset) { _selPreset = BG_PRESETS[0]; highlightPreset(); }
  if (m === 'image' && !document.getElementById('bgImage').value) {
    document.getElementById('bgImage').value = BG_IMAGES[0];
    _selImage = BG_IMAGES[0]; highlightImage(); updateBgPreview();
  }
  applyBgMode();
}

function buildBgSwatches() {
  var sw = document.getElementById('bgSwatches');
  sw.innerHTML = '';
  BG_PRESETS.forEach(function (g, i) {
    var d = document.createElement('div');
    d.className = 'swatch'; d.style.background = g;
    d.innerHTML = '<span class="lbl">' + BG_PRESET_LABELS[i] + '</span>';
    d.onclick = function () { setBgMode('preset'); _selPreset = g; highlightPreset(); };
    sw.appendChild(d);
  });
  var im = document.getElementById('bgImages');
  im.innerHTML = '';
  BG_IMAGES.forEach(function (u, i) {
    var d = document.createElement('div');
    d.className = 'swatch'; d.style.backgroundImage = 'url("' + u + '")';
    d.innerHTML = '<span class="lbl">' + (BG_IMAGE_LABELS[i] || '') + '</span>';
    d.onclick = function () {
      setBgMode('image');
      document.getElementById('bgImage').value = u; _selImage = u;
      highlightImage(); updateBgPreview();
    };
    im.appendChild(d);
  });
}
function highlightPreset() {
  var sw = document.getElementById('bgSwatches');
  Array.prototype.forEach.call(sw.children, function (x, i) { x.classList.toggle('active', _selPreset === BG_PRESETS[i]); });
}
function highlightImage() {
  var im = document.getElementById('bgImages');
  Array.prototype.forEach.call(im.children, function (x, i) { x.classList.toggle('active', _selImage === BG_IMAGES[i]); });
}
function applyBgActive() {
  _selPreset = (CONFIG.site.bgMode === 'preset') ? (CONFIG.site.bgValue || BG_PRESETS[0]) : '';
  _selImage = (CONFIG.site.bgMode === 'image') ? (CONFIG.site.bgValue || CONFIG.site.bgImage || '') : '';
  highlightPreset(); highlightImage(); updateBgPreview();
}
function updateBgPreview() {
  var url = document.getElementById('bgImage').value.trim();
  var img = document.getElementById('bgPreview');
  if (url) { img.src = url; img.classList.remove('hidden'); }
  else { img.removeAttribute('src'); img.classList.add('hidden'); }
}

// ---------- 小组件毛玻璃（v0.4 起控件移到「小组件」页，字段仍是 site.bgBlur） ----------
// 兼容别名：旧代码里 getBlur/setBlur/bindBlurPair 统一委托到小组件页控件
function bindBlurPair() { /* 由 bindWidgetBlurPair 完成 */ }
function getBlur() { return getWidgetBlur(); }
function setBlur(v) { setWidgetBlur(v); }

// v0.4：小组件毛玻璃（控件在小组件页，字段仍是 site.bgBlur）
function bindWidgetBlurPair() {
  var r = document.getElementById('wBlurRange'), n = document.getElementById('wBlurNum');
  if (!r || !n) return;
  function clamp(v) { v = parseInt(v, 10); if (isNaN(v)) v = 14; return Math.max(0, Math.min(40, v)); }
  r.oninput = function () { n.value = r.value; };
  n.oninput = function () { var v = clamp(n.value); r.value = v; };
  n.onchange = function () { n.value = clamp(n.value); r.value = n.value; };
}
function getWidgetBlur() {
  var r = document.getElementById('wBlurRange');
  return r ? (parseInt(r.value, 10) || 0) : null;
}
function setWidgetBlur(v) {
  var r = document.getElementById('wBlurRange'), n = document.getElementById('wBlurNum');
  if (!r || !n) return;
  v = Math.max(0, Math.min(40, parseInt(v, 10) || 0));
  r.value = v; n.value = v;
}

// v0.4：背景整图特效强度（0~20），控件在背景页
function bindBgFxPair() {
  var r = document.getElementById('bgFxRange'), n = document.getElementById('bgFxNum');
  if (!r || !n) return;
  function clamp(v) { v = parseInt(v, 10); if (isNaN(v)) v = 8; return Math.max(0, Math.min(20, v)); }
  r.oninput = function () { n.value = r.value; };
  n.oninput = function () { var v = clamp(n.value); r.value = v; };
  n.onchange = function () { n.value = clamp(n.value); r.value = n.value; };
}
function getBgFx() {
  var r = document.getElementById('bgFxRange');
  return r ? (parseInt(r.value, 10) || 0) : 8;
}
function setBgFx(v) {
  var r = document.getElementById('bgFxRange'), n = document.getElementById('bgFxNum');
  if (!r || !n) return;
  v = Math.max(0, Math.min(20, parseInt(v, 10) || 0));
  r.value = v; n.value = v;
}

// v1.0.11：顶部时钟已删，原时钟/日期字号颜色预览设置一并移除；时钟组件样式在首页右键单独设置。

// ---------- 预设图标选择弹层（v0.9：可新增 / 修改 / 删除预设） ----------
var _pickTabIndex = -1;
var _ipEditIdx = -1; // -1 = 新增；>=0 = 修改第 N 个
function buildIconPick() {
  var grid = document.getElementById('iconPickGrid');
  if (!grid) return;
  if (!PRESET_ICONS.length) {
    grid.innerHTML = '<div class="hint" style="font-size:12px;padding:6px 2px;">还没有预设图标，点右上角「＋ 新增预设」加一个。</div>';
    return;
  }
  grid.innerHTML = PRESET_ICONS.map(function (p, i) {
    return '<div class="cell" data-i="' + i + '">' +
      '<button class="cel-e" type="button" data-ipedit="' + i + '" title="修改">✎</button>' +
      '<button class="cel-x" type="button" data-ipdel="' + i + '" title="删除">✕</button>' +
      '<img src="' + escapeAttr(p.url) + '" alt="" onerror="this.style.visibility=\'hidden\'">' +
      '<div class="n">' + escapeHtml(p.name) + '</div></div>';
  }).join('');
  grid.querySelectorAll('.cell').forEach(function (cell) {
    cell.onclick = function (e) {
      if (e.target.closest('.cel-x,.cel-e')) return;
      var p = PRESET_ICONS[+cell.dataset.i];
      if (!p) return;
      if (_pickTabIndex < 0) { setStatus('点格子右上角的 ✎ 改名称/图标，✕ 删除', true); return; }
      applyPresetToTab(p.url);
      closeIconPick();
    };
  });
  grid.querySelectorAll('[data-ipedit]').forEach(function (b) {
    b.onclick = function (e) { e.stopPropagation(); openIpEdit(+b.dataset.ipedit); };
  });
  grid.querySelectorAll('[data-ipdel]').forEach(function (b) {
    b.onclick = function (e) {
      e.stopPropagation();
      var i = +b.dataset.ipdel;
      var p = PRESET_ICONS[i];
      if (!p) return;
      if (!confirm('删除预设图标「' + p.name + '」？（已使用它的标签不受影响，点保存后生效）')) return;
      PRESET_ICONS.splice(i, 1);
      commitPresets();
    };
  });
}
// 把预设图标应用到当前正在编辑的标签
function applyPresetToTab(url) {
  if (_pickTabIndex < 0 || !EP || !EP.tabs[_pickTabIndex]) return;
  EP.tabs[_pickTabIndex].icon = url;
  var prev = document.getElementById('prev-' + _pickTabIndex);
  if (prev) prev.innerHTML = iconPreview(url, EP.tabs[_pickTabIndex].name);
  var inp = document.querySelector('.t-icon[data-i="' + _pickTabIndex + '"]');
  if (inp) inp.value = url;
  markDirty();
}
// 预设图标库改动后：写回 CONFIG.presets 并重绘弹层（保存按钮统一提交）
function commitPresets() {
  CONFIG.presets = clonePresets(PRESET_ICONS);
  buildIconPick();
  if (typeof renderPresetGrid === 'function') renderPresetGrid();
  markDirty();
  setStatus('预设图标已更新，点底部「保存」写入服务器', true);
}
function openIpEdit(idx) {
  _ipEditIdx = (typeof idx === 'number' && idx >= 0) ? idx : -1;
  var box = document.getElementById('ipEdit');
  if (!box) return;
  box.classList.remove('hidden');
  var p = _ipEditIdx >= 0 ? PRESET_ICONS[_ipEditIdx] : { name: '', url: '' };
  document.getElementById('ipName').value = p.name || '';
  document.getElementById('ipUrl').value = p.url || '';
  var hint = document.getElementById('ipHint');
  if (hint) { hint.style.color = '#5b6b82'; hint.textContent = _ipEditIdx >= 0 ? ('正在修改：' + p.name) : '新增一个预设图标'; }
  var n = document.getElementById('ipName');
  if (n) n.focus();
}
function closeIpEdit() {
  _ipEditIdx = -1;
  var box = document.getElementById('ipEdit');
  if (box) box.classList.add('hidden');
}
function saveIpEdit() {
  var nameEl = document.getElementById('ipName');
  var urlEl = document.getElementById('ipUrl');
  var hint = document.getElementById('ipHint');
  var name = (nameEl.value || '').trim().slice(0, 30);
  var url = (urlEl.value || '').trim();
  if (!name) { hint.style.color = '#dc2626'; hint.textContent = '请填写名称'; nameEl.focus(); return; }
  if (!/^(https?:\/\/|\/|data:image\/)/i.test(url)) {
    hint.style.color = '#dc2626'; hint.textContent = '图标地址需以 http(s):// 或 / 开头'; urlEl.focus(); return;
  }
  var isEdit = _ipEditIdx >= 0 && !!PRESET_ICONS[_ipEditIdx];
  if (isEdit) PRESET_ICONS[_ipEditIdx] = { name: name, url: url };
  else PRESET_ICONS.unshift({ name: name, url: url });
  closeIpEdit();
  commitPresets();
  setStatus('预设图标「' + name + '」已' + (isEdit ? '更新' : '添加') + '，点「保存」生效', true);
}
(function bindIpEdit() {
  var add = document.getElementById('ipAddBtn');
  if (add) add.onclick = function () { openIpEdit(-1); };
  var restore = document.getElementById('ipRestoreBtn');
  if (restore) restore.onclick = function () {
    if (!confirm('恢复成内置的 ' + BUILTIN_PRESETS.length + ' 个预设图标？（自定义的会被清掉，点保存后生效）')) return;
    PRESET_ICONS = BUILTIN_PRESETS.slice();
    CONFIG.presets = [];
    buildIconPick();
    closeIpEdit();
    markDirty();
    setStatus('已恢复内置预设图标，点「保存」生效', true);
  };
  var save = document.getElementById('ipSaveBtn');
  if (save) save.onclick = saveIpEdit;
  var cancel = document.getElementById('ipCancelBtn');
  if (cancel) cancel.onclick = closeIpEdit;
  var up = document.getElementById('ipUploadBtn');
  var file = document.getElementById('ipFile');
  if (up && file) {
    up.onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      up.textContent = '上传中…';
      uploadFile(f).then(function (url) {
        document.getElementById('ipUrl').value = url;
        if (!document.getElementById('ipName').value.trim()) {
          document.getElementById('ipName').value = f.name.replace(/\.[^.]+$/, '').slice(0, 30);
        }
        up.textContent = '⬆ 上传图片';
        var hint = document.getElementById('ipHint');
        if (hint) { hint.style.color = '#16a34a'; hint.textContent = '图片已上传，填好名称后点「保存」'; }
      }).catch(function (e) {
        up.textContent = '⬆ 上传图片';
        alert('上传失败：' + e.message);
      });
    };
  }
})();
function openIconPick(i) {
  _pickTabIndex = i;
  closeIpEdit();
  buildIconPick();
  document.getElementById('iconPick').classList.add('show');
}
function closeIconPick() { _pickTabIndex = -1; document.getElementById('iconPick').classList.remove('show'); }
document.getElementById('iconPickClose').onclick = closeIconPick;
document.getElementById('iconPick').onclick = function (e) { if (e.target === this) closeIconPick(); };

// ---------- 颜色输入同步 ----------
function bindColorPair(colorId, hexId, onChange) {
  var c = document.getElementById(colorId), h = document.getElementById(hexId);
  if (!c || !h) return;
  c.oninput = function () { h.value = c.value; if (onChange) onChange(); };
  h.oninput = function () { var n = normHex(h.value); if (n) c.value = n; if (onChange) onChange(); };
}

// ---------- 和风 JWT 密钥对 ----------
document.getElementById('genKeyBtn').onclick = async function () {
  if (!confirm('将生成 Ed25519 密钥对：私钥保存到服务端，公钥用于上传到和风控制台。继续？')) return;
  try {
    var j = await (await api('/api/qweather-keygen', 'POST', {})).json();
    if (j.ok) {
      document.getElementById('weatherPrivKey').value = j.privateKey;
      document.getElementById('pubKeyBox').style.display = 'block';
      document.getElementById('pubKeyArea').value = j.publicKey;
      setStatus('已生成密钥对，请上传公钥到和风控制台', true);
    } else setStatus('生成失败', false);
  } catch (e) { setStatus('生成失败：' + e.message, false); }
};
document.getElementById('copyPubBtn').onclick = function () {
  var t = document.getElementById('pubKeyArea');
  if (t) { t.select(); try { document.execCommand('copy'); setStatus('公钥已复制', true); } catch (e) {} }
};

// ---------- 天气源说明切换 ----------
function updateProviderNote() {
  var p = document.getElementById('weatherProvider').value;
  document.getElementById('providerNoteOpenmeteo').classList.toggle('hidden', p !== 'openmeteo');
  document.getElementById('providerNoteChina').classList.toggle('hidden', p !== 'chinaweather');
  document.getElementById('providerNoteQweather').classList.toggle('hidden', p !== 'qweather');
}

// ---------- 填充配置 ----------
// ---------- v0.11：日间 / 夜间主题 ----------
var THEME_FALLBACK = {
  mode: 'night', dayStart: '07:00', dayEnd: '19:00',
  day: { bgMode: 'image', bgImage: '/bg/dawn.jpg', bgColor1: '#f0f7ff', bgColor2: '#c2d7f0', textColor: '#16203a', panel: 'light' },
  night: { bgMode: 'inherit', bgImage: '', bgColor1: '#0f1b2d', bgColor2: '#1b3a5c', textColor: '', panel: 'dark' }
};
// v1.0.11：日间 / 夜间样式预设。第 0 套就是现在正在用的样式，不做任何改动；
// 其余几套只是**可选项**，点一下套用到对应一侧，下面的细项仍可继续改。
var THEME_PRESETS = {
  day: [
    { name: '当前样式', bgMode: 'image', bgImage: '/bg/dawn.jpg', c1: '#f0f7ff', c2: '#c2d7f0', text: '#16203a', panel: 'light' },
    { name: '晨雾蓝', bgMode: 'image', bgImage: '/bg/aurora.jpg', c1: '#dff1ff', c2: '#a9c8ef', text: '#152a46', panel: 'light' },
    { name: '亚麻暖白', bgMode: 'image', bgImage: '/bg/linen.jpg', c1: '#fdf7ec', c2: '#ecd9b8', text: '#43321f', panel: 'light' },
    { name: '樱粉柔光', bgMode: 'image', bgImage: '/bg/sakura.jpg', c1: '#fff0f6', c2: '#f3c6dd', text: '#51263d', panel: 'light' },
    { name: '薄荷清晨', bgMode: 'grad', bgImage: '', c1: '#e8fff7', c2: '#a7f3d0', text: '#12463a', panel: 'light' },
    { name: '水墨留白', bgMode: 'grad', bgImage: '', c1: '#f8f8f7', c2: '#d9dde3', text: '#1f2937', panel: 'light' }
  ],
  night: [
    { name: '当前样式', bgMode: 'inherit', bgImage: '', c1: '#0f1b2d', c2: '#1b3a5c', text: '', panel: 'dark' },
    { name: '星云深蓝', bgMode: 'image', bgImage: '/bg/nebula.jpg', c1: '#0b1630', c2: '#243b6b', text: '#eaf1ff', panel: 'dark' },
    { name: '暮色紫夜', bgMode: 'image', bgImage: '/bg/dusk.jpg', c1: '#1a1230', c2: '#4b2a5e', text: '#f7e9ff', panel: 'dark' },
    { name: '极光青', bgMode: 'image', bgImage: '/bg/aurora.jpg', c1: '#061a24', c2: '#115e59', text: '#e6fffb', panel: 'dark' },
    { name: '墨色极简', bgMode: 'grad', bgImage: '', c1: '#0b1020', c2: '#253047', text: '#e5e7eb', panel: 'dark' },
    { name: '水夜静蓝', bgMode: 'grad', bgImage: '', c1: '#071a2b', c2: '#12405e', text: '#dceeff', panel: 'dark' }
  ]
};
function renderThemePresets() {
  ['day', 'night'].forEach(function (k) {
    var box = document.getElementById('theme' + (k === 'day' ? 'Day' : 'Night') + 'Presets');
    if (!box) return;
    box.innerHTML = THEME_PRESETS[k].map(function (p, i) {
      return '<button type="button" class="theme-preset' + (i === 0 ? ' current' : '') + '" data-tp="' + k + '" data-i="' + i + '">' +
        '<span class="tp-sw" style="background:linear-gradient(135deg,' + p.c1 + ',' + p.c2 + ')"></span>' + p.name + '</button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-tp]'), function (b) {
      b.onclick = function () { applyThemePreset(b.getAttribute('data-tp'), parseInt(b.getAttribute('data-i'), 10)); };
    });
  });
}
function applyThemePreset(k, i) {
  var p = THEME_PRESETS[k][i];
  if (!p) return;
  var cap = k === 'day' ? 'Day' : 'Night';
  var set = function (id, v) { var el = document.getElementById(id); if (el) el.value = v; };
  set('theme' + cap + 'BgMode', p.bgMode);
  set('theme' + cap + 'Image', p.bgImage);
  set('theme' + cap + 'C1', toColorInput(p.c1)); set('theme' + cap + 'C1Hex', p.c1);
  set('theme' + cap + 'C2', toColorInput(p.c2)); set('theme' + cap + 'C2Hex', p.c2);
  set('theme' + cap + 'Text', toColorInput(p.text || (k === 'day' ? '#16203a' : '#ffffff')));
  set('theme' + cap + 'TextHex', p.text);
  set('theme' + cap + 'Panel', p.panel);
  syncThemeSecs(); highlightThemeImages(); markDirty();
  setStatus('已套用「' + p.name + '」' + (k === 'day' ? '日间' : '夜间') + '样式，点底部保存生效', true);
}
function themeCfg() {
  var t = (CONFIG.style || {}).theme;
  return (t && typeof t === 'object') ? t : THEME_FALLBACK;
}
function themeSide(k) {
  var t = themeCfg()[k];
  return (t && typeof t === 'object') ? t : THEME_FALLBACK[k];
}
function buildThemeImages() {
  ['Day', 'Night'].forEach(function (cap) {
    var box = document.getElementById('theme' + cap + 'Images');
    if (!box) return;
    box.innerHTML = '';
    BG_IMAGES.forEach(function (u, i) {
      var d = document.createElement('div');
      d.className = 'swatch'; d.style.backgroundImage = 'url("' + u + '")';
      d.innerHTML = '<span class="lbl">' + (BG_IMAGE_LABELS[i] || '') + '</span>';
      d.onclick = function () {
        var sel = document.getElementById('theme' + cap + 'BgMode');
        sel.value = 'image';
        document.getElementById('theme' + cap + 'Image').value = u;
        syncThemeSecs();
        highlightThemeImages();
      };
      box.appendChild(d);
    });
  });
}
function highlightThemeImages() {
  ['Day', 'Night'].forEach(function (cap) {
    var box = document.getElementById('theme' + cap + 'Images');
    var cur = (document.getElementById('theme' + cap + 'Image') || {}).value;
    if (!box) return;
    Array.prototype.forEach.call(box.children, function (x, i) {
      x.classList.toggle('active', !!cur && cur === BG_IMAGES[i]);
    });
  });
}
// 背景模式切换时只显示对应设置块
function syncThemeSecs() {
  Array.prototype.forEach.call(document.querySelectorAll('.tsec'), function (sec) {
    var cap = sec.getAttribute('data-t') === 'day' ? 'Day' : 'Night';
    var sel = document.getElementById('theme' + cap + 'BgMode');
    sec.classList.toggle('hidden', !sel || sel.value !== sec.getAttribute('data-for'));
  });
}
function renderTheme() {
  var t = themeCfg();
  Array.prototype.forEach.call(document.querySelectorAll('#themeModeCards .mode-card'), function (c) {
    var on = (t.mode || 'night') === c.getAttribute('data-tmode');
    c.classList.toggle('active', on);
    var inp = c.querySelector('input'); if (inp) inp.checked = on;
  });
  var ds = document.getElementById('themeDayStart'); if (ds) ds.value = t.dayStart || '07:00';
  var de = document.getElementById('themeDayEnd'); if (de) de.value = t.dayEnd || '19:00';
  ['Day', 'Night'].forEach(function (cap) {
    var x = themeSide(cap === 'Day' ? 'day' : 'night');
    var m = document.getElementById('theme' + cap + 'BgMode'); if (m) m.value = x.bgMode || 'inherit';
    var im = document.getElementById('theme' + cap + 'Image'); if (im) im.value = x.bgImage || '';
    var c1 = x.bgColor1 || (cap === 'Day' ? '#eaf3ff' : '#0f1b2d');
    var c2 = x.bgColor2 || (cap === 'Day' ? '#c3d8f7' : '#1b3a5c');
    var e1 = document.getElementById('theme' + cap + 'C1'); if (e1) e1.value = toColorInput(c1);
    var h1 = document.getElementById('theme' + cap + 'C1Hex'); if (h1) h1.value = c1;
    var e2 = document.getElementById('theme' + cap + 'C2'); if (e2) e2.value = toColorInput(c2);
    var h2 = document.getElementById('theme' + cap + 'C2Hex'); if (h2) h2.value = c2;
    var tc = x.textColor || '';
    var et = document.getElementById('theme' + cap + 'Text');
    if (et) et.value = toColorInput(tc || (cap === 'Day' ? '#16203a' : '#ffffff'));
    var ht = document.getElementById('theme' + cap + 'TextHex'); if (ht) ht.value = tc;
    var pn = document.getElementById('theme' + cap + 'Panel'); if (pn) pn.value = x.panel || (cap === 'Day' ? 'light' : 'dark');
  });
  renderThemePresets();
  syncThemeSecs();
  highlightThemeImages();
}
function readTheme() {
  var act = document.querySelector('#themeModeCards .mode-card.active');
  var mode = act ? act.getAttribute('data-tmode') : 'night';
  var hhmm = function (v, def) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : def; };
  var out = {
    mode: mode,
    dayStart: hhmm((document.getElementById('themeDayStart') || {}).value, '07:00'),
    dayEnd: hhmm((document.getElementById('themeDayEnd') || {}).value, '19:00')
  };
  ['day', 'night'].forEach(function (k) {
    var cap = k === 'day' ? 'Day' : 'Night';
    var bgMode = (document.getElementById('theme' + cap + 'BgMode') || {}).value || 'inherit';
    var c1 = normHex((document.getElementById('theme' + cap + 'C1Hex') || {}).value) || normHex((document.getElementById('theme' + cap + 'C1') || {}).value) || '#eaf3ff';
    var c2 = normHex((document.getElementById('theme' + cap + 'C2Hex') || {}).value) || normHex((document.getElementById('theme' + cap + 'C2') || {}).value) || '#c3d8f7';
    out[k] = {
      bgMode: bgMode,
      bgImage: ((document.getElementById('theme' + cap + 'Image') || {}).value || '').trim().slice(0, 800),
      bgColor1: c1, bgColor2: c2,
      // 留空表示「沿用全局时钟 / 标签颜色」
      textColor: normHex((document.getElementById('theme' + cap + 'TextHex') || {}).value) || '',
      panel: (document.getElementById('theme' + cap + 'Panel') || {}).value === 'light' ? 'light' : 'dark'
    };
  });
  return out;
}

// ---------- v1.0.11：icons+ 适配配置 ----------
function ipMatchNotice(u, d, row, err) {
  if (err) { setStatus(err, false); return; }
  setStatus('已匹配 icons+ 图标：' + d + '（记得点底部保存）', true);
  if (row) {
    var hint = row.querySelector('.ip-hint');
    if (hint) hint.textContent = '已匹配 ' + d;
  }
}
function renderIconsPlus() {
  var c = (CONFIG && CONFIG.iconsplus) || {};
  var set = function (id, v) { var el = document.getElementById(id); if (el) el.value = v || ''; };
  set('ipBase', c.base || 'https://icons.325hub.top');
  set('ipApiPath', c.apiPath || '/api/icon');
  set('ipToken', c.token || '');
  var s = document.getElementById('ipStatus');
  if (s) s.textContent = '';
}
function currentIconsPlus() {
  var old = (CONFIG && CONFIG.iconsplus) || {};
  var val = function (id, def) { var el = document.getElementById(id); return el ? el.value.trim() : def; };
  return {
    base: val('ipBase', old.base || '').replace(/\/+$/, ''),
    apiPath: val('ipApiPath', old.apiPath || '/api/icon') || '/api/icon',
    token: val('ipToken', old.token || ''),
    format: old.format || ''
  };
}
function readIconsPlus() {
  CONFIG.iconsplus = currentIconsPlus();
  if (window.IconPlusUI) window.IconPlusUI.configure(CONFIG.iconsplus);
}
function bindIconsPlus() {
  var btn = document.getElementById('ipTestBtn');
  if (!btn) return;
  btn.onclick = function () {
    readIconsPlus();
    var s = document.getElementById('ipStatus');
    if (!s) return;
    if (!window.IconPlusUI || !window.IconPlusUI.url('example.com')) {
      s.style.color = '#dc2626'; s.textContent = '请先填写域名 base 和调用 token，再点测试'; return;
    }
    s.style.color = '#16a34a';
    s.textContent = '配置可用，示例：' + window.IconPlusUI.url('example.com').slice(0, 90) + '…（记得点底部保存）';
  };
}

function renderSite() {
  document.getElementById('siteTitle').value = CONFIG.site.title || '';
  document.getElementById('siteCopyright').value = CONFIG.site.copyright || '';
  document.getElementById('siteIcp').value = CONFIG.site.icp || '';
  document.getElementById('sitePolice').value = CONFIG.site.police || '';
  var polChk = document.getElementById('sitePoliceIcon');
  if (polChk) polChk.checked = CONFIG.site.policeIcon !== false;
  // v1.0：访客行为 + 新手指引
  var ge = document.getElementById('siteGuestEdit');
  if (ge) ge.checked = CONFIG.site.guestEdit === true;
  var me2 = document.getElementById('siteMobileEdit');
  if (me2) me2.checked = CONFIG.site.allowMobileEdit === true;
  var gh = document.getElementById('guideHome');
  if (gh) gh.value = (CONFIG.guide && CONFIG.guide.home) || 'first';
  var ga = document.getElementById('guideAdmin');
  if (ga) ga.value = (CONFIG.guide && CONFIG.guide.admin) || 'first';
  var bg = CONFIG.site;
  setBgMode(bg.bgMode || 'default');
  document.getElementById('bgColor1').value = toColorInput(bg.bgColor1);
  document.getElementById('bgColor1Hex').value = bg.bgColor1 || '#1e3c72';
  document.getElementById('bgColor2').value = toColorInput(bg.bgColor2);
  document.getElementById('bgColor2Hex').value = bg.bgColor2 || '#6dd5ed';
  document.getElementById('bgImage').value = bg.bgImage || '';
  setBlur(bg.bgBlur != null ? bg.bgBlur : 14);
  // v0.4 小组件毛玻璃（移到小组件页，但控件从这里读写同一字段）
  setWidgetBlur(bg.bgBlur != null ? bg.bgBlur : 14);
  // v0.4 背景整图特效
  var fxMode = document.getElementById('bgFxMode');
  if (fxMode) fxMode.value = bg.bgFxMode || 'none';
  setBgFx(bg.bgFxIntensity != null ? bg.bgFxIntensity : 8);
  applyBgActive();

  document.getElementById('weatherMode').value = CONFIG.weather.mode || 'auto';
  document.getElementById('weatherCity').value = CONFIG.weather.city || '';
  document.getElementById('weatherProvider').value = CONFIG.weather.provider || 'openmeteo';
  document.getElementById('weatherPrivKey').value = CONFIG.weather.qweatherPrivateKey || '';
  document.getElementById('weatherKid').value = CONFIG.weather.qweatherKid || '';
  document.getElementById('weatherProjectId').value = CONFIG.weather.qweatherProjectId || '';
  updateProviderNote();

  renderTheme();

  var st = CONFIG.style || {};
  document.getElementById('styleColumns').value = (st.columns != null) ? st.columns : 12;
  // v0.10：分散程度 1~12（range + number 联动）
  var sp = Math.max(1, Math.min(12, parseInt(st.iconSpread, 10) || 3));
  var spR = document.getElementById('styleSpreadRange'); if (spR) spR.value = String(sp);
  var spN = document.getElementById('styleSpreadNum'); if (spN) spN.value = String(sp);
  document.getElementById('styleIconSize').value = (st.iconSize != null) ? st.iconSize : 46;
  // v0.10：字体（值不存在时回落系统默认）
  fillFontSelects();
  var fm = document.getElementById('styleFontMain');
  if (fm) { fm.value = st.fontFamily || ''; if (fm.selectedIndex < 0) fm.value = ''; }
  var ft = document.getElementById('styleFontTime');
  if (ft) { ft.value = st.timeFont || ''; if (ft.selectedIndex < 0) ft.value = ''; }
  // v0.10：全局图标底板
  var ibg = document.getElementById('styleIconBg');
  if (ibg) ibg.value = toColorInput(st.iconBg || '#ffffff');
  var ibh = document.getElementById('styleIconBgHex');
  if (ibh) ibh.value = st.iconBg || '#ffffff';
  var ibo = (st.iconBgOpacity == null) ? 22 : parseInt(st.iconBgOpacity, 10);
  if (isNaN(ibo)) ibo = 22;
  var iboR = document.getElementById('styleIconBgOp'); if (iboR) iboR.value = String(ibo);
  var iboN = document.getElementById('styleIconBgOpNum'); if (iboN) iboN.value = String(ibo);
  document.getElementById('styleWeight').value = (st.fontWeight != null) ? st.fontWeight : 400;
  document.getElementById('styleSeconds').value = (st.showSeconds !== false) ? '1' : '0';
  document.getElementById('styleTabColor').value = toColorInput(st.tabColor);
  document.getElementById('styleTabColorHex').value = st.tabColor || '#ffffff';
  document.getElementById('styleMobileColumns').value = (st.mobileColumns != null) ? st.mobileColumns : 4;
  document.getElementById('styleMobileIcon').value = (st.mobileIconSize != null) ? st.mobileIconSize : 38;
  document.getElementById('styleMobileFont').value = (st.mobileTabFontSize != null) ? st.mobileTabFontSize : 12;
  document.getElementById('styleMobileMaxTabs').value = (st.mobileMaxTabs != null) ? st.mobileMaxTabs : 0;
  // v0.9：名称显示开关
  var swName = document.getElementById('styleShowWidgetName');
  if (swName) swName.checked = st.showWidgetName !== false;
  var sgName = document.getElementById('styleShowGroupName');
  if (sgName) sgName.checked = st.showGroupName !== false;
  var cc = document.getElementById('siteCustomCss');
  if (cc) cc.value = CONFIG.site.customCss || '';
  var ac = document.getElementById('layoutAutoCompact');
  if (ac) ac.checked = !(EP.layout && EP.layout.autoCompact === false);
  refreshSysHints();
  renderGroupList();
}

function readSite() {
  CONFIG.site.title = document.getElementById('siteTitle').value.trim();
  CONFIG.site.copyright = document.getElementById('siteCopyright').value.trim();
  CONFIG.site.icp = document.getElementById('siteIcp').value.trim();
  CONFIG.site.police = document.getElementById('sitePolice').value.trim();
  var polChk = document.getElementById('sitePoliceIcon');
  CONFIG.site.policeIcon = polChk ? polChk.checked : true;
  // v1.0.11：icons+ 适配配置随全局设置一起保存
  readIconsPlus();
  // v1.0：访客行为 + 新手指引
  var ge = document.getElementById('siteGuestEdit');
  CONFIG.site.guestEdit = ge ? ge.checked : false;
  var me2 = document.getElementById('siteMobileEdit');
  CONFIG.site.allowMobileEdit = me2 ? me2.checked : false;
  CONFIG.guide = CONFIG.guide || {};
  var gh = document.getElementById('guideHome');
  if (gh) CONFIG.guide.home = gh.value;
  var ga = document.getElementById('guideAdmin');
  if (ga) CONFIG.guide.admin = ga.value;

  var bgMode = getBgMode();
  var c1 = normHex(document.getElementById('bgColor1Hex').value) || normHex(document.getElementById('bgColor1').value) || '#1e3c72';
  var c2 = normHex(document.getElementById('bgColor2Hex').value) || normHex(document.getElementById('bgColor2').value) || '#6dd5ed';
  var bgImage = document.getElementById('bgImage').value.trim();
  CONFIG.site.bgMode = bgMode;
  CONFIG.site.bgColor1 = c1;
  CONFIG.site.bgColor2 = c2;
  CONFIG.site.bgImage = bgImage;
  // 小组件毛玻璃：v1.0.5 全局控件已删（每组件单独设置），控件不在时保留现有值不覆盖
  var wb = getWidgetBlur();
  if (wb != null) CONFIG.site.bgBlur = wb;
  // 背景整图特效
  var fxSel = document.getElementById('bgFxMode');
  CONFIG.site.bgFxMode = fxSel ? fxSel.value : 'none';
  CONFIG.site.bgFxIntensity = getBgFx();
  if (bgMode === 'preset') CONFIG.site.bgValue = _selPreset || BG_PRESETS[0];
  else if (bgMode === 'custom') CONFIG.site.bgValue = (c1 === c2) ? c1 : ('linear-gradient(135deg,' + c1 + ' 0%,' + c2 + ' 100%)');
  else if (bgMode === 'image') CONFIG.site.bgValue = bgImage;
  else CONFIG.site.bgValue = '';
  CONFIG.site.background = (bgMode === 'image' && bgImage) ? bgImage : '';

  CONFIG.weather.mode = document.getElementById('weatherMode').value;
  CONFIG.weather.city = document.getElementById('weatherCity').value.trim();
  CONFIG.weather.provider = document.getElementById('weatherProvider').value;
  delete CONFIG.weather.qweatherKey; // 旧版 API KEY 已移除
  var pk = document.getElementById('weatherPrivKey').value.trim();
  if (pk === '__CLEAR__') CONFIG.weather.qweatherPrivateKey = '__CLEAR__';
  else if (pk) CONFIG.weather.qweatherPrivateKey = pk;
  CONFIG.weather.qweatherKid = document.getElementById('weatherKid').value.trim();
  CONFIG.weather.qweatherProjectId = document.getElementById('weatherProjectId').value.trim();

  CONFIG.search.defaultEngine = document.getElementById('searchDefault').value;
  var spreadEl = document.getElementById('styleSpreadNum') || document.getElementById('styleSpreadRange');
  var fmEl = document.getElementById('styleFontMain');
  var ftEl = document.getElementById('styleFontTime');
  var ibgHexEl = document.getElementById('styleIconBgHex');
  var ibgEl = document.getElementById('styleIconBg');
  var iboEl = document.getElementById('styleIconBgOpNum') || document.getElementById('styleIconBgOp');
  CONFIG.style = {
    columns: parseInt(document.getElementById('styleColumns').value, 10) || 16,
    iconSpread: spreadEl ? Math.max(1, Math.min(12, parseInt(spreadEl.value, 10) || 3)) : 3,
    iconBg: normHex(ibgHexEl && ibgHexEl.value) || normHex(ibgEl && ibgEl.value) || '',
    iconBgOpacity: Math.max(0, Math.min(100, parseInt(iboEl && iboEl.value, 10) || 0)),
    fontFamily: fmEl ? fmEl.value : '',
    timeFont: ftEl ? ftEl.value : '',
    iconSize: parseInt(document.getElementById('styleIconSize').value, 10) || 46,
    fontWeight: parseInt(document.getElementById('styleWeight').value, 10) || 400,
    showSeconds: document.getElementById('styleSeconds').value === '1',
    tabColor: normHex(document.getElementById('styleTabColorHex').value) || normHex(document.getElementById('styleTabColor').value) || '#ffffff',
    mobileColumns: parseInt(document.getElementById('styleMobileColumns').value, 10) || 4,
    mobileIconSize: parseInt(document.getElementById('styleMobileIcon').value, 10) || 38,
    mobileTabFontSize: parseInt(document.getElementById('styleMobileFont').value, 10) || 12,
    mobileMaxTabs: Math.max(0, parseInt(document.getElementById('styleMobileMaxTabs').value, 10) || 0),
    // v0.9：小组件 / 分组名称是否显示
    showWidgetName: (document.getElementById('styleShowWidgetName') || {}).checked !== false,
    showGroupName: (document.getElementById('styleShowGroupName') || {}).checked !== false,
    // v0.11：日间 / 夜间主题
    theme: readTheme()
  };
  // v0.5：整体自定义 CSS 与拖动补位开关
  var ccEl = document.getElementById('siteCustomCss');
  CONFIG.site.customCss = ccEl ? ccEl.value.slice(0, 20000) : '';
  EP.layout = EP.layout || {};
  // v1.0.5：布局与排序卡已删，控件不在时不改动现有 autoCompact 值
  var acEl = document.getElementById('layoutAutoCompact');
  if (acEl) EP.layout.autoCompact = !!acEl.checked;
}

// ---------- v0.4：导出 / 导入 / 设为全局默认 ----------
function downloadJSON(filename, obj) {
  var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
}
function stamp() {
  var d = new Date(), p = function (n) { return n < 10 ? '0' + n : '' + n; };
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
}
// 导出：全局设置（除账号/私钥）与分页面（标签/组件/分组/顺序）
function exportGlobal() {
  readSite();
  rebuildOrder();
  var out = {};
  ['site', 'search', 'weather', 'style'].forEach(function (k) {
    if (CONFIG[k] !== undefined) out[k] = JSON.parse(JSON.stringify(CONFIG[k]));
  });
  // v0.8：同时导出「我的分页面」与「访客公开页」，直接导出哪个作用域都不会丢数据
  out.pages = JSON.parse(JSON.stringify(MINE_PAGES.length ? MINE_PAGES : (CONFIG.pages || [])));
  out.guest = { pages: JSON.parse(JSON.stringify(GUEST_PAGES || [])) };
  if (!out.guest.pages.length) delete out.guest;
  if (out.weather) { delete out.weather.qweatherPrivateKey; delete out.weather.qweatherKey; }
  downloadJSON('onlytab-global-' + stamp() + '.json', out);
  setStatus('全局设置已导出', true);
}
function exportTabs() {
  var dump = { page: { id: EP.id, name: EP.name }, tabs: JSON.parse(JSON.stringify(EP.tabs)) };
  downloadJSON('onlytab-tabs-' + stamp() + '.json', dump);
  setStatus('标签设置已导出', true);
}
function readImportFile(cb) {
  var inp = document.getElementById('importFile');
  inp.value = '';
  inp.onchange = function () {
    var f = inp.files && inp.files[0];
    if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      try { cb(JSON.parse(fr.result)); }
      catch (e) { alert('文件不是有效的 JSON：' + e.message); }
    };
    fr.readAsText(f, 'utf-8');
  };
  inp.click();
}
function importGlobal() {
  readImportFile(function (data) {
    if (!data || typeof data !== 'object') { alert('配置格式不正确'); return; }
    if (!confirm('导入将用文件中的全局设置覆盖当前设置（账号与天气私钥不受影响），确定？')) return;
    ['site', 'search', 'weather', 'style'].forEach(function (k) {
      if (data[k] !== undefined) CONFIG[k] = JSON.parse(JSON.stringify(data[k]));
    });
    if (Array.isArray(data.pages) && data.pages.length) {
      // v0.6：新版备份带分页面
      MINE_PAGES = JSON.parse(JSON.stringify(data.pages));
    } else if (data.tabs || data.widgets || data.groups || data.layout) {
      // v0.5 及更早的扁平备份：整包塞进第一个分页面
      var first = (MINE_PAGES && MINE_PAGES[0]) || { id: 'p1', name: '首页' };
      first.tabs = data.tabs || [];
      first.widgets = data.widgets || [];
      first.groups = data.groups || [];
      first.layout = data.layout || { order: [] };
      MINE_PAGES = [first];
    }
    // v0.8：访客公开页（旧备份没有则保持现状）
    if (data.guest && Array.isArray(data.guest.pages) && data.guest.pages.length) {
      GUEST_PAGES = JSON.parse(JSON.stringify(data.guest.pages));
    }
    SCOPE = 'mine';
    CONFIG.pages = MINE_PAGES;
    var have = CONFIG.pages.filter(function (p) { return p.id === (EP && EP.id); })[0];
    EP = have || CONFIG.pages[0];
    normalizeEP();
    // 账号/私钥保持当前值
    renderAll();
    var payload = JSON.parse(JSON.stringify(CONFIG));
    payload.pages = MINE_PAGES;
    payload.guest = { pages: GUEST_PAGES };
    api('/api/config', 'POST', payload).then(function (r) {
      if (r.ok) setStatus('全局设置已导入并保存 ✓', true); else setStatus('导入后保存失败', false);
    }).catch(function (e) { setStatus('导入失败：' + e.message, false); });
  });
}
function importTabs() {
  readImportFile(function (data) {
    var tabs = data && (Array.isArray(data) ? data : data.tabs);
    if (!Array.isArray(tabs)) { alert('文件中没有 tabs 标签数组'); return; }
    if (!confirm('导入将用文件中的标签（' + tabs.length + ' 个）覆盖当前标签，确定？')) return;
    EP.tabs = tabs;
    // 修补 id 与 layout.order
    EP.tabs.forEach(function (t, i) { if (!t.id) t.id = 't' + (i + 1); });
    var valid = (EP.widgets || []).map(function (w) { return 'w:' + w.id; })
      .concat(EP.tabs.map(function (t) { return 't:' + t.id; }));
    var order = ((EP.layout && EP.layout.order) || []).filter(function (x) { return valid.indexOf(x) > -1; });
    order = order.filter(function (x, i) { return order.indexOf(x) === i; });
    valid.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });
    EP.layout = EP.layout || {}; EP.layout.order = order;
    renderAll();
    api('/api/config', 'POST', CONFIG).then(function (r) {
      if (r.ok) setStatus('标签已导入并保存 ✓', true); else setStatus('导入后保存失败', false);
    }).catch(function (e) { setStatus('导入失败：' + e.message, false); });
  });
}
// ---------- v0.9：图标清单 Excel 导出 / 导入 / 模板 ----------
function xlsxStatus(msg, ok) {
  var el = document.getElementById('xlsxStatus');
  if (!el) return;
  el.textContent = msg || '';
  el.style.color = (ok === false) ? '#dc2626' : '#16a34a';
}
async function fetchBlob(path) {
  var headers = {};
  if (TOKEN) headers['x-admin-token'] = TOKEN;
  var res = await fetch(path, { headers: headers });
  if (res.status === 401) { goLogin(); throw new Error('登录状态已失效'); }
  if (!res.ok) {
    var msg = 'HTTP ' + res.status;
    try { var j = await res.json(); if (j && j.error) msg = j.error; } catch (e) {}
    throw new Error(msg);
  }
  return res.blob();
}
function saveBlob(blob, filename) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
}
function countTabs(pages) {
  var n = 0;
  (pages || []).forEach(function (p) { n += (p.tabs || []).length; });
  return n;
}
(function bindXlsx() {
  var ex = document.getElementById('xlsxExportBtn');
  if (ex) ex.onclick = async function () {
    ex.disabled = true;
    xlsxStatus('正在生成…', true);
    try {
      var blob = await fetchBlob('/api/tabs/export.xlsx?scope=' + encodeURIComponent(SCOPE));
      saveBlob(blob, 'onlytab-icons-' + stamp() + '.xlsx');
      xlsxStatus('已导出 ' + (CONFIG.pages || []).length + ' 个分页面 / ' + countTabs(CONFIG.pages) + ' 个图标', true);
    } catch (e) { xlsxStatus('导出失败：' + e.message, false); }
    ex.disabled = false;
  };
  var tpl = document.getElementById('xlsxTplBtn');
  if (tpl) tpl.onclick = async function () {
    tpl.disabled = true;
    try {
      var blob = await fetchBlob('/api/tabs/template.xlsx');
      saveBlob(blob, 'onlytab-icons-template.xlsx');
      xlsxStatus('模板已下载，按表头填写后导入即可', true);
    } catch (e) { xlsxStatus('下载失败：' + e.message, false); }
    tpl.disabled = false;
  };
  var imp = document.getElementById('xlsxImportBtn');
  var file = document.getElementById('xlsxFile');
  if (imp && file) {
    imp.onclick = function () { file.value = ''; file.click(); };
    file.onchange = function () {
      var f = file.files && file.files[0];
      if (!f) return;
      if (!/\.xlsx$/i.test(f.name)) { xlsxStatus('请选择 .xlsx 文件（Excel 2007 及以上格式）', false); return; }
      var fr = new FileReader();
      fr.onload = function () {
        xlsxStatus('正在解析 ' + f.name + ' …', true);
        api('/api/tabs/import', 'POST', { scope: SCOPE, filename: f.name, data: String(fr.result || '') })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (!j || !j.ok) { xlsxStatus((j && j.error) || '解析失败', false); return; }
            var ok = confirm('读到 ' + j.total + ' 条图标记录。\n\n导入会按「分页名称」整页替换该页标签：分页不存在会自动新建，分组会自动创建。\n\n确定导入并保存？');
            if (!ok) { xlsxStatus('已取消导入', false); return; }
            applyImportedTabs(j.tabs);
          })
          .catch(function (e) { xlsxStatus('导入失败：' + e.message, false); });
      };
      fr.readAsDataURL(f);
    };
  }
})();

// 把解析出来的行写进各分页面（按分页名称匹配，同页整页替换）
function applyImportedTabs(rows) {
  readSite();
  var pages = scopePages();
  CONFIG.pages = pages;
  var byPage = {};
  (rows || []).forEach(function (r) {
    var key = String(r.page || '').trim();
    (byPage[key] = byPage[key] || []).push(r);
  });
  var keys = Object.keys(byPage);
  if (!keys.length) { xlsxStatus('没有可导入的数据', false); return; }
  var created = 0, replaced = 0;
  keys.forEach(function (key) {
    var list = byPage[key];
    var target = key ? pages.filter(function (p) { return p.name === key; })[0] : EP;
    if (!target && key) {
      if (pages.length >= 12) { alert('分页面已达上限 12，跳过「' + key + '」'); return; }
      target = { id: nextPageId(), name: key.slice(0, 24), icon: 'preset:grid',
        tabs: [], widgets: [], groups: [], layout: { order: [] } };
      pages.push(target);
      created++;
    }
    if (!target) return;
    var groupOf = {}, groups = [];
    var tabs = list.map(function (r, i) {
      var gid = '';
      var gname = String(r.group || '').trim();
      if (gname) {
        if (!groupOf[gname]) {
          var n = groups.length + 1, gidv = 'g' + n;
          while (pages.some(function (p) { return (p.groups || []).some(function (g) { return g.id === gidv; }); }) ||
                 groups.some(function (g) { return g.id === gidv; })) { n++; gidv = 'g' + n; }
          groupOf[gname] = gidv;
          groups.push({ id: gidv, name: gname.slice(0, 40), span: 3, rowSpan: 2 });
        }
        gid = groupOf[gname];
      }
      return { id: 't' + (i + 1), name: r.name || r.url || '标签', url: r.url || '',
        icon: r.icon || '', group: gid };
    });
    target.tabs = tabs;
    target.groups = groups;
    target.layout = target.layout || {};
    target.layout.order = (target.widgets || []).map(function (w) { return 'w:' + w.id; })
      .concat(groups.map(function (g) { return 'g:' + g.id; }))
      .concat(tabs.filter(function (t) { return !t.group; }).map(function (t) { return 't:' + t.id; }));
    replaced++;
  });
  EP_SCOPE = SCOPE;
  if (!EP || pages.indexOf(EP) < 0) EP = pages[0];
  normalizeEP();
  renderAll();
  xlsxStatus('已导入并保存：替换 ' + replaced + ' 页' + (created ? '，新建 ' + created + ' 页' : ''), true);
  submitConfig(function (ok) {
    if (ok) { setStatus('Excel 图标已导入并保存 ✓', true); toastCenter('导入成功', '共 ' + rows.length + ' 个图标，刷新首页即生效'); }
    else { xlsxStatus('导入后保存失败，请重新登录后再试', false); }
  });
}

// 统一提交配置（保存按钮 / 导入后保存共用）
function submitConfig(done) {
  readSite();
  rebuildOrder();
  var payload = CONFIG;
  if (MY_ROLE === 'admin') {
    payload = JSON.parse(JSON.stringify(CONFIG));
    payload.pages = MINE_PAGES;
    payload.guest = { pages: GUEST_PAGES };
  }
  api('/api/config', 'POST', payload).then(function (r) {
    if (r.ok) { clearDirty(); if (done) done(true); }
    else if (done) done(false);
  }).catch(function () { if (done) done(false); });
}

function setAsDefault() {
  readSite();
  rebuildOrder();
  if (!confirm('把当前的样式、所有分页面（标签/组件/分组）与访客公开页保存为「全局默认」？之后「恢复默认」与新设备将以此为准。')) return;
  var payload = JSON.parse(JSON.stringify(CONFIG));
  payload.pages = MINE_PAGES;
  payload.guest = { pages: GUEST_PAGES };
  api('/api/default', 'POST', payload).then(function (r) {
    if (r.ok) {
      // 同步本地 DEFAULTS，供「恢复默认」使用
      ['site', 'style', 'pages', 'guest', 'search'].forEach(function (k) {
        if (CONFIG[k] !== undefined) DEFAULTS[k] = JSON.parse(JSON.stringify(CONFIG[k]));
      });
      DEFAULTS.pages = JSON.parse(JSON.stringify(MINE_PAGES));
      DEFAULTS.guest = { pages: JSON.parse(JSON.stringify(GUEST_PAGES)) };
      setStatus('已保存为全局默认 ✓', true);
    } else setStatus('保存失败', false);
  }).catch(function (e) { setStatus('保存失败：' + e.message, false); });
}

// ---------- 保存 / 排序 ----------
document.getElementById('saveBtn').onclick = function () {
  submitConfig(function (ok) {
    if (ok) {
      setStatus('已保存 ✓', true);
      toastCenter('保存成功', '配置已写入 data/config.json，刷新首页即生效');
    } else {
      setStatus('保存失败', false);
      toastCenter('保存失败', '登录状态可能已失效，请重新登录', true);
    }
  });
};
// v0.5：顶层混排项（分组占一位；分组内标签不进顶层）
function topLevelIds() {
  return (EP.groups || []).map(function (g) { return 'g:' + g.id; })
    .concat((EP.widgets || []).map(function (w) { return 'w:' + w.id; }))
    .concat((EP.tabs || []).filter(function (t) { return !t.group; }).map(function (t) { return 't:' + t.id; }));
}
function currentOrder() {
  var valid = topLevelIds();
  var order = ((EP.layout && EP.layout.order) || []).filter(function (x) { return valid.indexOf(x) > -1; });
  order = order.filter(function (x, i) { return order.indexOf(x) === i; });
  valid.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });
  return order;
}
async function saveOrder(order) {
  return (await api('/api/order', 'POST', { order: order, pageId: (EP && EP.id) || '', scope: SCOPE })).json();
}
function orderLSKey() { return 'onlytab_order:' + ((EP && EP.id) || 'p1'); }
// v1.0.5：「布局与排序」卡已删，resetLayoutBtn 入口移除（恢复默认顺序走备份恢复）
document.getElementById('syncOrderBtn').onclick = async function () {
  var raw = localStorage.getItem(orderLSKey()) || localStorage.getItem('onlytab_order');
  if (!raw) { setStatus('本机没有待同步的排序', false); return; }
  try {
    var order = JSON.parse(raw);
    var valid = currentOrder();
    if (!Array.isArray(order) || order.length !== valid.length || !valid.every(function (x) { return order.indexOf(x) > -1; })) {
      setStatus('本机排序与当前标签不匹配，已忽略', false); return;
    }
    var j = await saveOrder(order);
    if (j.ok) {
      localStorage.removeItem(orderLSKey());
      localStorage.removeItem('onlytab_order');
      EP.layout.order = order; setStatus('排序已同步 ✓', true);
    }
    else setStatus('同步失败', false);
  } catch (e) { setStatus('同步失败：' + e.message, false); }
};

document.getElementById('addTab').onclick = function () {
  var seq = 1, ids = EP.tabs.map(function (t) { return t.id; });
  while (ids.indexOf('t' + seq) > -1) seq++;
  EP.tabs.push({ id: 't' + seq, name: '新标签', url: 'https://', icon: '' });
  renderTabs();
};
document.getElementById('addEngine').onclick = function () {
  CONFIG.search.engines.push({ key: 'e' + Date.now(), name: '新引擎', url: 'https://www.google.com/search?q={q}' });
  renderEngines(); fillDefaultEngine();
};
document.getElementById('addPageBtn').onclick = addPage;

// ---------- v0.10：预设管理页（增删改 + Excel 导入导出） ----------
function presetStatus(msg, ok) {
  var el = document.getElementById('presetStatus');
  if (!el) return;
  el.style.color = ok === false ? '#dc2626' : '#16a34a';
  el.textContent = msg || '';
  clearTimeout(el._t);
  if (msg) el._t = setTimeout(function () { el.textContent = ''; }, 6000);
}
function renderPresetGrid() {
  var grid = document.getElementById('presetGrid');
  if (!grid) return;
  if (!PRESET_ICONS.length) {
    grid.innerHTML = '<div class="hint" style="font-size:12px;">还没有预设图标，点上面「＋ 新增预设」加一个。</div>';
    return;
  }
  grid.innerHTML = PRESET_ICONS.map(function (p, i) {
    return '<div class="pcell" data-i="' + i + '">' +
      '<img src="' + escapeAttr(p.url) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'" />' +
      '<div class="n" title="' + escapeAttr(p.name) + '">' + escapeHtml(p.name) + '</div>' +
      '<div class="act"><button type="button" data-pe="' + i + '">改</button>' +
      '<button class="del" type="button" data-pd="' + i + '">删</button></div>' +
      '</div>';
  }).join('');
  grid.querySelectorAll('[data-pe]').forEach(function (b) {
    b.onclick = function () { openIconPick(-1); openIpEdit(+b.dataset.pe); };
  });
  grid.querySelectorAll('[data-pd]').forEach(function (b) {
    b.onclick = function () {
      var i = +b.dataset.pd, p = PRESET_ICONS[i];
      if (!p) return;
      if (!confirm('删除预设图标「' + p.name + '」？已用到它的图标不受影响。')) return;
      PRESET_ICONS.splice(i, 1);
      commitPresets();
      renderPresetGrid();
      presetStatus('已删除「' + p.name + '」，点底部「保存」写入服务器', true);
    };
  });
}
(function bindPresetPage() {
  var add = document.getElementById('presetAddBtn');
  if (add) add.onclick = function () { openIconPick(-1); openIpEdit(-1); };
  var manage = document.getElementById('presetManageBtn');
  if (manage) manage.onclick = function () { openIconPick(-1); };
  var ex = document.getElementById('presetExExportBtn');
  if (ex) ex.onclick = async function () {
    ex.disabled = true;
    try {
      var blob = await fetchBlob('/api/presets/export.xlsx');
      saveBlob(blob, 'onlytab-presets.xlsx');
      presetStatus('已导出 ' + PRESET_ICONS.length + ' 个预设图标', true);
    } catch (e) { presetStatus('导出失败：' + e.message, false); }
    ex.disabled = false;
  };
  var tpl = document.getElementById('presetExTplBtn');
  if (tpl) tpl.onclick = async function () {
    tpl.disabled = true;
    try {
      var blob = await fetchBlob('/api/presets/template.xlsx');
      saveBlob(blob, 'onlytab-presets-template.xlsx');
      presetStatus('模板已下载：名称 + 图标地址两列', true);
    } catch (e) { presetStatus('下载失败：' + e.message, false); }
    tpl.disabled = false;
  };
  var imp = document.getElementById('presetExImportBtn');
  var file = document.getElementById('presetExFile');
  if (imp && file) {
    imp.onclick = function () { file.value = ''; file.click(); };
    file.onchange = function () {
      var f = file.files && file.files[0];
      if (!f) return;
      if (!/\.xlsx$/i.test(f.name)) { presetStatus('请选择 .xlsx 文件', false); return; }
      var fr = new FileReader();
      fr.onload = function () {
        presetStatus('正在解析 ' + f.name + ' …', true);
        api('/api/presets/import', 'POST', { filename: f.name, data: String(fr.result || '') })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (!j || !j.ok) { presetStatus((j && j.error) || '解析失败', false); return; }
            PRESET_ICONS = clonePresets(j.presets);
            CONFIG.presets = clonePresets(j.presets);
            renderPresetGrid();
            buildIconPick();
            presetStatus('已导入 ' + j.total + ' 个预设图标（已写入服务器）', true);
          })
          .catch(function (e) { presetStatus('导入失败：' + e.message, false); });
      };
      fr.readAsDataURL(f);
    };
  }
})();

// ---------- 初始化绑定 ----------
bindUpload('siteBgUp', 'siteBgFile', function (url) {
  document.getElementById('bgImage').value = url;
  setBgMode('image'); _selImage = url;
  highlightImage(); updateBgPreview();
});
document.getElementById('bgImage').addEventListener('input', updateBgPreview);
document.getElementById('bgModeCards').addEventListener('change', onBgModeChange);
document.getElementById('weatherProvider').addEventListener('change', updateProviderNote);
bindColorPair('styleTabColor', 'styleTabColorHex');
bindColorPair('bgColor1', 'bgColor1Hex');
bindColorPair('bgColor2', 'bgColor2Hex');
bindBlurPair();
bindWidgetBlurPair();
bindBgFxPair();
buildBgSwatches();
buildIconPick();

// v0.10：分散程度 / 图标底板透明度（range + number 联动）
function bindPair(rangeId, numId, lo, hi, onChange) {
  var r = document.getElementById(rangeId), n = document.getElementById(numId);
  if (!r || !n) return;
  function set(v, from) {
    v = Math.max(lo, Math.min(hi, parseInt(v, 10)));
    if (isNaN(v)) v = lo;
    if (from !== 'range') r.value = String(v);
    if (from !== 'num') n.value = String(v);
    if (onChange) onChange(v);
  }
  r.addEventListener('input', function () { set(r.value, 'range'); });
  n.addEventListener('input', function () { set(n.value, 'num'); });
  n.addEventListener('change', function () { set(n.value, 'num'); });
}
bindPair('styleSpreadRange', 'styleSpreadNum', 1, 12);
bindPair('styleIconBgOp', 'styleIconBgOpNum', 0, 100);
bindColorPair('styleIconBg', 'styleIconBgHex');

// v0.11：主题模式卡片 + 两套背景/文字颜色
(function bindTheme() {
  Array.prototype.forEach.call(document.querySelectorAll('#themeModeCards .mode-card'), function (card) {
    card.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('#themeModeCards .mode-card'), function (c) {
        c.classList.remove('active');
        var i = c.querySelector('input'); if (i) i.checked = false;
      });
      card.classList.add('active');
      var inp = card.querySelector('input'); if (inp) inp.checked = true;
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.theme-bgmode'), function (sel) {
    sel.addEventListener('change', syncThemeSecs);
  });
  ['Day', 'Night'].forEach(function (cap) {
    var im = document.getElementById('theme' + cap + 'Image');
    if (im) im.addEventListener('input', highlightThemeImages);
  });
  bindColorPair('themeDayC1', 'themeDayC1Hex');
  bindColorPair('themeDayC2', 'themeDayC2Hex');
  bindColorPair('themeNightC1', 'themeNightC1Hex');
  bindColorPair('themeNightC2', 'themeNightC2Hex');
  bindColorPair('themeDayText', 'themeDayTextHex');
  bindColorPair('themeNightText', 'themeNightTextHex');
  buildThemeImages();
})();

// v0.4 导出/导入/设为默认按钮
(function bindBackupBtns() {
  var map = {
    exportGlobalBtn: exportGlobal, exportTabsBtn: exportTabs,
    importGlobalBtn: importGlobal, importTabsBtn: importTabs,
    setDefaultBtn: setAsDefault
  };
  Object.keys(map).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.onclick = map[id];
  });
})();

// ---------- 加载 ----------
function renderAll() {
  renderSite();
  renderIconsPlus();
  fillDefaultEngine();
  renderEngines();
  renderTypeDefaults(); // v1.0.4：小组件类型默认样式（全局）；v1.0.5：实例模块已删除
  renderTabs();
  renderGroupList();
  renderPageList();
  renderPresetGrid();
  renderNetPage();
}

// ---------- v1.0.1：内外网自适应配置页 ----------
var NET_CFG = null; // 本页独立配置（走 /api/netconfig，不随全局保存）
function netStatus(msg, isError) {
  var s = document.getElementById('netStatus');
  if (!s) return;
  s.textContent = msg || '';
  s.style.color = isError ? '#dc2626' : '#16a34a';
}
// ---------- v1.0.5：内外网判定方式（多选 + 优先级）与整体测试 ----------
var NET_METHOD_DEFS = [
  { k: 'ddns', n: 'DDNS 匹配', d: '域名解析 IP 与出口比对（IPv4 / IPv6 双栈，任一命中即内网）' },
  { k: 'subnet', n: '内网段匹配', d: '浏览器本机 IP 落在白名单网段（WebRTC）' },
  { k: 'gateway', n: '路由器连通', d: '能连上路由器地址即内网（连不上不下结论）' }
];
function ip4ToIntA(s) {
  var p = String(s || '').split('.'); if (p.length !== 4) return -1;
  var n = 0; for (var i = 0; i < 4; i++) { var x = parseInt(p[i], 10); if (isNaN(x) || x < 0 || x > 255) return -1; n = n * 256 + x; }
  return n >>> 0;
}
function ipInCidrA(ip, cidr) {
  ip = String(ip || ''); cidr = String(cidr || '');
  if (cidr.indexOf('/') < 0) return ip === cidr;
  var parts = cidr.split('/'); var base = ip4ToIntA(parts[0]); var bits = parseInt(parts[1], 10);
  var val = ip4ToIntA(ip);
  if (base < 0 || val < 0 || isNaN(bits) || bits < 0 || bits > 32) return false;
  var mask = bits === 0 ? 0 : (0xFFFFFFFF << (32 - bits)) >>> 0;
  return ((base & mask) >>> 0) === ((val & mask) >>> 0);
}
function v6PrefixOfA(addr, prefix) {
  addr = String(addr || '').toLowerCase().split('%')[0];
  if (!addr || addr.indexOf(':') < 0) return '';
  var half = addr.split('::');
  var head = half[0] ? half[0].split(':') : [];
  var tail = half.length > 1 && half[1] ? half[1].split(':') : [];
  var groups = head.concat(tail);
  var missing = 8 - groups.length;
  if (half.length > 1 && missing > 0) groups = head.concat(new Array(missing).fill('0')).concat(tail);
  var n = 4;
  var m = String(prefix || '').match(/\/(\d{1,3})/);
  if (m) n = Math.max(1, Math.min(8, Math.ceil(parseInt(m[1], 10) / 16)));
  else if (prefix && /^[0-9a-f:]+$/i.test(prefix)) n = Math.max(4, Math.min(8, prefix.split(':').filter(Boolean).length));
  return groups.slice(0, n).join(':');
}
function v6MatchA(a, b, prefix) {
  var pa = v6PrefixOfA(a, prefix), pb = v6PrefixOfA(b, prefix);
  return !!(pa && pb && pa === pb);
}
// 控制台专用：WebRTC/STUN 双栈信号（与首页 netGetICE 同逻辑）
function adminNetICE(cb) {
  try {
    var RTC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (!RTC) { cb({ lanIp: '', pubV4: '', pubV6: '' }); return; }
    var pc = new RTC({ iceServers: [{ urls: 'stun:stun.qq.com:3478' }, { urls: 'stun:stun.miwifi.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }] });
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
        if ((typ === 'srflx' || typ === 'prflx') && !/^(fe80|f[cd][0-9a-f]{2}:)/i.test(ip) && !out.pubV6) out.pubV6 = ip;
      }
      finishPair();
    };
    pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () { finish(); });
    setTimeout(finish, 3500);
  } catch (e) { cb({ lanIp: '', pubV4: '', pubV6: '' }); }
}
// 路由器连通探测（no-cors fetch 能建立连接即可达）
function adminNetProbeRouter(hosts, timeoutMs) {
  var list = String(hosts || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  return new Promise(function (resolve) {
    if (!list.length) return resolve(false);
    var left = list.length, hit = false;
    function done(ok) { if (ok) hit = true; if (--left <= 0) resolve(hit); }
    list.forEach(function (h) {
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
    setTimeout(function () { resolve(hit); }, (timeoutMs || 2500) + 800);
  });
}
function renderNetMethods(list) {
  var box = document.getElementById('netMethodList');
  if (!box) return;
  var enabled = Array.isArray(list) && list.length ? list : NET_METHOD_DEFS.map(function (d) { return d.k; });
  // 全集按已启用顺序在前、未启用的灰显在后，保证拖动顺序直观
  var ordered = enabled.slice();
  NET_METHOD_DEFS.forEach(function (d) { if (ordered.indexOf(d.k) < 0) ordered.push(d.k); });
  box.innerHTML = ordered.map(function (k, i) {
    var def = NET_METHOD_DEFS.filter(function (d) { return d.k === k; })[0] || { k: k, n: k, d: '' };
    var on = enabled.indexOf(k) > -1;
    return '<div class="nm-row" data-k="' + k + '" style="display:flex;gap:8px;align-items:center;margin-bottom:6px;' + (on ? '' : 'opacity:.55;') + '">' +
      '<label style="display:inline-flex;align-items:center;gap:6px;flex:1;margin:0;cursor:pointer;">' +
        '<input type="checkbox" class="nm-chk" data-k="' + k + '"' + (on ? ' checked' : '') + '> <b>' + def.n + '</b>' +
        '<span style="font-size:11.5px;color:#5b6b82;">' + def.d + '</span></label>' +
      '<span style="font-size:11px;color:#5b6b82;flex:0 0 auto;">优先级 ' + (i + 1) + '</span>' +
      '<button class="btn ghost sm" type="button" data-nmup="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
      '<button class="btn ghost sm" type="button" data-nmdown="' + i + '"' + (i === ordered.length - 1 ? ' disabled' : '') + '>↓</button>' +
    '</div>';
  }).join('');
  box.querySelectorAll('.nm-chk').forEach(function (c) {
    c.onchange = function () {
      var cur = collectNetMethods();
      var k = c.dataset.k;
      if (c.checked) { if (cur.indexOf(k) < 0) cur.push(k); }
      else { var ix = cur.indexOf(k); if (ix > -1) cur.splice(ix, 1); }
      NET_CFG.methods = cur;
      renderNetMethods(cur);
    };
  });
  function move(i, d) {
    var arr = ordered.slice();
    var j = i + d;
    if (j < 0 || j >= arr.length) return;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    // 重排后启用集合保持不变，顺序即新优先级
    NET_CFG.methods = arr.filter(function (k) { return collectNetMethods().indexOf(k) > -1; });
    renderNetMethods(NET_CFG.methods);
  }
  box.querySelectorAll('[data-nmup]').forEach(function (b) { b.onclick = function () { move(+b.dataset.nmup, -1); }; });
  box.querySelectorAll('[data-nmdown]').forEach(function (b) { b.onclick = function () { move(+b.dataset.nmdown, 1); }; });
}
function collectNetMethods() {
  return Array.isArray(NET_CFG && NET_CFG.methods) ? NET_CFG.methods.slice() : NET_METHOD_DEFS.map(function (d) { return d.k; });
}
function renderNetPage() {
  var nm = (CONFIG && CONFIG.netMode) || { enabled: false, ddnsHost: '', lanSubnets: [], ipv6Prefix: '' };
  NET_CFG = JSON.parse(JSON.stringify(nm));
  var en = document.getElementById('netEnabled');
  var host = document.getElementById('netDdnsHost');
  var pfx = document.getElementById('netIpv6Prefix');
  if (en) en.checked = nm.enabled === true;
  if (host) host.value = String(nm.ddnsHost || '');
  if (pfx) pfx.value = String(nm.ipv6Prefix || '');
  renderNetSubnets(Array.isArray(nm.lanSubnets) ? nm.lanSubnets : []);
  // v1.0.5：判定方式 + 路由器地址
  NET_CFG.methods = Array.isArray(nm.methods) && nm.methods.length ? nm.methods.slice() : NET_METHOD_DEFS.map(function (d) { return d.k; });
  NET_CFG.routerHost = String(nm.routerHost || '');
  renderNetMethods(NET_CFG.methods);
  var rh = document.getElementById('netRouterHost');
  if (rh) rh.value = NET_CFG.routerHost;
}
function renderNetSubnets(list) {
  var box = document.getElementById('netSubnets');
  if (!box) return;
  if (!Array.isArray(list)) list = [];
  box.innerHTML = '';
  list.forEach(function (s, i) {
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;';
    row.innerHTML =
      '<input type="text" value="' + escapeAttr(s) + '" data-i="' + i + '" class="net-sub" placeholder="192.168.35.0/24" style="flex:1;">' +
      '<button class="btn danger sm" type="button" data-del="' + i + '">删</button>';
    box.appendChild(row);
    row.querySelector('.net-sub').oninput = function (e) { list[i] = e.target.value; };
    row.querySelector('[data-del]').onclick = function () {
      list.splice(i, 1);
      renderNetSubnets(list);
    };
  });
}
function initNetPage() {
  var en = document.getElementById('netEnabled');
  if (en) en.onchange = function () { if (NET_CFG) NET_CFG.enabled = en.checked; };
  var host = document.getElementById('netDdnsHost');
  if (host) host.oninput = function () { if (NET_CFG) NET_CFG.ddnsHost = host.value; };
  var pfx = document.getElementById('netIpv6Prefix');
  if (pfx) pfx.oninput = function () { if (NET_CFG) NET_CFG.ipv6Prefix = pfx.value; };
  var rh = document.getElementById('netRouterHost');
  if (rh) rh.oninput = function () { if (NET_CFG) NET_CFG.routerHost = rh.value; };
  var add = document.getElementById('netSubnetAdd');
  if (add) add.onclick = function () {
    var list = collectNetSubnets();
    if (list.length >= 100) { netStatus('网段数量已达上限（100）', true); return; }
    list.push('');
    renderNetSubnets(list);
  };
  var save = document.getElementById('netSaveBtn');
  if (save) save.onclick = netSave;
  var test = document.getElementById('netTestBtn');
  if (test) test.onclick = netTest;
  var all = document.getElementById('netTestAllBtn');
  if (all) all.onclick = netTestAll;
}
function collectNetSubnets() {
  var inputs = document.querySelectorAll('#netSubnets .net-sub');
  var out = [];
  Array.prototype.forEach.call(inputs, function (el) { out.push(String(el.value || '').trim()); });
  return out.filter(Boolean).slice(0, 100);
}
async function netSave() {
  var btn = document.getElementById('netSaveBtn');
  var payload = {
    enabled: !!(NET_CFG && NET_CFG.enabled),
    ddnsHost: (document.getElementById('netDdnsHost') || {}).value || '',
    ipv6Prefix: (document.getElementById('netIpv6Prefix') || {}).value || '',
    lanSubnets: collectNetSubnets(),
    methods: collectNetMethods(),
    routerHost: (document.getElementById('netRouterHost') || {}).value || ''
  };
  if (payload.enabled && !payload.ddnsHost.trim() && !payload.lanSubnets.length) {
    netStatus('开启后至少要填 DDNS 域名或一条内网段', true);
    return;
  }
  if (btn) btn.disabled = true;
  try {
    var res = await api('/api/netconfig', 'POST', payload);
    var j = await res.json();
    if (!j.ok) throw new Error(j.error || '保存失败');
    CONFIG.netMode = j.netMode;
    netStatus('网络设置已保存', false);
    renderTabs(); // 双地址输入显隐可能变化
  } catch (e) {
    netStatus('保存失败：' + e.message, true);
  } finally { if (btn) btn.disabled = false; }
}
async function netTest() {
  var btn = document.getElementById('netTestBtn');
  var out = document.getElementById('netTestResult');
  if (btn) btn.disabled = true;
  if (out) { out.textContent = '正在解析…'; out.style.color = ''; }
  try {
    // 先测试、后保存：直接用表单当前值测试，不要求先点保存
    var res = await api('/api/nettest', 'POST', {
      ddnsHost: (document.getElementById('netDdnsHost') || {}).value || '',
      ipv6Prefix: (document.getElementById('netIpv6Prefix') || {}).value || '',
      lanSubnets: collectNetSubnets()
    });
    var j = await res.json();
    if (!j.ok && !j.host) throw new Error(j.error || '解析失败');
    // v1.0.5：同时取浏览器 STUN 双栈出口（服务端每次连接只能看到一个族的单个出口 IP）
    var ice = await new Promise(function (r) { adminNetICE(r); });
    var pf = j.ipv6Prefix || '';
    var v4Cands = [];
    if (j.visitorFamily === 4 && j.visitorIp) v4Cands.push(j.visitorIp);
    if (ice.pubV4) v4Cands.push(ice.pubV4);
    var v6Cands = [];
    if (j.visitorFamily === 6 && j.visitorIp) v6Cands.push(j.visitorIp);
    if (ice.pubV6) v6Cands.push(ice.pubV6);
    var m4 = !!(j.v4 && v4Cands.some(function (ip) { return j.v4 === ip; }));
    var m6 = !!(j.v6 && v6Cands.some(function (ip) { return v6MatchA(ip, j.v6, pf); }));
    var lines = [];
    lines.push('域名：' + (j.host || '未配置'));
    if (j.v4) lines.push('DNS A→ ' + j.v4);
    if (j.v6) lines.push('DNS AAAA→ ' + j.v6);
    if (j.visitorIp) lines.push('服务端所见出口：' + j.visitorIp + (j.visitorFamily === 6 ? '（IPv6）' : '（IPv4）'));
    lines.push('本机出口 IPv4（STUN）：' + (ice.pubV4 || '未取到'));
    lines.push('本机出口 IPv6（STUN）：' + (ice.pubV6 || '未取到'));
    if (j.error) lines.push('错误：' + j.error);
    var good = false;
    if (j.v4) {
      lines.push(m4 ? '✅ IPv4 匹配（可判定内网）' : '⚠️ IPv4 不匹配');
      if (m4) good = true;
    }
    if (j.v6) {
      lines.push(m6 ? '✅ IPv6 前缀匹配（可判定内网）' : '⚠️ IPv6 前缀不匹配');
      if (m6) good = true;
    }
    if (out) { out.textContent = lines.join('　|　'); out.style.color = good ? '#0F6E56' : '#a33'; }
  } catch (e) {
    if (out) { out.textContent = '测试失败：' + e.message; out.style.color = '#a33'; }
  } finally { if (btn) btn.disabled = false; }
}

// v1.0.5：内外网整体测试 —— 按启用的判定方式与优先级逐项评估，给出最终结论
async function netTestAll() {
  var btn = document.getElementById('netTestAllBtn');
  var out = document.getElementById('netTestAllResult');
  if (btn) btn.disabled = true;
  if (out) { out.textContent = '正在综合测试（DDNS 解析 + STUN 双栈 + 本机 IP + 路由器连通）…'; out.style.color = ''; }
  try {
    var ddnsHost = (document.getElementById('netDdnsHost') || {}).value || '';
    var pf = (document.getElementById('netIpv6Prefix') || {}).value || '';
    var subs = collectNetSubnets();
    var methods = collectNetMethods();
    var routerHost = (document.getElementById('netRouterHost') || {}).value || '';
    var defs = { ddns: 'DDNS 匹配', subnet: '内网段匹配', gateway: '路由器连通' };
    var res = await api('/api/nettest', 'POST', { ddnsHost: ddnsHost, ipv6Prefix: pf, lanSubnets: subs });
    var j = await res.json();
    var ice = await new Promise(function (r) { adminNetICE(r); });
    var gw = await adminNetProbeRouter(routerHost);
    var v4Cands = [];
    if (j.visitorFamily === 4 && j.visitorIp) v4Cands.push(j.visitorIp);
    if (ice.pubV4) v4Cands.push(ice.pubV4);
    var v6Cands = [];
    if (j.visitorFamily === 6 && j.visitorIp) v6Cands.push(j.visitorIp);
    if (ice.pubV6) v6Cands.push(ice.pubV6);
    var m4 = !!(j.v4 && v4Cands.some(function (ip) { return j.v4 === ip; }));
    var m6 = !!(j.v6 && v6Cands.some(function (ip) { return v6MatchA(ip, j.v6, pf); }));
    var suspect = !!(ice.lanIp && subs.length && !subs.some(function (s) { return ipInCidrA(ice.lanIp, s); }));
    var lines = [];
    lines.push('【信号】');
    lines.push('DNS 解析：' + (j.host ? (j.host + ' → ' + [j.v4, j.v6].filter(Boolean).join(' / ') || '（无记录）') : '未配置'));
    if (j.error) lines.push('解析错误：' + j.error);
    if (j.visitorIp) lines.push('服务端所见出口：' + j.visitorIp + (j.visitorFamily === 6 ? '（IPv6）' : '（IPv4）'));
    lines.push('STUN 出口 IPv4：' + (ice.pubV4 || '未取到') + '　IPv6：' + (ice.pubV6 || '未取到'));
    lines.push('本机 IP（WebRTC）：' + (ice.lanIp || '未取到（浏览器隐私保护时拿不到，跳过该信号）'));
    if (routerHost) lines.push('路由器连通：' + (gw ? '✅ 可达' : '❌ 不可达'));
    lines.push('【判定方式】（按优先级）');
    var verdict = '', why = '';
    for (var i = 0; i < methods.length; i++) {
      var k = methods[i], v = null, txt = '';
      if (k === 'ddns') {
        if (m6) { v = 'lan'; txt = 'IPv6 前缀命中'; }
        else if (m4) { v = suspect ? 'wan' : 'lan'; txt = suspect ? 'IPv4 命中但本机 IP 不在白名单（疑似共享出口）→ 公网' : 'IPv4 命中'; }
        else txt = '不匹配（不下结论，看下一种）';
      } else if (k === 'subnet') {
        if (ice.lanIp && subs.length) {
          if (subs.some(function (s) { return ipInCidrA(ice.lanIp, s); })) { v = 'lan'; txt = '本机 IP ' + ice.lanIp + ' 在白名单内'; }
          else txt = '本机 IP 不在白名单（不下结论）';
        } else txt = '缺少本机 IP 或白名单为空（跳过）';
      } else if (k === 'gateway') {
        if (!routerHost) txt = '未填路由器地址（跳过）';
        else if (gw) { v = 'lan'; txt = '路由器可达 → 内网'; }
        else txt = '路由器不可达（不下结论）';
      }
      lines.push((i + 1) + '. ' + (defs[k] || k) + '：' + (v === 'lan' ? '✅ 内网' : v === 'wan' ? '❌ 公网' : '— ') + '　' + txt);
      if (v && !verdict) { verdict = v; why = (defs[k] || k) + '：' + txt; }
    }
    if (!verdict) { verdict = 'wan'; why = '所有启用方式都不下结论，按公网兜底'; }
    lines.push('【结论】' + (verdict === 'lan' ? '✅ 当前在内网' : '❌ 当前按公网') + '（' + why + '）');
    if (out) { out.innerHTML = lines.map(function (l) { return '<div>' + escapeHtml(l) + '</div>'; }).join(''); out.style.color = verdict === 'lan' ? '#0F6E56' : '#a33'; }
  } catch (e) {
    if (out) { out.textContent = '整体测试失败：' + e.message; out.style.color = '#a33'; }
  } finally { if (btn) btn.disabled = false; }
}

// v0.6：控制台编辑的是「某一个分页面」，EP 指向它
var EP = null;
var EP_KEY = 'onlytab_edit_page';
// v0.8：我的分页面 / 访客公开页各自记住上次编辑的那一页
function epKey() { return EP_KEY + ':' + SCOPE; }
// 内置默认页（把上面的扁平默认包装成单页）
DEFAULTS.pages = [{
  id: 'p1', name: '首页', icon: 'preset:home',
  tabs: DEFAULTS.tabs, widgets: DEFAULTS.widgets,
  groups: DEFAULTS.groups, layout: DEFAULTS.layout
}];
DEFAULTS.guest = { pages: JSON.parse(JSON.stringify(DEFAULTS.pages)) };

function pickEditPage() {
  var ps = CONFIG.pages || [];
  var want = '';
  try { want = sessionStorage.getItem(epKey()) || ''; } catch (e) {}
  var p = ps.filter(function (x) { return x.id === want; })[0];
  return p || ps[0];
}
function normalizeEP() {
  if (!EP) return;
  if (!Array.isArray(EP.tabs)) EP.tabs = [];
  if (!Array.isArray(EP.widgets)) EP.widgets = [];
  if (!Array.isArray(EP.groups)) EP.groups = [];
  if (!EP.layout) EP.layout = { order: [] };
  EP.tabs.forEach(function (t, i) { if (!t.id) t.id = 't' + (i + 1); });
  EP.widgets.forEach(function (w) { if (!Array.isArray(w.images)) w.images = []; }); // v1.0.4：实例样式改由首页右键弹窗维护
}

// ---------- v0.8：作用域（我的分页面 / 访客公开页） ----------
function scopePages() { return SCOPE === 'guest' ? GUEST_PAGES : MINE_PAGES; }
function syncScopeUI() {
  var sw = document.getElementById('scopeSwitch');
  if (sw) {
    Array.prototype.forEach.call(sw.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.dataset.scope === SCOPE);
    });
  }
  var d = document.getElementById('scopeDesc');
  if (d) {
    d.innerHTML = SCOPE === 'guest'
      ? '这是<b>未登录访客</b>看到的公开页，和「我的分页面」完全独立：在这里改标签 / 组件 / 分组 / 顺序，只影响访客；管理员的个人页保持不变。最多 12 页，至少保留 1 页。'
      : '像浏览器标签页一样把图标分成多屏：首页左侧分页栏就是切换入口（鼠标靠近左边缘才滑出，滚轮也能上下翻页）。下面「小组件」「标签」两个子页编辑的是<b>当前选中的这一页</b>（蓝色高亮那张）。最多 12 页，至少保留 1 页。';
  }
}
function switchScope(s) {
  s = (s === 'guest') ? 'guest' : 'mine';
  if (s === SCOPE) return;
  readSite();
  SCOPE = s;
  CONFIG.pages = scopePages();
  EP = pickEditPage() || CONFIG.pages[0];
  EP_SCOPE = s;
  normalizeEP();
  syncScopeUI();
  renderAll();
  setStatus(SCOPE === 'guest' ? '正在编辑「访客公开页」' : '正在编辑「我的分页面」', true);
  showScopeBanner(); // v1.0.5：切作用域同样常驻提示
}

// v1.0.5：把某一页整份复制到另一个作用域（标签 / 组件 / 分组 / 顺序全带过去，两份互相独立）
// v1.0.12：复制不再立即落库 —— 与删除/新增一致，点右下角「保存」才生效
function copyPageTo(i, targetScope) {
  var src = (CONFIG.pages || [])[i];
  if (!src) return;
  var target = targetScope === 'guest' ? GUEST_PAGES : MINE_PAGES;
  if (!Array.isArray(target)) target = [];
  if (target.length >= 12) { setStatus('对方作用域已有 12 页，无法再复制', false); return; }
  if (!confirm('把「' + (src.name || src.id) + '」整页复制到' + (targetScope === 'guest' ? '访客公开页' : '我的分页面') + '？复制后两份互相独立、互不影响（点「保存」生效）。')) return;
  var ids = target.map(function (p) { return p.id; });
  var n = 1;
  while (ids.indexOf('p' + n) > -1) n++;
  var cp = JSON.parse(JSON.stringify(src));
  cp.id = 'p' + n;
  cp.name = ((src.name || src.id) + '·' + (targetScope === 'guest' ? '访客' : '副本')).slice(0, 24);
  target.push(cp);
  markDirty();
  setStatus('已复制到「' + (targetScope === 'guest' ? '访客公开页' : '我的分页面') + '」，点「保存」生效', true);
  if (SCOPE === targetScope) renderPageList();
}
// ---------- v0.6：分页面管理 ----------
function nextPageId() {
  var ids = (CONFIG.pages || []).map(function (p) { return p.id; });
  var n = 1;
  while (ids.indexOf('p' + n) > -1) n++;
  return 'p' + n;
}
function selectEditPage(pid) {
  var ps = CONFIG.pages || [];
  var p = ps.filter(function (x) { return x.id === pid; })[0];
  if (!p) return;
  readSite(); // 先把当前页面上正在编辑的输入落回 EP
  EP = p;
  EP_SCOPE = SCOPE;
  normalizeEP();
  try { sessionStorage.setItem(epKey(), p.id); } catch (e) {}
  renderAll();
  setStatus('正在编辑「' + (p.name || p.id) + '」', true);
  showScopeBanner(); // v1.0.5：右上角常驻提示正在编辑哪个作用域的哪一页
}
// v1.0.5：右上角常驻编辑提示 —— 保持开启直到点「退出」收起
function showScopeBanner() {
  var b = document.getElementById('scopeBanner');
  if (!b) return;
  var t = document.getElementById('scopeBannerTxt');
  var scopeTxt = SCOPE === 'guest' ? '访客公开页' : '我的分页面';
  if (t) t.innerHTML = '正在编辑「<b>' + scopeTxt + '</b>」· ' + escapeHtml((EP && (EP.name || EP.id)) || '');
  b.dataset.scope = SCOPE;
  b.classList.remove('hidden');
}
function hideScopeBanner() {
  var b = document.getElementById('scopeBanner');
  if (b) b.classList.add('hidden');
}
function renderPageList() {
  var box = document.getElementById('pageList');
  if (!box) return;
  var ps = CONFIG.pages || [];
  box.innerHTML = ps.map(function (p, i) {
    // v0.9：编辑态只在「当前作用域」里点亮，避免访客页与我的页互相显示正在编辑
    var on = !!(EP && EP_SCOPE === SCOPE && EP.id === p.id);
    var nT = (p.tabs || []).length, nW = (p.widgets || []).length, nG = (p.groups || []).length;
    return '<div class="pedit' + (on ? ' on' : '') + '">' +
      '<div class="phd">' +
        '<button class="pico" type="button" data-ppick="' + i + '" title="设置分页面图标">' + pageIconCell(p) + '</button>' +
        '<input type="text" class="p-name" data-i="' + i + '" value="' + escapeAttr(p.name || p.id) + '" ' +
          'style="padding:5px 8px;font-size:13px;font-weight:600;" maxlength="24" />' +
        (on ? '<span class="pbadge">正在编辑 · ' + (SCOPE === 'guest' ? '访客页' : '我的页') + '</span>' : '') +
      '</div>' +
      '<div class="pmeta"><span>' + escapeHtml(p.id) + '</span><span>' + nT + ' 个标签</span><span>' +
        nW + ' 个组件</span><span>' + nG + ' 个分组</span></div>' +
      '<div class="pbtns">' +
        (on ? '' : '<button class="btn ghost sm" type="button" data-psel="' + i + '">编辑这一页</button>') +
        '<button class="btn ghost sm" type="button" data-pcopy="' + i + '" title="把这一页整份复制到另一个作用域">' + (SCOPE === 'guest' ? '复制到我的页' : '复制到访客页') + '</button>' +
        '<button class="btn ghost sm" type="button" data-pup="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="btn ghost sm" type="button" data-pdown="' + i + '"' + (i === ps.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="btn danger sm" type="button" data-pdel="' + i + '"' + (ps.length < 2 ? ' disabled' : '') + '>删除</button>' +
      '</div></div>';
  }).join('');
  box.querySelectorAll('.p-name').forEach(function (inp) {
    inp.oninput = function () { CONFIG.pages[+inp.dataset.i].name = inp.value; markDirty(); };
    inp.onchange = function () {
      var p = CONFIG.pages[+inp.dataset.i];
      if (!p.name || !p.name.trim()) p.name = p.id;
      inp.value = p.name;
    };
  });
  box.querySelectorAll('[data-ppick]').forEach(function (b) {
    b.onclick = function () { openPageIcon(+b.dataset.ppick); };
  });
  box.querySelectorAll('[data-psel]').forEach(function (b) {
    b.onclick = function () {
      // v1.0.12：改为弹窗确认 → 跳转到首页对应分页面并自动开启编辑模式
      var p = CONFIG.pages[+b.dataset.psel];
      if (!p) return;
      if (DIRTY &&
          !confirm('当前控制台还有未保存的修改。跳转后控制台的未保存修改会被丢弃（首页编辑不受影响）。\n\n建议先点「保存」再跳转。确定要现在跳转到「' + (p.name || p.id) + '」？')) return;
      if (!confirm('跳转到首页「' + (p.name || p.id) + '」并开启编辑模式？')) return;
      try { localStorage.setItem('onlytab_edit_goto', JSON.stringify({ pageId: p.id, scope: SCOPE, ts: Date.now() })); } catch (e) {}
      location.href = '/';
    };
  });
  // v1.0.5：跨作用域复制分页面（个人页 ↔ 访客页）
  box.querySelectorAll('[data-pcopy]').forEach(function (b) {
    b.onclick = function () { copyPageTo(+b.dataset.pcopy, SCOPE === 'guest' ? 'mine' : 'guest'); };
  });
  box.querySelectorAll('[data-pup]').forEach(function (b) {
    b.onclick = function () {
      var i = +b.dataset.pup;
      if (i <= 0) return;
      var t = CONFIG.pages[i - 1]; CONFIG.pages[i - 1] = CONFIG.pages[i]; CONFIG.pages[i] = t;
      readSite(); renderAll(); markDirty();
    };
  });
  box.querySelectorAll('[data-pdown]').forEach(function (b) {
    b.onclick = function () {
      var i = +b.dataset.pdown;
      if (i >= CONFIG.pages.length - 1) return;
      var t = CONFIG.pages[i + 1]; CONFIG.pages[i + 1] = CONFIG.pages[i]; CONFIG.pages[i] = t;
      readSite(); renderAll(); markDirty();
    };
  });
  box.querySelectorAll('[data-pdel]').forEach(function (b) {
    b.onclick = function () {
      var i = +b.dataset.pdel;
      var p = CONFIG.pages[i];
      if (!p || CONFIG.pages.length < 2) return;
      if (!confirm('删除分页面「' + (p.name || p.id) + '」？这一页的 ' +
        (p.tabs || []).length + ' 个标签、' + (p.widgets || []).length + ' 个组件和 ' +
        (p.groups || []).length + ' 个分组都会一起删除，且不可撤销。')) return;
      CONFIG.pages.splice(i, 1);
      var still = CONFIG.pages.filter(function (x) { return x.id === (EP && EP.id); })[0];
      EP = still || CONFIG.pages[0];
      normalizeEP();
      try { sessionStorage.setItem(epKey(), EP.id); } catch (e) {}
      renderAll();
      markDirty();
      setStatus('分页面已删除，点「保存」生效', true);
    };
  });
  var addBtn = document.getElementById('addPageBtn');
  if (addBtn) addBtn.disabled = ps.length >= 12;
  syncScopeUI();
}
(function bindScopeSwitch() {
  var sw = document.getElementById('scopeSwitch');
  if (!sw) return;
  sw.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-scope]');
    if (b) switchScope(b.dataset.scope);
  });
  // v1.0.5：右上角编辑提示「退出」收起
  var sbc = document.getElementById('scopeBannerClose');
  if (sbc) sbc.onclick = function () { hideScopeBanner(); setStatus('已收起编辑提示（当前页仍处于编辑中）', true); };
})();

function addPage() {
  var ps = scopePages();
  CONFIG.pages = ps;
  if (ps.length >= 12) { alert('最多 12 个分页面'); return; }
  readSite();
  var id = nextPageId();
  var p = {
    id: id, name: '新分页',
    tabs: [], widgets: [], groups: [],
    layout: { order: [], publicReorder: false, autoCompact: true }
  };
  ps.push(p);
  EP = p;
  EP_SCOPE = SCOPE;
  normalizeEP();
  try { sessionStorage.setItem(epKey(), id); } catch (e) {}
  renderAll();
  markDirty();
  switchPage('pages');
  setStatus(SCOPE === 'guest'
    ? '已新增访客公开页「' + p.name + '」，点「保存」生效'
    : '已新增「' + p.name + '」，到「标签」页加图标，点「保存」生效', true);
}

// ---------- v0.7：分页面图标 ----------
function pageIconCell(p) {
  var html = (window.pageIconHTML ? window.pageIconHTML(p && p.icon) : '');
  if (html) return html;
  var ch = window.pageFallbackChar ? window.pageFallbackChar(p && p.name) : '页';
  return '<span class="pch">' + escapeHtml(ch) + '</span>';
}
var _picIdx = -1;
function openPageIcon(i) {
  _picIdx = i;
  var p = (CONFIG.pages || [])[i];
  if (!p) return;
  var grid = document.getElementById('pageIconGrid');
  var order = window.PAGE_ICON_ORDER || [];
  var icons = window.PAGE_ICONS || {};
  grid.innerHTML = order.filter(function (k) { return icons[k]; }).map(function (k) {
    var on = (p.icon === 'preset:' + k) ? ' style="border-color:#3b82f6;background:#e8f1fd;"' : '';
    return '<div class="cell pg" data-pk="' + k + '"' + on + ' title="' + escapeAttr(icons[k].label) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[k].svg + '</svg>' +
      '<div class="n">' + escapeHtml(icons[k].label) + '</div></div>';
  }).join('');
  var now = document.getElementById('pageIconNow');
  if (now) {
    var cur = String(p.icon || '');
    now.textContent = !cur ? '当前：名称首字「' + (window.pageFallbackChar ? window.pageFallbackChar(p.name) : '页') + '」'
      : (cur.indexOf('preset:') === 0 ? '当前：预设图标 ' + cur.slice(7) : '当前：自定义图片');
  }
  document.getElementById('pageIconPick').classList.add('show');
  grid.querySelectorAll('[data-pk]').forEach(function (c) {
    c.onclick = function () {
      var cur = CONFIG.pages[_picIdx];
      if (!cur) return;
      cur.icon = 'preset:' + c.dataset.pk;
      markDirty();
      renderPageList();
      closePageIcon();
      setStatus('分页面图标已更新，点「保存」生效', true);
    };
  });
}
function closePageIcon() {
  var el = document.getElementById('pageIconPick');
  if (el) el.classList.remove('show');
  _picIdx = -1;
}
(function bindPageIconPicker() {
  // v1.0.11：icons+ 匹配直接写进当前分页面图标，而不是只填输入框
  var ipRow = document.querySelector('#pageIconPick .ip-row');
  if (ipRow && window.IconPlusUI) window.IconPlusUI.bind(ipRow, function (u, d, row, err) {
    if (err) { setStatus(err, false); return; }
    var p = CONFIG.pages[_picIdx];
    if (!p) return;
    p.icon = u;
    markDirty(); renderPageList(); closePageIcon();
    setStatus('分页面图标已匹配 icons+，点「保存」生效', true);
  });
  var close = document.getElementById('pageIconClose');
  if (close) close.onclick = closePageIcon;
  var pick = document.getElementById('pageIconPick');
  if (pick) pick.addEventListener('click', function (e) { if (e.target === pick) closePageIcon(); });
  var clear = document.getElementById('pageIconClear');
  if (clear) clear.onclick = function () {
    var p = CONFIG.pages[_picIdx];
    if (!p) return;
    p.icon = '';
    markDirty();
    renderPageList();
    closePageIcon();
    setStatus('已改为名称首字，点「保存」生效', true);
  };
  var up = document.getElementById('pageIconUpload');
  var file = document.getElementById('pageIconFile');
  if (up && file) {
    up.onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      up.textContent = '上传中…';
      uploadFile(f).then(function (url) {
        var p = CONFIG.pages[_picIdx];
        if (p) { p.icon = url; markDirty(); renderPageList(); closePageIcon(); }
        up.textContent = '⬆ 上传图片';
        setStatus('分页面图标已上传，点「保存」生效', true);
      }).catch(function (e) {
        up.textContent = '⬆ 上传图片';
        alert('上传失败：' + e.message);
      });
    };
  }
})();

// ---------- v0.7：用户管理（仅管理员） ----------
var USERS = [];
function userStatus(msg, ok) {
  var el = document.getElementById('userStatus');
  if (!el) return;
  el.style.color = ok ? '#16a34a' : '#dc2626';
  el.textContent = msg || '';
}
function uavatarHTML(name, avatar) {
  var ch = escapeHtml(String(name || '?').trim().charAt(0).toUpperCase());
  if (avatar) return '<span class="uavatar"><img src="' + escapeAttr(avatar) + '" alt="" onerror="this.style.display=\'none\'"></span>';
  return '<span class="uavatar ch">' + ch + '</span>';
}
function renderUsers() {
  var box = document.getElementById('userList');
  if (!box) return;
  var admin = '<div class="uitem">' +
    '<div class="uhd">' + uavatarHTML(CURRENT_USER || 'admin', MY_AVATAR) +
      '<span class="uname">' + escapeHtml(CURRENT_USER || 'admin') + '</span><span class="ubadge admin">管理员</span></div>' +
    '<div class="umeta">可以管理我的分页面、访客公开页、全局样式、全局默认与所有用户</div></div>';
  var items = (USERS || []).map(function (u) {
    var d = '';
    try { d = new Date(u.createdAt || Date.now()).toLocaleDateString('zh-CN'); } catch (e) {}
    var canEdit = u.canEdit !== false, canUpload = u.canUpload !== false;
    var isAdminUser = u.isAdmin === true;
    return '<div class="uitem">' +
      '<div class="uhd">' + uavatarHTML(u.user, u.avatar) +
        '<span class="uname">' + escapeHtml(u.user) + '</span>' + (isAdminUser ? '<span class="ubadge admin">管理员</span>' : '<span class="ubadge">用户</span>') + '</div>' +
      '<div class="umeta">' + (u.pages || 0) + ' 个分页面 · ' + (u.tabs || 0) + ' 个标签' + (d ? ' · ' + escapeHtml(d) + ' 创建' : '') +
        ' · 权限：' + (isAdminUser ? '<b>管理员（全部权限）</b>' : (canEdit ? '可编辑' : '<span style="color:#dc2626;">禁编辑</span>') +
        ' / ' + (canUpload ? '可上传' : '<span style="color:#dc2626;">禁上传</span>')) + '</div>' +
      '<div class="ubtns">' +
        '<button class="btn ghost sm' + (isAdminUser ? ' on' : '') + '" type="button" data-uperm-admin="' + escapeAttr(u.id) + '" title="开启后该用户拥有管理员权限：可进控制台、编辑全站与访客公开页；关闭后重新登录生效">' + (isAdminUser ? '管理员：开' : '设为管理员') + '</button>' +
        '<button class="btn ghost sm" type="button" data-uperm-edit="' + escapeAttr(u.id) + '" title="允许/禁止该用户编辑自己的标签、分页面与组件"' + (isAdminUser ? ' disabled' : '') + '>' + (canEdit ? '编辑：开' : '编辑：关') + '</button>' +
        '<button class="btn ghost sm" type="button" data-uperm-up="' + escapeAttr(u.id) + '" title="允许/禁止该用户上传图片文件做图标"' + (isAdminUser ? ' disabled' : '') + '>' + (canUpload ? '上传：开' : '上传：关') + '</button>' +
        '<button class="btn ghost sm" type="button" data-upass="' + escapeAttr(u.id) + '">重置密码</button>' +
        '<button class="btn ghost sm" type="button" data-urname="' + escapeAttr(u.id) + '">改名</button>' +
        '<button class="btn danger sm" type="button" data-udel="' + escapeAttr(u.id) + '">删除</button>' +
      '</div></div>';
  }).join('');
  box.innerHTML = admin + items;
  // v1.0.3：权限开关（编辑 / 上传），服务端即时生效；v1.0.10：管理员协管
  function togglePerm(btn, uid, key) {
    var u = USERS.filter(function (x) { return x.id === uid; })[0];
    if (!u) return;
    var next = key === 'isAdmin' ? !(u.isAdmin === true) : !(u[key] !== false); // 当前缺省 = 开
    btn.disabled = true;
    var payload = { action: 'perms', id: u.id };
    payload[key] = next;
    api('/api/users', 'POST', payload)
      .then(function (r) { return r.json(); })
      .then(function (j) {
        btn.disabled = false;
        if (j.ok) {
          USERS = j.users || []; renderUsers();
          userStatus(key === 'isAdmin'
            ? (next ? '已将「' + u.user + '」设为管理员，该用户重新登录后生效' : '已收回「' + u.user + '」的管理员权限，重新登录后生效')
            : '已更新「' + u.user + '」的权限，即时生效', true);
        }
        else userStatus(j.error || '权限更新失败', false);
      })
      .catch(function (e) { btn.disabled = false; userStatus('权限更新失败：' + e.message, false); });
  }
  box.querySelectorAll('[data-uperm-edit], [data-uperm-up], [data-uperm-admin]').forEach(function (b) {
    b.onclick = function () {
      var uid = b.dataset.upermEdit || b.dataset.upermUp || b.dataset.upermAdmin || '';
      var key = b.hasAttribute('data-uperm-edit') ? 'canEdit' : b.hasAttribute('data-uperm-up') ? 'canUpload' : 'isAdmin';
      if (key === 'isAdmin' && !confirm('确认切换该用户的管理员权限？该用户会被强制退出登录，重新登录后按新角色生效。')) return;
      togglePerm(b, uid, key);
    };
  });
  box.querySelectorAll('[data-upass]').forEach(function (b) {
    b.onclick = function () {
      var u = USERS.filter(function (x) { return x.id === b.dataset.upass; })[0];
      if (!u) return;
      var np = window.prompt('为「' + u.user + '」设置新密码（至少 6 位）', '');
      if (np === null) return;
      if (np.length < 6) { userStatus('密码至少 6 位', false); return; }
      api('/api/users', 'POST', { action: 'pass', id: u.id, pass: np }).then(function (r) { return r.json(); }).then(function (j) {
        if (j.ok) { USERS = j.users || []; renderUsers(); userStatus('密码已重置，该用户需重新登录', true); }
        else userStatus(j.error || '重置失败', false);
      }).catch(function (e) { userStatus('重置失败：' + e.message, false); });
    };
  });
  box.querySelectorAll('[data-urname]').forEach(function (b) {
    b.onclick = function () {
      var u = USERS.filter(function (x) { return x.id === b.dataset.urname; })[0];
      if (!u) return;
      var nn = window.prompt('新的用户名', u.user);
      if (nn === null) return;
      nn = String(nn).trim();
      if (!nn) return;
      api('/api/users', 'POST', { action: 'rename', id: u.id, user: nn }).then(function (r) { return r.json(); }).then(function (j) {
        if (j.ok) { USERS = j.users || []; renderUsers(); userStatus('已改名', true); }
        else userStatus(j.error || '改名失败', false);
      }).catch(function (e) { userStatus('改名失败：' + e.message, false); });
    };
  });
  box.querySelectorAll('[data-udel]').forEach(function (b) {
    b.onclick = function () {
      var u = USERS.filter(function (x) { return x.id === b.dataset.udel; })[0];
      if (!u) return;
      if (!confirm('删除用户「' + u.user + '」？他的 ' + (u.pages || 0) + ' 个分页面与全部标签都会一起删除，且不可恢复。')) return;
      api('/api/users', 'POST', { action: 'delete', id: u.id }).then(function (r) { return r.json(); }).then(function (j) {
        if (j.ok) { USERS = j.users || []; renderUsers(); userStatus('用户已删除', true); }
        else userStatus(j.error || '删除失败', false);
      }).catch(function (e) { userStatus('删除失败：' + e.message, false); });
    };
  });
}
// v0.8：待审批注册申请
function renderRegs() {
  var box = document.getElementById('regList');
  var empty = document.getElementById('regEmpty');
  if (!box) return;
  if (!REGS || !REGS.length) {
    box.innerHTML = '';
    if (empty) empty.classList.remove('hidden');
    return;
  }
  if (empty) empty.classList.add('hidden');
  box.innerHTML = REGS.map(function (r) {
    var d = '';
    try { d = new Date(r.createdAt || Date.now()).toLocaleString('zh-CN'); } catch (e) {}
    return '<div class="uitem pending">' +
      '<div class="uhd">' + uavatarHTML(r.user, '') +
        '<span class="uname">' + escapeHtml(r.user) + '</span><span class="ubadge wait">待审批</span></div>' +
      '<div class="umeta">' + (r.note ? '备注：' + escapeHtml(r.note) + ' · ' : '') + escapeHtml(d) + '</div>' +
      '<div class="ubtns">' +
        '<button class="btn sm" type="button" data-regok="' + escapeAttr(r.id) + '">✓ 通过</button>' +
        '<button class="btn danger sm" type="button" data-regno="' + escapeAttr(r.id) + '">拒绝</button>' +
      '</div></div>';
  }).join('');
  box.querySelectorAll('[data-regok]').forEach(function (b) {
    b.onclick = function () {
      var r = REGS.filter(function (x) { return x.id === b.dataset.regok; })[0];
      if (!r) return;
      if (!confirm('通过「' + r.user + '」的注册申请？会立即创建一个普通用户，初始分页面复制自访客公开页。')) return;
      b.disabled = true;
      api('/api/registrations', 'POST', { action: 'approve', id: r.id }).then(function (res) { return res.json(); }).then(function (j) {
        if (j.ok) {
          REGS = j.registrations || [];
          if (Array.isArray(j.users)) USERS = j.users;
          renderRegs(); renderUsers();
          userStatus('已通过「' + r.user + '」，他可以直接登录了', true);
        } else userStatus(j.error || '审批失败', false);
        b.disabled = false;
      }).catch(function (e) { b.disabled = false; userStatus('审批失败：' + e.message, false); });
    };
  });
  box.querySelectorAll('[data-regno]').forEach(function (b) {
    b.onclick = function () {
      var r = REGS.filter(function (x) { return x.id === b.dataset.regno; })[0];
      if (!r) return;
      if (!confirm('拒绝「' + r.user + '」的注册申请？')) return;
      api('/api/registrations', 'POST', { action: 'reject', id: r.id }).then(function (res) { return res.json(); }).then(function (j) {
        if (j.ok) { REGS = j.registrations || []; renderRegs(); userStatus('已拒绝该申请', true); }
        else userStatus(j.error || '操作失败', false);
      }).catch(function (e) { userStatus('操作失败：' + e.message, false); });
    };
  });
}
function loadUsers() {
  return api('/api/users', 'GET').then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.ok) {
      USERS = j.users || [];
      REGS = j.registrations || [];
      renderUsers();
      renderRegs();
    }
  }).catch(function () {});
}
(function bindUsers() {
  var btn = document.getElementById('addUserBtn');
  if (!btn) return;
  btn.onclick = function () {
    var nEl = document.getElementById('newUserName');
    var pEl = document.getElementById('newUserPass');
    var name = (nEl.value || '').trim();
    var pass = pEl.value || '';
    if (!name) { userStatus('请输入用户名', false); nEl.focus(); return; }
    if (pass.length < 6) { userStatus('密码至少 6 位', false); pEl.focus(); return; }
    btn.disabled = true;
    api('/api/users', 'POST', { action: 'add', user: name, pass: pass }).then(function (r) { return r.json(); }).then(function (j) {
      btn.disabled = false;
      if (j.ok) {
        USERS = j.users || [];
        renderUsers();
        nEl.value = ''; pEl.value = '';
        userStatus('已创建「' + name + '」，用该账号登录即可看到自己的标签页', true);
      } else userStatus(j.error || '创建失败', false);
    }).catch(function (e) { btn.disabled = false; userStatus('创建失败：' + e.message, false); });
  };
})();

async function load() {
  try {
    // v0.7：先确认身份（管理员 / 普通用户），普通用户拿到的是自己的分页面
    var me = await (await api('/api/me', 'GET')).json();
    CURRENT_USER = me.user || '';
    MY_ROLE = me.role === 'user' ? 'user' : 'admin';
    MY_AVATAR = me.avatar || '';
    // v1.0.3：左上角品牌标签跟随服务端版本号（发版只改 server.js 的 APP_VERSION）
    var bv = document.getElementById('brandVer');
    if (bv) bv.textContent = '控制台 · v' + (me.ver || '1.0');
    applyRoleUI();
    // v0.4：加载管理员保存的「全局默认」用于「恢复默认」；失败则保留内置 DEFAULTS
    if (MY_ROLE === 'admin') {
      try {
        var def = await (await api('/api/default', 'GET')).json();
        if (def && typeof def === 'object') {
          ['site', 'style', 'search', 'pages', 'guest'].forEach(function (k) {
            if (def[k] !== undefined) DEFAULTS[k] = JSON.parse(JSON.stringify(def[k]));
          });
        }
      } catch (e) {}
    }
    CONFIG = await (await api('/api/config')).json();
    if (!CONFIG.iconsplus) CONFIG.iconsplus = JSON.parse(JSON.stringify(DEFAULTS.iconsplus));
    if (window.IconPlusUI) window.IconPlusUI.configure(CONFIG.iconsplus);
    if (MY_ROLE === 'user') {
      MINE_PAGES = (Array.isArray(me.pages) && me.pages.length)
        ? JSON.parse(JSON.stringify(me.pages)) : JSON.parse(JSON.stringify(DEFAULTS.pages));
      GUEST_PAGES = [];
    } else {
      // v0.8：管理员拿到「我的分页面」+「访客公开页」两套
      // v0.9：必须深拷贝，否则两套数据（含两套同 id 的分页面）会共用同一份对象引用，
      //       造成「编辑访客页时我的分页面也显示正在编辑」这类串作用域的问题
      MINE_PAGES = (Array.isArray(CONFIG.pages) && CONFIG.pages.length)
        ? JSON.parse(JSON.stringify(CONFIG.pages)) : JSON.parse(JSON.stringify(DEFAULTS.pages));
      GUEST_PAGES = (CONFIG.guest && Array.isArray(CONFIG.guest.pages) && CONFIG.guest.pages.length)
        ? JSON.parse(JSON.stringify(CONFIG.guest.pages)) : JSON.parse(JSON.stringify(MINE_PAGES));
    }
    SCOPE = 'mine';
    EP_SCOPE = 'mine';
    CONFIG.pages = MINE_PAGES;
    if (!Array.isArray(CONFIG.pages) || !CONFIG.pages.length) {
      CONFIG.pages = JSON.parse(JSON.stringify(DEFAULTS.pages));
      MINE_PAGES = CONFIG.pages;
    }
    syncPresetsFromConfig();
    EP = pickEditPage();
    normalizeEP();
    if (!CONFIG.site) CONFIG.site = {};
    if (CONFIG.site.customCss == null) CONFIG.site.customCss = '';
    var accUser = document.getElementById('accUser');
    if (accUser) accUser.value = CURRENT_USER;
    renderAccAvatar();
    showLogin(false);
    renderAll();
    injectResetButtons();
    bindIconsPlus();
    if (window.IconPlusUI) window.IconPlusUI.bindAll(document, ipMatchNotice);
    initNetPage();
    syncScopeUI();
    if (MY_ROLE === 'admin') loadUsers();
    initAdminTour();
  } catch (e) {
    if (e.message !== 'unauthorized') alert('加载失败：' + e.message);
  }
}

// v0.7：按角色显示可用的控制台功能
function applyRoleUI() {
  var isAdmin = MY_ROLE === 'admin';
  document.body.classList.toggle('role-user', !isAdmin);
  Array.prototype.forEach.call(document.querySelectorAll('[data-admin-only]'), function (el) {
    el.classList.toggle('hidden', !isAdmin);
  });
  var who = document.getElementById('whoami');
  if (who) {
    who.classList.remove('hidden');
    who.textContent = CURRENT_USER ? ((isAdmin ? '管理员 · ' : '用户 · ') + CURRENT_USER) : '控制台';
  }
  var lo = document.getElementById('logoutBtn');
  if (lo) lo.classList.remove('hidden');
  var an = document.getElementById('accountNav');
  if (an) {
    var asp = an.querySelector('span');
    if (asp) asp.textContent = isAdmin ? '账号与用户' : '我的账号';
    else an.textContent = isAdmin ? '账号与用户' : '我的账号';
  }
  if (!isAdmin) {
    var pt = document.getElementById('pageTitle');
    if (pt) pt.textContent = '我的标签页';
    var ps2 = document.getElementById('pageSub');
    if (ps2) ps2.textContent = '这里只管理你自己的分页面与图标';
  }
  var active = document.querySelector('.nav button.active');
  if (active && active.classList.contains('hidden')) switchPage('pages');
}

// ---------- v1.0：控制台指引 ----------
function adminTourSteps() {
  // 手机端：侧栏收进汉堡按钮，换一套指向始终可见元素的指引，避免挖孔定位到抽屉外
  if (window.innerWidth <= 900) {
    return [
      { sel: '#menuBtn', pad: 8, radius: 12,
        title: '点这里打开菜单',
        desc: '左边的功能菜单收进了这个按钮，点一下就会从左侧滑出来，像面板一样。' },
      { sel: '#pageTitle', pad: 8,
        title: '当前页面',
        desc: '顶部显示你正在编辑的功能页；选完菜单项会自动切到这里，并收起菜单。' },
      { sel: '.savebar', pad: 4, radius: 10,
        title: '改完记得保存',
        desc: '保存后首页立刻生效；想反悔可以到「备份与恢复」导出 / 导入整份配置。' },
      { sel: '#menuBtn', pad: 8,
        title: '回首页看效果',
        desc: '从左侧菜单点「← 返回首页」即可。首页空白处右键能添加图标，图标右键有打开 / 复制链接 / 编辑。' }
    ];
  }
  return [
    { sel: '.brand', pad: 6, radius: 12,
      title: '这里是 OnlyTab 控制台',
      desc: '左边是功能分组，中间是编辑区。改完点<b>保存</b>，首页立刻生效。' },
    { sel: '#nav [data-page="site"]', pad: 6,
      title: '站点与样式',
      desc: '站点标题、版权备案、<b>日间 / 夜间主题</b>、字体字号、访客权限与两个指引的开关，都在这一页。' },
    { sel: '#nav [data-page="pages"]', pad: 6,
      title: '分页面',
      desc: '一屏放不下就分页。这里可以在「我的分页面」和<b>访客公开页</b>之间切换 —— 未登录访客看到的是后者。' },
    { sel: '#nav [data-page="widgets"]', pad: 6,
      title: '小组件',
      desc: '日历 / 天气 / 图片轮播都能加多个实例，各自设大小与样式；天气在这里指定城市与数据源。' },
    { sel: '#nav [data-page="tabs"]', pad: 6,
      title: '标签清单',
      desc: '批量维护图标，支持 <b>Excel 导入 / 导出</b>，换机迁移一张表就够。开启内外网后，这里每个标签可填内网 / 公网两套地址。' },
    { sel: '#nav [data-page="net"]', pad: 6,
      title: '内外网自适应（新）',
      desc: '在这里开启功能、填 DDNS 域名或内网段作为自动判据，页内有<b>完整配置指引</b>。开启后首页左上角出现三态按钮，标签按网络自动选地址。' },
    { sel: '.savebar', pad: 4, radius: 10,
      title: '改完记得保存',
      desc: '保存后首页立刻生效；想反悔可以到「备份与恢复」导出 / 导入整份配置。' },
    { sel: '#homeBtn', pad: 6,
      title: '回首页看效果',
      desc: '首页空白处右键能添加图标、图标右键有打开 / 复制链接 / 编辑，登录后还能进编辑模式拖动排序。' }
  ];
}

function initAdminTour() {
  if (!window.OnlyTabTour) return;
  var g = (CONFIG && CONFIG.guide) || {};
  var force = /[?&]tour=1/.test(location.search);
  if (!force) {
    if ((g.admin || 'first') !== 'first') return;
    try { if (localStorage.getItem('onlytab_tour_admin') === '1') return; } catch (e) {}
  }
  setTimeout(function () {
    window.OnlyTabTour.start(adminTourSteps(), {
      kicker: '控制台指引', doneText: '开始配置', key: 'onlytab_tour_admin'
    });
  }, 800);
}

(function bindTourPreview() {
  var b = document.getElementById('tourPreviewAdmin');
  if (b) b.onclick = function () {
    if (!window.OnlyTabTour) return;
    window.OnlyTabTour.start(adminTourSteps(), {
      kicker: '控制台指引', doneText: '开始配置', key: 'onlytab_tour_admin'
    });
  };
})();

if (TOKEN) load(); else showLogin(true);
