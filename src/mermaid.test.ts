import { describe, it, expect, vi, beforeEach } from "vitest";

// Stand-in for the real ~1 MB mermaid bundle: render() echoes the source into
// an svg string; failure mode is tested per-source below.
const renderMock = vi.fn(async (_id: string, src: string) => ({ svg: `<svg>${src}</svg>` }));
vi.mock("mermaid", () => ({ default: { initialize: vi.fn(), render: (...a: unknown[]) => renderMock(...(a as [string, string])) } }));

import { invalidateRenderedMermaid, mermaidThemeFor, renderMermaidBlocks } from "./mermaid.js";

// The vitest environment is jsdom, so the global document is this file's own
// DOM (the port source built a throwaway JSDOM per test; jsdom ships no type
// declarations and the library keeps zero test-only deps). The body is
// emptied per call, which gives the same per-test isolation.
function dom(): { doc: Document; body: HTMLElement } {
  document.body.innerHTML = "";
  return { doc: document, body: document.body };
}

describe("renderMermaidBlocks", () => {
  beforeEach(() => {
    renderMock.mockClear();
    renderMock.mockImplementation(async (_id: string, src: string) => ({ svg: `<svg>${src}</svg>` }));
  });

  it("renders pending div.mermaid nodes and stamps data-rendered", async () => {
    const { body } = dom();
    body.innerHTML = '<div class="mermaid" data-src="graph TD; A-->B">graph TD; A--&gt;B</div>';
    await renderMermaidBlocks(body);
    const node = body.querySelector("div.mermaid") as HTMLElement;
    expect(node.getAttribute("data-rendered")).toBe("");
    expect(node.innerHTML).toContain("<svg>");
    expect(renderMock).toHaveBeenCalledOnce();
  });

  it("falls back to textContent when DOMPurify stripped data-src (`-->` guard)", async () => {
    const { body } = dom();
    body.innerHTML = '<div class="mermaid">graph TD; A--&gt;B</div>';
    await renderMermaidBlocks(body);
    expect(renderMock).toHaveBeenCalledWith(expect.any(String), "graph TD; A-->B");
  });

  it("a render failure shows the source and flags mermaid-error, keeping the fence", async () => {
    renderMock.mockRejectedValue(new Error("bad diagram"));
    const { body } = dom();
    body.innerHTML = '<div class="mermaid" data-src="not a diagram">not a diagram</div>';
    await renderMermaidBlocks(body);
    const node = body.querySelector("div.mermaid") as HTMLElement;
    expect(node.classList.contains("mermaid-error")).toBe(true);
    expect(node.textContent).toBe("not a diagram");
  });

  it("is idempotent: rendered nodes are not re-processed", async () => {
    const { body } = dom();
    body.innerHTML = '<div class="mermaid" data-src="graph TD; A-->B">graph TD; A--&gt;B</div>';
    await renderMermaidBlocks(body);
    await renderMermaidBlocks(body);
    expect(renderMock).toHaveBeenCalledOnce();
  });

  it("no pending nodes: nothing happens (no mermaid load either)", async () => {
    const { body } = dom();
    body.innerHTML = "<p>plain</p>";
    await renderMermaidBlocks(body);
    expect(renderMock).not.toHaveBeenCalled();
  });
});

function mermaidDiv(doc: Document, attrs: Record<string, string>): HTMLElement {
  const el = doc.createElement("div");
  el.className = "mermaid";
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  doc.body.appendChild(el);
  return el;
}

describe("mermaidThemeFor", () => {
  it("maps light to mermaid default and everything else to dark", () => {
    expect(mermaidThemeFor("light")).toBe("default");
    expect(mermaidThemeFor("default")).toBe("dark");
    expect(mermaidThemeFor("dark")).toBe("dark");
    expect(mermaidThemeFor("modern")).toBe("dark");
    expect(mermaidThemeFor(null)).toBe("dark"); // :root is CANIS dark
    expect(mermaidThemeFor(undefined)).toBe("dark");
  });
});

describe("invalidateRenderedMermaid", () => {
  it("clears data-rendered only from rendered blocks that kept their source", () => {
    const { doc } = dom();
    doc.body.innerHTML = "";
    const withSrc = mermaidDiv(doc, { "data-src": "pie title x", "data-rendered": "" });
    const stripped = mermaidDiv(doc, { "data-rendered": "" }); // DOMPurify stripped data-src
    const pending = mermaidDiv(doc, { "data-src": "graph TD" }); // not rendered yet
    expect(invalidateRenderedMermaid(doc)).toBe(1);
    expect(withSrc.hasAttribute("data-rendered")).toBe(false);
    expect(stripped.hasAttribute("data-rendered")).toBe(true);
    expect(pending.hasAttribute("data-rendered")).toBe(false);
  });
});
