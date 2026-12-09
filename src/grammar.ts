// The shared note-syntax grammar: the regexes every render surface matches on,
// the curve palette, the HTML escapes and the safe-subset function compiler.
// One grammar, both sides: the TS front end and backend/pdf_render.py agree on
// the whitelisted funcs/consts, implicit multiplication and `^` as power.
//
// Ported from private-console (read-only port source):
// frontend/src/lib/{markdown,liveMarkdown,citations,plot3d}.ts.

/** d3 schemeCategory10 — matches function-plot's default look closely enough
 *  that the legend doesn't look out of place when the user hasn't overridden
 *  a color. */
export const CURVE_COLORS: readonly string[] = [
  "#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd",
  "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf",
];

/** Sized image token `![alt](src){N%}` — the render arm's inline extension
 *  matches the whole token. The 0 < pct <= 100 range rule lives with the
 *  consumers (render + live), not in the pattern. */
export const IMG_SIZE_RE = /^!\[([^\]]*)\]\(([^)\s]+)\)\{(\d{1,3}(?:\.\d+)?)%\}/;

/** The `{N%}` suffix probe — the live editor matches the remainder after the
 *  base image token. Same trailing shape as IMG_SIZE_RE, anchored on its own. */
export const SIZE_SUFFIX_RE = /^\{(\d{1,3}(?:\.\d+)?)%\}/;

/** Citation marker `[kind:id]` — one pattern, two flag forms: the /g loop form
 *  lives here (consumers reset `lastIndex` per use, as the source does); the
 *  render arm's inline tokenizer derives the anchored form from this source
 *  (`new RegExp("^" + CITE_RE.source)`). Never fork the pattern itself. */
export const CITE_RE = /\[(local|session|web):([^\]]+)\]/g;

/** Pure amount (`1`, `1,5`, `1.5.2`) — the math-inline guard that keeps
 *  `$100$` literal. */
export const PURE_AMOUNT_RE = /^\d+([.,]\d+)*$/;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const FUNCS = new Set([
  "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh",
  "sqrt", "cbrt", "log", "log2", "log10", "exp", "abs", "floor", "ceil", "round", "min", "max", "sign",
]);
const CONSTS: Record<string, string> = { pi: "Math.PI", tau: "2 * Math.PI", e: "Math.E" };
// Numeric literals for the plain-math form: function-plot's evaluators
// (math-codegen over Math, interval-arithmetic) know no `pi`/`e` symbols.
const CONSTS_NUM: Record<string, string> = {
  pi: "3.14159265358979",
  tau: "6.283185307179586",
  e: "2.718281828459045",
};

const TOKEN_RE = /[A-Za-z_]+|\d+\.?\d*|\.\d+|[()+\-*/^%,]|\s+/g;

// One token grammar, two emitters: `js` for the compiled closure (3D
// surfaces/lines/vectors), `math` for the plain-math source function-plot
// evaluates (2D viewer). Both walk the same classified parts, so the two
// renderers cannot drift apart.
type PartKind = "val" | "func" | "const" | "lparen" | "rparen" | "op";
type Part = { text: string; kind: PartKind };

/** Tokenize + classify an expression against the safe subset. null when the
 *  expression is outside it (unknown identifier, unknown character). */
function parseExpr(expr: string, vars: Set<string>): Part[] | null {
  if (typeof expr !== "string" || !expr.trim() || expr.length > 512) return null;
  const toks = expr.match(TOKEN_RE) ?? [];
  if (toks.join("").replace(/\s+/g, "").length !== expr.replace(/\s+/g, "").length) return null; // unknown chars
  const parts: Part[] = [];
  for (const t of toks) {
    if (/^\s+$/.test(t)) continue;
    if (vars.has(t)) parts.push({ text: t, kind: "val" });
    else if (FUNCS.has(t)) parts.push({ text: t, kind: "func" });
    else if (t in CONSTS) parts.push({ text: t, kind: "const" });
    else if (/^[A-Za-z_]+$/.test(t)) return null; // unknown identifier
    else if (/^(\d|\.\d)/.test(t)) parts.push({ text: t, kind: "val" });
    else if (t === "(") parts.push({ text: t, kind: "lparen" });
    else if (t === ")") parts.push({ text: t, kind: "rparen" });
    else parts.push({ text: t, kind: "op" }); // + - * / ^ % ,
  }
  return parts;
}

/** Emit the classified parts. `js` → JavaScript source for `new Function`,
 *  `math` → plain-math source (constants as literals, `^` kept as power). */
function emit(parts: Part[], mode: "js" | "math"): string {
  const out: string[] = [];
  let prev: PartKind | "start" = "start";
  for (const p of parts) {
    // Implicit multiplication: a value/call followed by a value/call/"(".
    const star = prev === "val" || prev === "rparen";
    if (p.kind === "val") {
      if (star) out.push("*");
      out.push(p.text);
    } else if (p.kind === "func") {
      if (star) out.push("*"); // "2sin(x)" style
      out.push(mode === "js" ? `Math.${p.text}` : p.text);
    } else if (p.kind === "const") {
      if (star) out.push("*");
      out.push(mode === "js" ? CONSTS[p.text] : CONSTS_NUM[p.text]);
    } else if (p.kind === "lparen") {
      if (star) out.push("*");
      out.push("(");
    } else if (p.kind === "rparen") {
      out.push(")");
    } else {
      out.push(mode === "js" && p.text === "^" ? "**" : p.text);
    }
    prev = p.kind === "func" ? "lparen" : p.kind; // a call must be followed by "("
  }
  return out.join(mode === "js" ? " " : "");
}

/** Compile an expression of the safe subset into a numeric closure over the
 *  given variables. null when the expression is outside the subset. */
export function compileSurfaceFn(
  expr: string,
  variables: readonly string[] = ["x", "y"],
): ((x: number, y: number) => number) | null {
  const vars = [...variables];
  const parts = parseExpr(expr, new Set(vars));
  if (!parts) return null;
  const js = emit(parts, "js");
  try {
    // Compile success alone decides (mirrors the python side): a surface that
    // is non-finite at some sample point is a NaN gap, not a compile failure.
    return new Function(...vars, `"use strict"; return (${js});`) as (x: number, y: number) => number;
  } catch {
    return null;
  }
}

/**
 * Rewrite an expression into the plain-math source function-plot's evaluators
 * understand: constants become numeric literals (their namespaces know no
 * `pi`/`e`), implicit multiplication becomes explicit (`2x` → `2*x`), `^`
 * stays the power operator. Outside the subset the raw expression is returned
 * unchanged — the caller then keeps the raw string.
 */
export function rewriteExprToMath(expr: string, variables: string[] = ["x", "y"]): string {
  const parts = parseExpr(expr, new Set(variables));
  return parts ? emit(parts, "math") : expr;
}

/** The seam a host implements to evaluate a plot expression. */
export interface FnCompiler {
  compile(expr: string, variables: readonly string[]): ((...vals: number[]) => number) | null;
}

/** The single default compiler: the safe subset above, wrapped into the
 *  variadic shape the seam speaks. */
export const safeSubsetCompiler: FnCompiler = {
  compile: (expr, variables) => {
    const fn = compileSurfaceFn(expr, variables);
    return fn ? (...vals: number[]) => fn(vals[0] ?? 0, vals[1] ?? 0) : null;
  },
};
