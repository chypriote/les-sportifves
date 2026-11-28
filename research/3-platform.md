# Ticket 3: Which managed platform fits the budget, private fields and invite-only sign-in?

Research date: 2026-11-28. Sources are official pricing pages and docs only. Pricing pages change; recheck before deciding. This file gives facts and limits, not a pick (a later ticket decides).

Needs (from the ticket): about 100-200 Adherents; budget about $10-50 per year including the domain; Adherents see a list without surnames/phones while Admins see all; sign-in for known emails with no self-registration; file storage for Field photos; association-owned accounts and a hand-off path.

Where a fact could not be confirmed from a primary page, it is marked **Unverified**.

## Summary table

| Option | Recurring cost for this size | Private fields | Invite-only sign-in | Photo storage | Biggest limit |
|---|---|---|---|---|---|
| Supabase Free | $0 | Row rules plus column privileges (advanced) | Sign-ups can be switched off; email code/link | 1 GB | Pauses after 1 week of inactivity; no backups; built-in email only reaches team members |
| Supabase Pro | from $25/month ($300/yr) | Same | Same | 100 GB | Over budget |
| Firebase Spark | $0 | Per document only; needs a split into two documents | Self-signup switch **Unverified**; link emails capped at 5/day | Not on Spark | No Cloud Storage without Blaze |
| PocketBase self-run (Fly.io) | about $2.19/month machine + $0.15/GB volume (about $30/yr) | Hide fields per requester with a hook (needs code) | Own the auth collection rules; email OTP | On the volume | You run and update a server; pre-1.0 |
| PocketBase hosted (PocketHost) | $59.99/yr (or $149.99 once) per instance | Same as above | Same | 10 GB per paid instance | Third-party host |
| Appwrite Cloud Free | $0 | Table or row level only, no column level | No invite-only option documented | 3 buckets | Free project freezes at limits |
| Cloudflare (D1 + R2 + Workers) | $0 on free plans | You write it in code | No built-in user auth | R2 10 GB free | You build auth and rules yourself |

## Supabase

Postgres database, Auth, Storage and an API, managed by Supabase.

**Cost**
- Free: 2 active projects, 500 MB database, 1 GB file storage, 50,000 monthly active users, 5 GB egress. "Free projects are paused after 1 week of inactivity." Automatic backups are not included. https://supabase.com/pricing
- Pro: from $25/month; first project included; daily backups kept 7 days; projects are not paused for inactivity. https://supabase.com/pricing
- Pro would be about $300 a year, far above the $10-50 budget. Free fits the budget but the pause rule and missing backups are the cost of it. A paused project is a risk for an app that may sit idle in summer (an inference from the pause rule; the inactivity definition is not given on the pricing page).

