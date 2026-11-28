# Showing the Google Calendar and Team calendars (ticket #6)

Facts and limits only; no decision. Sources are Google's and Apple's own docs and RFC 5545. No real calendar was accessed. Each claim has its URL. "Not found" means the page I read did not say it.

Terms: Visitor, Adherent, Team, Fixture, FSGT Tournament, Championnat Interne are as in `GLOSSARY.md`.

## 1. Showing the association's Google Calendar to Visitors

### Option A: embed (iframe)

- The embed code is made in Google Calendar on a computer: Settings, pick the calendar, Integrate calendar, "Embed code", Customize. Minimum width and height are 500 each. The embed code can only be obtained from a computer, not the app. Source: https://support.google.com/calendar/answer/41207
- A calendar is "only visible to people you share it with" unless made public. Source: https://support.google.com/calendar/answer/41207
- Making it public: computer only. Settings, the calendar, "Make available to public" under "Access permissions for events". A free/busy-only option hides event details. Source: https://support.google.com/calendar/answer/37083
- Limits on public sharing:
  - A Google Workspace domain admin may limit sharing, in which case the setting is missing. Source: https://support.google.com/calendar/answer/37083
  - Turning public sharing off usually takes a few minutes but "can take up to 4 hours". Source: https://support.google.com/calendar/answer/37083
  - Anyone who finds the calendar on a searchable website may see it in search results. Source: https://support.google.com/calendar/answer/37083
- Visitors can subscribe from the embed with "Add to Google Calendar" (bottom left). Source: https://support.google.com/calendar/answer/41207
- Needs: a public calendar. No API key, no OAuth, no quota. Look and layout are only what the embed customizer offers (not found: styling options beyond the Customize dialog).

### Option B: Calendar API, read-only

- Rate limits: 10,000 requests/min per project and 600/min per user per project, sliding window; over the limit returns 403 or 429. Source: https://developers.google.com/workspace/calendar/api/guides/quota
- Cost: the Standard Tier is free and never produces Google Cloud charges. The Scaled Tier gives 1,000,000 successful requests/day per billing account, with charges after that allowance from 1 April 2027. Source: https://developers.google.com/workspace/calendar/api/guides/quota
- `events.list`: `maxResults` default 250, max 2500; `timeMin` is RFC 3339 with offset; `singleEvents=true` expands recurring events; `orderBy=startTime` only works with `singleEvents=true`. Source: https://developers.google.com/workspace/calendar/api/v3/reference/events/list
- Read-only scopes listed for `events.list`: `calendar.readonly`, `calendar.events.readonly`, `calendar.events.public.readonly`. The page marks authorization as "optional" and does not say whether an API key alone works for a public calendar. Source: https://developers.google.com/workspace/calendar/api/v3/reference/events/list
- API keys, generally: "used to anonymously access publicly available data, not user data", and you must check that the API supports them. Source: https://developers.google.com/workspace/guides/create-credentials
- OAuth client IDs are for user data and need user consent. Same source.
- Not found in the pages I read: an explicit statement that Calendar API `events.list` accepts a bare API key on a public calendar. This needs a quick check in a throwaway project before relying on it. The Calendar auth guides I fetched do not mention API keys: https://developers.google.com/calendar/api/guides/auth and https://developers.google.com/workspace/calendar/api/guides/auth
- The ACL "default" scope type is "the public scope, applying to anyone, authenticated or not". Source: https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert
- Visitor traffic through an API key would count against the project quotas above. The quota page recommends caching-style practices (push notifications, not polling every calendar). Source: https://developers.google.com/workspace/calendar/api/guides/quota

### Option C: public iCal feed

- "Public address in iCal format" is under Integrate calendar. It works only while the calendar is public. Source: https://support.google.com/calendar/answer/37083
- A "Secret address in iCal format" gives read-only access. Do not share it; Reset makes a new one; a Workspace admin may hide it. Source: https://support.google.com/calendar/answer/37648
- Update delay of that feed for subscribers: not found in Google's own docs that I could read.

## 2. Can the app write Fixtures into Google Calendar?

- Yes through the API. `events.insert` requires at least one of the scopes `calendar`, `calendar.events`, `calendar.app.created`, `calendar.events.owned`. Required body fields: `start` and `end`. Source: https://developers.google.com/workspace/calendar/api/v3/reference/events/insert
- Those are user-data scopes, so OAuth applies (API keys are for public data only): https://developers.google.com/workspace/guides/create-credentials
- Sharing a calendar with an account: ACL rule roles are `freeBusyReader`, `reader`, `writerWithoutPrivateAccess`, `writer`, `owner`; scope types are `user`, `group`, `domain`, `default`. Scopes for ACL insert: `calendar` or `calendar.acls`. Source: https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert
- A service account is "a special kind of account used by an application, rather than a person". Roles granted in Cloud console IAM "don't grant access to Google Workspace assets". Source: https://developers.google.com/workspace/guides/create-credentials
- Creating a secondary calendar (`calendars.insert`): the authenticated user becomes the data owner. Google advises authenticating as the intended owner and not using a service account, since ownership cannot then be transferred. Scopes: `calendar`, `calendar.app.created`, `calendar.calendars`. Source: https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert
- Event-level limits: custom event IDs are 5 to 1024 characters, lowercase letters a to v and digits 0 to 9, unique per calendar. Setting `sendUpdates` to `none` can cause events to fail to sync to external calendars. Service accounts need domain-wide delegation to fill the attendee list. Source: https://developers.google.com/workspace/calendar/api/v3/reference/events/insert
- Two-way sync tools: incremental sync uses a `syncToken`; HTTP 410 means a full resync. Source: https://developers.google.com/workspace/calendar/api/guides/sync
- Push notifications need an HTTPS endpoint with a valid certificate; channels expire and are not auto-renewed; notifications carry no body; "Notifications are not 100% reliable". Source: https://developers.google.com/workspace/calendar/api/guides/push
- The API also exposes `events.import` for adding "a private copy of an existing event" with a required `iCalUID` (RFC 5545 UID). Source: https://developers.google.com/workspace/calendar/api/v3/reference/events/import
- Writing one event per Fixture: each Team and Championnat Interne Wednesday would need its own events; there is no limit stated for event count on the pages read.

