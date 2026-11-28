# What can we get out of HelloAsso for Membership Fees and Sunday Tournament payments?

Ticket: #4. Researched 2026-11-28. Primary sources only: dev.helloasso.com (official API docs) and info.helloasso.com (HelloAsso's own site). Facts and limits only; no design decision.

Vocabulary follows `GLOSSARY.md` (Adherent, Membership Fee, Payment, Sunday Tournament, Season).

## Short answers

| Question | Answer |
|---|---|
| API or export for forms, orders, payers? | Yes. REST API v5 with endpoints for forms, orders, items, payments. The payments endpoint can also return CSV or XLSX. |
| Fields? | Payer first name, last name, email, address, date of birth; amount (cents); date; state; form slug and type; item name and type; optional form custom fields. Details below. |
| Free for an association? | HelloAsso says the API is free for associations. |
| Auth? | OAuth2 `client_credentials` with a clientId and clientSecret taken from the association account. Bearer token valid about 30 min, refresh token valid 30 days. |
| Match a Payment to an Adherent? | Payer email and name are returned, and the list endpoints can filter on them. There is no Adherent id: the match key is email or name. A separate `user` (first and last name) can exist on each order item. |
| Scheduled, or only by hand? | Both are possible. API polling can be run by any scheduler. Webhook notifications exist, with a signature check only for partners. |

## 1. Access and cost

- The API is described as "100% gratuite pour les associations", "gratuite, sécurisée et illimitée". Source: https://info.helloasso.com/solution/api
- Why it is free: HelloAsso is funded by an optional voluntary contribution offered to the payer at checkout, who can keep, change or skip it. Associations pay no fees or commission. Source: https://info.helloasso.com/modele-economique
- An association gets its key itself: log in, then Mon Compte > Intégration et API. A key is a clientId plus a clientSecret. The page states no eligibility checks or fees. Source: https://dev.helloasso.com/docs/obtenir-une-clé-api.md
- Becoming a partner is a separate path, for networks and developers who offer an integration to many associations. Not needed for a single association's own data. Source: same page.
- Privileges: reading payments needs the role OrganizationAdmin (whole association) or FormAdmin (one form), plus the AccessTransactions privilege. Associations get AccessTransactions by default, and OrganizationAdmin automatically when they use a back-office API key. Source: https://dev.helloasso.com/docs/privilèges-et-rôles.md
- The orders and payments list endpoints repeat this: FormAdmin or OrganizationAdmin role, and clientId authorized for AccessTransactions. Source: https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-orders

## 2. Authentication

Source for this section: https://dev.helloasso.com/docs/getting-started.md

- `POST https://api.helloasso.com/oauth2/token`, `Content-Type: application/x-www-form-urlencoded`.
- First token: `grant_type=client_credentials` with `client_id` and `client_secret`.
- Response has `access_token`, `refresh_token`, `token_type` (bearer), `expires_in`.
- The access token lasts about 30 minutes (1799 s). The refresh token lasts 30 days, and each refresh returns a new refresh token, so one refresh at least every 30 days is needed.
- Docs say not to mint a new access token from the clientId and clientSecret on every call; use the refresh token.
- Rate limit on the authentication API: 10 calls per 10 s, 20 per 10 min, 50 per hour; excess returns 429. Source: https://dev.helloasso.com/docs/limitation-api.md
- The docs page on rate limits covers the authentication API. I found no stated rate limit for the data endpoints.
- A sandbox exists: token URL `https://api.helloasso-sandbox.com/oauth2`, test association created through the sandbox sign-up. Source: https://dev.helloasso.com/docs/environnements-production-et-sandbox-test.md

## 3. Endpoints useful here

All under `https://api.helloasso.com/v5` (base path per the reference pages). `formType` is one of `CrowdFunding`, `Membership`, `Event`, `Donation`, `PaymentForm`, `Checkout`, `Shop`. Index of all endpoints: https://dev.helloasso.com/llms.txt

