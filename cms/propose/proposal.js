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
    if (more.children.length >= 2) return;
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
      add.focus();
    };
    row.append(input, remove);
    more.append(row);
    add.hidden = more.children.length >= 2;
    input.focus();
  };
  const errors = {
    links: t(
      "Verifică linkurile. Folosește adrese HTTPS publice.",
      "Check the links. Use public HTTPS addresses.",
    ),
    platform: t(
      "Adaugă cel mult un link pentru fiecare platformă.",
      "Add at most one link per platform.",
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
    if (submit.disabled) return;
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
