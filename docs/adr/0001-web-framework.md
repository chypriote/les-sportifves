# Web framework, database layer and test runner

The app uses React Router 7 (framework mode) on Cloudflare Workers, Drizzle ORM on D1, and Vitest.

## Context

The spec fixes the platform: Cloudflare Workers, D1, R2 and Better Auth (spec part 16). It names no framework. The framework must run on Workers and on a local database with no Cloudflare account, render public pages on the server (French at the root, English under `/en`), and be easy for another volunteer to take over.

## Decision

- **Framework: React Router 7, framework mode** (formerly Remix). Loaders and actions fit the form-heavy admin pages. React is the most common skill for a volunteer who takes over, and the old draft was React 19. Cloudflare has a [Workers guide for it](https://developers.cloudflare.com/workers/framework-guides/web-apps/react-router/).
- **Database layer: Drizzle ORM.** It has a [D1 setup](https://orm.drizzle.team/docs/get-started/d1-new) and a typed schema in TypeScript. Better Auth has a [Drizzle adapter](https://www.better-auth.com/docs/adapters/drizzle). Migrations are SQL files that `wrangler d1 migrations apply` runs locally and on Cloudflare ([D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/index.md)). The Drizzle D1 guide installs release-candidate (`@rc`) versions, so pin exact versions.
- **Test runner: Vitest.** Tests that need D1 use Cloudflare's [Vitest plugin](https://developers.cloudflare.com/workers/testing/unit-testing/) (`@cloudflare/vitest-plugin`, Vitest 4.1+ or 5). There are no browser tests in version 1.
- **Sign-in: Better Auth with the magic link plugin only** ([magic link](https://www.better-auth.com/docs/plugins/magic-link)). Better Auth supports D1 through its [database layer](https://www.better-auth.com/docs/concepts/database). The email carries a link and no code.

## Rejected options

- **Astro**: suits content sites better than a signed-in admin app.
- **SvelteKit**: good fit, but fewer volunteers are likely to know it (not checked).
- **Hono with JSX**: no page structure; we would build routing and layout ourselves.
- **Nuxt, TanStack Start, Next.js**: have Workers guides ([index](https://developers.cloudflare.com/workers/framework-guides/web-apps/index.md)) but add no benefit over React Router for this app.
- **Kysely** (database layer): Better Auth supports it, but Drizzle gives a typed schema and migrations. Kysely is the fallback if Drizzle breaks.
- **Raw SQL**: no typed schema.
- **Browser tests (Playwright)**: not needed now; add them in a later ticket if a flow needs them.
- **Email OTP code next to the link**: Better Auth ships it as a separate plugin, and one email with both needs our own code. Nico chose the link only.
