/* v1.0.11：icons+ 图标匹配输入行的公共逻辑（零依赖，配合 iconsplus-adapter.js） */
(function (w) {
  'use strict';

  function configure(cfg) {
    if (!w.IconPlus || !cfg) return;
    w.IconPlus.configure({
      base: String(cfg.base || '').trim().replace(/\/+$/, ''),
      apiPath: String(cfg.apiPath || '/api/icon').trim() || '/api/icon',
      token: String(cfg.token || '').trim(),
      format: String(cfg.format || '').trim()
    });
  }

  // 取一级域名（eTLD+1）：处理 www / 常见二级后缀，手机 / 邮箱子域也能收敛
  function rootDomain(host) {
    var h = String(host || '').toLowerCase().replace(/^www\./, '').replace(/^[^@]+@/, '');
    var p = h.split('.').filter(Boolean);
    if (p.length <= 2) return h;
    var last2 = p.slice(-2).join('.');
    if (/(com|net|org|gov|edu|co)\.[a-z]{2}$/.test(last2)) return p.slice(-3).join('.');
    return last2;
  }
  function domainFrom(text) {
    var s = String(text || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) {
      // 纯域名才补协议，避免把「github.com/x」这类片段误当网址的一部分
      if (!/^[a-z0-9.-]+\.[a-z]{2,}([/?#:].*)?$/i.test(s)) return '';
      s = 'https://' + s.replace(/^\/\//, '');
    }
    try {
      var host = new URL(s).hostname;
      return rootDomain(host);
    } catch (e) { return ''; }
  }

  function urlOf(domain) {
    var d = domainFrom(domain);
    if (!d || !w.IconPlus || !w.IconPlus.ready()) return '';
    return w.IconPlus.icon(d);
  }

  function find(sel, scope) {
    if (!sel) return null;
    var list = String(sel).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    for (var i = 0; i < list.length; i++) {
      var el = scope && scope.querySelector ? scope.querySelector(list[i]) : null;
      if (!el) el = document.querySelector(list[i]);
      if (el) return el;
    }
    return null;
  }

  // 绑定一行 [.ip-row]：从网址源自动识别一级域名 → 点按钮生成 icons+ 地址填入目标输入框
  function bind(row, onSet) {
    if (!row) return false;
    var target = find(row.getAttribute('data-ip-target') || '.ip-target', row) ||
                 find(row.getAttribute('data-ip-target') || '.ip-target', null) ||
                 find('input[type="text"]', row);
    var domain = find(row.getAttribute('data-ip-domain') || '.ip-domain', row) ||
                 find(row.getAttribute('data-ip-domain') || '.ip-domain', null);
    var btn = find('.ip-match', row) || find('[data-ip-match]', row);
    if (!target || !domain || !btn) return false;

    var srcEls = (row.getAttribute('data-ip-sources') || '')
      .split(',').map(function (s) { return s.trim(); }).filter(Boolean)
      .map(function (s) { return find(s, row) || find(s, null); })
      .filter(Boolean);

    function autoFill() {
      if (domain.getAttribute('data-manual') === '1' && domain.value.trim()) return;
      for (var i = 0; i < srcEls.length; i++) {
        var d = domainFrom(srcEls[i].value);
        if (d) { domain.value = d; return; }
      }
    }
    srcEls.forEach(function (el) {
      el.addEventListener('input', autoFill);
      el.addEventListener('change', autoFill);
    });
    domain.addEventListener('input', function () { domain.setAttribute('data-manual', '1'); });
    domain.addEventListener('change', function () { domain.setAttribute('data-manual', '1'); });

    btn.onclick = function (e) {
      e.preventDefault();
      e.stopPropagation();
      autoFill();
      var d = domainFrom(domain.value);
      if (!d) { if (onSet) onSet('', '', row, '请填写一级域名（或从网址自动识别）'); return; }
      var u = urlOf(d);
      if (!u) { if (onSet) onSet('', d, row, 'icons+ 尚未配置好：请在控制台「icons+ 适配」填写 base 和 token'); return; }
      target.value = u;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
      if (onSet) onSet(u, d, row, '');
    };
    return true;
  }

  function bindAll(root, onSet) {
    var scope = root || document;
    var rows = scope.querySelectorAll ? scope.querySelectorAll('.ip-row') : [];
    Array.prototype.forEach.call(rows, function (r) { bind(r, onSet); });
  }

  w.IconPlusUI = { configure: configure, domainFrom: domainFrom, url: urlOf, bind: bind, bindAll: bindAll };
})(window);
