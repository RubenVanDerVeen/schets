import { CITE_RE } from "./grammar.js";

/** Segment produced by renderCitations */
export type Segment =
  | { type: "text"; value: string }
  | { type: "cite"; kind: "local" | "session" | "web"; id: string };

/**
 * Parse inline citation markers out of a text string and return an ordered
 * array of text + citation segments.
 *
 * Grammar: [local:<id>]  [session:<id>]  [web:<id>]
 */
export function renderCitations(text: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  let match: RegExpExecArray | null;

  CITE_RE.lastIndex = 0;
  while ((match = CITE_RE.exec(text)) !== null) {
    if (match.index > last) {
      segments.push({ type: "text", value: text.slice(last, match.index) });
    }
    segments.push({
      type: "cite",
      kind: match[1] as "local" | "session" | "web",
      id: match[2],
    });
    last = match.index + match[0].length;
  }

  if (last < text.length) {
    segments.push({ type: "text", value: text.slice(last) });
  }

  return segments;
}

/**
 * Whether a `[web:<id>]` id is something we can open as a URL. True for explicit
 * http(s) URLs and for bare domains/paths (contains a dot, no whitespace). A
 * bibliography slug like "espressif-esp32-s3" is NOT a URL — its real link lives
 * in the dossier bibliography (resolved server-side via /api/context).
 */
export function looksLikeWebUrl(id: string): boolean {
  if (/^https?:\/\//.test(id)) return true;
  return !/\s/.test(id) && id.includes(".");
}

/** Prefix https:// onto a bare domain; leave explicit http(s) URLs untouched. */
export function normalizeWebUrl(id: string): string {
  return /^https?:\/\//.test(id) ? id : `https://${id}`;
}

/** A source actually cited in a session's document(s). From GET /api/context/{id}. */
export interface CitedSource {
  id: string;
  kind: "local" | "session" | "web";
  /** Resolved web URL; null for local/session (client derives the target from id). */
  url?: string | null;
  title?: string | null;
  description?: string | null;
  /** TRUST taxonomy (peer-reviewed | primary | industry-press | mainstream-news | aggregator | blog) → dot colour. */
  tier?: string | null;
  /** Relevance/importance to this dossier, 1-5 → dot size + list grouping. */
  weight?: number | null;
  /** Dossier sections that cite the source. */
  referencedIn?: string[];
  /** Occurrence count (= referencedIn.length) → "×N" badge. */
  citationCount?: number | null;
}

/**
 * Derive cited sources from a streamed answer's inline `[kind:id]` markers.
 * Used by the Research tab, where no server-side bibliography exists. Web ids
 * that look like URLs get a resolved url; slugs get url=null.
 */
export function citedSourcesFromText(text: string): CitedSource[] {
  const seen = new Set<string>();
  const out: CitedSource[] = [];
  for (const seg of renderCitations(text)) {
    if (seg.type !== "cite") continue;
    const key = `${seg.kind}:${seg.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const url =
      seg.kind === "web" && looksLikeWebUrl(seg.id) ? normalizeWebUrl(seg.id) : null;
    out.push({ id: seg.id, kind: seg.kind, url, title: null, description: null, tier: null });
  }
  return out;
}
