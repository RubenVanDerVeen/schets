// The renderer's test suite: private-console's markdown.test.ts (read-only port
// source) ported onto the factory API, plus the images-hook contract cases and
// the two behaviour unifications the design pins (multiline `$$…$$` inline
// math, case-insensitive fence info strings).
//
// The parse-count assertions of the port became sanitise-count assertions:
// the marked instance is renderer-scoped (schets design), so the module-level
// `marked.parse` spy of the port source cannot see it. Every cache miss
// renders once and sanitises once, so the counts are equivalent.

import { beforeEach, describe, it, expect, vi } from "vitest";
import DOMPurify from "dompurify";
import { createRenderer } from "./render.js";

/** Mirrors private-console frontend/src/lib/images.ts — the hook contract the
 *  renderer calls; the app injects its own BFF URLs in production. */
const mockResolve = (
  relSrc: string,
  docDir: string,
  kind: "note" | "artifact",
): string => {
  const s = (relSrc ?? "").trim();
  if (s === "" || /^(https?:|data:|blob:|\/api\/)/i.test(s)) return s;
  const dir = (docDir ?? "").replace(/\/+$/, "");
  const rel = s.replace(/^\.?\//, "");
  const joined = dir ? `${dir}/${rel}` : rel;
  const q = encodeURIComponent(joined);
  return kind === "note" ? `/api/note/file?path=${q}` : `/api/artifact?path=${q}`;
};

describe("renderMarkdown", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const { renderMarkdown } = createRenderer({ resolveImageSrc: mockResolve });

  it("renders and sanitises a repeated source only once", () => {
    const sanitize = vi.spyOn(DOMPurify, "sanitize");
    const { renderMarkdown: renderFresh } = createRenderer({
      resolveImageSrc: mockResolve,
    });
    const md = "unique memoization source";

    renderFresh(md);
    renderFresh(md);

    expect(sanitize).toHaveBeenCalledTimes(1);
  });

  it("evicts the oldest source after 500 entries without refreshing hits", () => {
    const sanitize = vi.spyOn(DOMPurify, "sanitize");
    const { renderMarkdown: renderFresh } = createRenderer({
      resolveImageSrc: mockResolve,
    });
    const oldest = "fifo oldest source";
    const later = Array.from({ length: 499 }, (_, i) => `fifo later source ${i}`);

    renderFresh(oldest);
    later.forEach((src) => renderFresh(src));
    renderFresh(oldest);
    renderFresh("fifo overflow source");

    // 500 distinct sources + the overflow one: the oldest was evicted.
    expect(sanitize).toHaveBeenCalledTimes(501);

    const rendersOf = (needle: string) =>
      sanitize.mock.calls.filter(([html]) => String(html).includes(needle)).length;

    // Evicted, so it renders again.
    expect(renderFresh(oldest)).toContain("fifo oldest source");
    expect(rendersOf("fifo oldest source")).toBe(2);
    expect(rendersOf("fifo later source 0")).toBe(1);
    expect(sanitize).toHaveBeenCalledTimes(502);
  });

  it("renders headings", () => {
    expect(renderMarkdown("# Title")).toContain("<h1>Title</h1>");
  });

  it("renders GFM tables", () => {
    const md = "| A | B |\n| - | - |\n| 1 | 2 |";
    const html = renderMarkdown(md);
    expect(html).toContain("<table");
    expect(html).toContain("<td>1</td>");
  });

  it("turns a citation marker into a chip anchor with data attributes", () => {
    const html = renderMarkdown("See [web:espressif-esp32-s3] for details.");
    expect(html).toMatch(/<a[^>]*class="cite cite-web"[^>]*>/);
    expect(html).toContain('data-kind="web"');
    expect(html).toContain('data-id="espressif-esp32-s3"');
  });

  it("handles local and session citation kinds", () => {
    const html = renderMarkdown("[local:dossiers/x.md] [session:abc123]");
    expect(html).toContain('data-kind="local"');
    expect(html).toContain('data-id="dossiers/x.md"');
    expect(html).toContain('data-kind="session"');
    expect(html).toContain('data-id="abc123"');
  });

  it("does NOT linkify a citation inside an inline code span", () => {
    const html = renderMarkdown("literal `[web:foo]` here");
    expect(html).toContain("<code>[web:foo]</code>");
    expect(html).not.toContain('data-kind="web"');
  });

  it("renders inline emphasis used in chat messages", () => {
    expect(renderMarkdown("**IonQ** is _strong_")).toContain("<strong>IonQ</strong>");
    expect(renderMarkdown("**IonQ** is _strong_")).toContain("<em>strong</em>");
  });

  it("renders ordered and bullet lists", () => {
    expect(renderMarkdown("1. first\n2. second")).toContain("<ol>");
    expect(renderMarkdown("- a\n- b")).toContain("<ul>");
  });

  it("strips dangerous HTML (sanitises)", () => {
    const html = renderMarkdown("ok <script>alert(1)</script> done");
    expect(html).not.toContain("<script");
  });
});

