# Singularity Index · Auto log scale

A Tampermonkey userscript for [singularity-index.org](https://singularity-index.org/). Source: <https://github.com/Dao1023/singularity-index-auto-log>

The site draws ~350 charts on linear axes and only four of them get a built-in
log-scale option. Many of the rest span three to twenty-five orders of
magnitude (Games released on Steam, US private R&D investment, arXiv submissions,
…), so the early history is an invisible flat line hugging the x-axis.

**Auto log scale** switches a chart to a logarithmic axis automatically when
the readings *currently in view* span at least N orders of magnitude (default 3),
and adds a **Log scale** entry to every eligible chart's own plot selector so you
can still switch it back per chart.

![Header control and an auto-switched chart](docs/screenshot.png)

## Install

* Greasy Fork: <https://greasyfork.org/scripts/XXXX-singularity-index-auto-log> (todo: fill in)
* Or from GitHub: open
  <https://raw.githubusercontent.com/Dao1023/singularity-index-auto-log/main/singularity-index-auto-log.user.js>
  with Tampermonkey (or Violentmonkey / Greasemonkey) installed and confirm the install.

## Use

* **Auto-log ≥3** in the page header sets the threshold: `Off`, `≥2`, `≥3` (default), `≥4`, `≥5`.
  The choice is remembered in `localStorage`.
* A chart that was switched automatically shows **Log scale · auto** in its
  plot selector (open a chart to see it). Pick *Level* / *From zero* to override
  that chart for the session; the selector keeps a *Log scale* entry for every
  chart that qualifies.
* The threshold is re-evaluated for the visible window: changing *3Y / 5Y /
  Since 2000* or zooming a chart can switch the axis on or off.

## How it works

The site renders its SVG charts itself and picks every axis through two global
functions, `defaultMode(k)` and `control(k)`. With `@grant none` the userscript
runs in the page's main world and wraps them:

* `defaultMode(k)` returns `'log'` when the site's own choice is `level`, `zero`
  or `grouped`, the chart is not a share-of-total, every visible reading is
  positive, and `log10(max / min) ≥ threshold`. Results are cached per chart and
  time window.
* `control(k)` gets a `Log scale` option injected into the chart's `<select>`.
* Switched plots are marked with `data-auto-log="1"`.
* Changing the threshold re-renders the gallery the same way the site does when
  a reader changes a chart's selector.

Charts the site already offers log scale for, growth-% / reduction / daily
charts, and charts with zero or negative readings are left alone.

## Development

```bash
# inject the script into the live page without installing it
browser-use <<'PY'
js(open('singularity-index-auto-log.user.js', encoding='utf-8').read())
PY
```

`window.__siAutoLog` exposes `threshold()`, `decades(k)`, `autoKeys()` and
`setThreshold(n)` for debugging.

## License

MIT
