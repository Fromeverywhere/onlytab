'use strict';

var TOKEN = sessionStorage.getItem('onlytab_admin_token') || localStorage.getItem('onlytab_admin_token') || '';
var CURRENT_USER = '';
var CONFIG = null;

// 背景预设（5 个渐变方案）
var BG_PRESETS = [
  'linear-gradient(135deg,#1e3c72 0%,#2a5298 50%,#6dd5ed 100%)',
  'linear-gradient(135deg,#667eea 0%,#764ba2 100%)',
  'linear-gradient(135deg,#f6d365 0%,#fda085 100%)',
  'linear-gradient(135deg,#43e97b 0%,#38f9d7 100%)',
  'linear-gradient(135deg,#0f2027 0%,#203a43 50%,#2c5364 100%)'
];
var BG_PRESET_LABELS = ['深蓝', '紫粉', '日落', '薄荷', '暗夜'];
var BG_IMAGES = [
  'https://picsum.photos/seed/onlytab-a/1920/1080',
  'https://picsum.photos/seed/onlytab-b/1920/1080',
  'https://picsum.photos/seed/onlytab-c/1920/1080'
];
// 预设图标：已保存到本地 public/icons，直接走 /icons/xxx.png，不再依赖图床
var PRESET_ICONS = [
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

// 与服务端默认一致的兜底默认（用于「恢复默认」）
var DEFAULTS = {
  site: { title: 'OnlyTab', copyright: 'Fromeverywhere © 2026 OnlyTab', icp: '', police: '', policeIcon: true, background: '',
    bgMode: 'default', bgValue: '', bgColor1: '#1e3c72', bgColor2: '#6dd5ed', bgImage: '', bgBlur: 14,
    bgFxMode: 'none', bgFxIntensity: 8 },
  search: {
    defaultEngine: 'baidu',
    engines: [
      { key: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd={q}' },
      { key: 'bing', name: '必应', url: 'https://www.bing.com/search?q={q}' },
      { key: 'google', name: 'Google', url: 'https://www.google.com/search?q={q}' },
      { key: 'sogou', name: '搜狗', url: 'https://www.sogou.com/web?query={q}' },
      { key: 'so', name: '360', url: 'https://www.so.com/s?q={q}' }
    ]
  },
  weather: { mode: 'auto', city: '', provider: 'chinaweather', qweatherPrivateKey: '', qweatherKid: '', qweatherProjectId: '' },
  style: { columns: 12, iconSize: 46, fontWeight: 400, showSeconds: true, timeFontWeight: 400, timeFontSize: 76,
    timeColor: '#ffffff', tabColor: '#ffffff', iconSpread: 3, mobileColumns: 4, mobileIconSize: 38, mobileTimeSize: 40,
    mobileTabFontSize: 12, mobileMaxTabs: 0 },
  layout: { order: [
    't:t1','t:t2','t:t3','t:t4','t:t5','t:t6','t:t7','t:t8','t:t9','t:t10','t:t11','t:t12',
    't:t13','t:t14','t:t15','t:t16','t:t17','t:t18','t:t19','t:t20','t:t21','t:t22','t:t23','t:t24',
    'w:weather','w:calendar','w:image'
  ], publicReorder: false },
  widgets: [
    { id: 'weather', type: 'weather', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4 },
    { id: 'calendar', type: 'calendar', span: 4, rowSpan: 2, image: '', link: '', images: [], scroll: false, scrollInterval: 4 },
    { id: 'image', type: 'image', span: 4, rowSpan: 2, image: 'https://picsum.photos/seed/onlytab-widget/800/420', link: '', images: [], scroll: false, scrollInterval: 4 }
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
function switchPage(name) {
  Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) {
    b.classList.toggle('active', b.dataset.page === name);
  });
  Array.prototype.forEach.call(document.querySelectorAll('.page'), function (s) {
    s.classList.toggle('hidden', s.dataset.page !== name);
  });
}
document.getElementById('nav').addEventListener('click', function (e) {
  var b = e.target.closest('.nav button');
  if (b) switchPage(b.dataset.page);
});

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
function showLogin(show) { document.getElementById('loginMask').classList.toggle('hidden', !show); }

document.getElementById('loginBtn').onclick = doLogin;
document.getElementById('loginPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
document.getElementById('loginUser').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
async function doLogin() {
  var u = document.getElementById('loginUser').value.trim();
  var p = document.getElementById('loginPass').value;
  document.getElementById('loginErr').textContent = '';
  try {
    var j = await (await fetch('/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: u, pass: p })
    })).json();
    if (j.ok) {
      TOKEN = j.token; CURRENT_USER = j.user;
      sessionStorage.setItem('onlytab_admin_token', TOKEN);
      localStorage.setItem('onlytab_admin_token', TOKEN);
      load();
    } else document.getElementById('loginErr').textContent = '用户名或密码错误';
  } catch (e) { document.getElementById('loginErr').textContent = '登录失败：' + e.message; }
}

// ---------- 修改账号 ----------
document.getElementById('accBtn').onclick = async function () {
  var nu = document.getElementById('accUser').value.trim();
  var np = document.getElementById('accPass').value;
  var status = document.getElementById('accStatus');
  status.style.color = '#dc2626';
  if (!nu) { status.textContent = '用户名不能为空'; return; }
  if (np && np.length < 6) { status.textContent = '密码至少 6 位'; return; }
  try {
    var j = await (await api('/api/account', 'POST', { user: nu, pass: np })).json();
    if (j.ok) {
      status.style.color = '#16a34a'; status.textContent = '已修改，请重新登录';
      TOKEN = ''; CURRENT_USER = '';
      sessionStorage.removeItem('onlytab_admin_token');
      localStorage.removeItem('onlytab_admin_token');
      document.getElementById('accPass').value = '';
      setTimeout(function () { showLogin(true); }, 800);
    } else status.textContent = j.error || '修改失败';
  } catch (e) { status.textContent = '修改失败：' + e.message; }
};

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
  if (msg) setTimeout(function () { s.textContent = ''; }, 3000);
}

// ---------- 渲染：标签（紧凑多列） ----------
function renderTabs() {
  var box = document.getElementById('tabs');
  box.innerHTML = '';
  CONFIG.tabs.forEach(function (t, i) {
    var item = document.createElement('div');
    item.className = 'tedit';
    item.innerHTML =
      '<div class="trow">' +
        '<div class="ic" id="prev-' + i + '" title="点击选预设图标">' + iconPreview(t.icon, t.name) + '</div>' +
        '<input type="text" placeholder="名称" value="' + escapeAttr(t.name) + '" data-i="' + i + '" class="t-name" style="flex:1">' +
      '</div>' +
      '<input type="text" placeholder="跳转 URL（https://...）" value="' + escapeAttr(t.url) + '" data-i="' + i + '" class="t-url" style="width:100%;margin-bottom:6px">' +
      '<input type="text" placeholder="图标 URL 或选预设" value="' + escapeAttr(t.icon) + '" data-i="' + i + '" class="t-icon" style="width:100%;margin-bottom:6px">' +
      '<div class="mini">' +
        '<span class="pickbtn" data-pick="' + i + '">预设图标</span>' +
        '<span class="pickbtn" id="up-' + i + '">上传</span>' +
        '<input type="file" id="upf-' + i + '" accept="image/*" class="hidden">' +
        '<button class="btn ghost sm" type="button" data-up="' + i + '">↑</button>' +
        '<button class="btn ghost sm" type="button" data-down="' + i + '">↓</button>' +
        '<button class="btn danger sm" type="button" data-del="' + i + '">删</button>' +
      '</div>';
    box.appendChild(item);
    item.querySelector('.t-name').oninput = function (e) { CONFIG.tabs[i].name = e.target.value; document.getElementById('prev-' + i).innerHTML = iconPreview(CONFIG.tabs[i].icon, CONFIG.tabs[i].name); };
    item.querySelector('.t-url').oninput = function (e) { CONFIG.tabs[i].url = e.target.value; };
    var iconInput = item.querySelector('.t-icon');
    iconInput.oninput = function (e) { CONFIG.tabs[i].icon = e.target.value; document.getElementById('prev-' + i).innerHTML = iconPreview(CONFIG.tabs[i].icon, CONFIG.tabs[i].name); };
    document.getElementById('prev-' + i).onclick = function () { openIconPick(i); };
    item.querySelector('[data-pick]').onclick = function () { openIconPick(i); };
    document.getElementById('up-' + i).onclick = function () { document.getElementById('upf-' + i).click(); };
    document.getElementById('upf-' + i).onchange = function () {
      if (this.files && this.files[0]) {
        uploadFile(this.files[0]).then(function (url) {
          CONFIG.tabs[i].icon = url; iconInput.value = url;
          document.getElementById('prev-' + i).innerHTML = iconPreview(url, CONFIG.tabs[i].name);
        }).catch(function (e) { alert('上传失败：' + e.message); });
      }
    };
  });
  box.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { move(CONFIG.tabs, +b.dataset.up, -1); renderTabs(); }; });
  box.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { move(CONFIG.tabs, +b.dataset.down, 1); renderTabs(); }; });
  box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { CONFIG.tabs.splice(+b.dataset.del, 1); renderTabs(); }; });
}