| Purpose | Endpoint | Reference |
|---|---|---|
| Forms of the association | `GET /organizations/{org}/forms` | https://dev.helloasso.com/reference/get_organizations-organizationslug-forms.md |
| Orders of one form | `GET /organizations/{org}/forms/{formType}/{formSlug}/orders` | https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-orders.md |
| Orders of the association | `GET /organizations/{org}/orders` | https://dev.helloasso.com/reference/get_organizations-organizationslug-orders.md |
| Payments of one form | `GET /organizations/{org}/forms/{formType}/{formSlug}/payments` | https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-payments |
| Payments of the association | `GET /organizations/{org}/payments` | https://dev.helloasso.com/reference/get_organizations-organizationslug-payments.md |
| One payment / one order | `GET /payments/{id}`, `GET /orders/{id}` | https://dev.helloasso.com/reference/get_payments-paymentid.md , https://dev.helloasso.com/reference/get_orders-orderid.md |
| Items sold on a form | `GET /organizations/{org}/forms/{formType}/{formSlug}/items` | https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-items.md |

A Membership Fee form would be `formType=Membership`; a Sunday Tournament form would probably be `Event` (or `Checkout`/`PaymentForm`), depending on how the association built it. That mapping is an assumption: the docs do not tie these types to any use case.

### Query parameters (orders and payments lists)

Sources: the order and payment reference pages above.

- `from`, `to` (date-time, `to` exclusive): date window.
- `userSearchKey`: filters on payer or user first name, last name or email.
- `pageIndex` (default 1), `pageSize` (default 20), `continuationToken`.
- `sortOrder` (`Asc`/`Desc`, default `Desc`); payments also `sortField` (`Date`, `UpdateDate`, `CreationDate`).
- Orders: `withDetails=true` returns custom fields (default false).
- Payments: `states` filter (for example `Authorized`, `Refunded`, `Contested`).
- Payments by organization: the response can be JSON, CSV (`text/csv`) or XLSX. Source: https://dev.helloasso.com/reference/get_organizations-organizationslug-payments.md. I did not see this stated on the per-form payments page.

### Pagination

Source: https://dev.helloasso.com/docs/pagination.md

- No maximum `pageSize` is documented; the only value shown is 20.
- `totalCount` and `totalPages` are often `-1`, so pages must be fetched in sequence.
- The end is signalled by an empty `data` array, not by a missing `continuationToken`. The token is opaque and may still appear at the end.

## 4. Fields that come out

### Order (orders endpoints)

Source: https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-orders.md (as rendered by the `.md` version of the page)

- Order: `id`, `date`, `formSlug`, `formType`, `organizationSlug`, `checkoutIntentId`, `amount` (`total`, `vat`, `discount`, in cents), `meta` (`createdAt`, `updatedAt`).
- `payer`: `firstName`, `lastName`, `email`, `company`, `address`, `city`, `zipCode`, `country`, `dateOfBirth`.
- `items[]`: `id`, `name`, `type` (includes `Membership`, `Registration`, `Payment`, `Donation`, `Product`), `state` (`Processed`, `Registered`, `Refused`, `Canceled`, ...), `amount`, `initialAmount`, `discount` (`code`, `amount`), `user` (`firstName`, `lastName`), `customFields[]` (`name`, `type`, `answer`), `options[]`, `membershipCardUrl`, `ticketUrl`, `qrCode`.
- `payments[]` on the order: `id`, `amount`, `date`, `state`, `type`, `paymentMeans` (`Card`, `Sepa`, `Check`, `Cash`, `BankTransfer`, ...), `installmentNumber`, `cashOutState`, `cashOutDate`, `paymentReceiptUrl`, `fiscalReceiptUrl`, `refundOperations[]`.
- Custom fields exist only on items and options, never on the order, and need `withDetails=true`.

### Payment (payments endpoints)

Source: https://dev.helloasso.com/reference/get_organizations-organizationslug-payments.md

- Payment: `id`, `amount` (cents), `amountTip`, `date`, `state`, `type`, `paymentMeans`, `installmentNumber`, `cashOut*`, receipt URLs, `meta`.
- `order`: `id`, `date`, `formSlug`, `formType`, `organizationSlug`.
- `payer`: same fields as above (name, email, address, date of birth).
- `items[]`: `id`, `name`, `type`, `state`, `amount`, `shareAmount` (part of this payment assigned to the item).
- `refundOperations[]`.

