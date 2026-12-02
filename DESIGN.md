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
| `nav-strip` | `#061C28` | `#061C28` |
| `nav-mute` | `fog` | `fog` |
| `nav-active` | `mint.300` | `mint.300` |
| `bg-public` | `navy.800` | `navy.800` |
| `danger` | `#D64545` | `#D64545` |
| `danger-soft` | `#F6D6D6` | not set |
| `danger-ink` | `#8A2222` | not set |
| `pill-neutral` | `gray.100` | not set |
| `pill-neutral-ink` | `navy.ink` | not set |
| `warn-line` | `#E0B000` | not set |
| `warn-soft` | `#FFF9E5` | not set |
| `captain` | `#F2C94C` | not set |
| `captain-ink` | `#3A2A00` | not set |
| `gender-f` | `#B0306A` | not set |
| `gender-m` | `#2F6DB5` | not set |
| `placeholder` | `#8A979F` | not set |

Team and jersey colours are data, not tokens.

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

`danger` is the error colour (403 card, field errors, delete buttons). `danger-soft` with `danger-ink` is the fill of the danger pill, the red status bar and the error banner.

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
| `pill.danger` | `danger-soft` / `danger-ink` |
| `pill.neutral` | `pill-neutral` / `pill-neutral-ink` |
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
| Folding workflow | `/admin/calendrier-foot-5`, `/admin/seasons/draft` | One page, top to bottom in the order the Admin works. Numbered steps fold; the step to do is open, each shows a summary on the right. |
| List | `/teams`, `/fields`, `/adherents`, `/admin/lundi` | Pitch banner with the title only. One tool line. Cards (2 columns desktop, 1 phone) or a table (cards on phone). |
| Next and earlier | `/tournaments`, `/open-events`, `/admin/lundi`, `/payments` | One "next" card on top. Older items folded, one line each, or in tabs (Passées / À venir). Current season open, past seasons folded. |
| Detail | `/me`, `/teams/:id`, `/fields/:id`, `/opponents/:id`, `/admin/lundi/:id` | "‹ Parent" link above (not on `/me`). A person or a Team has a header card (jersey or photo, name, pills); a Field, a Session and an Opponent have the pitch banner. Two columns on desktop, stacked on phone. Admin-only "Modifier" button on the right of the title. |
| Reading | `/adherent`, `/reglement` | Narrow column. Accordions or tabs, one reading card. Letters and numbers kept so people can cite a rule. |
| Form | `/contact`, `/sign-in` | Header photo band; the form card overlaps its bottom edge. |
| State | 404, 403, empty list, sign-in required | Pitch lines in the background. Football wording. One button for the next action; the 403 has two. |

## Components

