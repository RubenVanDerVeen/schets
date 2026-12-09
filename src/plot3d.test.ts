import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  compileSurfaceFn,
  mountLine,
  mountSurface,
  parseLineOptions,
  parseSurfaceOptions,
  parseVectorOptions,
  sampleGrid,
} from "./plot3d.js";
import { renderPlotBlocks } from "./plot.js";

// The plotly mock records the (target, traces, layout, config) call so the
// tests can assert on the trace payload.
type PlotlyTrace = {
  type?: string;
  mode?: string;
  colorscale?: string;
  z?: number[][];
};
type PlotlyCall = [
  target: HTMLElement,
  data: PlotlyTrace[],
  layout?: Record<string, unknown>,
  config?: Record<string, unknown>,
];

const plotlyReact = vi.hoisted(() =>
  vi.fn<(...args: PlotlyCall) => Promise<unknown>>(() => Promise.resolve({})),
);
const plotlyPurge = vi.hoisted(() => vi.fn<(target: HTMLElement) => void>());
vi.mock("plotly.js-gl3d-dist-min", () => ({ default: { react: plotlyReact, purge: plotlyPurge } }));

const fnPlotMock = vi.hoisted(() => vi.fn());
vi.mock("function-plot", () => ({ default: { __esModule: true, default: fnPlotMock } }));

function plotDiv(doc: Document, attrs: Record<string, string>): HTMLElement {
  const el = doc.createElement("div");
  el.className = "plot";
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  doc.body.appendChild(el);
  return el;
}

const SURFACE_SRC = JSON.stringify({ type: "surface", fn: "x^2 + y^2", x: [-1, 1], y: [-1, 1], samples: 16 });

beforeEach(() => {
  document.body.innerHTML = ""; // same reset as plot.test.ts: keeps call counts isolated between tests
  plotlyReact.mockClear();
  plotlyPurge.mockClear();
  fnPlotMock.mockClear();
});

describe("compileSurfaceFn", () => {
  it("compiles the safe subset over x and y", () => {
    expect(compileSurfaceFn("x^2 + y^2")!(2, 3)).toBe(13);
    expect(compileSurfaceFn("2x")!(3, 100)).toBe(6);
    expect(compileSurfaceFn("x y")!(2, 3)).toBe(6); // implicit multiplication
    expect(compileSurfaceFn("sqrt(x^2 + y^2)")!(3, 4)).toBe(5);
    expect(compileSurfaceFn("sin(x) * cos(y)")!(0, 0)).toBeCloseTo(0);
    expect(compileSurfaceFn("pi")!(0, 0)).toBeCloseTo(Math.PI);
  });
  it("rejects unknown tokens and syntax errors", () => {
    expect(compileSurfaceFn("z")).toBeNull();
    expect(compileSurfaceFn("hello")).toBeNull();
    expect(compileSurfaceFn("2 +")).toBeNull();
    expect(compileSurfaceFn("x; import os")).toBeNull();
  });
});

describe("compileSurfaceFn vars", () => {
  it("compiles a single-t expression and still rejects unknown identifiers", () => {
    const f = compileSurfaceFn("t^2 + 2t", ["t"]);
    expect(f).not.toBeNull();
    // The compiled fn takes (t, _) by signature — pass junk for the unused
    // positional, verify only `t` matters.
    expect(f!(3 as unknown as number, 0 as unknown as number)).toBe(15);
    expect(compileSurfaceFn("z", ["t"])).toBeNull();
  });
});

