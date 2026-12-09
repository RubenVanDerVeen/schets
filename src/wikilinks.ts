// Wikilink grammar + resolution — the frontend half of the one-regex-both-sides
// pair with backend/notelinks.py ([[target(#heading)?(|label)?]]). Don't add
// variants. Pure module: no stores, no DOM.
//
// Ported from private-console (read-only port source):
// frontend/src/lib/wikilinks.ts.

export interface WikiLink {
  target: string;
  heading: string | null;
  label: string | null;
  raw: string;
}

const HEAD_RE = /^\[\[([^\][|#\n]+)(?:#([^\][|\n]*))?(?:\|([^\][\n]+))?\]\]/;

/** Match a wikilink at the START of `src` (renderInline-style scanning). */
export function matchWikilink(src: string): WikiLink | null {
  const m = HEAD_RE.exec(src);
  if (!m) return null;
  const target = m[1].trim();
  if (!target) return null;
  return {
    target,
    heading: m[2]?.trim() || null,
    label: m[3]?.trim() || null,
    raw: m[0],
  };
}

export interface LinkIndex {
  version: number;
  built_at: number;
  root: string;
  base: string;
  notes: Record<string, { title: string; aliases: string[]; tags: string[] }>;
  links: { src: string; target: string; resolved: string | null; heading: string | null }[];
  backlinks: Record<string, string[]>;
  unresolved: { target: string; srcs: string[] }[];
  orphans: string[];
  tags: Record<string, string[]>;
}

export interface Resolution {
  byPath: Record<string, string>;
  byName: Record<string, string>;
}

function norm(t: string): string {
  const s = t.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  return s.endsWith(".md") ? s.slice(0, -3) : s;
}

/** Same rules as backend build_resolution: shortest path wins duplicate
 * basenames (ties lexicographic); note basenames win over aliases. */
export function buildResolution(index: LinkIndex): Resolution {
  const byPath: Record<string, string> = {};
  const byName: Record<string, string> = {};
  const base = norm(index.base ?? "");
  const paths = Object.keys(index.notes)
    .sort((a, b) => a.length - b.length || a.toLowerCase().localeCompare(b.toLowerCase()));
  for (const p of paths) {
    const k = norm(p);
    if (!(k in byPath)) byPath[k] = p;
    if (base && k.startsWith(base + "/")) {
      const short = k.slice(base.length + 1);
      if (!(short in byPath)) byPath[short] = p;
    }
    const name = k.split("/").pop()!;
    if (!(name in byName)) byName[name] = p;
  }
  for (const p of paths) {
    for (const a of index.notes[p].aliases ?? []) {
      const k = norm(a);
      if (k && !(k in byName)) byName[k] = p;
    }
  }
  return { byPath, byName };
}

export function resolveTarget(target: string, res: Resolution): string | null {
  const t = norm(target);
  if (t.includes("/")) return res.byPath[t] ?? null;
  return res.byName[t] ?? res.byPath[t] ?? null;
}

/** The partial target being typed when the caret sits inside an open `[[…`,
 * else null. Heading position (`[[Foo#…`) returns null — no note query there. */
export function autocompleteQuery(textBeforeCaret: string): string | null {
  const m = /\[\[([^\][|#\n]*)$/.exec(textBeforeCaret);
  return m ? m[1] : null;
}

export interface Candidate {
  path: string;
  title: string;
  insert: string;
}

/** Case-insensitive substring match over title, aliases, and path. `insert` is
 * what goes inside `[[…]]`: the basename when it uniquely resolves, else the
 * base-relative path. */
export function filterCandidates(
  query: string, index: LinkIndex, res: Resolution, limit = 8,
): Candidate[] {
  const q = query.trim().toLowerCase();
  const base = norm(index.base ?? "");
  const out: Candidate[] = [];
  for (const [path, meta] of Object.entries(index.notes)) {
    const hay = [meta.title, path, ...(meta.aliases ?? [])].join("\n").toLowerCase();
    if (q && !hay.includes(q)) continue;
    const stem = norm(path).split("/").pop()!;
    const pretty = path.replace(/\.md$/i, "");
    const short = base && pretty.toLowerCase().startsWith(base + "/")
      ? pretty.slice(base.length + 1) : pretty;
    const stemPretty = pretty.split("/").pop()!;
    const insert = resolveTarget(stem, res) === path ? stemPretty : short;
    out.push({ path, title: meta.title, insert });
    if (out.length >= limit) break;
  }
  return out;
}
