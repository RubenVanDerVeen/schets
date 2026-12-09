// The live-editor round-trip: markdown -> blocks -> HTML -> markdown.
//
// Ported from private-console (read-only port source):
// frontend/src/lib/liveMarkdown.ts.
//
// Deltas vs the source (plan Task 6):
//   1. the module global `currentNoteDir` dies — the state lives in the
//      instance `createLiveMarkdown(hooks)` returns;
//   2. `resolveImageSrc` / `isViewerPath` / `viewerKind` arrive as hooks
//      (were imports of ./images and ./noteFiles);
//   3. `matchWikilink` comes from ./wikilinks, `SIZE_SUFFIX_RE` / `CITE_RE`
//      / the escapes from ./grammar (one grammar, all renderers);
//   4. the fence regexes are case-insensitive and the fence keyword's
//      original spelling rides on `data-lang`, so a ```MERMAID fence
//      round-trips byte-identically;
//   5. the `$$…$$` chip accepts a multiline body (klad's trim branch) and
//      the chunker keeps a chip region whole — the live editor's known
//      limitation (its own "ponytail" comment) closes here.

import katex from "katex";
import { matchWikilink } from "./wikilinks.js";
import { CITE_RE, PURE_AMOUNT_RE, SIZE_SUFFIX_RE, escapeAttr, escapeHtml } from "./grammar.js";

/** The app-side helpers the host injects (HC: images.ts + noteFiles.ts). */
export interface LiveHooks {
  resolveImageSrc: (src: string, docDir: string, kind: "note" | "artifact") => string;
  isViewerPath: (path: string) => boolean;
  viewerKind: (path: string) => string;
}

export type BlockKind =
  | "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "ul" | "ol" | "quote" | "code" | "hr" | "table"
  | "math" | "mermaid" | "plot" | "columns";

export interface Block {
  kind: BlockKind;
  text: string;
  /** math only: `flat` = `$$x$$` on one line, `lined` = $$ on their own lines.
   *  Kept so serialization writes the user's original spelling back exactly. */
  form?: "flat" | "lined";
  /** ul/ol only: each entry = item's first line (prefix-stripped) joined with
   *  `\n` to continuation lines (leading whitespace preserved). Attached ONLY
   *  when at least one item has a continuation — existing tests pin {kind,text}
   *  for item-only lists, so we keep the lightweight shape in that case. */
  items?: string[];
  /** mermaid/plot/columns only: the fence keyword as the user spelled it
   *  ("```MERMAID" → "MERMAID"). Attached ONLY when it differs from the
   *  canonical keyword, so the common case keeps its lightweight shape. */
  lang?: string;
}

/** The anchored citation form, derived from the shared grammar pattern (the
 *  /g loop form lives in grammar.ts; the inline scanner needs the anchored
 *  one — one pattern, two flag forms). */
const CITE_ANCHORED_RE = new RegExp("^" + CITE_RE.source);

/** A position in the chunker's line array. */
interface Pos {
  line: number;
  col: number;
}

