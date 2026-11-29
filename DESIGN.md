# DESIGN.md

Design language of the app (direction "Terrain", chosen in #33). Source of truth for token values: `app/app.css`. Rules and component notes: `docs/design.md`. Page decisions: `docs/pages.md`.

Tiers: primitive (raw value) → semantic (role, switches with the theme) → component (use in one component). Code uses semantic tokens only, never a primitive.

## Themes

- Light: all signed-in pages (Adherent and Admin). Default in `:root`.
- Dark: public pages. The `.public` class overrides the semantic tokens.
- The navbar and the Admin sidebar use the `nav` tokens in both themes.

## Primitives

| Token | Value | Note |
|---|---|---|
| `navy.900` | `#082533` | Navbar, footer, sidebar |
| `navy.800` | `#0B2F41` | Logo navy |
| `navy.700` | `#124259` | |
| `navy.600` | `#1D5470` | |
| `navy.500` | `#2E6B88` | |
| `navy.400` | `#17506B` | |
| `navy.ink` | `#0B2D42` | |
| `mint.500` | `#3BAA74` | Logo green |
| `mint.300` | `#5FD39A` | |
| `mint.700` | `#1F7A52` | |
| `mint.800` | `#17573A` | |
| `mint.200` | `#D4EFE1` | |
| `mint.100` | `#DFF2E8` | |
| `mint.950` | `#04200F` | |
| `gray.50` | `#F4F6F7` | |
| `gray.100` | `#E3E8EB` | |
| `gray.300` | `#C9D3D8` | |
| `gray.600` | `#5B6B75` | |
| `white` | `#FFFFFF` | |
| `ice` | `#EAF4F2` | |
| `fog` | `#8FB0BC` | |
| `sun.100` | `#FFF0C2` | |
| `sun.800` | `#6E4B00` | |
| `olive.800` | `#4A4313` | |
| `sun.300` | `#F2E26B` | |

## Semantic colours

| Token (CSS var) | Light | Dark (`.public`) |
|---|---|---|
| `bg` | `gray.50` | `navy.800` |
| `surface` | `white` | `navy.700` |
| `line` | `gray.100` | `navy.600` |
| `field-line` | `gray.300` | `navy.500` |
| `ink` | `navy.ink` | `ice` |
| `mute` | `gray.600` | `fog` |
| `selected` | `mint.100` | `navy.400` |
| `pill` | `mint.200` | `mint.500` |
| `pill-ink` | `mint.800` | `mint.950` |
| `warn` | `sun.100` | `olive.800` |
| `warn-ink` | `sun.800` | `sun.300` |
| `accent` | `mint.500` | `mint.500` |
| `accent-ink` | `mint.950` | `mint.950` |
| `accent-text` | `mint.700` | `mint.300` |
| `nav` | `navy.900` | `navy.900` |
| `nav-line` | `navy.600` | `navy.600` |
| `nav-ink` | `ice` | `ice` |

## Typography

| Token | Value |
|---|---|
| `head` | Barlow Condensed 900, uppercase; fallback `"Arial Narrow", sans-serif` |
| `body` | Work Sans 400 to 700; fallback `system-ui, sans-serif` |

Sizes: hero title 68px (53px on phone), section title 34px, card title 26px, body 14px, label 11px uppercase with letter spacing. Space under titles: page and section 24px, card 12px, hero 22px.

## Shape

| Token | Value | Use |
|---|---|---|
| `radius.field` | 6px | Buttons, form fields |
| `radius.card` | 8px | Cards |
| `radius.pill` | 999px | Pills |
| `shadow.bar` | `0 2px 6px rgba(8,37,51,.15)` | Sticky navbar only |

## Spacing and layers

| Token (CSS var) | Value |
|---|---|
| `space-1` to `space-7` | 4, 8, 12, 16, 24, 32, 48px |
| `z-bar` | 100 (sticky navbar) |
| `z-drawer` | 200 |
| `z-modal` | 300 |
| `z-toast` | 400 |

`danger` (`#D64545`) is the error colour (red-bar banner, 403, field errors).

No shadows, except `shadow.bar` under the sticky navbar. Cards and fields use a 1px border.

## Component tokens

Each maps to a semantic token.

| Token | → Semantic |
|---|---|
| `button.bg` | `accent` |
| `button.text` | `accent-ink` |
| `button.secondary.border` | `ink` (1.5px) |
| `card.bg` | `surface` |
| `card.border` | `line` |
| `table.header.line` | `ink` |
| `table.row.line` | `line` |
| `table.row.selected` | `selected` |
| `field.border` | `field-line` |
| `field.label` | `mute` |
| `pill.positive` | `pill` / `pill-ink` |
| `pill.warning` | `warn` / `warn-ink` |
| `navbar.bg` | `nav` |
| `navbar.border` | `nav-line` |
| `navbar.text` | `nav-ink` |

## Notes

- `body` and `.page` in `app.css` still hardcode `#f4f6f7` and `#0b2f41`. They do not use `bg`.
- Existing rules in `app.css` still use literal pixel values. Use `space-*` in new rules.

## Visual theme

**Theme statement:** Bold, warm, pitch-side club.

**Character:** A grassroots mixed football association, not a SaaS tool. Condensed uppercase titles, navy and mint from the logo, small football touches (jerseys, captain armband, pitch lines, red card). Signed-in pages are dense and light because they are table heavy; the football touches stay in headers and states, never in data tables.

**References:** the association logo and Instagram feed (navy, mint, team photos). Rejected: the bold "Maillot" direction (too loud) and the old Strikingly look (too generic).

## Page templates

Extracted from the chosen Adherent and Captain designs (#125-#145, #206) and the chosen Admin designs (#146-#163, #248). Start a new page from these.

| Template | Used by | Structure |
|---|---|---|
| Admin list | `/admin/people`, `/admin/teams`, `/admin/payments`, `/admin/change-requests`, `/admin/certificates`, `/admin/licences` | Pitch banner with the title; "Nouveau …" button on the right when the Admin creates records. One tool line (search, filter, archive icon). Table, cards on phone. Creation on its own page with a "‹ Parent" link. |
| Edit under the row | `/admin/tournaments`, `/admin/payments`, `/admin/certificates`, `/admin/sections/:page`, `/admin/open-events` (in the card) | A pencil or upload icon opens the form under the row (under the card on phone). "Enregistrer", "Annuler" on one line; a destructive action is red. |
| Master-detail | `/admin/opponents`, `/admin/shoe-advice` | List card on the left (tool line, selected row green), form card of the selected record on the right. Phone: the form is its own page with "‹ Parent". |
| Admin detail | `/admin/people/:id`, `/admin/teams/:id` | Detail template. "Modifier" turns a card into a form on the spot. Past Seasons folded, one card each. |
| Folding workflow | `/admin/championnat`, `/admin/seasons/draft` | One page, top to bottom in the order the Admin works. Numbered steps fold; the step to do is open, each shows a summary on the right. |
| List | `/teams`, `/fields`, `/adherents`, `/sessions` | Pitch banner with the title only. One tool line. Cards (2 columns desktop, 1 phone) or a table (cards on phone). |
| Next and earlier | `/tournaments`, `/open-events`, `/sessions`, `/payments` | One "next" card on top. Older items folded, one line each, or in tabs (Passées / À venir). Current season open, past seasons folded. |
| Detail | `/me`, `/teams/:id`, `/fields/:id`, `/opponents/:id`, `/sessions/:id` | "‹ Parent" link above. Header card (jersey or photo, name, pills). Two columns on desktop, stacked on phone. Admin-only "Modifier" button on the right of the title. |
| Reading | `/adherent`, `/reglement` | Narrow column. Accordions or tabs, one reading card. Letters and numbers kept so people can cite a rule. |
| Form | `/contact`, `/sign-in` | Header photo band; the form card overlaps its bottom edge. |
| State | 404, 403, empty list, sign-in required | Pitch lines in the background. Football wording. One button for the next action. |

## Components

Source of each: the issue in brackets. "Built" means it exists in `app/`.

| Component | Purpose | Key variants |
|---|---|---|
| Public navbar and strip (#125) | Top strip (Linktree, Facebook, Instagram, FR / EN) and sticky bar | Phone: menu button. Not built. |
| Signed-in navbar and sidebar (#126) | Two spaces, "Mon espace" / "Administration", one grouped sidebar at a time | Phone: drawer. Admin sees the switch. Not built. |
| Button (built) | One action | Primary mint; secondary 1.5px outline; icon-only |
| Pitch banner | Page header with the title only | Green with field lines (`PitchBanner`). Built; used on `/adherents` and `/adherent`. |
| Photo band | Header of Form pages | Header photo; card overlaps its edge |
| Card (built) | Group of content | Plain; next card; folded card |
| Accordion (built as `details`) | Optional sections | Folded by default; shown only when it has content |
| Tabs | Past / upcoming, rule sets | Default tab named per page |
| Table (built) | Dense lists | Desktop table, phone cards; selected row |
| Tool line | Search, filter, view toggle | One line, also on phone; icons for toggles |
| Pill (built) | Status | Positive, warning, `danger` (new) |
| Name chip | Participants | First name and surname initial |
| Jersey | Team colours | Foot à 5: one colour. Foot à 7 and opponents: home and away, 1 to 3 colours. Not built (no field yet). |
| Captain armband | Marks the Captain | Yellow "C" |
| Date badge | Open Events | Day and month |
| Icon button | Copy, Google Maps, drag handle, count | Icon only, accessible name required |
| Copy-link line | iCal feeds | Link and "Copier le lien" on one line |
| Banner | Form errors | Red bar above the form, typed values kept |
| Form field (built) | Input | Label 11px uppercase above; red border and message on error |
| Archive icon | Tool line toggle that shows old records (Anciens, past Seasons, past events, archived Opponents) | Hidden by default. On a record, the same icon left of the name, tooltip "Ancien.ne", "Saison passée", "Archivé" |
| Role icons | Admin people list and detail | Icons left of the name, no text: shield (Admin), yellow "C" (Capitaine), whistle (Référent.e séance), archive (Ancien.ne). Tooltip = role name only |
| "Prochain" highlight | Next item in a dated list | Green bar or green card with a "Prochain" pill. A past item is greyed with a "Passé" pill |
| Status bar | State of a page or a block | Yellow bar (draft, items to handle), green bar (published), red bar (items missing, errors) |
| Link icon | HelloAsso and registration links | Green when set, yellow when missing, grey when optional and empty |
| Gender mark | People in lists | ♀ ♂ (non-binary women ♀, non-binary men ♂) |
| Level pill | Tournament and Draft Season people | Déb., Inter., Conf. as the person typed it; tooltip gives the full word |
| Régularité pill | Draft Season, foot à 5 | Tout le temps (green), Régulièrement (yellow), De temps en temps (grey), "–" when not answered |
| Drag grip | Order and Team assignment | Grip on the left. Teams, "Sans équipe" and the pool are drop zones |
| Three-state control | Fixture status | Prévu / Reporté (yellow) / Annulé (red) |
| Confirm step | Destructive actions | Red button, then a confirmation line; greyed with a reason when the action is not allowed |
| Season select | Admin pages scoped by Season | In the header under the banner |

## Layout

**Grid:** no column grid. Page column `max-width: 1080px`. Card lists use 2 columns, 16px gap. Detail pages use 2 columns.

**Base unit:** 4px. Scale: `space-1` to `space-7` (4 / 8 / 12 / 16 / 24 / 32 / 48). Older rules still use other values.

**Page padding:** 36px 28px (24px 16px on phone). Admin main: 24px.

**Admin shell:** sidebar 200px (dark navy) plus content. One space at a time.

**Density:** compact. Table cells 11px 14px.

## Depth

Flat. No shadows. 1px borders on cards and fields. The only exception is the sticky navbar (`shadow.bar`, #125).

| Layer | z-index |
|---|---|
| Content | 0 |
| Sticky navbar | `z-bar` 100 |
| Drawer | `z-drawer` 200 |
| Modals, toasts | `z-modal` 300, `z-toast` 400 (none designed yet) |

## Responsive

One breakpoint in code: `max-width: 760px`.

| Element | Phone | Desktop |
|---|---|---|
| Sidebar | Drawer behind a menu button, switch on top | Fixed 200px column |
| Table | Cards, Team in small text under the name | Table |
| Detail columns | Stacked, same order | Two columns |
| Card lists | One column | Two columns |
| Tool line | Search, filter, toggle on one line | One line |
| Hero | Title first, full-width button | Title left, photo right |

## Voice and tone

**Voice:** direct, friendly, football-minded. French first, English copy under `/en/`. "Tu" for members.

| Use | Avoid |
|---|---|
| Adhérent.e.s, Joueur.se.s (inclusive points) | Adhérents, Joueurs |
| Terrain | Field in French copy |
| Calendrier foot à 5 | Championnat (menu label only) |
| Séance du lundi, Tournoi du dimanche | Session, Tournament in French copy |
| Hors-jeu, Carton rouge, Cage vide (state pages) | "Error 404", "Forbidden", "No data" |

Buttons are verbs ("Envoyer le lien de connexion"). Counts are an icon and a number, never the word. Sentence case in body; titles are uppercase by CSS.

## Do and don't

**Do**
- Use semantic tokens only. Add a token before using a new colour.
- Start a new page from a template above. Match the closest chosen page.
- Show an optional block only when it has content (accordions, "Mes demandes").
- Keep links muted with underline on hover inside lists and rows.
- Sort every list: by date, alphabetically, or by hand (Admin). Dated lists: newest first, with a "hide later" checkbox when long.
- In Admin, keep old records hidden behind the archive icon, and put the buttons of a form on one line.
- Put the result first when the data rarely changes (Fixture: result, then details).
- Mark the next item green with "Prochain".
- Use icons for toggles, counts and links, with an accessible name.
- Keep letters and numbers that people cite (rules).

**Don't**
- No shadows, no gradients except the hero veil.
- No index, summary cards or "En bref" blocks nobody asked for.
- No hardcoded hex in components (`body` and `.page` do it today).
- No football touches inside data tables.
- Do not show a payment button or a validity mark: the app takes no payment (spec part 3) and shows no Licence validity (spec part 5).
- Do not show phones to people without the right (spec part 3).
- No text for roles, status, toggles or counts in Admin: icons, with the name in the tooltip only.
- No "Nouveau" button when the app creates the record (Tournaments, Payments, Opponents).
- No merge: archive instead. No constant fields (no Field input on a Tournament), no slugs: the Admin pastes the full link.
- No delete while another record uses it; grey the button and say why.

## Agent prompt guide

- Read `app/app.css` for values, this file for rules, `docs/pages.md` for each page's decision.
- Light theme for all signed-in pages. `.public` is the only dark scope.
- Pick the template, then the closest chosen page. Do not invent a new pattern when one fits.
- Nico decides mockups. Show options, then refine one. Do not edit the spec for a new rule: open an issue.
- Every Admin-only control sits inside the shared page (button, drag handle), not on a separate page, unless the page is under `/admin`. Exceptions: `/fields/new` and `/fields/:id/edit` (Mon espace, Admins only).
- Admin: pick one of the Admin templates, then the closest chosen page in `docs/pages.md`. Icons for roles, status, toggles and counts; archive instead of merge or delete; one tool line, also on phone.

## Open gaps

1. Admin pages #146-#163 and #248 are chosen and recorded in `docs/pages.md`. None is built.
2. Spec lags the Admin choices: second Captain on foot à 7 (#227), Opponent archive instead of merge (#231), Tournament form links and no Field input (#233). Level, 4 or 5 Sunday teams and Open Event address have no spec rule yet.
3. `app.css` still has the old hero (centred, full height). The pitch banner is built only on `/adherents` and `/adherent`.
4. The sidebar has no "Mon espace" / "Administration" switch, no Licences or calendar links, no role label (#126).
5. No dark `danger`.
6. Foot à 7 calendar page is designed (`docs/pages.md`, #262, #272) but not built.
7. Team and opponent colours need a data field.

## Admin patterns (chosen)

Chosen by Nico in #146-#163 and #248. Per-page detail: `docs/pages.md`.

- Header: pitch banner with the title only. A Season select or a summary line goes under it. Detail and form pages have a "‹ Parent" link above.
- Lists: one tool line (search, filter, archive icon), also on phone. Table on desktop, cards on phone. Empty state "Cage vide".
- Detail: header card, two columns. "Modifier" turns the card into a form with "Enregistrer" and "Annuler". Admin Notes are append-only; only the author edits or deletes a note.
- Row actions: icon buttons with a tooltip. A destructive action is red and asks for a confirm step.
- Forms: Form field style, errors in a red-bar banner and on the field, typed values kept. Buttons on one line.
- Languages: French required, English optional behind a "Français" / "English" tab (spec part 14).
- Drag and drop: Team assignment (#154, #161), order of Fields and Sections (#143, #162).
- Phone: lists become cards, master-detail becomes a list then a full page, icons replace button text.