describe("wikilink chips", () => {
  const { renderMarkdown } = createRenderer({ resolveImageSrc: mockResolve });

  it("renders a wikilink as a chip with the target in data-wl-target", () => {
    const html = renderMarkdown("See [[Some Note]] for details.");
    expect(html).toContain('<a class="wl"');
    expect(html).toContain('data-wl-target="Some Note"');
    expect(html).toContain(">Some Note</a>");
  });

  it("renders the label when one is given", () => {
    const html = renderMarkdown("[[Some Note|my label]]");
    expect(html).toContain('data-wl-label="my label"');
    expect(html).toContain(">my label</a>");
  });

  it("keeps a wikilink inside an inline code span literal", () => {
    const html = renderMarkdown("literal `[[Some Note]]` here");
    expect(html).toContain("<code>[[Some Note]]</code>");
  });
});

describe("renderDocMarkdown", () => {
  const { renderDocMarkdown } = createRenderer({ resolveImageSrc: mockResolve });

  it("rewrites a relative image src against baseDir to /api/artifact", () => {
    const html = renderDocMarkdown("![pic](.media/x.png)", "research/d1");
    expect(html).toContain("/api/artifact?path=research%2Fd1%2F.media%2Fx.png");
    expect(html).toContain("<img");
  });
  it("leaves absolute image urls alone", () => {
    const html = renderDocMarkdown("![pic](https://ex/y.png)", "research/d1");
    expect(html).toContain("https://ex/y.png");
  });
  it("passes the src through unchanged when no resolveImageSrc hook is given", () => {
    const { renderDocMarkdown: renderNoHook } = createRenderer();
    const html = renderNoHook("![pic](.media/x.png)", "research/d1");
    expect(html).toContain('src=".media/x.png"');
    expect(html).not.toContain("/api/artifact");
  });
  it("rewrites per baseDir even for a source rendered before", () => {
    const { renderDocMarkdown: renderTwice } = createRenderer({
      resolveImageSrc: mockResolve,
    });
    const md = "![pic](x.png)";
    expect(renderTwice(md, "a")).toContain("a%2Fx.png");
    expect(renderTwice(md, "b")).toContain("b%2Fx.png");
  });
});

describe("resolveImageSrc hook contract", () => {
  it("routes a note-relative path to /api/note/file", () => {
    expect(mockResolve(".media/x.png", "work", "note")).toBe(
      "/api/note/file?path=work%2F.media%2Fx.png",
    );
  });
  it("handles a root-level note (empty docDir)", () => {
    expect(mockResolve(".media/x.png", "", "note")).toBe(
      "/api/note/file?path=.media%2Fx.png",
    );
  });
  it("routes an artifact-relative path to /api/artifact", () => {
    expect(mockResolve("./x.png", "research/d1", "artifact")).toBe(
      "/api/artifact?path=research%2Fd1%2Fx.png",
    );
  });
  it("passes absolute urls through unchanged", () => {
    expect(mockResolve("https://x/y.png", "work", "note")).toBe("https://x/y.png");
    expect(mockResolve("/api/artifact?path=z", "work", "note")).toBe(
      "/api/artifact?path=z",
    );
  });
});

describe("katex math (marked-katex-extension)", () => {
  const { renderMarkdown } = createRenderer({ resolveImageSrc: mockResolve });

  it("renders inline $…$ math as katex HTML (survives DOMPurify)", () => {
    const html = renderMarkdown("Mass $E=mc^2$ equals energy.");
    expect(html).toContain("katex");
    expect(html).toContain('aria-hidden="true"');
  });
  it("renders block $$…$$ math in display mode", () => {
    const html = renderMarkdown("$$E=mc^2$$");
    expect(html).toContain("katex-display");
    expect(html).toContain("<math"); // MathML fallback kept by the sanitiser
  });
  it("invalid latex renders an in-band error, never crashes the render", () => {
    const html = renderMarkdown("$\\notacommand{$");
    expect(html).toContain("katex-error");
  });
});

