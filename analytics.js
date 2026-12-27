/* Minimal first-party integration of GoatCounter's documented /count endpoint. */
(() => {
  'use strict';
  const page = document.currentScript?.dataset.page;
  const allowed = new Set(['/', '/windows/', '/macos/', '/ios/', '/about/', '/docs/', '/legal/', '/404']);
  if (location.origin !== 'https://ymcensure.github.io' || !allowed.has(page)) return;
  const key = 'ymc-stats-disabled';
  const browserOptOut = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes' || window.doNotTrack === '1';
  const disabled = () => {
    if (browserOptOut()) return true;
    try { return localStorage.getItem(key) === '1'; } catch { return true; }
  };
  const toggle = document.querySelector('[data-analytics-toggle]');
  if (toggle) {
    function update() {
      toggle.disabled = browserOptOut();
      toggle.setAttribute('aria-pressed', String(disabled()));
      toggle.textContent = browserOptOut() ? 'Статистика отключена настройкой браузера' : disabled() ? 'Разрешить статистику' : 'Отключить статистику';
    }
    toggle.addEventListener('click', () => {
      try { if (disabled()) localStorage.removeItem(key); else localStorage.setItem(key, '1'); } catch {}
      update();
    });
    update();
  }
  let sent = false;
  function count() {
    if (sent || disabled() || navigator.webdriver || document.visibilityState !== 'visible' || document.prerendering) return;
    sent = true;
    document.removeEventListener('visibilitychange', count);
    document.removeEventListener('prerenderingchange', count);
    const url = new URL('https://ymcensure.goatcounter.com/count');
    url.searchParams.set('p', page);
    // Only coarse source categories, never full URLs, query strings or arbitrary hostnames.
    try {
      const source = new URL(document.referrer);
      const host = source.hostname.toLowerCase();
      if (source.origin !== location.origin) {
        if (['t.me', 'telegram.me', 'telegram.org', 'web.telegram.org'].includes(host)) url.searchParams.set('r', 'Telegram');
        else if (['github.com', 'www.github.com'].includes(host)) url.searchParams.set('r', 'GitHub');
        else if (['google.com', 'www.google.com', 'yandex.ru', 'ya.ru', 'www.yandex.ru', 'bing.com', 'www.bing.com'].includes(host)) url.searchParams.set('r', 'Search');
        else url.searchParams.set('r', 'Other');
      }
    } catch {}
    url.searchParams.set('rnd', String(Date.now())); // Cache buster only, not retained as an identifier.
    fetch(url.toString(), {method:'GET', mode:'no-cors', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', keepalive:true}).catch(() => {});
  }
  document.addEventListener('visibilitychange', count);
  document.addEventListener('prerenderingchange', count);
  count();
})();
