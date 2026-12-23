export function adminLink(lang) {
  return `<a class="admin-link" href="/admin/">
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="10" width="16" height="12" rx="3"/>
      <path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/>
    </svg>
    ${lang === "en" ? "Admin" : "Administrare"}
  </a>`;
}

export function withAdminLink(markup, lang) {
  if (markup.includes('class="admin-link"')) return markup;
  return markup.replace(
    /<button class="about" type="button">[^<]*<\/button>/,
    (about) => `<div class="footer-links">${about}${adminLink(lang)}</div>`,
  );
}
