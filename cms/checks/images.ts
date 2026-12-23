import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { coverPrompt, examples, sources } from "../admin/cover-prompt";
import { coverArt, cardStyles } from "../shared/card-art.js";

test("Promptul include sursa selectată și exemplul real din catalog", () => {
  const [web, play, ios] = sources({
    url: "https://site.ro",
    stores: {
      Android: "https://play.google.com/store/apps/details?id=exemplu",
      iOS: "https://apps.apple.com/ro/app/id123",
    },
  });
  for (const example of examples) {
    assert.ok(existsSync("dist/assets/projects/" + example.file));
    const source = example.mobile ? play : web;
    const text = coverPrompt("Cărți", source, example);
    for (const value of [
      "Cărți",
      source.url,
      "https://adventistpro-cms.techandfriends.ro/assets/projects/" +
        example.file,
      example.style,
      "1000 × 500",
    ])
      assert.ok(text.includes(value));
    assert.ok(!text.includes(ios.url));
  }
  assert.ok(coverPrompt("Nume", ios, examples[3]).includes(ios.url));
});
test("Sunt excluse sursele invalide și adresele cu date de autentificare", () => {
  for (const url of [
    undefined,
    "",
    "javascript:alert(1)",
    "https://",
    "https://test:parola@exemplu.ro/",
  ])
    assert.deepEqual(sources({ url }), []);
});
test("Previzualizarea cardului folosește grafica publică, inclusiv în lipsa unei coperți", () => {
  assert.match(cardStyles, /aspect-ratio:2\.18/);
  assert.match(
    coverArt({ preview: "site", cover: "misiune" }),
    /projects\/site.webp/,
  );
  assert.match(coverArt({ cover: "daruri" }), /gift-device/);
  assert.match(
    coverArt({ cover: "daruri", coverImage: "custom.webp" }),
    /projects\/custom.webp/,
  );
});