## 3. Can Google Calendar read a feed (iCal) from the app?

- Google lets a user add a calendar "From URL" (Other calendars, plus icon). Computer browser only. Source: https://support.google.com/calendar/answer/37100
- That page says "You can only add a calendar with a link if the other person's calendar is public". It never mentions iCal or .ics and says nothing about refresh timing. Source: https://support.google.com/calendar/answer/37100 (not found: refresh interval; the Google Calendar Community thread "Webcal Calendar is not updated by Google" at https://support.google.com/calendar/thread/131946190/webcal-calendar-is-not-updated-by-google?hl=en-gb loaded without its body, so I did not use it.)
- The same page says subscribing to more than 400 calendars "can" cause performance issues. Source: https://support.google.com/calendar/answer/37100
- So a feed is added per person, in a computer browser; the feed URL must be publicly reachable by Google.
- RFC 5545 format facts I could verify:
  - Content lines "SHOULD NOT be longer than 75 octets, excluding the line break", and long lines are folded by CRLF plus one whitespace character. Source: https://www.rfc-editor.org/rfc/rfc5545 (Section 3.1)
  - Section titles exist for iCalendar Object (3.4), Event Component (3.6.1), METHOD (3.7.2), Descriptive properties (3.8.1), and the `text/calendar` media type (8.1) per the table of contents. Source: https://www.rfc-editor.org/rfc/rfc5545
  - I could not retrieve the body text of 3.4, 3.6.1, 3.8.4.7 (UID) or 3.7.2 with the tools available, so I do not state required properties here. Read them directly at https://www.rfc-editor.org/rfc/rfc5545.txt before building a feed.
- Google's own event resource says `iCalUID` is the "unique identifier as defined in RFC5545" that identifies events across calendaring systems. Source: https://developers.google.com/workspace/calendar/api/v3/reference/events

## 4. Can Adherents subscribe to one Team's calendar on their phone?

- Google side: on Android, you cannot subscribe to a new calendar in the app; you must use a computer browser. After that, the calendar appears in the app and is toggled from the menu. Source: https://support.google.com/calendar/answer/37100?hl=en&co=GENIE.Platform%3DAndroid
- Apple side: on iPhone, Calendar, Calendars, Add Calendar, Add Subscription Calendar, enter the calendar's web address, choose Account iCloud. Phone-only is possible. Same Apple Account across devices syncs it. Apple says to confirm you trust the source. Source: https://support.apple.com/en-us/102301 (refresh behaviour: not found there)
- A Team calendar that Adherents subscribe to from a phone needs one separate URL per Team (a feed per Team) or a separate Google calendar per Team that is shared or public. Per-Team Google calendars are possible: `calendars.insert` creates secondary calendars and ACL rules share them. Sources: https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert and https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert
- Each Team calendar a Visitor or Adherent may see must be public (or shared by email with individuals) in Google terms. Sharing with specific people is covered on the Google help pages linked from https://support.google.com/calendar/answer/41207 (not fetched in detail).

## Gaps to settle before deciding

1. Does `events.list` accept a bare API key on a public calendar? Not stated on the pages read.
2. How often Google refreshes an "Add by URL" calendar: not in Google docs I could read.
3. Required VEVENT properties from RFC 5545 3.6.1: body not retrievable here.
4. How often Apple refreshes a subscription: not on the page read.

## Source index

- https://support.google.com/calendar/answer/41207
- https://support.google.com/calendar/answer/37083
- https://support.google.com/calendar/answer/37648
- https://support.google.com/calendar/answer/37100
- https://developers.google.com/workspace/guides/create-credentials
- https://developers.google.com/workspace/calendar/api/guides/quota
- https://developers.google.com/workspace/calendar/api/guides/sync
- https://developers.google.com/workspace/calendar/api/guides/push
- https://developers.google.com/workspace/calendar/api/v3/reference/events
- https://developers.google.com/workspace/calendar/api/v3/reference/events/list
- https://developers.google.com/workspace/calendar/api/v3/reference/events/insert
- https://developers.google.com/workspace/calendar/api/v3/reference/events/import
- https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert
- https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert
- https://support.apple.com/en-us/102301
- https://www.rfc-editor.org/rfc/rfc5545
