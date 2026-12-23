const preview = document.querySelector("#site-preview");
const editorMessage = document.querySelector("#editor-message");
const defaultTheme = {
  brand: { name: "NANA", descriptor: "STUDIO", mark: "n" },
  colors: {
    paper: "#f6f5f0",
    white: "#fffefa",
    ink: "#1b2c27",
    accent: "#ed754e",
    accentDeep: "#d65e3b",
    green: "#203832",
    surface: "#eeede6",
    serviceLilac: "#e9e6ef",
    servicePeach: "#f4e3d8",
    serviceSage: "#e2e8de"
  },
  font: "system",
  radius: 4
};
let theme = structuredClone(defaultTheme);

function showMessage(message) {
  editorMessage.textContent = message;
  editorMessage.classList.add("visible");
}

function sendPreview() {
  preview.contentWindow?.postMessage({ type: "nana-studio-theme-preview", theme }, window.location.origin);
}

function displayTheme() {
  document.querySelector("#brand-name").value = theme.brand.name;
  document.querySelector("#brand-descriptor").value = theme.brand.descriptor;
  document.querySelector("#brand-mark").value = theme.brand.mark;
  document.querySelector("#font-style").value = theme.font;
  document.querySelector("#corner-style").value = theme.radius;
  document.querySelector("#corner-value").value = `${theme.radius} px`;
  document.querySelectorAll("[data-color]").forEach((input) => {
    const color = theme.colors[input.dataset.color];
    input.value = color;
    input.parentElement.querySelector("code").textContent = color.toUpperCase();
  });
  sendPreview();
}

function updateBrand(key, value) {
  theme.brand[key] = value.trim();
  sendPreview();
}

document.querySelector("#brand-name").addEventListener("input", (event) => updateBrand("name", event.target.value));
document.querySelector("#brand-descriptor").addEventListener("input", (event) => updateBrand("descriptor", event.target.value));
document.querySelector("#brand-mark").addEventListener("input", (event) => updateBrand("mark", event.target.value));
document.querySelectorAll("[data-color]").forEach((input) => {
  input.addEventListener("input", () => {
    theme.colors[input.dataset.color] = input.value;
    input.parentElement.querySelector("code").textContent = input.value.toUpperCase();
    sendPreview();
  });
});
document.querySelector("#font-style").addEventListener("change", (event) => {
  theme.font = event.target.value;
  sendPreview();
});
document.querySelector("#corner-style").addEventListener("input", (event) => {
  theme.radius = Number(event.target.value);
  document.querySelector("#corner-value").value = `${theme.radius} px`;
  sendPreview();
});
document.querySelector("#reset-theme").addEventListener("click", async () => {
  theme = structuredClone(defaultTheme);
  try {
    const response = await fetch("/theme.json", { headers: { Accept: "application/json" } });
    if (response.ok) theme = await response.json();
  } catch {
    showMessage("Couldn't reload the published theme; restored the built-in defaults instead.");
  }
  displayTheme();
  showMessage("Design controls reset to the current website theme.");
});
document.querySelector("#download-theme").addEventListener("click", () => {
  const file = new Blob([`${JSON.stringify(theme, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "theme.json";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMessage("Downloaded theme.json. Replace public/theme.json in your repository to publish these design changes.");
});
preview.addEventListener("load", sendPreview);
document.querySelectorAll(".preview-mode").forEach((button) => {
  button.addEventListener("click", () => {
    const mobile = button.dataset.size === "mobile";
    document.querySelectorAll(".preview-mode").forEach((mode) => {
      const active = mode === button;
      mode.classList.toggle("active", active);
      mode.setAttribute("aria-pressed", String(active));
    });
    document.querySelector(".preview-panel").classList.toggle("mobile-preview", mobile);
  });
});

async function loadCurrentTheme() {
  try {
    const response = await fetch("/theme.json", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("The current website design couldn't be loaded.");
    theme = await response.json();
    displayTheme();
  } catch (error) {
    displayTheme();
    showMessage(`${error.message} Built-in defaults are ready to edit.`);
  }
}

loadCurrentTheme();
