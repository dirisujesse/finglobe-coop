# FinGlobe Cooperative — finglobecoop.com

Landing page, online membership application and staff back office for FinGlobe Multi-Purpose
Cooperative Society Ltd. Built with SvelteKit 3 (Svelte 5) on Cloudflare Workers.

This repository is an npm workspace with two apps, each its own Cloudflare Worker:

| Folder             | App                                  | Worker                | Domain                   |
| ------------------ | ------------------------------------ | --------------------- | ------------------------ |
| `/` (root)         | Public site and membership form      | `finglobe-coop`       | `finglobecoop.com`       |
| `admin/`           | Staff back office                    | `finglobe-backoffice` | `admin.finglobecoop.com` |
| `packages/shared/` | Code both use: form rules, Firebase, email, logo, base styles | — | — |

Public site routes:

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
- After saving, the application is copied into the back office, an alert goes to `NOTIFY_EMAIL`
  (info@finglobecoop.com) with Reply-To set to the applicant, and the applicant gets a confirmation
  with their reference. These run after the response; a failure is logged, never shown to the applicant.

## Email

Sent with Cloudflare Email Sending from `no-reply@mail.finglobecoop.com` (binding `EMAIL` in
`wrangler.jsonc`; templates in `src/lib/server/email.ts`). Replies go to `info@finglobecoop.com`, which
lands in the back office's shared inbox (below). In local development emails are printed to the terminal.

## Shared mailboxes (info@, success@ …) in the back office

The back office has a shared inbox (**Mail** in its sidebar) for the cooperative's service addresses.
Staff read, reply, assign, add internal notes and close conversations there. Replies go out from the
same mailbox and the customer's answer comes back into the same conversation.

- **Mailboxes** (Mail → Mailboxes, administrators): `info@` and `success@` receive mail, and
  `no-reply@` is send-only. Add more any time: an address, a display name, a "Send from" address,
  an optional signature, a default assignee, and an optional forward copy.
- **Who sees what**: each person sees only the mailboxes they've been given (Mail → Mailboxes →
  "Who works in this mailbox"), plus any conversation assigned to them. This includes administrators:
  they manage mailboxes and access but don't read a mailbox unless they're ticked on it. For a
  send-only mailbox, access means being allowed to send from it. Viewers read only; officers and admins reply. Staff
  ticked "Email me about new mail" get a notice with the sender and subject only (never the content).
  Assigning a conversation emails the assignee a link.
- **How mail arrives**: Cloudflare Email Routing → "Send to a Worker" → `finglobe-backoffice`.
  - The Worker's `email()` handler (`admin/worker/mail-entry.js`, installed as the Worker's entry by
    `admin/scripts/worker-entry.mjs` after `vite build`) passes each message to the app.
  - The app parses it (postal-mime) and files it. A reply joins its conversation through a marker we put
    in the `References` header of everything we send, or through `In-Reply-To`.
  - Senders are matched to members by email address.
  - Attachments are stored in D1. Mail for an unknown or send-only address is bounced.
- **Viewing safely**: an email's HTML is shown in a sandboxed frame. Scripts never run, and remote
  images (tracking pixels) stay blocked until someone clicks "Show remote images". Attachments
  always download; only images display inline.
- **Sending**: through the same `EMAIL` binding. Today the mailboxes send as
  `info@mail.finglobecoop.com`, `success@mail.finglobecoop.com` etc. with Reply-To set to the real
  address, because only `mail.finglobecoop.com` is set up for Email Sending.

### Cloudflare setup (once per receiving address)

1. Dashboard → **finglobecoop.com → Email → Email Routing → Routing rules**.
2. Edit the rule for `info@finglobecoop.com`: change its action from "Send to an email" (Gmail) to
   **Send to a Worker → finglobe-backoffice**. Create the same kind of rule for `success@finglobecoop.com`.
3. To keep a copy in Gmail too, put the Gmail address in the mailbox's "Also forward a copy to" field.
   It must be a verified destination address under Email Routing; the Gmail already is.
4. Send a test email to each address. It shows up under Mail, and Mail → Mailboxes shows "Last email in".

Route only the shared addresses to the Worker. Keep staff addresses (and any catch-all rule) forwarding to
their inboxes, because sign-in codes and notices are delivered to them.

**Optional: send from the real addresses.** Under Email → Email Sending, onboard `finglobecoop.com`
itself. That adds DNS records on `cf-bounce.finglobecoop.com` and DKIM/DMARC records, and should sit
alongside Email Routing; check the dashboard's notes before confirming. Then set each mailbox's
"Send from" to its own address (e.g. `info@finglobecoop.com`).