Extracted from the 40 chosen mockups in the last pass before the page build (#263). Nico settled the values on 2026-11-29. "Built" means it exists in `app/`. The mockups are drawn at a smaller scale: keep the sizes of this file, not theirs.

### Page frame

| Component | Build it as | Used by |
|---|---|---|
| Top strip | Thin bar above the navbar on `nav-strip`: Linktree, Facebook, Instagram as text links, then FR \| EN. 12px, `nav-mute` (`mute` is too dark on navy: 3.15:1). Scrolls away. Built. | Every page |
| Navbar, sidebar, drawer (built in part) | Sticky bar, "Mon espace" / "Administration" switch, grouped sidebar 200px, drawer on phone. The menu button sits in the navbar on phone; the drawer ends with the name, the role and "Se déconnecter". Missing: the initials circle next to the name, a 38px burger icon button. | Signed-in pages |
| Footer | Centred: logo 56px; Contact, Se connecter, Linktree, Facebook, Instagram; FR \| EN; copyright. Not built. | Public pages |
| Pitch banner (built, no slot) | Flat `accent-text` green with field lines, the title only. A slot on the right holds 1 or 2 buttons (icon only on phone). On a create or edit page the title is the form title ("Nouveau match"); the card has no title. Exception: `/opponents/:id` adds the jerseys and a short line. | Every signed-in page |
| Photo band (built) | Header photo; the form card overlaps its edge. | `/contact`, `/sign-in` |
| Back link | "‹ Parent", `accent-text`, weight 600, above the banner or the header card, also on phone. | Detail and form pages |
| State frame | Pitch lines behind; tag pill ("Hors-jeu"), big code (`head`, 112px, 84px on phone), red card in `danger`, empty goal, notice line on `warn`. | 404, 403, empty list, sign-in required |

### Containers

| Component | Build it as | Used by |
|---|---|---|
| Card (built) | `surface`, 1px `line`, 8px corners, `space-4` padding. | All |
| Header card | Card with jersey or photo, name, pills, "Modifier" on the right. Team pages add a 5px top bar in the home colours, as solid stripes. | `/me`, `/teams/:id`, `/admin/people/:id`, `/admin/teams/:id` |
| "Prochain" card | `accent` border, header on `selected`, "Prochain" pill. No left bar, no inset shadow. In a table: row on `selected` and the pill. A past item is greyed with a "Passé" pill. Slots: date badge, state pill, note, links. | `/tournaments`, `/open-events`, `/admin/lundi`, `/calendrier-foot-7`, `/admin/tournaments`, `/admin/open-events` |
| Accordion (built as plain `details`) | Title on the left; state or count right-aligned ("3 photos"); then an arrow that turns when open. Folded by default; shown only when it has content. A numbered step adds its number in a green pill before the title. | Sections, past Seasons, Field guide and photos, ranking, Draft Season steps |
| Tabs | Text tabs on a 1px `line`; active tab in `ink` with a 3px `accent` underline; optional neutral chip (count, "facultatif"). One component for page tabs and "Français" / "English". | `/admin/lundi`, `/reglement`, Admin Tournament, Sections, Field form, Shoe advice |
| Status bar | Full-width bar, 8px corners, 13px bold, buttons on its right. Yellow on `warn` (draft, items to handle), green on `pill` (published, done), red on `danger-soft` (missing, failed). | `/admin/calendrier-foot-5`, `/admin/payments`, `/admin/licences`, Draft Season, `/calendrier-foot-7` |
| Rows-to-handle block | Under a yellow status bar: a block on `warn` with a `warn-line` border, one line per item with a person select (suggestion first) and one button per line ("Associer"). | `/admin/payments`, `/admin/licences`, `/calendrier-foot-7` |
| Edit under the row | A card under the table row (under the card on phone) with an `ink` border and a close cross, the fields, then the buttons on one line. | Admin Tournaments, Open Events, Payments, Certificates, Seasons, Sections |
| Master-detail | List card on the left (380px), form card on the right; selected row on `selected`. Phone: the list, then the form as a page with a back link. | `/admin/opponents`, `/admin/shoe-advice` |
| Pool block | People still to place: `warn-soft` background, 1px `warn-line` border, 8px corners; title with count, search on the right. | Draft Season |
| Team card with drop zone | Card with a 4px top bar in the Team colour, name and size, tally on the right, person rows, dashed drop zone. | Admin Tournament "Équipes", Draft Season |

### Lists and data

| Component | Build it as | Used by |
|---|---|---|
| Table (built) | Header 11px uppercase with a 2px `ink` line, cells 9px 8px, 1px `line` rows, selected row on `selected`. Cards on phone. | List pages |
| Tool line | Search (grows), 0 to 2 selects, 0 or 1 toggle icon. One line, also on phone. | List pages |
| View toggle | Two icons in one outlined box; the active one filled with `ink`. | `/adherents` |
| Definition rows | Label (11px uppercase, `mute`) on the left, value in bold, 1px `line` under each. | `/me`, `/admin/people/:id`, `/admin/opponents` |
| Fixture row | Time with the Field under it (muted link, underline on hover); Team names 15px, weight 600, a 16px jersey each; home Team right-aligned, away Team left-aligned. Centre: "vs" on foot à 5, the score pill on foot à 7. Own Team underlined. Time written "20h30". Phone: time and Field on one centred line. | `/calendrier-foot-5`, `/admin/calendrier-foot-5`, `/calendrier-foot-7` |
| Pill (built) | 11px, weight 700, fully rounded. Positive (`pill`): score "3 – 2", "Joué", "Payé". Warning (`warn`): "À venir", "Reporté", "Invité". Danger (`danger-soft` / `danger-ink`): "Annulé", "Forfait". Neutral (`pill-neutral`): format "Foot à 5" / "Foot à 7", Section type, "Non-adhérent.e", "Faite le …", "Expiré le …". | All |
| Name chip | Neutral pill, 12px, "Amélie R."; the gender mark in front when the page shows gender. | `/tournaments`, `/admin/lundi/:id` |
| Count | Icon and number, 12px `mute`, never the word. Ball = players, people = participants, calendar = matches, link = links. | All |
| Date badge | Navy square, 52px wide: day in `head` 26px, month in 10px lower case. | `/open-events` |
| Record row | Four small cards: a number in `head` 30px and a label. | `/opponents/:id` |
| Rule rows | Group title with its letter in an `accent` circle; rule number in `head` 26px, plain text, not a link; one highlighted row on `selected`. | `/reglement` |

### Marks

| Component | Build it as | Used by |
|---|---|---|
| Jersey | One drawing: body in colour 1, sleeves in colour 2, chest band in colour 3. Sizes 16, 24 and 40px. The away jersey is smaller and overlaps the home one. Neutral grey when no colour is set. Allowed next to a Team name in a table. Built: `app/components/Jersey.tsx` (`Jersey`, `Jerseys`, `kitBar`). | Team, calendar and Opponent pages |
| Captain "C" | 16px square, 3px corners, `captain` / `captain-ink`. Left of the name in people lists, right of the name in a Team's player list. Not set (edit mode): dashed outline. | Teams, people, Draft Season |
| Role icons | Left of the name, 18px, no text, in this order: shield (Admin), "C" (Capitaine), archive (Ancien.ne). Tooltip = role name only. No icon for Référent.e séance. | `/admin/people`, `/admin/people/:id` |
| Archive icon | Tool line toggle that shows old records, hidden by default. On a record, the same icon left of the name, tooltip "Ancien.ne", "Saison passée", "Archivé". | Admin lists, `/opponents/:id` |
| Gender mark | Coloured sign, no background: ♀ `gender-f`, ♂ `gender-m` (non-binary women ♀, non-binary men ♂). | `/admin/lundi/:id`, Admin Tournament, Draft Season |
| Level pill | "Déb." neutral, "Inter." warning, "Conf." positive; tooltip gives the full word. | Admin Tournament |
| Player Level pill | The Player Level, a number from 1 to 5, neutral; nothing when not answered. The tooltip gives the number, with its meaning for 1 and 5. A Team card shows the average with one decimal ("moy. 3,2"). | Draft Season |
| Régularité pill | Foot à 5 only. The HelloAsso answer, short, 5 pills: "Tjs" (Tout le temps) positive, "Svt" (Régulièrement) positive, "1/2" (Une fois sur deux) warning, "Parf" (De temps en temps) warning, "Rare" (Rarement) neutral, "–" when not answered. The full HelloAsso text where the space is wide (a Team card from 400px, the pool table on desktop) and in the tooltip. | Draft Season |
| Link icon | 18px, `pill-ink` when set, `warn-ink` when missing, `mute` when optional and empty; tooltip says which. | Admin Tournaments, Open Events, Seasons |
| Initials circle | Round, initials. In the Team colour on a Team page, with a text colour that stays readable; navy with mint text elsewhere. | Navbar, `/me`, Team pages |
| Icon size | Sizes are set on the `svg` by one class, never a literal `width`. Count: 22px, the number stays 12px and is centred on the icon (`align-items: center`, `line-height: 1`). Mark (role, archive, link status): 18px, left of or beside a name. Glyph in an icon button: 18px, in the 32px box. Jersey: 16px in a fixture line, 24px (away jersey), 40px in a list or card, 64px on a Team page and in the colour editor; the away jersey of a Foot à 7 Team is the next size down. Gender mark: text ♀ or ♂, 1.4em of the line it sits in, bold, in `gender-f` or `gender-m`. Section icons (112px) are illustrations, not UI icons. | Every icon |
| Tooltip | `nav` box, `nav-ink` text, 11px, 6px corners. One component; no native `title`. | Every icon |

### Controls

| Component | Build it as | Used by |
|---|---|---|
| Button (built) | Primary `accent`; secondary 1.5px `ink` outline; danger 1.5px `danger` outline and text. A small size for rows. A text button becomes icon only on phone. | All |
| Icon button | The control for any action shown as an icon only: open a page, edit, add, upload, copy, remove, toggle. 32px square, 1px `field-line`, 6px corners, class `icon-button secondary tip`. On: `selected` with an `accent` border. Danger: `danger`. Always an accessible name and the tooltip component (`data-tip`), never a native `title`. It is a `<button>` for an action and a link (`<Link>` or `<a>`) when it only goes to a page; both look the same. Copy and Google Maps icons are icon buttons. Not icon buttons: role, status, count, archive-mark and link-status icons, which are not clickable. | All |
| Form field (built) | Label 11px uppercase above; `danger` border and a 12px message on error. | All forms |
| Banner | Form errors, above the form, typed values kept: `danger-soft` with `danger-ink` text and a 4px `danger` left bar. | All forms |
| Segmented control | Outlined box of 2 or 3 choices, the chosen one filled with `ink`. Fixture status: "Prévu", "Reporté" on `warn`, "Annulé" on `danger`. Also Format, "Domicile" / "Extérieur", 4 or 5 teams, the space switch (built). | Admin forms |
| Toggle chip | Outlined chip, on `selected` with a tick when chosen. One choice (Type de terrain) or several (Formats). | Field form |
| Switch | 30px by 18px, `field-line` off, `accent` on. | Admin person, `/calendrier-foot-7` |
| Colour row | 1 to 3 squares of 26px and a "+" tile; a click opens the browser colour picker. Foot à 5: one square, label "Couleur". Foot à 7 and Opponents: "Maillot domicile" and "Maillot extérieur". | Admin Teams, Admin Opponents |
| Copy-link line | The link in a field that cuts long text, and "Copier le lien" on the same line. | Team calendar, Championnat, Seasons |
| Drag grip | Six dots, 14px, `placeholder`, on the left, with an accessible name. Dragged row: dashed `accent` border. Drop zone: dashed `placeholder` box. | Fields, Sections, links, Team assignment |
| Confirm step | One line that replaces the buttons: the sentence, a filled `danger` button ("Oui, supprimer") and "Annuler". For a confirm that deletes nothing (Publier, send invitations): the same line on `warn` with the primary button. A delete that is not allowed is greyed with the reason under it. | Every delete, cancel, publish |
| Season select | A select under the banner, on the left; the page puts a count or a checkbox on the right. | Admin Championnat, Tournaments, Payments |

## Layout

**Grid:** no column grid. Page column `max-width: 1080px`. Card lists use 2 columns, 16px gap. Detail pages use 2 columns.

**Base unit:** 4px. Scale: `space-1` to `space-7` (4 / 8 / 12 / 16 / 24 / 32 / 48). Older rules still use other values.

**Page padding:** 36px 28px (24px 16px on phone). Admin main: 24px.

**Admin shell:** sidebar 200px (dark navy) plus content. One space at a time.

**Density:** compact. Table cells 9px 8px.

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
| Hors-jeu, Carton rouge (state pages) | "Error 404", "Forbidden", "No data" |

Buttons are verbs ("Envoyer le lien de connexion"). Counts are an icon and a number, never the word. Sentence case in body; titles are uppercase by CSS.

## Do and don't

**Do**
- Use semantic tokens only. Add a token before using a new colour.
- Start a new page from a template above. Match the closest chosen page.
- Show an optional block only when it has content (accordions, "Mes demandes").
- Keep links muted with underline on hover inside lists and rows.
- Sort every list: by date, alphabetically, or by hand (Admin). Past lists: newest first. Upcoming lists: nearest first, with a "hide later" checkbox when long.
- In Admin, keep old records hidden behind the archive icon, and put the buttons of a form on one line.
- Put the result first when the data rarely changes (Fixture: result, then details).
- Mark the next item green with "Prochain".
- An icon that can be clicked (open a page, edit, add, copy, remove, toggle) is an icon button, whatever it does. An icon that cannot be clicked (role, status, count) is not.
- Use icons for toggles, counts and links, with an accessible name. A toggle that is a link takes `aria-current="true"` when on (`aria-pressed` is for buttons only).
- Write the page title with `Heading` (or `PitchBanner`, `StateFrame`): it also sets the browser tab title. First link of every page: "Aller au contenu".
- Keep letters and numbers that people cite (rules).

**Don't**
- No shadows, no gradients except the hero veil.
- No index, summary cards or "En bref" blocks nobody asked for.
- No hardcoded hex in components (`body` and `.page` do it today).
- No football touches inside data tables, except a jersey next to a Team name.
- Do not show a payment button, a payment status or a validity mark: the app takes no payment (spec part 3) and shows no Licence validity (spec part 5). Amounts are shown.
- Do not show phones to people without the right (spec part 3).
- No text for roles, status, toggles or counts in Admin: icons, with the name in the tooltip only.
- No "Nouveau" button when the app creates the record (Tournaments, Payments, Opponents).
- No merge: archive instead. No constant fields (no Field input on a Tournament), no slugs: the Admin pastes the full link.
- No delete while another record uses it; grey the button and say why. Exception: a shoe advice is deleted after a confirm step that lists its Fields.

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
3. The pitch banner is built only on `/adherents` and `/adherent`, with no button slot. `/reglement` is built without its banner and tab style.
4. The shell has no top strip, footer, "Se déconnecter" link or public phone menu. The four state pages are not built.
5. The tokens added in the last pass have no dark (`.public`) value. The error banner on `/contact` and `/sign-in` needs one.
6. Foot à 7 calendar page: built (#387). Its team filter lists our Teams only, not the others.
7. Team and opponent colours need a data field.

## Admin patterns (chosen)

Chosen by Nico in #146-#163 and #248. Per-page detail: `docs/pages.md`.

- Header: pitch banner with the title only. A Season select or a summary line goes under it. Detail and form pages have a "‹ Parent" link above.
- Lists: one tool line (search, filter, archive icon), also on phone. Table on desktop, cards on phone. Empty state: empty goal and one sentence, no title. Admin lists show the full name, surname in capitals ("BERNARD Inès").
- Detail: header card, two columns. "Modifier" turns the card into a form with "Enregistrer" and "Annuler". Admin Notes are append-only; only the author edits or deletes a note.
- Row actions: icon buttons with a tooltip. A destructive action is red and asks for a confirm step.
- Forms: Form field style, errors in a red-bar banner and on the field, typed values kept. Buttons on one line. Order (Nico, 2026-11-30): a destructive action on the left; "Annuler", then the save button, on the right, so the save button is bottom right. Use the `.form-actions` class: write the save button first in the JSX (Enter then saves); the CSS shows the row from right to left. Confirm steps and one-line forms inside a row keep their order.
- Languages: French required, English optional behind a "Français" / "English" tab (spec part 14).
- Drag and drop: Team assignment (#154, #161), order of Fields and Sections (#143, #162).
- Phone: lists become cards, master-detail becomes a list then a full page, icons replace button text.
