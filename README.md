# Nana Studio

A responsive Nana Studio website with editable pricing and a Paystack-hosted checkout flow. The site and API run together as a small Node.js app; no third-party packages are required.

## Run locally

1. Install Node.js 18 or newer.
2. Set `PAYSTACK_SECRET_KEY` to a Paystack **test** secret key and `SITE_URL` to `http://localhost:3000` in your shell or hosting environment. `.env.example` lists the required variables.
3. Run `npm start`, then open `http://localhost:3000`.

The app reads environment variables directly and does not load `.env` files itself. If your hosting platform supports `.env` files, copy `.env.example` and add your values there; otherwise set `PAYSTACK_SECRET_KEY`, `SITE_URL`, and optionally `PORT` in its environment settings.

## Change prices

Edit `pricing.json`. Prices are whole Ghana Cedis; the checkout converts them to pesewas on the server. Keep each service `id` unique. Set `"quoteOnly": true` for services that should be quoted before payment, such as the custom project. The server uses this file as the source of truth, so changing a displayed price also changes the amount sent to Paystack.

## Edit the design

Open `/studio.html` on your deployed site to preview changes to the brand colors, typography, logo text, and corner style. Download the generated `theme.json`, replace `public/theme.json` in the repository with it, then publish the updated site. The editor only previews and downloads settings; it does not write to the repository or publish changes automatically.

## Set up Paystack

- Add your Paystack secret key as the server environment variable `PAYSTACK_SECRET_KEY`. Never add a secret key to `public/` or commit a real key.
- Set `SITE_URL` to the canonical deployment URL, including `https://` in production. On Render, the app uses Render's `RENDER_EXTERNAL_URL` automatically when `SITE_URL` is not set.
- Use a test key first, then switch to a live key after completing a test transaction.
- Checkout is initialized and verified by the server with Paystack. The browser never receives the secret key, and a successful return is only shown after server-side verification of the payment status, amount, and currency.
- Deploy to a Node.js host that can run `npm start`. Static-only hosting such as GitHub Pages cannot run the payment API.

## Deploy on Render

1. In Render, choose **New > Blueprint** and connect this repository. Render reads `render.yaml` to create the web service.
2. Enter a Paystack **secret** key as `PAYSTACK_SECRET_KEY` when prompted. Use a rotated key, and keep it only in Render's environment settings.
3. Wait for the service to deploy. Render assigns the public URL and the app uses it for the Paystack callback.

The included blueprint uses Render's free instance, which may sleep after inactivity and take a short time to wake up.

## Deploy on Railway

1. In Railway, create a project and choose **Deploy from GitHub repo**, then select `NANA-STUDIO`.
2. After the first deployment, generate a public domain for the service.
3. In the service's **Variables**, set `PAYSTACK_SECRET_KEY` to a newly rotated Paystack secret key and set `SITE_URL` to the service's public `https://` URL.
4. Save the variables and redeploy. Keep secret keys only in Railway's variables, never in the repository.

## Before launch

- Replace the sample testimonials with permissioned, verified client reviews (or remove them).
- Review the services, prices, turnaround details, and Paystack account settings.

## Checks

Run `npm run check` for JavaScript syntax checks.

## Elite malware handbook

The handbook is a server-gated internal page for authorized Nana Studio technicians. It is served only after a timing-safe comparison of the `ADMIN_KEY` environment variable.

Generate a strong key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set `ADMIN_KEY` in the Render (or Railway) environment tab, then redeploy. The required URL format is:

`https://nana-studio.onrender.com/admin/handbook?key=<ADMIN_KEY>`

The key must be at least 32 characters. Missing or incorrect keys receive a normal 404 response. The route is `noindex` and `no-store`, and its key is never rendered into HTML or JavaScript. Never place it in a public page, repository file, README example, or bookmark title.
