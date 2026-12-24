const pricingList = document.querySelector("#pricing-list");
const serviceSelect = document.querySelector("#service-select");
const bookingTotal = document.querySelector("#booking-total");
const payButton = document.querySelector("#pay-button");
const bookingForm = document.querySelector("#booking-form");
const formMessage = document.querySelector("#form-message");
const paymentResult = document.querySelector("#payment-result");

let pricingData;
let serviceById = new Map();
const previewMode = new URLSearchParams(window.location.search).has("preview");
const themeFonts = {
  system: { body: "Arial, sans-serif", heading: "Arial, sans-serif" },
  editorial: { body: "Georgia, serif", heading: "Georgia, serif" },
  friendly: { body: "'Trebuchet MS', Arial, sans-serif", heading: "'Trebuchet MS', Arial, sans-serif" }
};

function applyTheme(theme) {
  if (!theme || typeof theme !== "object") return;
  const colors = theme.colors || {};
  const colorVariables = {
    paper: "--paper",
    white: "--white",
    ink: "--ink",
    accent: "--orange",
    accentDeep: "--orange-deep",
    green: "--green",
    serviceLilac: "--service-lilac",
    servicePeach: "--service-peach",
    serviceSage: "--service-sage",
    surface: "--surface"
  };
  for (const [key, variable] of Object.entries(colorVariables)) {
    if (/^#[0-9a-f]{6}$/i.test(colors[key] || "")) {
      document.documentElement.style.setProperty(variable, colors[key]);
    }
  }
  const font = themeFonts[theme.font];
  if (font) {
    document.documentElement.style.setProperty("--font-body", font.body);
    document.documentElement.style.setProperty("--font-heading", font.heading);
  }
  if (Number.isFinite(theme.radius)) {
    document.documentElement.style.setProperty("--corner-radius", `${Math.min(22, Math.max(0, theme.radius))}px`);
  }
  if (typeof theme.brand?.name === "string" && theme.brand.name.trim()) {
    const name = theme.brand.name.trim().slice(0, 24);
    document.querySelectorAll(".brand-name").forEach((node) => { node.textContent = name; });
    if (name.toLowerCase() !== "nana") document.title = `${name} ${theme.brand.descriptor || "Studio"} — Creative studio`;
  }
  if (typeof theme.brand?.descriptor === "string" && theme.brand.descriptor.trim()) {
    document.querySelectorAll(".brand-light").forEach((node) => { node.textContent = theme.brand.descriptor.trim().slice(0, 24); });
  }
  if (typeof theme.brand?.mark === "string" && theme.brand.mark.trim()) {
    const mark = theme.brand.mark.trim().slice(0, 2);
    document.querySelectorAll(".brand-mark-text").forEach((node) => { node.textContent = mark; });
    document.querySelectorAll(".art-logo").forEach((node) => { node.textContent = `${mark}.`; });
  }
}

async function loadTheme() {
  if (previewMode) return;
  try {
    const response = await fetch("/theme.json", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("The design theme could not be loaded.");
    applyTheme(await response.json());
  } catch {
    if (!previewMode) return;
  }
}

if (previewMode) {
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== "nana-studio-theme-preview") return;
    applyTheme(event.data.theme);
  });
}

const formatPrice = (price, suffix = "") => {
  const formatted = new Intl.NumberFormat("en-GH", { maximumFractionDigits: 0 }).format(price);
  return `${pricingData.currencyLabel}${formatted}${suffix}`;
};

function createPriceItem(item) {
  const card = document.createElement("article");
  card.className = "price-item";

  const content = document.createElement("div");
  const title = document.createElement("h4");
  title.textContent = item.name;
  const description = document.createElement("p");
  description.textContent = item.description;
  content.append(title, description);

  const bottom = document.createElement("div");
  bottom.className = "price-item-bottom";
  const price = document.createElement("span");
  price.className = "price-amount";
  price.textContent = `${formatPrice(item.price, item.priceSuffix || "")} / service`;
  const action = document.createElement("button");
  action.type = "button";
  action.className = `price-action${item.quoteOnly ? " quote-action" : ""}`;
  action.textContent = item.quoteOnly ? "Ask for a quote ↗" : "Book this ↗";
  action.addEventListener("click", () => {
    if (item.quoteOnly) {
      document.querySelector("#contact").scrollIntoView({ behavior: "smooth" });
      return;
    }
    serviceSelect.value = item.id;
    updateBookingTotal();
    document.querySelector("#booking").scrollIntoView({ behavior: "smooth" });
  });
  bottom.append(price, action);
  card.append(content, bottom);
  return card;
}

