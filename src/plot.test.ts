// Stand-in for the real function-plot bundle: the module mock records the
// options object plot.ts passes through (mirrors mermaid.test.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";

const fnPlotMock = vi.hoisted(() => vi.fn());
// function-plot@1.x is CJS (module.exports = fn) transpiled to ESM, so
// rollup interop yields a module object { __esModule: true, default: fn }.
// Through jsdom, that's what `import("function-plot")` returns. Either
// the bundler unwraps it once (we get fn, mock === { default: fnPlotMock })
// or twice ({ default: { default: fnPlotMock } }). Plot host must handle
// both — pure { default: fnPlotMock } works on every bundler and breaks
// rollup, which mirrors the real bug.
vi.mock("function-plot", () => ({ default: { __esModule: true, default: fnPlotMock } }));

import { renderPlotBlocks } from "./plot.js";
// CURVE_COLORS lives in the shared grammar (one palette for every host).
import { CURVE_COLORS } from "./grammar.js";

const PLOT_SRC = '{"data":[{"fn":"x^2"}]}';
const TWO_CURVE_SRC = '{"data":[{"fn":"x^2"},{"fn":"sin(x)"}]}';
// Points-only scatter: no .fn strings → legend must be suppressed.
const SCATTER_SRC = '{"data":[{"fnType":"points","points":[[0,0],[1,1]]}]}';

function plotDiv(doc: Document, attrs: Record<string, string>): HTMLElement {
  const el = doc.createElement("div");
  el.className = "plot";
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  doc.body.appendChild(el);
  return el;
}

