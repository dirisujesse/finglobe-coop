# FinGlobe Cooperative — finglobecoop.com

Landing page and online membership application for FinGlobe Multi-Purpose Cooperative Society Ltd.
Built with SvelteKit 3 (Svelte 5), stored in Firebase Firestore, deployed to Cloudflare Workers.

| Route       | What it is                                                                       |
| ----------- | -------------------------------------------------------------------------------- |
| `/`         | Landing page with the returns calculator, membership comparison, contact details |
| `/register` | Six-step membership application (`?cat=Investor` / `?cat=Cooperator` preselects) |

## How the form works

- The browser keeps a draft in `localStorage` (key `fg-reg`) until the application is sent; afterwards only
  the reference number is kept.
- Each step is validated in the browser with the rules in `src/lib/registration.ts`.
- On submit the form posts to the `submit` action in `src/routes/register/+page.server.ts`. The server
  sanitises the input (`src/lib/server/registrations.ts`), runs **all** validation again, then writes
  the application to Firestore.
- **Firebase is only called from the server.** `src/lib/server/firebase.ts` talks to the Firestore and
  Cloud Storage REST APIs with a service-account token signed via WebCrypto (`firebase-admin` does not run
  on Workers). Credentials never reach the browser, and `firestore.rules` / `storage.rules` deny all
  direct client access.
- Each application is stored as `registrations/{ref}`, where `ref` looks like `FG-2026-K7M3QX`.
  New documents have `status: "pending"`.
- Passport photos are resized in the browser, then uploaded to
  `registrations/{ref}/passport.jpg` in Cloud Storage **if** `FIREBASE_STORAGE_BUCKET` is set. Without a
  bucket the application is still saved, with `passportPhoto.stored = false`.
- A hidden honeypot field silently drops bot submissions.
- Owner email/SMS notification is not built yet; the hook point is marked with a `TODO` in the action.

## SEO

- Page titles, descriptions, canonical URLs, Open Graph / Twitter cards: `src/lib/components/Seo.svelte`.
- Business facts used for SEO (canonical domain, address, phones, registration number):
  `src/lib/site.ts`. The canonical domain is `https://finglobecoop.com`; change it there if needed.
- Structured data (schema.org JSON-LD: `FinancialService`, `Person`, `WebSite`) on the home page.
- `robots.txt`, `/sitemap.xml` (built at deploy), `manifest.webmanifest`, icons and the share image
  `og-image.png` live in `static/`.
- The home page is prerendered to static HTML for fast loads.

After the domain is live:

1. **Google Search Console**: add `finglobecoop.com` as a *Domain* property (verify with the DNS TXT
   record in Cloudflare DNS), then submit `https://finglobecoop.com/sitemap.xml`.
2. **Bing Webmaster Tools**: import the site from Search Console.
3. **Google Business Profile**: create/claim the listing with exactly the name, address and phone in
   `src/lib/site.ts` and link the website. This drives "cooperative in Benin City" searches and Maps.
4. Check the structured data with Google's Rich Results Test and the share preview with
   the Facebook Sharing Debugger / LinkedIn Post Inspector.

## Analytics

Firebase Analytics (GA4, measurement ID `G-N7C3LMRQN7`) loads lazily, in production only, never on
localhost (`src/lib/analytics.ts`). No personal details are sent. Events:

| Event                     | When                                          | Parameters                       |
| ------------------------- | --------------------------------------------- | -------------------------------- |
| `page_view`               | every page (first one sent by gtag on load)   | page_location, page_title        |
| `cta_click`               | any "join" link to `/register`                | location (section), membership   |
| `contact`                 | phone / WhatsApp / email link                 | method, location                 |
| `calculator_use`          | first use of the returns calculator           |                                  |
| `registration_start`      | first change to a new application             | membership                       |
| `registration_step`       | a step is completed                           | step, step_name, membership      |
| `registration_resume`     | a saved draft is continued                    | step                             |
| `registration_start_over` | "Start over"                                  | step                             |
| `registration_error`      | validation, rejection, server or network error | step, kind                      |
| `sign_up`                 | application submitted successfully            | method, membership, with_photo   |

In the Firebase console (Analytics → Events), mark `sign_up` as a **key event**, and register
`membership`, `step`, `step_name`, `location`, `method` and `kind` as custom dimensions to report on them.

## Configuration

Create a Firebase project with Firestore enabled. Then generate a service account key:
**Project settings → Service accounts → Generate new private key**. Use these fields from the JSON file:

| Variable                  | From the key file / console                               | Required |
| ------------------------- | --------------------------------------------------------- | -------- |
| `FIREBASE_PROJECT_ID`     | `project_id`                                              | yes      |
| `FIREBASE_CLIENT_EMAIL`   | `client_email`                                            | yes      |
| `FIREBASE_PRIVATE_KEY`    | `private_key` (keep the `\n` escapes)                     | yes      |
| `FIREBASE_STORAGE_BUCKET` | Storage bucket name, e.g. `my-project.firebasestorage.app` | no       |

Variables are declared in `src/env.ts` and read with `$app/env/private`. If any required one is missing
the site still runs, but submitting an application shows a "not available right now" message.

Deploy the deny-all security rules once (needs the Firebase CLI):

```bash
npx firebase-tools deploy --only firestore:rules,storage --project <project-id>
```

## Local development

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars   # then fill in the values
```

```bash
npm run dev
```

Dev runs the server inside the Cloudflare `workerd` runtime (via `@cloudflare/vite-plugin`), so it
behaves like production. Type checking: `npm run check`.

## Deploying to Cloudflare Workers

Worker settings are in `wrangler.jsonc`. Log in once with `npx wrangler login`, then set the secrets:

```bash
npx wrangler secret put FIREBASE_PROJECT_ID
```

```bash
npx wrangler secret put FIREBASE_CLIENT_EMAIL
```

```bash
npx wrangler secret put FIREBASE_PRIVATE_KEY
```

```bash
npx wrangler secret put FIREBASE_STORAGE_BUCKET
```

Then build and deploy:

```bash
npm run deploy
```

To serve on `finglobecoop.com`, add the domain under the Worker's **Settings → Domains & Routes** in the
Cloudflare dashboard, or add a `routes` entry to `wrangler.jsonc`.

## Assets

- The president's portrait is `static/images/president.jpg`; replace that file to update it.
- The logo and favicon are inline SVG (`src/lib/components/Logo.svelte`, `src/lib/assets/favicon.svg`).
