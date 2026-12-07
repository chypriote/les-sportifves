# Sportif.ve.s

The association app. It is being rebuilt from scratch.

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

Drive load (one time, Season 2026-27; docs/spec.md part 3): export each tab of the Drive files as CSV into the folder `drive-csv/` (git-ignored: it holds Adherent data), then run `npm run drive:load` on the local database and `npm run drive:load -- --remote` on production. The Season must exist. The script reads every file first; on a row it cannot read it stops with the file and the line, and writes nothing: correct the CSV file and run again. A second run adds nothing. Files of "Adhérents": `adherents-tous.csv` (tab "Tous.tes adhérent.e.s"), `adherents-foot-5.csv`, `adherents-foot-7.csv`, `adherents-simples.csv`, `attente-foot-5.csv`, `attente-foot-7.csv`. Files of "Equipes": `equipes-foot-7.csv`, `equipes-foot-5.csv`. File of "Calendrier": `calendrier-foot-5.csv` (tab "FOOT 5 2026 - 2027"; only the Wednesdays from 23 September to 16 December 2026 are loaded). File of "Suivi inscriptions tournois dimanche": `tournois.csv`; the Sunday Tournaments of September, October and November 2026 must exist (the app makes them when the Open Events page is opened). The files of "Adhérents" are needed; each other file is loaded when it is in the folder, and the script names the files that it did not find.

Homepage content: edit the homepage and upload its pictures on the local app (`npm run dev`), then run `npm run publish:homepage`. It copies the Sections of the pages "public" and "header" and their pictures from the local database and local R2 to production, and replaces the production Sections of these two pages. It uses your own `wrangler login`. Run it from the same folder as `npm run dev`.

Photos go to R2 (binding `FILES`); `npm run dev` and the tests use a local copy, so no Cloudflare account is needed.

French is at `/`, English at `/en`. App texts are in `app/i18n/fr.ts` and `app/i18n/en.ts`; a missing English text shows the French one.

Sign-in is by magic link. Emails (sign-in, contact form, Wait List invitation) go through the Cloudflare Email Sending binding `EMAIL` (`wrangler.jsonc`). The sender address is the `MAIL_FROM` setting (`wrangler secret put MAIL_FROM`, an address on a domain onboarded in Email Sending). Without `MAIL_FROM`, emails are printed in the server log: the `npm run dev` terminal locally, the Worker logs on Cloudflare (dashboard, or `npx wrangler tail`).

Deploy: Cloudflare Workers Builds deploys on every push to `master`. Its settings: build command `npm run build`, deploy command `npm run deploy` (applies the D1 migrations, then deploys). The app answers on `https://les-sportifves.<account subdomain>.workers.dev` and on `https://app.les-sportifves.fr` (Worker custom domain; the zone `les-sportifves.fr` must be on Cloudflare). Links in sign-in emails use the host of the request, so no base URL setting exists.

First setup, once, from this folder. The seed line is for PowerShell; in cmd use `set "ADMIN_EMAIL=you@example.org" && npm run db:seed -- --remote`. The D1 id is not a secret; put it in `wrangler.jsonc` (`database_id`) and push.

```sh
npx wrangler login
npx wrangler r2 bucket create les-sportifves-files
npx wrangler d1 create les-sportifves
npx wrangler d1 migrations apply DB --remote
$env:ADMIN_EMAIL = "you@example.org"; npm run db:seed -- --remote
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put VAULT_KEY
```

`BETTER_AUTH_SECRET`: a long random value (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). `TURNSTILE_SECRET_KEY`: the test value in `.dev.vars.example` until the real pair exists.

Sections: an Admin edits the pages at `/admin/site/public` and `/admin/site/adherent`. Images go to the R2 binding `FILES` (simulated locally by `npm run dev`; create the bucket `les-sportifves-files` in Cloudflare before deploying).

HelloAsso import: an Admin sets the membership form of a Season at `/admin/seasons` and runs the import there. It needs three secrets, `HELLOASSO_CLIENT_ID`, `HELLOASSO_CLIENT_SECRET` and `HELLOASSO_ORGANIZATION` (see `.dev.vars.example`; on Cloudflare, `wrangler secret put`). Tests use recorded answers and need no key.

First load: on the same page, an Admin picks a Season and uploads a HelloAsso export file (CSV with the columns payment number, date, amount, payer first name, surname and email, and optionally a team column). Rows are matched like the import; a second load of the file creates nothing twice, and a row that cannot load is listed while the others load.

Join buttons: on a "Boutons" Section an Admin ticks "Adhérer" for a button. It links to the HelloAsso membership form of the current Season (set at `/admin/seasons`; needs `HELLOASSO_ORGANIZATION`), so a new Season needs no Section edit. With no form set, the button is hidden.

Contact form: an Admin adds a "Formulaire de contact" Section and types the address that receives the messages. Messages are emailed, never stored. Turnstile uses Cloudflare's test keys (`TURNSTILE_SITE_KEY` in `wrangler.jsonc`, `TURNSTILE_SECRET_KEY` in `.dev.vars`); production needs the real pair.
Licences: an Admin uploads the FSGT CSV at `/admin/licences` (format in `docs/spec.md` part 5; a sample is in `test/fixtures/licences.csv`).
A 7-a-side Captain sees the names and numbers of all Licences at `/licences`, for the paper Match Sheet.


Wait List: on a Sunday Tournament's page (`/admin/tournaments/:id`) an Admin imports form 1, which also puts the men who registered for free on the Wait List, then types how many men to invite, edits the proposal and confirms. The invitation email is printed in the `npm run dev` terminal unless `MAIL_FROM` is set.

Monday Sessions: Session Leads and Admins use `/admin/lundi` to register people, invite the first n of the ordered list (15 unless an Admin changes the default on `/admin/lundi`), edit the Invitation list and write the note. Adherents see the Invitation list and the note.

New Season: at `/admin/seasons` an Admin creates the Draft Season (dates; the Team names are copied, no players or roles), prepares it at `/admin/seasons/draft` (pool, Teams, Championnat Interne) and publishes it. Past Seasons are listed on the same page.

Opponents: Adherents open an Opponent page (`/opponents/:id`, linked from every Fixture) with all its Fixtures across Seasons. An Admin merges two Opponents at `/admin/opponents`. Each 7-a-side Team page shows its iCal link (`/calendar/team/<token>`) to its Captain and to Admins; the token is made on first view and cannot be reset.

Championnat Interne: an Admin generates, then publishes the Fixtures at `/admin/calendrier-foot-5`; after that the page edits them by hand (Field, Slots, cancelled Wednesdays) and warns about imbalances. Adherents see them at `/calendrier-foot-5` with the one iCal link (its random part is created on first view and never reset).
