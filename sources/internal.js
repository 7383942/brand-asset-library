/* 站内镜像页：外部链接一律内置化，不跳转外部平台 */
(function () {
  'use strict';

  // 1) 离线镜像的 M6 共享状态接口兜底：回退到页面内默认数据
  var _fetch = window.fetch ? window.fetch.bind(window) : null;
  if (_fetch) {
    window.fetch = function (input, init) {
      try {
        var u = typeof input === 'string' ? input : (input && input.url) || '';
        if (/\/api\/dashboard(\?|$)/.test(u)) {
          return Promise.resolve(new Response(JSON.stringify({ state: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          }));
        }
        if (/\/api\/auth(\?|$)/.test(u)) {
          return Promise.resolve(new Response('{}', { status: 401 }));
        }
      } catch (e) {}
      return _fetch(input, init);
    };
  }

  // 2) 资源根路径（如 /brand-asset-library/）
  var root = location.pathname.replace(/sources\/[^\/]+\/.*$/, '');
  if (!/\/$/.test(root)) root = root.replace(/[^\/]*$/, '');
  var base = location.origin + root;

  // 3) 加载资产库 data.json，建立「原平台链接 -> 素材内置永久链接」映射
  var byUrl = {}, byKey = {};
  function norm(u) { return String(u == null ? '' : u).trim().replace(/&amp;/g, '&'); }
  function urlKey(u) {
    u = norm(u);
    var m = u.match(/xiaohongshu\.com\/(?:explore|discovery\/item|notes?)\/([0-9a-fA-F]{24})/);
    if (m) return 'xhs:' + m[1].toLowerCase();
    m = u.match(/douyin\.com\/(?:video|note)\/(\d+)/);
    if (m) return 'dy:' + m[1];
    m = u.match(/kuaishou\.com\/(?:short-video|photo)\/([A-Za-z0-9_-]+)/);
    if (m) return 'ks:' + m[1];
    return '';
  }
  if (_fetch) {
    try {
      _fetch(new URL('../../data.json', location.href).href + '?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          (d.rows || []).forEach(function (row) {
            if (!row || !row.id) return;
            var raw = norm(row.url);
            if (raw) byUrl[raw] = row.id;
            var k = urlKey(raw);
            if (k) byKey[k] = row.id;
            try {
              var dec = decodeURIComponent(raw);
              if (dec && dec !== raw) byUrl[dec] = row.id;
            } catch (e) {}
          });
        })
        .catch(function () {});
    } catch (e) {}
  }
  function lookup(u) {
    u = norm(u);
    if (!u) return null;
    if (byUrl[u]) return byUrl[u];
    var k = urlKey(u);
    if (k && byKey[k]) return byKey[k];
    try {
      var dec = decodeURIComponent(u);
      if (byUrl[dec]) return byUrl[dec];
    } catch (e) {}
    return null;
  }

  // 4) 提示气泡
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translate(-50%,6px);background:rgba(19,23,34,.92);color:#fff;font:11px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue",Arial,sans-serif;padding:6px 12px;border-radius:5px;opacity:0;pointer-events:none;transition:opacity .16s ease,transform .16s ease;z-index:2147483647';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    toastEl.style.transform = 'translate(-50%,0)';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translate(-50%,6px)';
    }, 2200);
  }

  // 5) 返回资产库的内置入口
  function addBackPill() {
    if (document.getElementById('mirror-back')) return;
    var a = document.createElement('a');
    a.id = 'mirror-back';
    a.href = base;
    a.textContent = '← 返回用推种草投放资产库';
    a.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:2147483647;background:#fff;color:#131722;border:1px solid #e0e3eb;border-radius:6px;padding:6px 10px;font:11px/1 -apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue",Arial,sans-serif;text-decoration:none;box-shadow:0 4px 14px rgba(19,23,34,.12);cursor:pointer';
    a.addEventListener('mouseenter', function () { a.style.borderColor = '#2962ff'; a.style.color = '#2962ff'; });
    a.addEventListener('mouseleave', function () { a.style.borderColor = '#e0e3eb'; a.style.color = '#131722'; });
    document.body.appendChild(a);
  }

  // 6) 拦截所有外链点击
  function isExternal(href) {
    if (!href) return false;
    if (href.charAt(0) === '#' || /^(javascript|mailto|tel|data):/i.test(href)) return false;
    try {
      var u = new URL(href, location.href);
      return u.origin !== location.origin;
    } catch (e) { return false; }
  }
  function handle(e) {
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a) return;
    var raw = a.getAttribute('href') || '';
    if (!isExternal(raw) && !isExternal(a.href)) return;
    var id = lookup(raw) || lookup(a.href);
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (id) {
      location.href = base + '#asset/' + encodeURIComponent(id);
    } else {
      toast('该外部链接未收录资产库，已拦截不跳转');
    }
  }
  document.addEventListener('click', handle, true);
  document.addEventListener('auxclick', handle, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addBackPill);
  } else {
    addBackPill();
  }
})();
