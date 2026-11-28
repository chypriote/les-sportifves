# Ticket #7: What does FSGT provide for Licences and the Match Sheet?

Researched 2026-11-28 from FSGT primary sources only. Facts and limits, no decisions.

## Short answer

| Question | Finding |
|---|---|
| What is on a Licence (number, validity, photo, medical certificate)? | Not published. fsgt.org never describes the content of a licence. The only licence fact found is in an FSGT rulebook: a licence must be presented with a photo ID. |
| Can a club look up or export its Licences? | Not documented publicly. FSGT has two online areas (monespace, extranet) but no public page describes a lookup or export feature. |
| What does the Match Sheet ask for? Paper or online? | Only the national cup (Coupe Delaune) sheet is public: paper, with a licence number per player. No Paris or Ile-de-France foot a 7 championship sheet could be read. |
| Are Fixtures published in an importable form? | Nothing found. No public calendar feed, export or API is documented. |

Main limit: the Paris football a 7 championship is run through the Ile-de-France football site (www.footfsgtidf.org). Its robots.txt blocked my fetch tool, so its rules, sheet and calendars were **not read**. See "Not found".

## 1. The Licence

### What FSGT says it is
- A single omnisport licence for adults, young people and children, valid for "toutes les activités proposées", at the home club or another affiliated club. Source: https://www.fsgt.org/affiliation/licence-omnisports/
- The same page does **not** mention a licence number, validity dates, a photo, a digital or card format, or any way for clubs to retrieve licences. It sends readers to the local departmental committee for exact prices.
- Fees are "pour la saison sportive 2026/2027 et pour l'annee civile 2027". No fixed start or end date is stated. Source: https://www.fsgt.org/wp-content/uploads/2026/06/FSGT-TarifsAdhesion-26-27-siteinternet.pdf
- That price list does not mention a licence card, a licence number or a digital licence. It marks individual licences "HORS ASSURANCE". Optional accident cover is 4.20 EUR extra. Accueil & Decouverte cards (4 months) and Carte Initiative Populaire (1 to 3 days) are not sports licences.

### Photo
- No FSGT page describes a photo on the licence.
- Rulebooks instead require a **photo ID shown with the licence**. Foot a 7 national code, section 1.1: "Chaque licence est presentee avant le premier match, accompagnee d'une piece d'identite avec photo obligatoire"; student card and carte vitale accepted. Source: https://www.fsgt.org/wp-content/uploads/2022/11/Code-NFA7_v21_05.pdf (same wording in https://www.fsgt.org/wp-content/uploads/2025/09/LE-CODE-DU-FOOT-A7.pdf).
- Coupe Delaune 2026-27 rules: everyone on the sheet shows licence and photo ID; ID copies refused; the France Identite app accepted; checks by referees or federal delegates. Source: https://www.fsgt.org/wp-content/uploads/2022/11/2026_10_04-Reglement-Sportif-Coupe-de-France-FSGT-Auguste-Delaune_Octobre-2026-1.pdf
- Note: these are national rules (a national foot a 7 event and a national cup). They are not proof of the Paris championship's rules.

### Medical certificate
- First licence or renewal: most people fill a yearly health questionnaire (adult and minor versions) and keep it. A certificate is needed only if at least one answer is yes. The club receives a signed attestation that every answer was negative. Source: https://www.fsgt.org/affiliation/certificat-medical-non-contre-indication/ (the page text is labelled 2023/2024 season; also summarised at https://www.fsgt.org/certificat-medical/).
- Activities with particular constraints always need a certificate, dated under one year and naming the activity (same pages). Football is not named as such on the pages read.
- A certificate must be dated under one year before the licence request, or before the event for competitions (same pages).
- Not stated: whether the certificate or attestation is recorded on the licence itself, or whether the club or committee checks it.

### Validation date
- Coupe Delaune: "La licence FSGT doit etre validee par le comite au plus tard le 30 NOVEMBRE de la saison en cours" (Delaune rules URL above).
- Foot a 7 national code section 1.1: a team needs at least 12 annual omnisport licences, registered by 31 January. Seasonal (4 month) and Initiative Populaire cards do not count (Code URL above).

