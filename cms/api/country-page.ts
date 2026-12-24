import { homepage, languageToggle } from "./render.js";
import { proposalPage } from "../propose/page.js";
import english from "../../src/content/en/interface.json" with { type: "json" };
import { languages, platformHost } from "../shared/countries";
import { originalSite, type Tenant } from "./tenant";
const esc = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const phrases: Record<string, string[]> = {
  "Numele site-ului sau al aplicației": [
    "Name der Website oder App",
    "Nom du site ou de l’application",
    "Nome del sito o dell’app",
  ],
  "Ce oferă proiectul și cui îi este util?": [
    "Was bietet das Projekt und für wen?",
    "Que propose le projet et à qui s’adresse-t-il ?",
    "Cosa offre il progetto e a chi si rivolge?",
  ],
  "Ce vrei să faci?": [
    "Was möchtest du tun?",
    "Que souhaitez-vous faire ?",
    "Cosa vuoi fare?",
  ],
  "Primul site devine adresa principală. Poți adăuga și alte site-uri, rețele sociale și câte un link pentru fiecare magazin de aplicații.":
    [
      "Die erste Website ist die Hauptadresse. Weitere Websites, soziale Netzwerke und ein Link pro App-Store sind möglich.",
      "Le premier site est le site principal. Vous pouvez ajouter d’autres sites, des réseaux sociaux et un lien par boutique d’applications.",
      "Il primo sito è quello principale. Puoi aggiungere altri siti, profili social e un link per ogni store.",
    ],
  "Mulțumim! Echipa va verifica informațiile trimise și va decide dacă proiectul se potrivește în catalog.":
    [
      "Vielen Dank! Unser Team prüft deinen Vorschlag.",
      "Merci ! Notre équipe examinera votre proposition.",
      "Grazie! Il nostro team valuterà la tua proposta.",
    ],
  "Proiecte adventiste,": [
    "Adventistische Projekte",
    "Projets adventistes,",
    "Progetti avventisti,",
  ],
  "într-un singur loc.": [
    "an einem Ort.",
    "au même endroit.",
    "in un unico posto.",
  ],
  "Catalog digital": [
    "Digitales Verzeichnis",
    "Répertoire numérique",
    "Catalogo digitale",
  ],
  "Caută o aplicație, un site sau o resursă…": [
    "App, Website oder Material suchen…",
    "Rechercher une application, un site…",
    "Cerca un’app, un sito o una risorsa…",
  ],
  "Explorează proiectele": [
    "Projekte entdecken",
    "Explorer les projets",
    "Esplora i progetti",
  ],
  Proiecte: ["Projekte", "Projets", "Progetti"],
  Rezultate: ["Ergebnisse", "Résultats", "Risultati"],
  Salvate: ["Gespeichert", "Favoris", "Salvati"],
  "Proiecte salvate": [
    "Gespeicherte Projekte",
    "Projets favoris",
    "Progetti salvati",
  ],
  "Toate platformele": [
    "Alle Plattformen",
    "Toutes les plateformes",
    "Tutte le piattaforme",
  ],
  Toate: ["Alle", "Tous", "Tutti"],
  Catalog: ["Verzeichnis", "Catalogue", "Catalogo"],
  "Despre proiect": ["Über uns", "À propos", "Chi siamo"],
  "Despre catalog": ["Über uns", "À propos", "Chi siamo"],
  "Despre adventist.pro": [
    "Über das Verzeichnis",
    "À propos du catalogue",
    "Informazioni sul catalogo",
  ],
  "Niciun proiect găsit": [
    "Keine Projekte gefunden",
    "Aucun projet trouvé",
    "Nessun progetto trovato",
  ],
  "Arată toate proiectele": [
    "Alle Projekte anzeigen",
    "Afficher tous les projets",
    "Mostra tutti i progetti",
  ],
  "Proiectele pe care le salvezi rămân în acest browser.": [
    "Gespeicherte Projekte bleiben in diesem Browser.",
    "Vos favoris restent dans ce navigateur.",
    "I progetti salvati rimangono in questo browser.",
  ],
  "Încearcă alt cuvânt sau schimbă filtrele pentru a vedea mai multe proiecte.":
    [
      "Ändere die Filter oder den Suchbegriff.",
      "Essayez une autre recherche ou modifiez les filtres.",
      "Prova un’altra ricerca o modifica i filtri.",
    ],
  Categorii: ["Kategorien", "Catégories", "Categorie"],
  Caută: ["Suche", "Rechercher", "Cerca"],
  Propune: ["Vorschlagen", "Proposer", "Proponi"],
  Închide: ["Schließen", "Fermer", "Chiudi"],
  Administrare: ["Verwaltung", "Administration", "Gestione"],
  "Linkuri utile": ["Nützliche Links", "Liens utiles", "Link utili"],
  "Rețele sociale": ["Soziale Medien", "Réseaux sociaux", "Social"],
  "Aplicația mobilă": ["Mobile App", "Application mobile", "App mobile"],
  "Descoperă proiectul": [
    "Projekt entdecken",
    "Découvrir le projet",
    "Scopri il progetto",
  ],
  "Descoperă aplicația": [
    "App entdecken",
    "Découvrir l’application",
    "Scopri l’app",
  ],
  Recomand: ["Empfehlen", "Recommander", "Consiglia"],
  "Înscriu proiectul meu": ["Eigenes Projekt", "Mon projet", "Il mio progetto"],
  "Numele proiectului": ["Projektname", "Nom du projet", "Nome del progetto"],
  "Link către site sau aplicație": [
    "Website oder App",
    "Site ou application",
    "Sito o app",
  ],
  Descriere: ["Beschreibung", "Description", "Descrizione"],
  "E-mail de contact": ["E-Mail", "Adresse e-mail", "E-mail"],
  "(opțional)": ["(optional)", "(facultatif)", "(facoltativo)"],
  "Adaugă alt link": ["Link hinzufügen", "Ajouter un lien", "Aggiungi link"],
  "Trimite propunerea": ["Vorschlag senden", "Envoyer", "Invia proposta"],
  "Înapoi la catalog": [
    "Zurück zum Verzeichnis",
    "Retour au catalogue",
    "Torna al catalogo",
  ],
  "Am primit propunerea!": [
    "Vorschlag erhalten!",
    "Proposition reçue !",
    "Proposta ricevuta!",
  ],
  "Propune alt proiect": ["Weiteres Projekt", "Autre projet", "Altro progetto"],
  "Propune un proiect": [
    "Projekt vorschlagen",
    "Proposer un projet",
    "Proponi un progetto",
  ],
  "Echipa verifică fiecare propunere înainte de publicare.": [
    "Alle Vorschläge werden vor der Veröffentlichung geprüft.",
    "Chaque proposition est vérifiée avant publication.",
    "Il team verifica le proposte prima della pubblicazione.",
  ],
  "Doar echipa de administrare vede adresa ta.": [
    "Nur das Team sieht deine E-Mail-Adresse.",
    "Seule l’équipe verra votre adresse.",
    "Solo il team vedrà il tuo indirizzo.",
  ],
  "Proiect adăugat în lista ta.": [
    "Projekt gespeichert.",
    "Projet enregistré.",
    "Progetto salvato.",
  ],
  "Proiect eliminat din lista ta.": [
    "Projekt entfernt.",
    "Projet retiré.",
    "Progetto rimosso.",
  ],
};
const extra: Record<string, string> = {
  "Propune un proiect": "Suggest a project",
  Propune: "Suggest",
  Caută: "Search",
  Categorii: "Categories",
  Închide: "Close",
  Administrare: "Admin",
};
function strings(lang: string) {
  const i = ["de", "fr", "it"].indexOf(lang);
  const dict: Record<string, string> =
    lang === "ro" ? {} : { ...english, ...extra };
  if (i >= 0)
    for (const [key, values] of Object.entries(phrases)) dict[key] = values[i];
  return dict;
}
export function countryHtml(
  body: string,
  t: Tenant,
  secondary: boolean,
  project = false,
) {
  const { country: c, prefix, canonical } = t;
  if (originalSite(t)) return body;
  const profile = c.profile,
    lang = secondary ? "en" : c.lang;
  const dict = strings(lang);
  const label = profile.name || "adventist.pro";
  const title = secondary ? profile.headlineEn : profile.headline;
  const desc =
    (secondary ? profile.descriptionEn : profile.description) ||
    (
      {
        de: "Entdecke adventistische Apps, Websites und digitale Angebote.",
        fr: "Découvrez les applications, sites et ressources adventistes.",
        it: "Scopri app, siti e risorse avventiste.",
        ro: "Descoperă aplicații, site-uri și resurse adventiste.",
      } as Record<string, string>
    )[lang] ||
    "Discover Adventist apps, websites and resources.";
  const about = (secondary ? profile.aboutEn : profile.about) || desc;
  const legal = secondary ? profile.legalEn : profile.legal;
  const seo = (secondary ? profile.seoEn : profile.seo) || desc;
  const logo = profile.logo
    ? prefix + "/assets/projects/" + profile.logo
    : "/assets/semn.svg";

  const ui = (key: string) => dict[key] ?? key;
  if (!secondary && lang !== "ro") {
    // Replace interface labels only. Project titles and body copy stay verbatim.
    body = body
      .replace(/>([^<>]+)</g, (all, value) => {
        const v = value.trim();
        if (
          project &&
          ![
            "Sari la prezentare",
            "Catalog",
            "Linkuri utile",
            "Rețele sociale",
            "Aplicația mobilă",
            "Despre catalog",
            "Administrare",
          ].includes(v)
        )
          return all;
        return Object.hasOwn(dict, v)
          ? ">" + value.replace(v, esc(dict[v])) + "<"
          : all;
      })
      .replace(/(aria-label|placeholder)="([^"]*)"/g, (all, key, v) =>
        Object.hasOwn(dict, v) ? key + '="' + esc(dict[v]) + '"' : all,
      );
  }
  body = body
    .replace(
      /<html lang="[a-z]+"/,
      '<html lang="' +
        lang +
        '" data-country="' +
        c.code +
        '" data-secondary="' +
        Number(secondary) +
        '"',
    )
    .replace(/<script src="(?:\/en\/)?strings.js"><\/script>/g, "")
    .replace(/<nav class="language-picker"[\s\S]*?<\/nav>/, (markup) => {
      if (c.lang === "en") return "";
      if (c.lang === "ro") return markup;
      const target = secondary ? c.lang : "en";
      const dest = markup.match(/href="([^"]*)"/)?.[1] || "/";
      return (
        '<nav class="language-picker"><a href="' +
        dest +
        '" data-language="' +
        target +
        '" hreflang="' +
        target +
        '" aria-label="' +
        languages[target] +
        '">' +
        lang.toUpperCase() +
        " ⇄</a></nav>"
      );
    })
    .replace(
      /(href|content)="https:\/\/adventistpro-cms\.techandfriends\.ro\//g,
      (_, attr) => attr + '="' + canonical + "/",
    )
    .replaceAll('hreflang="ro"', 'hreflang="' + c.lang + '"')
    .replace(
      /(href|action)="\/(?=(?:admin\/|en\/|proiecte\/|propune\/|api\/|#|"))/g,
      '$1="' + prefix + "/",
    )
    .replace(
      /(src|href)="(?:\/)?assets\/projects\/(upload-)/g,
      '$1="' + prefix + "/assets/projects/$2",
    )
    .replace(
      /(src|href)="(?:\/)?assets\/semn.svg(?:\?v=polar)?"/g,
      '$1="' + logo + '"',
    )
    .replace('type="image/svg+xml"', "")
    .replaceAll(
      '<span>adventist<span class="brand-suffix">.pro</span></span>',
      () =>
        profile.name
          ? "<span>" + esc(label) + "</span>"
          : '<span>adventist<span class="brand-suffix">.pro</span></span>',
    )
    .replaceAll(" · adventist.pro<", () => " · " + esc(label) + "<")
    .replace(
      /<script src="(?:\/)?language.js"><\/script>/,
      '<script src="/language.js"></script>',
    )
    .replace(
      /(src|href)="((?:app|theme|promotion|site-ui|platform-menu|ripple|style|project)\.(?:js|css))"/g,
      '$1="/$2"',
    )
    .replace(/(src|href)="assets\//g, '$1="/assets/');
  if (!project) {
    const proposal = body.includes('id="proposal"');
    body = body
      .replace(
        /<title>.*?<\/title>/,
        () =>
          "<title>" +
          esc(
            (proposal ? ui("Propune un proiect") + " · " : "") +
              label +
              " · " +
              c.name,
          ) +
          "</title>",
      )
      .replace(
        /<meta name="description" content=".*?">/,
        () => '<meta name="description" content="' + esc(seo) + '">',
      )
      .replace(
        /<meta property="og:(?:title|description|image:alt|locale|site_name)"[^>]*>/g,
        "",
      )
      .replace(
        "</head>",
        () =>
          '<meta property="og:title" content="' +
          esc(label + " · " + c.name) +
          '"><meta property="og:description" content="' +
          esc(seo) +
          '"></head>',
      )
      .replace(
        /<h1 id="hero-title">.*?<\/h1>/,
        () =>
          '<h1 id="hero-title">' +
          (title
            ? esc(title)
            : esc(ui("Proiecte adventiste,")) +
              "<br><span>" +
              esc(ui("într-un singur loc.")) +
              "</span>") +
          "</h1>",
      )
      .replace(
        /(<h1[^>]*>.*?<\/h1>\s*)<p>.*?<\/p>/,
        (_, h) => h + "<p>" + esc(desc) + "</p>",
      )
      .replace(
        /<span>(?:Propune|Suggest|Vorschlagen|Proposer|Proponi)<span class="wide">.*?<\/span><\/span>/,
        () => "<span>" + esc(ui("Propune")) + "</span>",
      )
      .replace(
        /<span data-icon="grid"><\/span>[^<]+<\/div>/,
        () => '<span data-icon="grid"></span>' + esc(c.name) + "</div>",
      );
    if (proposal) {
      const hint =
        (
          {
            de: "Empfiehl eine Website oder App für die adventistische Gemeinschaft. Du kannst auch dein eigenes Projekt einreichen.",
            fr: "Recommandez un site ou une application à la communauté adventiste, ou proposez votre propre projet.",
            it: "Consiglia un sito o un’app alla comunità avventista oppure presenta il tuo progetto.",
            ro: "Recomandă un site sau o aplicație pentru comunitatea adventistă ori înscrie propriul proiect.",
          } as Record<string, string>
        )[lang] ||
        "Recommend a website or app for the Adventist community, or submit your own project.";
      body = body.replace(
        /<h1>.*?<\/h1>\s*<p>.*?<\/p>/,
        () =>
          "<h1>" +
          esc(ui("Propune un proiect")) +
          "</h1><p>" +
          esc(hint) +
          "</p>",
      );
    }
  }
  const aboutKey = Object.keys(english).find((k) =>
    k.startsWith("O carte pentru acasă"),
  )!;
  dict[aboutKey] = esc(about);
  dict["Despre adventist.pro"] = esc(label + " · " + c.name);
  const globals = JSON.stringify(dict).replaceAll("<", "\\u003c");
  const color = profile.color;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const ink =
    rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114 > 145000 ? "#091e23" : "#ffffff";
  const styles = color
    ? "<style>:root,:root[data-theme]{--action:" +
      color +
      ";--accent-line:" +
      color +
      ";--action-ink:" +
      ink +
      "}.site-hero,.project-banner{background:linear-gradient(120deg,#0d252b,color-mix(in srgb," +
      color +
      " 45%,#10292e))}</style>"
    : "";
  return body
    .replace(
      '<script src="/language.js">',
      () =>
        "<script>window.catalogStrings=" +
        globals +
        ';</script><script src="/language.js">',
    )
    .replace("</head>", () => styles + "</head>")
    .replace("</footer>", () =>
      legal
        ? '<p style="padding:12px 4%;font-size:13px">' +
          esc(legal) +
          "</p></footer>"
        : "</footer>",
    );
}
export function landing(t: Tenant, path: string) {
  const en = path.startsWith("/en/");
  const lang = en ? "en" : "ro";
  const locale = t.country.lang;
  const dict = strings(locale);
  const translate = (ro: string, english: string) =>
    locale === "ro" ? ro : dict[ro] || english;
  const markup = path.includes("propune")
    ? proposalPage(
        lang,
        languageToggle(lang, en ? "/propune/" : "/en/propune/"),
        translate,
      )
    : homepage(lang);
  return new Response(countryHtml(markup, t, en), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}
export function countryCatalog(body: string, t: Tenant, en: boolean) {
  if (en || t.country.lang === "ro") return body;
  const name = strings(t.country.lang)["Toate"] || "All";
  return body.replace('"name":"Toate"', '"name":' + JSON.stringify(name));
}
