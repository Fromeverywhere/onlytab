/* v0.7 分页面图标：纯线条预设（内联 SVG，跟随文字颜色）+ 自定义图片 */
(function () {
  'use strict';

  // 所有图标统一 24×24 视框、无填充、圆头线条；颜色由 CSS 的 currentColor 决定
  var ICONS = {
    home: { label: '首页', svg: '<path d="M4 10.5 12 4l8 6.5V20a.8.8 0 0 1-.8.8h-4.4V15H9.2v5.8H4.8A.8.8 0 0 1 4 20v-9.5Z"/>' },
    grid: { label: '全部', svg: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>' },
    work: { label: '工作', svg: '<rect x="3.2" y="7.2" width="17.6" height="12.6" rx="2.2"/><path d="M9 7.2V5.4A1.4 1.4 0 0 1 10.4 4h3.2A1.4 1.4 0 0 1 15 5.4v1.8M3.2 12h17.6"/>' },
    code: { label: '开发', svg: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4M13.2 5l-2.4 14"/>' },
    book: { label: '阅读', svg: '<path d="M12 6.4C9.9 4.9 6.9 4.3 4 4.3v13.4c2.9 0 5.9.6 8 2.1 2.1-1.5 5.1-2.1 8-2.1V4.3c-2.9 0-5.9.6-8 2.1Z"/><path d="M12 6.4v13.4"/>' },
    cloud: { label: '云盘', svg: '<path d="M7.2 18.2a4.2 4.2 0 0 1 .5-8.4 5.6 5.6 0 0 1 10.7 1.6 3.6 3.6 0 0 1-.6 6.8H7.2Z"/>' },
    music: { label: '音乐', svg: '<path d="M9.4 17.4V5.6l9.4-1.9v11.8"/><circle cx="7.2" cy="17.6" r="2.2"/><circle cx="16.6" cy="15.9" r="2.2"/>' },
    video: { label: '影音', svg: '<rect x="3.2" y="5.2" width="17.6" height="13.6" rx="2.4"/><path d="m10.2 9.3 4.9 2.7-4.9 2.7V9.3Z"/>' },
    game: { label: '游戏', svg: '<rect x="2.6" y="7.4" width="18.8" height="9.2" rx="4.6"/><path d="M7.2 10.2v3.6M5.4 12h3.6M16.2 11.2h.01M18.4 13.2h.01"/>' },
    chat: { label: '社交', svg: '<path d="M20.4 14.6a3 3 0 0 1-3 3H9.6l-4 2.8v-3.6a3 3 0 0 1-2-2.8V7.4a3 3 0 0 1 3-3h10.8a3 3 0 0 1 3 3v7.2Z"/>' },
    star: { label: '收藏', svg: '<path d="m12 3.4 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17.7l-5.6 2.9 1.1-6.2-4.6-4.4 6.3-.9L12 3.4Z"/>' },
    heart: { label: '常用', svg: '<path d="M12 20.2S4.6 15.7 4.6 10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 7.4 3.3c0 5.1-7.4 9.6-7.4 9.6Z"/>' },
    globe: { label: '网络', svg: '<circle cx="12" cy="12" r="8.8"/><path d="M3.4 12h17.2M12 3.2c2.4 2.5 3.6 5.5 3.6 8.8S14.4 18.3 12 20.8c-2.4-2.5-3.6-5.5-3.6-8.8S9.6 5.7 12 3.2Z"/>' },
    folder: { label: '文件夹', svg: '<path d="M3.2 7.4a2 2 0 0 1 2-2h3.9l2 2.4h7.7a2 2 0 0 1 2 2v7.4a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V7.4Z"/>' },
    rocket: { label: '效率', svg: '<path d="M12 3.2c2.6 1.9 4 4.6 4 7.8 0 1.8-.7 3.4-2 4.8H10c-1.3-1.4-2-3-2-4.8 0-3.2 1.4-5.9 4-7.8Z"/><circle cx="12" cy="9.6" r="1.5"/><path d="m8.4 15.8-2.6 3 .2-3.4M15.6 15.8l2.6 3-.2-3.4"/>' },
    coffee: { label: '生活', svg: '<path d="M4.2 8.4h11.2v5.8a4 4 0 0 1-4 4H8.2a4 4 0 0 1-4-4V8.4Z"/><path d="M15.4 9.6h2.2a2.4 2.4 0 0 1 0 4.8h-2.2M3.6 21h12.4"/>' },
    camera: { label: '相册', svg: '<path d="M3.2 8.6a2 2 0 0 1 2-2h1.9l1.5-2h6.8l1.5 2h1.9a2 2 0 0 1 2 2v8.6a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2V8.6Z"/><circle cx="12" cy="12.6" r="3.4"/>' },
    image: { label: '图片', svg: '<rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2.2"/><circle cx="8.6" cy="9.6" r="1.5"/><path d="m4.4 17.4 4.8-4.3 3.9 3.4 2.9-2.4 4 3.6"/>' },
    sliders: { label: '设置', svg: '<path d="M5 8h8M17 8h2M5 16h2M11 16h8"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>' },
    chart: { label: '数据', svg: '<path d="M4.2 20V4.2M4.2 20h15.6"/><path d="M8.4 16.2v-4.4M12.4 16.2V8.2M16.4 16.2v-6.2"/>' },
    mail: { label: '邮件', svg: '<rect x="3.2" y="5.4" width="17.6" height="13.2" rx="2.2"/><path d="m3.6 7.4 8.4 5.6 8.4-5.6"/>' },
    calendar: { label: '日程', svg: '<rect x="3.2" y="5.4" width="17.6" height="15.2" rx="2.2"/><path d="M8.2 3.4v4M15.8 3.4v4M3.2 10.4h17.6"/>' },
    bookmark: { label: '书签', svg: '<path d="M6.4 4.2h11.2a1 1 0 0 1 1 1v15l-6.6-4.2-6.6 4.2v-15a1 1 0 0 1 1-1Z"/>' },
    compass: { label: '导航', svg: '<circle cx="12" cy="12" r="8.8"/><path d="m15.6 8.4-2 5.2-5.2 2 2-5.2 5.2-2Z"/>' },
    layers: { label: '多屏', svg: '<path d="m12 3.4 8.6 4.6L12 12.6 3.4 8 12 3.4Z"/><path d="m3.4 12.4 8.6 4.6 8.6-4.6"/>' },
    pin: { label: '地点', svg: '<path d="M12 21s6.2-6.4 6.2-10.2a6.2 6.2 0 1 0-12.4 0C5.8 14.6 12 21 12 21Z"/><circle cx="12" cy="10.8" r="2.2"/>' },
    leaf: { label: '自然', svg: '<path d="M4 20c8.4 0 15-5.4 16.4-16C10.8 4 4 10.8 4 20Z"/><path d="M8.2 16c1.8-3.8 4.6-6.2 8.2-7.4"/>' },
    box: { label: '容器', svg: '<path d="m12 3.4 8.2 4.6v8l-8.2 4.6-8.2-4.6v-8L12 3.4Z"/><path d="m3.8 8 8.2 4.6L20.2 8M12 12.6v8"/>' },
    terminal: { label: '终端', svg: '<rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2.2"/><path d="m7.2 9.4 2.8 2.8-2.8 2.8M12.6 15h4.2"/>' }
  };

  var ORDER = ['home', 'grid', 'star', 'heart', 'work', 'code', 'book', 'cloud', 'music', 'video', 'game',
    'chat', 'globe', 'folder', 'rocket', 'coffee', 'camera', 'image', 'mail', 'calendar', 'chart',
    'bookmark', 'compass', 'sliders', 'layers', 'pin', 'leaf', 'box', 'terminal'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }
  function key(icon) {
    var v = String(icon || '');
    if (v.indexOf('preset:') === 0) return v.slice(7);
    return '';
  }
  // 返回可直接插入 DOM 的图标 HTML；无图标或未知图标返回 ''
  function iconHTML(icon, name) {
    var k = key(icon);
    if (k) {
      var it = ICONS[k];
      if (!it) return '';
      return '<svg viewBox="0 0 24 24" aria-hidden="true">' + it.svg + '</svg>';
    }
    var v = String(icon || '');
    if (/^(https?:|\/|data:)/.test(v)) return '<img src="' + esc(v) + '" alt="" />';
    return '';
  }
  // 没有图标时用名称首字兜底
  function fallbackChar(name) {
    return String(name || '页').trim().charAt(0) || '页';
  }

  window.PAGE_ICONS = ICONS;
  window.PAGE_ICON_ORDER = ORDER;
  window.pageIconKey = key;
  window.pageIconHTML = iconHTML;
  window.pageFallbackChar = fallbackChar;
})();
