# Sportif.ve.s

The association app. It is being rebuilt from scratch.

`legacy/` holds the old Google Sheets draft. It is kept for reference only.

## Commands

Node 22 or later. No Cloudflare account is needed.

```sh
npm ci              # install
cp .dev.vars.example .dev.vars   # once: local secret for sign-in
npm run dev         # apply migrations to the local D1 database, start the app (http://localhost:5173)
npm test            # tests (Vitest, in the Workers runtime)
npm run db:seed    # ADMIN_EMAIL=you@example.org: makes the current Season and a first Admin (local; `-- --remote` for Cloudflare)
npm run typecheck   # generate types, then tsc
npm run lint        # ESLint
npm run build       # production build
```

Database: the schema is `app/db/schema.ts`. After changing it, run `npm run db:generate` to write a new SQL file in `migrations/`; `npm run dev` applies it to the local database.

Photos go to R2 (binding `FILES`); `npm run dev` and the tests use a local copy, so no Cloudflare account is needed.

French is at `/`, English at `/en`. App texts are in `app/i18n/fr.ts` and `app/i18n/en.ts`; a missing English text shows the French one.

Sign-in is by magic link. Emails (sign-in, contact form, Wait List invitation) go through the Cloudflare Email Sending binding `EMAIL` (`wrangler.jsonc`). The sender address is the `MAIL_FROM` setting (`wrangler secret put MAIL_FROM`, an address on a domain onboarded in Email Sending). Without `MAIL_FROM`, emails are printed in the server log: the `npm run dev` terminal locally, the Worker logs on Cloudflare (dashboard, or `npx wrangler tail`).

Deploy: `scripts/deploy.sh` creates the D1 database and the R2 bucket if missing, builds, applies the migrations, makes the first Admin if there is none (needs `ADMIN_EMAIL`), deploys, and sets `BETTER_AUTH_SECRET` and the Turnstile test secret if missing. Cloudflare runs it on every push to `master` (Workers Builds, deploy command `bash scripts/deploy.sh`; build variable `ADMIN_EMAIL`). The workflow `.github/workflows/deploy.yml` runs the same script by hand (GitHub secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ADMIN_EMAIL`); use one of the two, not both. The app answers on `https://les-sportifves.<account subdomain>.workers.dev`. The free Workers plan is enough until the CPU limit (10 ms per request) or the sending of real emails needs more.

Sections: an Admin edits the pages at `/admin/sections/public` and `/admin/sections/adherent`. Images go to the R2 binding `FILES` (simulated locally by `npm run dev`; create the bucket `les-sportifves-files` in Cloudflare before deploying).

HelloAsso import: an Admin sets the membership form of a Season at `/admin/seasons` and runs the import there. It needs three secrets, `HELLOASSO_CLIENT_ID`, `HELLOASSO_CLIENT_SECRET` and `HELLOASSO_ORGANIZATION` (see `.dev.vars.example`; on Cloudflare, `wrangler secret put`). Tests use recorded answers and need no key.

First load: on the same page, an Admin picks a Season and uploads a HelloAsso export file (CSV with the columns payment number, date, amount, payer first name, surname and email, and optionally a team column). Rows are matched like the import; a second load of the file creates nothing twice, and a row that cannot load is listed while the others load.

Join buttons: on a "Boutons" Section an Admin ticks "Adhérer" for a button. It links to the HelloAsso membership form of the current Season (set at `/admin/seasons`; needs `HELLOASSO_ORGANIZATION`), so a new Season needs no Section edit. With no form set, the button is hidden.

Contact form: an Admin adds a "Formulaire de contact" Section and types the address that receives the messages. Messages are emailed, never stored. Turnstile uses Cloudflare's test keys (`TURNSTILE_SITE_KEY` in `wrangler.jsonc`, `TURNSTILE_SECRET_KEY` in `.dev.vars`); production needs the real pair.
Licences: an Admin uploads the FSGT CSV at `/admin/licences` (format in `docs/spec.md` part 5; a sample is in `test/fixtures/licences.csv`).
A 7-a-side Captain sees the names and numbers of all Licences at `/licences`, for the paper Match Sheet.


Wait List: on a Sunday Tournament's page (`/admin/tournaments/:id`) an Admin imports form 1, which also puts the men who registered for free on the Wait List, then types how many men to invite, edits the proposal and confirms. The invitation email is printed in the `npm run dev` terminal unless `MAIL_FROM` is set.

Monday Sessions: Session Leads and Admins use `/sessions` to register people, invite the first n of the ordered list (15 unless an Admin changes the default on `/sessions`), edit the Invitation list and write the note. Adherents see the Invitation list and the note.

New Season: at `/admin/seasons` an Admin creates the Draft Season (dates; the Team names are copied, no players or roles), prepares it at `/admin/seasons/draft` (pool, Teams, Championnat Interne) and publishes it. Past Seasons are listed on the same page.

Opponents: Adherents open an Opponent page (`/opponents/:id`, linked from every Fixture) with all its Fixtures across Seasons. An Admin merges two Opponents at `/admin/opponents`. Each 7-a-side Team page shows its iCal link (`/calendar/team/<token>`) to its Captain and to Admins; the token is made on first view and cannot be reset.

Championnat Interne: an Admin generates, then publishes the Fixtures at `/admin/championnat`; after that the page edits them by hand (Field, Slots, cancelled Wednesdays) and warns about imbalances. Adherents see them at `/championnat` with the one iCal link (its random part is created on first view and never reset).
