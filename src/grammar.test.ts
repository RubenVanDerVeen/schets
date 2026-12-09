// Grammar-core conformance: the regexes every render surface matches on, the
// curve palette, the HTML escapes and the safe-subset fn compiler.
//
// Cases ported from the private-console suites (read-only port source):
// plot3d.test.ts (compileSurfaceFn), plot.test.ts (fn rewrite), markdown.test.ts
// (image size + pure amount), liveMarkdown.test.ts (size suffix) and
// citations.test.ts (citation markers).

import { describe, expect, it } from "vitest";
import {
  CITE_RE,
  CURVE_COLORS,
  IMG_SIZE_RE,
  PURE_AMOUNT_RE,
  SIZE_SUFFIX_RE,
  compileSurfaceFn,
  escapeAttr,
  escapeHtml,
  rewriteExprToMath,
  safeSubsetCompiler,
} from "./grammar.js";

/** The render arm derives its anchored form from the same pattern source:
 *  one pattern, flag forms per use-site. */
const CITE_ANCHORED_RE = new RegExp("^" + CITE_RE.source);

/** CITE_RE is the module-level /g twin: consumers reset lastIndex per use
 *  (as private-console's citations.ts does before its exec loop). */
function citeMatch(text: string): RegExpExecArray | null {
  CITE_RE.lastIndex = 0;
  return CITE_RE.exec(text);
}

/** The range rule the render + live arms apply to a captured percentage:
 *  only 0 < pct <= 100 is honored, everything else stays literal text.
 *  Grammar pins the shape, the arms pin the range. */
function honorsSize(pct: string): boolean {
  const n = parseFloat(pct);
  return n > 0 && n <= 100;
}

describe("IMG_SIZE_RE", () => {
  it("accepts a sized image token and captures alt, src and pct", () => {
    const m = IMG_SIZE_RE.exec("![alt](src.png){45%}")!;
    expect(m).not.toBeNull();
    expect(m[1]).toBe("alt");
    expect(m[2]).toBe("src.png");
    expect(m[3]).toBe("45");
  });

  it("rejects a missing or malformed suffix", () => {
    expect(IMG_SIZE_RE.test("![alt](src.png){45}")).toBe(false); // no percent sign
    expect(IMG_SIZE_RE.test("![alt](src.png)")).toBe(false); // no suffix
    expect(IMG_SIZE_RE.test("![alt](src.png){50 %}")).toBe(false); // space inside the brace
  });

  it("leaves the out-of-range percentage to the consumers' guard", () => {
    // {450%} is a syntactically valid suffix; the render/live arms drop it
    // with their 0 < pct <= 100 guard, so the suffix is never honored.
    const m = IMG_SIZE_RE.exec("![alt](src.png){450%}")!;
    expect(m[3]).toBe("450");
    expect(honorsSize(m[3])).toBe(false);
  });
});

describe("SIZE_SUFFIX_RE", () => {
  it("accepts the {N%} suffix form", () => {
    expect(SIZE_SUFFIX_RE.exec("{45%}")![1]).toBe("45");
    expect(SIZE_SUFFIX_RE.exec("{37.5%}")![1]).toBe("37.5");
  });

  it("rejects malformed suffixes", () => {
    expect(SIZE_SUFFIX_RE.test("{45}")).toBe(false); // no percent sign
    expect(SIZE_SUFFIX_RE.test("{50 %}")).toBe(false); // space inside the brace
    expect(SIZE_SUFFIX_RE.test("45%")).toBe(false); // no braces
    expect(SIZE_SUFFIX_RE.test("")).toBe(false);
  });

  it("keeps an out-of-range percentage out of the honored set", () => {
    expect(honorsSize(SIZE_SUFFIX_RE.exec("{450%}")![1])).toBe(false);
    expect(honorsSize(SIZE_SUFFIX_RE.exec("{45%}")![1])).toBe(true);
  });
});

describe("CITE_RE", () => {
  it("captures kind and id", () => {
    const m = citeMatch("[web:abc]")!;
    expect(m).not.toBeNull();
    expect(m[1]).toBe("web");
    expect(m[2]).toBe("abc");
  });

  it("captures the local and session kinds", () => {
    expect(citeMatch("[local:report.pdf]")![1]).toBe("local");
    expect(citeMatch("[local:report.pdf]")![2]).toBe("report.pdf");
    expect(citeMatch("[session:abc-123]")![1]).toBe("session");
    expect(citeMatch("[session:abc-123]")![2]).toBe("abc-123");
  });

  it("rejects unknown kinds and empty ids", () => {
    expect(citeMatch("[foo:abc]")).toBeNull();
    expect(citeMatch("[web:]")).toBeNull();
  });

  it("loops over every marker in a text", () => {
    CITE_RE.lastIndex = 0;
    const kinds: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = CITE_RE.exec("See [local:a.md] and [web:b]")) !== null) kinds.push(m[1]);
    expect(kinds).toEqual(["local", "web"]);
  });

  it("derives the anchored render form from the same pattern", () => {
    const m = CITE_ANCHORED_RE.exec("[web:abc]")!;
    expect(m[1]).toBe("web");
    expect(m[2]).toBe("abc");
  });
});

