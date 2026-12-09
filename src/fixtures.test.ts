// The conformance corpus: schets asserts its own fixture file.
//
// fixtures/grammar.json is also the PDF-parity contract — private-console's
// tests/test_pdf_render_grammar.py reads it from
// frontend/node_modules/schets/fixtures/grammar.json and asserts the Python
// mirrors (_IMG_WIDTH_RE, _WIKILINK_LOCAL_RE, _CUSTOM_FENCE_OPEN_RE,
// _COL_SPLIT_RE, _MATH_AMOUNT_RE, the safe-subset fn compiler, _CURVE_COLORS)
// agree on every entry. One grammar, all renderers.
//
// The fence + columns entries are asserted against the RENDER arm's output
// (createRenderer), not against a private copy of its regexes: render.ts owns
// the fence-open tokenizers and the columns split, and the corpus must pin the
// grammar the renderer really uses. The live arm is cross-checked on the
// positive entries, so both arms stay on one grammar.
//
// Schema v1: the corpus key for a wikilink heading is `head`; the module
// field is `heading` (the corpus predates the module's field name).

/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import grammarRaw from "../fixtures/grammar.json?raw";
import {
  CITE_RE,
  CURVE_COLORS,
  IMG_SIZE_RE,
  PURE_AMOUNT_RE,
  safeSubsetCompiler,
} from "./grammar.js";
import { matchWikilink } from "./wikilinks.js";
import { createRenderer } from "./render.js";
import { createLiveMarkdown } from "./live.js";

interface ImgSizeCase {
  input: string;
  match: boolean;
  alt?: string;
  src?: string;
  pct?: string;
}
interface WikilinkCase {
  input: string;
  match: boolean;
  target?: string;
  head?: string | null;
  label?: string | null;
}
interface CitationCase {
  input: string;
  match: boolean;
  kind?: string;
  id?: string;
}
interface FenceCase {
  input: string;
  match: boolean;
  /** The fence keyword this entry opens; null on a negative entry. */
  kind: string | null;
}
interface ColumnsCase {
  lines: string[];
  parts: number;
}
interface AmountCase {
  input: string;
  match: boolean;
}
interface PlotCase {
  expr: string;
  compiles: boolean;
}
interface Corpus {
  version: number;
  imgSize: ImgSizeCase[];
  wikilink: WikilinkCase[];
  citation: CitationCase[];
  fenceOpen: FenceCase[];
  columnsSplit: ColumnsCase[];
  mathAmount: AmountCase[];
  plotToken: PlotCase[];
  curveColors: string[];
}

const corpus = JSON.parse(grammarRaw) as Corpus;

const SECTIONS = [
  "imgSize",
  "wikilink",
  "citation",
  "fenceOpen",
  "columnsSplit",
  "mathAmount",
  "plotToken",
] as const;

/** The host div each fence keyword renders to (render.ts). */
const HOST_CLASS: Record<string, string> = {
  mermaid: "mermaid",
  plot: "plot",
  columns: "md-columns",
};

/** A fence body per keyword — the body must not contain a closing fence. */
const FENCE_BODY: Record<string, string> = {
  mermaid: "graph TD; A-->B",
  plot: '{"data":[{"fn":"x^2"}]}',
  columns: "a\n||\nb",
};

/** The complete fence source for an opener line + its keyword. */
function fenceSource(input: string, kind: string | null): string {
  const body = kind && FENCE_BODY[kind] ? FENCE_BODY[kind] : "body";
  return input + "\n" + body + "\n```";
}

const { renderMarkdown } = createRenderer();

const live = createLiveMarkdown({
  resolveImageSrc: (src) => src,
  isViewerPath: () => false,
  viewerKind: () => "",
});

/** Count the columns a rendered columns fence produced. */
function columnCount(html: string): number {
  return (html.match(/<div class="md-col">/g) ?? []).length;
}

