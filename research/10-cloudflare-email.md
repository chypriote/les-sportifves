# Cloudflare stack and sign-in email options

Read on 2026-11-28 from official pricing pages and docs. Each fact has its source URL. A fact that no official page confirmed is marked **Unverified**.

## Summary

| Topic | Finding |
|---|---|
| Workers Free | 100,000 requests/day, 10 ms CPU per request, 20,000 static files per version |
| D1 Free | 10 databases, 500 MB each, 5 GB per account; 5M rows read/day, 100k rows written/day |
| D1 backups on Free | Time Travel is always on, 7 days on Free (30 on Paid). `wrangler d1 export` gives a `.sql` dump |
| Idle pause | No pause rule found in Cloudflare docs (**Unverified** that none exists) |
| R2 | 10 GB-month, 1M Class A, 10M Class B ops free, free egress. Needs an "R2 subscription" checkout (payment method: **Unverified**, likely) |
| KV Free | 100k reads/day, 1,000 writes/day, 1 GB |
| Cloudflare Access OTP | Zero Trust Free: 50 users. Each user who signs in takes a seat. Sessions up to 1 month. Built for staff and teams, so 100-200 app users exceed it |
| Auth library | Better Auth: D1 support built in since 1.5. Magic link and email OTP plugins both have `disableSignUp`. OTP is 6 digits by default |
| Hybrid CF + Supabase Free | Works (the browser key is meant for public code). Supabase pause and no-backup limits still apply. Built-in Supabase email only reaches team members, so you need custom SMTP |
| CF Email Sending | Public beta since 2026-04-16. Free plan (since 2026-11-24): only verified addresses. Sending to anyone needs Workers Paid ($5/mo, 3,000 emails/mo included) |
| MailChannels | Free Workers sending ended 2024-08-31. Its Email API has a free plan of 100/day |
| SMTP from a Worker | `connect()` exists, but port 25 is blocked. Ports 587/465 not stated (**Unverified**) |
| Resend Free | 3,000/mo, 100/day, 3 custom domains |
| Brevo Free | 300/day, API and SMTP included |
| Postmark | 100/mo free, never expires. Basic $15/mo |
| Amazon SES | Credits-based free plan, 6 months. $0.10 per 1,000 (à la carte). Sandbox: verified recipients only, 200/day |
| Gmail free | About 500 emails/day. App password needs 2-Step Verification. "Send as" for third-party addresses ends January 2027 |
| Workspace | 2,000 messages/day per user (500 on trial). Nonprofit edition is free (€0, up to 2,000 users). France: association published in the Journal Officiel, verified by Goodstack |
| Mailchimp Transactional | No free plan (500 free trial sends). $20 per 25k block. Requires a paid Standard or Premium Marketing plan |
| SendGrid | Free plans retired from 2025-05-28. 60-day trial at 100/day. Essentials from $19.95/mo |

## A. Cloudflare Workers as the full stack

