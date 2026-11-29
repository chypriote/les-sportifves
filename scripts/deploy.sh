#!/usr/bin/env bash
# Deploys to Cloudflare. Run by Cloudflare Workers Builds (deploy command) and by
# .github/workflows/deploy.yml. Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID,
# and ADMIN_EMAIL for the first run.
set -euo pipefail

json() { node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log($1)"; }

npx wrangler r2 bucket list | grep -q 'les-sportifves-files' || npx wrangler r2 bucket create les-sportifves-files

d1_id() { npx wrangler d1 list --json | json "(d.find(x => x.name === 'les-sportifves') || {}).uuid || ''"; }
id=$(d1_id)
if [ -z "$id" ]; then
  npx wrangler d1 create les-sportifves
  id=$(d1_id)
fi
sed -i "s/00000000-0000-0000-0000-000000000000/$id/" wrangler.jsonc

npm run build
npx wrangler d1 migrations apply DB --remote

# First Admin, only when there is none.
admins=$(npx wrangler d1 execute DB --remote --json --command "SELECT count(*) AS n FROM people WHERE is_admin = 1" | json "d[0].results[0].n")
if [ "$admins" = "0" ]; then
  : "${ADMIN_EMAIL:?Set ADMIN_EMAIL (the email of the first Admin) and run the deploy again}"
  npm run db:seed -- --remote
fi

npx wrangler deploy

# Worker secrets that are missing. Turnstile test key (always passes) until the real pair exists.
names=$(npx wrangler secret list --format json | json "d.map(x => x.name).join('\n')")
set_missing() { echo "$names" | grep -qx "$1" || printf %s "$2" | npx wrangler secret put "$1"; }
set_missing BETTER_AUTH_SECRET "$(openssl rand -hex 32)"
set_missing TURNSTILE_SECRET_KEY "1x0000000000000000000000000000000AA"
