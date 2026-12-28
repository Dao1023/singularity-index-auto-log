# Site internals (snapshot 2026-12-28)

Used to design the userscript. The live site changes often; re-check these names if
the script stops working (it logs `[auto-log] Singularity Index internals not found`).

* Inline classic scripts; `function defaultMode(k)` and `function control(k)` are
  global function declarations (writable via `window.`). `meta`, `S`, `modes`, `db`,
  `info`, `seq` are top-level `const` (not on `window`; readable only from the main world).
* `defaultMode(k)` → `'reduction'` (nulls topic with overlay) | `'log'` if `meta[k].logScale`
  | `'grouped'` if `db.groups[k]` | `'level'`. `mode(k) = modes[k] || defaultMode(k)`.
* `control(k)` renders `<select data-mode="k">` in the big dialog only; includes
  `log: 'Log scale'` only when `meta[k].logScale`.
* `plot(el, big, w, compact, defer)` applies `scale = x => log ? log10(x) : x`.
* The dialog's horizon buttons are a copy of the header `.horizon` HTML, so anything
  placed inside `.horizon` gets cloned into every dialog → keep our control outside it.
* Changing a chart select: delete/`modes[k]=…`, then per `main .plot[data-k]`:
  `unmountPlot`, `box.innerHTML = chart(info[seq[k]])`, `mountPlots` unless folded;
  `[data-sample=k]` → `topicSample(k)`; dialog open → `inspect(k)`.
* `render()` re-renders the whole gallery (used by header horizon buttons).