export function createLiveMarkdown(hooks: LiveHooks): {
  setNoteDir(dir: string): void;
  parseMarkdown(md: string): Block[];
  blocksToHtml(blocks: Block[]): string;
  htmlToMarkdown(html: string): string;
  renderInline(src: string): string;
  blockElement(block: Block): HTMLElement;
  detectBlockKind(text: string): BlockKind;
  headingFromPrefix(line: string): BlockKind | null;
} {
  // The note directory the note being edited lives in. Instance state (the
  // source kept it in a module global).
  let currentNoteDir = "";
  const setNoteDir = (dir: string): void => {
    currentNoteDir = (dir ?? "").replace(/\/+$/, "");
  };

  // A GFM delimiter row: `| --- | :--: | ---: |` (pipes optional at the edges).
  const DELIM_RE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

  function isTableChunk(lines: string[]): boolean {
    if (lines.length < 2) return false;
    if (!lines[0].includes("|")) return false;
    return DELIM_RE.test(lines[1]);
  }

  // Block math: `$$E=mc^2$$` on one line, or `$$\n…\n$$` with the sentinels on
  // their own lines. Returns the LaTeX plus which spelling it was, so the
  // serializer writes the source back byte-identical.
  function parseMathChunk(chunk: string): { latex: string; form: "flat" | "lined" } | null {
    const lines = chunk.split("\n");
    if (lines.length === 1) {
      if (chunk.startsWith("$$") && chunk.endsWith("$$") && chunk.length > 4) {
        return { latex: chunk.slice(2, -2), form: "flat" };
      }
      return null;
    }
    if (lines[0] === "$$" && lines[lines.length - 1] === "$$") {
      return { latex: lines.slice(1, -1).join("\n"), form: "lined" };
    }
    return null;
  }

  // A mermaid fence: ```mermaid (bare info string) closed by a lone ```.
  // Case-insensitive: the render arm is lenient (/i), the editor matches it.
  const MERMAID_FENCE_RE = /^```mermaid[ \t]*$/i;

  function isMermaidChunk(chunk: string): boolean {
    const lines = chunk.split("\n");
    return lines.length >= 2 && MERMAID_FENCE_RE.test(lines[0]) && lines[lines.length - 1] === "```";
  }

  // A plot fence: ```plot (bare info string) closed by a lone ```.
  const PLOT_FENCE_RE = /^```plot[ \t]*$/i;

  function isPlotChunk(chunk: string): boolean {
    const lines = chunk.split("\n");
    return lines.length >= 2 && PLOT_FENCE_RE.test(lines[0]) && lines[lines.length - 1] === "```";
  }

  // A columns fence: ```columns (bare info string) closed by a lone ```.
  const COLUMNS_FENCE_RE = /^```columns[ \t]*$/i;

  function isColumnsChunk(chunk: string): boolean {
    const lines = chunk.split("\n");
    return lines.length >= 2 && COLUMNS_FENCE_RE.test(lines[0]) && lines[lines.length - 1] === "```";
  }

  // The fence keyword as the user wrote it ("```MERMAID" → "MERMAID"). null
  // when the keyword is the canonical spelling — the block then carries no
  // extra field and the serializer writes the canonical fence.
  function fenceLang(kind: BlockKind, chunk: string): string | null {
    const m = /^```([^\s`]+)[ \t]*$/.exec(chunk.split("\n")[0]);
    if (!m) return null;
    return m[1] === kind ? null : m[1];
  }

  // A line that opens a COMPLETE atomic region: a bare ``` fence or a
  // ```mermaid fence (closed by a lone ``` line ahead), or a lone $$ line
  // (closed by another lone $$ line ahead). Returns the closer's line index,
  // or -1 when the construct is unclosed (mid-typing, truncated notes) so the
  // caller keeps the ordinary blank-line chunking for it.
  function atomicCloserIndex(lines: string[], start: number): number {
    const line = lines[start];
    const closerFor = line === "```" || MERMAID_FENCE_RE.test(line) || PLOT_FENCE_RE.test(line) || COLUMNS_FENCE_RE.test(line)
      ? "```"
      : line === "$$"
        ? "$$"
        : null;
    if (closerFor === null) return -1;
    for (let j = start + 1; j < lines.length; j++) {
      if (lines[j] === closerFor) return j;
    }
    return -1;
  }

  // The `$$…$$` chip rules — one grammar, both sides (the chunker and the
  // renderer): the body is $-free, non-empty after trimming, not a pure
  // amount, and the closing `$$` is not followed by a digit (klad's guard, so
  // "$$5 and $$6" stays currency prose).
  interface ChipMatch {
    /** the exact text between the delimiters — the round-trip carrier */
    raw: string;
    /** the trimmed text — what KaTeX renders (klad's trim branch) */
    latex: string;
    /** the length of the whole `$$…$$` token */
    length: number;
  }

  function matchChip(src: string): ChipMatch | null {
    const m = /^\$\$([^$]+)\$\$/.exec(src);
    if (!m) return null;
    const raw = m[1];
    const latex = raw.trim();
    if (!latex) return null;
    if (PURE_AMOUNT_RE.test(latex)) return null;
    if (/^\d/.test(src.slice(m[0].length))) return null;
    return { raw, latex, length: m[0].length };
  }

  // The positions of the `$$` pairs on a line.
  function dollarPairs(line: string): number[] {
    const out: number[] = [];
    for (let i = 0; i + 1 < line.length; i++) {
      if (line[i] === "$" && line[i + 1] === "$") {
        out.push(i);
        i++;
      }
    }
    return out;
  }

  // The text of a chip that opens at `open` and closes at `close` (plus the
  // character right after the closing `$$`, so klad's digit guard sees it).
  function chipText(lines: string[], open: Pos, close: Pos): string {
    const parts: string[] = [lines[open.line].slice(open.col)];
    for (let i = open.line + 1; i < close.line; i++) parts.push(lines[i]);
    parts.push(lines[close.line].slice(0, close.col + 2) + (lines[close.line][close.col + 2] ?? ""));
    return parts.join("\n");
  }

  // The `$$` that closes the chip opened at `open` — but only when the text in
  // between really is a chip (the renderer's rules). null when the chip never
  // closes or the body is not math.
  function chipCloser(lines: string[], open: Pos, fromLine: number): Pos | null {
    for (let i = fromLine; i < lines.length; i++) {
      for (const col of dollarPairs(lines[i])) {
        const close: Pos = { line: i, col };
        return matchChip(chipText(lines, open, close)) ? close : null;
      }
    }
    return null;
  }

  // Blank-line chunk split that keeps complete atomic regions whole: a blank
  // line inside a closed fence or $$ block must not cut a chunk in two (the
  // naive split(/\n\n+/) made such blocks unrenderable; marked handles the
  // same input fine). Unclosed starts behave exactly like the naive split.
  // A `$$…$$` chip region counts as atomic too: a blank line inside the chip
  // used to split the paragraph, and the chip then rendered as literal text.
  function splitChunks(src: string): string[] {
    const lines = src.split("\n");
    const chunks: string[] = [];
    let cur: string[] = [];
    let open: Pos | null = null;   // an open `$$…$$` chip
    const flush = (): void => {
      if (cur.length > 0) {
        chunks.push(cur.join("\n"));
        cur = [];
      }
    };
    for (let i = 0; i < lines.length; i++) {
      const closer = atomicCloserIndex(lines, i);
      if (closer >= 0) {
        cur.push(...lines.slice(i, closer + 1));
        i = closer;
        open = null;
        continue;
      }
      if (lines[i] === "") {
        if (open && chipCloser(lines, open, i + 1) !== null) {
          cur.push(lines[i]);   // the chip region stays whole
          continue;
        }
        flush();
        open = null;
        continue;
      }
      cur.push(lines[i]);
      // Track the chip state: a `$$` pair opens a chip, the next one closes
      // it. A lone `$$` line is block math (atomicCloserIndex owns it), not a
      // chip — it may still close one.
      for (const col of dollarPairs(lines[i])) {
        if (open === null) {
          if (lines[i].trim() === "$$") continue;
          open = { line: i, col };
        } else {
          open = null;
        }
      }
    }
    flush();
    return chunks;
  }

  function detectKind(firstLine: string, chunk: string): BlockKind {
    if (chunk.trim() === "---") return "hr";
    if (isTableChunk(chunk.split("\n"))) return "table";
    if (parseMathChunk(chunk)) return "math";
    if (isMermaidChunk(chunk)) return "mermaid";
    if (isPlotChunk(chunk)) return "plot";
    if (isColumnsChunk(chunk)) return "columns";
    if (firstLine === "```") {
      const lines = chunk.split("\n");
      if (lines.length >= 2 && lines[lines.length - 1] === "```") return "code";
    }
    const h = headingFromPrefix(firstLine);
    if (h) return h;
    if (/^[-*] /.test(firstLine)) return "ul";
    if (/^\d+\. /.test(firstLine)) return "ol";
    if (/^> /.test(firstLine)) return "quote";
    return "p";
  }

  function stripPrefix(line: string, kind: BlockKind): string {
    switch (kind) {
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6": return line.replace(/^#{1,6} /, "");
      case "ul": return line.replace(/^[-*] /, "");
      case "ol": return line.replace(/^\d+\. /, "");
      case "quote": return line.replace(/^> /, "");
      default: return line;
    }
  }

  // ATX heading line: `# `, `## `, …, `###### ` followed by non-`#`. One-line
  // parser used by both `detectKind` (here) and the editor's promotion —
  // single source of truth for the heading grammar.
  function headingFromPrefix(line: string): BlockKind | null {
    const m = /^(#{1,6}) (?!#)/.exec(line);
    return m ? ("h" + m[1].length) as BlockKind : null;
  }

  const HEADING_LINE = /^(#{1,6}) (?!#)/;

  function headingKindFromMatch(m: RegExpExecArray): BlockKind {
    return ("h" + m[1].length) as BlockKind;
  }

  // Split a single chunk (already separated on blank lines) into one or more
  // blocks. A heading line ALWAYS starts a new block — without this,
  // `### Academic\n- [item]\n- [item]` (no blank line between heading and list)
  // jammed every list item into the H3. Match marked's behaviour: each
  // non-heading line that follows a heading is its own paragraph; consecutive
  // non-heading lines still group as their existing block (ul/ol/quote/p).
  //
  // Code and table blocks are atomic — never split inside them, even if a
  // `# ` happens to appear inside a code fence.
  function pushRunBlock(blocks: Block[], subLines: string[]): void {
    if (subLines.length === 0) return;
    const subChunk = subLines.join("\n");
    const kind = detectKind(subLines[0], subChunk);
    if (kind === "code") {
      blocks.push({ kind, text: subLines.slice(1, -1).join("\n") });
    } else if (kind === "math") {
      const m = parseMathChunk(subChunk)!;
      blocks.push({ kind, text: m.latex, form: m.form });
    } else if (kind === "mermaid" || kind === "plot" || kind === "columns") {
      const lang = fenceLang(kind, subChunk);
      blocks.push({
        kind,
        text: subLines.slice(1, -1).join("\n"),
        ...(lang ? { lang } : {}),
      });
    } else if (kind === "hr") {
      blocks.push({ kind, text: "---" });
    } else if (kind === "table") {
      blocks.push({ kind, text: subChunk });
    } else if (kind === "ul" || kind === "ol") {
      // ponytail: flat lists; nested lists need a real parser — an indented
      // `- sub` line is treated as a continuation of the parent item.
      const markerRe = kind === "ol" ? /^\d+\. / : /^[-*] /;
      const items: string[] = [];
      for (const l of subLines) {
        if (markerRe.test(l) || items.length === 0) items.push(stripPrefix(l, kind));
        else items[items.length - 1] += "\n" + l; // lazy continuation: belongs to previous item
      }
      // attach items ONLY when a continuation exists, so the {kind, text}
      // shape stays light for item-only lists
      const hasCont = items.some((i) => i.includes("\n"));
      blocks.push({ kind, text: items.join("\n"), ...(hasCont ? { items } : {}) });
    } else {
      blocks.push({
        kind,
        text: subLines.map((l) => stripPrefix(l, kind)).join("\n"),
      });
    }
  }

  function chunkToBlocks(chunk: string): Block[] {
    // Atomic blocks first.
    const firstLine = chunk.split("\n")[0];
    const kind0 = detectKind(firstLine, chunk);
    if (kind0 === "math") {
      const m = parseMathChunk(chunk)!;
      return [{ kind: "math", text: m.latex, form: m.form }];
    }
    if (kind0 === "mermaid" || kind0 === "plot" || kind0 === "columns") {
      const lang = fenceLang(kind0, chunk);
      return [{
        kind: kind0,
        text: chunk.split("\n").slice(1, -1).join("\n"),
        ...(lang ? { lang } : {}),
      }];
    }
    if (kind0 === "code" || kind0 === "table" || kind0 === "hr") {
      if (kind0 === "code") {
        const lines = chunk.split("\n");
        return [{ kind: "code", text: lines.slice(1, -1).join("\n") }];
      }
      if (kind0 === "hr") return [{ kind: "hr", text: "---" }];
      return [{ kind: "table", text: chunk }];
    }
    let lines = chunk.split("\n");
    // A chunk that ended with `\n` (e.g. file ends in newline) leaves an
    // empty trailing line; drop it so it doesn't spawn an empty <li>/<p>.
    while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
    if (lines.length === 0) return [];
    const blocks: Block[] = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const head = HEADING_LINE.exec(line);
      if (head) {
        blocks.push({
          kind: headingKindFromMatch(head),
          text: stripPrefix(line, headingKindFromMatch(head)),
        });
        i++;
        continue;
      }
      // Collect the run of non-heading lines that follows, but stop early at a
      // COMPLETE atomic construct (fence / $$ block) starting mid-run: the
      // pending lines become their own block and the construct gets its own
      // atomic block (marked parity for `prose\n```mermaid ...` with no blank
      // line between them).
      const start = i;
      let atomicStart = -1;
      while (i < lines.length && !HEADING_LINE.test(lines[i])) {
        if (atomicCloserIndex(lines, i) >= 0) {
          atomicStart = i;
          break;
        }
        i++;
      }
      if (atomicStart >= 0) {
        pushRunBlock(blocks, lines.slice(start, atomicStart));
        const closer = atomicCloserIndex(lines, atomicStart);
        pushRunBlock(blocks, lines.slice(atomicStart, closer + 1));
        i = closer + 1;
        continue;
      }
      pushRunBlock(blocks, lines.slice(start, i));
    }
    return blocks;
  }

  function parseMarkdown(md: string): Block[] {
    if (!md || !md.trim()) return [{ kind: "p", text: "" }];
    const normalized = md.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const stripped = normalized.replace(/^---\r?\n[\s\S]*?\r?\n---\s*\n?/, "");
    const chunks = splitChunks(stripped);
    const blocks: Block[] = [];
    for (const raw of chunks) {
      const chunk = raw.replace(/[ \t\r]+$/, "");
      if (!chunk) continue;
      blocks.push(...chunkToBlocks(chunk));
    }
    if (blocks.length === 0) return [{ kind: "p", text: "" }];
    return blocks;
  }

  /** Detect the block kind of a raw markdown snippet (editor promotion). */
  function detectBlockKind(text: string): BlockKind {
    return detectKind(text.split("\n")[0], text);
  }

  // Serialize the `{N%}` width suffix for an image-bearing element. Reads
  // `data-size` (the bare percentage, e.g. "50%", the round-trip carrier
  // written by the render arm and matching markdown.ts's format) and returns
  // the canonical `{N%}` suffix only when it re-validates against the same
  // regex + 1..100 range used on the render arm. Anything else (missing
  // attr, "bogus", "0%", "150%") returns "" so a hand-mangled DOM cannot
  // forge a suffix on save.
  function sizeSuffix(el: Element): string {
    const v = el.getAttribute("data-size");
    if (!v) return "";
    const m = /^(\d{1,3}(?:\.\d+)?)%$/.exec(v);
    if (!m) return "";
    const pct = parseFloat(m[1]);
    if (!(pct > 0 && pct <= 100)) return "";
    return `{${v}}`;
  }

  // KaTeX HTML with a safe fallback: throwOnError=false renders parse errors
  // in-band; the catch guards non-parse runtime failures (never lose the note).
  function katexHtml(latex: string, displayMode: boolean): string {
    try {
      return katex.renderToString(latex, { throwOnError: false, displayMode });
    } catch {
      return escapeHtml(latex);
    }
  }

  // An inline math chip. `latex` is the exact text between the delimiters
  // (the round-trip carrier in data-latex); `display` is what KaTeX renders
  // (the trimmed body — klad's trim branch).
  function mathChip(latex: string, display: string, dollars: number): string {
    return (
      `<span class="math-inline" data-latex="${escapeAttr(latex)}"` +
      (dollars === 2 ? ' data-dollars="2"' : "") +
      ` contenteditable="false">${katexHtml(display, false)}</span>`
    );
  }

  /**
   * Render a single line/segment of markdown inline syntax to HTML. Both directions
   * (this and `inlineToMarkdown`) must stay symmetric so the editor round-trips
   * exactly. We deliberately support only the marks we can reverse unambiguously —
   * `*`/`**` (not `_`/`__`, since HTML can't recover the spelling), `` ` ``, `~~`,
   * and `[text](url)`. Anything else passes through HTML-escaped.
   */
  function renderInline(src: string): string {
    let out = "";
    let i = 0;
    const n = src.length;
    while (i < n) {
      const c = src[i];
      // inline code — body is literal (no nested parsing)
      if (c === "`") {
        const end = src.indexOf("`", i + 1);
        if (end > i) {
          out += `<code>${escapeHtml(src.slice(i + 1, end))}</code>`;
          i = end + 1;
          continue;
        }
      }
      // inline math $...$ / $$...$$ — pandoc-style guards (non-empty, no edge
      // spaces, no nested $) so plain currency prose stays literal.
      // $$...$$ is tried first and tags data-dollars="2" so a flat display
      // block mid-paragraph renders as ONE chip (no stray dollars around it).
      // The chip is atomic (contenteditable=false) and carries the exact LaTeX
      // in data-latex for the serializer (raw, with newlines, for byte-identical
      // round-trip).
      if (c === "$") {
        // $$…$$ may span lines mid-paragraph (klad's trim branch: the body is
        // trimmed, so `$$ x $$` and a multiline body are both math).
        const chip = matchChip(src.slice(i));
        if (chip) {
          out += mathChip(chip.raw, chip.latex, 2);
          i += chip.length;
          continue;
        }
        const m = /^\$([^$\n]+)\$/.exec(src.slice(i));
        if (m && !/^\s|\s$/.test(m[1]) && !PURE_AMOUNT_RE.test(m[1])) {
          out += mathChip(m[1], m[1], 1);
          i += m[0].length;
          continue;
        }
      }
      // image ![alt](src) — render with a fetchable src; keep the portable
      // original on data-src so the round-trip writes the relative path back.
      // Viewer files (.xlsx/.xls/.pdf) render as a non-editable file chip
      // instead: an <img> pointing at a spreadsheet is a guaranteed broken
      // image. Same data-attrs pattern as wikilinks; NotesView opens the
      // read-only viewer on click (a.fileembed delegation).
      if (c === "!" && src[i + 1] === "[") {
        const m = /^!\[([^\]]*)\]\(([^)\s]+)\)/.exec(src.slice(i));
        if (m) {
          const alt = m[1];
          const raw = m[2];
          // Probe the remainder for the optional `{N%}` width suffix (see
          // spec section 4.1 + SIZE_SUFFIX_RE). Only consume it when the pct is
          // in 0 < N <= 100; out-of-range or non-matching brace text stays
          // literal and gets escaped as prose in the next loop iteration,
          // matching the marked pipeline's "no data loss" contract.
          const rest = src.slice(i + m[0].length);
          const sizeM = SIZE_SUFFIX_RE.exec(rest);
          let sizeStr = "";
          if (sizeM) {
            const pct = parseFloat(sizeM[1]);
            if (pct > 0 && pct <= 100) sizeStr = sizeM[1] + "%";
          }
          if (hooks.isViewerPath(raw)) {
            if (hooks.viewerKind(raw) === "pdf") {
              // PDF inline embed: wrap the chip in a <span> placeholder
              // (lives inside the paragraph; span.pdfembed { display:block }
              // in the editor styles promotes it to a block card). The chip
              // is the no-JS-enhance / pdfjs-load-failure fallback that still
              // opens the read-only viewer via the app's a.fileembed click
              // delegation. `data-file-url` is presentation-only; the
              // serializer reads `data-file-src` exclusively.
              //
              // data-size rides on the span (the serializer reads it from the
              // span case, which fires before the nested chip case) and
              // is also stamped on the chip for symmetry. The chip alone
              // (e.g. xlsx) is serialized from its own data-size below.
              const fetchable = hooks.resolveImageSrc(raw, currentNoteDir, "note");
              out +=
                `<span class="pdfembed" data-file-src="${escapeAttr(raw)}"` +
                ` data-file-alt="${escapeAttr(alt)}"` +
                ` data-file-url="${escapeAttr(fetchable)}"` +
                (sizeStr ? ` data-size="${escapeAttr(sizeStr)}"` : "") +
                ` contenteditable="false">` +
                `<a class="fileembed" data-file-src="${escapeAttr(raw)}"` +
                ` data-file-alt="${escapeAttr(alt)}"` +
                (sizeStr ? ` data-size="${escapeAttr(sizeStr)}"` : "") +
                ` contenteditable="false">` +
                `${escapeHtml(alt || raw)}</a></span>`;
            } else {
              // xlsx/xls: chip-only, unchanged shape + data-size carrier.
              out +=
                `<a class="fileembed" data-file-src="${escapeAttr(raw)}"` +
                ` data-file-alt="${escapeAttr(alt)}"` +
                (sizeStr ? ` data-size="${escapeAttr(sizeStr)}"` : "") +
                ` contenteditable="false">` +
                `${escapeHtml(alt || raw)}</a>`;
            }
            // Only advance past the suffix when it was actually consumed
            // (pct valid). Otherwise the brace text stays in src for the
            // next loop iteration to escape as prose.
            i += m[0].length + (sizeStr ? sizeM![0].length : 0);
            continue;
          }
          const fetchable = hooks.resolveImageSrc(raw, currentNoteDir, "note");
          out +=
            `<img data-src="${escapeAttr(raw)}" src="${escapeAttr(fetchable)}"` +
            ` alt="${escapeAttr(alt)}"` +
            (sizeStr
              ? ` style="width:${sizeStr}" data-size="${escapeAttr(sizeStr)}"`
              : "") +
            ` contenteditable="false">`;
          i += m[0].length + (sizeStr ? sizeM![0].length : 0);
          continue;
        }
      }
      if (c === "[") {
        // Wikilink chip — same grammar as the backend + lib/wikilinks.ts
        // (one regex, both sides; no new variant). Round-trips via data-wl-*.
        if (src[i + 1] === "[") {
          const wl = matchWikilink(src.slice(i));
          if (wl) {
            const shown = wl.label ?? (wl.heading ? `${wl.target}#${wl.heading}` : wl.target);
            out +=
              `<a class="wl" data-wl-target="${escapeAttr(wl.target)}"` +
              (wl.heading ? ` data-wl-heading="${escapeAttr(wl.heading)}"` : "") +
              (wl.label ? ` data-wl-label="${escapeAttr(wl.label)}"` : "") +
              ` contenteditable="false">${escapeHtml(shown)}</a>`;
            i += wl.raw.length;
            continue;
          }
        }
        // Citation chip — same grammar as the backend + lib/citations.ts
        // (the shared `[(local|session|web):id]` regex; no new variant). Render
        // exactly what the artifact reader does so the note editor matches it.
        // Round-trips via data-kind/data-id, so the source text is exact.
        const cm = CITE_ANCHORED_RE.exec(src.slice(i));
        if (cm) {
          const kind = cm[1];
          const id = cm[2];
          out +=
            `<a class="cite cite-${kind}" data-kind="${kind}" data-id="${escapeAttr(id)}" ` +
            `contenteditable="false">${escapeHtml(kind)}:${escapeHtml(id)}</a>`;
          i += cm[0].length;
          continue;
        }
        // link [text](url)
        const m = /^\[([^\]]*)\]\(([^)\s]+)\)/.exec(src.slice(i));
        if (m) {
          out += `<a href="${escapeAttr(m[2])}">${renderInline(m[1])}</a>`;
          i += m[0].length;
          continue;
        }
      }
      // strong **...**
      if (c === "*" && src[i + 1] === "*") {
        const close = src.indexOf("**", i + 2);
        if (close > i + 1) {
          out += `<strong>${renderInline(src.slice(i + 2, close))}</strong>`;
          i = close + 2;
          continue;
        }
      }
      // strikethrough ~~...~~
      if (c === "~" && src[i + 1] === "~") {
        const close = src.indexOf("~~", i + 2);
        if (close > i + 1) {
          out += `<del>${renderInline(src.slice(i + 2, close))}</del>`;
          i = close + 2;
          continue;
        }
      }
      // emphasis *...*
      if (c === "*") {
        const close = src.indexOf("*", i + 1);
        if (close > i) {
          out += `<em>${renderInline(src.slice(i + 1, close))}</em>`;
          i = close + 1;
          continue;
        }
      }
      out += escapeHtml(c);
      i++;
    }
    return out;
  }

  function blocksToHtml(blocks: Block[]): string {
    if (blocks.length === 0) {
      return `<p data-kind="p"></p>`;
    }
    return blocks.map(blockToHtml).join("");
  }

  /** Build the DOM host for one block (editor promotions reuse the exact
   *  `blockToHtml` output instead of duplicating the grammar). */
  function blockElement(block: Block): HTMLElement {
    const tpl = document.createElement("template");
    tpl.innerHTML = blockToHtml(block).trim();
    const node = tpl.content.firstElementChild;
    if (!node) throw new Error("blockToHtml produced no root element");
    return node as HTMLElement;
  }

  type Align = "left" | "center" | "right" | null;

  interface ParsedTable {
    header: string[];
    align: Align[];
    rows: string[][];
  }

  function splitRow(line: string): string[] {
    let s = line.trim();
    if (s.startsWith("|")) s = s.slice(1);
    // Trailing pipe (unless escaped as `\|`).
    if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
    const cells: string[] = [];
    let cur = "";
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\" && s[i + 1] === "|") {
        cur += "|";
        i++;
        continue;
      }
      if (s[i] === "|") {
        cells.push(cur);
        cur = "";
        continue;
      }
      cur += s[i];
    }
    cells.push(cur);
    return cells.map((c) => c.trim());
  }

  function parseAlign(cell: string): Align {
    const c = cell.trim();
    const l = c.startsWith(":");
    const r = c.endsWith(":");
    if (l && r) return "center";
    if (r) return "right";
    if (l) return "left";
    return null;
  }

  function parseTable(src: string): ParsedTable {
    const lines = src.split("\n").filter((l) => l.trim() !== "");
    const header = splitRow(lines[0] ?? "");
    const align = splitRow(lines[1] ?? "").map(parseAlign);
    const rows = lines.slice(2).map(splitRow);
    return { header, align, rows };
  }

  const ALIGN_CODE: Record<string, string> = { left: "l", center: "c", right: "r" };

  function alignStyle(a: Align): string {
    return a ? ` style="text-align:${a}"` : "";
  }

  // Excel-style per-column affordance: every top-row cell (th) gets a ⋮
  // button (contenteditable=false, so atomic like checkboxes/chips).
  // The editor opens the sort/search menu on click; inlineToMarkdown skips it.
  const COL_MENU_BTN =
    '<button class="colmenu" type="button" data-col="{i}" title="Order or search this column" contenteditable="false">⋮</button>';

  function tableToHtml(src: string): string {
    const { header, align, rows } = parseTable(src);
    const cols = header.length;
    const code = align.map((a) => ALIGN_CODE[a ?? ""] ?? "n").join(",");
    const th = header
      .map((c, i) => `<th${alignStyle(align[i] ?? null)}>${renderInline(c)}${COL_MENU_BTN.replace("{i}", String(i))}</th>`)
      .join("");
    const trs = rows
      .map(
        (r) =>
          "<tr>" +
          Array.from({ length: cols }, (_, i) =>
            `<td${alignStyle(align[i] ?? null)}>${renderInline(r[i] ?? "")}</td>`,
          ).join("") +
          "</tr>",
      )
      .join("");
    return (
      `<table data-kind="table" data-align="${escapeAttr(code)}">` +
      `<thead><tr>${th}</tr></thead>` +
      `<tbody>${trs}</tbody></table>`
    );
  }

  // A GFM task-list item: `[ ] text` / `[x] text` (the `- ` bullet is already stripped).
  const TASK_RE = /^\[([ xX])\]\s+(.*)$/;

  function liToHtml(item: string): string {
    const lines = item.split("\n");
    const m = TASK_RE.exec(lines[0]);
    // First segment: when TASK_RE matches, render only m[2] (the text after the
    // checkbox marker) — rendering lines[0] verbatim would show the literal
    // "[x] " AND the checkbox, and round-trip as "- [x] [x] done".
    const first = m ? renderInline(m[2]) : renderInline(lines[0]);
    const body = [first, ...lines.slice(1).map((l) => renderInline(l))].join("<br>");
    if (m) {
      const checked = m[1].toLowerCase() === "x" ? " checked" : "";
      return `<li class="task"><input type="checkbox"${checked} contenteditable="false"/>${body}</li>`;
    }
    return `<li>${body}</li>`;
  }

  function blockToHtml(b: Block): string {
    const k = escapeAttr(b.kind);
    // The fence keyword's original spelling rides on data-lang (the body
    // stays on data-src) so a ```MERMAID fence round-trips byte-identically.
    const lang = b.lang ? ` data-lang="${escapeAttr(b.lang)}"` : "";
    switch (b.kind) {
      case "h1": return `<h1 data-kind="${k}">${renderInline(b.text)}</h1>`;
      case "h2": return `<h2 data-kind="${k}">${renderInline(b.text)}</h2>`;
      case "h3": return `<h3 data-kind="${k}">${renderInline(b.text)}</h3>`;
      case "h4": return `<h4 data-kind="${k}">${renderInline(b.text)}</h4>`;
      case "h5": return `<h5 data-kind="${k}">${renderInline(b.text)}</h5>`;
      case "h6": return `<h6 data-kind="${k}">${renderInline(b.text)}</h6>`;
      case "p":  return `<p data-kind="${k}">${renderInline(b.text)}</p>`;
      case "ul": {
        const items = (b.items ?? b.text.split("\n")).map(liToHtml).join("");
        return `<ul data-kind="${k}">${items}</ul>`;
      }
      case "ol": {
        const items = (b.items ?? b.text.split("\n")).map(liToHtml).join("");
        return `<ol data-kind="${k}">${items}</ol>`;
      }
      case "quote": return `<blockquote data-kind="${k}">${renderInline(b.text)}</blockquote>`;
      case "code": return `<pre data-kind="${k}"><code>${escapeHtml(b.text)}</code></pre>`;
      case "hr":  return `<hr data-kind="${k}"/>`;
      case "table": return tableToHtml(b.text);
      case "math":
        return (
          `<div class="math-block" data-kind="${k}" data-latex="${escapeAttr(b.text)}"` +
          ` data-form="${b.form === "lined" ? "lined" : "flat"}"` +
          ` contenteditable="false">${katexHtml(b.text, true)}</div>`
        );
      case "mermaid":
        return (
          `<div class="mermaid" data-kind="${k}" data-src="${escapeAttr(b.text)}"` +
          lang +
          ` contenteditable="false">${escapeHtml(b.text)}</div>`
        );
      case "plot":
        return (
          `<div class="plot" data-kind="${k}" data-src="${escapeAttr(b.text)}"` +
          lang +
          ` contenteditable="false">${escapeHtml(b.text)}</div>`
        );
      case "columns":
        return (
          `<div class="md-columns" data-kind="${k}" data-src="${escapeAttr(b.text)}"` +
          lang +
          ` contenteditable="false">` +
          b.text.split(/^\|\|[ \t]*$/m)
            .map((p) => `<div class="md-col">${blocksToHtml(parseMarkdown(p))}</div>`)
            .join("") +
          `</div>`
        );
    }
  }

  function htmlToMarkdown(html: string): string {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
    const root = doc.querySelector("div");
    if (!root) return "";
    const out: string[] = [];
    for (const child of Array.from(root.children)) {
      out.push(childToMarkdown(child));
    }
    // Trailing empty paragraphs (the caret host inserted after an atomic
    // promotion, or a browser Enter at the end) carry no content: dropping
    // them keeps the serialised value identical to what the user typed.
    while (out.length > 1 && out[out.length - 1] === "") out.pop();
    return out.join("\n\n");
  }

  /** Serialize an element's inline children (text + strong/em/del/code/a) back to markdown. */
  function inlineToMarkdown(node: Node): string {
    let out = "";
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3 /* TEXT_NODE */) {
        out += child.nodeValue ?? "";
        continue;
      }
      if (child.nodeType !== 1 /* ELEMENT_NODE */) continue;
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      switch (tag) {
        case "strong":
        case "b": out += `**${inlineToMarkdown(el)}**`; break;
        case "em":
        case "i": out += `*${inlineToMarkdown(el)}*`; break;
        case "del":
        case "s":
        case "strike": out += `~~${inlineToMarkdown(el)}~~`; break;
        case "code": out += "`" + (el.textContent ?? "") + "`"; break;
        case "a": {
          const fsrc = el.getAttribute("data-file-src");
          if (fsrc !== null) {
            // fileembed chip - round-trips the original ![alt](src) spelling.
            // Width suffix: sizeSuffix re-validates data-size before emitting,
            // so a hand-mangled attribute cannot forge `{N%}` on save.
            out += `![${el.getAttribute("data-file-alt") ?? ""}](${fsrc})`;
            out += sizeSuffix(el);
            break;
          }
          const wlt = el.getAttribute("data-wl-target");
          if (wlt !== null) {
            const h = el.getAttribute("data-wl-heading");
            const lb = el.getAttribute("data-wl-label");
            out += `[[${wlt}${h ? `#${h}` : ""}${lb ? `|${lb}` : ""}]]`;
            break;
          }
          const ckind = el.getAttribute("data-kind");
          if (ckind && el.classList.contains("cite")) {
            out += `[${ckind}:${el.getAttribute("data-id") ?? ""}]`;
          } else {
            out += `[${inlineToMarkdown(el)}](${el.getAttribute("href") ?? ""})`;
          }
          break;
        }
        case "img": {
          const raw = el.getAttribute("data-src") ?? el.getAttribute("src") ?? "";
          const alt = el.getAttribute("alt") ?? "";
          // Skip the in-flight upload placeholder and any empty src — writing
          // either would emit a non-portable `![alt](uploading)` (or broken
          // `![alt]()`) token into the saved .md. The user can re-drop once
          // the upload finishes.
          // ponytail: placeholder sentinel only — add other in-flight tokens
          // (e.g. "loading", "error") if the upload pipeline grows them.
          if (!raw || raw === "uploading") break;
          out += `![${alt}](${raw})`;
          // Width suffix: sizeSuffix re-validates data-size before emitting.
          out += sizeSuffix(el);
          break;
        }
        case "input":
          if (el.getAttribute("type") === "checkbox") {
            out += (el as HTMLInputElement).checked || el.hasAttribute("checked") ? "[x] " : "[ ] ";
          }
          break;
        case "button": break;   // colmenu ⋮ affordance — presentation-only, never serialised
        case "br": out += "\n"; break;
        case "span": {
          // PDF inline embed wrapper — serialize from data-file-src only,
          // never descend. The mounted component injects additional
          // a.fileembed chips; descent would double-emit the ref. This
          // branch MUST win before the generic element walk and the nested
          // case "a" chip branch.
          const fsrc = el.getAttribute("data-file-src");
          if (fsrc !== null && el.classList.contains("pdfembed")) {
            // Width suffix: read from the span (the chip's data-size, when
            // present, is also stamped on the chip for symmetry but the
            // span is the serialized source of truth here).
            out += `![${el.getAttribute("data-file-alt") ?? ""}](${fsrc})`;
            out += sizeSuffix(el);
            break;
          }
          // Inline math chip — write the exact LaTeX back from data-latex,
          // with as many dollars as it was created with (data-dollars).
          const latex = el.getAttribute("data-latex");
          if (latex !== null && el.classList.contains("math-inline")) {
            const d = el.getAttribute("data-dollars") === "2" ? "$$" : "$";
            out += `${d}${latex}${d}`;
            break;
          }
          out += inlineToMarkdown(el);
          break;
        }
        default: out += inlineToMarkdown(el);
      }
    }
    return out;
  }

  const ALIGN_DELIM: Record<string, string> = { l: ":---", c: ":---:", r: "---:", n: "---" };

  function cellToMarkdown(cell: Element): string {
    return inlineToMarkdown(cell).replace(/\n/g, " ").replace(/\|/g, "\\|").trim();
  }

  function tableToMarkdown(table: Element): string {
    const header = Array.from(table.querySelectorAll("thead th")).map(cellToMarkdown);
    const codes = (table.getAttribute("data-align") ?? "").split(",");
    const cols = header.length;
    const headerRow = `| ${header.join(" | ")} |`;
    const delimRow =
      "| " +
      Array.from({ length: cols }, (_, i) => ALIGN_DELIM[codes[i]] ?? "---").join(" | ") +
      " |";
    const bodyRows = Array.from(table.querySelectorAll("tbody tr")).map((tr) => {
      const cells = Array.from(tr.children).map(cellToMarkdown);
      while (cells.length < cols) cells.push("");
      return `| ${cells.slice(0, cols).join(" | ")} |`;
    });
    return [headerRow, delimRow, ...bodyRows].join("\n");
  }

  function childToMarkdown(el: Element): string {
    const tag = el.tagName.toLowerCase();
    switch (tag) {
      case "h1": return `# ${inlineToMarkdown(el)}`;
      case "h2": return `## ${inlineToMarkdown(el)}`;
      case "h3": return `### ${inlineToMarkdown(el)}`;
      case "h4": return `#### ${inlineToMarkdown(el)}`;
      case "h5": return `##### ${inlineToMarkdown(el)}`;
      case "h6": return `###### ${inlineToMarkdown(el)}`;
      case "p":  return inlineToMarkdown(el);
      case "ul": {
        const items = Array.from(el.children).map((li) =>
          `- ${inlineToMarkdown(li).replace(/\n(?![ \t])/g, "\n  ")}`,
        );
        return items.join("\n");
      }
      case "ol": {
        const items = Array.from(el.children).map((li, i) =>
          `${i + 1}. ${inlineToMarkdown(li).replace(/\n(?![ \t])/g, "\n  ")}`,
        );
        return items.join("\n");
      }
      case "blockquote": {
        return inlineToMarkdown(el).split("\n").map((l) => `> ${l}`).join("\n");
      }
      case "pre": {
        const code = el.querySelector("code");
        const body = code?.textContent ?? "";
        return "```\n" + body + "\n```";
      }
      case "div": {
        // Atomic math / mermaid hosts — serialize from data-attrs (never the
        // rendered KaTeX/SVG children), preserving the original spelling.
        const mk = el.getAttribute("data-kind");
        if (mk === "math") {
          const latex = el.getAttribute("data-latex") ?? "";
          return el.getAttribute("data-form") === "lined"
            ? `$$\n${latex}\n$$`
            : `$$${latex}$$`;
        }
        if (mk === "mermaid" || mk === "plot" || mk === "columns") {
          // The fence keyword's original spelling rides on data-lang; the
          // body rides on data-src. The serializer canonicalizes nothing.
          const lang = el.getAttribute("data-lang") ?? mk;
          return "```" + lang + "\n" + (el.getAttribute("data-src") ?? "") + "\n```";
        }
        return inlineToMarkdown(el);
      }
      case "table": return tableToMarkdown(el);
      case "hr":  return "---";
      default:    return inlineToMarkdown(el);
    }
  }

  return {
    setNoteDir,
    parseMarkdown,
    blocksToHtml,
    htmlToMarkdown,
    renderInline,
    blockElement,
    detectBlockKind,
    headingFromPrefix,
  };
}
