# Les Sportif.ve.s

The app of a mixed football association (Les Sportif.ve.s): its public website and the place where the association keeps its Adherents, Teams and games.

Read first: `README.md` (commands, setup, deploy), `docs/spec.md` (what the app does), `GLOSSARY.md` (the terms to use in code and texts).

## Stack

React Router (framework mode) on Cloudflare Workers, React 19, TypeScript (strict), plain CSS, npm. Drizzle ORM on D1, R2 for files, Better Auth (magic link). Vitest in the Workers runtime. Reasons: `docs/adr/0001-web-framework.md`.

## Commands

```bash
npm ci
npm run dev        # applies local migrations, http://localhost:5173
npm run typecheck
npm run lint       # ESLint + scripts/check-css.ts
npm run build
npm test
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, build and test on each pull request. Run them before reporting work as done, and say what you ran.

## Layout

- `app/routes.ts` and `app/routes/`: pages. `app/components/`: shared components.
- `app/<name>.server.ts`: server modules (database access, rules). `app/<name>.ts`: code shared with the browser.
- `app/db/schema.ts`: database schema. After a change, run `npm run db:generate`; it writes a SQL file in `migrations/`.
- `app/i18n/fr.ts` and `app/i18n/en.ts`: app texts. French is at `/`, English at `/en`.
- `app/app.css`: all styles and the design tokens.
- `test/*.test.ts(x)`: tests. `test/harness.ts`: shared sign-in, reset, seed data and route calls.
- `scripts/`: seed, Drive load, CSS check. `workers/app.ts`: Worker entry. `wrangler.jsonc`: bindings.

## Design

Direction "Terrain". Tokens: `DESIGN.md`. Rules and component notes: `docs/design.md`. Page decisions: `docs/pages.md`. Use semantic tokens only, never a primitive.

## Rules

- Use the terms of `GLOSSARY.md`; do not use the terms it lists under "Avoid".
- Do not commit `.dev.vars`, `.env`, secrets or the `drive-csv/` folder (Adherent data). The repository is public: no Adherent data in code, tests, issues or pull requests.
- Do not edit a SQL file in `migrations/` that is on `master`; add a new one.
- Pin exact dependency versions.
- Cloudflare deploys `master` on each push (migrations, then deploy).
- Commit messages use Conventional Commits (`feat:`, `fix:`, `docs:`...), matching the existing history.