describe("renderPlotBlocks", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    fnPlotMock.mockReset();
  });

  it("renders pending div.plot nodes: parsed JSON + child target, stamps data-rendered", async () => {
    const node = plotDiv(document, { "data-src": PLOT_SRC });
    await renderPlotBlocks(document);
    expect(node.hasAttribute("data-rendered")).toBe(true);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    const opts = fnPlotMock.mock.calls[0][0] as Record<string, unknown>;
    // CURVE_COLORS[0] is injected into the parsed copy before fnPlot is
    // called (legend must echo the curve color) — the node's `data-src`
    // attribute is untouched, so the editor round-trip stays safe.
    // `fn` reaches fnPlot as plain math (the safe-subset rewrite), never a
    // closure: function-plot's default `interval` sampler evaluates fn with
    // an interval scope and expects an interval back — a numeric closure
    // degenerates into one full-height bar per sample (a solid colour blob).
    const data = opts.data as Array<{ fn: unknown; color: string }>;
    expect(data.length).toBe(1);
    expect(data[0].color).toBe(CURVE_COLORS[0]);
    expect(data[0].fn).toBe("x^2");
    expect(opts.target).toBeInstanceOf(HTMLElement);
    // The target is now `div.plot-target` mounted inside `div.plot-wrap`, so
    // its immediate parent is the wrap (not `div.plot` itself). Reset-button
    // (Task 3) and legend (Task 1) are siblings of the target under the wrap.
    expect((opts.target as HTMLElement).parentElement).toBe(node.firstElementChild);
    expect(opts.width).toBe(550); // jsdom clientWidth is 0 → default kicks in
    expect(opts.height).toBe(280);
  });

  it("falls back to textContent when data-src was stripped", async () => {
    const node = plotDiv(document, {});
    node.textContent = PLOT_SRC;
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    // Same CURVE_COLORS[0] injection as the main path — see comment above.
    const data = (fnPlotMock.mock.calls[0][0] as Record<string, unknown>).data as Array<{
      fn: unknown;
      color: string;
    }>;
    expect(data.length).toBe(1);
    expect(data[0].color).toBe(CURVE_COLORS[0]);
    expect(data[0].fn).toBe("x^2");
  });

  it("is idempotent: rendered nodes are not re-rendered", async () => {
    plotDiv(document, { "data-src": PLOT_SRC, "data-rendered": "" });
    await renderPlotBlocks(document);
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("bad JSON: plot-error class + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "{not json" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("{not json");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (array): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "[1,2]" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("[1,2]");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (JSON string): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": '"x"' });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe('"x"');
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (number): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "5" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("5");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (boolean): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "true" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("true");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("null payload: plot-error + source visible (pins the previously-accidental path as contract)", async () => {
    const node = plotDiv(document, { "data-src": "null" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("null");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("empty object plot JSON still mounts (objects are never a payload error)", async () => {
    const node = plotDiv(document, { "data-src": "{}" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(false);
    expect(node.hasAttribute("data-rendered")).toBe(true);
    expect(fnPlotMock).toHaveBeenCalled();
  });

  it("detached nodes (streaming swap) are skipped", async () => {
    const node = plotDiv(document, { "data-src": PLOT_SRC });
    node.remove();
    await renderPlotBlocks(document);
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("no pending nodes: nothing happens (no function-plot load)", async () => {
    await renderPlotBlocks(document);
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("two-curve fence: legend chip per fn, dot uses CURVE_COLORS[i], data[i].color matches", async () => {
    const node = plotDiv(document, { "data-src": TWO_CURVE_SRC });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    const opts = fnPlotMock.mock.calls[0][0] as Record<string, unknown>;
    // Color is injected into the parsed copy passed to fnPlot; data-src on
    // the node stays the original JSON (the editor serializer only reads
    // data-src, so the legend/chips inside the wrap never leak out).
    expect((opts.data as Array<Record<string, unknown>>)[0].color).toBe(CURVE_COLORS[0]);
    expect((opts.data as Array<Record<string, unknown>>)[1].color).toBe(CURVE_COLORS[1]);
    const legend = node.querySelector("div.plot-legend");
    expect(legend).not.toBeNull();
    // Count chips, not children — the legend also carries the chevron toggle
    // button (its own child), so `children` is no longer the chip count.
    const chips = legend!.querySelectorAll("span.plot-chip");
    expect(chips).toHaveLength(2);
    // Chip label is now KaTeX HTML; the raw fn is preserved on `title` for
    // hover-tooltip, and the rendered label contains `.katex`. textContent
    // assertion would fail for `x^2` (KaTeX splits it into separate spans,
    // so textContent is "x2" — no caret).
    expect(chips[0].getAttribute("title")).toBe("x^2");
    expect(chips[1].getAttribute("title")).toBe("sin(x)");
    expect(chips[0].querySelector(".katex")).not.toBeNull();
    expect(chips[1].querySelector(".katex")).not.toBeNull();
    const dot0 = chips[0].querySelector("span") as HTMLElement;
    const dot1 = chips[1].querySelector("span") as HTMLElement;
    expect(dot0.style.backgroundColor).toBe("rgb(31, 119, 180)"); // #1f77b4
    expect(dot1.style.backgroundColor).toBe("rgb(255, 127, 14)"); // #ff7f0e
  });

  it("legend chevron collapses and re-expands chips", async () => {
    const node = plotDiv(document, { "data-src": TWO_CURVE_SRC });
    await renderPlotBlocks(document);
    const legend = node.querySelector("div.plot-legend")!;
    expect(legend).not.toBeNull();
    expect(legend.querySelectorAll("span.plot-chip")).toHaveLength(2);
    const toggle = legend.querySelector("button.plot-legend-toggle") as HTMLButtonElement;
    expect(toggle).not.toBeNull();
    expect(toggle.type).toBe("button");
    expect(toggle.getAttribute("aria-label")).toBe("Toggle legend");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toggle.click();
    expect(legend.classList.contains("collapsed")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.click();
    expect(legend.classList.contains("collapsed")).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("collapse state survives the reset-view re-render (legend persists)", async () => {
    const node = plotDiv(document, { "data-src": TWO_CURVE_SRC });
    await renderPlotBlocks(document);
    const legend = node.querySelector("div.plot-legend")!;
    (legend.querySelector("button.plot-legend-toggle") as HTMLButtonElement).click();
    expect(legend.classList.contains("collapsed")).toBe(true);
    // Reset re-renders the chart into a fresh target; the legend (and its
    // collapse state) is a sibling that survives.
    (node.querySelector("button.plot-reset") as HTMLButtonElement).click();
    const legendAfter = node.querySelector("div.plot-legend")!;
    expect(legendAfter).not.toBeNull();
    expect(legendAfter.classList.contains("collapsed")).toBe(true);
    expect(legendAfter.querySelector("button.plot-legend-toggle")).not.toBeNull();
  });

  it("fence with no .fn: legend is omitted entirely", async () => {
    const node = plotDiv(document, { "data-src": SCATTER_SRC });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    expect(node.querySelector("div.plot-legend")).toBeNull();
  });

  it("fence without grid in JSON: fnPlot called with grid: true (default on)", async () => {
    plotDiv(document, { "data-src": '{"data":[{"fn":"x^2"}]}' });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    expect((fnPlotMock.mock.calls[0][0] as Record<string, unknown>).grid).toBe(true);
  });

  it("fence with explicit grid: false: user's opt propagates through", async () => {
    plotDiv(document, { "data-src": '{"data":[{"fn":"x^2"}],"grid":false}' });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    expect((fnPlotMock.mock.calls[0][0] as Record<string, unknown>).grid).toBe(false);
  });

  it("reset view button: click re-mounts the chart into a fresh target with the original opts", async () => {
    // Single-curve fence with no xDomain/yDomain — both calls land on the
    // same undefined primitives, so toBe works on those fields.
    const node = plotDiv(document, { "data-src": PLOT_SRC });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    const firstOpts = fnPlotMock.mock.calls[0][0] as Record<string, unknown>;
    const firstTarget = firstOpts.target as HTMLElement;

    // Styling is inline per the plan (style block is off-limits this task).
    const resetBtn = node.querySelector("button.plot-reset") as HTMLButtonElement;
    expect(resetBtn).not.toBeNull();
    expect(resetBtn.getAttribute("aria-label")).toBe("Reset view");
    expect(resetBtn.textContent).toBe("Reset view");
    expect(resetBtn.type).toBe("button");

    // Click is synchronous (handler is plain sync: parses, replaces target,
    // calls fnPlot), so the second call lands before the next assertion.
    resetBtn.click();

    expect(fnPlotMock).toHaveBeenCalledTimes(2);
    const secondOpts = fnPlotMock.mock.calls[1][0] as Record<string, unknown>;
    const secondTarget = secondOpts.target as HTMLElement;
    expect(secondTarget).toBeInstanceOf(HTMLElement);
    expect(secondTarget).not.toBe(firstTarget);

    // Re-parse is from the same data-src, so xDomain/yDomain/grid/data
    // values are equal to the first call. data is a deep-equal array
    // (different references after a re-parse + remap, same contents).
    expect(secondOpts.xDomain).toBe(firstOpts.xDomain);
    expect(secondOpts.yDomain).toBe(firstOpts.yDomain);
    // Same data-src → same shape/colors. `fn` is rewritten on every render
    // (fresh plain-math string), so compare the value, not a reference.
    const firstData = firstOpts.data as Array<{ fn: unknown; color: string }>;
    const secondData = secondOpts.data as Array<{ fn: unknown; color: string }>;
    expect(secondData.length).toBe(firstData.length);
    expect(secondData[0].color).toBe(firstData[0].color);
    expect(secondData[0].fn).toBe("x^2");
    expect(secondOpts.grid).toBe(firstOpts.grid);

    // Reset REPLACES the target — only one target in the wrap, not two
    // stacked. Legend + button survive as siblings of the new target.
    expect(node.querySelectorAll("div.plot-target")).toHaveLength(1);
    expect(node.querySelectorAll("div.plot-legend")).toHaveLength(1);
    expect(node.querySelectorAll("button.plot-reset")).toHaveLength(1);
  });

  it("reset button on textContent-fallback node: closed-over src re-parses on click", async () => {
    // No data-src — renderPlotBlocks must fall back to textContent on the
    // first render. After that, renderIntoWrap wipes textContent and the
    // node's visible content is the chart chrome (button label + legend
    // chips). The click handler must use the closure's original `src`, not
    // re-read the node — otherwise JSON.parse sees chrome text and throws
    // outside the renderPlotBlocks try/catch.
    const node = plotDiv(document, {});
    node.textContent = PLOT_SRC;
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    const firstData = (fnPlotMock.mock.calls[0][0] as Record<string, unknown>).data as Array<{
      fn: unknown;
      color: string;
    }>;
    expect(firstData.length).toBe(1);
    expect(firstData[0].color).toBe(CURVE_COLORS[0]);
    expect(firstData[0].fn).toBe("x^2");

    const resetBtn = node.querySelector("button.plot-reset") as HTMLButtonElement;
    expect(resetBtn).not.toBeNull();

    // Click — must not throw (would happen if JSON.parse got chart chrome).
    resetBtn.click();

    expect(fnPlotMock).toHaveBeenCalledTimes(2);
    // Fresh rewrite per render → compare the value, not identity.
    const secondData = (fnPlotMock.mock.calls[1][0] as Record<string, unknown>).data as Array<{
      fn: unknown;
      color: string;
    }>;
    expect(secondData.length).toBe(firstData.length);
    expect(secondData[0].color).toBe(firstData[0].color);
    expect(secondData[0].fn).toBe("x^2");
  });

  it("legend chip for sqrt(x) renders KaTeX markup and keeps the raw fn in title", async () => {
    const node = plotDiv(document, { "data-src": '{"data":[{"fn":"sqrt(x)"}]}' });
    await renderPlotBlocks(document);
    const chip = node.querySelector("span.plot-chip") as HTMLElement;
    expect(chip).not.toBeNull();
    // Raw fn preserved on the tooltip — users always see the source.
    expect(chip.getAttribute("title")).toBe("sqrt(x)");
    // Label carries KaTeX HTML (`.katex` wrapper around the rendered math).
    const label = chip.querySelector("span.plot-chip-label") as HTMLElement;
    expect(label).not.toBeNull();
    expect(label.querySelector(".katex")).not.toBeNull();
    // fnToLatex → \sqrt{x} → KaTeX emits an msqrt element.
    expect(label.innerHTML).toContain("msqrt");
  });

  it("legend chip label parses in KaTeX (no red error markup for `*` products)", async () => {
    // `0.5*x` used to become `0.5\cdotx` — one unknown control sequence, so
    // KaTeX rendered that label in error colour. It must parse clean.
    const node = plotDiv(document, {
      "data-src": '{"data":[{"fn":"0.6/(1+exp(-80*x))"}]}',
    });
    await renderPlotBlocks(document);
    const label = node.querySelector("span.plot-chip-label") as HTMLElement;
    expect(label).not.toBeNull();
    expect(label.querySelector(".katex")).not.toBeNull();
    // KaTeX marks an unknown control sequence with the error colour
    // (`mathcolor="#cc0000"`) and prints the source literally — that was the
    // red `\cdotx` in the chip label.
    expect(label.innerHTML).not.toContain("mathcolor");
    // The multiplication sign is rendered, not the raw source.
    expect(label.textContent).toContain("⋅");
  });

  it("katex throws → chip label falls back to raw fn text (chip still visible)", async () => {
    // Force katex.renderToString to throw so renderChipLabel takes the
    // try/catch fallback. vi.resetModules ensures the failing mock wins the
    // import resolution inside plot.ts.
    const katexMock = await import("katex");
    const spy = vi.spyOn(katexMock.default, "renderToString").mockImplementation(() => {
      throw new Error("forced");
    });
    try {
      const node = plotDiv(document, { "data-src": '{"data":[{"fn":"sqrt(x)"}]}' });
      await renderPlotBlocks(document);
      const chip = node.querySelector("span.plot-chip") as HTMLElement;
      expect(chip).not.toBeNull();
      const label = chip.querySelector("span.plot-chip-label") as HTMLElement;
      // Fallback path: plain text, no .katex markup.
      expect(label.querySelector(".katex")).toBeNull();
      expect(label.textContent).toBe("sqrt(x)");
      // Title is set regardless of the katex path.
      expect(chip.getAttribute("title")).toBe("sqrt(x)");
    } finally {
      spy.mockRestore();
    }
  });

  it("fn with pi is rewritten to plain math (constant becomes a literal)", async () => {
    const node = plotDiv(document, {
      "data-src": '{"data":[{"fn":"0.5 + 2/(1*pi)*sin(1*pi*x)"}]}',
    });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    const opts = fnPlotMock.mock.calls[0][0] as { data: Array<{ fn: unknown }> };
    // function-plot's evaluators know no `pi` symbol — the shared grammar
    // substitutes the numeric literal so the library can parse the fn.
    expect(opts.data[0].fn).toBe(
      "0.5+2/(1*3.14159265358979)*sin(1*3.14159265358979*x)",
    );
    // The fence must render, not die with the plot-error class.
    expect(node.classList.contains("plot-error")).toBe(false);
  });

  it("sign(x) and e^x reach the library as plain math (per-sampler evaluation)", async () => {
    plotDiv(document, { "data-src": '{"data":[{"fn":"sign(x)"}]}' });
    plotDiv(document, { "data-src": '{"data":[{"fn":"e^x"}]}' });
    await renderPlotBlocks(document);
    expect(fnPlotMock).toHaveBeenCalledTimes(2);
    const signOpts = fnPlotMock.mock.calls[0][0] as { data: Array<{ fn: unknown }> };
    // `sign` stays a name: function-plot's polyline sampler evaluates it over
    // Math (works), its default interval sampler has no `sign` (fails there —
    // 2D curves are documented with sin/cos/tan/sqrt/exp/log/abs only).
    expect(signOpts.data[0].fn).toBe("sign(x)");
    const eOpts = fnPlotMock.mock.calls[1][0] as { data: Array<{ fn: unknown }> };
    // `e` has no symbol in the library either → literal.
    expect(eOpts.data[0].fn).toBe("2.718281828459045^x");
  });

  it("implicit multiplication is made explicit (the library has no 2x syntax)", async () => {
    plotDiv(document, { "data-src": '{"data":[{"fn":"2x + 3pi"}]}' });
    await renderPlotBlocks(document);
    const opts = fnPlotMock.mock.calls[0][0] as { data: Array<{ fn: unknown }> };
    expect(opts.data[0].fn).toBe("2*x+3*3.14159265358979");
  });

  it("subset-external fn falls back to the raw string (no regression)", async () => {
    plotDiv(document, { "data-src": '{"data":[{"fn":"nthRoot(x, 3)"}]}' });
    await renderPlotBlocks(document);
    const opts = fnPlotMock.mock.calls[0][0] as { data: Array<{ fn: unknown }> };
    expect(opts.data[0].fn).toBe("nthRoot(x, 3)");
  });

  it("non-linear fnType and interval graphType keep raw strings (sampler safety)", async () => {
    plotDiv(document, {
      "data-src": '{"data":[{"fn":"x","graphType":"interval"},{"fn":"sin(2t)","fnType":"polar"}]}',
    });
    await renderPlotBlocks(document);
    const opts = fnPlotMock.mock.calls[0][0] as { data: Array<{ fn: unknown }> };
    // The interval sampler passes interval objects, polar uses theta scope —
    // neither may receive a numeric closure.
    expect(opts.data[0].fn).toBe("x");
    expect(opts.data[1].fn).toBe("sin(2t)");
  });
});
