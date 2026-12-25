const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { URL } = require("node:url");
const { timingSafeEqual } = require("node:crypto");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 3000);
const SITE_URL = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL;
const MAX_BODY_BYTES = 16_384;
const HANDBOOK_HTML_PATH = path.join(ROOT, "handbook.html");
const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8"
};

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        body = "";
        tooLarge = true;
      }
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("Request body is too large"), { status: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Send a valid JSON request"), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

async function getPricing() {
  const contents = await readFile(path.join(ROOT, "pricing.json"), "utf8");
  return JSON.parse(contents);
}

function findService(pricing, serviceId) {
  for (const category of pricing.categories) {
    const item = category.items.find((candidate) => candidate.id === serviceId);
    if (item) return item;
  }
  return null;
}

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function initializePayment(request, response) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey || secretKey === "sk_test_replace_me" || !SITE_URL) {
    return sendJson(response, 503, { error: "Online payment is not configured yet. Please contact Nana Studio to book." });
  }

  let booking;
  try {
    booking = await readJson(request);
  } catch (error) {
    return sendJson(response, error.status || 400, { error: error.message });
  }
  if (!booking || typeof booking !== "object" || Array.isArray(booking)) {
    return sendJson(response, 400, { error: "Send your booking details as a JSON object." });
  }

  const name = typeof booking.name === "string" ? booking.name.trim() : "";
  const email = typeof booking.email === "string" ? booking.email.trim() : "";
  const phone = typeof booking.phone === "string" ? booking.phone.trim() : "";
  const details = typeof booking.details === "string" ? booking.details.trim() : "";
  const serviceId = typeof booking.serviceId === "string" ? booking.serviceId : "";

  if (name.length < 2 || name.length > 100 || !isValidEmail(email) || email.length > 254 || phone.length < 7 || phone.length > 30 || details.length > 600) {
    return sendJson(response, 400, { error: "Enter your name, a valid email address, and phone number." });
  }

  let pricing;
  try {
    pricing = await getPricing();
  } catch {
    return sendJson(response, 500, { error: "Pricing could not be loaded. Please try again later." });
  }
  const service = findService(pricing, serviceId);
  if (!service || service.quoteOnly || !Number.isSafeInteger(service.price) || service.price < 1 || !Number.isSafeInteger(service.price * 100) || pricing.currency !== "GHS") {
    return sendJson(response, 400, { error: "Choose a service with a fixed price. Custom projects are quoted before payment." });
  }

  let callbackUrl;
  try {
    const siteUrl = new URL(SITE_URL);
    if (siteUrl.protocol !== "https:" && siteUrl.hostname !== "localhost" && siteUrl.hostname !== "127.0.0.1") {
      return sendJson(response, 500, { error: "The website URL must use HTTPS." });
    }
    callbackUrl = new URL("/?payment=return", siteUrl).toString();
  } catch {
    return sendJson(response, 500, { error: "The website URL is not configured correctly." });
  }

  let paystackResponse;
  try {
    paystackResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email,
        amount: service.price * 100,
        currency: pricing.currency,
        callback_url: callbackUrl,
        metadata: {
          service_id: service.id,
          service_name: service.name,
          customer_name: name,
          customer_phone: phone,
          customer_message: details,
          checkout_amount: service.price * 100,
          checkout_currency: pricing.currency
        }
      }),
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    return sendJson(response, 502, { error: "Paystack could not be reached. Please try again." });
  }

  const result = await paystackResponse.json().catch(() => null);
  if (!paystackResponse.ok || !result?.status || !result?.data?.authorization_url) {
    return sendJson(response, 502, { error: result?.message || "Paystack could not start checkout. Please try again." });
  }
  return sendJson(response, 200, { authorizationUrl: result.data.authorization_url });
}

async function verifyPayment(request, response, reference) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey || secretKey === "sk_test_replace_me") {
    return sendJson(response, 503, { error: "Online payment is not configured yet." });
  }
  if (typeof reference !== "string" || !/^[a-zA-Z0-9._=-]{1,100}$/.test(reference)) {
    return sendJson(response, 400, { error: "A valid payment reference is required." });
  }

  let paystackResponse;
  try {
    paystackResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    return sendJson(response, 502, { error: "Payment verification could not reach Paystack. Please refresh to try again." });
  }

  const result = await paystackResponse.json().catch(() => null);
  if (!paystackResponse.ok || !result?.status || !result?.data) {
    return sendJson(response, 502, { error: result?.message || "Payment could not be verified. Please contact Nana Studio." });
  }
  const payment = result.data;
  const amountMatches = Number.isSafeInteger(payment.metadata?.checkout_amount)
    && payment.amount === payment.metadata.checkout_amount;
  const currencyMatches = payment.currency === payment.metadata?.checkout_currency
    && payment.currency === "GHS";
  return sendJson(response, 200, {
    paid: payment.status === "success" && amountMatches && currencyMatches,
    status: amountMatches && currencyMatches ? payment.status : "amount_mismatch",
    amount: payment.amount,
    currency: payment.currency,
    reference: payment.reference,
    serviceName: payment.metadata?.service_name || "Your service"
  });
}

async function serveStatic(request, response, pathname) {
  let requestPath;
  try {
    requestPath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  } catch {
    response.writeHead(400);
    return response.end("Invalid URL");
  }
  const filePath = path.resolve(PUBLIC_DIR, `.${requestPath}`);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== path.join(PUBLIC_DIR, "index.html")) {
    response.writeHead(403);
    return response.end("Forbidden");
  }

  try {
    const contents = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    response.end(contents);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

function sendNormal404(request, response) {
  response.writeHead(404, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff"
  });
  if (request.method === "HEAD") return response.end();
  response.end("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>404 — Not Found</title></head><body><main><h1>404 — Not Found</h1></main></body></html>");
}

function sendHandbookNotFound(request, response) {
  return sendNormal404(request, response);
}

function hasExactAdminKey(requestUrl) {
  const adminKey = process.env.ADMIN_KEY;
  const suppliedKey = requestUrl.searchParams.get("key");
  if (typeof adminKey !== "string" || adminKey.length < 32 || typeof suppliedKey !== "string" || suppliedKey.length !== adminKey.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(suppliedKey, "utf8"), Buffer.from(adminKey, "utf8"));
}

async function serveHandbook(request, response) {
  try {
    const contents = await readFile(HANDBOOK_HTML_PATH);
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    });
    if (request.method === "HEAD") return response.end();
    response.end(contents);
  } catch {
    return sendNormal404(request, response);
  }
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (requestUrl.pathname.startsWith("/admin")) {
    if ((request.method === "GET" || request.method === "HEAD") && requestUrl.pathname === "/admin/handbook" && hasExactAdminKey(requestUrl)) {
      return serveHandbook(request, response);
    }
    return sendHandbookNotFound(request, response);
  }
  if (request.method === "GET" && requestUrl.pathname === "/pricing.json") {
    try {
      return sendJson(response, 200, await getPricing());
    } catch {
      return sendJson(response, 500, { error: "Pricing could not be loaded." });
    }
  }
  if (request.method === "POST" && requestUrl.pathname === "/api/paystack/initialize") {
    return initializePayment(request, response);
  }
  if (request.method === "GET" && requestUrl.pathname === "/api/paystack/verify") {
    return verifyPayment(request, response, requestUrl.searchParams.get("reference"));
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD, POST" });
    return response.end("Method not allowed");
  }
  return serveStatic(request, response, requestUrl.pathname);
});

server.listen(PORT, () => {
  console.log(`Nana Studio is listening at http://localhost:${PORT}`);
});