describe("fixtures/grammar.json", () => {
  it("is schema v1 with every section populated", () => {
    expect(corpus.version).toBe(1);
    for (const section of SECTIONS) {
      expect(corpus[section].length, section).toBeGreaterThanOrEqual(5);
      expect(corpus[section].length, section).toBeLessThanOrEqual(10);
    }
    expect(corpus.curveColors).toHaveLength(10);
  });
});

describe("imgSize", () => {
  it("matches the sized-image token and captures alt, src and pct", () => {
    for (const c of corpus.imgSize) {
      const m = IMG_SIZE_RE.exec(c.input);
      expect(m !== null, c.input).toBe(c.match);
      if (!c.match || !m) continue;
      expect(m[1], c.input).toBe(c.alt);
      expect(m[2], c.input).toBe(c.src);
      expect(m[3], c.input).toBe(c.pct);
    }
  });
});

describe("wikilink", () => {
  it("matches the wikilink grammar and captures target, head and label", () => {
    for (const c of corpus.wikilink) {
      const wl = matchWikilink(c.input);
      expect(wl !== null, c.input).toBe(c.match);
      if (!c.match || !wl) continue;
      expect(wl.target, c.input).toBe(c.target);
      expect(wl.heading, c.input).toBe(c.head ?? null);
      expect(wl.label, c.input).toBe(c.label ?? null);
    }
  });
});

describe("citation", () => {
  it("matches the citation grammar and captures kind and id", () => {
    for (const c of corpus.citation) {
      CITE_RE.lastIndex = 0;
      const m = CITE_RE.exec(c.input);
      expect(m !== null, c.input).toBe(c.match);
      if (!c.match || !m) continue;
      expect(m[1], c.input).toBe(c.kind);
      expect(m[2], c.input).toBe(c.id);
    }
  });
});

describe("fenceOpen", () => {
  it("opens mermaid|plot|columns fences, case-insensitively (render arm)", () => {
    for (const c of corpus.fenceOpen) {
      const html = renderMarkdown(fenceSource(c.input, c.kind));
      if (c.match) {
        expect(c.kind, c.input).not.toBeNull();
        expect(html, c.input).toContain('class="' + HOST_CLASS[c.kind!] + '"');
      } else {
        // A negative entry opens no custom fence at all.
        for (const cls of Object.values(HOST_CLASS)) {
          expect(html, c.input).not.toContain('class="' + cls + '"');
        }
      }
    }
  });

  it("detects the same fence keyword in the live arm", () => {
    for (const c of corpus.fenceOpen) {
      if (!c.match || !c.kind) continue;
      expect(
        live.detectBlockKind(fenceSource(c.input, c.kind)),
        c.input,
      ).toBe(c.kind);
    }
  });
});

describe("columnsSplit", () => {
  it("splits the columns body on ||-only lines (render arm)", () => {
    for (const c of corpus.columnsSplit) {
      const md = "```columns\n" + c.lines.join("\n") + "\n```";
      expect(columnCount(renderMarkdown(md)), c.lines.join(" | ")).toBe(c.parts);
    }
  });

  it("splits the columns body the same way in the live arm", () => {
    for (const c of corpus.columnsSplit) {
      const md = "```columns\n" + c.lines.join("\n") + "\n```";
      const html = live.blocksToHtml(live.parseMarkdown(md));
      expect(columnCount(html), c.lines.join(" | ")).toBe(c.parts);
    }
  });
});

describe("mathAmount", () => {
  it("accepts pure amounts and rejects everything else", () => {
    for (const c of corpus.mathAmount) {
      expect(PURE_AMOUNT_RE.test(c.input), c.input).toBe(c.match);
    }
  });
});

describe("plotToken", () => {
  it("compiles the safe subset over x and y", () => {
    for (const c of corpus.plotToken) {
      const fn = safeSubsetCompiler.compile(c.expr, ["x", "y"]);
      expect(fn === null, c.expr).toBe(!c.compiles);
    }
  });
});

describe("curveColors", () => {
  it("deep-equals the grammar palette", () => {
    expect(corpus.curveColors).toEqual([...CURVE_COLORS]);
  });
});
