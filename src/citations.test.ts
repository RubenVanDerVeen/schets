import { describe, it, expect } from "vitest";
import {
  renderCitations,
  looksLikeWebUrl,
  normalizeWebUrl,
  citedSourcesFromText,
} from "./citations.js";

describe("renderCitations", () => {
  it("returns a single text segment when there are no citations", () => {
    const result = renderCitations("hello world");
    expect(result).toEqual([{ type: "text", value: "hello world" }]);
  });

  it("parses a 2-citation string into correct segments", () => {
    const input =
      "See [local:report.pdf] and also [web:https://example.com] for details.";
    const result = renderCitations(input);
    expect(result).toEqual([
      { type: "text", value: "See " },
      { type: "cite", kind: "local", id: "report.pdf" },
      { type: "text", value: " and also " },
      { type: "cite", kind: "web", id: "https://example.com" },
      { type: "text", value: " for details." },
    ]);
  });

  it("handles a session citation kind", () => {
    const result = renderCitations("[session:abc-123]");
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ type: "cite", kind: "session", id: "abc-123" });
  });

  it("returns empty array for empty string", () => {
    expect(renderCitations("")).toEqual([]);
  });
});

describe("looksLikeWebUrl", () => {
  it("accepts http(s) urls", () => {
    expect(looksLikeWebUrl("https://example.com")).toBe(true);
    expect(looksLikeWebUrl("http://example.com")).toBe(true);
  });
  it("accepts bare domains/paths with a dot", () => {
    expect(looksLikeWebUrl("en.wikipedia.org/wiki/esp32")).toBe(true);
  });
  it("rejects dotless slugs", () => {
    expect(looksLikeWebUrl("espressif-esp32-s3")).toBe(false);
  });
  it("rejects ids with whitespace", () => {
    expect(looksLikeWebUrl("not a url")).toBe(false);
  });
});

describe("normalizeWebUrl", () => {
  it("leaves http(s) urls untouched", () => {
    expect(normalizeWebUrl("https://example.com")).toBe("https://example.com");
  });
  it("prefixes https:// onto bare domains", () => {
    expect(normalizeWebUrl("en.wikipedia.org/wiki/esp32")).toBe(
      "https://en.wikipedia.org/wiki/esp32",
    );
  });
});

describe("citedSourcesFromText", () => {
  it("dedups markers in first-appearance order", () => {
    const text =
      "Start [web:espressif-esp32-s3] then [local:spec.md] then [web:espressif-esp32-s3] again.";
    const out = citedSourcesFromText(text);
    expect(out.map((s) => s.id)).toEqual(["espressif-esp32-s3", "spec.md"]);
  });

  it("resolves a url for url-like web ids, null for slugs", () => {
    const out = citedSourcesFromText(
      "[web:en.wikipedia.org/wiki/esp32] vs [web:espressif-esp32-s3]",
    );
    const byId = Object.fromEntries(out.map((s) => [s.id, s]));
    expect(byId["en.wikipedia.org/wiki/esp32"].url).toBe(
      "https://en.wikipedia.org/wiki/esp32",
    );
    expect(byId["espressif-esp32-s3"].url).toBeNull();
  });

  it("leaves local and session url null", () => {
    const out = citedSourcesFromText("[local:dossiers/spec.md] [session:abc123]");
    const byId = Object.fromEntries(out.map((s) => [s.id, s]));
    expect(byId["dossiers/spec.md"]).toMatchObject({ kind: "local", url: null });
    expect(byId["abc123"]).toMatchObject({ kind: "session", url: null });
  });

  it("returns empty array when nothing is cited", () => {
    expect(citedSourcesFromText("plain text, no markers")).toEqual([]);
  });
});
