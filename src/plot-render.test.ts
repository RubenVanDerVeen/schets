// Regression guard for the 2D "solid colour blob" (2026-10-22). These use
// the REAL function-plot — the mocked suite in plot.test.ts cannot see a
// rendering bug. Root cause: function-plot's default graphType is
// `interval`, whose sampler evaluates fn with an interval scope and expects
// an interval back; a numeric closure degenerates into one full-height bar
// per sample, which paints the whole plot area in the curve colour.
import { describe, expect, it } from "vitest";
import { renderPlotBlocks } from "./plot.js";

// The fence that reproduced the blob: two curves (one with `pi`) plus a
// points polyline.
const USER_FENCE = JSON.stringify({
  data: [
    { fn: "exp(pi*0.5*x)" },
    { fn: "0.6/(1+exp(-80*x))" },
    { fnType: "points", graphType: "polyline", points: [[-0.02, 0], [0.02, 1.2]] },
  ],
});

function segmentGeometry(d: string): Array<{ y: number; h: number }> {
  // function-plot's interval boxes: "M <x> <y> v <height>" per sample.
  return Array.from(d.matchAll(/M\s*([\d.e+-]+)\s+([\d.e+-]+)\s+v\s+([\d.e+-]+)/g)).map((m) => ({
    y: parseFloat(m[2]),
    h: parseFloat(m[3]),
  }));
}

describe("renderPlotBlocks with the real function-plot", () => {
  it("draws the curves instead of a solid colour blob", async () => {
    const node = document.createElement("div");
    node.className = "plot";
    node.setAttribute("data-src", USER_FENCE);
    document.body.appendChild(node);
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(false);

    const svg = node.querySelector("svg");
    expect(svg).not.toBeNull();
    const curve = Array.from(svg!.querySelectorAll("path.line")).find((p) =>
      (p.getAttribute("class") ?? "").includes("line-0"),
    );
    expect(curve).toBeDefined();
    const segs = segmentGeometry(curve!.getAttribute("d") ?? "");
    expect(segs.length).toBeGreaterThan(10);
    // The blob: every sample is a full-height bar starting at y=0, so all
    // segments share one y and one height. A drawn curve varies.
    expect(new Set(segs.map((s) => s.y)).size).toBeGreaterThan(1);
    // …and no bar spans the plot area (the svg is 280 tall, plot area 240).
    expect(Math.max(...segs.map((s) => s.h))).toBeLessThan(140);
  });
});