## Back office (`admin/`, admin.finglobecoop.com)

A separate app and Worker, so the public site contains none of its code. Nothing on the public site links
to it and it's not in any sitemap; its pages send `noindex` and its robots.txt disallows everything.
(The hostname will still appear in public certificate-transparency logs once it has an HTTPS certificate,
so the real protection is the sign-in, not secrecy.) New website applications are fetched from Firestore
automatically (about once a minute while staff are using it).

Staff sign in with a 6-digit code emailed to their **@finglobecoop.com** address, plus an authenticator-app
code if they've turned on two-factor authentication (recovery codes are issued for lost phones; admins can
require 2FA for everyone in Settings).

| Area | What it does |
| ---- | ------------ |
| Dashboard | Cash, savings, investments, share capital, loans, surplus this year; maturing investments; loans in arrears |
| Applications | Review website applications; approve (creates the member) or reject; passport photo; import older ones from Firestore |
| Members | Records, balances, borrowing limit; record savings deposits/withdrawals, share purchases/redemptions, fees, new investments and loans; printable statements |
| Loans | Loan book with schedules, arrears and repayments (flat rate; payments split pro rata between principal and interest) |
| Investments | Fixed-rate investments; liquidation quotes (early liquidation charges a % of accrued interest only) and rollover |
| Books | Every transaction as a numbered voucher; other income / expenses; manual journals; reversals; CSV export |
| Reports | Trial balance, income statement, balance sheet (printable) |
| Staff, Audit log, Settings | Admin only: staff and roles, a log of every sign-in and change, rates/fees/limits and the 2FA requirement |

Roles: **viewer** (read only), **officer** (also records transactions and reviews applications),
**admin** (everything, including reversals, manual journals, staff, accounts and settings).

How the books work: double-entry. Every operation posts a balanced voucher to the chart of accounts
(`src/lib/server/books/`); balances are always computed from the vouchers, never stored. Mistakes are
corrected by reversal, so nothing is deleted. Money is stored in kobo.

Back-office data lives in a Cloudflare D1 database (`finglobe-backoffice`, bound to the back-office Worker only). Its tables are created and upgraded
automatically on first use (`src/lib/server/db/migrations.ts`), so deploys need no migration step.
Firestore remains the intake store for website applications.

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
| `AUTH_SECRET`             | Back office: random secret, `openssl rand -base64 32`     | yes      |
| `ADMIN_EMAILS`            | Back office: first admin(s), e.g. `you@finglobecoop.com`  | yes      |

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

Back office: put `AUTH_SECRET` and `ADMIN_EMAILS` (plus the `FIREBASE_*` values) in `admin/.dev.vars`, then
`npm run dev:admin` and open <http://localhost:5174>; sign-in codes are printed in the terminal.

Dev runs the server inside the Cloudflare `workerd` runtime (via `@cloudflare/vite-plugin`), so it
behaves like production. Type checking: `npm run check` and `npm run check:admin`.

## Deploying to Cloudflare Workers

Both Workers deploy automatically from GitHub (Workers Builds) on every push.

**Public site — Worker `finglobe-coop`** (existing project, root directory `/`):

- Build command `npm run build`, deploy command `npx wrangler deploy`.
- Variables and Secrets (type *Secret*): `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
  `FIREBASE_PRIVATE_KEY`, optional `FIREBASE_STORAGE_BUCKET`.
- Custom domain: `finglobecoop.com`.

**Back office — Worker `finglobe-backoffice`** (Workers & Pages → Create → Import a repository → this repo):

- Project name `finglobe-backoffice` (must match `admin/wrangler.jsonc`), **root directory `admin`**,
  build command `npm run build`, deploy command `npx wrangler deploy`.
- Variables and Secrets: `AUTH_SECRET` (*Secret*; `openssl rand -base64 32`), `ADMIN_EMAILS` (*Text*,
  e.g. `you@finglobecoop.com`), and the same `FIREBASE_*` secrets as the public site.
  `keep_vars` is on, so deploys keep variables added in the dashboard.
- Custom domain: `admin.finglobecoop.com`.
- The D1 database `finglobe-backoffice` already exists (created by an earlier deploy) and is reused by
  name. If a build log shows a D1 permission error, create it under **Storage & databases → D1**.

Manual deploys: `npm run deploy` (public) or `npm run deploy -w admin` (back office), after
`npx wrangler login`.

## Assets

- The president's portrait is `static/images/president.jpg`; replace that file to update it.
- The logo is inline SVG (`packages/shared/src/components/Logo.svelte`); favicons are in `static/`.
