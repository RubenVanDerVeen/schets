// Plot host, sibling of mermaid.ts and plot3d.ts. Both markdown pipelines
// emit the same shape for ` ```plot ` fences (function-plot options JSON):
// `<div class="plot" data-src="...">source</div>`. renderPlotBlocks swaps
// the interactive SVG in and stamps `data-rendered`, so the editor
// serializer (which reads `data-src`, never children) keeps writing the
// ` ```plot ` fence back byte-identical. 2D payloads route through
// function-plot (dynamic import, ~150 KB, loaded on the first 2D plot,
// never at boot); 3D payloads with `"type": "surface"` route through
// plot3d.ts (lazy plotly.js-gl3d). Drag = pan, wheel = zoom, native to
// the libraries.

import type { FunctionPlotOptions } from "function-plot";
import katex from "katex";
import DOMPurify from "dompurify";
// One grammar: the curve palette and the safe-subset rewriter live in
// ./grammar, the 3D mounts in ./plot3d.
import { CURVE_COLORS, rewriteExprToMath } from "./grammar.js";
import { mountLine, mountSurface, mountVector } from "./plot3d.js";

/**
 * Compile a 2D fn string into the plain-math source function-plot evaluates.
 *
 * function-plot hands a string fn to math-codegen (over Math) or to
 * interval-arithmetic; neither namespace knows `pi`/`e`, and neither does
 * implicit multiplication — so the shared safe-subset grammar
 * (./grammar) rewrites the expression: constants become literals, `2x`
 * becomes `2*x`.
 *
 * A closure does NOT work here: function-plot's default graphType is
 * `interval`, whose sampler evaluates fn with an interval scope and expects
 * an interval back. A numeric closure degenerates into one full-height bar
 * per sample — a solid colour blob (debug log:
 * docs/artifacts/reviews/2026-10-22-plot-2d-blob-and-cdot-label-debug-log.md).
 *
 * Outside the subset the raw expression is returned unchanged — the caller
 * then keeps the raw string.
 */
function compileFn2d(src: string): string {
  return rewriteExprToMath(src, ["x"]);
}

