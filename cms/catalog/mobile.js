// Appended to the two catalog entry points, sharing their current search and filter state.
(() => {
  const narrow = matchMedia("(max-width: 700px)");
  const setup = () => {
    if (!narrow.matches) return;
    narrow.removeEventListener("change", setup);
    const en =
      document.documentElement.dataset.secondary === "1" ||
      (!document.documentElement.dataset.country &&
        document.documentElement.lang === "en");
    const dock = document.createElement("nav");
    dock.className = "catalog-dock";
    dock.setAttribute(
      "aria-label",
      en ? "Quick navigation" : "Navigare rapidă",
    );
    dock.hidden = true;
    const name = en ? "Categories" : t("Categorii");
    dock.innerHTML = `
    <button type="button">${icon("search")}${en ? "Search" : t("Caută")}</button>
    <button type="button" aria-haspopup="dialog">${icon("grid")}${name}</button>
    <button type="button">${icon("bookmark")}${en ? "Saved" : t("Salvate")}</button>
    <a href="${countryBase}${en ? "/en" : ""}/propune/">${icon("heart")}${en ? "Suggest" : t("Propune")}</a>`;
    const sheet = document.createElement("dialog");
    sheet.className = "category-sheet";
    sheet.setAttribute("aria-label", name);
    sheet.innerHTML = `<div><h2>${name}</h2><button type="button" aria-label="${en ? "Close" : t("Închide")}">${icon("x")}</button></div><section></section>`;
    document.body.append(dock, sheet);
    const [find, choose, bookmarks] = dock.querySelectorAll("button");
    const list = sheet.querySelector("section");
    const sync = () => {
      bookmarks.setAttribute("aria-pressed", String(savedOnly));
      choose.classList.toggle("filtered", selected !== "all");
    };
    sync();
    new MutationObserver(sync).observe(savedNav, {
      attributes: true,
      attributeFilter: ["aria-pressed"],
    });
    const observer = new IntersectionObserver(([entry]) => {
      dock.hidden = entry.boundingClientRect.bottom > 0;
    });
    observer.observe(categoriesBar);
    find.onclick = () => {
      search.focus({ preventScroll: true });
      search.select();
      search.scrollIntoView({ block: "center" });
    };
    choose.onclick = () => {
      list.replaceChildren(
        ...Array.from(categoriesBar.children, (b) => b.cloneNode(true)),
      );
      sheet.showModal();
      list.querySelector('[aria-pressed="true"]')?.focus();
    };
    sheet.querySelector("button").onclick = () => sheet.close();
    sheet.onclick = (e) => {
      if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top)
        sheet.close();
    };
    list.onclick = (e) => {
      const button = e.target.closest("[data-category]");
      if (!button) return;
      const original = Array.from(categoriesBar.children).find(
        (b) => b.dataset.category === button.dataset.category,
      );
      sheet.close();
      original.click();
      original.scrollIntoView({ block: "nearest", inline: "center" });
      scrollToCatalog();
    };
    bookmarks.onclick = () => {
      savedNav.click();
      scrollToCatalog();
    };
    narrow.addEventListener("change", () => {
      if (!narrow.matches) sheet.close();
    });
  };
  if (narrow.matches) setup();
  else narrow.addEventListener("change", setup);
})();
