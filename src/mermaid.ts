// Mermaid host, shared by both markdown pipelines. Both `markdown.ts`
// (marked, chat + artifact docs) and `live.ts` (live note editor)
// emit the same shape: `<div class="mermaid" data-src="...">source</div>`.
// `renderMermaidBlocks` swaps the SVG in and stamps `data-rendered`, so the
// editor serializer (which reads `data-src`, never children) keeps writing
// the ` ```mermaid ` fence back byte-identical. Mermaid itself is a dynamic
// import (about 1 MB): loaded on the first diagram, never at boot.
//
// Theme: the host never reads a document theme — the caller owns that
// decision. `mermaidThemeFor(dataTheme)` maps the caller's theme attribute
// onto a mermaid theme, and `applyMermaidTheme(theme)` hands the result in.
// Until the caller says otherwise the host renders mermaid's stock theme.

let mermaidPromise: Promise<typeof import("mermaid").default> | null = null;

export type MermaidTheme = "dark" | "default";

/** Map the caller's theme attribute to a mermaid theme. `light` is the only
 *  light console theme (app.css); `default`/`dark`/`modern`/absent are dark. */
export function mermaidThemeFor(dataTheme: string | null | undefined): MermaidTheme {
  return dataTheme === "light" ? "default" : "dark";
}

const MERMAID_CONFIG = { startOnLoad: false, securityLevel: "strict" } as const;

// The theme the host renders with. Set by applyMermaidTheme(); read when
// mermaid is lazily loaded (the first diagram), never from the document.
let desiredTheme: MermaidTheme = "default";
// The theme mermaid was initialized with; null until the lazy import lands.
let activeTheme: MermaidTheme | null = null;

function loadMermaid(): Promise<typeof import("mermaid").default> {
  if (!mermaidPromise) {
    const theme = desiredTheme;
    activeTheme = theme;
    mermaidPromise = import("mermaid").then((m) => {
      m.default.initialize({ ...MERMAID_CONFIG, theme });
      return m.default;
    });
  }
  return mermaidPromise;
}

let renderSeq = 0;

/** Render every pending `div.mermaid` under `root`. Idempotent. */
export async function renderMermaidBlocks(root: ParentNode): Promise<void> {
  const pending = Array.from(
    root.querySelectorAll<HTMLElement>("div.mermaid:not([data-rendered])"),
  );
  if (pending.length === 0) return;
  let mermaid: typeof import("mermaid").default;
  try {
    mermaid = await loadMermaid();
  } catch {
    return; // bundler/offline failure: the raw source stays visible
  }
  for (const node of pending) {
    // The loadMermaid() await can straddle a streaming chunk swap that
    // detached this node; stamping a detached node would at best waste a
    // render and at worst resurrect it in the wrong transcript.
    if (!node.isConnected) continue;
    node.setAttribute("data-rendered", "");
    // DOMPurify strips data-src when the source contains `-->` (mXSS guard),
    // which is most mermaid edges; the sanitised textContent is the fallback.
    // The live editor never sanitises, so data-src (exact spelling) is there.
    const src = node.getAttribute("data-src") ?? node.textContent ?? "";
    try {
      const { svg } = await mermaid.render(`mmd-${Date.now().toString(36)}-${renderSeq++}`, src);
      node.innerHTML = svg;
    } catch {
      // Parse error (or jsdom without layout): show the source, keep the fence.
      node.classList.add("mermaid-error");
      node.textContent = src;
    }
  }
}

/** Drop data-rendered from every rendered block that still has its source,
 *  so the next renderMermaidBlocks pass redraws it under the active theme.
 *  Returns how many blocks were invalidated. */
export function invalidateRenderedMermaid(root: ParentNode): number {
  const nodes = root.querySelectorAll<HTMLElement>("div.mermaid[data-rendered][data-src]");
  for (const node of nodes) node.removeAttribute("data-rendered");
  return nodes.length;
}

/** Re-initialize mermaid when the caller flips the theme, then redraw every
 *  diagram that kept its source. Blocks without data-src keep the old theme
 *  until their next stream/editor swap. */
// ponytail: no data-src ⇒ no source to re-render from (textContent is the
// SVG after first render); add a source stash if stale diagrams ever matter.
export async function applyMermaidTheme(theme: MermaidTheme): Promise<void> {
  desiredTheme = theme;
  if (activeTheme === null || theme === activeTheme) return;
  activeTheme = theme;
  const mermaid = await loadMermaid();
  mermaid.initialize({ ...MERMAID_CONFIG, theme });
  invalidateRenderedMermaid(document);
  void renderMermaidBlocks(document);
}

let flushTimer: ReturnType<typeof setTimeout> | undefined;

function scheduleMermaid(node: HTMLElement): void {
  if (!node.isConnected) return;
  if (node.querySelector("div.mermaid:not([data-rendered])") === null) return;
  // Trailing-edge debounce: reset the timer on every mutation so renders
  // fire after a 250 ms quiet gap, not 250 ms after the first mutation.
  // Streaming chat swaps innerHTML per chunk; firing mid-stream would wipe
  // the freshly rendered SVG when the next chunk lands (the raw/SVG
  // oscillation bug). A complete fence mid-stream renders on the next gap.
  if (flushTimer !== undefined) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    void renderMermaidBlocks(node);
  }, 250);
}

/**
 * Action-shaped watcher: render mermaid blocks now and whenever the subtree
 * mutates. One observer on the app frame covers every render site (chat
 * transcripts, artifact docs, panels, the live editor) without per-component
 * hooks. The theme is the caller's business — call `applyMermaidTheme()` when
 * it changes.
 */
export function watchMermaid(node: HTMLElement): { destroy(): void } {
  const obs = new MutationObserver(() => scheduleMermaid(node));
  obs.observe(node, { childList: true, subtree: true });
  scheduleMermaid(node);
  return {
    destroy: () => {
      obs.disconnect();
      if (flushTimer !== undefined) {
        clearTimeout(flushTimer);
        flushTimer = undefined;
      }
    },
  };
}
