/* Local V7 adapter, trimmed to flat/photo captures. Original dashersw GLSL is
 * used unchanged, on demand; no DOM rasterizer, telemetry, external URLs or RAF loop. */
(() => {
  'use strict';
  if (typeof Container === 'undefined') return;
  const targets = Array.from(document.querySelectorAll('.liquid-target[data-liquid]')).slice(0, 2);
  if (!targets.length) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const transparency = window.matchMedia('(prefers-reduced-transparency: reduce)');
  const forced = window.matchMedia('(forced-colors: active)');
  const disabled = () => motion.matches || transparency.matches || forced.matches || connection?.saveData ||
    connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g' || document.hidden;
  const MAX_PIXELS = 1500000;
  const MAX_SIDE = 2048;
  const records = targets.map(element => ({ element, renderer: null, broken: false }));
  let timer = 0, previousStart = 0;
  const viewport = () => ({
    width: Math.max(1, document.documentElement.clientWidth),
    height: Math.max(1, window.innerHeight),
    x: window.scrollX || 0,
    y: window.scrollY || 0,
    theme: document.documentElement.dataset.theme || ''
  });
  function visible(element, v) {
    const r = element.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < v.height &&
      r.right > 0 && r.left < v.width && getComputedStyle(element).visibility !== 'hidden';
  }

  function fallback(record) {
    record.element.classList.remove('liquid-ready');
  }

  function fail(record) {
    fallback(record);
    record.broken = true;
    const r = record.renderer;
    if (r?.gl) {
      // The record is not re-created on each scroll or paint.
      // Release all GL resources when a shader/context is unusable.
      try { r.gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (_) {}
    }
  }

  function requestRefresh() {
    records.forEach(fallback);
    clearTimeout(timer);
    timer = 0;
    if (disabled() || records.every(r => r.broken)) return;
    // Do not repeatedly render while someone is scrolling. Native CSS glass
    // remains visible until fresh pixels have been rendered.
    const wait = Math.max(120, 250 - (performance.now() - previousStart));
    timer = setTimeout(captureFast, wait);
  }

  function init(record) {
    if (record.renderer) return record.renderer;
    const canvas = document.createElement('canvas');
    canvas.className = 'liquid-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('role', 'presentation');
    canvas.tabIndex = -1;
    const gl = canvas.getContext('webgl', {
      alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power'
    });
    if (!gl) {
      fail(record);
      return null;
    }
    const r = Object.create(Container.prototype);
    r.canvas = canvas;
    r.element = record.element;
    r.gl = gl;
    r.gl_refs = {};
    r.borderRadius = 0;
    r.tintOpacity = record.element.dataset.liquid === 'photo' ? .24 : .16;
    r.warp = true;
    // Upstream setupShader calls startRenderLoop. The same shader program is
    // retained, but viewport-scoped refreshes below drive its draw calls.
    r.startRenderLoop = () => {};
    r.getPosition = () => {
      const b = record.element.getBoundingClientRect();
      return { x: (b.left + b.width / 2) * (r.sx || 1),
        y: (b.top + b.height / 2) * (r.sy || 1) };
    };
    record.renderer = r;
    record.element.prepend(canvas);
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      fallback(record);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (record.broken) return;
      r.gl_refs = {};
      requestRefresh();
    });
    return r;
  }

  function radius(element, rect, scale) {
    const css = getComputedStyle(element).borderTopLeftRadius;
    const base = parseFloat(css) || 0;
    const value = css.includes('%') ? base * Math.min(rect.width, rect.height) / 100 : base;
    return Math.max(0, Math.min(value, rect.width / 2, rect.height / 2)) * scale;
  }

  function draw(record, image, v) {
    const r = init(record);
    if (!r || r.gl.isContextLost()) return;
    const gl = r.gl;
    const rect = record.element.getBoundingClientRect();
    r.sx = image.width / v.width;
    r.sy = image.height / v.height;
    const scale = Math.min(r.sx, r.sy);
    r.borderRadius = radius(record.element, rect, scale);
    const width = Math.max(1, Math.round(rect.width * r.sx));
    const height = Math.max(1, Math.round(rect.height * r.sy));
    const renderScale = record.element.dataset.liquid === 'nav' ? .86 : 1;
    const bufferWidth = Math.max(1, Math.round(width * renderScale));
    const bufferHeight = Math.max(1, Math.round(height * renderScale));
    if (r.canvas.width !== bufferWidth) r.canvas.width = bufferWidth;
    if (r.canvas.height !== bufferHeight) r.canvas.height = bufferHeight;
    if (image.width > gl.getParameter(gl.MAX_TEXTURE_SIZE) || image.height > gl.getParameter(gl.MAX_TEXTURE_SIZE)) {
      fail(record);
      return;
    }

    if (!r.gl_refs.texture) {
      // This is the original MIT shader; it accepts a canvas TexImageSource.
      r.setupShader(image);
      if (!r.gl_refs.texture) { fail(record); return; }
      r.program = gl.getParameter(gl.CURRENT_PROGRAM);
    } else {
      gl.useProgram(r.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, r.gl_refs.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    }
    const u = r.gl_refs;
    gl.viewport(0, 0, bufferWidth, bufferHeight);
    // Geometry is in texture-space pixels, independent of drawing-buffer size.
    gl.uniform2f(u.resolutionLoc, width, height);
    gl.uniform2f(u.textureSizeLoc, image.width, image.height);
    gl.uniform1f(u.borderRadiusLoc, r.borderRadius);
    gl.uniform1f(u.scrollYLoc, 0); // viewport texture, not a document texture
    gl.uniform1f(u.pageHeightLoc, image.height);
    gl.uniform1f(u.viewportHeightLoc, image.height);
    const p = r.getPosition();
    gl.uniform2f(u.containerPositionLoc, p.x, p.y);
    // Keep the real upstream edge/rim/corner refraction, with modest blur and
    // no new GLSL. Photo contains the strongest optical detail.
    gl.uniform1f(u.blurRadiusLoc, 2.2);
    const isPhoto = record.element.dataset.liquid === 'photo';
    gl.uniform1f(u.edgeIntensityLoc, isPhoto ? .034 : .013);
    gl.uniform1f(u.rimIntensityLoc, isPhoto ? .074 : .036);
    gl.uniform1f(u.baseIntensityLoc, isPhoto ? .009 : .006);
    gl.uniform1f(u.cornerBoostLoc, isPhoto ? .024 : .022);
    gl.uniform1f(u.rippleEffectLoc, isPhoto ? .044 : .035);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) { fail(record); return; }
    record.element.classList.add('liquid-ready');
    // Small diagnostic values are useful for independent browser verification.
    record.element.dataset.liquidTexture = image.width + 'x' + image.height;
    record.element.dataset.liquidShader = 'dashersw-container';
  }

  function captureScale(v) {
    return Math.min(.65, MAX_SIDE / v.width, MAX_SIDE / v.height,
      Math.sqrt(MAX_PIXELS / (v.width * v.height)));
  }

  function viewportTexture(v, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(v.width * scale));
    canvas.height = Math.max(1, Math.floor(v.height * scale));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const bg = getComputedStyle(document.body).backgroundColor;
    ctx.fillStyle = bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent'
      ? getComputedStyle(document.documentElement).backgroundColor : bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(canvas.width / v.width, canvas.height / v.height);
    return { canvas, ctx };
  }

  function overlap(a, b) {
    return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  }

  function localImage(photo) {
    return photo?.complete && photo.naturalWidth > 0 && photo.naturalHeight > 0 &&
      new URL(photo.currentSrc || photo.src, location.href).origin === location.origin;
  }

  function paintBackground(ctx, element) {
    const style = getComputedStyle(element);
    if (style.backgroundColor === 'transparent' || style.backgroundColor === 'rgba(0, 0, 0, 0)') return;
    const rect = element.getBoundingClientRect();
    ctx.fillStyle = style.backgroundColor;
    ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
  }

  function positionOffset(value, remaining) {
    if (value === 'left' || value === 'top') return 0;
    if (value === 'right' || value === 'bottom') return remaining;
    if (value?.endsWith('%')) return remaining * Number.parseFloat(value) / 100;
    if (value?.endsWith('px')) return Number.parseFloat(value);
    return remaining / 2;
  }

  function paintImage(ctx, photo) {
    if (!localImage(photo)) return;
    const rect = photo.getBoundingClientRect();
    const style = getComputedStyle(photo);
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(rect.left, rect.top, rect.width, rect.height, radius(photo, rect, 1));
    } else ctx.rect(rect.left, rect.top, rect.width, rect.height);
    ctx.clip();
    const factor = style.objectFit === 'cover'
      ? Math.max(rect.width / photo.naturalWidth, rect.height / photo.naturalHeight)
      : Math.min(rect.width / photo.naturalWidth, rect.height / photo.naturalHeight);
    const dw = style.objectFit === 'fill' ? rect.width : photo.naturalWidth * factor;
    const dh = style.objectFit === 'fill' ? rect.height : photo.naturalHeight * factor;
    const pos = style.objectPosition.split(/\s+/);
    const dx = positionOffset(pos[0], rect.width - dw);
    const dy = positionOffset(pos[1], rect.height - dh);
    const opacity = Number.parseFloat(style.opacity);
    ctx.globalAlpha = Number.isFinite(opacity) ? opacity : 1;
    // Maintain the site's actual photographic color correction where the
    // browser's Canvas2D implementation supports CSS filter strings.
    if ('filter' in ctx && style.filter && style.filter !== 'none') {
      try { ctx.filter = style.filter; } catch (_) {}
    }
    ctx.drawImage(photo, rect.left + dx, rect.top + dy, dw, dh);
    ctx.restore();
  }

  function photoTexture(record, v, scale) {
    const photo = record.element.closest('.hero-photo-wrap')?.querySelector('img');
    if (!localImage(photo)) return null;
    const surface = viewportTexture(v, scale);
    if (!surface) return null;
    paintImage(surface.ctx, photo);
    return surface.canvas;
  }

  function planNavigation(record, v) {
    const lens = record.element.getBoundingClientRect();
    const band = { left: 0, right: v.width, top: Math.max(0, lens.top - 65),
      bottom: Math.min(v.height, lens.bottom + 80) };
    const main = document.querySelector('main');
    // At page top the floating header is over the actual solid page root.
    if (v.y < 1 && (!main || main.getBoundingClientRect().top >= lens.bottom - 1)) {
      return { type: 'root-flat', regions: [], images: [], band };
    }
    const regions = [...Array.from(main?.children || []), ...document.querySelectorAll('footer')]
      .filter(el => overlap(el.getBoundingClientRect(), lens) > 0);
    const images = Array.from(main?.querySelectorAll('img') || []).filter(img => {
      const r = img.getBoundingClientRect();
      return localImage(img) && r.width >= 90 && r.height >= 65 &&
        overlap(r, lens) > Math.max(300, lens.width * lens.height * .025);
    }).slice(0, 6);
    // Direct image sources match actual DOM geometry and object-fit. No iframe
    // clone, expensive layout or text ghost is needed over the photographs.
    if (images.length) return { type: 'local-photo', regions, images, band };
    if (!regions.length) return { type: 'root-flat', regions, images, band };
    return { type: 'css', regions, images, band };
  }

  function fastNavigationTexture(plan, v, scale) {
    const surface = viewportTexture(v, scale);
    if (!surface) return null;
    for (const region of plan.regions) paintBackground(surface.ctx, region);
    for (const photo of plan.images) {
      // Paint only actual background-bearing ancestors around the image.
      const parents = [];
      for (let el = photo.parentElement; el && !plan.regions.includes(el) && el !== document.body; el = el.parentElement) {
        parents.unshift(el);
      }
      parents.forEach(el => paintBackground(surface.ctx, el));
      paintImage(surface.ctx, photo);
    }
    return surface.canvas;
  }

  function renderSurface(record, canvas, v, source) {
    if (!canvas) return;
    try {
      draw(record, canvas, v);
      if (record.element.classList.contains('liquid-ready')) record.element.dataset.liquidSource = source;
    } catch (_) { fail(record); }
    finally { canvas.width = 0; canvas.height = 0; }
  }

  function captureFast() {
    timer = 0;
    if (disabled()) return;
    const v = viewport();
    const shown = records.filter(r => !r.broken && visible(r.element, v));
    if (!shown.length) return;
    previousStart = performance.now();
    const scale = captureScale(v);
    for (const r of shown) {
      if (r.element.dataset.liquid === 'photo') {
        renderSurface(r, photoTexture(r, v, scale), v, 'local-photo');
      } else {
        const plan = planNavigation(r, v);
        if (plan.type === 'root-flat' || plan.type === 'local-photo') {
          renderSurface(r, fastNavigationTexture(plan, v, scale), v, plan.type);
        } else {
          fallback(r);
        }
      }
    }
  }

  window.addEventListener('scroll', requestRefresh, { passive: true });
  window.addEventListener('resize', requestRefresh, { passive: true });
  window.visualViewport?.addEventListener('resize', requestRefresh, { passive: true });
  document.addEventListener('visibilitychange', requestRefresh);
  new MutationObserver(requestRefresh).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme']
  });
  if (motion.addEventListener) motion.addEventListener('change', requestRefresh);
  else motion.addListener?.(requestRefresh);
  connection?.addEventListener?.('change', requestRefresh);
  transparency.addEventListener?.('change', requestRefresh);
  forced.addEventListener?.('change', requestRefresh);
  window.addEventListener('load', requestRefresh, { once: true });
  window.addEventListener('pageshow', requestRefresh);
  document.fonts?.ready?.then(requestRefresh).catch(() => {});
  // Changes to the background imagery are rare and useful to recapture.
  document.addEventListener('load', event => {
    if (!(event.target instanceof HTMLImageElement)) return;
    if (event.target.closest('.hero-photo-wrap') ||
        (event.target.closest('main') && records.some(record => record.element.dataset.liquid === 'nav' &&
          overlap(event.target.getBoundingClientRect(), record.element.getBoundingClientRect()) > 0))) requestRefresh();
  }, true);
  requestRefresh();
})();
