/**
 * icons+ 调用侧适配文件
 * ------------------------------------------------------------------
 * 作用：调用方前端只写一级域名，由本文件拼出 icons+ 的完整调用链接。
 *      不适配的调用方仍可手动拼明文长 URL，两者完全兼容。
 *
 * 使用三步：
 *   1. 在调用方后台「icons+ 适配栏」配置：域名(base)、前缀路径(apiPath)、token
 *   2. 把配置注入到前端（三种方式任选，见 README.md）
 *   3. 业务代码：IconPlus.icon('doubao.com')  → 完整 URL
 *
 * 依赖：无。ES5 语法，UMD 包装，浏览器 / CommonJS / ESM 均可。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.IconPlus = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var _cfg = {
    base: '',                 // icons+ 服务域名，如 https://icons.325hub.top（不带尾斜杠）
    apiPath: '/api/icon',     // 前缀路径，默认 /api/icon；改部署路径时只改这里
    token: '',                // 调用 Token（只读取自调用方后台配置）
    urlParam: 'url',          // 域名参数名，一般不用改
    tokenParam: 'token',      // token 参数名，一般不用改
    format: '',               // 可选：优先格式（如 svg），找不到该格式时自动回退其他格式
    formatParam: 'format',    // 优先格式参数名，一般不用改
    fallback: ''              // 可选：识别失败时的兜底图 URL（留空则用 icons+ 官方兜底）
  };

  function trimSlash(s) { return String(s || '').replace(/\/+$/, ''); }

  /** 注入配置。可传完整对象或只传要改的字段（增量合并）。 */
  function configure(opts) {
    if (!opts || typeof opts !== 'object') return api;
    for (var k in opts) {
      if (Object.prototype.hasOwnProperty.call(opts, k) && Object.prototype.hasOwnProperty.call(_cfg, k)) {
        _cfg[k] = opts[k];
      }
    }
    _cfg.base = trimSlash(_cfg.base);
    if (_cfg.apiPath && _cfg.apiPath.charAt(0) !== '/') _cfg.apiPath = '/' + _cfg.apiPath;
    return api;
  }

  /** 从 <meta name="iconsplus-config" content='{"base":"...","token":"..."}'> 读取配置 */
  function configureFromMeta() {
    if (typeof document === 'undefined') return api;
    var el = document.querySelector('meta[name="iconsplus-config"]');
    if (el && el.getAttribute('content')) {
      try { configure(JSON.parse(el.getAttribute('content'))); } catch (e) { /* 忽略坏配置 */ }
    }
    return api;
  }

  /** 从全局变量读取配置（SSR 注入场景）：
   *   <script>window.ICONSPLUS_CONFIG = { base, apiPath, token };</script>
   *   或异步下发后调用 configureFromGlobal() */
  function configureFromGlobal(globalName) {
    var g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {});
    var cfg = g[globalName || 'ICONSPLUS_CONFIG'];
    if (cfg && typeof cfg === 'object') configure(cfg);
    return api;
  }

  function ready() { return !!(_cfg.base && _cfg.token); }

  /** 核心：一级域名 → 完整调用 URL。domain 可传裸域名或完整 URL（内部只取 host）。 */
  function icon(domain) {
    var d = String(domain || '').trim();
    if (!d) return '';
    // 允许传 https://www.example.com/path 这类完整 URL，提取 host
    if (/^https?:\/\//i.test(d)) {
      try { d = new URL(d).hostname; } catch (e) { /* 保留原值 */ }
    }
    if (!ready()) return '';
    var q = [];
    q.push(encodeURIComponent(_cfg.urlParam) + '=' + encodeURIComponent(d));
    q.push(encodeURIComponent(_cfg.tokenParam) + '=' + encodeURIComponent(_cfg.token));
    if (_cfg.format) q.push(encodeURIComponent(_cfg.formatParam) + '=' + encodeURIComponent(String(_cfg.format).replace(/^\./, '')));
    var url = _cfg.base + _cfg.apiPath + '?' + q.join('&');
    return url;
  }

  /** 生成 <img> 标签字符串（适合服务端渲染 / 模板拼接） */
  function img(domain, attrs) {
    var a = attrs || {};
    var parts = [];
    parts.push('src="' + icon(domain) + '"');
    for (var k in a) {
      if (Object.prototype.hasOwnProperty.call(a, k) && k !== 'src') parts.push(k + '="' + String(a[k]).replace(/"/g, '&quot;') + '"');
    }
    return '<img ' + parts.join(' ') + ' />';
  }

  /** 给已有 <img data-icon-domain="doubao.com"> 批量填充 src（无框架场景） */
  function applyTo(selector) {
    if (typeof document === 'undefined') return 0;
    var nodes = document.querySelectorAll(selector || '[data-icon-domain]');
    var n = 0;
    for (var i = 0; i < nodes.length; i++) {
      var d = nodes[i].getAttribute('data-icon-domain');
      if (d) { nodes[i].setAttribute('src', icon(d)); n++; }
    }
    return n;
  }

  /** 返回当前配置快照（脱敏 token），便于后台自检 */
  function status() {
    return {
      base: _cfg.base,
      apiPath: _cfg.apiPath,
      token: _cfg.token ? _cfg.token.slice(0, 6) + '…' : '',
      ready: ready()
    };
  }

  var api = {
    configure: configure,
    configureFromMeta: configureFromMeta,
    configureFromGlobal: configureFromGlobal,
    icon: icon,
    img: img,
    applyTo: applyTo,
    status: status,
    ready: ready,
    version: '1.0.0'
  };
  return api;
});
