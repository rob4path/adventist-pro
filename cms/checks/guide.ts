import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const built = (file: string) => readFileSync("dist/" + file, "utf8");

test("Ghidul are adresă directă, fără indexare sau legături din paginile publice", () => {
  const guide = built("documentatie/index.html");
  assert.match(guide, /name="robots" content="noindex, nofollow/);
  assert.match(
    built("_headers"),
    /\/documentatie\/\*\n +X-Robots-Tag: noindex/,
  );
  for (const prefix of ["", "en/", "propune/", "en/propune/"]) {
    assert.doesNotMatch(built(prefix + "index.html"), /\/documentatie\//);
  }
  for (const [, anchor] of guide.matchAll(/href="#([a-z-]+)"/g)) {
    assert.ok(guide.includes('id="' + anchor + '"'), anchor);
  }
  for (const [, file, id] of guide.matchAll(
    /href="\/(assets\/symbols\/\w\.svg)#([a-z-]+)"/g,
  )) {
    assert.ok(built(file).includes('id="' + id + '"'), id);
  }
  for (const file of ["guide.css", "guide.js"])
    assert.ok(built("documentatie/" + file).length);
});
