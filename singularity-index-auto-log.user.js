// ==UserScript==
// @name         Singularity Index · Auto log scale
// @namespace    https://github.com/Dao1023
// @version      1.0.0
// @description  Switches Singularity Index charts to a logarithmic axis automatically when their readings span several orders of magnitude, and adds a "Log scale" option to every eligible chart so you can switch back per chart. Threshold is adjustable from the header (Auto-log ≥ N).
// @match        https://singularity-index.org/*
// @run-at       document-end
// @grant        none
// @license      MIT
// ==/UserScript==

// The site draws every chart itself (inline SVG, no chart library) and picks
// the axis through `mode(k)`, which falls back to `defaultMode(k)`. Both are
// plain global function declarations, so wrapping them is all that is needed:
//   defaultMode(k) -> 'log' when the visible readings span >= threshold decades
//   control(k)     -> offers "Log scale" in the chart's mode <select>
// `@grant none` keeps the script in the page's main world, which is required
// to read the site's top-level const bindings (meta, S, modes, years, ...).

(() => {
  'use strict';

  if (typeof defaultMode !== 'function' || typeof control !== 'function' ||
      typeof meta === 'undefined' || typeof S === 'undefined' || typeof modes === 'undefined') {
    console.warn('[auto-log] Singularity Index internals not found; site layout may have changed.');
    return;
  }

  const LS_KEY = 'si-auto-log.decades';
  const OPTIONS = [0, 2, 3, 4, 5]; // 0 = off
  const LOGGABLE_BASES = ['level', 'zero', 'grouped'];

  const originalDefaultMode = defaultMode;
  const originalControl = control;
  const originalPlot = plot;

  let threshold = readThreshold();
  let computing = false; // re-entrancy guard: measure() runs under plotted()/periods()
  const cache = new Map(); // chart + window signature -> decades (-1 = not eligible)

  function readThreshold() {
    const raw = localStorage.getItem(LS_KEY);
    const stored = raw === null ? NaN : Number(raw);
    return OPTIONS.includes(stored) ? stored : 3;
  }

  // Everything that changes which readings are visible.
  const windowKey = () => years + '|' + (sharedWindow ? sharedWindow.join(',') : '') + '|' + topic;

  // Decades spanned by the visible readings of chart k; -1 when a log axis is unsafe.
  function decades(k) {
    const id = k + '|' + windowKey();
    if (cache.has(id)) return cache.get(id);
    let result = -1;
    try { result = measure(k); } catch (e) { console.warn('[auto-log] could not measure', k, e); }
    cache.set(id, result);
    return result;
  }

  function measure(k) {
    const base = originalDefaultMode(k); // the site's own choice
    if (!LOGGABLE_BASES.includes(base)) return -1; // growth / reduction / daily / already log
    const v = meta[k];
    if (!v || v.denominator) return -1; // shares of a total are drawn with a 0 → log10(0)
    computing = true; // while set, defaultMode() returns the site's base mode
    try {
      const points = visiblePoints(k);
      if (points.length < 2) return -1;
      let lo = Infinity, hi = 0;
      for (const n of points) {
        const x = plotted(k, n);
        if (x == null) continue;
        if (!(x > 0)) return -1; // zero or negative reading
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
      // Grouped (smoothed) charts plot the raw monthly series in log mode.
      if (base === 'grouped') {
        const first = points[0], last = points[points.length - 1];
        for (const d in S[k]) {
          const n = M(d), x = S[k][d];
          if (n >= first && n <= last && n <= limit(k) && x != null && !(x > 0)) return -1;
        }
      }
      return hi > lo ? Math.log10(hi / lo) : 0;
    } finally {
      computing = false;
    }
  }

  const wantsLog = k => threshold > 0 && decades(k) >= threshold;

  window.defaultMode = function (k) {
    if (computing) return originalDefaultMode(k);
    const base = originalDefaultMode(k);
    if (base === 'log' || !LOGGABLE_BASES.includes(base) || !wantsLog(k)) return base;
    return 'log';
  };

  window.control = function (k) {
    const html = originalControl(k);
    if (meta[k] && meta[k].logScale) return html; // already offers "Log scale"
    const d = decades(k);
    if (threshold === 0 || d < 0 || (d < threshold && modes[k] !== 'log')) return html;
    const isLog = mode(k) === 'log';
    const text = isLog && d >= threshold ? 'Log scale · auto' : 'Log scale';
    return html.replace(/(<select[^>]*\sdata-mode="[^"]*">)([\s\S]*?)<\/select>/, (_, open, body) =>
      open + '<option value="log"' + (isLog ? ' selected' : '') + '>' + text + '</option>' +
      (isLog ? body.replace(/ selected(?=[ >])/g, '') : body) + '</select>');
  };

  window.plot = function (el, big, w, compact, defer) {
    const r = originalPlot(el, big, w, compact, defer);
    if (el && el.dataset && el.dataset.k && !meta[el.dataset.k]?.logScale && mode(el.dataset.k) === 'log' && wantsLog(el.dataset.k)) {
      el.dataset.autoLog = '1';
    }
    return r;
  };

  // Same updates the site performs when a reader changes a chart's <select>.
  function rerender(keys) {
    for (const k of keys) {
      for (const old of document.querySelectorAll('main .plot[data-k="' + k + '"]')) {
        const box = old.closest('li');
        unmountPlot(old);
        box.innerHTML = chart(info[seq[k]]);
        if (!folded(box)) mountPlots([box.querySelector('.plot')]);
      }
      for (const sample of document.querySelectorAll('[data-sample="' + k + '"]')) sample.outerHTML = topicSample(k);
    }
    if (dialog.open) {
      const k = detail.querySelector('.plot')?.dataset.k;
      if (k && keys.includes(k)) inspect(k);
    }
  }

  const autoKeys = () => info.map(r => r[0]).filter(k => mode(k) === 'log' && !meta[k].logScale && wantsLog(k));

  function setThreshold(value, save = true) {
    threshold = value;
    if (save) localStorage.setItem(LS_KEY, String(value));
    cache.clear();
    installControl();
    if (typeof render === 'function') render(); // redraws the gallery with the new default
    if (typeof dialog !== 'undefined' && dialog.open) {
      const k = detail.querySelector('.plot')?.dataset.k;
      if (k) inspect(k);
    }
    report();
  }

  function report() {
    const keys = autoKeys();
    console.info('[auto-log] threshold ≥ ' + threshold + ' decades · ' + keys.length + ' chart(s) on a log axis: ' + keys.join(', '));
  }

  function installControl() {
    // Outside .horizon: the site copies that group's HTML into every chart dialog.
    const host = document.querySelector('header .history-tools');
    if (!host) return;
    let select = document.getElementById('si-auto-log');
    if (!select) {
      const style = document.createElement('style');
      style.textContent = '.si-auto-log{display:flex;align-items:center;min-height:2.1rem}' +
        '.si-auto-log select{font:inherit;color:var(--muted);background:none;border:0;border-bottom:1px solid var(--rule);' +
        'border-radius:0;padding:0 .1em .1em;min-height:2.1rem;cursor:pointer}' +
        '.si-auto-log select:hover,.si-auto-log select:focus-visible{color:var(--ink)}';
      document.head.append(style);
      const wrap = document.createElement('label');
      wrap.className = 'si-auto-log';
      wrap.title = 'Singularity Index · Auto log scale: switch a chart to a logarithmic axis when its readings span this many orders of magnitude';
      select = document.createElement('select');
      select.id = 'si-auto-log';
      select.setAttribute('aria-label', 'Auto log scale threshold');
      for (const d of OPTIONS) {
        const o = document.createElement('option');
        o.value = String(d);
        o.textContent = d === 0 ? 'Auto-log off' : 'Auto-log ≥' + d;
        select.append(o);
      }
      select.addEventListener('change', () => setThreshold(Number(select.value)));
      wrap.append(select);
      host.insertBefore(wrap, host.querySelector('#feed-status'));
    }
    select.value = String(threshold);
  }

  window.__siAutoLog = { threshold: () => threshold, decades, autoKeys, setThreshold };

  installControl();
  rerender(autoKeys());
  report();
})();