describe("parseLineOptions", () => {
  it("parses a helix, clamps samples 16..500, and skips bad curves", () => {
    const o = parseLineOptions(
      '{"type":"line","curves":[{"fn":["cos(t)","sin(t)","t/4"],"samples":5000},{"fn":["z","t","t"]}]}',
    );
    expect(o).not.toBeNull();
    expect(o!.curves).toHaveLength(1);
    expect(o!.curves[0].pts).toHaveLength(500);
  });
  it("accepts point polylines and returns null when nothing is valid", () => {
    const o = parseLineOptions(
      '{"type":"line","curves":[{"points":[[0,0,0],[1,1,1]]}]}',
    );
    expect(o!.curves[0].pts).toEqual([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    expect(parseLineOptions('{"type":"line","curves":[{"fn":["z","t","t"]}]}')).toBeNull();
    expect(parseLineOptions('{"type":"line"}')).toBeNull();
  });
});

describe("parseVectorOptions", () => {
  it("skips malformed entries, defaults color", () => {
    const o = parseVectorOptions(
      '{"type":"vector","vectors":[[0,0,0,1],[0,0,0,0,1,0]]}',
    );
    expect(o!.arrows).toEqual([{ tail: [0, 0, 0], dir: [0, 1, 0] }]);
    expect(o!.color).toBe("#1f77b4");
    expect(parseVectorOptions('{"type":"vector","vectors":[[0,0,0,1]]}')).toBeNull();
  });
});

describe("parseSurfaceOptions", () => {
  it("accepts a valid surface payload and clamps samples", () => {
    const o = parseSurfaceOptions(SURFACE_SRC)!;
    expect(o.fn).toBe("x^2 + y^2");
    expect(o.samples).toBe(16);
    expect(parseSurfaceOptions(JSON.stringify({ type: "surface", fn: "x", x: [-1, 1], y: [-1, 1], samples: 500 }))!.samples).toBe(128);
    expect(parseSurfaceOptions(JSON.stringify({ type: "surface", fn: "x", x: [-1, 1], y: [-1, 1], samples: 2 }))!.samples).toBe(16);
  });
  it("rejects bad payloads", () => {
    expect(parseSurfaceOptions("not json")).toBeNull();
    expect(parseSurfaceOptions(JSON.stringify({ data: [{ fn: "x^2" }] }))).toBeNull(); // 2D stays 2D
    expect(parseSurfaceOptions(JSON.stringify({ type: "surface", fn: "x" }))).toBeNull(); // missing domains
    expect(parseSurfaceOptions(JSON.stringify({ type: "wireframe", fn: "x" }))).toBeNull();
  });
});

describe("sampleGrid", () => {
  it("builds the z matrix with NaN gaps out-of-band", () => {
    const o = parseSurfaceOptions(SURFACE_SRC)!;
    const { xs, ys, z } = sampleGrid(o, compileSurfaceFn("x^2 + y^2")!);
    expect(xs).toHaveLength(16);
    expect(z).toHaveLength(16);
    expect(z[8][8]).toBeCloseTo(0, 1); // 1-digit precision: center sample lands at x = 1/15 in samples=16 over [-1, 1], not exactly at 0
    expect(z[0][0]).toBeCloseTo(2); // x = -1, y = -1
    const gaps = sampleGrid(
      parseSurfaceOptions(JSON.stringify({ type: "surface", fn: "log(x)", x: [-1, 1], y: [-1, 1], samples: 16 }))!,
      compileSurfaceFn("log(x)")!,
    ); // samples 16 so column 15 is x = +1 (default 48 would put it in the negative half)
    expect(Number.isNaN(gaps.z[8][0])).toBe(true); // x < 0 half is a gap
    expect(Number.isNaN(gaps.z[8][15])).toBe(false);
  });
});

describe("mountSurface", () => {
  it("renders a surface trace with Viridis and viewer chrome", async () => {
    const el = plotDiv(document, { "data-src": SURFACE_SRC });
    await mountSurface(el, SURFACE_SRC);
    expect(plotlyReact).toHaveBeenCalledTimes(1);
    const [target, data, layout] = plotlyReact.mock.calls[0];
    expect(target.className).toBe("plot-target");
    expect(data[0].type).toBe("surface");
    expect(data[0].colorscale).toBe("Viridis");
    expect(data[0].z).toHaveLength(16);
    expect(layout?.height).toBe(280);
    const wrap = el.querySelector("div.plot-wrap")!;
    expect(wrap.querySelector("span.plot-chip")!.textContent).toBe("x^2 + y^2");
    expect(wrap.querySelector("div.plot-legend")).toBeNull(); // surface chip stays bare — no legend wrapper (legacy chrome)
    const reset = wrap.querySelector("button.plot-reset") as HTMLButtonElement;
    expect(reset.getAttribute("aria-label")).toBe("Reset view");
    reset.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(plotlyReact).toHaveBeenCalledTimes(2); // reset re-mounts the default camera
  });

  it("shows the source on invalid payloads", async () => {
    for (const bad of ['{"type":"surface","fn":"x + z","x":[-1,1],"y":[-1,1]}', '{"type":"wireframe","fn":"x"}']) {
      const el = plotDiv(document, { "data-src": bad });
      await mountSurface(el, bad);
      expect(el.classList.contains("plot-error")).toBe(true);
      expect(el.textContent).toBe(bad);
      expect(plotlyReact).not.toHaveBeenCalled();
    }
  });
});

describe("mountLine legend", () => {
  it("3D legend chips collapse via the chevron toggle", async () => {
    const lineSrc = JSON.stringify({
      type: "line",
      curves: [
        { fn: ["cos(t)", "sin(t)", "t/4"], label: "helix" },
        { fn: ["t", "0", "0"], label: "axis" },
      ],
    });
    const el = plotDiv(document, { "data-src": lineSrc });
    await mountLine(el, lineSrc);
    const wrap = el.querySelector("div.plot-wrap")!;
    const legend = wrap.querySelector("div.plot-legend")!;
    expect(legend).not.toBeNull();
    expect(legend.querySelectorAll("span.plot-chip")).toHaveLength(2);
    const toggle = legend.querySelector("button.plot-legend-toggle") as HTMLButtonElement;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toggle.click();
    expect(legend.classList.contains("collapsed")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("renderPlotBlocks routing", () => {
  it("routes surface payloads to plotly and 2D payloads to function-plot", async () => {
    const s3 = plotDiv(document, { "data-src": SURFACE_SRC });
    const s2 = plotDiv(document, { "data-src": JSON.stringify({ data: [{ fn: "x^2" }] }) });
    await renderPlotBlocks(document);
    expect(plotlyReact).toHaveBeenCalledTimes(1);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
    expect(s3.hasAttribute("data-rendered")).toBe(true); // plot.ts stamps data-rendered="" (plot.test.ts pins hasAttribute)
    expect(s2.hasAttribute("data-rendered")).toBe(true);
    await renderPlotBlocks(document); // idempotent under re-observation
    expect(plotlyReact).toHaveBeenCalledTimes(1);
    expect(fnPlotMock).toHaveBeenCalledTimes(1);
  });

  it("routes line/vector payloads to plotly 3d traces", async () => {
    const lineSrc = '{"type":"line","curves":[{"fn":["cos(t)","sin(t)","t/4"]}]}';
    const vectorSrc = '{"type":"vector","vectors":[[0,0,0,1,0,0]]}';
    plotDiv(document, { "data-src": lineSrc });
    plotDiv(document, { "data-src": vectorSrc });
    plotDiv(document, { "data-src": SURFACE_SRC });
    await renderPlotBlocks(document);
    // Existing surface + 2 new = 3 plotly.react calls; 2D stays at zero.
    expect(plotlyReact).toHaveBeenCalledTimes(3);
    expect(fnPlotMock).not.toHaveBeenCalled();
    // Locate the scatter3d call (lines payload) and the cone call (vectors).
    const lineCall = plotlyReact.mock.calls.find(
      ([, data]) => Array.isArray(data) && (data as Array<{ type?: string }>)[0]?.type === "scatter3d",
    );
    expect(lineCall).toBeTruthy();
    expect((lineCall![1] as Array<{ mode?: string }>)[0].mode).toBe("lines");
    const vectorCall = plotlyReact.mock.calls.find(
      ([, data]) => Array.isArray(data) && (data as Array<{ type?: string }>)[0]?.type === "cone",
    );
    expect(vectorCall).toBeTruthy();
  });
});
