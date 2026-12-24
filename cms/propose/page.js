import { adminLink } from "../shared/footer.js";
const icon = (name) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="/assets/symbols/' +
  name[0] +
  ".svg#" +
  name +
  '"></use></svg>';
export function proposalPage(
  lang,
  languageToggle,
  translate = (ro, english) => ro,
) {
  const en = lang === "en",
    t = (ro, english) => (en ? english : translate(ro, english));
  const home = en ? "/en/" : "/";
  const title = t("Propune un proiect", "Suggest a project");
  const hint = t(
    "Recomandă un site sau o aplicație utilă comunității adventiste din România. Poți înscrie și un proiect la care lucrezi.",
    "Recommend a website or app for the Adventist community in Romania. You can also submit a project you work on.",
  );
  return `<!doctype html>
<html lang="${lang}" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0d171b">
  <meta name="description" content="${hint}">
  <title>${title} · adventist.pro</title>
  <link rel="icon" href="/assets/semn.svg">
  ${en ? '<script src="/en/strings.js"></script>' : ""}
  <script src="/language.js"></script>
  <script src="/theme.js"></script>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/ripple.css">
  <link rel="stylesheet" href="/proposal.css">
  <script src="/ripple.js" defer></script>
  <script type="module" src="/proposal.js"></script>
</head>
<body class="proposal">
  <header class="wrap feature-identity">
    <a class="brand" href="${home}"><img src="/assets/semn.svg" alt=""><span>adventist<span class="brand-suffix">.pro</span></span></a>
    <nav class="language-picker" aria-label="${t("Selectează limba", "Choose language")}">${languageToggle}</nav>
    <button id="theme-toggle" class="theme-toggle" hidden>
      <span class="theme-sun">${icon("sun")}</span><span class="theme-moon">${icon("moon")}</span>
    </button>
  </header>
  <main class="wrap proposal-layout">
    <section class="intro">
      <a class="back" href="${home}#catalog">${icon("arrow-left")}${t("Înapoi la catalog", "Back to catalog")}</a>
      <h1>${t("Propune <span>un proiect.</span>", "Suggest <span>a project.</span>")}</h1>
      <p>${hint}</p>
      <svg class="flight" viewBox="0 0 408 142" fill="none" aria-hidden="true">
        <path d="M5 113C58 140 178 107 164 72C148 31 77 103 187 101C228 100 252 74 288 56" stroke="currentColor" stroke-width="2" stroke-dasharray="4 7" stroke-linecap="round"/>
        <path d="M278 40L384 8L318 53Z" fill="#d6fff5"/><path d="M318 53L384 8L310 83Z" fill="#5bb7b0"/><path d="M310 83L327 64L338 68Z" fill="#3c8587"/><path d="M320 58L384 8L355 79Z" fill="#92e3d6"/>
        <path d="M227 20v16m-8-8h16m139 71v10m-5-5h10M56 59v9m-4.5-4.5h9" stroke="#92e3d6" stroke-linecap="round" stroke-width="2"/>
        <g fill="#c2fbf2"><circle cx="185" cy="38" r="2"/><circle cx="275" cy="114" r="2.5"/><circle cx="90" cy="82" r="2"/></g>
      </svg>
    </section>
    <div class="paper">
      <form id="proposal" method="post" action="/api/proposals">
        <fieldset class="kind">
          <legend class="sr-only">${t("Ce vrei să faci?", "What would you like to do?")}</legend>
          <label><input type="radio" name="kind" value="recommend" checked>${icon("heart")}${t("Recomand", "Recommend")}</label>
          <label><input type="radio" name="kind" value="submit">${icon("folder-plus")}${t("Înscriu proiectul meu", "Submit my project")}</label>
        </fieldset>
        <label>${t("Numele proiectului", "Project name")}<input name="title" required maxlength="140" placeholder="${t("Numele site-ului sau al aplicației", "Website or app name")}"></label>
        <div class="links">
          <label>${t("Link către site sau aplicație", "Website or app link")}<input name="link" inputmode="url" autocomplete="url" required maxlength="2048" placeholder="https://"></label>
          <small id="link-note" aria-live="polite"></small><div id="more-links"></div>
          <button type="button" class="add" id="add-link">${icon("plus")}${t("Adaugă alt link", "Add another link")}</button>
          <small>${t("Primul site devine adresa principală. Poți adăuga și alte site-uri, rețele sociale și câte un link pentru fiecare magazin de aplicații.", "The first website is primary. You can add more sites, social profiles and one link per app store.")}</small>
        </div>
        <label>${t("Descriere", "Description")}
          <textarea name="description" required rows="3" maxlength="1500" placeholder="${t("Ce oferă proiectul și cui îi este util?", "What does the project offer and who is it for?")}"></textarea>
        </label>
        <label><span>${t("E-mail de contact", "Contact email")} <em>${t("(opțional)", "(optional)")}</em></span>
          <input type="email" name="email" maxlength="254" autocomplete="email" placeholder="${t("nume@exemplu.ro", "name@example.com")}">
          <small>${t("Doar echipa de administrare vede adresa ta.", "Only the review team can see your address.")}</small>
        </label>
        <input hidden name="website_check" tabindex="-1" autocomplete="off">
        <p id="feedback" role="alert" hidden></p>
        <button type="submit" class="dark-button">${icon("send")}<span>${t("Trimite propunerea", "Send suggestion")}</span></button>
        <small class="note">${t("Echipa verifică fiecare propunere înainte de publicare.", "Our team reviews every submission before publication.")}</small>
      </form>
      <section id="thanks" hidden tabindex="-1" aria-live="polite">
        ${icon("circle-check")}
        <h2>${t("Am primit propunerea!", "Submission received!")}</h2>
        <p>${t("Mulțumim! Echipa va verifica informațiile trimise și va decide dacă proiectul se potrivește în catalog.", "Thank you! Our team will review the details and decide whether the project fits the catalog.")}</p>
        <a class="dark-button" href="${home}#catalog">${t("Înapoi la catalog", "Back to catalog")}${icon("arrow-right")}</a>
        <button type="button" id="another">${t("Propune alt proiect", "Suggest another project")}</button>
      </section>
    </div>
  </main>
  <footer class="proposal-footer">${adminLink(lang)}</footer>
</body></html>`;
}