// ---------- 渲染：小组件实例（可重复添加 / 调整大小 / 图片组件） ----------
var WIDGET_LABELS = { weather: '天气', calendar: '日历', image: '图片' };
function nextWidgetId() {
  var seq = 1;
  var ids = (CONFIG.widgets || []).map(function (w) { return w.id; });
  while (ids.indexOf('w' + seq) > -1) seq++;
  return 'w' + seq;
}
function renderWidgetList() {
  var box = document.getElementById('widgetList');
  if (!box) return;
  box.innerHTML = '';
  (CONFIG.widgets || []).forEach(function (w, i) {
    if (!Array.isArray(w.images)) w.images = [];
    var item = document.createElement('div');
    item.className = 'wedit';
    var typeSel = '<select class="w-type" data-i="' + i + '">' +
      ['weather', 'calendar', 'image'].map(function (t) {
        return '<option value="' + t + '"' + (w.type === t ? ' selected' : '') + '>' + WIDGET_LABELS[t] + '</option>';
      }).join('') + '</select>';
    var spanOpts = '';
    for (var c = 1; c <= 16; c++) spanOpts += '<option value="' + c + '"' + ((parseInt(w.span, 10) || 4) === c ? ' selected' : '') + '>' + c + ' 列</option>';
    var rowOpts = '';
    for (var r = 1; r <= 8; r++) rowOpts += '<option value="' + r + '"' + ((parseInt(w.rowSpan, 10) || 2) === r ? ' selected' : '') + '>' + r + ' 行</option>';
    var detail = '';
    if (w.type === 'image') {
      var imgRows = w.images.map(function (im, j) {
        return '<div class="wimg-row" data-j="' + j + '">' +
          '<div class="row" style="gap:6px;margin-bottom:4px">' +
            '<div style="flex:1"><label class="wlabel">图 ' + (j + 1) + ' 图片地址</label>' +
            '<input type="text" class="wimg-url" data-i="' + i + '" data-j="' + j + '" value="' + escapeAttr(im.url || '') + '" placeholder="https://... 或 /uploads/..."></div>' +
            '<div style="flex:0 0 auto;display:flex;align-items:flex-end;gap:4px;padding-bottom:1px">' +
              '<button class="btn ghost sm" type="button" data-wimganyup="' + i + '-' + j + '">上传</button>' +
              '<input type="file" id="wimgf-' + i + '-' + j + '" accept="image/*" class="hidden">' +
              '<button class="btn danger sm" type="button" data-wimgdel="' + i + '-' + j + '">✕</button>' +
            '</div></div>' +
          '<input type="text" class="wimg-link" data-i="' + i + '" data-j="' + j + '" value="' + escapeAttr(im.link || '') + '" placeholder="图 ' + (j + 1) + ' 点击跳转 URL（留空不可点）">' +
        '</div>';
      }).join('');
      detail =
        '<label class="wlabel">单图模式（兼容旧版，未添加多图时使用）</label>' +
        '<div class="row" style="gap:6px"><div style="flex:1"><input type="text" class="w-image" data-i="' + i + '" value="' + escapeAttr(w.image || '') + '" placeholder="https://... 或 /uploads/..."></div>' +
        '<div style="flex:0 0 auto"><button class="btn ghost sm" type="button" data-wimgup="' + i + '">上传</button>' +
        '<input type="file" id="wimgf-single-' + i + '" accept="image/*" class="hidden"></div></div>' +
        '<input type="text" class="w-link" data-i="' + i + '" value="' + escapeAttr(w.link || '') + '" placeholder="单图点击跳转 URL（留空不可点）">' +
        '<div style="margin-top:8px;border-top:1px dashed #cdd9e8;padding-top:8px">' +
        '<label class="wlabel" style="font-weight:600;color:#243b5e;">多图轮播（每张图可配独立跳转 URL）</label>' +
        '<div id="wimgs-' + i + '">' + imgRows + '</div>' +
        '<button class="btn ghost sm" type="button" data-wimgadd="' + i + '" style="margin-top:6px;">+ 添加图片</button>' +
        '<div class="row" style="gap:8px;margin-top:8px;align-items:flex-end">' +
          '<label style="margin:0;flex:0 0 auto;font-size:12px;"><input type="checkbox" class="w-scroll" data-i="' + i + '"' + (w.scroll ? ' checked' : '') + '> 开启滚动轮播</label>' +
          '<div style="flex:0 0 110px"><label class="wlabel" style="margin:0;">切换间隔(秒)</label><input type="number" class="w-interval" data-i="' + i + '" min="1" max="60" step="1" value="' + (w.scrollInterval || 4) + '"></div>' +
        '</div></div>';
    }
    item.innerHTML =
      '<div class="whd"><div class="wtype">' + WIDGET_LABELS[w.type] + '<span class="badge">' + w.id + '</span></div>' +
      '<button class="btn danger sm" type="button" data-wdel="' + i + '">删除</button></div>' +
      '<div class="row" style="gap:8px"><div style="flex:1"><label class="wlabel">类型</label>' + typeSel + '</div>' +
      '<div style="flex:0 0 96px"><label class="wlabel">宽度</label><select class="w-span" data-i="' + i + '">' + spanOpts + '</select></div>' +
      '<div style="flex:0 0 84px"><label class="wlabel">高度</label><select class="w-rowspan" data-i="' + i + '">' + rowOpts + '</select></div></div>' +
      detail;
    box.appendChild(item);
  });

  box.querySelectorAll('.w-type').forEach(function (sel) {
    sel.onchange = function () { CONFIG.widgets[+sel.dataset.i].type = sel.value; renderWidgetList(); };
  });
  box.querySelectorAll('.w-span').forEach(function (sel) {
    sel.onchange = function () { CONFIG.widgets[+sel.dataset.i].span = parseInt(sel.value, 10) || 4; };
  });
  box.querySelectorAll('.w-rowspan').forEach(function (sel) {
    sel.onchange = function () { CONFIG.widgets[+sel.dataset.i].rowSpan = parseInt(sel.value, 10) || 2; };
  });
  box.querySelectorAll('.w-image').forEach(function (inp) {
    inp.oninput = function () { CONFIG.widgets[+inp.dataset.i].image = inp.value.trim(); };
  });
  box.querySelectorAll('.w-link').forEach(function (inp) {
    inp.oninput = function () { CONFIG.widgets[+inp.dataset.i].link = inp.value.trim(); };
  });
  box.querySelectorAll('.wimg-url').forEach(function (inp) {
    inp.oninput = function () { CONFIG.widgets[+inp.dataset.i].images[+inp.dataset.j].url = inp.value.trim(); };
  });
  box.querySelectorAll('.wimg-link').forEach(function (inp) {
    inp.oninput = function () { CONFIG.widgets[+inp.dataset.i].images[+inp.dataset.j].link = inp.value.trim(); };
  });
  box.querySelectorAll('.w-scroll').forEach(function (inp) {
    inp.onchange = function () { CONFIG.widgets[+inp.dataset.i].scroll = inp.checked; };
  });
  box.querySelectorAll('.w-interval').forEach(function (inp) {
    inp.oninput = function () { CONFIG.widgets[+inp.dataset.i].scrollInterval = Math.max(1, Math.min(60, parseInt(inp.value, 10) || 4)); };
  });
  box.querySelectorAll('[data-wdel]').forEach(function (b) {
    b.onclick = function () { CONFIG.widgets.splice(+b.dataset.wdel, 1); renderWidgetList(); };
  });
  box.querySelectorAll('[data-wimgadd]').forEach(function (b) {
    b.onclick = function () {
      CONFIG.widgets[+b.dataset.wimgadd].images.push({ url: '', link: '' });
      renderWidgetList();
    };
  });
  box.querySelectorAll('[data-wimgdel]').forEach(function (b) {
    b.onclick = function () {
      var p = b.dataset.wimgdel.split('-');
      CONFIG.widgets[+p[0]].images.splice(+p[1], 1);
      renderWidgetList();
    };
  });
  box.querySelectorAll('[data-wimgup]').forEach(function (b) {
    var i = +b.dataset.wimgup;
    var f = document.getElementById('wimgf-single-' + i);
    b.onclick = function () { f.click(); };
    f.onchange = function () {
      if (f.files && f.files[0]) {
        b.textContent = '上传中';
        uploadFile(f.files[0]).then(function (url) {
          CONFIG.widgets[i].image = url; renderWidgetList();
        }).catch(function (e) { alert('上传失败：' + e.message); b.textContent = '上传'; });
      }
    };
  });
  box.querySelectorAll('[data-wimganyup]').forEach(function (b) {
    var p = b.dataset.wimganyup.split('-');
    var i = +p[0], j = +p[1];
    var f = document.getElementById('wimgf-' + i + '-' + j);
    b.onclick = function () { f.click(); };
    f.onchange = function () {
      if (f.files && f.files[0]) {
        b.textContent = '上传中';
        uploadFile(f.files[0]).then(function (url) {
          CONFIG.widgets[i].images[j].url = url; renderWidgetList();
        }).catch(function (e) { alert('上传失败：' + e.message); b.textContent = '上传'; });
      }
    };
  });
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
        '<div><label>名称</label><input type="text" value="' + escapeAttr(e.name) + '" data-i="' + i + '" class="e-name"></div>' +
        '<div><label>Key</label><input type="text" value="' + escapeAttr(e.key) + '" data-i="' + i + '" class="e-key"></div>' +
      '</div>' +
      '<label>搜索链接（用 {q} 表示关键词）</label>' +
      '<input type="text" value="' + escapeAttr(e.url) + '" data-i="' + i + '" class="e-url">' +
      '<div class="actions"><button class="btn danger sm" type="button" data-del="' + i + '">删除</button></div>';
    box.appendChild(item);
    item.querySelector('.e-name').oninput = function (ev) { CONFIG.search.engines[i].name = ev.target.value; };
    item.querySelector('.e-key').oninput = function (ev) { CONFIG.search.engines[i].key = ev.target.value; };
    item.querySelector('.e-url').oninput = function (ev) { CONFIG.search.engines[i].url = ev.target.value; };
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
  BG_IMAGES.forEach(function (u) {
    var d = document.createElement('div');
    d.className = 'swatch'; d.style.backgroundImage = 'url("' + u + '")';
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

// ---------- 时钟实时预览 ----------
function updateTimePreview() {
  var size = parseInt(document.getElementById('styleTimeSize').value, 10) || 76;
  var weight = parseInt(document.getElementById('styleTimeWeight').value, 10) || 400;
  var color = normHex(document.getElementById('styleTimeColorHex').value) || '#ffffff';
  var c = document.getElementById('tpClock'), d = document.getElementById('tpDate');
  c.style.fontSize = Math.min(size, 72) + 'px';
  c.style.fontWeight = weight; c.style.color = color;
  d.style.fontSize = Math.max(12, Math.min(size * 0.26, 20)) + 'px';
  d.style.fontWeight = weight; d.style.color = color;
}

// ---------- 预设图标选择弹层 ----------
var _pickTabIndex = -1;
function buildIconPick() {
  var grid = document.getElementById('iconPickGrid');
  grid.innerHTML = '';
  PRESET_ICONS.forEach(function (p) {
    var cell = document.createElement('div');
    cell.className = 'cell';
    cell.innerHTML = '<img src="' + p.url + '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="n">' + escapeHtml(p.name) + '</div>';
    cell.onclick = function () {
      if (_pickTabIndex >= 0 && CONFIG.tabs[_pickTabIndex]) {
        CONFIG.tabs[_pickTabIndex].icon = p.url;
        var prev = document.getElementById('prev-' + _pickTabIndex);
        if (prev) prev.innerHTML = iconPreview(p.url, CONFIG.tabs[_pickTabIndex].name);
        var inp = document.querySelector('.t-icon[data-i="' + _pickTabIndex + '"]');
        if (inp) inp.value = p.url;
      }
      closeIconPick();
    };
    grid.appendChild(cell);
  });
}
function openIconPick(i) { _pickTabIndex = i; document.getElementById('iconPick').classList.add('show'); }
function closeIconPick() { _pickTabIndex = -1; document.getElementById('iconPick').classList.remove('show'); }
document.getElementById('iconPickClose').onclick = closeIconPick;
document.getElementById('iconPick').onclick = function (e) { if (e.target === this) closeIconPick(); };

// ---------- 颜色输入同步 ----------
function bindColorPair(colorId, hexId) {
  var c = document.getElementById(colorId), h = document.getElementById(hexId);
  c.oninput = function () { h.value = c.value; updateTimePreview(); };
  h.oninput = function () { var n = normHex(h.value); if (n) c.value = n; updateTimePreview(); };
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
function renderSite() {
  document.getElementById('siteTitle').value = CONFIG.site.title || '';
  document.getElementById('siteCopyright').value = CONFIG.site.copyright || '';
  document.getElementById('siteIcp').value = CONFIG.site.icp || '';
  document.getElementById('sitePolice').value = CONFIG.site.police || '';
  var polChk = document.getElementById('sitePoliceIcon');
  if (polChk) polChk.checked = CONFIG.site.policeIcon !== false;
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

  var st = CONFIG.style || {};
  document.getElementById('styleColumns').value = (st.columns != null) ? st.columns : 12;
  var spreadSel = document.getElementById('styleIconSpread');
  if (spreadSel) spreadSel.value = String(Math.max(1, Math.min(6, parseInt(st.iconSpread, 10) || 3)));
  document.getElementById('styleIconSize').value = (st.iconSize != null) ? st.iconSize : 46;
  document.getElementById('styleWeight').value = (st.fontWeight != null) ? st.fontWeight : 400;
  document.getElementById('styleSeconds').value = (st.showSeconds !== false) ? '1' : '0';
  document.getElementById('styleTimeSize').value = (st.timeFontSize != null) ? st.timeFontSize : 76;
  document.getElementById('styleTimeWeight').value = (st.timeFontWeight != null) ? st.timeFontWeight : 400;
  document.getElementById('styleTimeColor').value = toColorInput(st.timeColor);
  document.getElementById('styleTimeColorHex').value = st.timeColor || '#ffffff';
  document.getElementById('styleTabColor').value = toColorInput(st.tabColor);
  document.getElementById('styleTabColorHex').value = st.tabColor || '#ffffff';
  document.getElementById('styleMobileColumns').value = (st.mobileColumns != null) ? st.mobileColumns : 4;
  document.getElementById('styleMobileIcon').value = (st.mobileIconSize != null) ? st.mobileIconSize : 38;
  document.getElementById('styleMobileTime').value = (st.mobileTimeSize != null) ? st.mobileTimeSize : 40;
  document.getElementById('styleMobileFont').value = (st.mobileTabFontSize != null) ? st.mobileTabFontSize : 12;
  document.getElementById('styleMobileMaxTabs').value = (st.mobileMaxTabs != null) ? st.mobileMaxTabs : 0;
  updateTimePreview();
}

function readSite() {
  CONFIG.site.title = document.getElementById('siteTitle').value.trim();
  CONFIG.site.copyright = document.getElementById('siteCopyright').value.trim();
  CONFIG.site.icp = document.getElementById('siteIcp').value.trim();
  CONFIG.site.police = document.getElementById('sitePolice').value.trim();
  var polChk = document.getElementById('sitePoliceIcon');
  CONFIG.site.policeIcon = polChk ? polChk.checked : true;

  var bgMode = getBgMode();
  var c1 = normHex(document.getElementById('bgColor1Hex').value) || normHex(document.getElementById('bgColor1').value) || '#1e3c72';
  var c2 = normHex(document.getElementById('bgColor2Hex').value) || normHex(document.getElementById('bgColor2').value) || '#6dd5ed';
  var bgImage = document.getElementById('bgImage').value.trim();
  CONFIG.site.bgMode = bgMode;
  CONFIG.site.bgColor1 = c1;
  CONFIG.site.bgColor2 = c2;
  CONFIG.site.bgImage = bgImage;
  // 小组件毛玻璃：以「小组件」页的控件为准（同页控件读写同一字段）
  var wb = getWidgetBlur();
  CONFIG.site.bgBlur = (wb != null) ? wb : getBlur();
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
  var spreadEl = document.getElementById('styleIconSpread');
  CONFIG.style = {
    columns: parseInt(document.getElementById('styleColumns').value, 10) || 12,
    iconSpread: spreadEl ? Math.max(1, Math.min(6, parseInt(spreadEl.value, 10) || 3)) : 3,
    iconSize: parseInt(document.getElementById('styleIconSize').value, 10) || 46,
    fontWeight: parseInt(document.getElementById('styleWeight').value, 10) || 400,
    showSeconds: document.getElementById('styleSeconds').value === '1',
    timeFontWeight: parseInt(document.getElementById('styleTimeWeight').value, 10) || 400,
    timeFontSize: parseInt(document.getElementById('styleTimeSize').value, 10) || 76,
    timeColor: normHex(document.getElementById('styleTimeColorHex').value) || normHex(document.getElementById('styleTimeColor').value) || '#ffffff',
    tabColor: normHex(document.getElementById('styleTabColorHex').value) || normHex(document.getElementById('styleTabColor').value) || '#ffffff',
    mobileColumns: parseInt(document.getElementById('styleMobileColumns').value, 10) || 4,
    mobileIconSize: parseInt(document.getElementById('styleMobileIcon').value, 10) || 38,
    mobileTimeSize: parseInt(document.getElementById('styleMobileTime').value, 10) || 40,
    mobileTabFontSize: parseInt(document.getElementById('styleMobileFont').value, 10) || 12,
    mobileMaxTabs: Math.max(0, parseInt(document.getElementById('styleMobileMaxTabs').value, 10) || 0)
  };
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
// 导出：全局设置（除账号/私钥）与标签设置
function exportGlobal() {
  readSite();
  var out = {};
  ['site', 'search', 'weather', 'style', 'layout', 'widgets'].forEach(function (k) {
    if (CONFIG[k] !== undefined) out[k] = JSON.parse(JSON.stringify(CONFIG[k]));
  });
  if (out.weather) { delete out.weather.qweatherPrivateKey; delete out.weather.qweatherKey; }
  downloadJSON('onlytab-global-' + stamp() + '.json', out);
  setStatus('全局设置已导出', true);
}
function exportTabs() {
  downloadJSON('onlytab-tabs-' + stamp() + '.json', { tabs: JSON.parse(JSON.stringify(CONFIG.tabs)) });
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
    ['site', 'search', 'weather', 'style', 'layout', 'widgets'].forEach(function (k) {
      if (data[k] !== undefined) CONFIG[k] = JSON.parse(JSON.stringify(data[k]));
    });
    // 账号/私钥保持当前值
    renderAll();
    api('/api/config', 'POST', CONFIG).then(function (r) {
      if (r.ok) setStatus('全局设置已导入并保存 ✓', true); else setStatus('导入后保存失败', false);
    }).catch(function (e) { setStatus('导入失败：' + e.message, false); });
  });
}
function importTabs() {
  readImportFile(function (data) {
    var tabs = data && (Array.isArray(data) ? data : data.tabs);
    if (!Array.isArray(tabs)) { alert('文件中没有 tabs 标签数组'); return; }
    if (!confirm('导入将用文件中的标签（' + tabs.length + ' 个）覆盖当前标签，确定？')) return;
    CONFIG.tabs = tabs;
    // 修补 id 与 layout.order
    CONFIG.tabs.forEach(function (t, i) { if (!t.id) t.id = 't' + (i + 1); });
    var valid = (CONFIG.widgets || []).map(function (w) { return 'w:' + w.id; })
      .concat(CONFIG.tabs.map(function (t) { return 't:' + t.id; }));
    var order = ((CONFIG.layout && CONFIG.layout.order) || []).filter(function (x) { return valid.indexOf(x) > -1; });
    order = order.filter(function (x, i) { return order.indexOf(x) === i; });
    valid.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });
    CONFIG.layout = CONFIG.layout || {}; CONFIG.layout.order = order;
    renderAll();
    api('/api/config', 'POST', CONFIG).then(function (r) {
      if (r.ok) setStatus('标签已导入并保存 ✓', true); else setStatus('导入后保存失败', false);
    }).catch(function (e) { setStatus('导入失败：' + e.message, false); });
  });
}
function setAsDefault() {
  readSite();
  if (!confirm('把当前的样式、标签、顺序保存为「全局默认」？之后「恢复默认」与新设备将以此为准。')) return;
  api('/api/default', 'POST', CONFIG).then(function (r) {
    if (r.ok) {
      // 同步本地 DEFAULTS，供「恢复默认」使用
      ['site', 'style', 'layout', 'widgets', 'tabs', 'search'].forEach(function (k) {
        if (CONFIG[k] !== undefined) DEFAULTS[k] = JSON.parse(JSON.stringify(CONFIG[k]));
      });
      setStatus('已保存为全局默认 ✓', true);
    } else setStatus('保存失败', false);
  }).catch(function (e) { setStatus('保存失败：' + e.message, false); });
}

// ---------- 保存 / 排序 ----------
document.getElementById('saveBtn').onclick = function () {
  readSite();
  api('/api/config', 'POST', CONFIG).then(function (r) {
    if (r.ok) setStatus('已保存 ✓', true); else setStatus('保存失败', false);
  }).catch(function (e) { setStatus('保存失败：' + e.message, false); });
};
document.getElementById('resetBtn').onclick = function () {
  if (!confirm('将恢复为内置默认配置并保存，确定？')) return;
  CONFIG = JSON.parse(JSON.stringify(DEFAULTS));
  renderAll();
  api('/api/config', 'POST', CONFIG).then(function (r) { if (r.ok) setStatus('已恢复默认 ✓', true); });
};

function currentOrder() {
  return (CONFIG.widgets || []).map(function (w) { return 'w:' + w.id; })
    .concat(CONFIG.tabs.map(function (t) { return 't:' + t.id; }));
}
async function saveOrder(order) {
  return (await api('/api/order', 'POST', { order: order })).json();
}
document.getElementById('resetLayoutBtn').onclick = async function () {
  var st = document.getElementById('layoutStatus');
  try {
    var j = await saveOrder(currentOrder());
    if (j.ok) {
      CONFIG.layout.order = currentOrder();
      localStorage.removeItem('onlytab_order');
      st.style.color = '#16a34a'; st.textContent = '已恢复默认顺序 ✓';
    } else st.textContent = '失败';
  } catch (e) { st.style.color = '#dc2626'; st.textContent = '失败：' + e.message; }
};
document.getElementById('syncOrderBtn').onclick = async function () {
  var raw = localStorage.getItem('onlytab_order');
  if (!raw) { setStatus('本机没有待同步的排序', false); return; }
  try {
    var order = JSON.parse(raw);
    var valid = currentOrder();
    if (!Array.isArray(order) || order.length !== valid.length || !valid.every(function (x) { return order.indexOf(x) > -1; })) {
      setStatus('本机排序与当前标签不匹配，已忽略', false); return;
    }
    var j = await saveOrder(order);
    if (j.ok) { localStorage.removeItem('onlytab_order'); CONFIG.layout.order = order; setStatus('排序已同步 ✓', true); }
    else setStatus('同步失败', false);
  } catch (e) { setStatus('同步失败：' + e.message, false); }
};

Array.prototype.forEach.call(document.querySelectorAll('[data-addwidget]'), function (b) {
  b.onclick = function () {
    var type = b.dataset.addwidget;
    var label = WIDGET_LABELS[type] || '组件';
    CONFIG.widgets.push({ id: nextWidgetId(), type: type, span: 4, rowSpan: 2,
      image: '', link: '', images: [], scroll: false, scrollInterval: 4 });
    renderWidgetList();
    setStatus('已添加一个' + label + '组件，点「保存」生效', true);
  };
});

document.getElementById('addTab').onclick = function () {
  var seq = 1, ids = CONFIG.tabs.map(function (t) { return t.id; });
  while (ids.indexOf('t' + seq) > -1) seq++;
  CONFIG.tabs.push({ id: 't' + seq, name: '新标签', url: 'https://', icon: '' });
  renderTabs();
};
document.getElementById('addEngine').onclick = function () {
  CONFIG.search.engines.push({ key: 'e' + Date.now(), name: '新引擎', url: 'https://www.google.com/search?q={q}' });
  renderEngines(); fillDefaultEngine();
};

// ---------- 初始化绑定 ----------
bindUpload('siteBgUp', 'siteBgFile', function (url) {
  document.getElementById('bgImage').value = url;
  setBgMode('image'); _selImage = url;
  highlightImage(); updateBgPreview();
});
document.getElementById('bgImage').addEventListener('input', updateBgPreview);
document.getElementById('bgModeCards').addEventListener('change', onBgModeChange);
document.getElementById('weatherProvider').addEventListener('change', updateProviderNote);
['styleTimeSize', 'styleTimeWeight', 'styleTimeColorHex', 'styleTimeColor'].forEach(function (id) {
  var el = document.getElementById(id);
  el.addEventListener('input', updateTimePreview);
  el.addEventListener('change', updateTimePreview);
});
bindColorPair('styleTimeColor', 'styleTimeColorHex');
bindColorPair('styleTabColor', 'styleTabColorHex');
bindColorPair('bgColor1', 'bgColor1Hex');
bindColorPair('bgColor2', 'bgColor2Hex');
bindBlurPair();
bindWidgetBlurPair();
bindBgFxPair();
buildBgSwatches();
buildIconPick();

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
  fillDefaultEngine();
  renderEngines();
  renderWidgetList();
  renderTabs();
}
async function load() {
  try {
    var aj = await (await api('/api/account', 'GET')).json();
    CURRENT_USER = aj.user;
    document.getElementById('accUser').value = CURRENT_USER;
    // v0.4：加载管理员保存的「全局默认」用于「恢复默认」；失败则保留内置 DEFAULTS
    try {
      var def = await (await api('/api/default', 'GET')).json();
      if (def && typeof def === 'object') {
        ['site', 'style', 'layout', 'widgets', 'tabs', 'search'].forEach(function (k) {
          if (def[k] !== undefined) DEFAULTS[k] = JSON.parse(JSON.stringify(def[k]));
        });
      }
    } catch (e) {}
    CONFIG = await (await api('/api/config')).json();
    if (!CONFIG.layout) CONFIG.layout = { order: [] };
    if (!Array.isArray(CONFIG.widgets) || !CONFIG.widgets.length) {
      CONFIG.widgets = JSON.parse(JSON.stringify(DEFAULTS.widgets));
    }
    CONFIG.widgets.forEach(function (w) { if (!Array.isArray(w.images)) w.images = []; });
    showLogin(false);
    renderAll();
  } catch (e) {
    if (e.message !== 'unauthorized') alert('加载失败：' + e.message);
  }
}

if (TOKEN) load(); else showLogin(true);
