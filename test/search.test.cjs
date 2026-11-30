const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { createProjectSearch } = require('../src/scripts/search.js');

const root = path.join(__dirname, '..');
const tasks = [
  ['toate-lucrurile-noi', 'filme despre Isus', 'mission outreach'],
  ['librarii-sola-scriptura', 'librarie in apropiere', 'bookshop near me'],
  ['adventist-romania', 'Adventist România', 'church departments'],
  ['blogul-presedintelui', 'Aurel Neatu', 'president blog'],
  ['resurse-pentru-slujire', 'buletin pentru pastori', 'church bulletin'],
  ['zecimi-si-daruri', 'aș vrea să dau zecimea', 'pay my tithe'],
  ['adra', 'ajutor umanitar', 'disaster relief'],
  ['ispravnicie', 'momentul darurilor', 'offering readings'],
  ['imnuri', 'proiectare imnuri', 'project song lyrics'],
  ['mybible', 'scoala de sabat', 'Bible reading plan'],
  ['academia-speranta', 'cursuri biblice', 'online Bible courses'],
  ['speranta-plus', 'Speranta Plus', 'live TV and radio'],
  ['radio-vocea-sperantei', 'RVS', 'radio station'],
  ['speranta-tv', 'TV în direct', 'watch live TV'],
  ['hope-discovery', 'producție video', 'film production'],
  ['hope-play', 'filme creștine', 'Christian movies'],
  ['viata-si-sanatate', 'cărți', 'books for kids'],
  ['curierul-adventist', 'numere vechi', 'Adventist magazine archive'],
  ['semnele-timpului', 'opinii despre religie', 'faith and society'],
  ['tineret-si-slujirea-copiilor', 'exploratori', 'Pathfinders'],
  ['copiii-regelui', 'activități pentru copii', 'kids activities']
];

for (const locale of ['ro', 'en']) {
  // Use the same localized titles, resource labels and descriptions as the site.
  const dir = path.join(root, 'dist', locale === 'en' ? 'en' : '');
  const catalog = readFileSync(path.join(dir, 'catalog.js'), 'utf8');
  const { projects, categories } = vm.runInNewContext(catalog + '\n;({projects, categories})');
  const vocabulary = require('../src/content/search/' + locale + '.json');
  const rank = createProjectSearch(projects, categories, vocabulary, locale);
  const first = query => rank(projects, query)[0]?.id;

  test(locale + ' — project names remain visible at every typed prefix', () => {
    for (const project of projects) {
      const name = project.title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      for (let length = 1; length <= name.length; length++) {
        const prefix = name.slice(0, length);
        assert.ok(rank(projects, prefix).some(hit => hit.id === project.id), prefix + ' → ' + project.title);
      }
    }
    for (const prefix of ['my', 'MY', 'myb', 'my bi', 'mybibl']) {
      assert.equal(first(prefix), 'mybible', prefix);
    }
    assert.equal(rank(projects, '?!').length, 0);
  });

  test(locale + ' — My Giving is an English-only search alias', () => {
    for (const query of ['my giv', 'My Giving', 'MyGiving']) {
      const hits = rank(projects, query).map(project => project.id);
      if (locale === 'en') assert.equal(hits[0], 'zecimi-si-daruri', query);
      else assert.ok(!hits.includes('zecimi-si-daruri'), query);
    }
    if (locale === 'ro') {
      assert.ok(!rank(projects, 'my').some(project => project.id === 'zecimi-si-daruri'));
    }
  });

  test(locale + ' — project names, primary intents and known spellings', () => {
    for (const project of projects) {
      const plain = project.title.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
      assert.equal(first(plain), project.id, plain);
    }
    for (const [id, ro, en] of tasks) {
      const query = locale === 'ro' ? ro : en;
      assert.equal(first(query), id, query);
    }
    assert.equal(first('mybibel'), 'mybible');
    assert.equal(first('Speranța+'), 'speranta-plus');
  });

  test(locale + ' — domains, paths and explicit device searches', () => {
    assert.equal(first('mybible.eu'), 'mybible');
    assert.equal(first('https://mybible.eu/ro/hymns/?ref=catalog'), 'imnuri');
    assert.equal(first('adventist.ro'), 'adventist-romania');
    assert.equal(first('presedinte.adventist.ro'), 'blogul-presedintelui');
    for (const query of ['iPhone', 'App Store']) {
      assert.deepEqual(new Set(rank(projects, query)), new Set(projects.filter(p => p.platforms.includes('iOS'))));
    }
  });

  test(locale + ' — filters, empty searches and editorial order', () => {
    const subset = projects.filter(p => p.categories.includes('media'));
    assert.equal(rank(subset, '  '), subset);
    assert.equal(rank(subset, 'RVS')[0].id, 'radio-vocea-sperantei');
    assert.equal(rank(subset, 'ADRA').length, 0);
    assert.equal(rank(projects, 'mybible pizza').length, 0);
    assert.equal(rank(projects, 'zzqxxyzz').length, 0);
  });
}
