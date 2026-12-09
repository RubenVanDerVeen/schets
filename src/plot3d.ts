// 3D surface / line / vector plot host, sibling of plot.ts. Both markdown
// pipelines emit the same opaque shell for ```plot fences; payloads carrying
// a `type` discriminator ("surface" | "line" | "vector") route here instead
// of function-plot. The fn expression is compiled with the same safe-subset
// grammar as the 2D viewer (./grammar) and backend/pdf_render.py — one
// grammar, both sides: whitelisted funcs/consts, implicit multiplication, ^
// as power. plotly.js-gl3d is a lazy dynamic import, loaded on the first 3D
// plot, never at boot. data-src is never rewritten: the editor serializer
// reads data-src only, so the mounted canvas can never leak into markdown.

import { CURVE_COLORS, compileSurfaceFn, rewriteExprToMath } from "./grammar.js";

// Name-compat re-exports: the curve palette and the safe-subset compiler
// used to live here. They now live in the shared grammar (one grammar, one
// palette); these re-exports keep the old import path working.
export { CURVE_COLORS, compileSurfaceFn, rewriteExprToMath };

export type SurfaceOptions = { fn: string; x: [number, number]; y: [number, number]; samples: number };

export type LineCurve = {
  pts: Array<[number, number, number] | null>;
  color?: string;
  label: string;
};
export type LineOptions = { curves: LineCurve[] };

export type VectorOptions = {
  arrows: Array<{ tail: [number, number, number]; dir: [number, number, number] }>;
  color: string;
};

type PlotlyModule = {
  react: (target: HTMLElement, data: unknown[], layout?: Record<string, unknown>, config?: Record<string, unknown>) => Promise<unknown>;
  purge: (target: HTMLElement) => void;
};

export function parseSurfaceOptions(src: string): SurfaceOptions | null {
  let o: unknown;
  try {
    o = JSON.parse(src);
  } catch {
    return null;
  }
  if (typeof o !== "object" || o === null) return null;
  const p = o as Record<string, unknown>;
  if (p.type !== "surface" || typeof p.fn !== "string") return null;
  const dom = (v: unknown): v is [number, number] =>
    Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) && v[0] < v[1];
  if (!dom(p.x) || !dom(p.y)) return null;
  let samples = 48;
  if (typeof p.samples === "number" && Number.isFinite(p.samples)) samples = Math.max(16, Math.min(128, Math.round(p.samples)));
  return { fn: p.fn, x: p.x, y: p.y, samples };
}

export function sampleGrid(opts: SurfaceOptions, f: (x: number, y: number) => number): { xs: number[]; ys: number[]; z: number[][] } {
  const n = opts.samples;
  const xs = Array.from({ length: n }, (_, i) => opts.x[0] + ((opts.x[1] - opts.x[0]) * i) / (n - 1));
  const ys = Array.from({ length: n }, (_, j) => opts.y[0] + ((opts.y[1] - opts.y[0]) * j) / (n - 1));
  const z = ys.map((y) =>
    xs.map((x) => {
      let v: number;
      try {
        v = f(x, y);
      } catch {
        return NaN;
      }
      return Number.isFinite(v) && Math.abs(v) <= 1e6 ? v : NaN; // gap, mirrors the PDF pen-up rule
    }),
  );
  return { xs, ys, z };
}

function finite3(p: unknown): [number, number, number] | null {
  if (
    Array.isArray(p) &&
    p.length === 3 &&
    p.every((n) => typeof n === "number" && Number.isFinite(n))
  )
    return [p[0] as number, p[1] as number, p[2] as number];
  return null;
}

export function parseLineOptions(src: string): LineOptions | null {
  let p: unknown;
  try {
    p = JSON.parse(src);
  } catch {
    return null;
  }
  if (!p || typeof p !== "object" || (p as Record<string, unknown>).type !== "line") return null;
  const curvesRaw = (p as Record<string, unknown>).curves;
  if (!Array.isArray(curvesRaw) || curvesRaw.length === 0) return null;
  const curves: LineCurve[] = [];
  for (const c of curvesRaw) {
    if (!c || typeof c !== "object") continue;
    const obj = c as Record<string, unknown>;
    if (Array.isArray(obj.points)) {
      const pts: LineCurve["pts"] = [];
      let ok = true;
      for (const q of obj.points) {
        const v = finite3(q);
        if (!v) {
          ok = false;
          break;
        }
        pts.push(v);
      }
      if (!ok || pts.length === 0) continue;
      curves.push({
        pts,
        color: typeof obj.color === "string" ? obj.color : undefined,
        label: typeof obj.label === "string" && obj.label ? obj.label : "points",
      });
      continue;
    }
    const dom = obj.t ?? [0, Math.PI * 2];
    const tOk =
      Array.isArray(dom) &&
      dom.length === 2 &&
      dom.every((n: unknown) => typeof n === "number" && Number.isFinite(n)) &&
      (dom as [number, number])[0] < (dom as [number, number])[1];
    const fns = obj.fn;
    if (
      !tOk ||
      !Array.isArray(fns) ||
      fns.length !== 3 ||
      !fns.every((f: unknown) => typeof f === "string")
    ) {
      continue;
    }
    let n = 200;
    if (typeof obj.samples === "number" && Number.isFinite(obj.samples)) {
      n = Math.max(16, Math.min(500, Math.round(obj.samples)));
    }
    const fxyz = [
      compileSurfaceFn(fns[0] as string, ["t"]),
      compileSurfaceFn(fns[1] as string, ["t"]),
      compileSurfaceFn(fns[2] as string, ["t"]),
    ];
    if (fxyz.some((g) => g === null)) continue;
    const pts: LineCurve["pts"] = [];
    for (let i = 0; i < n; i++) {
      const t = (dom as [number, number])[0] + ((dom as [number, number])[1] - (dom as [number, number])[0]) * i / (n - 1);
      let v: [number, number, number] | null = null;
      try {
        const a = fxyz[0]!(t, 0);
        const b = fxyz[1]!(t, 0);
        const c2 = fxyz[2]!(t, 0);
        if ([a, b, c2].every((q) => Number.isFinite(q) && Math.abs(q) <= 1e6)) v = [a, b, c2];
      } catch {
        /* gap */
      }
      pts.push(v);
    }
    if (!pts.some((q) => q !== null)) continue;
    curves.push({
      pts,
      color: typeof obj.color === "string" ? obj.color : undefined,
      label: typeof obj.label === "string" && obj.label ? obj.label : (fns as string[]).join(", "),
    });
  }
  return curves.length > 0 ? { curves } : null;
}