describe("mermaid fences (custom marked extension)", () => {
  const { renderMarkdown, renderDocMarkdown } = createRenderer({
    resolveImageSrc: mockResolve,
  });

  it("renders a ```mermaid fence as div.mermaid (post-sanitise)", () => {
    const html = renderMarkdown("```mermaid\ngraph TD; A-->B\n```");
    expect(html).toContain('<div class="mermaid"');
    expect(html).toContain("graph TD; A--&gt;B");
  });
  it("keeps the source in data-src when it survives the sanitiser", () => {
    const html = renderMarkdown("```mermaid\ngraph TD; A--|edge| B\n```");
    expect(html).toContain('data-src="graph TD; A--|edge| B"');
  });
  it("data-src stripped by the `-->` mXSS guard degrades to source text", () => {
    // DOMPurify drops attribute values containing `-->` (most mermaid edges);
    // the sanitised textContent still carries the diagram for lib/mermaid.ts.
    const html = renderMarkdown("```mermaid\ngraph TD; A-->B\n```");
    expect(html).not.toContain("<script");
    expect(html).toContain("graph TD; A--&gt;B");
  });
  it("a mermaid fence after prose still becomes its own block", () => {
    const html = renderMarkdown("intro line\n\n```mermaid\ngraph TD; A-->B\n```");
    expect(html).toContain("<p>intro line</p>");
    expect(html).toContain('<div class="mermaid"');
  });
  it("sanitises a script smuggled inside the fence", () => {
    const html = renderMarkdown(
      "```mermaid\ngraph TD; A-->B\n<script>alert(1)</script>\n```",
    );
    expect(html).not.toContain("<script");
    expect(html).toContain("graph TD; A--&gt;B");
  });
  it("plain fenced code is unaffected (still <pre><code>)", () => {
    const html = renderMarkdown("```\nplain code\n```");
    expect(html).toContain("<pre><code>plain code");
    expect(html).not.toContain('class="mermaid"');
  });
  it("renders a ```Mermaid fence (case-insensitive info string)", () => {
    const html = renderMarkdown("```Mermaid\ngraph TD; A-->B\n```");
    expect(html).toContain('<div class="mermaid"');
    expect(html).toContain("graph TD; A--&gt;B");
    expect(html).not.toContain("<pre>");
  });
  it("renderDocMarkdown renders math + mermaid too", () => {
    const html = renderDocMarkdown(
      "$$E=mc^2$$\n\n```mermaid\ngraph TD; A--|e| B\n```",
      "research/d1",
    );
    expect(html).toContain("katex-display");
    expect(html).toContain('<div class="mermaid"');
    expect(html).toContain('data-src="graph TD; A--|e| B"');
  });
});

