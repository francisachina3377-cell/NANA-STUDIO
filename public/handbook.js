(() => {
  "use strict";

  const searchInput = document.querySelector("#handbook-search");
  const clearButton = document.querySelector("#clear-search");
  const emptyState = document.querySelector("#search-empty");
  const sections = [...document.querySelectorAll(".handbook-section")];
  const commandBlocks = [...document.querySelectorAll(".command-block")];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (window.innerWidth <= 760) {
    const toc = document.querySelector(".sidebar details");
    if (toc) toc.open = false;
  }

  function matches(query, element) {
    if (!query) return true;
    const tags = (element.dataset.tags || "").toLowerCase();
    const text = (element.textContent || "").toLowerCase();
    return text.includes(query) || tags.includes(query) || query.split(/\s+/).every((word) => text.includes(word) || tags.includes(word));
  }

  function filterHandbook() {
    const query = searchInput.value.trim().toLowerCase();
    clearButton.hidden = query.length === 0;
    let visibleSections = 0;

    for (const section of sections) {
      const heading = section.querySelector("h2")?.textContent || "";
      const otherText = [...section.children]
        .filter((child) => !child.classList.contains("command-block") && child.tagName !== "H3")
        .map((child) => child.textContent || "")
        .join(" ");
      const sectionMatch = matches(query, {
        dataset: { tags: section.dataset.section || "" },
        textContent: `${heading} ${otherText}`
      });

      let visibleCommands = 0;
      for (const block of section.querySelectorAll(".command-block")) {
        const visible = !query || sectionMatch || matches(query, block);
        block.hidden = !visible;
        if (visible) visibleCommands += 1;
      }

      const visible = !query || sectionMatch || visibleCommands > 0;
      section.hidden = !visible;
      if (visible) visibleSections += 1;
    }

    emptyState.hidden = visibleSections !== 0;
  }

  searchInput.addEventListener("input", filterHandbook);
  clearButton.addEventListener("click", () => {
    searchInput.value = "";
    filterHandbook();
    searchInput.focus();
  });

  document.querySelectorAll("#toc a").forEach((link) => {
    link.addEventListener("click", (event) => {
      const target = document.querySelector(link.hash);
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      if (window.innerWidth <= 760) {
        const toc = document.querySelector(".sidebar details");
        if (toc) toc.open = false;
      }
    });
  });

  async function copyText(button, text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.append(textarea);
        textarea.select();
        if (!document.execCommand("copy")) throw new Error("Copy unavailable");
        textarea.remove();
      }
      button.textContent = "Copied";
      button.classList.add("copied");
      window.setTimeout(() => {
        button.textContent = "Copy";
        button.classList.remove("copied");
      }, 1800);
    } catch {
      button.textContent = "Copy failed";
      window.setTimeout(() => { button.textContent = "Copy"; }, 1800);
    }
  }

  document.querySelectorAll(".copy-button").forEach((button) => {
    button.addEventListener("click", () => {
      const code = button.closest(".command-block").querySelector("code");
      copyText(button, code ? code.textContent : "");
    });
  });

  const progressKey = "ns-handbook-v1-progress";
  const checkboxes = [...document.querySelectorAll(".checklist input[type='checkbox']")];
  const progressCount = document.querySelector("#progress-count");
  const resetButton = document.querySelector("#reset-progress");

  function readProgress() {
    try {
      const stored = JSON.parse(localStorage.getItem(progressKey) || "{}");
      return stored && typeof stored === "object" ? stored : {};
    } catch {
      return {};
    }
  }

  function saveProgress(progress) {
    localStorage.setItem(progressKey, JSON.stringify(progress));
  }

  function updateProgressCount() {
    const complete = checkboxes.filter((checkbox) => checkbox.checked).length;
    progressCount.textContent = `${complete} / ${checkboxes.length} complete`;
  }

  const progress = readProgress();
  checkboxes.forEach((checkbox) => {
    checkbox.checked = Boolean(progress[checkbox.id]);
    checkbox.addEventListener("change", () => {
      const next = readProgress();
      if (checkbox.checked) next[checkbox.id] = true;
      else delete next[checkbox.id];
      saveProgress(next);
      updateProgressCount();
    });
  });
  updateProgressCount();

  resetButton.addEventListener("click", () => {
    localStorage.removeItem(progressKey);
    checkboxes.forEach((checkbox) => { checkbox.checked = false; });
    updateProgressCount();
  });

  filterHandbook();
})();