**Private fields**
- Row Level Security controls rows, not columns. Column-level privileges are available but the docs call them "an advanced feature", not recommended for most users, and `select *` fails for a role with restricted columns. https://supabase.com/docs/guides/database/postgres/column-level-security
- The RLS guide notes views normally bypass RLS (they run with the creator's privileges); on Postgres 15+ a view can be created with `security_invoker = true`. https://supabase.com/docs/guides/database/postgres/row-level-security
- The docs recommend RLS policies with a dedicated roles table. A common shape is a separate table for surname/phone with its own policies (a design choice, not a documented recipe).

**Invite-only sign-in**
- Email magic link and email OTP are supported; `shouldCreateUser: false` stops these calls creating new accounts. Links and codes expire after 1 hour; one request per 60 seconds per user by default. https://supabase.com/docs/guides/auth/auth-email-passwordless
- A setting "Allow new users to sign up": when off, "only existing users can sign in". https://supabase.com/docs/guides/auth/general-configuration
- `auth.admin.inviteUserByEmail` sends an invite link. The reference page does not state that it needs a server-side key. https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail
- Built-in email is only for testing: it delivers only to addresses in your organization team, at 2 messages per hour, with no SLA. Real use needs custom SMTP (default limit 30 messages per hour, adjustable). https://supabase.com/docs/guides/auth/auth-smtp
- So invite-only for 100-200 Adherents needs an outside SMTP sender in addition to the platform. Its cost was not researched here.

**File storage**
- Access is controlled by RLS policies on `storage.objects`; public buckets skip policy checks for downloads; signed URLs are supported. https://supabase.com/docs/guides/storage/security/access-control
- Free tier gives 1 GB. https://supabase.com/pricing

**Hand-off**
- Billing and plan are per organization. https://supabase.com/docs/guides/platform/org-based-billing
- Projects can be moved between organizations with Project Transfers (linked from that page). The Free project limit counts across all organizations where you are Owner or Administrator (same page).
- Adding a second volunteer as an organization member: the member roles page was not read. **Unverified.**

## Firebase (Google)

Firestore database, Authentication, Cloud Storage, Hosting.

**Cost**
- Spark (no payment method): Firestore 1 GiB, 50K reads and 20K writes per day; Auth 50K MAU; Hosting 10 GB with custom domain. Cloud Storage is "Not applicable" on Spark; it needs Blaze (pay as you go, free quotas then usage fees). https://firebase.google.com/pricing
- Email-link sign-in emails: 5 per day on Spark; 25,000 per day on Blaze ("add a billing instrument to go beyond 5"). Password reset emails: 150 per day on Spark. https://firebase.google.com/docs/auth/limits
- Five link emails a day is too few to invite 100-200 Adherents quickly on Spark, so a card on file (Blaze) is needed. Blaze has no fixed fee on the page; cost depends on usage.

**Private fields**
- Security rules work per document. "It is impossible using security rules alone to prevent users from reading specific fields within a document." The documented workaround is a separate document (for example a `private` subcollection) with its own rules, checked against a custom claim. https://firebase.google.com/docs/firestore/security/rules-fields

**Invite-only sign-in**
- Email link sign-in requires the Email/Password provider and the same email on both steps; the page shows both new and existing users can come out of the flow (`isNewUser`). It does not describe a way to block new accounts. https://firebase.google.com/docs/auth/web/email-link-auth
- The Admin SDK can create users without throttling and provision them disabled. https://firebase.google.com/docs/auth/admin/manage-users
- A setting to disable client sign-up (Identity Platform "disable sign-up") exists in Google Cloud docs but the page could not be fetched. **Unverified.**

**File storage**: Cloud Storage only on Blaze (see above).

**Hand-off**: Not researched (Google project IAM roles and billing account ownership). **Unverified.**

## PocketBase (self-run on a small host, or PocketBase-specific host)

Open-source single executable: SQLite, auth, file storage, dashboard, REST API. https://pocketbase.io/docs/

**Stability**
- Docs say it is "still under active development" and "NOT recommended for production critical applications yet" before v1.0.0; backward compatibility is not guaranteed and manual migration steps may be needed. https://pocketbase.io/docs/ (re-check the current version before relying on this; the page may be older than today's release).

**Cost, option A: run it yourself on Fly.io**
- Smallest machine (shared-cpu-1x, 256 MB): $2.19/month if running all month; volumes $0.15/GB/month; no monthly platform fee; a credit card on file is required for all organizations. New accounts get $1 credit without a card; after adding a card $5/month of usage credit is applied. https://docs.fly.io/about/pricing
- Example: 1 machine plus a 1 GB volume is about $2.34/month, about $28/year before any credit, before domain and email costs. Other hosts (a small VPS) were not researched.
- PocketBase docs: no external dependencies; there is no official Docker image (a sample Dockerfile is given); mount a volume at `/pb/pb_data`; run behind systemd or a proxy. https://pocketbase.io/docs/going-to-production/
- Built-in backups (Settings > Backups) go to local disk or an S3-compatible bucket. Default `sendmail` is for development only; use real SMTP. Same page.

**Cost, option B: PocketHost (managed PocketBase)**
- $9.99/month, $59.99/year per instance, or $149.99 once; each paid instance adds 10 GB shared storage; no free tier on the page. Bandwidth and CPU unmetered under fair use; 30-day money-back. https://pockethost.io/pricing
- $59.99/year already exceeds the $50 ceiling before the domain. The page also lists 5 "loyalty bonus instances"; how they apply to a new account was not clear from the page.

**Private fields**
- API rules are set per collection for list, view, create, update and delete; they do not restrict single fields. https://pocketbase.io/docs/api-rules-and-filters/
- Record fields can be hidden per request in an `onRecordEnrich` hook (for example hide surname and phone unless the requester is a superuser or has a given role). The docs recommend this hook because it also covers realtime events. https://pocketbase.io/docs/js-event-hooks/ and https://pocketbase.io/docs/go-records/
- The Dashboard "Hidden" option on a field prevents regular user access to the values. https://pocketbase.io/docs/go-records/
- View collections (read-only, from a SQL SELECT) are another way to expose a subset. https://pocketbase.io/docs/collections/
- Needs a small hook script on the server (JS or Go).

**Invite-only sign-in**
- Auth methods: password, email OTP, OAuth2 (Google, GitHub, Microsoft and others), and MFA. OTP: `requestOTP(email)` then `authWithOTP`; no account is created or email sent when the email is unknown. https://pocketbase.io/docs/authentication/
- Creating auth records is governed by the collection's create rule; locked (null) means superusers only. https://pocketbase.io/docs/api-rules-and-filters/ The docs pages read do not explicitly say "set createRule to null to disable registration" for OAuth2; the OAuth2 sign-up must meet the create rules (https://pocketbase.io/docs/api-records/). Treat the OAuth2 case as needing a test.
- OTP codes can be guessed or enumerated, so the docs advise combining with another method for security-critical apps (same authentication page).

**File storage**: stored under `pb_data` or an S3-compatible bucket. https://pocketbase.io/docs/going-to-production/

**Hand-off**: Self-run means the association owns the Fly.io (or other host) account, and the volunteer needs the account login plus the superuser login. A second person can be added to a Fly organization (not researched). PocketBase superusers are accounts inside the app.

## Appwrite Cloud

**Cost**
- The pricing page text read says free organizations are "100% free"; at free limits the project freezes (Console read-only); Pro projects keep running with extra charges and an optional budget cap. https://appwrite.io/pricing
- Free per-project limits listed in the billing docs (downgrade section): 3 platforms, 2 webhooks, 1 database, 3 buckets, 5 functions. https://appwrite.io/docs/advanced/billing/pro
- The Pro price, free MAU, storage and bandwidth numbers were not available from the fetched pages. **Unverified.**

**Private fields**
- Permissions apply at table level and row level only; no column-level permission is documented. https://appwrite.io/docs/products/databases/permissions
- A split into two tables (public and private) would be needed (an inference from the above).

**Invite-only sign-in**
- Email OTP creates an account automatically for an unknown email. The page does not mention disabling sign-up or invite-only. https://appwrite.io/docs/products/auth/email-otp
- Whether a project-level setting exists elsewhere in the docs was not checked. **Unverified.**

**Hand-off**: Plans apply to the whole organization, resources per project (billing docs above). Team member roles not researched.

## Cloudflare (D1 + R2 + Workers), build-your-own backend

This is not a backend-as-a-service: you write the API, auth and rules in Worker code.

- Workers Free: 100,000 requests/day, 10 ms CPU per invocation. Workers Paid: $5/month minimum. https://developers.cloudflare.com/workers/platform/pricing/
- D1 (SQLite) Free: 5 million rows read/day, 100,000 rows written/day, 5 GB storage; limits stop queries, not bill. https://developers.cloudflare.com/d1/platform/pricing/
- R2 (photos) free tier: 10 GB-month, 1 million Class A and 10 million Class B ops per month; egress free. Whether a payment method is needed was not stated. https://developers.cloudflare.com/r2/pricing/
- Private fields: you decide in code which JSON fields to return per role.
- Sign-in: no built-in user accounts or magic link product was researched here. Cloudflare Access supports a One-time PIN login method (https://developers.cloudflare.com/cloudflare-one/policies/access/) but its free user cap was not confirmed. **Unverified.**
- Domain: Cloudflare Registrar sells domains at cost, with no markup; 430+ TLDs supported; .fr was not listed on the page. https://www.cloudflare.com/products/registrar/

## Domain cost (applies to every option)

- Cloudflare Registrar sells at wholesale cost (see above). Actual yearly price for the chosen name (.fr, .org, .app) was not researched; the registry price must be checked per TLD.
- The domain probably takes a large part of the $10-50 budget (an inference, not researched).

## Cross-cutting facts

- Email delivery for invite-only sign-in is the common hidden cost: Supabase built-in email only reaches team members at 2/hour (https://supabase.com/docs/guides/auth/auth-smtp); Firebase Spark caps link emails at 5/day (https://firebase.google.com/docs/auth/limits); PocketBase `sendmail` is for development only (https://pocketbase.io/docs/going-to-production/). All three need an outside SMTP sender for real use.
- Only Supabase (column privileges, RLS) and PocketBase (hooks, view collections) give a path to hiding surname and phone in the same table or API. Firebase and Appwrite need data split into separate documents or tables.
- Lowest known recurring cost with always-on behavior: Supabase Free ($0, but pauses and no backups), PocketBase on Fly.io (about $28/year), Cloudflare free plans ($0, build everything).

## Not covered / open

- Supabase member roles and invite of a second volunteer; Firebase hand-off; Appwrite Pro prices and sign-up restriction; Firebase disabling sign-up; Cloudflare Access free user cap.
- Email provider costs, domain price, UI French/English (a front-end matter, not a platform feature; not researched).
