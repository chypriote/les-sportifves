# Les Sportif.ve.s

The association's app: its public website and the place where the association keeps its adherents, teams and games.

## People

**Adherent**:
A person with a Membership for a Season. The person stays the same record from one Season to the next. Adherents do not register themselves; the association already has their email address. One email belongs to one Adherent only.
_Avoid_: Member, user, player

**Admin**:
A person who can see every detail and edit the association's data. The Admin role does not depend on a Season. The association calls this group the Bureau.
_Avoid_: Bureau (in the app), moderator

**Captain**:
An Adherent who leads a Team and plays in it. A 7-a-side Team can have two Captains with the same rights; a 5-a-side Team has one. A person can be Captain of several Teams. A 7-a-side Captain fills the Team's Match Sheet and sees the Licences of all Adherents.
_Avoid_: Manager, coach

**Session Lead**:
An Adherent who registers people for Monday Sessions, invites them, and keeps the Invitation list. Session Leads are not Admins.
_Avoid_: Moderator, organiser

**Change Request**:
A message in which an Adherent asks the Admins to change their own data. Adherents do not edit their data themselves.
_Avoid_: Ticket, edit request

**Admin Note**:
A free-text comment an Admin writes about a person, Adherent or Tournament Guest, with the date and its author. Only Admins see it. It stays with the person across Seasons.
_Avoid_: Comment, remark

**Visitor**:
A person who is neither an Adherent of the current Season nor an Admin, signed in or not. A Visitor sees only the public pages. Former Adherents are Visitors.
_Avoid_: Guest, user

## Seasons and money

**Season**:
The association's year, named by its years (for example 2026-27). Adherents, Teams and Payments belong to one Season.
_Avoid_: Year

**Draft Season**:
The next Season while Admins prepare it: Teams, players, roles, Fixtures and Licences. Only Admins see it. It becomes the current Season when an Admin publishes it.
_Avoid_: Next year, pending Season

**Licence**:
A person's FSGT licence, known by its licence number and valid between two dates. Its names can differ from the person's. A Licence counts for a Season when its dates cover it.
_Avoid_: Card, membership

**Membership**:
An Adherent's registration for one Season. An Admin decides it; a Membership can end before the Season ends. It has the Formats the person paid for: 5-a-side, 7-a-side, both or none (a simple membership).
_Avoid_: Subscription, registration, adhesion

**Team Preference**:
What an Adherent asks for at registration about where to play: a Team, or players to play with. Admins read it when they form Teams.
_Avoid_: Wish, request

**Régularité**:
How often a 5-a-side player can come on Wednesdays: "Tout le temps", "Régulièrement", "Une fois sur deux", "De temps en temps" or "Rarement". The Adherent answers in the HelloAsso membership form, for one Season. Admins read it when they form 5-a-side Teams.
_Avoid_: Attendance rate, assiduité

**Player Level**:
How well an Adherent plays, as a number from 1 (grand débutant) to 5 (confirmé). The Adherent answers in the HelloAsso membership form, for one Season. Admins read it when they form Teams. It is not the Level of a Sunday Tournament.
_Avoid_: Level (alone), rank, skill

**Health Questionnaire**:
The document in which an Adherent answers the health questions, for one Season. It tells whether the Adherent needs a Medical Certificate.
_Avoid_: Health form, questionnaire de santé (in code)

**Medical Certificate**:
The document that shows an Adherent may play football, for one Season, with a validity date. An Adherent needs one only when their Health Questionnaire says so.
_Avoid_: Certificat médical (in code), health form

**Membership Fee**:
The yearly amount an Adherent pays to join the association for a Season.
_Avoid_: Subscription, dues

**Payment**:
An amount a person paid, either for a Membership Fee or for a Sunday Tournament. The app imports it from HelloAsso with the name of the price. A manual Payment is one that an Admin types, for example a reimbursement with a negative amount.
_Avoid_: Transaction

**Unconfirmed Payment**:
A Membership Fee Payment that the one-time load of the association's Drive files made, with no HelloAsso number. It becomes valid when the HelloAsso import brings the same Payment.
_Avoid_: Draft Payment, pending Payment

## Teams and games

**Team**:
A named group of Adherents that plays one Format. A Team belongs to one Season, except a past Team that a backfill creates: it has no Season and no players, is archived and is not listed.
_Avoid_: Squad, roster

**Format**:
The size of a game: 5-a-side or 7-a-side.
_Avoid_: Type, category

**Monday Session**:
The association's weekly open football session on Monday. Adherents register through a Session Lead, who invites some of them. It has a note and the Invitation list. Admins can cancel one.
_Avoid_: Training, Monday game

**Monday Registration**:
A person that a Session Lead or an Admin puts on the list of people who want to play at one Monday Session. The list is ordered: people registered but not invited at the last held Monday Session first, then those who attended the fewest Monday Sessions this Season, then the earliest to register. The first Session of a Season uses the previous Season's counts.
_Avoid_: Sign-up, booking, Wait List

**Invitation**:
A Monday Registration picked to play at one Monday Session. The Invitation list is also the record of who attended; a Session Lead or an Admin can edit it at any time.
_Avoid_: Attendance, selection

**Championnat Interne**:
The association's own competition between its 5-a-side Teams: three games every Wednesday, one per Slot. No score is kept.
_Avoid_: Wednesday games, internal league, 5-a-side tournament

**Slot**:
A Field and a start time on a Wednesday of the Championnat Interne. One Field can have more than one Slot, one after the other.
_Avoid_: Time slot, spot, court

