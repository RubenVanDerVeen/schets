// The renderer: markdown → sanitised HTML. One grammar (./grammar) owns the
// regexes; the chips, fences and math extensions are ported from
// private-console (read-only port source) frontend/src/lib/markdown.ts, with
// klad's src/render.ts as the divergence reference for the multiline-$$
// branch and the yaml-frontmatter table.
//
// Everything is renderer-scoped: the marked instance, the extension set and
// the 500-entry render cache. Two hosts inject their own URL scheme through
// `opts.resolveImageSrc`; the syntax itself (citation + wikilink chips,
// math, columns, mermaid/plot fences, {N%} widths) is always on.

import { Marked, type TokenizerAndRendererExtension } from "marked";
import markedKatex from "marked-katex-extension";
import katex from "katex";
import DOMPurify from "dompurify";
import {
  IMG_SIZE_RE,
  CITE_RE,
  PURE_AMOUNT_RE,
  escapeHtml,
  escapeAttr,
} from "./grammar.js";
import { matchWikilink } from "./wikilinks.js";

export interface RenderOptions {
  /** Rewrite a markdown image `src` into a fetchable URL. Undefined ⇒ the src
   *  passes through unchanged. */
  resolveImageSrc?: (src: string, docDir: string, kind: "note" | "artifact") => string;
  /** klad-only features. `frontmatterTable` defaults off. */
  features?: { frontmatterTable?: boolean };
}

/** DOMPurify attribute union of the HC + klad lists. */
const ADD_ATTR = [
  "data-src",
  "data-size",
  "data-latex",
  "data-kind",
  "data-id",
  "data-file-src",
  "mathvariant",
  "stretchy",
  "encoding",
];

const CACHE_MAX = 500;

/** The anchored form of the shared citation grammar: one pattern (grammar
 *  owns the source), the flag form lives here. */
const CITE_ANCHORED_RE = new RegExp("^" + CITE_RE.source);

/**
 * Block extension for ` ```mermaid ` fences: emits the shared diagram host
 * `<div class="mermaid" data-src="...">source</div>`. The sanitised source
 * rides in `data-src`, so a failed render degrades to visible text.
 */