export function parseVectorOptions(src: string): VectorOptions | null {
  let p: unknown;
  try {
    p = JSON.parse(src);
  } catch {
    return null;
  }
  if (!p || typeof p !== "object" || (p as Record<string, unknown>).type !== "vector") return null;
  const vectorsRaw = (p as Record<string, unknown>).vectors;
  if (!Array.isArray(vectorsRaw) || vectorsRaw.length === 0) return null;
  const arrows: VectorOptions["arrows"] = [];
  for (const v of vectorsRaw) {
    if (
      Array.isArray(v) &&
      v.length === 6 &&
      v.every((n) => typeof n === "number" && Number.isFinite(n))
    ) {
      arrows.push({
        tail: [v[0] as number, v[1] as number, v[2] as number],
        dir: [v[3] as number, v[4] as number, v[5] as number],
      });
    }
  }
  if (arrows.length === 0) return null;
  return {
    arrows,
    color: typeof (p as Record<string, unknown>).color === "string"
      ? ((p as Record<string, unknown>).color as string)
      : "#1f77b4",
  };
}

// ponytail: plotly.js-gl3d-dist-min ships no type declarations and must stay
// a lazy dynamic import. The `as string` assertion keeps TypeScript from
// resolving the specifier (no @types package needed); the emitted JS keeps
// the literal import, so bundlers still see a static specifier.
let plotlyPromise: Promise<PlotlyModule> | null = null;
function loadPlotly(): Promise<PlotlyModule> {
  plotlyPromise ??= import("plotly.js-gl3d-dist-min" as string).then((m) => {
    const mod = (m as { default?: unknown }).default ?? m; // CJS interop unwrap, same as fnPlot
    return mod as unknown as PlotlyModule;
  });
  return plotlyPromise;
}

export async function mountSurface(node: HTMLElement, src: string): Promise<void> {
  const opts = parseSurfaceOptions(src);
  const f = opts && compileSurfaceFn(opts.fn);
  if (!opts || !f) {
    node.classList.add("plot-error");
    node.textContent = src;
    return;
  }
  await mount3d(
    node,
    src,
    [{ label: opts.fn }], // surface chip: plain text, no dot — keeps the legacy look
    () => {
      const { xs, ys, z } = sampleGrid(opts, f); // ponytail: dedupe — was called 3x per mount before
      return [
        {
          type: "surface",
          x: xs,
          y: ys,
          z,
          colorscale: "Viridis",
          showscale: false,
        },
      ];
    },
    () => mountSurface(node, src),
    false, // surface chip stays as a bare <span> — no legend wrapper, matches legacy chrome
  );
}

export async function mountLine(node: HTMLElement, src: string): Promise<void> {
  const opts = parseLineOptions(src);
  if (!opts) {
    node.classList.add("plot-error");
    node.textContent = src;
    return;
  }
  await mount3d(
    node,
    src,
    opts.curves.map((c, i) => ({
      color: c.color ?? CURVE_COLORS[i % CURVE_COLORS.length],
      label: c.label,
    })),
    () =>
      opts.curves.flatMap((c, i) => {
        const color = c.color ?? CURVE_COLORS[i % CURVE_COLORS.length];
        // Split on null gaps — pen-up mirrors the PDF branch: a null closes the
        // current segment and the next non-null starts a fresh one.
        const segs: Array<Array<[number, number, number]>> = [];
        let cur: Array<[number, number, number]> = [];
        for (const p of c.pts) {
          if (p) cur.push(p);
          else if (cur.length > 0) {
            segs.push(cur);
            cur = [];
          }
        }
        if (cur.length > 0) segs.push(cur);
        return segs.map((s) => ({
          type: "scatter3d",
          mode: "lines",
          x: s.map((p) => p[0]),
          y: s.map((p) => p[1]),
          z: s.map((p) => p[2]),
          line: { color },
        }));
      }),
    () => mountLine(node, src),
  );
}

