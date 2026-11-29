# Pages

Every page the app has today, for the design pass. Source: `app/routes.ts`. Mockup status is filled in as each page is designed.

- Every page also exists in English under `/en/...`. Those copies are not listed.
- Access follows the spec (part 15). "Adherent" also covers Captains, Session Leads and Admins. A Visitor who opens an Adherent page goes to sign-in.
- Captain and Session Lead have no pages of their own. Each gets one extra page (`/licences` for 7-a-side Captains) or extra buttons on a shared page (Session Leads on a Monday Session).
- Out of scope: files, feeds and the auth API (last section). They have no screen.

## Public (Visitor)

| Route | Purpose |
|---|---|
| `/` | Homepage: the association, its Sections, the association calendar. |
| `/contact` | Contact form to the Bureau. |
| `/sign-in` | Sign in. |

## Adherent

| Route | Purpose |
|---|---|
| `/adherent` | The Adherent Page: Sections for members (rules, insurance, volunteers, statutes). |
| `/me` | Own record: details, Memberships, Team, photo and certificate, Change Requests. Landing page after sign-in. |
| `/adherents` | List of Adherents: first name, first letter of surname, Team, last 4 digits of phone. |
| `/teams` | List of Teams of the current Season. |
| `/teams/:id` | One Team: players, Fixtures. Captains of that Team see more (phones). |
| `/championnat` | Championnat Interne: Fixtures and results. |
| `/opponents/:id` | One FSGT opponent Team and its history. |
| `/tournaments` | Sunday Tournaments: dates, Participations, Wait List. |
| `/open-events` | Open Events (one-off events). |
| `/sessions` | Monday Sessions: list of dates. |
| `/sessions/:id` | One Monday Session: Invitation list. Session Leads also edit the registered list and the Invitation list. |
| `/payments` | Own Payments. |
| `/fields` | Fields (grounds): list. |
| `/fields/:id` | One Field: address, guide, photos. |

## Captain (7-a-side)

| Route | Purpose |
|---|---|
| `/licences` | Licence names and numbers, to fill the paper Match Sheet. |

## Admin

| Route | Purpose |
|---|---|
| `/admin/people` | List of all people; create a person. |
| `/admin/people/:id` | One person: all fields, Memberships, roles, Payments, Admin Notes, documents. |
| `/admin/teams` | List of Teams; create a Team. |
| `/admin/teams/:id` | One Team: players, Captain, Fixtures. |
| `/admin/teams/:teamId/fixtures/new` | Add a Fixture to a 7-a-side Team. |
| `/admin/fixtures/:id` | Edit a Fixture and its score. |
| `/admin/opponents` | FSGT opponent Teams. |
| `/admin/championnat` | Generate and publish the Championnat Interne. |
| `/admin/tournaments` | Sunday Tournaments: create, list. |
| `/admin/tournaments/:id` | One Sunday Tournament: Participations, Wait List, Sunday Teams. |
| `/admin/open-events` | Create and edit Open Events. |
| `/admin/payments` | Payments of all Adherents. |
| `/admin/change-requests` | Change Requests from Adherents; mark done. |
| `/admin/licences` | Licences loaded from FSGT; CSV import. |
| `/admin/licences/new` | Add one Licence by hand. |
| `/admin/licences/:number` | Edit one Licence. |
| `/admin/certificates` | Adherents with a missing Medical Certificate. |
| `/admin/seasons` | Seasons: current, past, create. |
| `/admin/seasons/draft` | Draft Season: pool of people, assign Teams and roles. |
| `/admin/sections/:page` | Edit the Sections of the Public Page (`home`) or the Adherent Page (`adherent`). |
| `/fields/new`, `/fields/:id/edit` | Create and edit a Field. |

Admins also see every Adherent page. `/sessions` shows them the default Invitation count.

## No screen (not for design)

| Route | What it is |
|---|---|
| `/calendar.ics` | Association calendar feed (public). |
| `/calendar/team/:token` | iCal feed of one 7-a-side Team. |
| `/championnat/:token/calendar.ics` | iCal feed of the Championnat Interne. |
| `/files/:id`, `/section-images/*`, `/person-files/:kind/:id` | File downloads. |
| `/sign-out`, `/api/auth/*` | Sign-out and auth API. |

## Shared parts to design once

- Public navbar and footer, language switch. **Chosen by Nico (#125): option C, utility strip.** Mockup: https://claude.ai/artifact/CvXrrQT5C5DJVje1ZrXnz6
  - Thin top strip: Linktree, Facebook, Instagram, then the FR | EN switch. It scrolls away with the page.
  - Main bar, sticky with a light shadow: logo and name on the left; on the right the button "Je veux m'inscrire !" (green) and the secondary button "Espace Adhérent.e.s" to its right. No "Le blog" link and no "Se connecter" button.
  - Phone: strip stays, bar keeps logo and a menu button; the menu holds the two buttons stacked.
  - Footer, centred: logo; Contact, Se connecter, Linktree, Facebook, Instagram; FR | EN; copyright.
- Signed-in navbar and panel sidebar (Adherent links, Admin links).
- Empty, error (403, 404) and sign-in-required states.
