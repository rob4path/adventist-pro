const fs = require('node:fs');
const path = require('node:path');
const { projects, categories, socialNetworkNames, promotion } = require('./src/content/catalog.js');

const englishText = require('./src/content/en/interface.json');
const englishProjects = require('./src/content/en/projects.json');

const root = __dirname;
const source = path.join(root, 'src');
const dist = path.join(root, 'dist');
const home = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
const origin = 'https://adventist-pro.techandfriends.ro';

// Reuse the catalog identity, footer and about dialog on each presentation page.
const identity = home.split('<!-- shared-identity:start -->')[1].split('<!-- shared-identity:end -->')[0].trimEnd();
const footer = home.slice(home.indexOf('  <footer>'), home.indexOf('</body>'))
  .replace('Despre proiect', 'Despre catalog');
const categoryById = new Map(categories.map(category => [category.id, category]));
const platformIcons = { Web: 'globe', Android: 'android', iOS: 'apple', Email: 'mail' };

function html(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function linkRow(url, label, icon, description) {
  return `<a class="resource-link" href="${html(url)}" target="_blank" rel="noopener noreferrer">
    <span class="resource-icon" data-icon="${icon}"></span>
    <span><strong>${html(label)}</strong>${description ? '<small>' + html(description) + '</small>' : ''}</span>
  </a>`;
}

function linksPanel(project) {
  const resources = (project.links || []).map(link =>
    linkRow(link.url, link.label, 'globe', new URL(link.url).hostname.replace(/^www\./, ''))
  ).join('');
  const appName = ['speranta-tv', 'radio-vocea-sperantei'].includes(project.id) ? 'Speranța+' : project.title;
  const stores = Object.entries(project.stores || {}).map(([name, url]) =>
    linkRow(url, name === 'Android' ? 'Google Play' : 'App Store', platformIcons[name], appName + ' · ' + name)
  ).join('');
  const social = Object.entries(project.social || {}).map(([network, url]) =>
    linkRow(url, socialNetworkNames[network], network)
  ).join('');
  const sections = [
    ['Linkuri utile', resources],
    ['Aplicația mobilă', project.url && stores],
    ['Rețele sociale', social]
  ].filter(([, rows]) => rows)
    .map(([heading, rows]) => '<section><h2>' + heading + '</h2>' + rows + '</section>');
  return sections.length ? '<aside class="links-panel" aria-label="Resurse oficiale">' + sections.join('\n') + '</aside>' : '';
}

function primaryLink(label, url, icon) {
  return `<a class="dark-button" href="${html(url)}" target="_blank" rel="noopener noreferrer"><span data-icon="${icon}"></span>${html(label)}</a>`;
}

function mainLinks(project) {
  if (project.platforms.includes('Email')) return primaryLink('Citește ediția', project.url, 'mail');
  if (project.url) return primaryLink('Website', project.url, 'globe');
  return Object.entries(project.stores).map(([platform, url]) =>
    primaryLink(platform === 'Android' ? 'Google Play' : 'App Store', url, platformIcons[platform])
  ).join(' ');
}

function projectPreview(project) {
  if (!project.url) {
    const screen = project.mobileScreenshots?.[0];
    const art = `<img src="assets/projects/${html(project.coverImage)}" alt="${html(project.previewAlt)}" width="1000" height="500" fetchpriority="high">`;
    const content = screen
      ? `<a href="assets/projects/${html(screen.file)}" aria-label="Deschide captura din aplicația ${html(project.title)}">${art}</a>`
      : art;
    return `<figure class="project-visual app-cover">${content}</figure>`;
  }
  const frame = `<div class="preview-frame">
              <div class="preview-toolbar"><span class="window-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${html(project.domain)}</span></div>
              <img src="assets/projects/${html(project.preview)}.webp" alt="${html(project.previewAlt)}" fetchpriority="high">
            </div>`;
  const screen = project.mobileScreenshots?.[0];
  const classes = 'project-visual visual-' + html(project.cover || project.categories[0]);
  if (!screen) return `<figure class="${classes}">
            ${frame}
          </figure>`;

  const src = 'assets/projects/' + html(screen.file);
  return `<figure class="${classes} with-mobile">
            ${frame}
            <a class="phone-preview" href="${src}">
              <span class="sr-only">Deschide captura la dimensiune completă. </span>
              <img src="${src}" width="${screen.width}" height="${screen.height}" alt="${html(screen.alt)}">
            </a>
          </figure>`;
}

function projectPage(project) {
  const route = 'proiecte/' + project.id + '/';
  const title = html(project.title);
  const tags = project.categories.map(id => {
    const category = categoryById.get(id);
    return `<span class="project-tag"><span data-icon="${category.icon}"></span>${html(category.name)}</span>`;
  }).join('');
  const platforms = project.platforms.map(name =>
    `<span class="platform-item"><span data-icon="${platformIcons[name]}"></span>${name}</span>`
  ).join('');
  const steps = project.steps.map(step =>
    `<li><div><h3>${html(step.title)}</h3><p>${html(step.text)}</p></div></li>`
  ).join('\n          ');
  return `<!doctype html>
<html lang="ro" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0d171b">
  <base href="../../">
  <title>${title} · adventist.pro</title>
  <meta name="description" content="${html(project.summary)}">
  <meta property="og:title" content="${title} · adventist.pro">
  <meta property="og:description" content="${html(project.summary)}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${origin}/assets/projects/${html(project.coverImage || project.preview + '.webp')}">
  <meta property="og:image:alt" content="${html(project.coverImage ? 'Copertă pentru ' + project.title : project.previewAlt)}">
  <link rel="canonical" href="${origin}/${route}">
  <link rel="icon" href="assets/semn.svg?v=polar" type="image/svg+xml">
  <link rel="preload" as="font" href="assets/dm-sans-latin.woff2" type="font/woff2" crossorigin>
  <script src="language.js"></script>
  <script src="theme.js"></script>
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="project.css">
  <link rel="stylesheet" href="ripple.css">
  <script src="ripple.js" defer></script>
  <script src="catalog.js" defer></script>
  <script src="site-ui.js" defer></script>
  <script src="project.js" defer></script>
</head>
<body class="project-page">
  <a class="skip" href="${route}#prezentare">Sari la prezentare</a>
  <main id="prezentare" class="project-main">
    <header class="project-banner" aria-labelledby="project-title">
      <div class="wrap feature-shell">${identity}
        <nav class="crumbs" aria-label="Poziția în catalog"><a href="./#catalog">Catalog</a><span aria-hidden="true">/</span><span aria-current="page">${title}</span></nav>
        <div class="project-intro">
          <div class="intro-copy">
            <div class="project-tags">${tags}</div>
            <h1 id="project-title">${title}</h1>
            <p class="intro-text">${html(project.detail)}</p>
            <div class="platform-list" aria-label="Platforme disponibile">${platforms}</div>
            <div class="project-actions">
              ${mainLinks(project)}
              <button class="copy-link" type="button" id="copy-link" hidden><span data-icon="link"></span>Copiază link</button>
            </div>
            <label class="share-fallback" hidden>Adresa paginii<input type="url" readonly></label>
          </div>
          ${projectPreview(project)}
        </div>
      </div>
    </header>
    <div class="wrap project-info">
      <section class="project-guide" aria-labelledby="guide-title">
        <h2 id="guide-title">${html(project.guideTitle)}</h2>
        <ol class="steps">
          ${steps}
        </ol>
      </section>
      ${linksPanel(project)}
    </div>
  </main>
${footer}</body>
</html>
`;
}

// Translatable homepage/template text is keyed by its Romanian source. Project
// names, external URLs, store listings and screenshots belong to their publishers.
function englishLabel(text) {
  if (!Object.hasOwn(englishText, text)) throw new Error(`Missing English text: ${text}`);
  return englishText[text];
}

function englishProject(project) {
  const translation = englishProjects[project.id];
  if (!translation) throw new Error(`Missing English project: ${project.id}`);
  return {
    ...project, ...translation,
    links: project.links?.map(link => ({ ...link, label: englishLabel(link.label) })),
    mobileScreenshots: project.mobileScreenshots?.map(screen => ({
      ...screen, label: englishLabel(screen.label), alt: englishLabel(screen.alt)
    }))
  };
}

function translateText(text) {
  const value = text.trim();
  return Object.hasOwn(englishText, value) ? text.replace(value, html(englishText[value])) : text;
}

// Show the current language. The link goes to the same page in the other one.
function languageToggle(lang, destination) {
  const english = lang === 'en';
  const target = english ? 'ro' : 'en';
  const code = lang.toUpperCase();
  const name = english ? 'English' : 'Română';
  const action = english ? 'Switch to Romanian' : 'Schimbă în engleză';
  return `<a data-language="${target}" href="${html(destination)}" hreflang="${target}"
              aria-label="${code} · ${name}. ${action}" title="${action}">
              <img class="language-flag" src="/assets/flags/${english ? 'gb' : 'ro'}.svg" width="24" height="16" alt="">
              <span>${code}</span>
            </a>`;
}

function languagePage(markup, route, lang) {
  const english = lang === 'en';
  const ro = '/' + route;
  const en = '/en/' + route;
  if (english) {
    markup = markup
      .replace('<html lang="ro"', '<html lang="en"')
      .replace(/>([^<>]+)</g, (_, text) => '>' + translateText(text) + '<')
      .replace(/(aria-label|placeholder|content)="([^"]*)"/g, (_, attribute, text) =>
        attribute + '="' + translateText(text) + '"')
      .replaceAll('Deschide captura din aplicația ', 'Open app screenshot: ')
      .replaceAll('content="Copertă pentru ', 'content="Project cover: ')
      .replace('content="ro_RO"', 'content="en_GB"')
      .replace('assets/catalog-preview.jpg', 'assets/catalog-preview-en.jpg')
      .replaceAll('content="' + origin + '/"', 'content="' + origin + '/en/"')
      .replace(/(src|href)="(assets\/[^"]+|[\w-]+\.(?:css|js))"/g, (match, attr, file) =>
        ['catalog.js', 'app.js'].includes(file) ? match : attr + '="/' + file + '"')
      .replace('<script src="/language.js">', '<script src="strings.js"></script>\n  <script src="/language.js">');
  }
  const canonical = english ? en : ro;
  return markup
    .replace('<!-- language-toggle -->', languageToggle(lang, english ? ro : en))
    .replace(/<link rel="canonical" href="[^"]+">/, `<link rel="canonical" href="${origin}${canonical}">
  <link rel="alternate" hreflang="ro" href="${origin}${ro}">
  <link rel="alternate" hreflang="en" href="${origin}${en}">
  <link rel="alternate" hreflang="x-default" href="${origin}${ro}">`);
}

function writeCatalogApp(directory, locale) {
  const vocabulary = require('./src/content/search/' + locale + '.json');
  for (const project of projects) {
    for (const field of ['aliases', 'primary', 'terms']) {
      const entries = vocabulary[project.id]?.[field];
      if (!Array.isArray(entries) || !entries.length ||
          !entries.every(entry => typeof entry === 'string' && entry.trim())) {
        throw new Error(`Missing search ${field} for ${project.id} (${locale})`);
      }
    }
  }
  const scripts = ['search.js', 'app.js'].map(name =>
    fs.readFileSync(path.join(source, 'scripts', name), 'utf8')
  );
  fs.writeFileSync(path.join(directory, 'app.js'), [
    'const searchTerms = ' + JSON.stringify(vocabulary) + ';', ...scripts
  ].join('\n'));
}

function build(output) {
  const en = path.join(output, 'en');
  fs.mkdirSync(en);
  fs.writeFileSync(path.join(output, 'index.html'), languagePage(home, '', 'ro'));
  fs.writeFileSync(path.join(en, 'index.html'), languagePage(home, '', 'en'));
  const localized = projects.map(englishProject);
  const englishCatalog = {
    categories: categories.map(category => ({ ...category, name: englishLabel(category.name) })),
    projects: localized, socialNetworkNames, promotion
  };
  const declarations = Object.entries(englishCatalog).map(([name, value]) =>
    `const ${name} = ${JSON.stringify(value)};`
  );
  fs.writeFileSync(path.join(en, 'catalog.js'), declarations.join('\n'));
  fs.writeFileSync(path.join(en, 'strings.js'), 'window.catalogStrings = ' + JSON.stringify(englishText) + ';');
  fs.cpSync(path.join(source, 'assets'), path.join(output, 'assets'), { recursive: true });
  // Keep the existing public URLs as contributors organize source files by role.
  fs.copyFileSync(path.join(source, 'content/catalog.js'), path.join(output, 'catalog.js'));
  fs.cpSync(path.join(source, 'styles'), output, { recursive: true });
  fs.cpSync(path.join(source, 'scripts'), output, {
    recursive: true, filter: file => !['search.js', 'app.js'].includes(path.basename(file))
  });
  writeCatalogApp(output, 'ro');
  writeCatalogApp(en, 'en');

  const ids = new Set();
  for (const project of projects) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.id) || ids.has(project.id)) {
      throw new Error(`Invalid or duplicate project ID: ${project.id}`);
    }
    ids.add(project.id);
    const route = 'proiecte/' + project.id + '/';
    const english = localized.find(entry => entry.id === project.id);
    for (const [language, directory, entry] of [['ro', output, project], ['en', en, english]]) {
      const target = path.join(directory, route);
      fs.mkdirSync(target, { recursive: true });
      fs.writeFileSync(path.join(target, 'index.html'), languagePage(projectPage(entry), route, language));
    }
  }
}

// Render first so a catalog error leaves the last successful preview available.
const staging = fs.mkdtempSync(path.join(root, '.build-'));
try {
  build(staging);
  fs.rmSync(dist, { recursive: true, force: true });
  fs.renameSync(staging, dist);
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
console.log(`Built Romanian and English catalogs with ${projects.length} project pages each.`);
