/**
 * OnlyTab · 新手指引（v1.0）
 * 首页「开站指引」与控制台「控制台指引」共用这一套引擎：
 *   window.OnlyTabTour.start(steps, { key, onDone })
 * 每一步：{ sel, title, desc, pad, place }  —— sel 为空表示居中卡片（无高亮）
 */
(function () {
  'use strict';
  var root = null, hole = null, card = null, steps = [], cur = 0, opts = {}, onResize = null;

  function q(sel) { try { return document.querySelector(sel); } catch (e) { return null; } }

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'tour-root';
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML =
      '<div class="tour-hole" aria-hidden="true"></div>' +
      '<div class="tour-card" role="dialog" aria-label="新手指引">' +
        '<div class="tour-kicker" data-k>快速上手</div>' +
        '<h4 class="tour-title" data-t></h4>' +
        '<p class="tour-desc" data-d></p>' +
        '<div class="tour-foot">' +
          '<span class="tour-step" data-s></span>' +
          '<button class="tour-btn skip" type="button" data-act="skip">跳过</button>' +
          '<button class="tour-btn" type="button" data-act="prev">上一步</button>' +
          '<button class="tour-btn primary" type="button" data-act="next">下一步</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);
    // 指引期间把左上角按钮组固定显示，否则它靠边缘感应滑出，高亮会落在屏幕外
    document.body.classList.add('on-tour');
    hole = root.querySelector('.tour-hole');
    card = root.querySelector('.tour-card');
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) {
        // 点遮罩空白处 = 跳过
        if (!e.target.closest('.tour-card')) done(false);
        return;
      }
      var act = b.getAttribute('data-act');
      if (act === 'prev') go(cur - 1);
      else if (act === 'next') go(cur + 1);
      else done(false);
    });
    onResize = function () { place(); };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
  }

  function currentTarget() {
    var s = steps[cur];
    if (!s || !s.sel) return null;
    return q(s.sel);
  }

  function place() {
    if (!root) return;
    var s = steps[cur] || {};
    var t = currentTarget();
    var r = t ? t.getBoundingClientRect() : null;
    var pad = s.pad == null ? 10 : s.pad;
    if (r && (r.width || r.height)) {
      var x = Math.max(0, r.left - pad), y = Math.max(0, r.top - pad);
      var w = Math.min(window.innerWidth - x, r.width + pad * 2);
      var h = Math.min(window.innerHeight - y, r.height + pad * 2);
      hole.style.display = 'block';
      hole.style.left = x + 'px'; hole.style.top = y + 'px';
      hole.style.width = w + 'px'; hole.style.height = h + 'px';
      hole.style.borderRadius = (s.radius == null ? 14 : s.radius) + 'px';
    } else {
      hole.style.display = 'none';
    }

    // 卡片宽度跟随窗口
    var cw = card.offsetWidth, ch = card.offsetHeight;
    var vw = window.innerWidth, vh = window.innerHeight;
    var cx, cy;
    if (!r) {
      cx = (vw - cw) / 2; cy = (vh - ch) / 2;
    } else {
      var below = r.bottom + 16 + ch < vh - 8;
      var above = r.top - 16 - ch > 8;
      cy = below ? r.bottom + 16 : (above ? r.top - 16 - ch : Math.max(12, (vh - ch) / 2));
      cx = r.left + r.width / 2 - cw / 2;
    }
    cx = Math.max(12, Math.min(vw - cw - 12, cx));
    cy = Math.max(12, Math.min(vh - ch - 12, cy));
    card.style.transform = 'translate(' + Math.round(cx) + 'px,' + Math.round(cy) + 'px)';
  }

  function render() {
    var s = steps[cur] || {};
    root.querySelector('[data-k]').textContent = s.kicker || opts.kicker || '快速上手';
    root.querySelector('[data-t]').textContent = s.title || '';
    root.querySelector('[data-d]').innerHTML = s.desc || '';
    root.querySelector('[data-s]').textContent = (cur + 1) + ' / ' + steps.length;
    var prev = root.querySelector('[data-act="prev"]');
    var next = root.querySelector('[data-act="next"]');
    prev.style.visibility = cur === 0 ? 'hidden' : 'visible';
    next.textContent = (cur === steps.length - 1) ? (opts.doneText || '开始使用') : '下一步';
    place();
  }

  function go(i) {
    if (i < 0) return;
    if (i >= steps.length) { done(true); return; }
    // 目标不存在时自动跳过（例如手机端没有分页栏）
    var s = steps[i];
    if (s.sel && !q(s.sel)) {
      if (i > cur) { cur = i; go(i + 1); return; }
      cur = i; go(i - 1); return;
    }
    cur = i;
    render();
    var t = currentTarget();
    if (t && s.scrollIntoView !== false && t.scrollIntoView) {
      try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
      setTimeout(place, 260);
    }
  }

  function done(completed) {
    if (!root) return;
    root.classList.add('out');
    var timer = setTimeout(cleanup, 220);
    function cleanup() {
      clearTimeout(timer);
      if (onResize) {
        window.removeEventListener('resize', onResize);
        window.removeEventListener('scroll', onResize, true);
      }
      if (root && root.parentNode) root.parentNode.removeChild(root);
      document.body.classList.remove('on-tour');
      root = hole = card = null;
      if (opts.key) {
        // 走完或跳过都算「看过」：自部署时只引导一次
        try { localStorage.setItem(opts.key, '1'); } catch (e) {}
      }
      var cb = opts.onDone; opts = {};
      if (typeof cb === 'function') cb(completed);
    }
  }

  window.OnlyTabTour = {
    start: function (list, o) {
      if (!Array.isArray(list) || !list.length) return false;
      if (root) return false;
      steps = list; opts = o || {}; cur = 0;
      build();
      root.classList.remove('out');
      render();
      var t = currentTarget();
      if (t && t.scrollIntoView) { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
      setTimeout(place, 120);
      return true;
    },
    isOpen: function () { return !!root; },
    stop: function () { done(false); }
  };
})();
