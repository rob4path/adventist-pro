// Index each project once, using the vocabulary of the current catalog page.
function createProjectSearch(projects, categories, vocabulary, locale) {
  const english = locale === 'en';
  const stopWords = new Set((english
    ? 'a an and are at by can do for from how i in is me my of on or the to want where with find'
    : 'a ai al ale am ar as ca care caut ce cu cum de din doresc dori dupa gasesc imi in la lui ma o pe pentru pot prin sa si un unde vrea vreau'
  ).split(' '));

  // Group common word forms without stemming short brand names or acronyms.
  const forms = english ? [
    'child children kid kids', 'app apps application applications', 'film films movie movies',
    'book books', 'hymn hymns', 'song songs', 'course courses', 'prayer prayers',
    'tithe tithes tithing', 'offering offerings', 'donation donations',
    'lesson lessons', 'church churches', 'programme programmes program programs',
    'bookshop bookshops bookstore bookstores', 'study studies studying'
  ] : [
    'biblie biblia bibliei', 'biblic biblica biblice biblici', 'imn imnuri imnul imnurile',
    'cantare cantari cantarea cantarile cantarilor', 'vers versuri versurile',
    'proiectare proiectez proiecteaza proiectam proiectie proiectii',
    'donatie donatii donatia donatiile', 'donez dona doneaza donezi',
    'ofer dau oferim ofera oferi', 'zecime zecimi zecimea zecimii zeciuiala',
    'dar daruri darul darurile darurilor', 'copil copii copiii copiilor copilul copilului',
    'carte carti cartea cartile cartilor', 'librarie librarii libraria librariile',
    'biserica biserici bisericii bisericile', 'curs cursuri cursul cursurile',
    'studiu studii studiul', 'lectie lectii lectiile', 'rugaciune rugaciuni rugaciunea',
    'film filme filmul filmele', 'aplicatie aplicatii aplicatia aplicatiile app',
    'crestin crestina crestine crestini', 'ascult asculta ascultare', 'citesc citeste citire citi',
    'urmaresc urmareste urmari', 'platesc plateste plata', 'cant cante canta'
  ];
  const equivalents = new Map();
  for (const group of [...forms, 'ios iphone ipad', 'android androide']) {
    const words = group.split(' ');
    for (const word of words) equivalents.set(word, words[0]);
  }

  function normalize(text) {
    return text.toLocaleLowerCase(locale).normalize('NFD').replace(/\p{M}/gu, '')
      .replace(/['’]s\b/g, '').replace(/\+/g, ' plus ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function tokens(text) {
    return normalize(text).replace(/\bapp store\b/g, 'ios').replace(/\bgoogle play\b/g, 'android')
      .split(' ').filter(word => word && !stopWords.has(word))
      .map(word => equivalents.get(word) || word);
  }

  function webAddress(value) {
    if (!/^(?:https?:\/\/)?(?:[\w-]+\.)+[\w-]+(?:[/?#][^\s]*)?$/i.test(value)) return '';
    try {
      const url = new URL(/^https?:/i.test(value) ? value : 'https://' + value);
      return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '');
    } catch { return ''; }
  }

  const categoryNames = new Map(categories.map(category => [category.id, category.name]));
  const index = new Map(projects.map(project => {
    const { aliases, primary, terms } = vocabulary[project.id];
    const title = normalize(project.title);
    const names = [project.title, ...aliases].map(normalize);
    const address = project.url ? webAddress(project.url) : '';
    const wordWeights = new Map();
    function add(texts, weight) {
      for (const text of texts) {
        for (const word of tokens(text)) {
          wordWeights.set(word, Math.max(weight, wordWeights.get(word) || 0));
        }
      }
    }

    add([project.title], 16);
    add(aliases, 13);
    add(primary, 12);
    add(terms, 10);
    const platforms = [...project.platforms];
    if (platforms.includes('iOS') || platforms.includes('Android')) {
      platforms.push(...(english ? ['mobile app', 'phone'] : ['aplicație mobilă', 'telefon']));
    }
    if (platforms.includes('Web')) platforms.push('website', 'site', 'browser');
    add([...platforms, ...project.categories.map(id => categoryNames.get(id))], 9);
    add([project.domain || '', project.summary], 6);
    if (!english && project.keywords) add([project.keywords], 6);
    add([project.guideTitle, project.detail, ...project.steps.flatMap(s => [s.title, s.text]),
      ...(project.links || []).map(link => link.label)], 3);

    return [project.id, {
      titleKey: title.replaceAll(' ', ''), titleWords: tokens(title),
      nameKeys: new Set(names.map(name => name.replaceAll(' ', ''))),
      topics: new Set(primary.map(term => tokens(term).join(' '))),
      phrases: new Set(terms.map(term => tokens(term).join(' '))),
      intents: [...primary, ...terms, ...aliases].map(term => new Set(tokens(term))),
      address, host: address.split('/')[0], wordWeights
    }];
  }));

  // One missing, extra, substituted or transposed letter. Never fuzz acronyms.
  function oneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length) {
      const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
      return shorter.slice(i) === longer.slice(i + 1);
    }
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function wordMatch(weights, word, allowPrefix, allowTypo) {
    if (weights.has(word)) return weights.get(word);
    let best = 0;
    for (const [candidate, weight] of weights) {
      if (allowPrefix && word.length >= 2 && candidate.startsWith(word)) {
        best = Math.max(best, weight * 0.55);
      } else if (allowTypo && word.length >= 5 && weight >= 10 && oneEdit(word, candidate)) {
        best = Math.max(best, weight * 0.3);
      }
    }
    return best;
  }

  return function rank(candidates, input) {
    const raw = input.trim();
    if (!raw) return candidates;
    const address = webAddress(raw);
    const text = address || raw;
    const key = normalize(text).replaceAll(' ', '');
    const words = [...new Set(tokens(text))];
    const phrase = words.join(' ');

    function score(project, allowTypo) {
      const row = index.get(project.id);
      if (address) {
        if (row.address === address) return [6, 0];
        if (row.host === address) return [5, -row.address.length];
        if (row.address && address.startsWith(row.address + '/')) return [4, row.address.length];
        if (row.address.startsWith(address)) return [3, -row.address.length];
        return null;
      }
      // Match the literal name before using words normalized for topic searches.
      // "my" is meaningful in MyBible even though we ignore it in "pay my tithe".
      if (!key) return null;
      if (key === row.titleKey) return [8, 0];
      if (row.nameKeys.has(key)) return [7, 0];
      if (row.titleKey.startsWith(key)) return [6, 0];
      if (key.length >= 2 && [...row.nameKeys].some(name => name.startsWith(key))) {
        return [row.topics.has(phrase) ? 5 : 4, 0];
      }
      if (!words.length) return null;
      let strength = 0;
      for (const [i, word] of words.entries()) {
        if ((word === 'ios' || word === 'android') &&
            !project.platforms.includes(word === 'ios' ? 'iOS' : 'Android')) return null;
        const weight = wordMatch(row.wordWeights, word, i === words.length - 1, allowTypo);
        if (!weight) return null;
        strength += weight;
      }
      if (row.topics.has(phrase)) return [5, strength];
      if (row.titleWords.join(' ').startsWith(phrase + ' ')) return [3, strength];
      if (row.phrases.has(phrase)) return [2, strength];
      const sameIntent = words.length > 1 && row.intents.some(intent => words.every(word => intent.has(word)));
      return [sameIntent ? 1 : 0, strength];
    }

    function matches(allowTypo) {
      return candidates.map(project => ({ project, score: score(project, allowTypo) }))
        .filter(hit => hit.score);
    }
    let hits = matches(false);
    if (!hits.length && words.some(word => word.length >= 5)) hits = matches(true);
    // Stable ties keep the catalog's editorial order within each relevance tier.
    return hits.sort((a, b) => b.score[0] - a.score[0] || b.score[1] - a.score[1])
      .map(hit => hit.project);
  };
}

if (typeof module !== 'undefined') module.exports = { createProjectSearch };
