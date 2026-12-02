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

- `/` **Chosen by Nico (#128), section by section.** Mockup: https://claude.ai/artifact/HwmJXSRekLmGPFu5181uox
  - The page is the Sections of the Public Page with the real Strikingly texts, in this order, centred unless noted. Navbar, strip and footer from #125.
  - Hero (option A): full-screen photo under a navy veil (viewport height minus the navbar), the title wide enough for two lines on desktop, one line of text, button "Je veux m'inscrire !".
  - Video (A): title, one line, the video as a 16:9 frame with a play button.
  - "Un esprit bienveillant pour progresser" (C): a band with the title and intro on the left; the four principles on the right as rows, an icon, title and full text each (the rules list included).
  - Sports (A): three cards side by side (foot à 5, foot à 7, tournois du dimanche) with the full text, labels in bold.
  - "Inscris-toi pour la saison" (A): full-width green band with the text and the button "Je m'inscris !".
  - "Bénéficier d'un tarif réduit" (E): title, the e-mail address and the intro on the left; a table on the right with the four cases and the proof each needs.
  - "D'autres évènements durant l'année" (F): one row per event, the photo and the text side by side, the photo alternating left and right. Each event has a photo.
  - Presse (B, logo on the left): two columns of cards, the outlet's logo on the left, the quote and the outlet name on the right.
  - "Des précisions ?": centred title, accordion of the four questions, the first open.
  - "Une question ?" (A): contact form card, centred. Below it the iCal subscribe link ("S'abonner au calendrier de l'association"). The page does not show the calendar.
  - Phone: every Section is one column; the hero keeps the full screen height.

- `/contact` **Chosen by Nico (#129): option C, photo band.** Mockup: https://claude.ai/artifact/Gu3T7nu8zYHcZmED7WTe4Y
  - Header photo band with the title "Contact"; the form card overlaps its bottom edge. Navbar, strip and footer from #125.
  - Card, top right: round Instagram and Facebook icons that open the association's accounts, with "Ou sur" before them on desktop (icons only on phone).
  - Form: Nom, Adresse e-mail, Message (counter, 5000 max), Turnstile, button "Envoyer", note that the message goes to the Bureau by email and is not kept.
  - The page shows the form itself. States: sent ("Message envoyé", button back to the homepage), invalid and anti-spam failed (red-bar banner above the form, typed values kept), unavailable (banner and back button, no form).

- `/sign-in` **Chosen by Nico (#130): option A, photo band.** Mockup: https://claude.ai/artifact/VVUXpAowqhCxCgDu4DoKwj
  - Same layout as `/contact`: header photo band with the title "Connexion"; the form card overlaps its bottom edge. Navbar, strip and footer from #125.
  - Card: one line "Entre ton adresse e-mail. Tu reçois un lien pour te connecter, sans mot de passe.", field "Adresse e-mail", button "Envoyer le lien de connexion", note "Le lien est valable 15 minutes et ne sert qu'une fois." No Turnstile, and no text reserving the page to Adherents (any email can sign in).
  - States: sent (the card becomes a tick, "Lien envoyé", "Si l'adresse est correcte, un lien de connexion vient d'être envoyé. Il est valable 15 minutes.", button "Utiliser une autre adresse"); invalid email (red border and message "Cette adresse e-mail n'est pas valide."); expired or used link (red-bar banner "Ce lien est expiré ou a déjà été utilisé. Demande-en un nouveau." above the form).
  - Texts use "tu", as in the sign-in-required state (#127).

## Adherent

| Route | Purpose |
|---|---|
| `/adherent` | The Adherent Page: Sections for members (rules, insurance, volunteers, statutes). |
| `/me` | Own record: details, Memberships, Team, photo and certificate, Change Requests. Landing page after sign-in. |
| `/adherents` | List of Adherents: first name, first letter of surname, Team, last 4 digits of phone. |
| `/teams` | List of Teams of the current Season. |
| `/teams/:id` | One Team: players, Fixtures. Captains of that Team see more (phones). |
| `/calendrier-foot-5` | Championnat Interne: Fixtures and results. |
| `/calendrier-foot-7` | Foot à 7 calendar: the published FSGT Fixtures of a Tournament, by Journée, and the ranking (#272). Read-only, for Admins too. |
| `/opponents/:id` | One FSGT opponent Team and its history. |
| `/tournaments` | Sunday Tournaments: dates, Participations, Wait List. |
| `/open-events` | Open Events (one-off events). |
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
| `/admin/teams` | List of Teams on the left, the selected Team (`/admin/teams/:id`: players, Captain, Fixtures) on the right; create a Team. Phone: the list, then the Team on its own page. |
| `/admin/teams/:teamId/fixtures/new` | Add a Fixture to a 7-a-side Team. |
| `/admin/fixtures/:id` | Edit a Fixture and its score. |
| `/admin/opponents` | FSGT opponent Teams. |
| `/admin/calendrier-foot-7` | Same page with the Admin tools: create and edit Tournaments, publish, update from the FSGT website, link names (#262). |
| `/admin/lundi` | Monday Sessions: list of dates. Admins and Session Leads (Nico 2026-12-02); Session Leads see the link in their sidebar. |
| `/admin/lundi/:id` | One Monday Session: registered list, Invitation list, note. |
| `/admin/calendrier-foot-5` | Generate and publish the Championnat Interne. |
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
| `/admin/site/:page` | Edit the Sections of the Public Page (`home`) or the Adherent Page (`adherent`). |
| `/fields/new`, `/fields/:id/edit` | Create and edit a Field. |
| `/admin/shoe-advice`, `/admin/shoe-advice/new`, `/admin/shoe-advice/:id` | List, create and edit shoe advice records (#248). |
| `/admin/vault` | Vault: list of Shared Logins; add, edit, Show, Copy, restore a version and delete on the same page; "Deleted" section (#104). Built after version 1. |

Every `/admin/*` page is Admin only, except `/admin/lundi` (Session Leads too). `/admin/lundi` shows the default Invitation count.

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
  - Main bar, sticky with a light shadow: logo and name on the left; on the right the button "Je veux m'inscrire !" (green) and the secondary button "Espace Adhérent.e.s" to its right. No "Le blog" link and no "Se connecter" button. A signed-in person sees the green button "Aller à mon espace" in place of "Espace Adhérent.e.s". The "Se déconnecter" icon button is the last item on the right. On phone the bar shows the logo without the name, the initials circle in place of the user's name, and "Aller à mon espace" as an icon button.
  - Phone: strip stays, bar keeps logo and a menu button; the menu holds the two buttons stacked.
  - Footer, centred: logo; Contact, Se connecter, Linktree, Facebook, Instagram; FR | EN; copyright.
- Signed-in navbar and panel sidebar (Adherent links, Admin links). **Chosen by Nico (#126): option C, two spaces.** Mockup: https://claude.ai/artifact/CVJJnLnDF6dmkKcb57qFWD
  - Navbar: the sticky main bar from #125, in dark navy. No top strip in the signed-in spaces (Nico, 2026-12-01): the FR | EN switch sits on the left, under the site name. The bar has the logo and name on the left, the user's name and the "Se déconnecter" icon button (tooltip, no text) on the right. No public buttons.
  - Admins get a "Mon espace" / "Administration" switch in the bar. Other people see no switch. The sidebar shows one space at a time. On phone it is a drawer behind a menu button, with the switch on top.
  - Mon espace, in this order: Moi (Ma fiche, Mes paiements, and Licences for 7-a-side Captains); Le club (the calendars, Adhérent.e.s, Équipes, Séances du lundi, Tournois du dimanche, Événements ouverts, Terrains, Espace adhérent); no "Aussi" group (Nico, 2026-12-02).
  - Calendar links: each Adherent sees only the calendars they have access to. "Calendrier foot à 5" (the Championnat Interne) if they play 5-a-side, "Calendrier foot à 7" (the FSGT Fixtures) if they play 7-a-side, both if they play both, none if they play neither ("adhérent libre"). Admins see both. The navbar shows the person's name and, under it, "Capitaine 5 · <team name>" and/or "Capitaine 7 · <team name>" for Captains, "Adhérent libre" for someone who plays neither format, "Admin" for Admins, and nothing for other players. The foot à 7 calendar has its page, `/calendrier-foot-7` (#262).
  - Administration, in this order: Membres (Personnes, Paiements, Licences, Questionnaires de santé, Demandes de modification); Événements (Tournois du dimanche, Séances du lundi, Événements ouverts); Saison (Équipes, Calendrier foot à 5, Calendrier foot à 7, Adversaires, Terrains, Chaussures); Site, configuration only (Sections du site, HelloAsso, Coffre). Regrouped by Nico, 2026-12-02. Séances du lundi, Calendrier foot à 7 and Terrains link the pages shared with Adherents; Admins edit on them. There is no separate Admin page for these three.
- Form buttons, every form (Nico, 2026-11-30): a destructive action on the left; "Annuler", then the save button, on the right. Where an entry below lists "Enregistrer", "Annuler", it gives the buttons, not their order.
- Shared components, their values and tokens: `DESIGN.md` ("Components"). Where a mockup differs from this file or from `DESIGN.md`, the text wins.
- Empty, error (403, 404) and sign-in-required states. **Chosen by Nico (#127): option B, pitch.** Mockup: https://claude.ai/artifact/26AxJTq622xQ7DSSaRnrcX
  - Pitch lines in the background, same navbar, strip and sidebar as #125 and #126.
  - 404: tag "Hors-jeu", big code, "Page introuvable", button back to the homepage.
  - 403: red card, big code, "Carton rouge", "Cette page est réservée aux admins", buttons "Retour à Ma fiche" and "Contacter le bureau". Needs a new `danger` colour, `#D64545`.
  - Empty list: table header kept, an empty goal, one sentence as main text and a button for the first action.
  - Sign-in required: tag "Entrée adhérents", notice "Connecte-toi pour voir cette page.", email field, button "Envoyer le lien de connexion".

## Page designs

- `/adherent` Adherent Page (#131). **Chosen by Nico: option C, accordion.** Mockup: https://claude.ai/artifact/TEWQfkifRpQepWK5mrKe1g
  - One narrow column: title, one intro line, then one accordion per Section: Assurance, Référents, Statuts. Each opens and closes. Admins see "Modifier les sections" next to the title.
  - The Règlement is not on this page. It gets its own page and its own link, so it can be shared. The Adherent Page links to it. Design: see `/reglement` below.

- `/me` Own record (#132). **Chosen by Nico: option A, revised.** Mockup: https://claude.ai/artifact/WCwbn68tEk988EDJN5j9AQ
  - Top: photo, name and team on the left; the button "Demander une modification" on the right, level with the name.
  - Two columns: "Informations" on the left, "Adhésion et équipe" on the right.
  - Below, full width: "Documents", one line per document (photo, certificat médical, licence). Each line has its status pill far right. The licence shows its number only.
  - "Mes demandes de modification" shows only when the person has sent a request.
  - "Adhésion et équipe" shows the amount of the Membership Fee ("60 €"), with no payment status (Nico, 2026-11-29).

- `/adherents` List of Adherents (#133). **Chosen by Nico: table, with a "by team" view.** Mockup: https://claude.ai/artifact/QGN9JhMKBQTg4zBnPW2aYS
  - Default view: a table with first name, first letter of surname, team, phone (last 4 digits). On phone, one card per person.
  - One line of tools: search, an "Équipe" filter, and two icons (list, group of people). The group icon switches to one card per team with its players. The list icon goes back. On phone the tools stay on one line.
  - Captains see the full phone number of their own team and of the other 5-a-side Captains.

- `/teams` Teams list (#134). **Chosen by Nico: option A, cards by format.** Mockup: https://claude.ai/artifact/ED1LBtb1T8gyuC9nm9YucE
  - Cards under "Foot à 5" then "Foot à 7". Each card: team name, captain (yellow "C" armband), player count (ball icon). No slot.
  - Every Team has colours. A foot à 5 Team has one colour. A foot à 7 Team has a home and an away kit, each with one to three colours. The card shows a jersey (home, plus a smaller away jersey for foot à 7) and a top bar in the home colours.
  - Header: a green pitch banner with field lines. Same football touches as the 403 and 404 pages.

- `/teams/:id` One Team (#135). **Chosen by Nico: option A, two columns.** Mockup: https://claude.ai/artifact/EcaTuXxTRmUVTvbSzpjxaQ
  - Header card: jersey (home, plus away for foot à 7), name, format pill, season, player count, top bar in the home colours. A link "‹ Équipes" above.
  - Two columns: "Joueur.se.s" on the left (initials in the Team colour, name, yellow "C" armband for the Captain, phone), "Matchs" on the right (date, time, opponent, Field, score or "À venir"). One column on phone.
  - Phones show only to Captains of that Team and Admins (spec part 3). Players without that right see names only.
  - Below, "Calendrier de l'équipe" (7-a-side Captain and Admins only): the iCal link and the button "Copier le lien" on the same line.

- `/calendrier-foot-5` Championnat Interne, menu name "Calendrier foot à 5" (#136). **Chosen by Nico: option A, one card per Wednesday.** Mockup: https://claude.ai/artifact/XgArmQ39drL256B9ay5BTs
  - One card per Wednesday, in date order. Each card lists the Fixtures, then a "Repos" line with the resting Teams (Team jersey and name). A cancelled Wednesday shows its reason instead. The card grows if a Wednesday has more slots or other Fields.
  - Fixtures follow each other by Field, then by hour: all games at one Field are together, in time order (for example "Gymnase X" 20h and 21h, then "Stadium Y" 20h15). The Field name is a link to its Field page. It keeps the muted text colour and shows the underline only on hover.
  - Each Fixture row: time and Field on the left; the two Teams balanced on each side of "vs" (first Team right-aligned, second left-aligned). The viewer's own Team is underlined. Team names are larger on the Fixture rows than on the "Repos" line.
  - On phone, each Fixture has its time and Field on one centred line, and the two Teams below it, balanced around "vs".
  - The page shows Fixtures, not results: the app keeps no score here (spec part 7). The iCal link and "Copier le lien" are on one line.
  - Header: green pitch banner, as on the Teams list.

- `/calendrier-foot-7` Foot à 7 calendar, menu name "Calendrier foot à 7" (#262, #272). **Chosen by Nico: option A, one card per Journée.** Mockup: https://claude.ai/artifact/H9AERTcqDRXZVxWmMQppMe
  - Header: pitch banner with the title only. One tool line: Tournament select, team filter ("Toutes les équipes", our 7-a-side Teams, then the others), "Mis à jour le" with a clock icon, right. On phone the select, the filter and the date are on three lines.
  - One card per Journée, in date order, header "Journée n" and its usual date. The next Journée is green with a "Prochaine" pill; past ones have a grey title. The page opens on the next Journée. A "Repos" line lists the resting Teams (ours in bold).
  - Each game: time with the Field under it (muted link, underline on hover); phone: time and Field on one centred line. Home Team right-aligned, away Team left-aligned, the score between as a green pill, "À venir" yellow, "Forfait" red with a note naming the forfeiting Team. The viewer's own Team is underlined. A game played on another day than its Journée shows its own date in a yellow pill before the time.
  - A jersey shows next to every Team whose colours are known, ours or an Opponent's. The app has no colour field for Opponents yet (DESIGN.md gap 7).
  - #262 shows only the games of our Teams. #272 adds the games between other clubs: in grey, without the green score pill, in the same cards.
  - Ranking (#272): a foldable "Classement" card under the tool line, above the Journées, open by default (Nico). The ranking is the FSGT table, read at each update, not computed by the app. Folded, it shows "Classement", our best rank pill and the summary "Team · points · matches played"; a chevron on the right folds and unfolds it. Table: rank, Team with jersey, J, V, N, D, BP, BC, Diff, Pts; our Teams light green, the viewer's underlined. On phone only J, Diff and Pts remain.
  - Admins get a second tool line: "Mettre à jour" button (icon on phone), pencil (edit the Tournament), plus (add a Tournament), "Publié" switch. An unpublished Tournament shows the yellow bar "Brouillon : visible des Admins seulement". At the bottom a folded card "Correspondances FSGT" holds the relation table (FSGT name, type pill Équipe / Adversaire / Terrain, record, pencil).
  - Update states: "Noms à relier" (unknown names only, a select each, "Importer" and "Annuler"); for a past season, "Quelles équipes sont les nôtres ?" with a checkbox per name; a green bar "Calendrier mis à jour."; a red bar when the fetch fails, with the old data and date kept; empty Tournament: "Pas encore de calendrier".
  - Tournament form: FSGT group number, label, Season, switches "Saison passée" and "Publié", "Enregistrer" and "Annuler".

- `/opponents/:id` One FSGT opponent Team (#137). **Chosen by Nico: option A, record and seasons.** Mockup: https://claude.ai/artifact/NApUvj9zjKf66dxWEBbKFw
  - Header: pitch banner with the opponent's home and away jerseys, its name and a short line. A link "‹ Équipes" above. On phone the name is the first line; the jerseys and the details are on the line below.
  - Record row: four numbers (played, wins, draws, losses) against our Teams, all Seasons.
  - One block per Season, newest first. The block title carries the opponent's group that Season, as "Gr. B" next to the Season (no repeat of the team name). A table on desktop (date, our Team with its group, Field, score or state); a list on phone, where the Team is on one line and the Field on the next.
  - Our Team shows its group (Gr. A or B) next to its name. There is no home or away column; only the Field shows. The Field is a link: muted colour, underline on hover. A score shows as a green pill; "À venir" and "Reporté" show as yellow pills.
  - Opponents have two jerseys (home and away) and a group per Season, like our 7-a-side Teams. The app has no fields for this yet.

- `/tournaments` Sunday Tournaments (#138). **Chosen by Nico: option C, next, last, earlier.** Mockup: https://claude.ai/artifact/TXnkbozuvdPEJXJMLi8tJQ
  - Header: pitch banner with the title only, no line of details under it.
  - "Prochain tournoi": a card with the date, the Field (link, muted, underline on hover) and the note "Inscriptions ouvertes" when the Tournament has its form 1 link. No other note.
  - "Dernier tournoi": a card with its date, Field and the participants as name chips (first name and surname initial).
  - "Avant": older tournaments folded, one line each with the date and the participant count; a click shows the names.
  - The Wait List is not on this page. Only Admins see it (spec part 10); it is on the Admin tournament page (#154). Issue #138 listed it; this page follows the spec.

- `/open-events` Open Events (#139). **Chosen by Nico: option C, next, upcoming, past.** Mockup: https://claude.ai/artifact/Byb58XUJeha1hqYvfybJrZ
  - Header: pitch banner with the title only.
  - "Prochain événement": a large card with a date badge (day and month), name, time, address (plain text, for Adherents only) and description.
  - "À venir": one card per event, a line with date and name, then time and address.
  - "Passés": one greyed line each.
  - Links: an event has any number of links, each with a label. They show at the bottom of its card, in the Admin's order, in the same style on every row, including the next event (spec part 11). This replaces the single "S'inscrire" link.

- `/admin/lundi` Monday Sessions (#140). **Chosen by Nico: option A, next session and list.** Mockup: https://claude.ai/artifact/9dM7VNbULack6dYyQWcS2L
  - Header: pitch banner with the title only.
  - Admins only: a strip "Invitations par défaut" with the default Invitation count (15) and a "Modifier" link. Other people do not see it.
  - "Prochaine séance": a card with the date, time, Field and its state.
  - Below, two tabs "Passées" and "À venir", each a list: date, time and place on the left; state pill (À venir, Joué, Annulé) and participant count on the right. The count is a people icon with the number, never the word. A cancelled session is greyed. The default tab is "Passées".
  - A row opens the Monday Session page (#141).

- `/admin/lundi/:id` Monday Session (#141). **Chosen by Nico: option A, two columns.** Mockup: https://claude.ai/artifact/RD98XNGJf9v8a2VTJM4zK4
  - Adherent view: date, place, note, and the Participant.e.s list (first name and initial). Nothing to edit.
  - Session Lead view, desktop: left column "Inscrit.e.s" in priority order, with an add field and, per person, a gender mark (♀ ♂), a people icon with the session count, and a remove button. Right column "Participant.e.s" with the count, a gender tally, a "Remplir" button, a "Changer le nombre" link, and the chips; the Note card sits under it. On phone the columns stack in the same order.
  - Every person shows a gender mark. Non-binary women show ♀ and non-binary men show ♂.
  - "Remplir" ticks 15 registered people (the Invitation count can change) and alternates women and men along the registration order, as far as the registered list allows. The Session Lead can then tick or untick by hand.
  - This balanced pick replaces the old "first 15 by order" rule. Spec part 9 says so.

- `/payments` Own Payments (#142). **Chosen by Nico: option A, one card per season.** Mockup: https://claude.ai/artifact/JmEK1yPFZskKjuLKj9BijW
  - Header: pitch banner with the title only.
  - The current Season is one open card: the Season title, its total, and every Payment (Membership Fee and Tournaments together) newest first. Each line has an icon for the type (card for Cotisation, trophy for Tournoi), a short label, the date and the amount.
  - Past Seasons are one folded card each, with the Season title, its total and a ›. A click opens it, with its Payments in the same order.
  - Read-only. No pay button, no status: the app takes no payment (spec part 3).

- `/fields` Fields list (#143). **Chosen by Nico: option A, cards with a photo.** Mockup: https://claude.ai/artifact/Q75JUVyATkGYShrRqmTdBp
  - Header: pitch banner with the title only. Admins see a "Nouveau terrain" button on the right.
  - One card per Field the association uses: photo, name, address, Foot à 5 and/or Foot à 7 pills, and a Google Maps link icon. Two columns on desktop, one on phone. A card opens the Field page (#144). Away Fields have no page and are not listed.
  - Order: set by hand by Admins. Each card shows a drag handle, for Admins only. Everyone sees the same order. The spec says so (part 12).

- `/fields/:id` One Field (#144). **Chosen by Nico: option B, Infos card and accordions.** Mockup: https://claude.ai/artifact/CsLXH2bH5Nd992nFSYHn92
  - A link "‹ Terrains" above. Header: pitch banner with the Field name; Admins see "Modifier" on the right.
  - "Infos" is a plain card, not an accordion: the address with a Google Maps icon button on its right (icon only), the Foot à 5 or Foot à 7 pills, the description, and the shoe advice.
  - The shoe advice is a card with a picture, a name and a text. It is a shared record: many Fields use the same one (for example "Chaussures de salle", "Crampons moulés"). The spec says so (part 12).
  - "Guide en photos" and "Photos" are accordions, folded by default. Each shows only when the Field has a guide or photos; a Field with neither shows only "Infos".

- `/licences` Captain Licences (#145). **Chosen by Nico: option C, own Team first.** Mockup: https://claude.ai/artifact/8NzuJFQ38mG9cVqkwWAeGT
  - For 7-a-side Captains, to fill the paper Match Sheet. The nav shows "Licences" under Moi. No validity mark (spec part 5).
  - Header: pitch banner with the title only.
  - First card: the Captain's own Team, titled with the Team name (for example "Les Rapides"). One line per player, sorted alphabetically by the name on the Licence: the name and the Licence number, each with its own copy icon.
  - Second card, "Autres joueur.se.s" (a player lent from another Team): a search by name or number, an "Équipe" filter on the same line, and a table sorted alphabetically with name, Team and number; the name and the number each have a copy icon. On phone each row shows the Team in small text under the name.

- `/reglement` Règlement (#206). **Chosen by Nico: option A, reading card.** Mockup: https://claude.ai/artifact/7c2bu3Qt1VE2oSHa8ymHjz
  - Header: pitch banner with the title only, then a "‹ Espace adhérent" link and a copy-link icon button.
  - Three tabs: "Association", "Foot à 5", "Foot à 7". Association and Foot à 5 share one layout: a short intro line, then one reading card with the groups in order. Each group has a lettered badge and a title; its rules are numbered in order across the tab and aligned on the same column. The numbers are plain text, kept so a rule can be cited ("règle 8"); a number is not a link (Nico, 2026-11-29). No index and no summary card.
  - Association: the 17 rules, groups A to E, with the sub-points of rule 8 as a short list.
  - Foot à 5: the association's internal rules (Google Doc from Nico), groups A to G: Ensemble sur le terrain, Règles de base, Règles de parité, Règles communes, Fautes et discipline, then the rules of each ground type (futsal, five). The closing line sits at the end of the card. The unbalanced-match rule is a highlighted row.
  - Foot à 7: no letters or numbers. One card "Documents FSGT" with one row per PDF (icon, name, "Ouvrir le PDF" button), because the FSGT may publish several documents. Admins see "Ajouter un document" and "Retirer" under the card.
  - Admins edit the rules in "Modifier les sections". The build is #207.

- `/admin/people` Admin people list (#146). **Chosen by Nico: option A, table with creation on its own page.** Mockup: https://claude.ai/artifact/VaKfrfQpxDnqxV3xY5DDyT
  - First Admin list: it sets the pattern for the other Admin lists. Header: pitch banner with the title "Personnes"; the button "Nouvelle personne" sits on the right.
  - One tool line: search by name or e-mail, an "Équipe" filter, and an archive icon that shows the Anciens. Anciens are not in the list by default.
  - Table sorted by surname: name, Team, e-mail, and a warning icon when a current Adherent has no valid Licence. On phone, one card per person.
  - Roles and status are icons left of the name, no text, in this order: shield (Admin), yellow "C" armband (Capitaine), archive (Ancien.ne). Each icon has a tooltip with the role name only, not what the role does. A Référent.e séance has no icon (Nico, 2026-11-29).
  - "Nouvelle personne" opens a form page with a "‹ Personnes" link: first name, surname, e-mail, phone, birth date, gender, payer e-mails. One e-mail belongs to one person (spec part 1): a duplicate shows a red-bar banner naming the person who has it, and the typed values stay. After creating, the Admin lands on the person page (#147).

- `/admin/people/:id` Admin one person (#147). **Chosen by Nico: option A, like "Ma fiche".** Mockup: https://claude.ai/artifact/EkDjFY6ykryxduv8kWmpbd
  - First Admin detail page: it sets the pattern for the other Admin detail pages. A link "‹ Personnes" above. Header card: photo, name with the role icons from #146 on its left, e-mail and Teams; "Modifier" on the right.
  - Two columns on desktop, stacked on phone. Left: "Informations" and "Rôle" (the Admin switch). Right: "Adhésions" and "Paiements". Below, full width: "Documents", then "Notes d'Admin".
  - "Modifier" turns the Informations card into a form on the spot, with "Enregistrer" and "Annuler".
  - Adhésions and Paiements: the current Season is open, past Seasons are folded, one card each (same as #142). An Adhésion shows the Team Preference, the end date and the Référent.e séance switch; the pro rata shows only when an end date is set. Paiements are read-only.
  - Documents: one line each for the photo, the Medical Certificate per Season and the Licence number, with buttons to replace the photo and add a certificate.
  - Notes d'Admin: author, date, text. Only the author sees the edit and delete icons on a note. A form adds a note.

- `/admin/teams` Admin Teams list (#148). **Chosen by Nico: option C, one table per format.** Mockup: https://claude.ai/artifact/F91phA8oFPvisR2nYrmnqQ
  - Same pattern as #146: pitch banner with the title "Équipes", "Nouvelle équipe" on the right, one tool line (search by name, archive icon that shows past Seasons; past Seasons are hidden by default), creation on its own page.
  - Two tables under the titles "Foot à 5" then "Foot à 7", each title with its Team count. Columns: jersey and name, Captain (yellow "C" armband and name), player count (ball icon). Sorted by name. On phone, one card per Team under the same titles. A foot à 7 Team with two Captains shows one line each.
  - A past-Season Team, when shown, carries the archive icon left of its name, with the tooltip "Saison passée".
  - Create form: name, format (Foot à 5 / Foot à 7), Season, kit colours. Foot à 5 has one colour; foot à 7 has a home and an away kit of 1 to 3 colours each. A missing name shows a red-bar banner and a field error; typed values stay. Colours are a row of 1 to 3 squares and a "+"; a click on a square opens the browser colour picker. Foot à 5 has one square, labelled "Couleur". The app has no field for Team colours yet (see #134).

- `/admin/teams/:id` Admin one Team (#149). **Chosen by Nico: option A, edit in place.** Mockup: https://claude.ai/artifact/Q9mWTJEX7REei49oqFHx2v
  - Follows #135 and #147. A link "‹ Équipes" above. Header card: home jersey (plus the away jersey for foot à 7), name, format pill, Season, player count; "Modifier" on the right renames the Team and changes its colours. It opens the header (name, colour rows) and the "Joueur.se.s" list together, with one "Enregistrer" and one "Annuler".
  - Two columns on desktop, stacked on phone. Left: "Joueur.se.s" (initials, name, full phone, yellow "C" armband on each Captain). Right: "Matchs" for foot à 7 only (date, time, opponent, Field, score or "À venir" / "Reporté", an edit icon, and "Ajouter un match", see #150), then "Calendrier de l'équipe" with the iCal link and "Copier le lien", then "Supprimer l'équipe" with a confirm step. A foot à 5 Team has no "Matchs" and no iCal link.
  - A 7-a-side Team has one or two Captains with the same rights (Nico, 2026-11-29); a 5-a-side Team has one. Spec and glossary do not say it yet: issue #227.
  - The "Joueur.se.s" list has an edit mode, opened from "Modifier": a search field adds a person of the Season (with their current Team shown), a dashed "C" on each line makes that person a Captain (tooltip "Capitaine"), a minus removes the person. "Enregistrer" and "Annuler" at the bottom.

- `/admin/teams/:teamId/fixtures/new` and `/admin/fixtures/:id` Admin add and edit a Fixture (#150). **Chosen by Nico: option C, result first.** Mockup: https://claude.ai/artifact/A6CsEgMgRcVUQKXCiZCvGM
  - One form for both routes. A link "‹ <Team name>" above, a pitch banner with "Nouveau match" or "Modifier le match".
  - Add: one card "Match" with date, kick-off time, Opponent (a list, with "Nouvel adversaire" at its end to type a new one on the spot), "Domicile" / "Extérieur", and Field (a list, with a new Field and its address). The Team is the one the Admin came from. No score and no status: a new Fixture is scheduled.
  - "Nouvel adversaire" shows a name field under the list. A new Field shows a name field and an address field; it is saved as a "Terrain extérieur".
  - Edit: a one-line summary of the Fixture first (Opponent, date, time, Field, status pill), then the card "Résultat", then the card "Match". Nico: result first, because the details rarely change after entry.
  - "Résultat": status as a three-state control, "Prévu" / "Reporté" / "Annulé" (yellow for postponed, red for cancelled), a note that shows only when "Reporté", and the score as two boxes between the Team names.
  - One "Enregistrer" and one "Annuler" at the bottom.

- `/admin/calendrier-foot-5` Admin Championnat Interne (#152). **Chosen by Nico: option A, one page that folds.** Mockup: https://claude.ai/artifact/9rkFvHJhoqg6grJxF7Txw9
  - Header: pitch banner with the title "Calendrier foot à 5", then a Season select. One page, top to bottom, in the order the Admin works.
  - Draft (generated, Admins only): the card "Préparer" (first and last Wednesday; default Slots, each a Field and a time; changes for one Wednesday: add, remove or change a Field), a yellow bar "Brouillon : visible des Admins seulement" with "Regénérer" and "Publier", the folded accordion "Équilibre par équipe", then one card per Wednesday as on #136.
  - "Équilibre par équipe": an accordion, folded by default. One row per Team (jersey, then name) with its opponents, Fields, Slots and Byes (Repos). Opponents, Fields and Slots are one per line with their count, most frequent first. A yellow mark shows an imbalance; it warns and never blocks (spec part 7).
  - Published: a green bar "Publié le …", no more "Regénérer" or "Publier", "Préparer" folded. Each Wednesday card gets icon buttons with a tooltip: change the Field, remove the Slot, add a Slot, cancel the Wednesday (red for what removes). A cancelled Wednesday shows a grey "Annulé" pill and its reason.

- `/admin/opponents` Admin FSGT opponents (#151). **Chosen by Nico: option C, list and card on the right.** Mockup: https://claude.ai/artifact/5MbcnnWCurzkvijKoWqy69
  - Nico, 2026-11-29: no merge. An Admin archives an Opponent instead; an archived Opponent is not displayed unless reached directly. The spec still says "rename, merge and delete": issue #231.
  - Header: pitch banner with the title "Adversaires". No "Nouveau" button: an Opponent is created while entering a Fixture (#150).
  - Left: a card with one tool line (search by name, archive icon that shows the archived Opponents) and the list: home and away jerseys, name, match count (calendar icon). An archived Opponent carries the archive icon left of its name, with the tooltip "Archivé". Sorted by name.
  - Right: the card of the selected Opponent: name field, jerseys, match count, then three buttons on one line: "Enregistrer", "Archiver" (or "Désarchiver"), "Supprimer". "Supprimer" is greyed when the Opponent has Fixtures, with a line saying so; otherwise it asks for a confirmation. On phone the card opens as a full page with "‹ Adversaires", and "Archiver" and "Supprimer" are icons with a tooltip, still on one line.
  - The card also holds the Opponent's colours: "Maillot domicile" and "Maillot extérieur", the same colour rows as on a foot à 7 Team (#148).

- `/admin/tournaments` Admin Sunday Tournaments (#153). **Chosen by Nico: option A, table with the edit form under the row.** Mockup: https://claude.ai/artifact/3k2YJ1umjdwc8dhsUKUJAc
  - Header: pitch banner with the title "Tournois du dimanche", then a Season select. No "Nouveau" button: the app creates the Tournaments of the Season.
  - Table, newest first: Date, Heure, Formulaires (one link icon per HelloAsso form, green when set, yellow when missing), Participations (participants and Wait List counts). The next Tournament is highlighted in light green with a "Prochain" pill. Phone: cards, the next card in light green. The date is a link to the Tournament page (#154, Participations, Wait List and Équipes); on phone the card title is the link. The eye opens the Tournament page; the pencil opens the edit form.
  - Top right of the list, a toggle "Prochains tournois", off by default. Off, later Tournaments are hidden except the next one; on, all show.
  - Edit: the form opens under the row. Fields: Date, Heure, "Lien du formulaire 1 · inscription", "Lien du formulaire 2 · paiement des hommes". The Admin pastes the full HelloAsso link, not a slug. No Field input: the Field is always the same. Buttons on one line: "Enregistrer", "Annuler", and a red "Annuler le tournoi".
  - A pasted text that is not a HelloAsso form link shows a field error and nothing is saved (spec part 10). The Field is a setting (spec part 10), not a form input.

- `/admin/tournaments/:id` Admin one Sunday Tournament (#154). **Chosen by Nico: two tabs, Participations and Équipes.** Mockup: https://claude.ai/artifact/JBTEzdvk7yj2ZLdMBXhrB9
  - Header: a link "‹ Tournois", the pitch banner with the date as title, then a summary line: "Prochain" pill, time, participation and Wait List counts, two link icons (green linked, yellow not linked).
  - Tab Participations: a search and an "Ajouter une personne" button, then a table: gender mark (♀ ♂, as #141), name, level (pill, as typed in the HelloAsso form), linked Payment (card icon with the form number), a remove icon. A person who is not an Adherent has a "Non-adhérent.e" pill (a Tournament Guest). Phone: cards.
  - The Wait List is a card under the participants, in the same tab. Step 1, "Inviter [n] hommes" and "Proposer": a numbered list with the reason for each rank (not picked last time, fewest Tournaments this Season, earliest registration), a cross to remove a man, a plus to add one, then "Confirmer et envoyer n invitations". Step 2, after sending: each man shows "Payé" or "Invité"; a red icon on an "Invité" man removes him and invites the next; the next man has an invite icon.
  - Tab Équipes: a switch for 4 or 5 teams. A card per team with a colour bar; a card "Sans équipe". People move by drag and drop (grip on the left); an empty team and "Sans équipe" are drop zones. Each person shows a ♀ ♂ mark, a level pill (Déb., Inter., Conf.; the tooltip gives the full word) and an icon for a non-Adherent. Each person also shows the "who they must play with" text under the name. Each team header shows its ♀ and ♂ tally; it shows no level count and no sum. Phone: "Sans équipe" first, teams stacked.
  - Nico, 2026-11-29: Équipes show the level as the person typed it in the form. Spec part 10 now states the level, the "who they must play with" text and the 4 or 5 teams rule (#236); 4 is the default.

- `/admin/open-events` Admin Open Events (#155). **Chosen by Nico: option B, cards with edit in place.** Mockup: https://claude.ai/artifact/4xjaQma5SNJm9bzFqLja4X
  - Header: pitch banner with the title "Événements ouverts" and a "Nouvel événement" button (an icon on phone). One tool line: search by name and an archive icon that shows past events (hidden by default).
  - One card per event, nearest first: name, date, time, address, a link icon with the number of links (grey when none) and a pencil. The next event is green with a "Prochain" pill. A past event is greyed with a "Passé" pill.
  - The pencil opens the form inside the card, with a close cross. "Nouvel événement" opens an empty form at the top of the list. Fields: Nom, Date, Heure, Adresse, Description, and "Liens": one line per link with a label, a URL, a grip to drag the order and a trash icon, and a dashed "Ajouter un lien" below. Buttons on one line: "Enregistrer" ("Créer l'événement" for a new one), "Annuler", and a red "Supprimer" (an icon on phone) that asks for a confirmation saying the event leaves the calendar.
  - Nico, 2026-11-29: no Field choice. The Admin types the address, as one required text with no check (spec part 11). The address is not on the calendar feed; Adherents see it on `/open-events`. The links go at the end of the event description in the feed.

- `/admin/payments` Admin Payments (#156). **Chosen by Nico: option A, one table, unmatched payments on top.** Mockup: https://claude.ai/artifact/5L34FfxH5EX4BsEwjcQFan
  - Header: pitch banner with the title "Paiements", then a Season select and, on the right, the number of Payments and their total.
  - Table, newest first: date, person (the Tournament under the name for a Tournament Payment), type as an icon with a tooltip (card for Cotisation, cup for Tournoi, as #142), amount, a pencil. One tool line: search by name or e-mail and a type filter. Phone: cards.
  - A Payment imported from HelloAsso with no clear match (spec part 3) waits for an Admin. A yellow bar says how many; they show first in a yellow block: payer name and e-mail, type, amount, a person select (with a suggestion when there is one) and "Associer".
  - The pencil opens the edit form under the row: Personne, Type, Montant, Date, Tournoi (for a Tournoi Payment). Buttons on one line: "Enregistrer", "Annuler".
  - No "Nouveau" button and no delete: imported Payments come from HelloAsso. A manual Payment (#394) shows its free text type and a "manuel" pill, with no pencil: an Admin adds, edits and deletes it on the person record (`/admin/people/:id`, card "Paiements").

- `/admin/change-requests` Admin Change Requests (#157). **Chosen by Nico: option A, table.** Mockup: https://claude.ai/artifact/JDu6R6PFYaTkh21RkWuxok
  - Header: pitch banner with the title "Demandes de modification". One tool line: search by name or by a word of the request, and a check icon that shows the done requests (hidden by default). Under it, "n demandes à traiter".
  - Table: date, person, the full text of the request, an "Ouvrir la fiche" icon (tooltip, opens the person page #147) and a "Faite" button. The Admin makes the change on the person page, then marks the request done. Phone: one card per request, "Faite" left and the person icon right.
  - Done requests, when shown, are greyed with a "Faite le …" pill and no "Faite" button.

- `/admin/licences`, `/admin/licences/new`, `/admin/licences/:number` Admin Licences (#158). **Chosen by Nico: option B, one page with the rows to handle on top.** Mockup: https://claude.ai/artifact/9TFF6JcNhM7XqQe8u9YXZa
  - List page: pitch banner with the title "Licences FSGT", an "Importer un CSV" button and a "Nouvelle licence" button (icons on phone).
  - Top, a yellow bar "n lignes du CSV à lier", then a block with those rows: licence number, name, birth date, a person select (with a suggestion when there is one), "Lier" and "Ignorer". A row never creates a person (spec part 5). Phone: one yellow card per row.
  - A red bar "n adhérent.e.s sans licence valide ›" opens the list of current Adherents with no valid Licence: name, Team, a yellow "Aucune" or "Expirée" pill.
  - Below, one tool line (search by name or number, a state filter) and the Licence table sorted by name A to Z, as #145: number, name, linked person, a valid or expired icon with a tooltip, a pencil. A yellow warning icon with a tooltip shows when the names or the birth date on the Licence differ from the person record. An expired Licence is greyed. Phone: cards.
  - Import: a CSV per FSGT structure, no Season to pick; an import overwrites the Licence with the same number.
  - `/admin/licences/new` and `/admin/licences/:number`: a page with "‹ Licences FSGT". Fields: numéro, personne liée, prénom, nom, sexe, date de naissance, état, prise le, valide depuis le, valide jusqu'au, then the contact data (e-mail, téléphone, adresse, code postal, ville) with a note that it is for information and never changes the person record. On an existing Licence, a yellow bar names what differs from the person record. Buttons on one line: "Enregistrer" ("Créer la licence"), "Annuler". No delete: a Licence expires.

- `/admin/certificates` Admin missing Medical Certificates (#159). **Chosen by Nico: option A, table with the upload under the row.** Mockup: https://claude.ai/artifact/9uCniQLWsVxVMYrHrYkJK3
  - Header: pitch banner with the title "Certificats manquants". One tool line: search by name or e-mail and a Team filter. Under it, "n adhérent.e.s sans certificat valide".
  - Table sorted by surname: name, Team, e-mail with a copy icon (the Adherent sends the certificate by e-mail), the certificate state as a pill (yellow "Aucun", grey "Expiré le …"), an upload icon with a tooltip. Phone: one card per person.
  - The upload icon opens a form under the row (a card under the card on phone): the file and "Valide jusqu'au" (the Admin types the validity date, spec part 3). Buttons on one line: "Enregistrer", "Annuler". After saving, the person leaves the list.
  - No reminder button: the spec has none.

- `/admin/seasons` Admin Seasons (#160). **Chosen by Nico: option C, three titled blocks.** Mockup: https://claude.ai/artifact/RyiY77S7DwSRntg3x9yL59
  - Header: pitch banner with the title "Saisons" and a "Nouvelle saison" button (an icon on phone).
  - Block "Brouillon", only when a Draft Season exists: a yellow card with the Season name, a "Brouillon" pill, its dates, a line saying only Admins see it, and the button "Ouvrir le brouillon" (page #161).
  - Block "Saison en cours": a green card with the Season name, an "En cours" pill, its dates, the HelloAsso membership form link (copy icon and pencil), the number of Adherents and the last import (date, number of Payments, number to link, as #156).
  - Block "Saisons passées": one line per Season (newest first) with the number of Adherents, a link icon (green when the form is linked, yellow when not) and a ›. The › opens the line in place and shows the same card as the current Season, with its pencil. A past Season has no page.
  - The pencil opens the form inside the card: Début, Fin, "Formulaire d'adhésion HelloAsso" (the Admin pastes the link, as #153), "Enregistrer", "Annuler".
  - "Nouvelle saison" opens a page with "‹ Saisons": Début and Fin, a note on what the draft copies (Team names and Fields) and does not copy (players, Captains, Session Leads), "Créer le brouillon", "Annuler". Only one draft at a time: the button is greyed when one exists.

- `/admin/seasons/draft` Admin Draft Season (#161). **Chosen by Nico: option C, four steps that fold.** Mockup: https://claude.ai/artifact/Ho8MWjnG7FinRBZVQmkMBb
  - Header: a link "‹ Saisons", the pitch banner with the title "Brouillon 2027-2028" and a "Publier" button. "Publier" asks for a confirmation (a yellow bar): the Season becomes the current Season, and people with no Membership in it become Visitors (spec part 4).
  - Four numbered steps, each with a summary on the right: 1 "Équipes foot à 5" ("13 sur 15 affectées"), 2 "Équipes foot à 7", 3 "Championnat" (opens the page #152), 4 "Licences" (opens the page #158). The step to do is open.
  - Steps 1 and 2: the Teams of that format, in 2 columns (8 foot à 5 Teams in 2 columns of 4; fewer foot à 7 Teams). A Team card has a colour bar, its name and size, and top right the number of ♀ and ♂ then of Conf, Int and Déb (no format badge). Each person row has a drag grip, the ♀ ♂ mark, the name, the level typed in the HelloAsso form (Déb., Inter., Conf.; the tooltip gives the full word), on foot à 5 a Régularité badge, and a "C" to name a Captain (two on a 7-a-side Team). The person's request (the free-text Team Preference) shows under the name in small quotes. No Session Lead icon. An empty Team is a drop zone.
  - Under the Teams, full width (placement A, Nico 2026-11-30): the pool of people with no Team in that format, on `warn-soft`. A table with the drag grip, the name with the ♀ ♂ mark, level, Régularité (foot à 5 only), request and the Team of last Season. Phone: one column, the level and badges under the name, the pool as cards.
  - People move by drag and drop, between Teams and from the pool (as #154).
  - New mockup, 2026-11-30 (Nico, #304): https://claude.ai/artifact/GfQRnvw6W6z8YoU9XFGKqE. It replaces the one above: steps 1 and 2, the pool under the Teams and the "Publier" confirm line.
  - Régularité (foot à 5 only): a pill with the answer from the HelloAsso form: green "Tjs" (Tout le temps), yellow "Svt" (Régulièrement), grey "Parf" (De temps en temps), "–" when not answered (spec part 3). Written in full ("Toujours", "Souvent", "Parfois") where the space is wide; the tooltip gives the HelloAsso answer (Nico, 2026-11-30).
  - Changes from #324 (Nico, 2026-11-30), built in #393:
    - Each step shows live counts for its Format in its summary, in place of "13 sur 15 affectées": women, men, total and people with no Team. A step shows only people whose Membership has that Format.
    - The pool shows a grey pill with the Format and the Team name when the person plays in a Team of the other Format (for example "Foot à 7 : Tigers").
    - The level on a person row and in the pool is the Player Level, a number from 1 to 5. The Team card shows the average Player Level with one decimal (for example "moy. 3,2") in place of the Conf, Int and Déb counts.
    - Régularité has 5 pills: green "Tjs" (Tout le temps), green "Svt" (Régulièrement), yellow "1/2" (Une fois sur deux), yellow "Parf" (De temps en temps), grey "Rare" (Rarement), "–" when not answered. The full HelloAsso text shows in the tooltip and where the space is wide.

- `/admin/site/:page` Admin Section editor (#162). **Chosen by Nico: option A, list with the edit form under the row.** Mockup: https://claude.ai/artifact/WRJH2pVnbbQukh6j31eLDz
  - Header: pitch banner with the title "Sections du site" and an "Ajouter une section" button (an icon on phone). Two tabs: "Page publique" (`home`) and "Page adhérent.e" (`adherent`).
  - One row per Section, in page order: a grip to drag it (the order of the page), the type as a pill (Héros, Texte, Texte avec image, Liste de blocs, Citations de presse, FAQ, Vidéo, Boutons, Formulaire de contact), the title, an "EN" pill (green when the English text is filled, grey when not, with a tooltip saying the site then shows the French) and a pencil.
  - The pencil opens the form under the row, with the tabs "Français" and "English" (facultatif). The fields depend on the type. A hero has: titre, texte, libellé du bouton, lien du bouton, image. The link of a button can be "Formulaire d'adhésion de la saison" (it follows the Season, #160) or another link. Buttons on one line: "Enregistrer", "Annuler" and a red "Retirer" that asks for a confirmation.
  - "Ajouter une section" opens a choice of the 9 types, then the form.
  - French is required, English is optional (spec part 14). The starting content is the old Strikingly site (`research/8-strikingly.md`).

- `/fields/new` and `/fields/:id/edit` Create and edit a Field (#163). **Chosen by Nico: option B, Infos card and accordions.** Mockup: https://claude.ai/artifact/61Di5owaaBmwskiAQng6U8
  - One form for both routes, in "Mon espace" (Admins only). Link "‹ Terrains" on create, "‹ <Field name>" on edit. Header: pitch banner with "Nouveau terrain" or "Modifier le terrain".
  - Same split as the Field page (#144). "Infos" is a plain card, open: "Type de terrain" (Terrain du club / Terrain extérieur), name, address, Google Maps link (pasted, with a link icon), formats (Foot à 5 and/or Foot à 7 toggles) and the description with the tabs "Français" and "English" (facultatif).
  - "Chaussures", "Guide en photos" and "Photos" are accordions, folded by default; one opens at a time. Each header shows its state: the shoe advice name, "3 photos", "4 photos".
  - Chaussures: a list to pick one shared shoe advice, with a preview card (picture, name, text) and a note that editing the record changes it on every Field. Records are managed in Administration (`/admin/shoe-advice*`, not designed yet).
  - Guide en photos: one line per photo with a grip to drag the order, a thumbnail, a French caption, an optional English caption and a trash icon; a dashed "Ajouter une photo au guide" below. Photos: a grid of thumbnails with a trash icon, and a "+" tile.
  - "Terrain extérieur" reduces the form to name, address and the "Chaussures" card, and hides the other cards (no photos, Nico 2026-11-29); such a Field is not listed on `/fields`. Its shoe advice shows on the Fixture (spec part 12, #249).
  - A missing name shows a red bar and a field error; typed values stay. Buttons "Enregistrer" and "Annuler" on one line. French is required, English optional (spec part 14).

- `/admin/shoe-advice`, `/admin/shoe-advice/new`, `/admin/shoe-advice/:id` Admin Shoe advice (#248). **Chosen by Nico: option B, list and form side by side.** Mockup: https://claude.ai/artifact/DiLCVZA3MnvkkmPad524uH
  - The Administration menu gets a link "Chaussures" in the "Terrains" group, after "Terrains".
  - Header: pitch banner with the title "Chaussures" and a "Nouveau conseil" button (an icon on phone).
  - Desktop: the list on the left (small picture, name, and an icon with the number of Fields that use it, the Field names in its tooltip; "–" when none), the form of the selected record on the right, as on #151. The selected row is green. "Nouveau conseil" opens an empty form. Phone: the list, then the form on its own page with a link "‹ Chaussures".
  - Form: the tabs "Français" and "English" (facultatif), name, text, image (a thumbnail and "Remplacer l'image"), a note "Utilisé par n terrains : …. Modifier ce conseil le change sur chacun." "Enregistrer" and "Annuler" on one line, and a red trash icon on the right.
  - A record that Fields use can be deleted. The trash icon asks for a confirmation that lists those Fields (as in the tooltip of the count), then deletes for good. Those Fields have no shoe advice afterwards (issue #249).
  - French is required, English is optional (spec part 14).