describe("plot fences (```plot, function-plot JSON)", () => {
  const PLOT = '{ "data": [ { "fn": "x^2" } ] }';
  const { renderMarkdown, renderDocMarkdown } = createRenderer({
    resolveImageSrc: mockResolve,
  });

  it("renders a ```plot fence as div.plot (post-sanitise)", () => {
    const html = renderMarkdown("```plot\n" + PLOT + "\n```");
    expect(html).toContain('<div class="plot"');
    expect(html).toContain("data-src=");
    expect(html).toContain(PLOT.replace(/"/g, "&quot;")); // escaped JSON rides data-src
  });
  it("a plot fence after prose still becomes its own block", () => {
    const html = renderMarkdown("intro line\n\n```plot\n" + PLOT + "\n```");
    expect(html).toContain('<div class="plot"');
  });
  it("script content inside the fence stays literal", () => {
    const html = renderMarkdown(
      '```plot\n{"data":[{"fn":"<script>alert(1)</script>"}]}\n```',
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain('<div class="plot"');
  });
  it("renderDocMarkdown renders plot fences too", () => {
    const html = renderDocMarkdown("```plot\n" + PLOT + "\n```", "research/d1");
    expect(html).toContain('<div class="plot"');
  });
});

describe("columns fences (```columns)", () => {
  const { renderMarkdown, renderDocMarkdown } = createRenderer({
    resolveImageSrc: mockResolve,
  });

  it("renders a two-column fence as <div class=\"md-columns\"> with two cols", () => {
    const md =
      "```columns\n" +
      "left text\n" +
      "||\n" +
      "right text\n" +
      "```";
    const html = renderMarkdown(md);
    expect(html).toContain('<div class="md-columns">');
    expect(html).toContain('<div class="md-col">');
    const colMatches = html.match(/<div class="md-col">/g) ?? [];
    expect(colMatches).toHaveLength(2);
    expect(html).toContain("left text");
    expect(html).toContain("right text");
    // Separator line must not leak as plain text
    expect(html).not.toContain("||\n");
    expect(html).not.toMatch(/>\|\|</);
  });
  it("column body supports inline markdown (cite + sized image)", () => {
    const md =
      "```columns\n" +
      "left with ![pic](a.png){50%}\n" +
      "||\n" +
      "right with [local:foo]\n" +
      "```";
    const html = renderMarkdown(md);
    const colMatches = html.match(/<div class="md-col">/g) ?? [];
    expect(colMatches).toHaveLength(2);
    expect(html).toContain('data-size="50%"');
    expect(html).toContain('style="width:50%"');
    expect(html).toContain('class="cite cite-local"');
  });
  it("separator does not leak as plain text in the rendered output", () => {
    const md =
      "```columns\n" +
      "alpha\n" +
      "||\n" +
      "beta\n" +
      "```";
    const html = renderMarkdown(md);
    expect(html).not.toMatch(/>\|\|</);
    expect(html).not.toContain("||\n");
  });
  it("single-part (no separator) renders as one column", () => {
    const md = "```columns\nonly one column\n```";
    const html = renderMarkdown(md);
    expect(html).toContain('<div class="md-columns">');
    const colMatches = html.match(/<div class="md-col">/g) ?? [];
    expect(colMatches).toHaveLength(1);
    expect(html).toContain("only one column");
  });
  it("three-part renders as three columns", () => {
    const md =
      "```columns\n" +
      "a\n" +
      "||\n" +
      "b\n" +
      "||\n" +
      "c\n" +
      "```";
    const html = renderMarkdown(md);
    expect(html).toContain('<div class="md-columns">');
    const colMatches = html.match(/<div class="md-col">/g) ?? [];
    expect(colMatches).toHaveLength(3);
    expect(html).toContain("a");
    expect(html).toContain("b");
    expect(html).toContain("c");
  });
  it("script smuggled inside a column is sanitized", () => {
    const md =
      "```columns\n" +
      "<script>alert(1)</script>\n" +
      "||\n" +
      "ok\n" +
      "```";
    const html = renderMarkdown(md);
    expect(html).not.toContain("<script>");
    expect(html).toContain('<div class="md-col">');
  });
  it("renderDocMarkdown renders columns too", () => {
    const md =
      "```columns\n" +
      "left text\n" +
      "||\n" +
      "right text\n" +
      "```";
    const html = renderDocMarkdown(md, "research/d1");
    expect(html).toContain('<div class="md-columns">');
    const colMatches = html.match(/<div class="md-col">/g) ?? [];
    expect(colMatches).toHaveLength(2);
  });
});

describe("image width percent suffix {N%}", () => {
  const { renderMarkdown, renderDocMarkdown } = createRenderer({
    resolveImageSrc: mockResolve,
  });

  it("sized image renders style + data-size + bare src; no literal {50%}", () => {
    const html = renderMarkdown("![pic](shot.png){50%}");
    expect(html).toContain('<img src="shot.png"');
    expect(html).toContain('alt="pic"');
    expect(html).toContain('style="width:50%"');
    expect(html).toContain('data-size="50%"');
    expect(html).not.toContain("{50%}");
  });
  it("decimal percent {37.5%} is accepted", () => {
    const html = renderMarkdown("![pic](shot.png){37.5%}");
    expect(html).toContain('style="width:37.5%"');
    expect(html).toContain('data-size="37.5%"');
  });
  it("out-of-range {150%} leaves the image unsized and the brace text literal", () => {
    const html = renderMarkdown("![pic](shot.png){150%}");
    expect(html).toContain("<img");
    expect(html).toContain('src="shot.png"');
    expect(html).not.toContain("data-size");
    expect(html).not.toContain("width:");
    expect(html).toContain("{150%}");
  });
  it("zero percent {0%} leaves the image unsized", () => {
    const html = renderMarkdown("![pic](shot.png){0%}");
    expect(html).toContain("<img");
    expect(html).toContain('src="shot.png"');
    expect(html).not.toContain("data-size");
    expect(html).not.toContain("width:");
    expect(html).toContain("{0%}");
  });
  it("missing percent sign {50} leaves the image unsized", () => {
    const html = renderMarkdown("![pic](shot.png){50}");
    expect(html).toContain("<img");
    expect(html).toContain('src="shot.png"');
    expect(html).not.toContain("data-size");
    expect(html).not.toContain("width:");
    expect(html).toContain("{50}");
  });
  it("spacing inside the brace {50 %} leaves the image unsized", () => {
    const html = renderMarkdown("![pic](shot.png){50 %}");
    expect(html).toContain("<img");
    expect(html).toContain('src="shot.png"');
    expect(html).not.toContain("data-size");
    expect(html).not.toContain("width:");
    expect(html).toContain("{50 %}");
  });
  it("plain image ![a](b.png) is unchanged (no data-size or width style)", () => {
    const html = renderMarkdown("![a](b.png)");
    expect(html).toContain('<img src="b.png"');
    expect(html).toContain('alt="a"');
    expect(html).not.toContain("data-size");
    expect(html).not.toContain('style="width:');
  });
  it("renderDocMarkdown rewrites src to artifact URL AND keeps style + data-size", () => {
    const html = renderDocMarkdown("![a](b.png){50%}", "research/d1");
    expect(html).toContain("/api/artifact?path=research%2Fd1%2Fb.png");
    expect(html).toContain('data-size="50%"');
    expect(html).toContain('style="width:50%"');
  });
  it("sized image survives the DOMPurify ADD_ATTR list", () => {
    const html = renderMarkdown("![a](b.png){50%}");
    expect(html).toContain('data-size="50%"');
  });
});

describe("inline math adjacency (custom mathInline extension)", () => {
  const { renderMarkdown } = createRenderer({ resolveImageSrc: mockResolve });

  it("renders $...$ after a word character", () => {
    const html = renderMarkdown("value$x^2$end");
    expect(html).toContain("katex");
    expect(html).toContain('aria-hidden="true"');
  });
  it("renders $...$ after a single newline (tight paragraph)", () => {
    const html = renderMarkdown("prose\n$x^2$ tail");
    expect(html).toContain("katex");
    expect(html).not.toContain("$x^2$");
  });
  it("renders $$...$$ mid-paragraph", () => {
    const html = renderMarkdown("Some text $$E=mc^2$$ tail");
    expect(html).toContain("katex");
    expect(html).not.toContain("$$");
  });
  it("renders a multiline $$...$$ mid-paragraph (klad branch)", () => {
    const html = renderMarkdown("Some text $$\nE=mc^2\n$$ tail");
    expect(html).toContain("katex");
    expect(html).toContain("katex-display");
    expect(html).not.toContain("$$");
    // The latex is consumed by the math, not left as literal text.
    expect(html).not.toContain("\nE=mc^2");
  });
  it("5$ and 6$ today stays literal", () => {
    const html = renderMarkdown("I have 5$ and 6$ today");
    expect(html).not.toContain("katex");
    expect(html).toContain("5$ and 6$");
  });
  it("$100$ stays literal", () => {
    const html = renderMarkdown("between $100$ and $200$");
    expect(html).not.toContain("katex");
    expect(html).toContain("$100$");
  });
  it("blank lines inside $$ and mermaid fences render in the marked pipeline (parity pins)", () => {
    expect(renderMarkdown("$$\nE=mc^2\n\nF=ma\n$$")).toContain("katex-display");
    const html = renderMarkdown("```mermaid\ngraph TD\n\nA-->B\n```");
    expect(html).toContain('<div class="mermaid"');
    expect(html).toContain("A--&gt;B");
  });
});

describe("yaml frontmatter table (klad-only feature, default off)", () => {
  const FM = "---\ntitle: Notes\ntags: a, b\n---\n\nbody text";

  it("is off by default: no frontmatter table", () => {
    const { renderMarkdown } = createRenderer({ resolveImageSrc: mockResolve });
    const html = renderMarkdown(FM);
    expect(html).not.toContain('class="frontmatter"');
    expect(html).toContain("title: Notes");
  });

  it("renders the frontmatter as a table when the feature is on", () => {
    const { renderMarkdown } = createRenderer({
      resolveImageSrc: mockResolve,
      features: { frontmatterTable: true },
    });
    const html = renderMarkdown(FM);
    expect(html).toContain('<table class="frontmatter">');
    expect(html).toContain("<td>title</td>");
    expect(html).toContain("<td>Notes</td>");
    expect(html).toContain("<td>tags</td>");
    expect(html).toContain("<td>a, b</td>");
  });
});
