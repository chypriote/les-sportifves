# Handoff: Football Admin

## Goal

Web app for a mixed football association's admins, replacing ad-hoc Google Sheets and Drive use with a login-protected interface. First draft, frontend only.

## Decisions made

- **Location:** its own repo at `C:\Users\Nicolas\football-admin`. It is unrelated to the LOLPros `admin-react` repo the session started in, so that repo's AGENTS.md rules do not apply here.
- **Stack:** React + Vite + TypeScript SPA, plain CSS, npm. No backend and no database. The user was open to GitHub or a free backend later.
- **Login:** Google sign-in via Google Identity Services. The access token stays in memory only.
- **Access control:** delegated to Google. The app calls the Sheets and Drive APIs as the signed-in member, so sheet and folder sharing (Viewer or Editor) is the allowlist and the role system. There is no separate user list.

## What exists (2 commits on `master`, nothing pushed, no remote)

- `src/auth.tsx`: token client, userinfo, refresh before expiry, sign-out revokes the token. Scopes: `spreadsheets`, `drive`, `openid email profile`.
- `src/sheets.ts`: load a tab (headers from row 1), append, update and delete row. Delete uses `deleteDimension`.
- `src/TableView.tsx`: searchable table with add, edit and delete row in a dialog.
- `src/drive.ts` and `src/FilesView.tsx`: browse a folder with breadcrumbs, upload, create folder, trash (not permanent delete).
- `src/config.ts`: tab names (placeholders: Members, Payments, Matches) and env-driven IDs.
- `README.md`: Google Cloud setup, deploy, limits. `.env.example` lists `VITE_GOOGLE_CLIENT_ID`, `VITE_SPREADSHEET_ID` and optional `VITE_DRIVE_FOLDER_ID`, which enables the Files tab.

## Verified vs not

- Verified: `npm run build` (typecheck and bundle) passes.
- **Not verified:** nothing has run against real Google. No OAuth client, sheet or folder exists yet. The sign-in flow, token refresh, the Sheets and Drive calls and the permission-error messages are untested. No automated tests exist.

## Known limits and risks

- Access is per spreadsheet or folder, not per tab or row. Data only some members may see needs a separate spreadsheet.
- The `drive` scope is restricted. This is fine in Testing mode (100 test users) or Workspace-internal mode. A public app would need Google verification. `drive.file` would avoid this but cannot see existing files.
- Row edit and delete address rows by index. A concurrent change by another member can make the edit hit the wrong row, because there is no row ID or conflict check.
- Every field is a plain text input and cell values are read as strings. There is no per-column typing (dates, numbers, dropdowns) or validation.
- `git` is CRLF-converting on Windows (harmless warnings).

## Next steps (suggested order)

1. Create the Google Cloud project, enable the Sheets and Drive APIs, configure the consent screen, create a Web OAuth client with origin `http://localhost:5173`, fill `.env`, and run `npm run dev` for a real end-to-end test.
2. Replace the placeholder tabs in `src/config.ts` with the real sheet structure and talk to the user about what their actual admin tasks are (members, dues, matches, and so on).
3. Fix the row-identity risk (stable ID column, or re-check the row before write).
4. Add per-column config (type, required, dropdown options), then tests for `sheets.ts` and `drive.ts` with mocked `fetch`.
5. Pick a host (GitHub Pages, Cloudflare Pages or Netlify), add its URL as an authorized origin, and push to a remote.

## Environment notes

- Windows 11. The Bash heredoc approach for writing many files failed once, so use the Write tool for file creation.
- The original worktree was recycled and the session now sits in `...\worktrees\wizardly-margulis-580fb6`. The project lives outside it, so nothing was lost.
