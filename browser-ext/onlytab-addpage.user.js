// ==UserScript==
// @name         OnlyTab - 添加当前网页到导航
// @namespace    https://github.com/Fromeverywhere/onlytab
// @version      1.0.0
// @description  一键把当前网页添加进指定的 OnlyTab 分页 / 分组（自托管导航页）
// @author       Fromeverywhere
// @match        *://*/*
// @exclude      *://onlytab.325hub.top/*
// @exclude      *://otab.325hub.top/*
// @exclude      *://325better.cn/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  // 兼容 Tampermonkey（GM_xxx）/ Violentmonkey（GM.xxx）
  var g = (typeof GM !== 'undefined') ? GM : undefined;
  function xhr(opt) {
    if (g && typeof g.xmlhttpRequest === 'function') return g.xmlhttpRequest(opt);
    if (typeof GM_xmlhttpRequest === 'function') return GM_xmlhttpRequest(opt);
    throw new Error('当前脚本管理器不支持跨域请求，请用 Tampermonkey 或 Violentmonkey');
  }
  function getV(k, d) {
    try { if (g && g.getValue) return g.getValue(k, d); } catch (e) {}
    try { return GM_getValue(k, d); } catch (e) { return d; }
  }
  function setV(k, v) {
    try { if (g && g.setValue) return g.setValue(k, v); } catch (e) {}
    try { GM_setValue(k, v); } catch (e) {}
  }

  var K_BASE = 'onlytab_ext_base';
  var K_USER = 'onlytab_ext_user';
  var K_PASS = 'onlytab_ext_pass';
  var K_TOKEN = 'onlytab_ext_token';
  var K_PAGE = 'onlytab_ext_page';
  var K_GROUP = 'onlytab_ext_group';

  function request(method, url, body, token, cb) {
    var headers = { 'Accept': 'application/json' };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers['x-admin-token'] = token;
    xhr({
      method: method,
      url: url,
      headers: headers,
      data: body ? JSON.stringify(body) : undefined,
      timeout: 15000,
      onload: function (r) {
        var j;
        try { j = JSON.parse(r.responseText); } catch (e) { j = { error: '响应不是 JSON (HTTP ' + r.status + ')' }; }
        cb(null, j, r.status);
      },
      onerror: function (e) { cb(e && e.error ? e.error : '网络错误，检查站点地址与网络'); },
      ontimeout: function () { cb('请求超时'); }
    });
  }

  function base() { return String(getV(K_BASE, '') || '').replace(/\/+$/, ''); }
  function token() { return String(getV(K_TOKEN, '') || ''); }

  // ---------- UI ----------
  var CSS = [
    '#ot-ext{position:fixed;right:18px;bottom:18px;z-index:2147483647;font:14px/1.5 -apple-system,"Segoe UI",Arial,sans-serif;color:#e8eaf2}',
    '#ot-ext *{box-sizing:border-box}',
    '#ot-fab{width:52px;height:52px;border-radius:14px;background:linear-gradient(135deg,#6d5efc,#3aa0ff);color:#fff;border:0;cursor:pointer;font-size:22px;font-weight:700;box-shadow:0 6px 22px rgba(60,60,120,.35);transition:transform .15s}',
    '#ot-fab:hover{transform:translateY(-2px)}',
    '#ot-panel{width:360px;max-width:calc(100vw - 36px);max-height:80vh;overflow:auto;background:#151a2b;border:1px solid #2b3350;border-radius:16px;padding:16px;margin-bottom:12px;box-shadow:0 18px 50px rgba(0,0,0,.5)}',
    '#ot-panel h3{margin:0 0 4px;font-size:16px}',
    '#ot-panel .ot-sub{color:#9aa4c0;font-size:12px;margin-bottom:12px}',
    '#ot-panel label{display:block;font-size:12px;color:#9aa4c0;margin:10px 0 4px}',
    '#ot-panel input,#ot-panel select{width:100%;background:#0f1424;border:1px solid #2b3350;color:#e8eaf2;border-radius:9px;padding:8px 10px;font-size:13px;outline:none}',
    '#ot-panel input:focus,#ot-panel select:focus{border-color:#6d5efc}',
    '#ot-panel .ot-row{display:flex;gap:8px}',
    '#ot-panel .ot-row>*{flex:1}',
    '#ot-btns{display:flex;gap:8px;margin-top:14px}',
    '#ot-btns button{flex:1;border:0;border-radius:9px;padding:9px;cursor:pointer;font-size:13px;font-weight:600}',
    '#ot-login{background:#6d5efc;color:#fff}',
    '#ot-add{background:#22b07d;color:#fff}',
    '#ot-close{background:#252c44;color:#9aa4c0}',
    '#ot-msg{margin-top:10px;font-size:12px;min-height:18px;color:#ffd479;word-break:break-all}',
    '#ot-msg.ok{color:#5fe0a8}',
    '#ot-msg.err{color:#ff8b8b}',
    '#ot-adv{margin-top:12px;border-top:1px solid #2b3350;padding-top:8px}',
    '#ot-adv summary{cursor:pointer;color:#9aa4c0;font-size:12px}',
    '#ot-pageinfo{margin-top:8px;padding:8px 10px;background:#0f1424;border-radius:9px;font-size:12px;color:#9aa4c0;word-break:break-all}'
  ].join('\n');
  var style = document.createElement('style'); style.textContent = CSS; (document.head || document.documentElement).appendChild(style);

  var wrap = document.createElement('div'); wrap.id = 'ot-ext';
  wrap.innerHTML = [
    '<div id="ot-panel" style="display:none">',
    '  <h3>OnlyTab · 添加到导航</h3>',
    '  <div class="ot-sub">把当前网页收进你的 OnlyTab</div>',
    '  <div id="ot-pageinfo"></div>',
    '  <label>OnlyTab 站点地址</label>',
    '  <input id="ot-base" placeholder="https://otab.325hub.top" autocomplete="off">',
    '  <label>账号</label>',
    '  <input id="ot-user" autocomplete="off">',
    '  <label>密码</label>',
    '  <input id="ot-pass" type="password" autocomplete="off">',
    '  <div id="ot-btns">',
    '    <button id="ot-login">登录并加载分页</button>',
    '    <button id="ot-close">收起</button>',
    '  </div>',
    '  <div id="ot-target" style="display:none">',
    '    <label>加到分页</label><select id="ot-pages"></select>',
    '    <label>分组（可选）</label><select id="ot-groups"></select>',
    '    <label>图标名称</label><input id="ot-name">',
    '    <label>描述（可选）</label><input id="ot-desc">',
    '    <div id="ot-btns"><button id="ot-add">添加图标</button></div>',
    '  </div>',
    '  <details id="ot-adv"><summary>已登录 / 高级</summary>',
    '    <label>当前 Token（留空则重新登录）</label><input id="ot-token" autocomplete="off">',
    '    <div id="ot-btns"><button id="ot-clear">清除本地登录</button></div>',
    '  </details>',
    '  <div id="ot-msg"></div>',
    '</div>',
    '<button id="ot-fab" title="OnlyTab · 添加到导航">OT</button>'
  ].join('');
  (document.body || document.documentElement).appendChild(wrap);

  function $(id) { return document.getElementById(id); }
  var panel = $('ot-panel'), msg = $('ot-msg');
  function say(text, kind) { msg.textContent = text || ''; msg.className = kind || ''; }

  var curUrl = location.href, curTitle = document.title || curUrl;
  var favicon = '';
  var fl = document.querySelector('link[rel~="icon"]');
  if (fl && fl.href) { try { favicon = new URL(fl.href, location.href).href; } catch (e) { favicon = fl.href; } }
  $('ot-pageinfo').textContent = curTitle.slice(0, 70) + '\n' + curUrl.slice(0, 120);

  // 回填已保存配置
  $('ot-base').value = base();
  $('ot-user').value = String(getV(K_USER, '') || '');
  $('ot-token').value = token();

  $('ot-fab').onclick = function () { panel.style.display = (panel.style.display === 'none') ? 'block' : 'none'; };
  $('ot-close').onclick = function () { panel.style.display = 'none'; };
  $('ot-clear').onclick = function () {
    try { if (g && g.deleteValue) { g.deleteValue(K_TOKEN); g.deleteValue(K_PASS); } } catch (e) {}
    try { GM_deleteValue(K_TOKEN); GM_deleteValue(K_PASS); } catch (e) {}
    $('ot-token').value = ''; $('ot-pass').value = '';
    $('ot-target').style.display = 'none';
    say('已清除本地登录信息', 'ok');
  };

  var pagesCache = [];
  function fillSelects(pages) {
    pagesCache = (pages || []).filter(function (p) { return p && p.id; });
    var ps = $('ot-pages'), gs = $('ot-groups');
    ps.innerHTML = ''; gs.innerHTML = '';
    var lastPage = String(getV(K_PAGE, '') || '');
    pagesCache.forEach(function (p) {
      var o = document.createElement('option'); o.value = p.id; o.textContent = p.name || p.id;
      if (p.id === lastPage) o.selected = true; ps.appendChild(o);
    });
    if (!pagesCache.length) { var e = document.createElement('option'); e.textContent = '（没有可写的分页）'; ps.appendChild(e); }
    renderGroups();
    $('ot-target').style.display = 'block';
  }
  function renderGroups() {
    var p = pagesCache.find(function (x) { return x.id === $('ot-pages').value; });
    var gs = $('ot-groups'); gs.innerHTML = '';
    var none = document.createElement('option'); none.value = ''; none.textContent = '不分组'; gs.appendChild(none);
    ((p && p.groups) || []).forEach(function (gr) {
      var o = document.createElement('option'); o.value = gr.id; o.textContent = gr.name || gr.id; gs.appendChild(o);
    });
    var lastG = String(getV(K_GROUP, '') || '');
    if (lastG) gs.value = lastG;
  }
  $('ot-pages').onchange = renderGroups;

  $('ot-login').onclick = function () {
    var b = $('ot-base').value.trim().replace(/\/+$/, '');
    var u = $('ot-user').value.trim(), p = $('ot-pass').value;
    if (!b) { say('请先填 OnlyTab 站点地址', 'err'); return; }
    setV(K_BASE, b); setV(K_USER, u);
    var tk = $('ot-token').value.trim();
    if (tk) { setV(K_TOKEN, tk); loadPages(b, tk); return; }
    if (!u || !p) { say('请填账号密码，或在高级里填已有 Token', 'err'); return; }
    say('登录中...');
    request('POST', b + '/api/login', { user: u, pass: p }, '', function (err, j) {
      if (err) { say('登录失败：' + err, 'err'); return; }
      if (!j || !j.ok || !j.token) { say('账号或密码错误', 'err'); return; }
      setV(K_TOKEN, j.token); setV(K_PASS, p); $('ot-token').value = j.token;
      say('登录成功，正在加载分页...', 'ok');
      loadPages(b, j.token);
    });
  };

  function loadPages(b, tk) {
    request('GET', b + '/api/config', null, tk, function (err, j) {
      if (err) { say('读取配置失败：' + err, 'err'); return; }
      if (!j || !Array.isArray(j.pages)) { say('配置里没有分页（可能 Token 无权限）', 'err'); return; }
      fillSelects(j.pages);
      say('已加载 ' + j.pages.length + ' 个分页', 'ok');
    });
  }

  // 自动带出名称（当前标题）
  $('ot-name').value = curTitle.slice(0, 60);

  $('ot-add').onclick = function () {
    var b = base(), tk = token() || $('ot-token').value.trim();
    if (!b || !tk) { say('请先登录', 'err'); return; }
    var pageId = $('ot-pages').value, gid = $('ot-groups').value || '';
    var name = $('ot-name').value.trim() || curTitle.slice(0, 60);
    var desc = $('ot-desc').value.trim();
    if (!pageId) { say('请选分页', 'err'); return; }
    setV(K_PAGE, pageId); setV(K_GROUP, gid);
    say('添加中...');
    var tab = { name: name, url: curUrl, group: gid, desc: desc };
    if (favicon) tab.icon = favicon;
    request('POST', b + '/api/tabs', { pageId: pageId, scope: 'mine', action: 'add', tab: tab }, tk, function (err, j, status) {
      if (err) { say('添加失败：' + err, 'err'); return; }
      if (status === 401) { say('登录已过期，请重新登录', 'err'); setV(K_TOKEN, ''); return; }
      if (status >= 400 || (j && j.error)) { say('添加失败：' + ((j && j.error) || ('HTTP ' + status)), 'err'); return; }
      say('已添加「' + name + '」到分页 ' + (($('ot-pages').selectedOptions[0] || {}).textContent || pageId), 'ok');
    });
  };
})();