describe("PURE_AMOUNT_RE", () => {
  it("accepts pure amounts", () => {
    for (const s of ["1", "1,5", "1.5.2", "12", "0,25"]) {
      expect(PURE_AMOUNT_RE.test(s)).toBe(true);
    }
  });

  it("rejects anything that is not a pure amount", () => {
    for (const s of ["1 5", "a1", "", "1a", "1,5 "]) {
      expect(PURE_AMOUNT_RE.test(s)).toBe(false);
    }
  });
});

describe("CURVE_COLORS", () => {
  it("is the d3 schemeCategory10 palette", () => {
    expect(CURVE_COLORS).toHaveLength(10);
    expect(CURVE_COLORS[0]).toBe("#1f77b4");
    expect(CURVE_COLORS[9]).toBe("#17becf");
  });
});

describe("escapeHtml / escapeAttr", () => {
  it("escapes the html-unsafe characters", () => {
    expect(escapeHtml("<b>&</b>")).toBe("&lt;b&gt;&amp;&lt;/b&gt;");
  });

  it("escapes quotes for attributes", () => {
    expect(escapeAttr('a"b&c<d>')).toBe("a&quot;b&amp;c&lt;d&gt;");
  });
});

describe("compileSurfaceFn", () => {
  it("compiles the safe subset over x and y", () => {
    expect(compileSurfaceFn("x^2 + y^2")!(2, 3)).toBe(13);
    expect(compileSurfaceFn("2x")!(3, 100)).toBe(6);
    expect(compileSurfaceFn("x y")!(2, 3)).toBe(6); // implicit multiplication
    expect(compileSurfaceFn("x*y")!(2, 3)).toBe(6);
    expect(compileSurfaceFn("sqrt(x^2 + y^2)")!(3, 4)).toBe(5);
    expect(compileSurfaceFn("sin(x) * cos(y)")!(0, 0)).toBeCloseTo(0);
    expect(compileSurfaceFn("pi")!(0, 0)).toBeCloseTo(Math.PI);
    expect(compileSurfaceFn("sign(x)")!(0, 0)).toBe(0);
    expect(compileSurfaceFn("e^x")!(1, 0)).toBeCloseTo(Math.E);
  });

  it("rejects unknown tokens and syntax errors", () => {
    expect(compileSurfaceFn("z")).toBeNull(); // identifier outside the subset
    expect(compileSurfaceFn("hello")).toBeNull();
    expect(compileSurfaceFn("2 +")).toBeNull();
    expect(compileSurfaceFn("x; import os")).toBeNull();
    expect(compileSurfaceFn("")).toBeNull(); // empty
    expect(compileSurfaceFn("nthRoot(x, 3)")).toBeNull(); // call outside the whitelist
  });

  it("compiles a single-t expression and still rejects unknown identifiers", () => {
    const f = compileSurfaceFn("t^2 + 2t", ["t"]);
    expect(f).not.toBeNull();
    expect(f!(3, 0)).toBe(15);
    expect(compileSurfaceFn("z", ["t"])).toBeNull();
  });
});

describe("rewriteExprToMath", () => {
  it("substitutes constants as numeric literals", () => {
    // function-plot's evaluators know no `pi`/`e` symbol.
    expect(rewriteExprToMath("0.5 + 2/(1*pi)*sin(1*pi*x)")).toBe(
      "0.5+2/(1*3.14159265358979)*sin(1*3.14159265358979*x)",
    );
    expect(rewriteExprToMath("e^x")).toBe("2.718281828459045^x");
  });

  it("keeps whitelisted function names", () => {
    expect(rewriteExprToMath("sign(x)")).toBe("sign(x)");
  });

  it("makes implicit multiplication explicit", () => {
    expect(rewriteExprToMath("2x + 3pi")).toBe("2*x+3*3.14159265358979");
  });

  it("falls back to the raw string outside the subset", () => {
    expect(rewriteExprToMath("nthRoot(x, 3)")).toBe("nthRoot(x, 3)");
  });
});

describe("safeSubsetCompiler", () => {
  it("compiles the safe subset into a callable", () => {
    const fn = safeSubsetCompiler.compile("x*y", ["x", "y"]);
    expect(fn).not.toBeNull();
    expect(fn!(2, 3)).toBe(6);
  });

  it("rejects an unknown variable", () => {
    expect(safeSubsetCompiler.compile("x*y", ["x"])).toBeNull();
  });

  it("has parity with compileSurfaceFn", () => {
    for (const expr of ["x^2 + y^2", "pi", "e^x", "2x", "sign(x)", "z", "nthRoot(x)", ""]) {
      const viaCompiler = safeSubsetCompiler.compile(expr, ["x", "y"]);
      const direct = compileSurfaceFn(expr, ["x", "y"]);
      expect(viaCompiler === null).toBe(direct === null);
      if (viaCompiler && direct) expect(viaCompiler(2, 3)).toBe(direct(2, 3));
    }
  });
});
