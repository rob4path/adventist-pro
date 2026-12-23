import { analyzeLinks, linkNames, maxLinks } from "/proposal-links.js";
(() => {
  const t = (ro, en) => (document.documentElement.lang === "en" ? en : ro);
  const form = document.querySelector("#proposal");
  const more = document.querySelector("#more-links");
  const add = document.querySelector("#add-link");
  const feedback = document.querySelector("#feedback");
  const submit = form.querySelector("[type=submit]");
  const title = submit.querySelector("span");
  const original = title.textContent;
  const thanks = document.querySelector("#thanks");
  add.onclick = () => {
    if (more.children.length >= maxLinks - 1) return;
    const row = document.createElement("div");
    const input = document.createElement("input");
    input.name = "link";
    input.placeholder = "https://";
    input.inputMode = "url";
    input.maxLength = 2048;
    input.setAttribute("aria-label", t("Link suplimentar", "Additional link"));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", t("Elimină linkul", "Remove link"));
    remove.onclick = () => {
      row.remove();
      add.hidden = false;
      validate();
      add.focus();
    };
    row.append(input, remove);
    const note = document.createElement("small");
    note.id = "link-note-" + ++count;
    note.setAttribute("aria-live", "polite");
    row.append(note);
    watch(input, note);
    more.append(row);
    add.hidden = more.children.length >= maxLinks - 1;
    input.focus();
  };
  let count = 0;
  function watch(input, note) {
    input.setAttribute("aria-describedby", note.id);
    input.addEventListener("input", () => {
      feedback.hidden = true;
      validate();
    });
    input.addEventListener("blur", () => validate(false, input));
  }
  watch(
    form.querySelector("[name=link]"),
    document.getElementById("link-note"),
  );
  function validate(submit = false, blur = null) {
    const fields = [...form.querySelectorAll("[name=link]")];
    const results = analyzeLinks(fields.map((f) => f.value));
    let bad = null;
    results.forEach((info, i) => {
      const field = fields[i],
        note = document.getElementById(field.getAttribute("aria-describedby"));
      const empty = !field.value.trim();
      const error = empty && i !== 0 ? "" : info.error;
      const show = error && (error !== "invalid" || submit || field === blur);
      field.setAttribute("aria-invalid", show ? "true" : "false");
      note.classList.toggle("problem", !!show);
      note.textContent = show
        ? errors[error]
        : empty || error
          ? ""
          : info.primary
            ? t("Site principal", "Primary website")
            : info.type === "Web"
              ? t("Link suplimentar", "Additional link")
              : linkNames[info.type];
      if (!error && !empty && (submit || blur === field))
        field.value = info.href;
      if (error && !bad) bad = field;
    });
    if (submit && bad) bad.focus();
    return !bad;
  }
  const errors = {
    invalid: t(
      "Introdu o adresă publică validă, de exemplu exemplu.ro. Folosește HTTPS.",
      "Enter a valid public address such as example.org. Use HTTPS.",
    ),
    duplicate: t("Ai adăugat deja acest link.", "You already added this link."),
    store: t(
      "Ai deja un link pentru acest magazin. Păstrează doar unul.",
      "You already have a link for this app store. Keep just one.",
    ),
    links: t(
      "Verifică linkurile. Folosește adrese HTTPS publice.",
      "Check the links. Use public HTTPS addresses.",
    ),
    title: t("Completează numele proiectului.", "Enter the project name."),
    description: t("Adaugă o scurtă descriere.", "Enter a short description."),
    email: t("Verifică adresa de e-mail.", "Check the email address."),
    limit: t(
      "Ai trimis mai multe propuneri. Încearcă din nou peste un minut.",
      "Please wait a minute before sending another suggestion.",
    ),
    form: t(
      "Nu am putut trimite propunerea. Încearcă din nou.",
      "We couldn’t send your suggestion. Please try again.",
    ),
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled || !validate(true)) return;
    for (const name of ["title", "description", "email"]) {
      const field = form.elements.namedItem(name);
      field.value = field.value.trim();
      if (!field.reportValidity()) return;
    }
    const values = new FormData(form);
    const data = {
      kind: values.get("kind"),
      title: values.get("title"),
      description: values.get("description"),
      links: values
        .getAll("link")
        .map((s) => s.trim())
        .filter(Boolean),
      email: values.get("email").trim() || undefined,
      website_check: values.get("website_check"),
    };
    feedback.hidden = true;
    submit.disabled = true;
    title.textContent = t("Se trimite…", "Sending…");
    try {
      const response = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "omit",
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        feedback.textContent = errors[result.error] || errors.form;
        feedback.hidden = false;
        return;
      }
      form.reset();
      more.replaceChildren();
      validate();
      add.hidden = false;
      form.hidden = true;
      thanks.hidden = false;
      thanks.focus();
    } catch {
      feedback.textContent = errors.form;
      feedback.hidden = false;
    } finally {
      submit.disabled = false;
      title.textContent = original;
    }
  };
  document.querySelector("#another").onclick = () => {
    thanks.hidden = true;
    form.hidden = false;
    form.elements.namedItem("title").focus();
  };
})();