export async function mountVector(node: HTMLElement, src: string): Promise<void> {
  const opts = parseVectorOptions(src);
  if (!opts) {
    node.classList.add("plot-error");
    node.textContent = src;
    return;
  }
  const maxNorm = Math.max(...opts.arrows.map((a) => Math.hypot(...a.dir)), 1e-9);
  await mount3d(
    node,
    src,
    [], // no chips: vectors have no legend
    () => [
      {
        type: "cone",
        x: opts.arrows.map((a) => a.tail[0]),
        y: opts.arrows.map((a) => a.tail[1]),
        z: opts.arrows.map((a) => a.tail[2]),
        u: opts.arrows.map((a) => a.dir[0]),
        v: opts.arrows.map((a) => a.dir[1]),
        w: opts.arrows.map((a) => a.dir[2]),
        anchor: "tail",
        sizemode: "absolute",
        sizeref: 0.3 * maxNorm,
        colorscale: [
          [0, opts.color],
          [1, opts.color],
        ],
        showscale: false,
      },
    ],
    () => mountVector(node, src),
  );
}

// Shared chrome + plotly.react driver for all three 3D mounts. Purges any
// previous plot-target, rebuilds the wrap/legend/target/reset button, then
// hands the caller-built traces to plotly.react. `node.isConnected` guard
// stays exactly where mountSurface used to put it: right after the lazy
// import resolves, so a streaming chunk swap that detached the node during
// the await can't resurrect it under a stale trace.
// `legend` (default true) toggles chip layout: when true (line/vector) the
// chips go under a `<div class="plot-legend">` wrapper with the color dot +
// label span; when false (surface) the chips render as bare
// `<span class="plot-chip">label</span>` elements directly under `plot-wrap`
// to keep the legacy plain-text caption look.
async function mount3d(
  node: HTMLElement,
  src: string,
  chips: Array<{ color?: string; label: string }>,
  buildTraces: () => unknown[],
  remount: () => Promise<void>,
  legend = true,
): Promise<void> {
  const Plotly = await loadPlotly();
  if (!node.isConnected) return;
  // Close over the original src (never re-read node.textContent after mount:
  // it is chart chrome now).
  const old = node.querySelector("div.plot-target");
  if (old instanceof HTMLElement) {
    try {
      Plotly.purge(old);
    } catch {
      /* best effort */
    }
  }
  node.textContent = "";
  const wrap = document.createElement("div");
  wrap.className = "plot-wrap";
  if (chips.length > 0) {
    if (legend) {
      const legendEl = document.createElement("div");
      legendEl.className = "plot-legend";
      for (const c of chips) {
        const chip = document.createElement("span");
        chip.className = "plot-chip";
        chip.title = c.label;
        if (c.color) {
          const dot = document.createElement("span");
          dot.className = "plot-chip-dot";
          dot.style.backgroundColor = c.color;
          chip.appendChild(dot);
        }
        const label = document.createElement("span");
        label.className = "plot-chip-label";
        label.textContent = c.label;
        chip.appendChild(label);
        legendEl.appendChild(chip);
      }
      // Chevron toggle: collapses the chips so a long legend stops covering
      // the plot. The container keeps pointer-events: none (camera drag stays
      // unblocked); the button re-enables them for itself.
      const legendToggle = document.createElement("button");
      legendToggle.className = "plot-legend-toggle";
      legendToggle.type = "button";
      legendToggle.setAttribute("aria-expanded", "true");
      legendToggle.setAttribute("aria-label", "Toggle legend");
      legendToggle.textContent = "▾";
      legendToggle.addEventListener("click", (ev) => {
        ev.stopPropagation(); // don't hand the click to pan/zoom handlers
        const collapsed = legendEl.classList.toggle("collapsed");
        legendToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        legendToggle.textContent = collapsed ? "▸" : "▾";
      });
      legendEl.appendChild(legendToggle);
      wrap.appendChild(legendEl);
    } else {
      for (const c of chips) {
        const chip = document.createElement("span");
        chip.className = "plot-chip";
        chip.title = c.label;
        chip.textContent = c.label;
        wrap.appendChild(chip);
      }
    }
  }
  const target = document.createElement("div");
  target.className = "plot-target";
  const reset = document.createElement("button");
  reset.className = "plot-reset";
  reset.type = "button";
  reset.setAttribute("aria-label", "Reset view");
  reset.textContent = "Reset view";
  reset.addEventListener("click", () => {
    void remount();
  });
  wrap.append(target, reset);
  node.append(wrap);
  void Plotly.react(
    target,
    buildTraces(),
    {
      margin: { l: 0, r: 0, t: 0, b: 0 },
      width: node.clientWidth || 550,
      height: 280,
      paper_bgcolor: "rgba(0,0,0,0)",
      showlegend: false,
    },
    { displayModeBar: false, responsive: true }, // camera drag/wheel stay native
  );
}