### Licence number
- No public page found explains the format of the licence number. It does appear as a field on the match sheet (below).

### Lookup or export for clubs
- Public entry points only: "Prise de licence" at https://monespace.fsgt.org/auth/login and club affiliation or re-affiliation at https://extranet.fsgt.org/auth/login (linked from https://www.fsgt.org/ and https://www.fsgt.org/affiliation/licence-omnisports/).
- No public page describes a club roster view, licence lookup, CSV or PDF export, or API. The licence pages state no club retrieval method. The Delaune rules do not mention verification through monespace or the extranet. These areas need a login, so their features cannot be checked from public sources. Ask the departmental committee (Paris: https://www.fsgt75.org, contact@75.fsgt.org, 01 40 35 18 49, listed at https://www.fsgt.org/annuaire-des-comites/).

## 2. The Match Sheet

### National cup sheet (the only sheet model found publicly)
Source: https://www.fsgt.org/wp-content/uploads/2023/12/2023_12_24-Modele-Delaune.pdf (linked from https://www.fsgt.org/activites/football/; the file is dated 2023-12-24, so it may differ from the current model).
- Paper form, filled by hand, then scanned ("scanner recto-verso et envoyer par mail").
- Fields: score (figures, letters, penalties); round, match number, venue, date, kick-off; both teams and their committee; per player: shirt number, surname and first name, **licence number**, role code (NP did not play, CAPT1 captain, GDB1 goalkeeper); team officials; referees and delegates with licence numbers; sanctions (minute, card B/J/R, club, name, licence number, reason); events; signatures of both captains and officials.
- No photo field.
- Delaune rules: both teams fill it before and after the match; each team sends it to the national football commission within 48 hours; if a federal delegate attends, one sheet is enough. The rules do not say whether the sheet is paper or online (Delaune rules URL above).
- National football contact: cfafootball@fsgt.org (https://www.fsgt.org/activites/football/).

### Foot a 7 autoarbitre (national code)
- The national foot a 7 code (rules section 1.2): 7 players per side with a goalkeeper; unlimited rolling substitutions; under 5 players is a forfeit (0-5); under 9 players, or an unqualified player found at checks, means the team is downgraded. Sources: Code URLs above.
- The code does not mention a feuille de match, who fills it, or how results are reported. It says "Le match ne donne qu'un score" (section 7.2). Note that this code describes the national gathering format, not a Paris semester championship.

### Paris championship
- The FSGT Paris page says five departmental committees run foot a 7 championships (+17, +30, +35, women, mixed), self-refereed, 30 minute halves, 5 rotating substitutes, season of 3 to 8 months. Source: https://www.fsgt75.org/activite-sportive/football/foot-auto-arbitre-a-7/
- That page has no match sheet, licence rules, calendar or results. It says: "Toutes les informations et inscriptions sont disponibles sur le site dedie au football FSGT en IDF" (https://www.footfsgtidf.org/).

## 3. Fixtures in an importable form
- No public page read offers a calendar export (iCal, CSV, API) or says in what form Paris foot a 7 fixtures are published.
- fsgt.org publishes the Coupe Delaune calendar as dates per round (https://www.fsgt.org/activites/football/) and results as PDF bulletins (https://www.fsgt.org/2026/11/09/football-les-bulletins-de-la-coupe-auguste-delaune-2026-2027/). That is the national cup, not the Paris championship.
- The Paris championship calendar is presumably on footfsgtidf.org, which could not be read (see below).

## Not found / limits
- **footfsgtidf.org** (Ile-de-France football site, and its rules PDF https://www.footfsgtidf.org/telecharge/REG_F7_DF.pdf, titled "Projet Code du ... foot a 7") returned "robots_disallowed" to my tool. Someone with a browser should read it: it is the most likely source for the Paris match sheet, whether sheets are paper or online, licence checks and the calendar.
- Licence content (number format, validity dates, photo, card or digital): not published on fsgt.org.
- Club lookup or export of licences: not documented publicly; likely behind a login.
- Paris match sheet model, fixture feed: not found.
- Questions to put to the Paris committee or the IDF football commission: Is the match sheet paper or online? Is a licence number required per player, and may players be listed who are not yet validated? Can a club export its licence list from the extranet? How are fixtures published?
