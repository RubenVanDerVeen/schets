// The live-editor round-trip suite, ported from private-console
// (read-only port source): frontend/src/lib/liveMarkdown.test.ts.
//
// Port deltas (see the plan's Task 6):
//   - the module functions became instance methods of
//     `createLiveMarkdown(hooks)`; the app-side helpers (resolveImageSrc /
//     isViewerPath / viewerKind) arrive as hooks, so the tests inject
//     private-console's own implementations;
//   - two new unification cases: case-insensitive fence detection and the
//     multiline `$$…$$` chip (klad's trim branch);
//   - the two goldens that pinned private-console's *own* escape helpers now
//     pin the shared ones from ./grammar (one grammar, all renderers).

import { describe, it, expect } from "vitest";
import { createLiveMarkdown, type Block, type LiveHooks } from "./live.js";

/** The host hooks, mirroring private-console's images.ts / noteFiles.ts. */
const hooks: LiveHooks = {
  resolveImageSrc: (src, docDir, kind) => {
    const s = (src ?? "").trim();
    if (s === "" || /^(https?:|data:|blob:|\/api\/)/i.test(s)) return s;
    const dir = (docDir ?? "").replace(/\/+$/, "");
    const rel = s.replace(/^\.?\//, "");
    const joined = dir ? `${dir}/${rel}` : rel;
    const q = encodeURIComponent(joined);
    return kind === "note" ? `/api/note/file?path=${q}` : `/api/artifact?path=${q}`;
  },
  isViewerPath: (path) => /\.(xlsx|xls|pdf|csv)$/i.test((path ?? "").trim()),
  viewerKind: (path) => {
    const p = (path ?? "").trim().toLowerCase();
    if (p.endsWith(".pdf")) return "pdf";
    if (p.endsWith(".csv")) return "csv";
    return "sheet";
  },
};

const live = createLiveMarkdown(hooks);
const { parseMarkdown, blocksToHtml, htmlToMarkdown, renderInline } = live;

describe("parseMarkdown — paragraphs and headings", () => {
  it("returns one p block for plain text", () => {
    expect(parseMarkdown("Hello world")).toEqual<Block[]>([
      { kind: "p", text: "Hello world" },
    ]);
  });
  it("detects h1 / h2 / h3 by leading # count", () => {
    expect(parseMarkdown("# Title")).toEqual([{ kind: "h1", text: "Title" }]);
    expect(parseMarkdown("## Sub")).toEqual([{ kind: "h2", text: "Sub" }]);
    expect(parseMarkdown("### Tiny")).toEqual([{ kind: "h3", text: "Tiny" }]);
  });
  it("detects h4-h6; 7 # stays p", () => {
    expect(parseMarkdown("#### Deep")).toEqual([{ kind: "h4", text: "Deep" }]);
    expect(parseMarkdown("##### Five")).toEqual([{ kind: "h5", text: "Five" }]);
    expect(parseMarkdown("###### Six")).toEqual([{ kind: "h6", text: "Six" }]);
    expect(parseMarkdown("####### Seven")).toEqual([{ kind: "p", text: "####### Seven" }]); // 7 # is not a heading
  });
  it("separates blocks on blank lines", () => {
    expect(parseMarkdown("# A\n\nB")).toEqual([
      { kind: "h1", text: "A" },
      { kind: "p", text: "B" },
    ]);
  });
  it("returns a single empty p for empty / whitespace-only input", () => {
    expect(parseMarkdown("")).toEqual([{ kind: "p", text: "" }]);
    expect(parseMarkdown("   \n\n  ")).toEqual([{ kind: "p", text: "" }]);
  });
  it("soft-newline inside a paragraph is preserved in text", () => {
    expect(parseMarkdown("A\nB")).toEqual([{ kind: "p", text: "A\nB" }]);
  });
  it("heading then list without blank line splits into two blocks", () => {
    // Bug: liveMarkdown jammed the whole list into the heading because the
    // dossier template emits `### Heading\n- item` without a blank line.
    // marked handles this; we now match that.
    expect(parseMarkdown("### Academic (12)\n- item1\n- item2")).toEqual([
      { kind: "h3", text: "Academic (12)" },
      { kind: "ul", text: "item1\nitem2" },
    ]);
  });
  it("heading then ordered list without blank line splits into two blocks", () => {
    expect(parseMarkdown("## Steps\n1. first\n2. second")).toEqual([
      { kind: "h2", text: "Steps" },
      { kind: "ol", text: "first\nsecond" },
    ]);
  });
  it("heading then paragraph without blank line splits into two blocks", () => {
    expect(parseMarkdown("## Title\nbody text here")).toEqual([
      { kind: "h2", text: "Title" },
      { kind: "p", text: "body text here" },
    ]);
  });
  it("two headings without blank line are separate blocks", () => {
    expect(parseMarkdown("### A\n### B")).toEqual([
      { kind: "h3", text: "A" },
      { kind: "h3", text: "B" },
    ]);
  });
  it("heading, paragraph, heading without blank lines parses as three blocks", () => {
    // Matches marked's behaviour for `### A\ncontent1\n### B`.
    expect(parseMarkdown("### A\ncontent1\n### B")).toEqual([
      { kind: "h3", text: "A" },
      { kind: "p", text: "content1" },
      { kind: "h3", text: "B" },
    ]);
  });
});

describe("parseMarkdown — lists", () => {
  it("ul from `- `", () => {
    expect(parseMarkdown("- one\n- two")).toEqual([
      { kind: "ul", text: "one\ntwo" },
    ]);
  });
  it("ul from `* `", () => {
    expect(parseMarkdown("* one\n* two")).toEqual([
      { kind: "ul", text: "one\ntwo" },
    ]);
  });
  it("ol from numbered lines", () => {
    expect(parseMarkdown("1. one\n2. two\n3. three")).toEqual([
      { kind: "ol", text: "one\ntwo\nthree" },
    ]);
  });
  it("lists and paragraphs separated by blank lines", () => {
    expect(parseMarkdown("- a\n- b\n\nAfter")).toEqual([
      { kind: "ul", text: "a\nb" },
      { kind: "p", text: "After" },
    ]);
  });
  it("a line with `-` but no space is a paragraph", () => {
    expect(parseMarkdown("-notalist")).toEqual([{ kind: "p", text: "-notalist" }]);
  });
  it("keeps continuation lines inside the previous bullet", () => {
    const md = "- first item\n  continued line\n- second item";
    const blocks = parseMarkdown(md);
    expect(blocks[0].kind).toBe("ul");
    expect(blocks[0].items).toEqual(["first item\n  continued line", "second item"]);
    const html = blocksToHtml(blocks);
    expect(html).toContain("<li>first item<br>  continued line</li>");
    expect(html).not.toContain("<li>  continued line</li>");
    expect(editorRoundTrip(md)).toBe(md); // save must not promote the continuation to a bullet
  });
  it("keeps continuation lines inside the previous numbered item", () => {
    const md = "1. one\n   also one\n2. two";
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain("<li>one<br>   also one</li>");
    expect(html).toContain("<li>two</li>");
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("re-indents unmarked continuations to two spaces on save", () => {
    // ponytail: continuation without leading whitespace normalizes to 2-space indent
    expect(editorRoundTrip("- item\ncontinuation")).toBe("- item\n  continuation");
  });
});

describe("parseMarkdown — blockquotes", () => {
  it("single-line quote", () => {
    expect(parseMarkdown("> A quote")).toEqual([{ kind: "quote", text: "A quote" }]);
  });
  it("multi-line quote joins lines with newlines", () => {
    expect(parseMarkdown("> line1\n> line2")).toEqual([
      { kind: "quote", text: "line1\nline2" },
    ]);
  });
});

describe("parseMarkdown — code and hr", () => {
  it("fenced code block — fences stripped, body kept", () => {
    expect(parseMarkdown("```\nfoo\nbar\n```")).toEqual([
      { kind: "code", text: "foo\nbar" },
    ]);
  });
  it("# inside a code block is NOT a heading", () => {
    expect(parseMarkdown("```\n# not a heading\n```")).toEqual([
      { kind: "code", text: "# not a heading" },
    ]);
  });
  it("hr from --- on its own", () => {
    expect(parseMarkdown("---")).toEqual([{ kind: "hr", text: "---" }]);
  });
  it("hr surrounded by blank lines", () => {
    expect(parseMarkdown("A\n\n---\n\nB")).toEqual([
      { kind: "p", text: "A" },
      { kind: "hr", text: "---" },
      { kind: "p", text: "B" },
    ]);
  });
});

describe("parseMarkdown — frontmatter", () => {
  it("strips a leading YAML frontmatter block", () => {
    expect(parseMarkdown("---\ntitle: a\n---\n\n# Hello")).toEqual([
      { kind: "h1", text: "Hello" },
    ]);
  });
  it("strips frontmatter with multi-line keys", () => {
    expect(parseMarkdown("---\ntitle: a\ntags: [x, y]\n---\n\nbody")).toEqual([
      { kind: "p", text: "body" },
    ]);
  });
  it("frontmatter-only input collapses to an empty p", () => {
    expect(parseMarkdown("---\ntitle: a\n---")).toEqual([{ kind: "p", text: "" }]);
  });
  it("a mid-document `---` is still rendered as hr", () => {
    expect(parseMarkdown("A\n\n---\n\nB")).toEqual([
      { kind: "p", text: "A" },
      { kind: "hr", text: "---" },
      { kind: "p", text: "B" },
    ]);
  });
  it("unclosed leading `---` is NOT treated as frontmatter", () => {
    expect(parseMarkdown("---\nopen but no close\n\n# Hello")).toEqual([
      { kind: "p", text: "---\nopen but no close" },
      { kind: "h1", text: "Hello" },
    ]);
  });
});

describe("parseMarkdown — mixed", () => {
  it("kitchen-sink chunk parses cleanly", () => {
    const md = [
      "# Title",
      "",
      "Intro paragraph.",
      "",
      "## Section",
      "",
      "- one",
      "- two",
      "",
      "1. first",
      "2. second",
      "",
      "> quoted",
      "",
      "```",
      "code()",
      "```",
      "",
      "---",
      "",
      "After.",
    ].join("\n");
    const blocks = parseMarkdown(md);
    expect(blocks.map((b) => b.kind)).toEqual([
      "h1", "p", "h2", "ul", "ol", "quote", "code", "hr", "p",
    ]);
    expect(blocks[0].text).toBe("Title");
    expect(blocks[3].text).toBe("one\ntwo");
    expect(blocks[6].text).toBe("code()");
    expect(blocks[8].text).toBe("After.");
  });
});

describe("blocksToHtml", () => {
  it("empty input → empty <p>", () => {
    expect(blocksToHtml([])).toBe('<p data-kind="p"></p>');
  });
  it("golden HTML per kind", () => {
    expect(blocksToHtml([{ kind: "h1", text: "Title" }]))
      .toBe('<h1 data-kind="h1">Title</h1>');
    expect(blocksToHtml([{ kind: "h2", text: "Sub" }]))
      .toBe('<h2 data-kind="h2">Sub</h2>');
    expect(blocksToHtml([{ kind: "h3", text: "Tiny" }]))
      .toBe('<h3 data-kind="h3">Tiny</h3>');
    expect(blocksToHtml([{ kind: "p", text: "Body" }]))
      .toBe('<p data-kind="p">Body</p>');
  });
  it("renders and round-trips h4-h6", () => {
    const md = "#### Deep\n\n##### Deeper\n\n###### Deepest";
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain('<h4 data-kind="h4">Deep</h4>');
    expect(html).toContain('<h5 data-kind="h5">Deeper</h5>');
    expect(html).toContain('<h6 data-kind="h6">Deepest</h6>');
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("ul splits text on newlines, one <li> per line", () => {
    expect(blocksToHtml([{ kind: "ul", text: "a\nb\nc" }]))
      .toBe('<ul data-kind="ul"><li>a</li><li>b</li><li>c</li></ul>');
  });
  it("ol splits text on newlines, one <li> per line", () => {
    expect(blocksToHtml([{ kind: "ol", text: "a\nb" }]))
      .toBe('<ol data-kind="ol"><li>a</li><li>b</li></ol>');
  });
  it("quote keeps newlines in the textContent (no <br> injection)", () => {
    expect(blocksToHtml([{ kind: "quote", text: "line1\nline2" }]))
      .toBe('<blockquote data-kind="quote">line1\nline2</blockquote>');
  });
  it("code is body-only (no fences), inside <pre><code>", () => {
    expect(blocksToHtml([{ kind: "code", text: "x = 1" }]))
      .toBe('<pre data-kind="code"><code>x = 1</code></pre>');
  });
  it("hr is self-closing", () => {
    expect(blocksToHtml([{ kind: "hr", text: "---" }]))
      .toBe('<hr data-kind="hr"/>');
  });
  it("escapes HTML metacharacters in text", () => {
    // schets shares the render arm's escape helpers (grammar.escapeHtml):
    // the quote stays a quote in text content — the DOM is the same, only
    // the HTML string differs from private-console's own escapeHtml.
    expect(blocksToHtml([{ kind: "p", text: "a < b & c > d \"e\"" }]))
      .toBe('<p data-kind="p">a &lt; b &amp; c &gt; d "e"</p>');
  });
  it("joins multiple blocks with no separator (caller appends)", () => {
    expect(blocksToHtml([
      { kind: "h1", text: "A" },
      { kind: "p", text: "B" },
    ])).toBe('<h1 data-kind="h1">A</h1><p data-kind="p">B</p>');
  });
});

describe("htmlToMarkdown", () => {
  it("h1 / h2 / h3 / p", () => {
    expect(htmlToMarkdown('<h1 data-kind="h1">Title</h1>')).toBe("# Title");
    expect(htmlToMarkdown('<h2 data-kind="h2">Sub</h2>')).toBe("## Sub");
    expect(htmlToMarkdown('<h3 data-kind="h3">Tiny</h3>')).toBe("### Tiny");
    expect(htmlToMarkdown('<p data-kind="p">Body</p>')).toBe("Body");
  });
  it("h4 / h5 / h6", () => {
    expect(htmlToMarkdown('<h4 data-kind="h4">Deep</h4>')).toBe("#### Deep");
    expect(htmlToMarkdown('<h5 data-kind="h5">Deeper</h5>')).toBe("##### Deeper");
    expect(htmlToMarkdown('<h6 data-kind="h6">Deepest</h6>')).toBe("###### Deepest");
  });
  it("ul emits `- ` per li", () => {
    expect(htmlToMarkdown('<ul data-kind="ul"><li>a</li><li>b</li></ul>'))
      .toBe("- a\n- b");
  });
  it("ol re-numbers from 1", () => {
    expect(htmlToMarkdown('<ol data-kind="ol"><li>a</li><li>b</li><li>c</li></ol>'))
      .toBe("1. a\n2. b\n3. c");
  });
  it("quote emits `> ` per line", () => {
    expect(htmlToMarkdown('<blockquote data-kind="quote">line1\nline2</blockquote>'))
      .toBe("> line1\n> line2");
  });
  it("code wraps the body in ``` fences", () => {
    expect(htmlToMarkdown('<pre data-kind="code"><code>x = 1</code></pre>'))
      .toBe("```\nx = 1\n```");
  });
  it("hr emits `---`", () => {
    expect(htmlToMarkdown('<hr data-kind="hr"/>')).toBe("---");
  });
  it("multiple blocks joined by \\n\\n", () => {
    expect(htmlToMarkdown(
      '<h1 data-kind="h1">A</h1><p data-kind="p">B</p>'
    )).toBe("# A\n\nB");
  });
  it("unknown top-level element → p with textContent", () => {
    expect(htmlToMarkdown('<section>weird</section>')).toBe("weird");
  });
  it("no trailing newline", () => {
    expect(htmlToMarkdown('<p data-kind="p">x</p>')).toBe("x");
    expect(htmlToMarkdown(
      '<h1 data-kind="h1">A</h1><p data-kind="p">B</p>'
    ).endsWith("\n")).toBe(false);
  });
});

function roundTrip(md: string): string {
  return parseMarkdown(htmlToMarkdown(blocksToHtml(parseMarkdown(md)))).reduce(
    (acc, b) => acc + (acc ? "\n\n" : "") + serialize(b),
    ""
  );
}

function serialize(b: Block): string {
  if (b.kind === "hr") return "---";
  if (b.kind === "code") return "```\n" + b.text + "\n```";
  if (b.kind === "table") return b.text;
  // Re-prepend prefixes so the round-tripped string equals the original.
  switch (b.kind) {
    case "h1": return `# ${b.text}`;
    case "h2": return `## ${b.text}`;
    case "h3": return `### ${b.text}`;
    case "ul": return b.text.split("\n").map((l) => `- ${l}`).join("\n");
    case "ol": return b.text.split("\n").map((l, i) => `${i + 1}. ${l}`).join("\n");
    case "quote": return b.text.split("\n").map((l) => `> ${l}`).join("\n");
    default: return b.text;
  }
}

/** A representative note (the private-console fixture note lives in that
 *  repo; schets keeps its own inline copy so the package stays self-contained). */
const FIXTURE_NOTE = [
  "# Quantum hardware & infra",
  "",
  "**Status:** done",
  "",
  "## Summary",
  "",
  "Investor dossier covering pure-play quantum hardware [local:dossiers/q/dossier.md].",
  "",
  "## Key findings",
  "",
  "- IONQ is the only pure-play.",
  "- Quantinuum (QNT) IPO'd Jun 4 2026.",
  "",
  "1. first",
  "2. second",
  "",
  "> quoted",
  "",
  "```",
  "code()",
  "```",
  "",
  "---",
  "",
  "Done.",
].join("\n");

describe("round-trip", () => {
  it("inline strings round-trip", () => {
    const samples = [
      "# Title",
      "## Sub\n\nbody",
      "### A\n\n- x\n- y\n\n1. p\n2. q\n\n> quoted\n\n```\ncode\n```\n\n---\n\ndone",
      "Soft\nbreak paragraph.",
    ];
    for (const s of samples) {
      expect(roundTrip(s)).toBe(s);
    }
  });

  it("the fixture note round-trips", () => {
    // htmlToMarkdown drops any trailing newline (canonical inline form).
    // Strip it on both sides so the comparison is about content, not EOL.
    expect(roundTrip(FIXTURE_NOTE).replace(/\n$/, "")).toBe(FIXTURE_NOTE.replace(/\n$/, ""));
  });
});

describe("inline rendering (blocksToHtml)", () => {
  it("renders **bold**", () => {
    expect(blocksToHtml([{ kind: "p", text: "**Status:** done" }]))
      .toBe('<p data-kind="p"><strong>Status:</strong> done</p>');
  });
  it("renders *italic*", () => {
    expect(blocksToHtml([{ kind: "p", text: "an *emphatic* word" }]))
      .toBe('<p data-kind="p">an <em>emphatic</em> word</p>');
  });
  it("renders `inline code` with escaped body", () => {
    expect(blocksToHtml([{ kind: "p", text: "run `a < b` now" }]))
      .toBe('<p data-kind="p">run <code>a &lt; b</code> now</p>');
  });
  it("renders ~~strikethrough~~", () => {
    expect(blocksToHtml([{ kind: "p", text: "~~gone~~" }]))
      .toBe('<p data-kind="p"><del>gone</del></p>');
  });
  it("renders [text](url) links", () => {
    expect(blocksToHtml([{ kind: "p", text: "see [docs](https://x.dev)" }]))
      .toBe('<p data-kind="p">see <a href="https://x.dev">docs</a></p>');
  });
  it("renders inline marks inside list items and headings", () => {
    expect(blocksToHtml([{ kind: "ul", text: "**a**\n`b`" }]))
      .toBe('<ul data-kind="ul"><li><strong>a</strong></li><li><code>b</code></li></ul>');
    expect(blocksToHtml([{ kind: "h2", text: "A **bold** head" }]))
      .toBe('<h2 data-kind="h2">A <strong>bold</strong> head</h2>');
  });
  it("leaves intra-word underscores literal (no <em>)", () => {
    expect(blocksToHtml([{ kind: "p", text: "api_1780_f09" }]))
      .toBe('<p data-kind="p">api_1780_f09</p>');
  });
  it("leaves unmatched markers literal and escaped", () => {
    expect(blocksToHtml([{ kind: "p", text: "2 * 3 = 6 & 7" }]))
      .toBe('<p data-kind="p">2 * 3 = 6 &amp; 7</p>');
  });
  it("does not parse inline inside code blocks", () => {
    expect(blocksToHtml([{ kind: "code", text: "**not bold**" }]))
      .toBe('<pre data-kind="code"><code>**not bold**</code></pre>');
  });
});

describe("inline serialization (htmlToMarkdown)", () => {
  it("strong/em/del/code → markers", () => {
    expect(htmlToMarkdown('<p data-kind="p"><strong>Status:</strong> done</p>'))
      .toBe("**Status:** done");
    expect(htmlToMarkdown('<p data-kind="p"><em>x</em></p>')).toBe("*x*");
    expect(htmlToMarkdown('<p data-kind="p"><del>x</del></p>')).toBe("~~x~~");
    expect(htmlToMarkdown('<p data-kind="p"><code>c</code></p>')).toBe("`c`");
  });
  it("anchor → [text](href)", () => {
    expect(htmlToMarkdown('<p data-kind="p"><a href="https://x.dev">docs</a></p>'))
      .toBe("[docs](https://x.dev)");
  });
  it("contenteditable <b>/<i> → **/* (browser bold/italic)", () => {
    expect(htmlToMarkdown('<p data-kind="p"><b>a</b> <i>b</i></p>')).toBe("**a** *b*");
  });
});

describe("inline round-trip", () => {
  it("preserves inline marks exactly", () => {
    const samples = [
      "**bold** and *italic* and `code` and ~~del~~",
      "a [link](https://x.dev/p) here",
      "**Status:** done",
      "no markers, just *one star and a `tick",
      "api_1780_f09 stays literal",
    ];
    for (const s of samples) expect(roundTrip(s)).toBe(s);
  });
});

describe("citations (console grammar, like DocViewer)", () => {
  it("renders single [web|local|session:id] as a chip", () => {
    expect(blocksToHtml([{ kind: "p", text: "see [web:autolens] now" }])).toBe(
      '<p data-kind="p">see ' +
      '<a class="cite cite-web" data-kind="web" data-id="autolens" contenteditable="false">web:autolens</a>' +
      " now</p>"
    );
    expect(blocksToHtml([{ kind: "p", text: "[local:d/x.md]" }]))
      .toContain('class="cite cite-local"');
    expect(blocksToHtml([{ kind: "p", text: "[session:abc]" }]))
      .toContain('class="cite cite-session"');
  });
  it("a comma-group becomes one chip (greedy id, same as DocViewer)", () => {
    expect(blocksToHtml([{ kind: "p", text: "[web:a, web:b]" }]))
      .toContain('data-id="a, web:b"');
  });
  it("unknown kinds (openalex) and bare ids stay literal text", () => {
    expect(blocksToHtml([{ kind: "p", text: "[openalex:X, bareid]" }]))
      .toBe('<p data-kind="p">[openalex:X, bareid]</p>');
  });
  it("serializes a citation chip back to [kind:id] via data-attrs", () => {
    expect(htmlToMarkdown(
      '<p data-kind="p"><a class="cite cite-local" data-kind="local" data-id="d/x.md" contenteditable="false">local:d/x.md</a></p>'
    )).toBe("[local:d/x.md]");
  });
  it("a normal markdown link is still a link (not a citation)", () => {
    expect(htmlToMarkdown('<p data-kind="p"><a href="https://x.dev">docs</a></p>'))
      .toBe("[docs](https://x.dev)");
  });
  it("round-trips citations exactly", () => {
    for (const s of [
      "see [web:autolens] and [local:dossiers/q/dossier.md] here",
      "[session:api_123]",
      "[web:a, web:b, web:c]",
      "[openalex:X, bareid] stays text",
    ]) expect(roundTrip(s)).toBe(s);
  });
});

describe("task lists (checkboxes)", () => {
  it("parses `- [ ]` / `- [x]` as a ul (prefix stripped)", () => {
    expect(parseMarkdown("- [ ] a\n- [x] b")).toEqual<Block[]>([
      { kind: "ul", text: "[ ] a\n[x] b" },
    ]);
  });
  it("renders a disabled-free checkbox input per task item", () => {
    expect(blocksToHtml([{ kind: "ul", text: "[ ] a\n[x] b" }])).toBe(
      '<ul data-kind="ul">' +
      '<li class="task"><input type="checkbox" contenteditable="false"/>a</li>' +
      '<li class="task"><input type="checkbox" checked contenteditable="false"/>b</li>' +
      "</ul>"
    );
  });
  it("treats `[X]` (capital) as checked", () => {
    expect(blocksToHtml([{ kind: "ul", text: "[X] done" }]))
      .toContain('<input type="checkbox" checked contenteditable="false"/>done');
  });
  it("renders inline marks after the checkbox", () => {
    expect(blocksToHtml([{ kind: "ul", text: "[ ] **a** `b`" }]))
      .toContain('contenteditable="false"/><strong>a</strong> <code>b</code>');
  });
  it("serializes checkbox items back to `- [ ]` / `- [x]`", () => {
    expect(htmlToMarkdown(
      '<ul data-kind="ul">' +
      '<li class="task"><input type="checkbox" contenteditable="false"/>a</li>' +
      '<li class="task"><input type="checkbox" checked contenteditable="false"/>b</li>' +
      "</ul>"
    )).toBe("- [ ] a\n- [x] b");
  });
  it("a plain ul item without a checkbox is unchanged", () => {
    expect(htmlToMarkdown('<ul data-kind="ul"><li>plain</li></ul>')).toBe("- plain");
  });
  it("round-trips a mixed task / plain list", () => {
    expect(roundTrip("- [ ] todo\n- [x] done\n- plain item"))
      .toBe("- [ ] todo\n- [x] done\n- plain item");
  });
});

const TABLE = "| A | B |\n| --- | --- |\n| 1 | 2 |";

describe("tables — parseMarkdown", () => {
  it("detects a pipe table with a delimiter row", () => {
    expect(parseMarkdown(TABLE)).toEqual<Block[]>([{ kind: "table", text: TABLE }]);
  });
  it("a single pipe line with no delimiter row is a paragraph", () => {
    expect(parseMarkdown("| A | B |")).toEqual([{ kind: "p", text: "| A | B |" }]);
  });
  it("separates a table from surrounding paragraphs", () => {
    expect(parseMarkdown("intro\n\n" + TABLE + "\n\noutro").map((b) => b.kind))
      .toEqual(["p", "table", "p"]);
  });
});

describe("tables — blocksToHtml", () => {
  // Every top-row cell carries the ⋮ column-menu button (Plane ask:
  // per-column order/search affordance on .md visual lists).
  const BTN = (i: number) =>
    `<button class="colmenu" type="button" data-col="${i}" title="Order or search this column" contenteditable="false">⋮</button>`;
  it("renders thead/tbody with data-kind and data-align", () => {
    expect(blocksToHtml([{ kind: "table", text: TABLE }])).toBe(
      '<table data-kind="table" data-align="n,n">' +
      `<thead><tr><th>A${BTN(0)}</th><th>B${BTN(1)}</th></tr></thead>` +
      "<tbody><tr><td>1</td><td>2</td></tr></tbody></table>"
    );
  });
  it("puts a ⋮ button in every top-row cell (th), none in body cells", () => {
    const html = blocksToHtml([{ kind: "table", text: TABLE }]);
    expect(html.match(/<button class="colmenu"/g)?.length).toBe(2);
    expect(html).not.toContain("<td><button");
  });
  it("encodes column alignment", () => {
    const t = "| L | C | R |\n| :--- | :---: | ---: |\n| a | b | c |";
    const html = blocksToHtml([{ kind: "table", text: t }]);
    expect(html).toContain('data-align="l,c,r"');
    expect(html).toContain('<th style="text-align:left">L');
    expect(html).toContain('<th style="text-align:center">C');
    expect(html).toContain('<th style="text-align:right">R');
  });
  it("renders inline marks inside cells", () => {
    const html = blocksToHtml([{ kind: "table", text: "| **h** |\n| --- |\n| `v` |" }]);
    expect(html).toContain("<th><strong>h</strong>");
    expect(html).toContain("<td><code>v</code></td>");
  });
});

describe("tables — htmlToMarkdown", () => {
  it("serializes a table DOM back to canonical pipes", () => {
    const html =
      '<table data-kind="table" data-align="n,n">' +
      "<thead><tr><th>A</th><th>B</th></tr></thead>" +
      "<tbody><tr><td>1</td><td>2</td></tr></tbody></table>";
    expect(htmlToMarkdown(html)).toBe(TABLE);
  });
  it("drops the ⋮ column-menu buttons (never serialised into the .md)", () => {
    const html =
      '<table data-kind="table" data-align="n,n">' +
      '<thead><tr><th>A<button class="colmenu" type="button" data-col="0" contenteditable="false">⋮</button></th>' +
      '<th>B<button class="colmenu" type="button" data-col="1" contenteditable="false">⋮</button></th></tr></thead>' +
      "<tbody><tr><td>1</td><td>2</td></tr></tbody></table>";
    expect(htmlToMarkdown(html)).toBe(TABLE);
    expect(htmlToMarkdown(html)).not.toContain("⋮");
  });
});

describe("tables — round-trip", () => {
  it("canonical table round-trips", () => {
    expect(roundTrip(TABLE)).toBe(TABLE);
  });
  it("aligned table round-trips", () => {
    const t = "| L | C | R |\n| :--- | :---: | ---: |\n| a | b | c |";
    expect(roundTrip(t)).toBe(t);
  });
  it("table with inline marks in cells round-trips", () => {
    const t = "| **h** | x |\n| --- | --- |\n| `v` | *e* |";
    expect(roundTrip(t)).toBe(t);
  });
});

describe("wikilinks", () => {
  it("renders a chip with data attributes", () => {
    const html = renderInline("see [[Foo]]");
    expect(html).toContain('class="wl"');
    expect(html).toContain('data-wl-target="Foo"');
    expect(html).toContain('contenteditable="false"');
  });
  it("shows label when present, target#heading otherwise", () => {
    expect(renderInline("[[Foo|nice]]")).toContain(">nice</a>");
    expect(renderInline("[[Foo#Setup]]")).toContain(">Foo#Setup</a>");
  });
  it("leaves non-wikilink brackets alone", () => {
    expect(renderInline("[text](url)")).toContain("<a href=");
    expect(renderInline("[local:x]")).toContain("cite-local");
  });
  it("round-trips through htmlToMarkdown exactly", () => {
    for (const md of ["[[Foo]]", "[[a/B#H|lbl]]", "x [[Foo|y]] z"]) {
      expect(htmlToMarkdown(`<p data-kind="p">${renderInline(md)}</p>`)).toBe(md);
    }
  });
  it("does not linkify inside code spans", () => {
    expect(renderInline("`[[Foo]]`")).toContain("<code>[[Foo]]</code>");
  });
});

describe("inline images (round-trip)", () => {
  it("round-trips ![alt](.media/x.png) preserving the relative path", () => {
    live.setNoteDir("work");
    const md = "![pic](.media/x.png)";
    const html = blocksToHtml(parseMarkdown(md));
    // render rewrites src to a BFF url …
    expect(html).toContain("/api/note/file?path=");
    // … but serialize writes the portable original back.
    expect(htmlToMarkdown(html)).toBe("![pic](.media/x.png)");
  });
  it("does not leak a placeholder data-src=\"uploading\" into serialized markdown", () => {
    // During paste/drop the editor inserts <img data-src="uploading" src="">
    // as a placeholder until the upload resolves. If the user saves before
    // that, the serializer must NOT write `![alt](uploading)` into the .md —
    // that would be a non-portable token on disk.
    live.setNoteDir("work");
    const html = '<p data-kind="p"><img data-src="uploading" src="" alt="pic"></p>';
    expect(htmlToMarkdown(html)).not.toContain("uploading");
    // And the img must not produce any image markdown at all:
    expect(htmlToMarkdown(html)).not.toMatch(/!\[[^\]]*\]\(/);
  });
  it("does not leak an empty src into serialized markdown", () => {
    // Same rationale: an empty src/data-src serialised as `![alt]()` is still
    // a broken image, so skip it too.
    live.setNoteDir("work");
    const html = '<p data-kind="p"><img src="" alt="pic"></p>';
    expect(htmlToMarkdown(html)).not.toMatch(/!\[[^\]]*\]\(/);
  });
});

describe("inline images (round-trip, width percent suffix {N%})", () => {
  it("round-trips `![alt](.media/x.png){50%}` byte-identical", () => {
    live.setNoteDir("work");
    const md = "![pic](.media/x.png){50%}";
    expect(editorRoundTrip(md)).toBe(md);
    // Reload stability: a second pass is still byte-identical.
    expect(editorRoundTrip(editorRoundTrip(md))).toBe(md);
  });
  it("size suffix keeps `data-src` as the bare path (resolver invariant)", () => {
    live.setNoteDir("work");
    const md = "![pic](.media/x.png){50%}";
    const html = blocksToHtml(parseMarkdown(md));
    // Portable original rides on data-src unchanged (the resolver reads THIS).
    expect(html).toContain('data-src=".media/x.png"');
    // And the BFF-routed fetchable src is still emitted.
    expect(html).toContain("/api/note/file?path=");
    // Width + round-trip carrier.
    expect(html).toContain('data-size="50%"');
    expect(html).toContain('style="width:50%"');
    // The brace text MUST NOT have been folded into data-src.
    expect(html).not.toContain('data-src=".media/x.png{50%}"');
  });
  it("viewer chip round-trips `![s](a.xlsx){50%}`", () => {
    live.setNoteDir("work");
    const md = "![sheet](.media/a.xlsx){50%}";
    expect(editorRoundTrip(md)).toBe(md);
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain('class="fileembed"');
    expect(html).toContain('data-size="50%"');
    expect(html).toContain('data-file-src=".media/a.xlsx"');
  });
  it("pdf chip round-trips with size suffix", () => {
    live.setNoteDir("work");
    const md = "![doc](.media/a.pdf){50%}";
    expect(editorRoundTrip(md)).toBe(md);
    const html = blocksToHtml(parseMarkdown(md));
    // The span wrapper carries data-size (serializer reads it from there,
    // not from the inner chip; see spec section 4.1 + the widget-leak guard).
    expect(html).toContain('class="pdfembed"');
    expect(html).toContain('data-size="50%"');
    expect(html).toContain('data-file-src=".media/a.pdf"');
    expect(html).toContain('<a class="fileembed"');
  });
  it("guard: img with invalid `data-size` serializes without suffix", () => {
    live.setNoteDir("work");
    // Hand-built DOM: data-size is bogus, so the sizeSuffix guard must
    // reject it and the serializer must drop the suffix entirely.
    const html =
      '<p data-kind="p"><img data-src="x.png" src="/api/note/file?path=x.png"' +
      ' alt="pic" data-size="bogus" style="width:bogus"></p>';
    expect(htmlToMarkdown(html)).toBe("![pic](x.png)");
  });
  it("guard: chip with invalid `data-size` serializes without suffix", () => {
    const html =
      '<p data-kind="p"><a class="fileembed" data-file-src="a.xlsx"' +
      ' data-file-alt="sheet" data-size="bogus">a.xlsx</a></p>';
    expect(htmlToMarkdown(html)).toBe("![sheet](a.xlsx)");
  });
  it("alt-edit keeps the suffix", () => {
    live.setNoteDir("work");
    const md = "![pic](.media/x.png){50%}";
    const rendered = blocksToHtml(parseMarkdown(md));
    // Simulate a user editing the alt text. The size carrier (data-size) must
    // still round-trip the suffix on save.
    const edited = rendered.replace('alt="pic"', 'alt="different"');
    expect(htmlToMarkdown(edited)).toBe("![different](.media/x.png){50%}");
  });
  it("out-of-range `{150%}` does not consume the brace text in the live editor", () => {
    live.setNoteDir("");
    const md = "![pic](x.png){150%}";
    const html = blocksToHtml(parseMarkdown(md));
    // No size was emitted; the plain img stays plain.
    expect(html).not.toContain("data-size");
    expect(html).not.toContain('style="width:');
    // The brace text stays literal (same contract as the marked pipeline:
    // brace text on out-of-range is part of the prose, not the image).
    expect(htmlToMarkdown(html)).toBe(md);
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("no-suffix image still round-trips (regression: bare `![alt](src)`)", () => {
    live.setNoteDir("work");
    const md = "![pic](.media/x.png)";
    expect(editorRoundTrip(md)).toBe(md);
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).not.toContain("data-size");
    expect(html).not.toContain('style="width:');
  });
});

describe("viewer-file embeds (.xlsx/.xls/.pdf, round-trip)", () => {
  it("renders a fileembed chip instead of an <img> for viewer extensions", () => {
    live.setNoteDir("work");
    const html = blocksToHtml(parseMarkdown("![Budget](.media/budget.xlsx)"));
    expect(html).toContain('class="fileembed"');
    expect(html).toContain('data-file-src=".media/budget.xlsx"');
    expect(html).not.toContain("<img");
  });
  it("round-trips ![alt](ref.xlsx) preserving the exact spelling", () => {
    live.setNoteDir("work");
    const md = "![Budget](.media/budget.pdf)";
    expect(htmlToMarkdown(blocksToHtml(parseMarkdown(md)))).toBe(md);
  });
  it("round-trips alt-less refs and bare filenames", () => {
    live.setNoteDir("");
    expect(htmlToMarkdown(blocksToHtml(parseMarkdown("![](report.xls)")))).toBe("![](report.xls)");
  });
  it("alt-less pdf ref round-trips through the span path", () => {
    live.setNoteDir("");
    expect(htmlToMarkdown(blocksToHtml(parseMarkdown("![](report.pdf)")))).toBe("![](report.pdf)");
  });
  it("still renders real images as <img>", () => {
    live.setNoteDir("work");
    const html = blocksToHtml(parseMarkdown("![pic](.media/x.png)"));
    expect(html).toContain("<img");
    expect(html).not.toContain("fileembed");
  });

  // HC-66: PDF inline view. The renderer wraps the chip in a
  // <span class="pdfembed"> placeholder so PdfInlineEmbed can mount into
  // it via the app-frame MutationObserver. The serializer reads
  // `data-file-src` from the SPAN (never descends), which is why the
  // nested fileembed chip must not double-emit the ref.
  it("renders a span.pdfembed wrapper with the chip nested inside for .pdf refs", () => {
    live.setNoteDir("work");
    const html = blocksToHtml(parseMarkdown("![Budget](.media/budget.pdf)"));
    expect(html).toContain('class="pdfembed"');
    expect(html).toContain('data-file-src=".media/budget.pdf"');
    expect(html).toContain('data-file-alt="Budget"');
    expect(html).toContain('<a class="fileembed"');
    expect(html).toContain('data-file-url=');   // resolved BFF URL (presentation only)
    expect(html).toContain('contenteditable="false"');
  });
  it("resolves data-file-url against the current note dir (BFF URL, never serialized)", () => {
    live.setNoteDir("work");
    const html = blocksToHtml(parseMarkdown("![x](.media/x.pdf)"));
    expect(html).toContain('data-file-url="/api/note/file?path=work%2F.media%2Fx.pdf"');
    // round-trip is still byte-identical (data-file-url is never read by serializer)
    expect(htmlToMarkdown(html)).toBe("![x](.media/x.pdf)");
  });
  it("pdfembed span serializer never descends into children (data-file-src is the source of truth)", () => {
    // Hand-built DOM: span with a nested <strong> (NOT a chip) and the
    // nested fileembed chip the renderer emits. The serializer must emit
    // only `![alt](src)` from data-file-src and never descend — descent
    // would either duplicate the ref (chip branch) or leak "NOT_SERIALIZED"
    // (generic walk). This pins the order invariant: span branch fires
    // before the nested case "a" chip branch and before generic descent.
    const html = '<span class="pdfembed" data-file-src="x.pdf" data-file-alt="A">' +
      '<strong>NOT_SERIALIZED</strong>' +
      '<a class="fileembed" data-file-src="x.pdf" data-file-alt="A">x.pdf</a>' +
      '</span>';
    const md = htmlToMarkdown(`<p data-kind="p">${html}</p>`);
    expect(md).toBe("![A](x.pdf)");
    expect(md).not.toContain("NOT_SERIALIZED");
  });
  it("plain-text link [text](file.pdf) stays an ordinary anchor (regression guard for the documented limitation)", () => {
    live.setNoteDir("work");
    const md = "[Budget](.media/budget.pdf)";
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain("<a href=");
    expect(html).not.toContain("pdfembed");
    expect(html).not.toContain("fileembed");
    expect(htmlToMarkdown(html)).toBe(md);
  });
  it(".xlsx/.xls stay chip-only (no span.pdfembed wrap)", () => {
    live.setNoteDir("work");
    const html = blocksToHtml(parseMarkdown("![Budget](.media/budget.xlsx)"));
    expect(html).not.toContain("pdfembed");
    expect(html).toContain('class="fileembed"');
    expect(html).toContain('data-file-src=".media/budget.xlsx"');
  });
  it(".csv stays chip-only and round-trips byte-identically", () => {
    live.setNoteDir("");
    const md = "![data](a.csv)";
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain('class="fileembed"');
    expect(html).toContain('data-file-src="a.csv"');
    expect(html).not.toContain("pdfembed");
    expect(html).not.toContain("<img");
    expect(htmlToMarkdown(html)).toBe(md);
  });
});

// The exact editor round-trip LiveEditor performs: parse -> render ->
// serialize (blocksToHtml -> htmlToMarkdown). Math + mermaid must survive it
// byte-identical so a saved, reloaded, edited note never drifts.
function editorRoundTrip(md: string): string {
  return htmlToMarkdown(blocksToHtml(parseMarkdown(md)));
}

describe("columns blocks (```columns fences)", () => {
  const COLS = "```columns\nleft\n||\nright\n```";
  it("parses a columns fence as its own atomic block kind", () => {
    expect(parseMarkdown(COLS)).toEqual<Block[]>([
      { kind: "columns", text: "left\n||\nright" },
    ]);
  });
  it("renders a non-editable div.md-columns with the source on data-src", () => {
    const html = blocksToHtml(parseMarkdown(COLS));
    expect(html).toContain('class="md-columns"');
    expect(html).toContain('data-kind="columns"');
    expect(html).toContain('data-src="left');
    expect(html).toContain('contenteditable="false"');
    // two inner column divs
    expect((html.match(/class="md-col"/g) ?? []).length).toBe(2);
  });
  it("serializes the fence back byte-identical (flat parse->render->serialise)", () => {
    expect(editorRoundTrip(COLS)).toBe(COLS);
    // double-pass stability (reload after save)
    expect(editorRoundTrip(editorRoundTrip(COLS))).toBe(COLS);
  });
  it("serializes from data-src even after the column children are swapped (widget-leak guard)", () => {
    // Hand-built DOM mirrors the mermaid/plot widget-leak guard: the
    // serializer reads data-src only and never descends into the rendered
    // .md-col children. The swapped child must NOT leak into the output.
    // Newlines are stored literally in data-src (escapeAttr does not touch
    // \n; the browser preserves them in attribute values).
    const html =
      '<div class="md-columns" data-kind="columns" ' +
      'data-src="left\n||\nright" contenteditable="false">SWAPPED</div>';
    expect(htmlToMarkdown(html)).toBe(COLS);
    expect(htmlToMarkdown(html)).not.toContain("SWAPPED");
  });
  it("a columns fence with blank lines inside stays one atomic block and round-trips", () => {
    const md = "```columns\nleft\n\nblank\n||\n\nright\n```";
    expect(parseMarkdown(md)).toEqual<Block[]>([
      { kind: "columns", text: "left\n\nblank\n||\n\nright" },
    ]);
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("the || separator is preserved verbatim in the data-src carrier", () => {
    const html = blocksToHtml(parseMarkdown(COLS));
    // The host carries the exact body; the split happens at render time only.
    expect(html).toContain("||");
    // And re-serialised: the fence re-emits the carrier unchanged.
    expect(htmlToMarkdown(html)).toBe(COLS);
  });
  it("sized images inside columns survive round-trip", () => {
    const md = "```columns\nleft with ![p](x.png){50%}\n||\nright\n```";
    const blocks = parseMarkdown(md);
    expect(blocks).toEqual<Block[]>([
      { kind: "columns", text: "left with ![p](x.png){50%}\n||\nright" },
    ]);
    const html = blocksToHtml(blocks);
    // data-src carries the suffix verbatim (no parsing/rewriting of column body)
    expect(html).toContain("data-src=\"left with ![p](x.png){50%}");
    // the inner col contains the rendered img with the size carrier
    expect(html).toContain('<div class="md-col">');
    expect(html).toContain('data-size="50%"');
    // round-trip is byte-identical
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a columns fence between prose round-trips", () => {
    const md = "# Title\n\n```columns\na\n||\nb\n```\n\nAfter.";
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a bare || line in a paragraph stays paragraph text (no collision)", () => {
    const md = "paragraph with || inside";
    expect(parseMarkdown(md)).toEqual<Block[]>([
      { kind: "p", text: "paragraph with || inside" },
    ]);
    expect(editorRoundTrip(md)).toBe(md);
  });
});

describe("block math ($$…$$, KaTeX)", () => {
  it("flat $$…$$ on one line parses as a math block", () => {
    expect(parseMarkdown("$$E=mc^2$$")).toEqual<Block[]>([
      { kind: "math", text: "E=mc^2", form: "flat" },
    ]);
  });
  it("lined $$ sentinels on their own lines parse as a math block", () => {
    expect(parseMarkdown("$$\nE=mc^2\n$$")).toEqual<Block[]>([
      { kind: "math", text: "E=mc^2", form: "lined" },
    ]);
  });
  it("renders KaTeX display HTML with data-latex + data-form, non editable", () => {
    const html = blocksToHtml(parseMarkdown("$$E=mc^2$$"));
    expect(html).toContain('data-kind="math"');
    expect(html).toContain('data-latex="E=mc^2"');
    expect(html).toContain('data-form="flat"');
    expect(html).toContain('contenteditable="false"');
    expect(html).toContain("katex-display");
  });
  it("serializes flat and lined spellings back byte-identical", () => {
    expect(editorRoundTrip("$$E=mc^2$$")).toBe("$$E=mc^2$$");
    expect(editorRoundTrip("$$\n\\int_0^1 x\\,dx\n$$")).toBe("$$\n\\int_0^1 x\\,dx\n$$");
  });
  it("round-trips multi-line latex with alignment and escapes", () => {
    const md = "$$\na & = b \\\\\nc & = d\n$$";
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a math block between prose survives a full cycle (reload stability)", () => {
    const md = "Intro\n\n$$E=mc^2$$\n\nOutro";
    expect(editorRoundTrip(editorRoundTrip(md))).toBe(md);
  });
  it("lone or unclosed $$ stays a paragraph", () => {
    expect(parseMarkdown("$$")).toEqual([{ kind: "p", text: "$$" }]);
    expect(parseMarkdown("cost $$5 now")).toEqual([{ kind: "p", text: "cost $$5 now" }]);
    expect(parseMarkdown("$$\nE=mc^2")).toEqual([{ kind: "p", text: "$$\nE=mc^2" }]);
  });
  it("invalid latex renders an in-band error, not a crash, and still round-trips", () => {
    const md = "$$\\notacommand{$$";
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain("katex-error");
    expect(editorRoundTrip(md)).toBe(md);
  });
});

describe("inline math ($…$)", () => {
  it("renders a katex chip carrying the exact latex in data-latex", () => {
    const html = renderInline("see $E=mc^2$ now");
    expect(html).toContain('class="math-inline"');
    expect(html).toContain('data-latex="E=mc^2"');
    expect(html).toContain('contenteditable="false"');
    expect(html).toContain("katex");
  });
  it("round-trips exactly inside a paragraph (and a heading)", () => {
    expect(editorRoundTrip("Mass $m$ and energy $E=mc^2$ relate"))
      .toBe("Mass $m$ and energy $E=mc^2$ relate");
    expect(editorRoundTrip("## The $\\alpha$ section"))
      .toBe("## The $\\alpha$ section");
  });
  it("edge-space and currency prose stay literal", () => {
    expect(renderInline("I have $5 and $6")).not.toContain("math-inline");
    expect(renderInline("$ spaced $")).not.toContain("math-inline");
    expect(renderInline("no closing $ dollar")).not.toContain("math-inline");
  });
  it("inline math inside a list item round-trips", () => {
    expect(editorRoundTrip("- energy $E=mc^2$ - mass $m$"))
      .toBe("- energy $E=mc^2$ - mass $m$");
  });
  it("inline $$...$$ renders a single chip with no stray dollars and round-trips", () => {
    const html = renderInline("text $$E=mc^2$$ tail");
    expect(html.match(/class="math-inline"/g)?.length).toBe(1);
    expect(html).toContain('data-dollars="2"');
    // one chip directly between the words: no stray $ before or after it
    expect(html).toContain('text <span class="math-inline"');
    expect(html).toContain("</span> tail");
    const md = "text $$E=mc^2$$ tail";
    expect(htmlToMarkdown(`<p data-kind="p">${renderInline(md)}</p>`)).toBe(md);
    // the flat-block-mid-paragraph shape (B5): soft newline, still one chip
    expect(editorRoundTrip("Some text\n$$E=mc^2$$")).toBe("Some text\n$$E=mc^2$$");
  });
  it("pure-amount $100$ stays literal", () => {
    expect(renderInline("between $100$ and $200$")).not.toContain("math-inline");
    expect(editorRoundTrip("between $100$ and $200$")).toBe("between $100$ and $200$");
  });
  it("renders mid-sentence $$ math spanning lines", () => {
    const md = "the derivative is $$\nf'(x) = 2x\n$$, writing it down";
    const html = blocksToHtml(parseMarkdown(md));
    expect(html).toContain("katex");       // chip rendered
    expect(html).not.toContain("$$");      // delimiters consumed
    expect(editorRoundTrip(md)).toBe(md);  // data-latex keeps newlines -> byte-identical
  });
  it("still renders well-formed lined block math", () => {
    // own-line $$ blocks must be unaffected (parseMathChunk handles those)
    const md = "$$\nE=mc^2\n$$";
    expect(blocksToHtml(parseMarkdown(md))).toContain("katex");
    expect(editorRoundTrip(md)).toBe(md);
  });
});

describe("mermaid blocks (```mermaid fences)", () => {
  const MMD = "```mermaid\ngraph TD; A-->B\n```";
  it("parses a mermaid fence as its own atomic block kind", () => {
    expect(parseMarkdown(MMD)).toEqual<Block[]>([
      { kind: "mermaid", text: "graph TD; A-->B" },
    ]);
  });
  it("renders a non-editable div.mermaid with the source on data-src", () => {
    const html = blocksToHtml(parseMarkdown(MMD));
    expect(html).toContain('class="mermaid"');
    expect(html).toContain('data-kind="mermaid"');
    // The shared escape helper escapes "<" and ">" in attribute values too.
    expect(html).toContain('data-src="graph TD; A--&gt;B"');
    expect(html).toContain('contenteditable="false"');
    // the raw source stays visible until mermaid swaps the SVG in
    expect(html).toContain(">graph TD; A--&gt;B</div>");
  });
  it("serializes the fence back byte-identical (flat parse->render->serialise)", () => {
    expect(editorRoundTrip(MMD)).toBe(MMD);
  });
  it("serializes from data-src even after mermaid replaced the children with SVG", () => {
    const html =
      '<div class="mermaid" data-kind="mermaid" data-src="graph TD; A-->B" ' +
      'contenteditable="false" data-rendered=""><svg><g>B</g></svg></div>';
    expect(htmlToMarkdown(html)).toBe(MMD);
  });
  it("multi-line diagram source round-trips", () => {
    const md = "```mermaid\ngraph TD;\nA-->B\nB-->C\n```";
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a mermaid fence between prose round-trips", () => {
    const md = "# Title\n\n" + MMD + "\n\nAfter.";
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("plain ``` fences are still code blocks (no regression)", () => {
    expect(parseMarkdown("```\nplain\n```")).toEqual([{ kind: "code", text: "plain" }]);
    expect(parseMarkdown("```python\nx = 1\n```")).toEqual([
      { kind: "p", text: "```python\nx = 1\n```" },
    ]);
  });
});

describe("plot blocks (```plot fences)", () => {
  const PLOT = '```plot\n{ "data": [ { "fn": "x^2" } ] }\n```';
  it("parses a plot fence as its own atomic block kind", () => {
    expect(parseMarkdown(PLOT)).toEqual<Block[]>([
      { kind: "plot", text: '{ "data": [ { "fn": "x^2" } ] }' },
    ]);
  });
  it("renders a non-editable div.plot with the source on data-src", () => {
    const html = blocksToHtml(parseMarkdown(PLOT));
    expect(html).toContain('class="plot"');
    expect(html).toContain('data-kind="plot"');
    expect(html).toContain("contenteditable=\"false\"");
  });
  it("serializes from data-src even after plot replaced the children with SVG", () => {
    const html =
      '<div class="plot" data-kind="plot" data-src="{ &quot;data&quot;: [] }">SVG</div>';
    expect(htmlToMarkdown(html)).toBe('```plot\n{ "data": [] }\n```');
  });
  it("a plot fence between prose round-trips", () => {
    const md = "intro\n\n" + PLOT + "\n\noutro";
    expect(htmlToMarkdown(blocksToHtml(parseMarkdown(md)))).toBe(md);
  });
  it("a plot fence with blank lines inside stays one atomic block and round-trips", () => {
    const md = '```plot\n{\n\n"data": []\n}\n```';
    expect(parseMarkdown(md)).toEqual<Block[]>([{ kind: "plot", text: '{\n\n"data": []\n}' }]);
    expect(htmlToMarkdown(blocksToHtml(parseMarkdown(md)))).toBe(md);
  });
  it("prose followed by a complete plot fence (no blank line) splits into p + plot", () => {
    expect(parseMarkdown("intro\n" + PLOT)).toEqual<Block[]>([
      { kind: "p", text: "intro" },
      { kind: "plot", text: '{ "data": [ { "fn": "x^2" } ] }' },
    ]);
  });
});

describe("blank-line-aware atomic regions (chunking)", () => {
  it("a $$ block with a blank line inside parses as one math block and round-trips", () => {
    const md = "$$\nE=mc^2\n\nF=ma\n$$";
    expect(parseMarkdown(md)).toEqual<Block[]>([
      { kind: "math", text: "E=mc^2\n\nF=ma", form: "lined" },
    ]);
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a mermaid fence with blank lines inside stays one atomic block and round-trips", () => {
    const md = "```mermaid\ngraph TD\n\nA-->B\n```";
    expect(parseMarkdown(md)).toEqual<Block[]>([
      { kind: "mermaid", text: "graph TD\n\nA-->B" },
    ]);
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a bare code fence with a blank line inside round-trips byte-identically", () => {
    const md = "```\na\n\nb\n```";
    expect(parseMarkdown(md)).toEqual<Block[]>([{ kind: "code", text: "a\n\nb" }]);
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("an unclosed fence keeps today's paragraph chunking", () => {
    expect(parseMarkdown("```\nfoo\n\nbar")).toEqual<Block[]>([
      { kind: "p", text: "```\nfoo" },
      { kind: "p", text: "bar" },
    ]);
    expect(parseMarkdown("$$\nE=mc^2\n\nmore text")).toEqual<Block[]>([
      { kind: "p", text: "$$\nE=mc^2" },
      { kind: "p", text: "more text" },
    ]);
  });
  it("prose followed by a complete mermaid fence (no blank line) splits into p + mermaid", () => {
    expect(parseMarkdown("intro\n```mermaid\ngraph TD; A-->B\n```")).toEqual<Block[]>([
      { kind: "p", text: "intro" },
      { kind: "mermaid", text: "graph TD; A-->B" },
    ]);
  });
});

describe("math + mermaid smoke (HC-62 note shape)", () => {
  it("a note with $$E=mc^2$$, inline math and a mermaid fence round-trips exactly", () => {
    const md = [
      "# Math note",
      "",
      "Energy is $E=mc^2$ inline.",
      "",
      "$$E=mc^2$$",
      "",
      "$$",
      "\\alpha + \\beta = \\gamma",
      "$$",
      "",
      "```mermaid",
      "graph TD; A-->B",
      "```",
      "",
      "Done.",
    ].join("\n");
    expect(editorRoundTrip(md)).toBe(md);
    // And a second pass (the reload after save) is stable too.
    expect(editorRoundTrip(editorRoundTrip(md))).toBe(md);
  });
});

// ---------------------------------------------------------------------------
// New unification cases (plan Task 6, step 1).
// ---------------------------------------------------------------------------

describe("unification — case-insensitive fence detection", () => {
  it("detects ```MERMAID as a mermaid block and keeps the spelling", () => {
    expect(parseMarkdown("```MERMAID\ngraph TD; A-->B\n```")).toEqual<Block[]>([
      { kind: "mermaid", text: "graph TD; A-->B", lang: "MERMAID" },
    ]);
  });
  it("round-trips a ```MERMAID fence byte-identically", () => {
    const md = "```MERMAID\ngraph TD; A-->B\n```";
    expect(editorRoundTrip(md)).toBe(md);
    expect(editorRoundTrip(editorRoundTrip(md))).toBe(md);
  });
  it("the same for ```PLOT and ```COLUMNS", () => {
    const plot = "```PLOT\n{ \"data\": [] }\n```";
    expect(parseMarkdown(plot)).toEqual<Block[]>([
      { kind: "plot", text: '{ "data": [] }', lang: "PLOT" },
    ]);
    expect(editorRoundTrip(plot)).toBe(plot);
    const cols = "```COLUMNS\nleft\n||\nright\n```";
    expect(parseMarkdown(cols)).toEqual<Block[]>([
      { kind: "columns", text: "left\n||\nright", lang: "COLUMNS" },
    ]);
    expect(editorRoundTrip(cols)).toBe(cols);
  });
  it("a lowercase fence keeps the plain block shape (no extra carrier)", () => {
    expect(parseMarkdown("```mermaid\ngraph TD; A-->B\n```")).toEqual<Block[]>([
      { kind: "mermaid", text: "graph TD; A-->B" },
    ]);
  });
  it("the fence keyword rides on data-lang, the body on data-src", () => {
    const html = blocksToHtml(parseMarkdown("```MERMAID\ngraph TD; A-->B\n```"));
    expect(html).toContain('data-lang="MERMAID"');
    expect(html).toContain('data-src="graph TD; A--&gt;B"');
  });
});

describe("unification — multiline $$…$$ chip (klad trim branch)", () => {
  it("accepts a $$ chip with edge whitespace and trims it for the KaTeX render", () => {
    const html = renderInline("value $$ x $$ here");
    expect(html).toContain('class="math-inline"');
    expect(html).toContain('data-latex=" x "');   // the carrier keeps the raw text
    expect(html).toContain("katex");
    expect(htmlToMarkdown(`<p data-kind="p">${html}</p>`)).toBe("value $$ x $$ here");
  });
  it("keeps currency prose literal (the closing $$ may not be followed by a digit)", () => {
    expect(renderInline("costs $$5 and $$6")).not.toContain("math-inline");
  });
  it("a blank line inside the chip no longer splits the paragraph", () => {
    // The live editor's known limitation (its own ponytail comment): a blank
    // line inside a $$ chip cut the paragraph in two, so the chip rendered as
    // literal text. The chunker keeps the chip region whole now.
    const md = "the derivative is $$\nf'(x) = 2x\n\n$$, writing it down";
    const html = blocksToHtml(parseMarkdown(md));
    expect((html.match(/class="math-inline"/g) ?? []).length).toBe(1);
    expect(html).toContain('data-dollars="2"');
    expect(editorRoundTrip(md)).toBe(md);
  });
  it("a chip with a blank line inside is one paragraph, not two", () => {
    const md = "the derivative is $$\nf'(x) = 2x\n\n$$, writing it down";
    expect(parseMarkdown(md)).toHaveLength(1);
  });
});