function renderPricing(pricing) {
  if (!pricing || !Array.isArray(pricing.categories) || !pricing.currencyLabel) {
    throw new Error("The pricing list is not in the expected format.");
  }
  pricingData = pricing;
  serviceById = new Map();
  pricingList.replaceChildren();
  serviceSelect.replaceChildren(new Option("Choose a service", ""));

  for (const [index, category] of pricing.categories.entries()) {
    const section = document.createElement("section");
    section.className = "price-category";
    const heading = document.createElement("div");
    const label = document.createElement("div");
    label.className = "price-category-label";
    label.textContent = `CATEGORY 0${index + 1}`;
    const title = document.createElement("h3");
    title.textContent = category.name;
    heading.append(label, title);
    const items = document.createElement("div");
    items.className = "price-items";

    for (const item of category.items) {
      if (!item.id || !Number.isSafeInteger(item.price) || item.price < 1) continue;
      serviceById.set(item.id, item);
      items.append(createPriceItem(item));
      if (!item.quoteOnly) {
        const option = new Option(`${item.name} — ${formatPrice(item.price)}`, item.id);
        serviceSelect.add(option);
      }
    }
    section.append(heading, items);
    pricingList.append(section);
  }
}

function updateBookingTotal() {
  const service = serviceById.get(serviceSelect.value);
  bookingTotal.textContent = service && !service.quoteOnly ? formatPrice(service.price) : "Choose a service";
  payButton.disabled = !service || service.quoteOnly;
}

function showFormMessage(message) {
  formMessage.textContent = message;
  formMessage.classList.add("visible");
}

function showPaymentDialog({ title, message, isError = false }) {
  document.querySelector("#payment-title").textContent = title;
  document.querySelector("#payment-copy").textContent = message;
  const icon = document.querySelector("#result-icon");
  icon.textContent = isError ? "!" : "✓";
  icon.classList.toggle("error", isError);
  paymentResult.hidden = false;
  document.body.classList.add("modal-open");
  document.querySelector("#close-result").focus();
}

function closePaymentDialog() {
  paymentResult.hidden = true;
  document.body.classList.remove("modal-open");
}

async function checkPaymentReturn() {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get("reference");
  if (!reference && params.get("payment") !== "return") return;
  window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);

  if (!reference) {
    return showPaymentDialog({
      title: "Payment not completed",
      message: "We didn't receive a payment reference. If you completed checkout, please contact us and we'll check it for you.",
      isError: true
    });
  }

  try {
    const response = await fetch(`/api/paystack/verify?reference=${encodeURIComponent(reference)}`, { headers: { Accept: "application/json" } });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "We couldn't verify the payment.");
    if (!result.paid) {
      return showPaymentDialog({
        title: "Payment not confirmed",
        message: "Paystack hasn't marked this payment as successful. You can try again or contact us with your payment reference.",
        isError: true
      });
    }
    const amount = new Intl.NumberFormat("en-GH", { style: "currency", currency: result.currency }).format(result.amount / 100);
    showPaymentDialog({
      title: "You're all booked.",
      message: `Your payment of ${amount} for ${result.serviceName} is confirmed. Nana Studio will be in touch shortly. Reference: ${result.reference}`
    });
  } catch (error) {
    showPaymentDialog({
      title: "We couldn't confirm just yet",
      message: `${error.message} Your payment reference is ${reference}. Keep it handy and contact us if you need help.`,
      isError: true
    });
  }
}

serviceSelect.addEventListener("change", updateBookingTotal);
bookingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formMessage.classList.remove("visible");
  const formData = new FormData(bookingForm);
  const payload = Object.fromEntries(formData.entries());
  payButton.disabled = true;
  payButton.querySelector("span").textContent = "Connecting to Paystack…";

  try {
    const response = await fetch("/api/paystack/initialize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Checkout could not be started.");
    window.location.assign(result.authorizationUrl);
  } catch (error) {
    showFormMessage(error.message);
    payButton.disabled = !serviceById.has(serviceSelect.value);
    payButton.querySelector("span").textContent = "Continue to secure payment";
  }
});

document.querySelector("#current-year").textContent = new Date().getFullYear();
document.querySelector("#close-result").addEventListener("click", closePaymentDialog);
document.querySelector("#result-done").addEventListener("click", closePaymentDialog);
paymentResult.addEventListener("click", (event) => {
  if (event.target === paymentResult) closePaymentDialog();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !paymentResult.hidden) closePaymentDialog();
});

const menuToggle = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
menuToggle.addEventListener("click", () => {
  const open = menuToggle.getAttribute("aria-expanded") !== "true";
  menuToggle.setAttribute("aria-expanded", String(open));
  mainNav.classList.toggle("open", open);
});
mainNav.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    menuToggle.setAttribute("aria-expanded", "false");
    mainNav.classList.remove("open");
  }
});

async function loadPricing() {
  try {
    const response = await fetch("/pricing.json", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("The price list could not be loaded.");
    renderPricing(await response.json());
    updateBookingTotal();
  } catch (error) {
    pricingList.textContent = error.message;
    serviceSelect.replaceChildren(new Option("Services unavailable", ""));
    payButton.disabled = true;
  }
}

loadPricing();
loadTheme();
checkPaymentReturn();
