# Functional spec

How each part of the association app works, for each audience. The words in capitals are defined in [`GLOSSARY.md`](../GLOSSARY.md). How the app looks is not part of this spec.

Each part ends with the ticket that holds the detail of its decisions.

## 1. Audiences

| Audience | Who |
|---|---|
| Visitor | Any person who is not an Adherent of the current Season and not an Admin, signed in or not. Former Adherents and Tournament Guests are Visitors. |
| Adherent | A person with a Membership for the current Season. |
| Captain | An Adherent who leads a Team and plays in it. A 7-a-side Team can have a second Captain with the same rights. The rights of a 5-a-side Captain and a 7-a-side Captain differ. A person can be Captain of more than one Team and has the rights of each. |
| Session Lead | An Adherent who runs the Monday Session lists. |
| Admin | A member of the Bureau. Sees and edits all data. |

- A Captain and a Session Lead have every Adherent right.
- Admins assign the Admin, Captain and Session Lead roles.
- Captain and Session Lead belong to one Season and need a current Membership. The Admin role does not depend on a Season and gives the Admin view even with no current Membership.
- Adherents see the current Season only. Only Admins see past Seasons and the Draft Season.

## 2. Sign-in

- Sign-in is by email only, with no password. The app sends one email with a link. The link is valid for 15 minutes and for one use.
- Any person can sign in with an email address.
  - If the email belongs to an Adherent of the current Season, the person gets the Adherent view and their roles.
  - If not, the person gets the Visitor view.
  - When an Admin adds that email to an Adherent, the Adherent view applies at once. There is no "disabled" state.
- One email belongs to one person only. An Adherent with no email of their own cannot sign in.
- A sign-in lasts until the person signs out.
- Admins, Captains and Session Leads sign in the same way, with no extra step.

