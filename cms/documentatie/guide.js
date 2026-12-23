(() => {
  const topics = [...document.querySelectorAll("#ghid details")];
  const all = document.getElementById("all");
  const expanded = () => topics.every((item) => item.open);
  function update() {
    const open = expanded();
    all.querySelector("span").textContent = open
      ? "Restrânge tot"
      : "Extinde tot";
    all
      .querySelector("use")
      .setAttribute(
        "href",
        "/assets/symbols/c.svg#chevrons-" + (open ? "down-up" : "up-down"),
      );
  }
  all.hidden = false;
  all.addEventListener("click", () => {
    const next = !expanded();
    topics.forEach((topic) => (topic.open = next));
  });
  for (const topic of topics) topic.addEventListener("toggle", update);
  update();

  function reveal(hash) {
    const topic = document.getElementById(hash.slice(1));
    if (!topics.includes(topic)) return;
    topic.open = true;
    topic.querySelector("summary").focus({ preventScroll: true });
    topic.scrollIntoView();
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (
      link &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    )
      reveal(link.hash);
  });
  window.addEventListener("hashchange", () => reveal(location.hash));
  reveal(location.hash);
})();
