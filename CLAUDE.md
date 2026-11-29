# Football Admin

Frontend-only admin app for a mixed football association (Les Sportif.ve.s). It replaces ad-hoc Google Sheets and Drive use with a login-protected UI. Setup and limits: README.md. Decisions, status and next steps: HANDOFF.md (read it first).

## Stack

React 19, Vite, TypeScript (strict), plain CSS, npm. No backend, no database, no UI or test library yet.

## Commands

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build      # tsc -b + vite build
```

No lint or test scripts exist yet. Run `npm run typecheck` and `npm run build` before reporting work as done, and say what you ran.

## Architecture

- Login is Google Identity Services (`src/auth.tsx`). The access token stays in memory only. Never persist it.
- Access control is delegated to Google: the app calls the Sheets and Drive APIs as the signed-in member, so sheet and folder sharing is the allowlist and role system. Do not add a separate user list.
- `src/sheets.ts`: load a tab (headers in row 1), append, update, delete row. `src/drive.ts`: browse, upload, create folder, trash (never permanent delete).
- `src/config.ts`: tab names (placeholders) and env-driven IDs. Env vars are in `.env.example`; `.env` is git-ignored.

## Rules

- Writing rows by index is unsafe under concurrent edits; do not add new index-based writes without a row-identity check.
- Keep cell values as strings unless a column config says otherwise.
- Don't commit `.env`, tokens or client secrets. The OAuth client ID is public by design.
- Nothing has run against real Google yet. Say so when reporting on auth, Sheets or Drive behavior you couldn't test.
- Commit messages use Conventional Commits (`feat:`, `fix:`, `docs:`...), matching the existing history.