Detail: [Which platform and sign-in method do we choose?](https://github.com/chypriote/les-sportifves/issues/10)

## 3. People and Memberships

### Person record

- The app keeps one record per person for all Seasons, and one Membership per Season.
- Fields: first name, surname, email (for sign-in), phone, gender, birth date, nationality, postal address (address, postal code, city), photo, payer emails.
- Nationality is one free text. The nationality and the three address fields are optional. Admins see and edit them. An Adherent sees their own and changes them with a Change Request. No other Adherent and no Captain sees them. The address on a Licence (part 5) is a different thing.
- Gender is one of: Woman, Man, Non-binary woman, Non-binary man.
- Payer emails are used only to match HelloAsso Payments. They never give sign-in.

### How a Membership starts

- For each Season, an Admin picks the HelloAsso membership form. The app then lists the prices of that form. For each price, the Admin ticks the Formats that it gives: 5-a-side, 7-a-side, both or none (a simple membership). The app does not guess the Formats from the price name. When the Admin saves the ticks, each Membership of that Season takes the Formats of the price that the person paid; this replaces Formats that an Admin changed by hand.
- The app imports the Membership Fee Payments of that form from HelloAsso and creates the Memberships at once. It matches a Payment to a person by email. A row with no clear match waits for an Admin.
- Admins can add, edit or end a Membership by hand.
- A Membership has its Formats: 5-a-side, 7-a-side, both or none. The import sets them from the price that the person paid. An Admin can change them on the person record, for example when a person adds or drops a Format during the Season; the Payment keeps the price that was paid.
- The Team Preference is free text from the HelloAsso form. The app copies it to the Membership. Admins can edit it.
- Régularité is how often a 5-a-side player can come on Wednesdays (Championnat Interne): "Tout le temps", "Régulièrement", "Une fois sur deux", "De temps en temps" or "Rarement". The list is the list of the HelloAsso form, as it is. It is a question in the HelloAsso membership form. The app copies the answer to the Membership, for each Season. Admins can edit it. A Membership with no answer has none. It is only a help for Admins to balance Teams: no rule uses it. Admins see it in the Draft Season pool and Teams (5-a-side only) and on the person record; an Adherent sees their own and changes it with a Change Request.
- The Player Level is a number from 1 (grand débutant) to 5 (confirmé). It is a question in the HelloAsso membership form. The app copies the answer to the Membership, for each Season. Admins can edit it. A Membership with no answer has none. Admins use it to balance 5-a-side and 7-a-side Teams: no rule uses it. It follows the rule of Régularité for who sees it: Admins see it in the Draft Season and on the person record; an Adherent sees their own and changes it with a Change Request. The Level of a Sunday Tournament (part 10) is a different thing and keeps its 3 values.
- A Membership has a "registered at" date and time. The import copies it from the HelloAsso order. For a Membership made by hand, it is the time of creation, and an Admin can edit it. Only Admins see it.
- A Membership has a "Medical Certificate needed" value: yes, no or not known. The import sets it from the health questionnaire answer of the HelloAsso form. A Membership with no answer has "not known". Admins can edit it, for example after they read the Health Questionnaire.
- The import reads the person fields of the form too: first name, surname, phone, gender, birth date, nationality and postal address. For a new person, it fills the record. For a known person, it fills only the fields that are empty; it never replaces a value. The email is the match key and is not compared.
- When a form answer differs from the record of a known person, the Membership is still created at once and the person gets a mark, "form differs from record". On the person record, each field that differs shows both values, with "Keep" and "Use form answer". The mark goes away when no field is left. The Admin list of people has a filter for the mark.
- The import drops every other answer of the form: "were you an Adherent last Season?", the promise to send a Medical Certificate, the four FSGT Licence consents (photo on the Licence, image rights, data rights, FSGT rules) and the two optional ones (commercial offers, newsletter). They stay in HelloAsso.
- First load: the association imports its HelloAsso export files. Only Season 2026-27 is loaded; past Seasons are not. The first load fills the person fields, "registered at" and "Medical Certificate needed" where the files have the columns. For the person fields, the newest file wins and no "form differs from record" mark is set.

### How a Membership ends

- An Admin ends a Membership with an end date. From that date the person gets the Visitor view.
- Admins see a pro rata, for information only: Membership Fee × days left in the Season ÷ days in the Season. The app makes no refund.
- The Membership Fee is the amount of the person's own Membership Fee Payment for that Season. A person with no matching Payment shows no pro rata.

### Photo, Health Questionnaire and Medical Certificate

- Adherents send the three by email. An Admin uploads them.
- A person has one photo; a new one replaces the old one.
- A Health Questionnaire belongs to a Membership. An Admin marks it received or not received. An Admin can also upload its file, which marks it received; a new file replaces the old one. Marking it not received keeps the file.
- A Medical Certificate belongs to one Season. The Admin types its validity date at upload. An Admin can upload it before the Health Questionnaire. The app does not use its validity date to tell whether it is received.
- Admins see all of them. An Adherent sees their own and can ask for deletion with a Change Request. No other Adherent and no Captain sees them.
- On their own record, an Adherent with no Health Questionnaire for the Season sees one line: "Health questionnaire: not received". With one, they see the Health Questionnaire, "Medical Certificate needed: yes / no / not known" and the Medical Certificate.
- Admins have one page "Questionnaire de santé" with a list of the current Adherents. Columns: name, email (copy button on its left), Team, Health Questionnaire, Medical Certificate. The Health Questionnaire column has a received / not received switch and an upload button. The Medical Certificate column has a needed / not needed choice and, when needed, an upload button; once a certificate is uploaded it shows "received". A "to follow up" filter, on by default, keeps the Adherents with no Health Questionnaire received, or with a needed Medical Certificate that is not received. "Not known" counts as needed.

### What an Adherent sees of other Adherents

- The Adherent list shows, for each Adherent of the current Season: first name, surname initial (more letters when two names collide), current Team, and the last 4 digits of the phone number. This is the "short form" of a name in the rest of this spec.
- A 5-a-side Captain also sees the full phone number of the other 5-a-side Captains and of the players of their own Team.
- Admins see and edit every field.

### Own record and Change Requests

- An Adherent sees their own record, their own Licence and their own Payments. They cannot edit them.
- To change their data, an Adherent sends a Change Request. They see their own Change Requests and the state of each.
- Admins see all Change Requests, make the change, and mark the request done.

### Admin Notes

- An Admin can write Admin Notes on any person record: Adherent, former Adherent or Tournament Guest.
- A note is one free text. The app sets its author and date. A note stays with the person across Seasons.
- Only the author edits or deletes a note. When the author is no longer an Admin, any Admin can edit or delete it. No edit history is kept.
- Only Admins see Admin Notes.

### Payments

- A Payment is for a Membership Fee or for a Sunday Tournament. The app imports Payments from HelloAsso. The app takes no payment itself.
- An imported Payment keeps the name of the HelloAsso price that the person chose (for example "Early Bird foot à 5"), copied as text. It shows next to the amount. The app keeps no list of price types of its own.
- An Admin can add a manual Payment from the person record, for example for a reimbursement. It has a person, a Season, a date, an amount and a free text type (for example "Remboursement"). The amount can be negative. It is marked "manuel".
- A manual Payment is a record only. It creates no Membership, sets no Formats and does not change the pro rata. The app makes no refund itself.
- An Admin can delete a manual Payment. An imported Payment cannot be deleted, because the next import would bring it back.
- An unconfirmed Payment is one that the Drive load (below) makes from a row of the association's adherents file. It has a person, a Season, the amount, the date of the order and the price name, and no HelloAsso number. It counts as the person's Membership Fee Payment. It is marked "non confirmé".
- When the HelloAsso import brings a Payment of the same person, Season, price name and amount as an unconfirmed Payment, it does not add a second Payment: it completes the unconfirmed one and marks it valid. An unconfirmed Payment with no match stays unconfirmed.
- Admins see and edit all Payments. An Adherent sees their own, manual Payments included.

### Drive load

The association kept its data of Season 2026-27 in Google Drive files. A developer loads them one time with a script, before the first HelloAsso import. There is no Admin page for it. Past Seasons are not loaded. Every other Drive document stays in Drive.

- When a row has no clear match, the script stops before it writes anything.
- Adherents file: the Adherents are the rows of the 5-a-side, 7-a-side and simple membership tabs. One email is one person. A row gives the person fields, one Membership with "registered at", Player Level, Régularité, Team Preference and "Medical Certificate needed", and one unconfirmed Payment. For this load only, the Formats come from the price name. The gender comes from the file, else from the price name; an Admin corrects it when needed.
- A row of the two waiting list tabs gives a person record with no Membership, as for an Adherent of a past Season. It gives no Membership Wait List entry.
- Teams file: the script makes the Teams and their players. For a Team player, the Player Level and the Régularité of this file replace those of the Adherents file; an empty cell changes nothing. Admins set the Captains by hand.
- Championnat Interne calendar file: every Wednesday becomes published Fixtures, with the Slots of the file. The app does not generate Fixtures for this Season. The script creates a Field that the app does not have, and puts the access notes of the file in the Field description.
- Sunday Tournament file: each mark of September, October and November 2026 becomes a Tournament Participation with no Payment and no level. A person who is not an Adherent becomes a Tournament Guest.

Detail: [How do Adherents enter the app and renew each Season?](https://github.com/chypriote/les-sportifves/issues/13), [Who sees and edits each piece of data?](https://github.com/chypriote/les-sportifves/issues/9), [What do Admin notes on an Adherent hold?](https://github.com/chypriote/les-sportifves/issues/24), [Person fields and consents from the HelloAsso form](https://github.com/chypriote/les-sportifves/issues/325)

## 4. Seasons

- "Create new Season" makes a Draft Season with a start date and an end date. It copies the Team names and the Fields of the current Season. Team players, Captains and Session Leads are not copied.
- Only Admins see the Draft Season.
- The Draft Season has one pool for each Format. A person is in the pool of a Format when their Membership in the Draft Season has that Format. A person with a simple membership is in no pool. The pool shows each person with their Teams of the previous Season, a "Captain last Season" mark, their Team Preference, their Player Level and, for 5-a-side, their Régularité.
- For each Format, the Draft Season shows live counts of the people with that Format: women, men, total, and how many have no Team. The app has no table of Team-size scenarios; the Admin does the division.
- A Team shows its number of women and men and the average Player Level of its players, with one decimal. A player with no Player Level does not count in the average. The app has no target ratio and gives no warning.
- The pool has no note of its own. The app shows when a person plays in a Team of the other Format. Other remarks go in Admin Notes.
- In the Draft Season, Admins assign players to Teams, assign Captains and Session Leads, generate the Championnat Interne Fixtures and load Licences.
- "Publish" makes the Draft Season the current Season. From then, a person with no Membership in it gets the Visitor view. Until publish, a person who paid early for the Draft Season and has no Membership in the current Season has the Visitor view.

### "Not renewed" list

- The app computes the list: each person with a Membership in the previous Season and none in the new Season. Nobody fills it by hand. Only Admins see it.
- The list is in the Draft Season. After "Publish" it stays in the current Season, for late renewals.
- Each row shows the name, the Teams of the previous Season, the Régularité of the previous Season, a follow-up note and a link to the person record.
- The follow-up note is one free text per person per Season. Any Admin edits it. It is not an Admin Note: an Admin Note stays with the person across Seasons.
- A person leaves the list when their Membership for the new Season is created.

### Membership Wait List

- A Membership Wait List holds the people who wait for a place in one Format for one Season. There is one list for 5-a-side and one for 7-a-side.
- For each Season, an Admin links the HelloAsso waiting list form of each Format. The app imports the entries of these forms.
- An entry holds the name, email, phone and registration date from the form. The app links it to a person record when the email matches. For an unknown email, an Admin can click "Create person record": the record gets the name, email and phone of the entry and has no Membership, so the person keeps the Visitor view.
- The order is the registration date, earliest first.
- The app sends no email. An Admin contacts the person outside the app and marks the entry "Invited".
- The invited person pays on the membership form. The import creates the Membership, and the entry leaves the list, matched by email. An Admin can also remove an entry by hand.
- Only Admins see the lists, in the Draft Season and in the current Season. The waiting person sees no state in the app.
- Entries do not carry over to the next Season.

Detail: [How do Adherents enter the app and renew each Season?](https://github.com/chypriote/les-sportifves/issues/13), [Grill: renewal follow-up and Membership waiting lists](https://github.com/chypriote/les-sportifves/issues/326)

## 5. Licences

- Every Adherent needs a Licence. A Licence is known by its licence number, belongs to one person, and is valid between two dates. It counts for a Season when its dates cover it.
- A Licence is valid when its state is "Active" and today is between its "valid from" and "valid until" dates.

### Import

- Admins export the Licences from the FSGT website as a CSV file and upload it to the app, at any time. The association has two FSGT structures: one file per structure, and every row is taken.
- File format: comma separator, every value quoted, UTF-8, dates as `dd/mm/yyyy`, French headers.
- Columns the app keeps: `Code Adhérent` (licence number), `Nom`, `Prénom`, `Sexe`, `Date de naissance`, `État`, `Prise le`, `Valide depuis le`, `Valide jusqu'au`, `Email`, `Téléphone`, `Adresse`, `Code postal`, `Ville`. The app drops the other columns.
- There is no Season to pick. An import overwrites the Licence that has the same number. The app keeps no history of earlier dates.
- The app matches a row against every person in the app: by licence number first, then by first name + last name + birth date. A row with no clear match waits until an Admin links it to a person or skips it. A row never creates a person.
- The contact data on a Licence is for information only. It never changes the person record.
- Admins can add and edit a Licence by hand.

### Who sees what

- Admins: everything, a list of current Adherents with no valid Licence, and a mark when the names or the birth date on the Licence differ from the person record.
- 7-a-side Captains: the names (as on the Licence) and the number of every Licence, to fill the paper Match Sheet. No validity mark.
- Adherent: their own Licence number, names, state and dates, without the Licence contact data.

Detail: [How do Admins import the FSGT Licence CSV?](https://github.com/chypriote/les-sportifves/issues/20), [What does FSGT provide for Licences and the Match Sheet?](https://github.com/chypriote/les-sportifves/issues/7)

## 6. Teams

- A Team has a name, one Format and Captains. A 5-a-side Team has one Captain. A 7-a-side Team has one or two Captains, and the second has every right of the first.
- Its players are Adherents of the Season. Every Captain of a Team is one of its players. When an Admin removes a Captain from the players, the person stops being Captain of that Team.
- Admins create Teams and assign their players and Captains.
- Adherents see all Teams and their players for the current Season. A Team page shows the Team's Fixtures.

Detail: [Who sees and edits each piece of data?](https://github.com/chypriote/les-sportifves/issues/9)

## 7. Championnat Interne

The 5-a-side Teams play each other on Wednesdays. Today there are 8 Teams and 3 Slots per Wednesday (one Field hosts two games in a row, another hosts one), so 6 Teams play and 2 have a Bye. The app keeps no score.

- The app generates the Fixtures of a Season. Admin inputs: the Teams, the default Slots, Slot changes for a given Wednesday (add, remove or change a Field), and the first and last Wednesday.
- The app balances, in this order of priority:
  1. Byes: even between Teams, and never two in a row for one Team.
  2. Opponents: even, in cycles. Two Teams meet again only after each has met every other Team.
  3. Fields: even.
  4. Slots: even.
- The generated Fixtures are a draft that only Admins see, until an Admin publishes them. After that the app does not generate again.
- After publication, Admins edit by hand: change a Field, add or remove a Slot on a Wednesday, cancel a Wednesday. A cancelled Wednesday is not replayed and nothing is rebalanced.
- Admins see per-Team counts of opponents, Fields, Slots and Byes. The app warns, and does not block, when an edit makes an imbalance.
- Adherents see the published Fixtures.
- One iCal link covers all Championnat Interne Fixtures, for every 5-a-side player. It is shown to every Adherent. It has a random part and cannot be reset. There is no link per 5-a-side Team.

Detail: [Should the app build the Championnat Interne schedule?](https://github.com/chypriote/les-sportifves/issues/11)

## 8. FSGT Tournament

The 7-a-side Teams play Opponents in the FSGT Tournament.

- Each FSGT Tournament is one FSGT group of the FSGT website: an Admin creates it with its FSGT group number, a typed label (prefilled from the page heading, for example "Hiver 2026-27 · Mixte Réel A") and its Season. It starts unpublished; Adherents see only published Tournaments, Admins see all.
- Update: an Admin presses "Mettre à jour" on a Tournament and the app fetches the FSGT page itself. There is no paste. Nothing updates by itself. A failed fetch shows an error and keeps the old data and its date. If the FSGT site refuses the app's request, the build stops and asks Nico.
- The import creates or updates Fixtures for the games where one side is an association 7-a-side Team. A Fixture is the same game when it has the same Team, Opponent and home or away within the Tournament. It sets date, kick-off time, Field, home or away, Journée number and score. The first team on the line is the home team. It overwrites a typed score, never clears a score, and never sets postponed or cancelled: Admins do that by hand. A date moved by FSGT only updates the date. An EXEMPT line is a rest week for that Team.
- Other Games: the games between two other clubs, and the ranking, come in the same fetch. The list of Other Games and the ranking are stored on the Tournament and replaced at each update. An Other Game has a date, kick-off time, Journée number, the two clubs, a score and the forfeiting side. A club name is matched to an Opponent through its FSGT Alias (id first on the live page, then name); an unmatched name stays plain text and the app never asks about it. When an Admin later links an alias, the next update fixes the older games. The ranking is FSGT's table and the app counts nothing: its forfeit and tie rules apply. Columns: rank, Team, Pts, J, V, N, D, F, BP, BC, Diff. The update is all or nothing: if the page or the table is unreadable, the old Fixtures, Other Games, ranking and date stay. A backfilled Tournament gets its ranking and its Other Games from the archive page too (names only, matched to Opponents by name alias).
- Forfeit: FSGT marks it with "F" next to the forfeiting side (for example "0F - 5"). The Fixture stores which team forfeited and shows "Forfait" naming it, with the score home first.
- FSGT Aliases: a team or Field on the live page has an FSGT id; the archive pages give names only. The relation table maps aliases to a Team, an Opponent or a Field, many aliases to one record, shared by all Tournaments, and Admins edit it on the calendar page. An unknown id whose name is a known alias joins that record without a question. Any other unknown alias is asked once. If every line is readable and known, the import runs at once; otherwise the app shows only the unclear lines, asks, then imports.
- Backfill: a Tournament with "Saison passée" on is read from the archive page (`archive_cal.php?g=<id>`, dates written `09-10-2025`, names only, no Field, no time). On the first update the Admin ticks which names are the association's Teams. Those become archived past Teams (no Season, no players, not listed), or join an existing Team. Every other name becomes an archived Opponent, or joins an existing one. The import then runs without a preview. Admins run it once per Tournament, for any past Tournament on the archive pages.
- Fixtures belong to a Tournament, and the Tournament to a Season.
- A Fixture has: date, kick-off time, the association's Team, the Opponent, home or away, Field, status (scheduled, postponed or cancelled) and, once played, a score.
- Opponents: the Admin picks one from the list or adds one while entering a Fixture. Admins can rename, archive and delete Opponents. An Opponent page lists every Fixture against it, across Seasons; Adherents see it.
- Archive: an Admin archives an Opponent that is no longer played, and can unarchive it. An archived Opponent is hidden from the Opponent lists and from the Fixture form's picker, and shown in the Admin list only on request. Its Fixtures stay where they are, with the Opponent name linking to its page. Its page still opens by link, with an "Archived" mark, for the same audiences; Admins see an Unarchive button there. To enter a Fixture against an archived Opponent, an Admin unarchives it first. Delete is allowed only when the Opponent has no Fixture. There is no merge and no bulk move of Fixtures.
- An away Field has a name and an address only.
- The import fills the score; Admins can also type it. Captains do not edit Fixtures.
- Changes: an Admin edits the Fixture in place. A cancelled Fixture stays in the list with a "cancelled" mark. A postponed Fixture stays with a "postponed" mark and a note. When FSGT sets the new date, the Admin sets it on the same Fixture and puts the status back to scheduled. The app sends no email about changes.
- Each 7-a-side Team has one iCal link, shown to its Captains and to Admins. A Captain shares it with the players. The link has a random part and cannot be reset.
- Page "Calendrier foot à 7": one card per Journée of a Tournament, with date, time, Field name, the two teams, the score when played, the Other Games (grey, no score pill) and "Repos" for a rest week. A foldable "Classement" card shows the ranking, open by default. It has a Tournament selector, opening on the latest published Tournament that has a game of the viewer's Team, else the latest. A filter lists "Toutes les équipes" and the association's 7-a-side Teams; the viewer's own Team is underlined. "Mis à jour le" shows the date of the last import or edit. Any signed-in Adherent can open the page; the sidebar link shows only for 7-a-side players and Admins. Admins also create Tournaments, press "Mettre à jour", switch "Publié", and edit the relation table on the same page. A Tournament with no data shows "Pas encore de calendrier".
- The Match Sheet stays on paper. The app only gives the 7-a-side Captain the Licence names and numbers (part 5).

Detail: [How do Admins enter the 7-a-side FSGT Fixtures each semester?](https://github.com/chypriote/les-sportifves/issues/22)

## 9. Monday Sessions

A Monday Session has more players than places. A Session Lead registers the people who want to play, then invites some of them.

- The app creates one Monday Session for each Monday of the Season. An Admin can cancel one. A Draft Season has none.
- **Registration**: a Session Lead or an Admin puts Adherents of the current Season on the Session's registered list. Adherents do not register in the app. There are no guests. The app sends no message.
- The registered list is ordered:
  1. people registered but not invited at the last held Session (a cancelled Session does not count);
  2. fewest Monday Sessions attended this Season;
  3. earliest registration.
- **Invitation**: the Session Lead invites people from the list, by default 15. An Admin can change the default. The "Remplir" button ticks that many people from the registered list, alternating women and men along the registration order (non-binary women count as women, non-binary men as men). When one gender runs out, the rest come from the other, in order. A person with no gender is ticked last. The Session Lead can change the number for one Session and pick or drop anyone by hand. Every person on the lists shows a gender mark (♀ ♂), and each list shows a women/men tally.
- **Attendance**: the Invitation list is the attendance record. A Session Lead or an Admin can edit it at any time, for past Sessions too, to add a person who came without an Invitation or to remove a person who did not come.
- **New Season**: counts restart each Season. The first Session of a Season uses the previous Season's counts and the previous Session's priority.
- A Session holds: date, registered list, Invitation list, one free-text note, and who saved it and when. Any Session Lead can edit any Session; the last save wins.
- Who sees what:
  - Adherents: the Invitation list (short form) and the note.
  - Session Leads and Admins: also the registered list, its order and the counts.
  - Admins: also each Adherent's count, and past Seasons.
- The counts are used for the order above and for nothing else.

Detail: [How does a Session Lead record Monday Session attendance?](https://github.com/chypriote/les-sportifves/issues/21)

## 10. Sunday Tournaments

- The app creates one Sunday Tournament on the first Sunday of each month of the Season. An Admin can move or cancel one.
- Every Sunday Tournament is played on the same Field. An Admin picks that Field once, in a setting, among the Fields the association uses. Upcoming Sunday Tournaments follow the setting; past ones keep the Field they had. A Sunday Tournament has no Field input. The app blocks the delete of a Field that a Sunday Tournament uses.
- Each Sunday Tournament has two HelloAsso forms, new every month. An Admin links them by pasting the HelloAsso link of each form, not a slug. The app accepts only a link that looks like a HelloAsso form and rejects any other text; it reads the form's identity from the link.
  - Form 1, registration: women pay there; men join the Sunday Tournament Wait List there for free. Adherents and non-Adherents use the same form.
  - Form 2: the men's payment form.
- Place limits stay in HelloAsso. The app keeps no place count.
- For an Adherent, Non-binary woman follows the women rule and Non-binary man follows the men rule.

### Sunday Tournament Wait List

In this part, "Wait List" means the Sunday Tournament Wait List. The Membership Wait List is in part 4.

- Less than a week before the Sunday Tournament, an Admin types how many men to invite. The app proposes them in this order:
  1. men on the previous Sunday Tournament's Wait List who were not picked;
  2. fewest Sunday Tournaments in the current Season (the first Sunday Tournament of a Season uses the previous Season's counts);
  3. earliest registration.
- The Admin edits the list and confirms. The app emails each invited man the link to form 2.
- When a man does not pay, an Admin removes him and invites the next one by hand. There is no automatic deadline.
- Only Admins see the Wait List. A man sees no state in the app; he gets the invitation email.

### Tournament Participations

- A Tournament Participation is a person who paid on form 1 or form 2. The app imports the Payments from HelloAsso and matches people by email. An Admin can edit the list by hand.
- The app handles no payment outside HelloAsso and no attendance check on the day.
- A Tournament Guest is known by name and email. One email is one person, so the history stays when a Tournament Guest becomes an Adherent. A Tournament Guest has the Visitor view.
- Adherents see who took part. Admins also see the linked Payment.
- Form 1 asks two more things, for women and for men on the Wait List: the **level** (Débutant, Intermédiaire or Confirmé) and **who they must play with** (free text, optional). The app reads both from the form 1 answer, matched by email, and copies them to the person's Tournament Participation. Form 2 asks neither. Admins can edit both on the Participation. Only Admins see them.

### Sunday Teams

- An Admin builds the Sunday Teams of the day from the Tournament Participations. Each person is in one Sunday Team. Only Admins see Sunday Teams.
- The Admin picks 4 or 5 Sunday Teams for each Sunday Tournament. The default is 4. When the Admin goes from 5 to 4, the people of the removed team go to "Sans équipe".
- The Admin moves people between Sunday Teams, and to and from "Sans équipe", by drag and drop. The app never builds Sunday Teams by itself.
- Each person shows their level and their "who they must play with" text. The app keeps no number per level and shows no sum or count of levels per team: a Sunday Team has 5 or 6 people and the Admin counts by eye.

Detail: [How do Sunday Tournament participations and their payments work?](https://github.com/chypriote/les-sportifves/issues/12)

## 11. Open Events and the Association Calendar

- Admins create and edit Open Events. An Open Event has a name, a date, a time, a description, an address and a list of links.
- The address is one required free text that an Admin types. An Open Event has no Field. The app does no check and shows the text as typed. Only Adherents see it; it is not on the feed.
- The links have no limit. Each has a label and a URL. An Admin adds, removes and orders them. They show at the bottom of the event card.
- The Association Calendar is an iCal feed that the app builds from its data: the Sunday Tournaments and the Open Events. A Sunday Tournament has its date, time, Field name and address, and its registration link. An Open Event has its name, date, time and description, with its links at the end of the description, one per line, as "label : URL"; it has no location. The feed shows no names of people and no Teams.
- The feed is public. Any person can add it to Google Calendar or to a phone. The app does not display a calendar.
- Monday Sessions, the Championnat Interne and the FSGT Tournament are not on the Association Calendar.
- The association's Google calendar stops. The feed is the only association calendar. Google Calendar can subscribe to the feed by its address; Admins tell the followers of the old calendar to add it.

Detail: [What do the public pages contain?](https://github.com/chypriote/les-sportifves/issues/14)

## 12. Fields

- A Field the association uses has: name, address, one or both Formats, description, an optional shoe advice, Google Maps link, a photo guide (ordered photos with captions) and photos of the Field. An away Field has a name, an address and an optional shoe advice only. An away Field has no page; its shoe advice shows on the Fixture.
- A shoe advice is a record shared by many Fields, away Fields included: a name, a text and a picture. Only the French name is required. An Admin creates, edits and deletes the records and picks one for each Field, or none. Editing a record changes it on every Field that uses it. The Field page shows it as a card; an Adherent sees the card and cannot edit it.
- An Admin can delete a shoe advice that Fields use. The confirm step lists those Fields. After the delete, they have no shoe advice.
- Admins edit all of it. Admins set the order of the Fields by hand; every Adherent sees the Fields in that order.
- Adherents see the Field pages. Visitors see only the name and address of a Field, on a Sunday Tournament.

Detail: [What do the public pages contain?](https://github.com/chypriote/les-sportifves/issues/14)

## 13. Public Page and Adherent Page

### Public Page (every Visitor)

- One page. Version 1 is the old Strikingly main site, moved as it is: same sections, order, text and images. The inventory is in [`research/8-strikingly.md`](../research/8-strikingly.md). The newsletter section and the Instagram feed are removed.
- "Join" buttons link to the Season's HelloAsso membership form, which an Admin sets per Season.
- At the bottom: the contact form and the link to the Association Calendar feed.
- Contact form: name, email, message, with Cloudflare Turnstile against spam. The app emails the message to one address that an Admin sets. The app does not store the message.
- No analytics and no cookie banner. The only cookie is the sign-in cookie.

### Adherent Page (signed-in Adherents)

- Version 1 is the old Adherent site, moved as it is: insurance, volunteers, statutes. Its calendar links are removed. Its contact form is the one on the Public Page.
- The Règlement is not on this page. It lives on its own page, `/reglement`, so it can be shared by link; the Adherent Page links to it.

### Règlement page (signed-in Adherents)

- Three tabs: the association's rules, the foot à 5 rules, and the FSGT foot à 7 documents.
- The association and foot à 5 tabs show rules in groups. Groups are lettered and rules numbered in order in each tab, so people can cite "règle 8".
- The foot à 7 tab lists the FSGT documents, each a PDF with an "Ouvrir le PDF" button.
- Admins edit the rules as text, and add or remove foot à 7 documents.

### Sections

- Both pages are made of Sections. Admins add, edit, move and remove Sections.
- Section kinds: hero, text, text with image, blocks list, press quotes, FAQ, video, buttons, contact form.
- Admins edit the text, images, button labels and links.

Detail: [What do the public pages contain?](https://github.com/chypriote/les-sportifves/issues/14), [List what the Strikingly site contains](https://github.com/chypriote/les-sportifves/issues/8)

## 14. Languages and emails

- French is the default and has no prefix in the web address. English is under `/en/...`. A "FR | EN" switcher is in the page header. The app sets no language cookie and does not read the browser language.
- App texts (buttons, labels, error messages) are in two files in the code. Only a developer edits them.
- Texts that Admins type (Sections, Field description, shoe advice name and text, photo captions): French is required, English is optional.
- When an English text is missing, the page shows the French text.
- Team names and event names have one value, with no translation. Dates follow the page language.
- Emails (sign-in, Sunday Tournament payment link, contact form) are in French only. Each email that an Admin triggers has a "copy text" option, so the Admin can send an English version by hand. The app stores no language per person.

Detail: [How are the app's own French and English texts kept and edited?](https://github.com/chypriote/les-sportifves/issues/23)

## 15. Access matrix

"Adherent" rights apply to Captains, Session Leads and Admins too. Every edit is Admin only, unless the row says otherwise. "—" means no access.

| Data | Visitor | Adherent | 5-a-side Captain | 7-a-side Captain | Session Lead | Admin |
|---|---|---|---|---|---|---|
| Public Page, Association Calendar feed | See | See | | | | Edit |
| Adherent Page, Field pages | — | See | | | | Edit |
| Adherent list | — | Short form | + full phones of own Team players and of 5-a-side Captains | | | All fields, edit |
| Own record, own Licence, own Payments | — | See; sends Change Requests | | | | Edit |
| Change Requests | — | Creates; sees own and their state | | | | Sees all, marks done |
| Admin Notes | — | — | — | — | — | See, write |
| Licences | — | Own only | | Names and number of all | | Import, edit |
| Photos, Health Questionnaires, Medical Certificates | — | Own only | | | | Upload, see all |
| Payments | — | Own only | | | | See, edit |
| Teams and players | — | See, current Season | | | | Edit |
| Championnat Interne Fixtures | — | See, once published; the iCal link | | | | Generate, edit |
| FSGT Fixtures, scores, Opponents | — | See | | + the Team's iCal link | | Edit |
| Monday Sessions | — | Invitation list (short form) and note | | | Registers, invites, edits the lists and the note; sees the order and counts | Same, + cancel, + each Adherent's count |
| Sunday Tournaments | Dates and Fields, on the feed | Who took part | | | | Edit; Wait List, Payments, Sunday Teams |
| Open Events | On the feed | See | | | | Edit |
| Vault (Shared Logins) | — | — | — | — | — | See, edit, reveal passwords |
| Past Seasons, Draft Season, "Not renewed" list, Membership Wait Lists | — | — | — | — | — | See, edit |

## 16. Platform, accounts and hand-off

- The app runs on one Cloudflare account that the association owns: Workers serve the pages and the app, D1 holds the data, R2 holds photos and documents, Email Sending sends the sign-in emails from an address on the association's domain. The app code checks the access rules.
- Budget: about $60 per year (Workers Paid) plus the domain.
- The Cloudflare account is on a dedicated association email address that is not on the new domain. At least 2 Bureau members are Super Administrators with their own logins and 2FA.
- HelloAsso: the organisation is in the association's name, with at least 2 Bureau members as administrators. The API key lives in the Cloudflare Worker secrets.
- The app does not connect to Mailchimp (newsletters) or to FSGT.
- Domain: a `.fr` name if possible, a `.com` name if not, paid by the association, with auto-renew. If Cloudflare cannot register the `.fr` name, another registrar holds it and the DNS stays on Cloudflare.
- Email addresses: Google Workspace for Nonprofits if the association is eligible, else Cloudflare Email Routing (`contact@` and `bureau@` forwarded to 2 or more Bureau members). The contact form goes to `contact@`.
- `docs/handover.md` lists every account, its owner role, who holds its login, and the steps to add or remove a person. The repository never holds a password. For a service in the Vault, the file says "in the Vault". It also holds the step to change every Shared Login password (part 19). At least 2 Super Administrators keep a copy of the Vault key in their own password manager; the file says who holds it and never the key. At each Season start, the Bureau checks that every account has 2 current owners.

Detail: [Which platform and sign-in method do we choose?](https://github.com/chypriote/les-sportifves/issues/10), [Which accounts does the association own, and how do they pass on?](https://github.com/chypriote/les-sportifves/issues/25)

## 17. Not in version 1

- Payment in the app.
- Scores for the Championnat Interne and the Sunday Tournaments.
- Instagram feed and newsletter on the site.
- New content for the Public Page and the Adherent Page.
- Emails or messages about Monday Sessions and Fixture changes.
- Adherents who register themselves for a Monday Session.
- A Captain who asks an Admin for access to Licences.
- A reset of a Team's iCal link.
- The move of the code to a GitHub organisation of the association.

## 18. To check before the build

- On a real form 1 of a Sunday Tournament: that the price option tells women from men.
- If the association is eligible for Google Workspace for Nonprofits.
- If Cloudflare can register the `.fr` name.
- Who holds the FSGT login, and which Mailchimp plan the association has.

## 19. Vault

The Vault is the list of Shared Logins that Admins keep for services where the association has one login that several people use. It is built after version 1.

- A Shared Login holds: service name, link, username, password and one free-text note.
- Only Admins see and edit the Vault. Captains, Session Leads and Adherents do not see it.
- The Vault is for a service with one shared login. The first ones are the shared Gmail address, the domain registrar (OVH Cloud), Mailchimp and Strikingly. Strikingly stays in the Vault, with a note, as a record that the service existed after the new site replaces it. A service where each Admin has a personal login (Cloudflare, HelloAsso, FSGT) stays out. Any Admin adds a Shared Login for any other service; the list of services is not fixed.
- The app encrypts each password with a key kept as a Worker secret. The app never shows the key.
- "Show" and "Copy" need no extra sign-in. An open Admin session shows every password. The association accepts this risk.
- Each Shared Login shows its last change (who and when), the last reveal of each Admin, and the number of reveals this month. A reveal is a Show or a Copy. There is no maximum.
- The Vault is one page, `/admin/vault`: the list, the add form and the edit form open on that page. There is no page per Shared Login.
- Rollback: each edit of a Shared Login keeps the version it replaced (every field, the password encrypted). An Admin can restore that version, with "Restore", for one hour after the edit. Restore makes a new change with its own author and time; it reveals nothing. After the hour, the app deletes the old version; only the last change stays.
- Delete hides the Shared Login after a confirm step. It moves to a "Deleted" section of the Vault, where any Admin can restore it for 30 days, with its reveal log. A deleted Shared Login cannot be shown or copied. After 30 days it goes for good, with its versions and its reveal log. A scheduled job does not do this: the app deletes the expired ones when an Admin opens the Vault.
- The app keeps no list of passwords to rotate. The step is written in `docs/handover.md`: when an Admin leaves, and when passwords are loaded from WhatsApp, an Admin changes every Shared Login password.

Detail: [Admin password Vault](https://github.com/chypriote/les-sportifves/issues/104)
