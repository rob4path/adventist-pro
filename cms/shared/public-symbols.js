// Prepended to the CMS copy of site-ui.js. Only trusted, local assets are used.
function customSymbol(name) {
  if (typeof name !== "string") return;
  if (/^lucide:[a-z][a-z0-9-]*$/.test(name)) {
    const id = name.slice(7);
    return (
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/assets/symbols/' +
      id[0] +
      ".svg#" +
      id +
      '"></use></svg>'
    );
  }
  if (/^upload-[a-f0-9-]+\.png$/.test(name))
    return (
      '<img class="icon" alt="" src="' +
      countryBase +
      "/assets/projects/" +
      name +
      '">'
    );
  if (name.startsWith("glyph:")) {
    const span = document.createElement("span");
    span.className = "icon glyph";
    span.setAttribute("aria-hidden", "true");
    span.textContent = name.slice(6);
    return span.outerHTML;
  }
}