// ponytail: ceiling — covers sqrt/cdot only. Extend on complaint (sin/cos/log
// stay italic glyphs in KaTeX, which is already readable; mapping them would
// be polish without a caller asking for it).
function fnToLatex(fn: string): string {
  // Balanced-paren `sqrt(…)` → `\sqrt{…}`, with recursion for nested groups.
  // Walk the string left-to-right; whenever we see "sqrt(", capture the
  // matching closing paren (tracking nested parens) and emit \sqrt{inner}.
  let out = "";
  let i = 0;
  while (i < fn.length) {
    const m = /^sqrt\(/.exec(fn.slice(i));
    if (!m) {
      out += fn.slice(i).replace(/\*/g, "\\cdot{}");
      break;
    }
    out += fn.slice(i, i + m.index).replace(/\*/g, "\\cdot{}");
    let depth = 1;
    let j = i + m.index + "sqrt(".length;
    while (j < fn.length && depth > 0) {
      const c = fn[j];
      if (c === "(") depth++;
      else if (c === ")") depth--;
      if (depth === 0) break;
      j++;
    }
    const inner = fn.slice(i + m.index + "sqrt(".length, j);
    out += "\\sqrt{" + fnToLatex(inner) + "}";
    i = j + 1;
  }
  return out;
}

function renderChipLabel(rawFn: string): string {
  // Try KaTeX → DOMPurify. If the sanitised output is empty (extreme case)
  // or katex threw, fall back to plain text so the chip never disappears.
  // The chip's title attr carries the raw fn regardless — users always see
  // the source on hover, math rendering is the icing.
  let html = "";
  try {
    html = katex.renderToString(fnToLatex(rawFn), { throwOnError: false });
  } catch {
    return rawFn;
  }
  const safe = DOMPurify.sanitize(html, {
    ADD_ATTR: ["mathvariant", "stretchy", "encoding"],
  });
  return safe.length > 0 ? safe : rawFn;
}

let fnPlotPromise: Promise<typeof import("function-plot").default> | null = null;

function loadFunctionPlot(): Promise<typeof import("function-plot").default> {
  if (!fnPlotPromise) {
    fnPlotPromise = import("function-plot").then(unwrapFnPlot);
  }
  return fnPlotPromise;
}

// function-plot@1.x is CJS transpiled to ESM ({ __esModule, default: fn }):
// depending on bundler interop the import surfaces the plot function
// directly or a module object — walk its .default at most twice.
function unwrapFnPlot(m: unknown): typeof import("function-plot").default {
  let v: unknown = m;
  for (let depth = 0; depth < 2 && v && typeof v === "object"; depth++) {
    const d = (v as { default?: unknown }).default;
    if (typeof d === "function") return d as typeof import("function-plot").default;
    v = d;
  }
  return m as typeof import("function-plot").default;
}

async function renderOne(
  node: HTMLElement,
  fnPlot: typeof import("function-plot").default,
  src: string,
): Promise<void> {
  renderIntoWrap(node, src, fnPlot);
  // The reset button is mounted only on the success path — if fnPlot threw
  // inside renderIntoWrap above, the outer try/catch in renderPlotBlocks
  // wipes the wrap with `plot-error` + visible source, and this line is
  // skipped. The wrap is guaranteed to exist: renderIntoWrap always builds
  // it on first call (the only path reaching this line).
  const wrap = node.querySelector("div.plot-wrap")!;
  const btn = document.createElement("button");
  btn.className = "plot-reset";
  btn.type = "button";
  btn.setAttribute("aria-label", "Reset view");
  btn.textContent = "Reset view";
  // Inline styles: the chrome CSS (wrap/legend) lives globally in the host
  // app, but the reset button itself isn't selected anywhere — keep it
  // self-contained via Object.assign. position: absolute anchors to the
  // wrap (which the host CSS styles with `position: relative`). The button
  // intentionally has NO z-index: the sticky .rhead (z-index 1) lives in
  // a different stacking context and would tie (and lose to) a z-index:1
  // button whose parent is also positioned, so letting it auto-stack
  // (DOM order: button is after the SVG) puts it under the header when
  // they overlap; pointer-events: auto is defensive (the wrap has no
  // pointer-events rule).
  Object.assign(btn.style, {
    position: "absolute",
    top: "4px",
    left: "6px",
    fontSize: "11px",
    padding: "2px 6px",
    cursor: "pointer",
    pointerEvents: "auto",
  });
  // Close over the original `src` — after the first render, node.textContent
  // is the chart chrome (button label, legend chips), not the source JSON.
  // Re-reading the node would feed JSON.parse garbage and throw inside the
  // click handler, where the outer renderPlotBlocks try/catch no longer
  // catches. Editor edits rerun renderPlotBlocks and rebuild the node, so
  // the closure is moot on the live-editor path.
  btn.addEventListener("click", () => {
    renderIntoWrap(node, src, fnPlot);
  });
  wrap.appendChild(btn);
}

// Render the chart into the wrap: parse src, inject per-curve colors,
// replace the existing plot-target inside the wrap (or build the wrap +
// legend on first call), then hand the merged opts to fnPlot. The reset
// button calls this with the same src so a reset is a full default-range
// re-render — fresh target, fresh opts; legend and button stay as siblings.
function renderIntoWrap(
  node: HTMLElement,
  src: string,
  fnPlot: typeof import("function-plot").default,
): void {
  const opts = JSON.parse(src) as FunctionPlotOptions;
  // Assign explicit per-curve colors from a local palette so the legend
  // can echo them. Mutates only the parsed copy; `data-src` on the node is
  // never rewritten, so the editor serializer (which reads `data-src` only
  // and never descends into the wrap) stays byte-identical round-trip.
  const data = (opts.data ?? []).map((d, i) => ({
    ...d,
    color: d.color ?? CURVE_COLORS[i % CURVE_COLORS.length],
  }));
  let wrap = node.querySelector("div.plot-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "plot-wrap";
    if (data.some((d) => typeof d.fn === "string")) {
      const legend = document.createElement("div");
      legend.className = "plot-legend";
      data.forEach((d) => {
        if (typeof d.fn !== "string") return;
        const chip = document.createElement("span");
        chip.className = "plot-chip";
        chip.title = d.fn;
        const dot = document.createElement("span");
        dot.className = "plot-chip-dot";
        dot.style.backgroundColor = d.color;
        const label = document.createElement("span");
        label.className = "plot-chip-label";
        const safe = renderChipLabel(d.fn);
        if (safe.startsWith("<")) {
          label.innerHTML = safe;
        } else {
          label.textContent = safe;
        }
        chip.appendChild(dot);
        chip.appendChild(label);
        legend.appendChild(chip);
      });
      // Chevron toggle: collapses the chips so a long legend stops covering
      // the plot. The container keeps pointer-events: none (drag/zoom stay
      // unblocked); the button re-enables them for itself.
      const legendToggle = document.createElement("button");
      legendToggle.className = "plot-legend-toggle";
      legendToggle.type = "button";
      legendToggle.setAttribute("aria-expanded", "true");
      legendToggle.setAttribute("aria-label", "Toggle legend");
      legendToggle.textContent = "▾";
      legendToggle.addEventListener("click", (ev) => {
        ev.stopPropagation(); // don't hand the click to pan/zoom handlers
        const collapsed = legend.classList.toggle("collapsed");
        legendToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        legendToggle.textContent = collapsed ? "▸" : "▾";
      });
      legend.appendChild(legendToggle);
      wrap.appendChild(legend);
    }
    node.textContent = "";
    node.appendChild(wrap);
  }
  // Replace the old target so a reset doesn't pile stale SVG on top of
  // the fresh one.
  wrap.querySelector("div.plot-target")?.remove();
  const target = document.createElement("div");
  target.className = "plot-target";
  wrap.appendChild(target);
  // Chips/legend above read d.fn as a string; only the copy handed to fnPlot is
  // rewritten into plain math (constants as literals, implicit multiplication
  // explicit). Non-linear fnTypes and the interval sampler keep the raw string
  // (their samplers evaluate fn with their own scope/semantics).
  const plotData = data.map((d) => {
    if (typeof d.fn !== "string") return d;
    if (d.fnType && d.fnType !== "linear") return d;
    if (d.graphType === "interval") return d;
    const fn = compileFn2d(d.fn);
    return fn ? ({ ...d, fn } as typeof d) : d;
  });
  fnPlot({
    ...opts,
    // Grid is on by default — function-plot's bare plots are hard to read
    // off the axes alone. User's explicit `grid: false` survives via
    // nullish coalescing.
    grid: opts.grid ?? true,
    data: plotData,
    target,
    width: node.clientWidth || 550,
    height: 280,
  });
}

/** Render every pending `div.plot` under `root`. Idempotent. */
export async function renderPlotBlocks(root: ParentNode): Promise<void> {
  const pending = Array.from(
    root.querySelectorAll<HTMLElement>("div.plot:not([data-rendered])"),
  );
  if (pending.length === 0) return;
  // function-plot is loaded lazily per 2D node below; a surface-only page
  // must not pay the ~150 KB function-plot cost, and a 2D-only page must
  // not pay the plotly.js-gl3d cost.
  for (const node of pending) {
    // The dynamic import in either branch can straddle a streaming chunk
    // swap that detached this node (same guard as mermaid.ts): stamping
    // a detached node would at best waste a render and at worst resurrect
    // it in the wrong transcript.
    if (!node.isConnected) continue;
    node.setAttribute("data-rendered", "");
    // DOMPurify keeps plot JSON's data-src (no `-->` mXSS trigger), but the
    // textContent fallback mirrors mermaid.ts so a stripped node still
    // renders from its visible source.
    const src = node.getAttribute("data-src") ?? node.textContent ?? "";
    // Peek-parse: route surface payloads to plot3d.ts, leave anything that
    // lacks a `type` discriminator on the 2D path (function-plot options
    // have no `type` field). Unknown discriminators fall back to the
    // textContent fallback so an editor typo can't crash the render.
    let peek: unknown = null;
    let parsed = false;
    try {
      peek = JSON.parse(src);
      parsed = true;
    } catch {
      peek = null;
    }
    // Object-only gate (third klad adoption, see
    // docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md):
    // plot JSON that parses to null, an array, or a scalar is a payload
    // error, the same path as invalid JSON, never a silent empty chart.
    if (parsed && (peek === null || typeof peek !== "object" || Array.isArray(peek))) {
      node.classList.add("plot-error");
      node.textContent = src;
      continue;
    }
    if (peek !== null && typeof peek === "object") {
      const t = (peek as Record<string, unknown>).type;
      if (t === "surface" || t === "line" || t === "vector") {
        if (t === "surface") await mountSurface(node, src);
        else if (t === "line") await mountLine(node, src);
        else await mountVector(node, src);
        continue;
      }
      if (t !== undefined && t !== null) {
        node.classList.add("plot-error");
        node.textContent = src;
        continue;
      }
    }
    try {
      const fnPlot = await loadFunctionPlot();
      await renderOne(node, fnPlot, src);
    } catch {
      // Bad JSON (or render / import failure): show the source, keep the fence.
      node.classList.add("plot-error");
      node.textContent = src;
    }
  }
}

let flushTimer: ReturnType<typeof setTimeout> | undefined;

function schedulePlots(node: HTMLElement): void {
  if (!node.isConnected) return;
  if (node.querySelector("div.plot:not([data-rendered])") === null) return;
  // Trailing-edge debounce: reset the timer on every mutation so renders
  // fire after a 250 ms quiet gap (same scheme as watchMermaid — streaming
  // chat swaps innerHTML per chunk; firing mid-stream would wipe the
  // freshly mounted SVG when the next chunk lands).
  if (flushTimer !== undefined) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    void renderPlotBlocks(node);
  }, 250);
}

/**
 * Action-shaped watcher: mount plots now and whenever the subtree mutates.
 * One observer on the app frame covers every render site (chat transcripts,
 * artifact docs, panels, the live editor), like watchMermaid.
 */
export function watchPlots(node: HTMLElement): { destroy(): void } {
  const obs = new MutationObserver(() => schedulePlots(node));
  obs.observe(node, { childList: true, subtree: true });
  schedulePlots(node);
  return {
    destroy: () => {
      obs.disconnect();
      if (flushTimer !== undefined) {
        clearTimeout(flushTimer);
        flushTimer = undefined;
      }
    },
  };
}