const mermaidExtension: TokenizerAndRendererExtension = {
  name: "mermaid",
  level: "block",
  start(src: string) {
    // `i`: ```Mermaid renders too (render surface is lenient).
    return src.match(/^```mermaid[ \t]*$/mi)?.index;
  },
  tokenizer(src: string) {
    const m = /^```mermaid[ \t]*\n([\s\S]*?)\n```/i.exec(src);
    if (m) {
      return { type: "mermaid", raw: m[0], text: m[1] };
    }
    return undefined;
  },
  renderer(token) {
    const src = String(token.text ?? "");
    return `<div class="mermaid" data-src="${escapeAttr(src)}">${escapeHtml(src)}</div>`;
  },
};

/**
 * Block extension for ` ```plot ` fences: emits the shared plot host
 * `<div class="plot" data-src="...">source</div>`. The content is
 * function-plot options JSON, passed through verbatim.
 */
const plotExtension: TokenizerAndRendererExtension = {
  name: "plot",
  level: "block",
  start(src: string) {
    return src.match(/^```plot[ \t]*$/mi)?.index;
  },
  tokenizer(src: string) {
    const m = /^```plot[ \t]*\n([\s\S]*?)\n```/i.exec(src);
    if (m) {
      return { type: "plot", raw: m[0], text: m[1] };
    }
    return undefined;
  },
  renderer(token) {
    const src = String(token.text ?? "");
    return `<div class="plot" data-src="${escapeAttr(src)}">${escapeHtml(src)}</div>`;
  },
};

/**
 * Block extension for ` ```columns ` fences: splits the body on every line
 * that is exactly `||` (optional trailing spaces/tabs) and recursively parses
 * each part with the same marked instance, so cites, sized images, math and
 * the other extensions keep working inside columns. A fence with no `||`
 * degrades to a single column (graceful, no data loss).
 */
function columnsExtension(md: Marked): TokenizerAndRendererExtension {
  return {
    name: "columns",
    level: "block",
    start(src: string) {
      return src.match(/^```columns[ \t]*$/mi)?.index;
    },
    tokenizer(src: string) {
      const m = /^```columns[ \t]*\n([\s\S]*?)\n```/i.exec(src);
      if (m) {
        return { type: "columns", raw: m[0], text: m[1] };
      }
      return undefined;
    },
    renderer(token) {
      const body = String(token.text ?? "");
      const parts = body.split(/^\|\|[ \t]*$/m);
      const cols = parts
        .map((p) => `<div class="md-col">${md.parse(p, { async: false }) as string}</div>`)
        .join("");
      return `<div class="md-columns">${cols}</div>`;
    },
  };
}

/**
 * Inline extension for the citation grammar `[kind:id]`. Emits a chip anchor
 * carrying the kind/id in data-attributes; the host resolves the target on
 * click. Inline extensions don't run inside code spans/fences, so code stays
 * literal. Same grammar as backend/research.py + lib/citations.ts.
 */
const citationExtension: TokenizerAndRendererExtension = {
  name: "citation",
  level: "inline",
  start(src: string) {
    return src.indexOf("[");
  },
  tokenizer(src: string) {
    const m = CITE_ANCHORED_RE.exec(src);
    if (m) {
      return { type: "citation", raw: m[0], kind: m[1], id: m[2] };
    }
    return undefined;
  },
  renderer(token) {
    const kind = token.kind as string;
    const id = token.id as string;
    return `<a class="cite cite-${kind}" data-kind="${kind}" data-id="${escapeAttr(id)}">${kind}:${escapeAttr(id)}</a>`;
  },
};

/**
 * Inline extension for the wikilink grammar `[[target(#heading)?(|label)?]]`.
 * Emits the same chip shape as the live editor (`<a class="wl" data-wl-*>`)
 * so a note reads the same in the editor and in the rendered surface.
 */
const wikilinkExtension: TokenizerAndRendererExtension = {
  name: "wikilink",
  level: "inline",
  start(src: string) {
    return src.indexOf("[[");
  },
  tokenizer(src: string) {
    const wl = matchWikilink(src);
    if (!wl) return undefined;
    return {
      type: "wikilink",
      raw: wl.raw,
      target: wl.target,
      heading: wl.heading,
      label: wl.label,
    };
  },
  renderer(token) {
    const target = String(token.target ?? "");
    const heading = token.heading ? String(token.heading) : null;
    const label = token.label ? String(token.label) : null;
    const shown = label ?? (heading ? `${target}#${heading}` : target);
    return (
      `<a class="wl" data-wl-target="${escapeAttr(target)}"` +
      (heading ? ` data-wl-heading="${escapeAttr(heading)}"` : "") +
      (label ? ` data-wl-label="${escapeAttr(label)}"` : "") +
      `>${escapeHtml(shown)}</a>`
    );
  },
};

/**
 * Inline extension for the sized image token `![alt](src){N%}`: the width
 * suffix rides in `style` + `data-size`. Percentages outside 0 < pct <= 100
 * fall through to the plain image tokenizer so the brace text stays literal.
 */
const imageSizeExtension: TokenizerAndRendererExtension = {
  name: "imageSize",
  level: "inline",
  start(src: string) {
    return src.indexOf("![");
  },
  tokenizer(src: string) {
    const m = IMG_SIZE_RE.exec(src);
    if (!m) return undefined;
    const pct = parseFloat(m[3]);
    if (!(pct > 0 && pct <= 100)) return undefined;
    return {
      type: "imageSize",
      raw: m[0],
      alt: m[1],
      src: m[2],
      size: m[3] + "%",
    };
  },
  renderer(token) {
    const src = String(token.src);
    const alt = String(token.alt);
    const size = String(token.size);
    return (
      `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}"` +
      ` style="width:${size}" data-size="${size}">`
    );
  },
};

/**
 * Our own inline math rule, on top of (shadowing) marked-katex-extension's.
 * That extension's inline rule is looser than this one and would render
 * adjacency cases the flavour wants literal ("5$ and 6$ today", "$100$").
 * Pandoc-style guards: content has no unescaped `$`, no edge spaces for the
 * one-dollar form, the closing count matches and is not followed by a digit,
 * and pure amounts stay literal. The two-dollar form may span lines
 * (klad's branch): display math is trimmed, newlines allowed.
 */
const mathInline: TokenizerAndRendererExtension = {
  name: "mathInline",
  level: "inline",
  start(src: string) {
    // Earliest unescaped $: flags the position so marked's inline text rule
    // cannot swallow the rest of the paragraph.
    for (let i = 0; i < src.length; i++) {
      if (src[i] === "$" && (i === 0 || src[i - 1] !== "\\")) return i;
    }
    return undefined;
  },
  tokenizer(src: string) {
    const open = /^(\${1,2})/.exec(src)?.[1];
    if (!open) return undefined;
    const closeIdx = src.indexOf(open, open.length);
    if (closeIdx < 0) return undefined;
    let latex = src.slice(open.length, closeIdx);
    if (open.length === 2) {
      // Display math: pandoc-style $$ may span lines mid-paragraph.
      latex = latex.trim();
      if (latex.length === 0) return undefined;
    } else {
      if (latex.length === 0) return undefined;
      if (/\n/.test(latex)) return undefined;
      if (/^\s|\s$/.test(latex)) return undefined;
    }
    if (/\$/.test(latex.replace(/\\\$/g, ""))) return undefined;
    if (PURE_AMOUNT_RE.test(latex)) return undefined;
    if (/[0-9]/.test(src.charAt(closeIdx + open.length))) return undefined;
    return {
      type: "mathInline",
      raw: src.slice(0, closeIdx + open.length),
      latex,
      dollars: open.length,
    };
  },
  renderer(token) {
    const latex = String(token.latex ?? "");
    const dollars = Number(token.dollars ?? 1);
    return katex.renderToString(latex, { throwOnError: false, displayMode: dollars === 2 });
  },
};

const FRONTMATTER_RE = /^---[ \t]*\n([\s\S]+?)\n---[ \t]*(?:\n|$)/;
// A line is yaml-ish if it is a `key: value` line or nested/continuation
// content (indented, e.g. list items under a key). The gate keeps plain
// `--- / text / ---` hr separators rendering as before.
const YAML_LINE_RE = /^([A-Za-z_][\w-]*\s*:(\s|$)|\s)/;

/**
 * Block extension for a yaml frontmatter block: renders the key/value pairs
 * as a table. klad-only, behind `features.frontmatterTable`.
 */
const frontmatterExtension: TokenizerAndRendererExtension = {
  name: "frontmatter",
  level: "block",
  tokenizer(src: string) {
    const m = FRONTMATTER_RE.exec(src);
    if (!m) return undefined;
    const lines = m[1].split("\n");
    const hasKey = lines.some((l) => /^[A-Za-z_][\w-]*\s*:(\s|$)/.test(l));
    const ok = lines.every((line) => line === "" || YAML_LINE_RE.test(line)) && hasKey;
    if (!ok) return undefined;
    return { type: "frontmatter", raw: m[0], text: m[1] };
  },
  renderer(token) {
    const rows: Array<[string, string]> = [];
    for (const line of String(token.text ?? "").split("\n")) {
      if (/^\s/.test(line)) {
        const cont = line.trim().replace(/^- /, "");
        if (cont && rows.length > 0) rows[rows.length - 1][1] += " " + cont;
      } else {
        const m = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
        if (m) rows.push([m[1], m[2]]);
      }
    }
    const trs = rows
      .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
      .join("");
    return `<table class="frontmatter">${trs}</table>`;
  },
};

/**
 * Create a renderer: its own marked instance, extension set and 500-entry
 * render cache. `renderMarkdown` renders chat/note markdown; `renderDocMarkdown`
 * renders an artifact and rewrites its relative image srcs against the
 * artifact's directory.
 */
export function createRenderer(opts: RenderOptions = {}): {
  renderMarkdown(md: string): string;
  renderDocMarkdown(md: string, baseDir: string): string;
} {
  const md = new Marked();

  // KaTeX ($...$ inline, $$...$$ block). marked-katex owns block math only;
  // its inline rule is looser than mathInline below and would render the
  // adjacency cases the flavour wants literal, so it is stripped.
  const katexExtension = markedKatex({ throwOnError: false }) as unknown as {
    extensions: TokenizerAndRendererExtension[];
  };
  katexExtension.extensions = katexExtension.extensions.filter(
    (e) => (e as { level?: string }).level !== "inline",
  );

  md.use({
    gfm: true,
    extensions: [
      ...(opts.features?.frontmatterTable ? [frontmatterExtension] : []),
      imageSizeExtension,
      citationExtension,
      wikilinkExtension,
      mermaidExtension,
      plotExtension,
      columnsExtension(md),
    ],
  });
  md.use(katexExtension);
  // marked merges extensions last-registered-first, so this use() call comes
  // after markedKatex's to shadow its inline rule.
  md.use({ extensions: [mathInline] });

  const cache = new Map<string, string>();

  /** Render + sanitise, memoised on the raw source (500 entries, FIFO: a hit
   *  does not refresh the entry's age). */
  function renderCached(text: string): string {
    const key = text ?? "";
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const html = md.parse(key, { async: false }) as string;
    const safe = DOMPurify.sanitize(html, { ADD_ATTR });
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, safe);
    return safe;
  }

  /** Render markdown to sanitised HTML (chips for citations and wikilinks). */
  function renderMarkdown(text: string): string {
    return renderCached(text);
  }

  /** Render an artifact's markdown, rewriting relative image srcs against the
   *  artifact's directory through the injected hook. Two phases: the render
   *  is cached on the source, the rewrite runs per baseDir. */
  function renderDocMarkdown(text: string, baseDir: string): string {
    const html = renderCached(text);
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("img").forEach((img) => {
      const raw = img.getAttribute("src") ?? "";
      img.setAttribute("src", opts.resolveImageSrc?.(raw, baseDir, "artifact") ?? raw);
    });
    return DOMPurify.sanitize(doc.body.innerHTML, { ADD_ATTR });
  }

  return { renderMarkdown, renderDocMarkdown };
}