**Workers Free** (https://developers.cloudflare.com/workers/platform/limits/)
- 100,000 requests/day (resets at midnight UTC). 10 ms CPU time per HTTP request. 50 subrequests per request.
- 64 MiB Worker size and 100 Workers per account.
- Static assets: 20,000 files per Worker version, 25 MiB per file.
- Workers Paid has a minimum charge of $5/month per account (https://developers.cloudflare.com/workers/platform/pricing/).

**D1 Free**
- 10 databases per account, 500 MB per database, 5 GB per account (https://developers.cloudflare.com/d1/platform/limits/).
- 5 million rows read/day, 100,000 rows written/day (https://developers.cloudflare.com/d1/platform/pricing/).
- **Time Travel on Free:** yes. You can restore to any minute in the last 7 days (30 days on Paid). It is "always on" and needs no setup. It covers databases on the new storage system (`version: production`). For longer retention the docs suggest exporting to R2 with Workflows (https://developers.cloudflare.com/d1/reference/time-travel/).
- `wrangler d1 export <db> --remote --output=./database.sql` dumps the schema and data (https://developers.cloudflare.com/d1/best-practices/import-export-data/).
- D1 has no interactive transactions. Better Auth uses `batch()` instead (https://better-auth.com/blog/1-5).

**Idle or pause rule:** the Workers, D1 and R2 pages read here have no inactivity pause. **Unverified** that no such rule exists anywhere.

**R2** (https://developers.cloudflare.com/r2/pricing/)
- Free each month: 10 GB-month of storage, 1M Class A ops, 10M Class B ops, and free egress. This applies to Standard storage only, not Infrequent Access.
- Getting started says "You need a Cloudflare account with an R2 subscription" and "Complete the checkout flow" (https://developers.cloudflare.com/r2/get-started/). That a payment method is required is **Unverified** (a checkout implies one).

**KV Free:** 100,000 reads/day, 1,000 writes/day, 1 GB of storage (https://developers.cloudflare.com/kv/platform/limits/).

**Built-in sign-in: Cloudflare Access one-time PIN**
- The user enters an email and gets a PIN if a policy allows that email. The PIN is valid for 10 minutes and works once. Mail comes from `noreply@notify.cloudflare.com` (https://developers.cloudflare.com/cloudflare-one/identity/one-time-pin/, https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/).
- Zero Trust Free plan: "50 users", aimed at "Teams under 50 users or enterprise proof-of-concept tests" (https://www.cloudflare.com/plans/sase-zero-trust.md).
- Any Access login uses a seat, and the user keeps it until removed. Once seats run out, "additional users who attempt to log in are blocked" (https://developers.cloudflare.com/cloudflare-one/team-and-resources/users/seat-management/).
- Session length ranges from 15 minutes (global) or immediate (per app) up to one month. The default is 24 hours (https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).
- Suitability: the docs frame it as workforce and guest access. No page explicitly rules out app end-users. With 100-200 users, the 50-seat cap is the hard limit. Per-role field privacy would still need app-level code (**Unverified** that Access can pass roles to the app beyond identity headers).

**Auth libraries for Workers**
- Better Auth "natively supports Cloudflare D1 as a first-class database option" since 1.5 (https://better-auth.com/blog/1-5). Before that it worked through the `kysely-d1` community dialect (https://better-auth.com/docs/adapters/other-relational-databases).
- Workers notes: Better Auth needs Node APIs (`nodejs_compat`, on by default from compatibility date 2026-08-04). No database connections are kept across requests (https://better-auth.com/docs/guides/cloudflare).
- Magic link plugin: `disableSignUp` (default `false`). The link expires after 300 s by default (https://www.better-auth.com/docs/plugins/magic-link).
- Email OTP plugin: `disableSignUp`, `otpLength` 6 by default, expires after 300 s by default (https://www.better-auth.com/docs/plugins/email-otp).
- One email carrying both a magic link and a 6-digit code: both plugins call your own send function, so this is possible in principle. **Unverified** as a documented pattern.
- Other common Workers auth libraries (Lucia is deprecated; Auth.js, OpenAuth): not checked, **Unverified**.

## B. Hybrid: frontend on Cloudflare, backend on Supabase Free

- Supabase's publishable key is "Safe to expose online: web page…". Access control is done by Row Level Security (https://supabase.com/docs/guides/api/api-keys). No official page names a Cloudflare-specific problem. CORS behaviour is not documented on that page (**Unverified**).
- The Supabase Free limits stay: "Free projects are paused after 1 week of inactivity", no automatic backups, 500 MB database, 1 GB file storage, 50,000 MAU (https://supabase.com/pricing).
- Supabase sign-in: `shouldCreateUser: false` blocks self sign-up. Magic link and OTP share one implementation and one email template. By default a user can request a new link or code once per 60 s, and it expires after 1 h (https://supabase.com/docs/guides/auth/auth-email-passwordless). One email holding both the link and `{{ .Token }}`: not stated, **Unverified**.
- Supabase built-in email only delivers to project team members and is capped at 2 messages/hour. With custom SMTP (Resend, SES, Postmark, SendGrid, ZeptoMail and Brevo are listed) the default cap becomes 30/hour and can be changed (https://supabase.com/docs/guides/auth/auth-smtp).
- Handoff then means two accounts (Cloudflare and Supabase) instead of one.

## C. Sending sign-in emails from a Worker

**Cloudflare Email Service (Email Sending, `send_email`)**
- Public beta since 2026-04-16 (https://developers.cloudflare.com/changelog/post/2026-04-16-email-sending-public-beta/). The docs sidebar still says "Beta". There is no general-availability entry (https://developers.cloudflare.com/email-service/platform/changelog/).
- 2026-11-24: Email Sending became available on Workers Free, **only to verified destination addresses** (same changelog).
- Sending to any other recipient needs Workers Paid. Paid includes 3,000 emails/month, then $0.35 per 1,000. Sends to verified addresses are free and don't count toward the quota (https://developers.cloudflare.com/email-service/platform/pricing/).
- Verifying an address: Cloudflare emails it, and the owner must click "Verify email address" (https://developers.cloudflare.com/email-service/configuration/destination-addresses/). On Free, every member would have to verify first.
- SMTP submission has been in beta since 2026-06-08 (changelog above).

**MailChannels:** "MailChannels no longer provides a free email-sending service for Cloudflare Workers users". This ended 2024-08-31. The MailChannels Email API has a free plan of 100 emails/day (https://support.mailchannels.com/hc/en-us/articles/26814255454093-End-of-Life-Notice-Cloudflare-Workers).

**HTTP email APIs**

| Service | Free tier | Source |
|---|---|---|
| Resend | 3,000/mo, 100/day, 3 custom domains | https://resend.com/pricing |
| Brevo | 300/day once the account is approved. Transactional API and SMTP on all plans. "No Brevo logo" is a Starter feature, so Free likely shows the logo. Custom domain on Free: **Unverified** | https://www.brevo.com/pricing/ |
| Postmark | 100/mo, "never expires". Basic $15/mo (10,000 emails) | https://postmarkapp.com/pricing |
| Amazon SES | No fixed free email count. New accounts get up to $200 in Free Tier credits; the free plan lasts 6 months. $0.10 per 1,000 à la carte | https://aws.amazon.com/ses/pricing/ |
| Amazon SES sandbox | Verified recipients only, 200/24 h, 1/s. Production access must be requested | https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html |

**SMTP from a Worker:** `connect()` (TCP sockets) is the API for protocols like SMTP. Outbound port 25 is blocked ("Connections to port 25 are prohibited") (https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/). Ports 587 and 465 are not mentioned. That they work, with STARTTLS or implicit TLS, is **Unverified**.

## D. Sending from Gmail

- Free Gmail: sending is blocked for 1-24 h after "more than 500 emails sent in a day" or one email to more than 500 recipients (https://support.google.com/mail/answer/22839?hl=en).
- Google Workspace: 2,000 messages/day per user, 1,500 mail-merge messages/day, 500/day for trial accounts (https://knowledge.workspace.google.com/admin/gmail/gmail-sending-limits-in-google-workspace?rd=1).
- App passwords work "only… with accounts that have 2-Step Verification turned on". They are not offered with security-key-only 2SV, organization accounts or Advanced Protection (https://support.google.com/accounts/answer/185833?hl=en).
- Gmail API sending limits: not checked on an official page, **Unverified** (believed to be the same per-account limits).
- "Send mail as": add the address in Settings > Accounts and confirm it through an email link. Recipients may see "on behalf of". **From January 2027 Gmail "will no longer support the 'Send as' feature for third-party email addresses"**. Workspace aliases are not affected (https://support.google.com/mail/answer/22370?hl=en).
- SPF/DKIM pass for a custom-domain From sent through free Gmail: not covered by the page, **Unverified**. Expect DKIM to be signed for gmail.com, not the custom domain, so DMARC alignment would likely fail.
- Google Workspace for Nonprofits: €0 per user, up to 2,000 users. Business Standard €3.40 and Business Plus €5.91 per user per month with a one-year commitment (https://www.google.com/intl/fr/nonprofits/offerings/workspace/).
- France eligibility: the organization must be "registered as a nonprofit… and registered in French Legal Publication (Journal Officiel des Associations or other)" and be verified by Goodstack. Excluded: government bodies, hospitals, schools (https://support.google.com/nonprofits/answer/3215869?hl=en&co=GENIE.CountryCode%3DFR). The page doesn't name "association loi 1901". That a declared loi 1901 association published in the JOAFE qualifies is **Unverified** but consistent with the text.

## E. Mailchimp Transactional (Mandrill) and SendGrid

**Mailchimp Transactional** (https://mailchimp.com/pricing/transactional-email/)
- No free plan. New users get up to 500 free sends to their verified domain.
- Blocks of 25,000 emails at $20 each (1-20 blocks). A dedicated IP is optional at $29.95/mo.
- "Available as an add-on to Mailchimp's Standard and Premium plans, or the legacy Monthly Plan." Essentials is not eligible.
- Standard plan base price at the smallest contact tier: the page shows "$20.00/mo" but not clearly for 0-500 contacts (https://mailchimp.com/pricing/marketing/). The cheapest total is about $20 plus the Standard price per month, **Unverified**.

**SendGrid**
- Free Email API and Marketing Campaigns plans retired "starting May 28, 2025". Existing free users kept access for 60 more days, and then "Email sending will be paused" (https://www.twilio.com/en-us/changelog/changes-coming-to-sendgrid-s-free-plans).
- New accounts (since 2025-03-25) get a 60-day free trial at 100 emails/day. After it, API keys stop sending (https://support.sendgrid.com/hc/en-us/articles/35270136965403-Overview-of-60-Day-Free-Trial-Plans-for-New-SendGrid-Accounts).
- Cheapest plan: "Essentials plan starts at $19.95 per month" (https://www.twilio.com/en-us/products/email-api/pricing).
