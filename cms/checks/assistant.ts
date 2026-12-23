import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyProject, type Member, type Role } from "../shared/model";
import { effectiveAccess, roleSummary, scopeLabel } from "../admin/roles";
import {
  applyTranslation,
  translationFields,
  readTranslation,
  makePrompt,
} from "../admin/translation";

test("Rezumatul accesului respectă selecția de proiecte și condițiile de revizuire", () => {
  const role: Role = {
    id: "reviewer",
    name: "Verificare",
    rights: ["review", "settings", "edit", "create"],
  };
  const person: Member = {
    role: role.id,
    email: "user@example.test",
    scope: "assigned",
    assigned: ["mybible"],
  };
  const granted = effectiveAccess(person, [role]);
  assert.deepEqual(granted, ["create", "edit"]);
  assert.match(roleSummary(granted), /Nu poate publica/);
  assert.equal(scopeLabel(person), "1 proiect selectat");
  person.scope = "all";
  assert.match(
    roleSummary(effectiveAccess(person, [role])),
    /datele de contact/,
  );
  assert.ok(
    !effectiveAccess(person, [{ ...role, rights: ["review"] }]).includes(
      "review",
    ),
  );
  assert.ok(
    effectiveAccess({ ...person, role: "root" }, []).includes("publish"),
  );
  assert.match(roleSummary([]), /doar vedea/);
});

test("Traducerile modifică numai textele selectate și păstrează sursa, adresele și textele existente", () => {
  const p = emptyProject("media");
  p.title = "Exemplu";
  p.detail = "Detalii";
  p.summary = "Rezumat";
  p.en = { ...p.en, summary: "Existing", steps: [] };
  p.url = "https://example.test/";
  p.steps = [{ title: "Ghid", text: "Deschide" }];
  p.roTerms = { aliases: [], primary: ["carte", "audio"], terms: [] };
  p.links = [{ url: p.url, label: "Detalii" }];
  p.mobileScreenshots = [
    {
      width: 320,
      height: 500,
      file: "demo.webp",
      alt: "Ecran",
      label: "Acasă",
    },
  ];
  const missing = translationFields(p, "en").filter((f) => !f.current);
  const prompt = makePrompt(p.title, "en", missing);
  assert.ok(!prompt.includes(p.url) && !prompt.includes(p.summary));
  const result = readTranslation(
    "```json\n" +
      JSON.stringify({
        detail: "Details",
        "steps.0.text": "Open",
        "link.0": "More",
        "screen.0.alt": "Screen",
        "search.primary": "book\naudio",
      }) +
      "\n```",
    missing,
  );
  const translated = applyTranslation(
    p,
    result.filter((c) => c.key !== "detail"),
  );
  assert.equal(translated.en.summary, "Existing");
  assert.equal(translated.en.detail, "");
  assert.deepEqual(translated.en.steps, [{ title: "", text: "Open" }]);
  assert.equal(translated.links?.[0].url, p.url);
  assert.equal(translated.links?.[0].en, "More");
  assert.equal(translated.mobileScreenshots?.[0].altEn, "Screen");
  assert.deepEqual(translated.enTerms.primary, ["book", "audio"]);
  assert.deepEqual(p.en.steps, []);
  assert.equal(p.mobileScreenshots[0].altEn, undefined);
  const reverse = translationFields(translated, "ro");
  const next = applyTranslation(
    translated,
    readTranslation('{"summary":"Rezumat nou"}', reverse),
  );
  assert.equal(next.summary, "Rezumat nou");
  assert.equal(next.en.summary, "Existing");
});

test("Răspunsurile invalide, goale sau cu alte proprietăți nu sunt aplicate", () => {
  const p = emptyProject("media");
  p.summary = "Test";
  const fields = translationFields(p, "en");
  for (const invalid of [
    "null",
    "[]",
    "{}",
    "{",
    '{"summary":""}',
    '{"summary":42}',
    '{"summary":"OK","url":"https://other.test/"}',
    '{"__proto__":"invalid"}',
    JSON.stringify({ summary: "x".repeat(8001) }),
  ]) {
    assert.throws(() => readTranslation(invalid, fields));
  }
  assert.equal(p.en.summary, "");
});