Money is integer cents everywhere. A payment `state` is one of 21 values; `Authorized` is the paid state, and `Refunded`, `Refunding`, `Contested`, `Refused` and others must be handled if refunds matter.

### Not in the list responses

- No Adherent or member id of our own; no Season. A Season would have to come from the form (slug) or from the date.
- The `payer` is the person who paid; the `user` on an item is the person the item is for. They can differ, for example when one person pays for several people (inferred from the two separate field groups; the docs do not explain the case).

## 5. Matching a Payment to an Adherent

What the API gives (facts):

- `payer.email`, `payer.firstName`, `payer.lastName` on both orders and payments.
- `items[].user.firstName` and `lastName` on orders.
- Per-form custom fields (`customFields[].answer`, typed: text, choice, phone, number, date, yes/no, file) that the association can add to its form; whatever the form asks appears there.
- Server-side filter `userSearchKey` on name or email.

Limits (facts):

- Names and email are free text typed in HelloAsso's checkout; the docs state no validation or uniqueness rule for them.
- The docs give no stable payer identifier across orders. Each order carries its own `payer` block.
- Fields come from the checkout form, so what is present depends on how the association configured each form.

## 6. Scheduled import or by hand

- Pull: nothing in the docs ties the API to manual use. Any job that holds the clientId and clientSecret can call it. With `from`, `to` and `sortField=UpdateDate` a job can ask for recent changes (parameters per the payments reference above).
- Push: HelloAsso sends webhook notifications to a URL. Types by `eventType`: `Order`, `Payment` (authorized, refunded, contested, refused installment, ...), `Form`, `Organization`. Source: https://dev.helloasso.com/docs/notification-exemple
- An association registers the URL in Mon Compte > Intégrations et API. Up to 5 URLs per association. If HelloAsso gets no HTTP 200 it retries, interval `min(48h, 3 * 2**attempt)`; the page states retries run up to 16 times, ending near 27 hours (the page's formula and its stated total look inconsistent). Source: https://dev.helloasso.com/docs/notifications-webhook.md
- Authenticity: HelloAsso publishes sender IPs (production 51.138.206.200, test 4.233.135.234). The HMAC-SHA256 signature in `x-ha-signature` is described as partner-only. Source: https://dev.helloasso.com/docs/secure-webhook.md
- CSV/XLSX: the organization payments endpoint can return both, per section 3.
- Manual export in the HelloAsso back office: the help center has pages on exporting payment tracking (https://centredaide.helloasso.com/association?question=quelles-sont-les-evolutions-de-l-export-dans-le-suivi-de-mes-paiements), but I could not load them (the site returned an error to my fetch tool). Columns of that manual export are therefore not verified here.

## 7. Limits and unknowns

- Credentials: the clientSecret grants read access to all of the association's transactions (OrganizationAdmin); the docs offer no read-only or per-form key for associations. FormAdmin is a role but the page does not say how an association obtains a form-scoped key.
- Auth API rate limits (10/10 s, 20/10 min, 50/h) are small; cache the token and use the refresh token. Data-endpoint limits are not documented.
- No documented maximum page size.
- Refresh token expires after 30 days of non-use; losing it means minting a new token from the clientId and clientSecret.
- Webhook retry timing is documented inconsistently; do not rely on exact retry numbers.
- Not verified from primary sources: exact manual export columns; Terms of Service wording on API use; whether quotas exist beyond the auth API; how Sunday Tournament forms are typed in this association's account.

## Source list

- https://dev.helloasso.com/llms.txt
- https://dev.helloasso.com/docs/obtenir-une-clé-api.md
- https://dev.helloasso.com/docs/getting-started.md
- https://dev.helloasso.com/docs/privilèges-et-rôles.md
- https://dev.helloasso.com/docs/limitation-api.md
- https://dev.helloasso.com/docs/pagination.md
- https://dev.helloasso.com/docs/environnements-production-et-sandbox-test.md
- https://dev.helloasso.com/docs/notifications-webhook.md
- https://dev.helloasso.com/docs/notification-exemple
- https://dev.helloasso.com/docs/secure-webhook.md
- https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-orders
- https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-payments
- https://dev.helloasso.com/reference/get_organizations-organizationslug-payments.md
- https://info.helloasso.com/solution/api
- https://info.helloasso.com/modele-economique