**Bye**:
A Wednesday on which a 5-a-side Team has no Fixture because there are more Teams than Slots can hold.
_Avoid_: Rest, day off

**FSGT Tournament**:
The semester-long FSGT competition where the association's 7-a-side Teams play Opponents. It is one FSGT group, known by its FSGT group number and a label an Admin types (for example "Hiver 2026-27 · Mixte Réel A"). It is published or not; Adherents see only published ones. Admins update its Fixtures from the FSGT website, or type them by hand. Each Team has a calendar link that its Captain shares with the players.
_Avoid_: League, championship, Tournament (alone)

**Fixture**:
One scheduled game: a date, a Field and the two teams that play. An FSGT Fixture also has a kick-off time, home or away, a status (scheduled, postponed or cancelled) and, once played, a score. A postponed Fixture keeps a note such as "to be played later". An FSGT Fixture also has a Journée number, and a forfeit records which team forfeited. A past Fixture can have no Field and no kick-off time.
_Avoid_: Match, game (alone)

**Other Game**:
A game of an FSGT Tournament between two clubs that are not the association's Teams. It is read-only, shown in grey on the calendar, and replaced at each update from the FSGT website. A club name matches an Opponent through its FSGT Alias, else stays plain text. It is not a Fixture.
_Avoid_: Fixture (it has no association Team), external game

**FSGT Ranking**:
The FSGT table of a Tournament (rank, Team, points, played, won, drawn, lost, forfeits, goals for and against, difference), read at each update and never computed by the app.
_Avoid_: Standings

**Field**:
Any place where the association plays, its own or not. A Field the association uses has one or both Formats; an away Field only has a name, an address and an optional shoe advice.
_Avoid_: Pitch, venue, stadium

**Shoe advice**:
A record with a name, a text and a picture that says which shoes to wear on a Field, away or not. Many Fields share one record. A Field can have none.

**Opponent**:
An external team that an association 7-a-side Team plays in the FSGT Tournament. Admins pick one from the list or add one while entering a Fixture; an import from the FSGT website or its archive can create one, archived when it comes from the archive. Its page lists every Fixture against it, across Seasons. Admins can rename, archive and delete Opponents. An archived Opponent is hidden from lists and pickers but its page still opens by link and its Fixtures stay.
_Avoid_: Adversary, external team, rival

**FSGT Alias**:
A name or an id that FSGT uses for a team or a Field (an id on the live page, a name in the archive). One record, a Team, an Opponent or a Field, can have many aliases. An import finds records through them and asks only about an alias it does not know.

**Match Sheet**:
The FSGT form a Captain fills for a game, listing the players and their Licences. Captains may list players lent from another Team.
_Avoid_: Feuille de match (in code), team sheet

**Sunday Tournament**:
A one-day tournament the association runs on the first Sunday of each month, open to Adherents and Tournament Guests. Women register directly; men join the Sunday Tournament Wait List. It is always played on the same Field.
_Avoid_: Tournament (alone), event

**Wait List**:
A list of people who wait for a place. There are two kinds: the Sunday Tournament Wait List and the Membership Wait List.
_Avoid_: Queue, reserve list

**Sunday Tournament Wait List**:
The men who asked to play one Sunday Tournament and wait for an invitation. Men not picked from the previous Sunday Tournament Wait List are invited first, then those with the fewest Sunday Tournaments this Season, then the earliest to register.

**Membership Wait List**:
The people who wait for a place in one Format for one Season, from a HelloAsso waiting list form. There is one list per Format. The earliest to register is first. An entry leaves the list when the person gets a Membership.

**Tournament Guest**:
A person who is not an Adherent and takes part in Sunday Tournaments.
_Avoid_: Guest (alone), external player, Visitor (for this meaning)

**Sunday Team**:
A 5-a-side group that an Admin forms for one Sunday Tournament from its Tournament Participations. It lasts one day.
_Avoid_: Team (alone), squad

**Open Event**:
A one-off event open to anybody, such as an open day. It has a typed address, not a Field, and a list of links. It is not a Monday Session or a Sunday Tournament.
_Avoid_: Event (alone), open session

**Association Calendar**:
The public calendar of the association: its Sunday Tournaments, with their Field, and its Open Events.
_Avoid_: Calendar (alone), agenda

**Level**:
How well a person plays, for a Sunday Tournament: Débutant, Intermédiaire or Confirmé. The person picks it in the form 1 entry. It has no number.
_Avoid_: Rank, skill, niveau (in code)

**Tournament Participation**:
A record that one person, Adherent or Tournament Guest, took part in one Sunday Tournament. A person takes part by paying. It carries the level and the "who they must play with" text that the person typed in the Wait List entry.
_Avoid_: Entry, registration

**Vault**:
The list of Shared Logins that Admins keep in the app. Only Admins see it.
_Avoid_: Password manager, safe

**Shared Login**:
One item of the Vault: the service name, a link, a username, a password and one free note, for a service with one login that several Admins use. Shows its last change, the last reveal of each Admin and the reveals of the month. A deleted one waits 30 days in the Vault before it goes for good.
_Avoid_: Account (alone), credential, shared credentials, password

## Website

**Public Page**:
The one page that every Visitor sees: who the association is, how to join, and how to contact it.
_Avoid_: Home page, landing page, main site

**Adherent Page**:
The page that only Adherents see, with the association's rules, insurance, volunteers and statutes.
_Avoid_: Adherent site, espace adhérent (in the app), private page

**Section**:
One part of the Public Page or the Adherent Page, such as a text, a list of questions or a video. Admins add, edit, move and remove Sections.
_Avoid_: Block, module, widget
