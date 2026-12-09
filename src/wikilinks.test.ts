import { describe, expect, it } from "vitest";
import {
  matchWikilink, buildResolution, resolveTarget,
  autocompleteQuery, filterCandidates, type LinkIndex,
} from "./wikilinks.js";

const INDEX: LinkIndex = {
  version: 1, built_at: 0, root: "/mnt/nas", base: "notes",
  notes: {
    "notes/Foo.md": { title: "Foo", aliases: [], tags: [] },
    "notes/deep/dir/Foo.md": { title: "Deep Foo", aliases: [], tags: [] },
    "notes/Bar.md": { title: "Bar Note", aliases: ["barred"], tags: [] },
  },
  links: [], backlinks: {}, unresolved: [], orphans: [], tags: {},
};

describe("matchWikilink", () => {
  it("matches plain, path, heading, label forms at start", () => {
    expect(matchWikilink("[[Foo]] rest")).toEqual(
      { target: "Foo", heading: null, label: null, raw: "[[Foo]]" });
    expect(matchWikilink("[[a/B#H|lbl]]")).toEqual(
      { target: "a/B", heading: "H", label: "lbl", raw: "[[a/B#H|lbl]]" });
  });
  it("rejects non-links and empty targets", () => {
    expect(matchWikilink("x [[Foo]]")).toBeNull();
    expect(matchWikilink("[not]")).toBeNull();
    expect(matchWikilink("[[  ]]")).toBeNull();
  });
});

describe("resolution", () => {
  const res = buildResolution(INDEX);
  it("basename, case-insensitive, shortest path wins", () => {
    expect(resolveTarget("foo", res)).toBe("notes/Foo.md");
  });
  it("path form disambiguates, with or without base prefix / .md", () => {
    expect(resolveTarget("deep/dir/Foo", res)).toBe("notes/deep/dir/Foo.md");
    expect(resolveTarget("notes/deep/dir/Foo.md", res)).toBe("notes/deep/dir/Foo.md");
  });
  it("aliases resolve; unknown is null", () => {
    expect(resolveTarget("Barred", res)).toBe("notes/Bar.md");
    expect(resolveTarget("Nope", res)).toBeNull();
  });
});

describe("autocompleteQuery", () => {
  it("open [[ returns the partial query", () => {
    expect(autocompleteQuery("see [[Fo")).toBe("Fo");
    expect(autocompleteQuery("see [[")).toBe("");
  });
  it("closed or absent link returns null", () => {
    expect(autocompleteQuery("see [[Foo]]")).toBeNull();
    expect(autocompleteQuery("plain text")).toBeNull();
    expect(autocompleteQuery("see [[Foo#He")).toBeNull(); // heading part: no note query
  });
});

describe("filterCandidates", () => {
  const res = buildResolution(INDEX);
  it("matches on title, path, alias; empty query lists all (capped)", () => {
    expect(filterCandidates("bar", INDEX, res).map((c) => c.path)).toEqual(["notes/Bar.md"]);
    expect(filterCandidates("", INDEX, res).length).toBe(3);
  });
  it("insert uses basename when unique, base-relative path when ambiguous", () => {
    const inserts = new Map(filterCandidates("foo", INDEX, res).map((c) => [c.path, c.insert]));
    expect(inserts.get("notes/Foo.md")).toBe("Foo");
    expect(inserts.get("notes/deep/dir/Foo.md")).toBe("deep/dir/Foo");
  });
});
