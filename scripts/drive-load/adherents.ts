// The Adherents file: the three Adherent tabs, the aggregate tab (for "Genre" and the Adherents in no Adherent tab)
// and the two wait list tabs.
import { playerLevelFromAnswer, regularityFromAnswer, type PlayerLevel, type Regularity } from "../../app/memberships.ts";
import type { Gender } from "../../app/people.ts";
import { EMAIL } from "../../app/sections.ts";
import { DriveLoadStop, fillEmpty, insert, PERSON_FIELDS, SEASON_ID, table, update, type Load, type Row } from "./load.ts";

export const ADHERENT_FILES = {
  all: "adherents-tous.csv",
  five: "adherents-foot-5.csv",
  seven: "adherents-foot-7.csv",
  simple: "adherents-simples.csv",
  waitFive: "attente-foot-5.csv",
  waitSeven: "attente-foot-7.csv",
};

const H = {
  orderedAt: "Date de la commande",
  surname: "Nom adhérent",
  firstName: "Prénom adhérent",
  price: "Tarif",
  amount: "Montant tarif",
  birthDate: "Date de naissance",
  nationality: "Nationalité",
  email: "Adresse Email",
  phone: "Numéro de téléphone",
  address: "Adresse",
  postalCode: "Code Postal",
  city: "Ville",
  playerLevel: "Quel est ton niveau de football ?",
  regularity: "A quelle fréquence penses tu être présent cette année pour les matchs de ton équipe?",
  teamPreference:
    "Souhaites-tu jouer dans une équipe et/ou avec des personnes en particulier? Si oui, merci de citer le nom de l'équipe et/ou de tes coéquipier.ère.s (Nous ferons de notre mieux pour satisfaire ta demande)",
  health:
    "J'atteste que chacune des rubriques du questionnaire de santé (https://www.formulaires.service-public.fr/gf/cerfa_15699.do) a donné lieu à une réponse négative.",
};
const GENRE = "Genre";

const GENRES = ["homme", "femme", "non-binaire"];

type Formats = { fiveASide: boolean; sevenASide: boolean };

// One row of a tab.
type Order = {
  row: Row;
  email: string;
  firstName: string;
  surname: string;
  priceName: string;
  amountCents: number;
  // UTC ISO date and time, and the Paris day.
  orderedAt: string;
  paidAt: string;
  genre: string;
  phone: string | null;
  birthDate: string | null;
  nationality: string | null;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  playerLevel: PlayerLevel | null;
  regularity: Regularity | null;
  teamPreference: string | null;
  medicalCertificateNeeded: boolean | null;
};

const stop = (row: Row, reason: string) => new DriveLoadStop(reason, row.file, row.line);

// "-" is an empty answer.
const orNull = (text: string) => (text && text !== "-" ? text : null);

const lower = (text: string) => text.toLowerCase();

// "7/3/1990", "07/03/1990" (day first) or "1990-03-07", with or without a time.
function dateParts(text: string): number[] | null {
  const m =
    /^(?<d>\d{1,2})\/(?<mo>\d{1,2})\/(?<y>\d{4})(?:\s+(?<h>\d{1,2}):(?<mi>\d{2})(?::(?<s>\d{2}))?)?$/.exec(text) ??
    /^(?<y>\d{4})-(?<mo>\d{1,2})-(?<d>\d{1,2})(?:[T\s]+(?<h>\d{1,2}):(?<mi>\d{2})(?::(?<s>\d{2}))?)?$/.exec(text);
  if (!m) return null;
  const parts = ["y", "mo", "d", "h", "mi", "s"].map((key) => Number(m.groups![key] ?? 0));
  const [y, mo, d, h, mi, s] = parts as [number, number, number, number, number, number];
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  const real = date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && date.getUTCHours() === h && mi < 60 && s < 60;
  return real ? parts : null;
}

const day = ([y, mo, d]: number[]) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// The file holds Paris time; the app stores UTC.
function parisToUtc([y, mo, d, h, mi, s]: number[]): string {
  const wall = Date.UTC(y!, mo! - 1, d, h, mi, s);
  const shown = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(wall));
  const part = (type: string) => Number(shown.find((p) => p.type === type)!.value);
  const paris = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return new Date(wall - (paris - wall)).toISOString();
}

// A French mobile number that lost its leading 0, or its "+", gets it back.
function phoneOf(row: Row): string | null {
  const text = orNull(row.get(H.phone));
  if (!text) return null;
  const digits = text.replace(/[\s.\-()]/g, "");
  if (!/^\+?\d{9,15}$/.test(digits)) throw stop(row, `phone "${text}" is not a phone number`);
  if (/^\d{9}$/.test(digits)) return `0${digits}`;
  if (/^33\d{9}$/.test(digits)) return `+${digits}`;
  return digits;
}

function order(row: Row): Order {
  const email = lower(row.get(H.email));
  if (!EMAIL.test(email)) throw stop(row, `no email in the column "${H.email}"`);
  const firstName = row.get(H.firstName);
  const surname = row.get(H.surname);
  if (!firstName || !surname) throw stop(row, "no first name or no surname");
  const ordered = dateParts(row.get(H.orderedAt));
  if (!ordered) throw stop(row, `order date "${row.get(H.orderedAt)}" is not a date`);
  const amount = row.get(H.amount).replace(/[\s€]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(amount)) throw stop(row, `amount "${row.get(H.amount)}" is not a number`);
  const born = orNull(row.get(H.birthDate));
  const birth = born ? dateParts(born) : null;
  if (born && !birth) throw stop(row, `birth date "${born}" is not a date`);
  const genre = row.get(GENRE);
  if (genre && !GENRES.includes(lower(genre))) throw stop(row, `"${GENRE}" is "${genre}": the row is misaligned`);
  const nationality = orNull(row.get(H.nationality));
  if (nationality && GENRES.includes(lower(nationality))) throw stop(row, `"${H.nationality}" is "${nationality}": the row is misaligned`);
  const answer = orNull(row.get(H.playerLevel));
  const playerLevel = playerLevelFromAnswer(answer);
  if (answer && !playerLevel) throw stop(row, `Player Level "${answer}" is not a Player Level`);
  const often = orNull(row.get(H.regularity));
  const regularity = regularityFromAnswer(often);
  if (often && !regularity) throw stop(row, `Régularité "${often}" is not known`);
  const health = orNull(row.get(H.health));
  if (health && !["oui", "non"].includes(lower(health))) throw stop(row, `health answer "${health}" is not Oui or Non`);
  return {
    row,
    email,
    firstName,
    surname,
    priceName: row.get(H.price),
    amountCents: Math.round(Number(amount) * 100),
    orderedAt: parisToUtc(ordered),
    paidAt: day(ordered),
    genre: lower(genre),
    phone: phoneOf(row),
    birthDate: birth && day(birth),
    nationality,
    address: orNull(row.get(H.address)),
    postalCode: orNull(row.get(H.postalCode)),
    city: orNull(row.get(H.city)),
    playerLevel,
    regularity,
    teamPreference: orNull(row.get(H.teamPreference)),
    // "Oui" says that every answer of the health questionnaire is negative.
    medicalCertificateNeeded: health ? lower(health) === "non" : null,
  };
}

const orders = (load: Load, file: string, headers = Object.values(H)) => table(load, file, headers).map(order);

// The Formats of a price, by its name. A name that is no membership price gives none.
function formatsOf(priceName: string): Formats | null {
  const name = lower(priceName);
  if (name.startsWith("foot à 5 + foot à 7")) return { fiveASide: true, sevenASide: true };
  if (name.startsWith("foot à 5")) return { fiveASide: true, sevenASide: false };
  if (name.startsWith("foot à 7")) return { fiveASide: false, sevenASide: true };
  if (name.startsWith("adhésion simple")) return { fiveASide: false, sevenASide: false };
  return null;
}

// "Genre" of the aggregate tab, else the price name. "Non-binaire" takes its side from the price name.
function genderOf(genre: string, priceName: string): Gender | null {
  const price = /femme/i.test(priceName) ? "woman" : /homme/i.test(priceName) ? "man" : null;
  if (genre === "femme") return "woman";
  if (genre === "homme") return "man";
  if (genre === "non-binaire" && price) return `non_binary_${price}`;
  return price;
}

// The rows by email, in the order of the files. One email with two names stops the load.
function byEmail(list: Order[]): Map<string, Order[]> {
  const groups = new Map<string, Order[]>();
  for (const o of list) {
    const group = groups.get(o.email) ?? [];
    const first = group[0];
    if (first && (lower(first.firstName) !== lower(o.firstName) || lower(first.surname) !== lower(o.surname))) {
      throw stop(o.row, `this email has another name in ${first.row.file}, line ${first.row.line}`);
    }
    groups.set(o.email, [...group, o]);
  }
  return groups;
}

const firstOf = <T>(rows: Order[], pick: (o: Order) => T | null): T | null => rows.map(pick).find((value) => value !== null) ?? null;

// The person of the rows: the one in the database with this email, else a new one. Gives the id.
function person(load: Load, rows: Order[], genre: string, fill: boolean): string {
  const first = rows[0]!;
  const fields = {
    phone: firstOf(rows, (o) => o.phone),
    gender: genderOf(genre, first.priceName),
    birth_date: firstOf(rows, (o) => o.birthDate),
    nationality: firstOf(rows, (o) => o.nationality),
    address: firstOf(rows, (o) => o.address),
    postal_code: firstOf(rows, (o) => o.postalCode),
    city: firstOf(rows, (o) => o.city),
  };
  const known = load.state.people.find((p) => p.email === first.email);
  if (known) {
    // Only the columns that are empty in the database and have a value in the file.
    const empty = Object.fromEntries(PERSON_FIELDS.map((key) => [key, known[key] == null ? fields[key] : null]));
    const update = fill && fillEmpty("people", known.id, empty);
    if (update) {
      load.statements.push(update);
      for (const key of PERSON_FIELDS) if (known[key] == null) known[key] = fields[key];
    }
    return known.id;
  }
  const id = crypto.randomUUID();
  load.statements.push(insert("people", { id, first_name: first.firstName, surname: first.surname, email: first.email, ...fields }));
  load.state.people.push({ id, email: first.email, ...fields });
  return id;
}

// A Payment of the person with this price name and amount is the Payment of the order, confirmed or not, whatever its date:
// the HelloAsso import replaces the date of an Unconfirmed Payment.
const paymentKey = (p: { personId: string | null; priceName: string | null; amountCents: number }) =>
  JSON.stringify([p.personId, p.priceName, p.amountCents]);

export function loadAdherents(load: Load) {
  if (!load.state.seasons.some((s) => s.id === SEASON_ID)) throw new DriveLoadStop(`Season ${SEASON_ID} does not exist`);
  const aggregate = orders(load, ADHERENT_FILES.all, [...Object.values(H), GENRE]);
  const inTabs = [ADHERENT_FILES.five, ADHERENT_FILES.seven, ADHERENT_FILES.simple].flatMap((file) => orders(load, file));
  const tabEmails = new Set(inTabs.map((o) => o.email));
  // An order that is in two tabs is one order.
  const seen = new Set<string>();
  const adherentOrders = [...inTabs, ...aggregate.filter((o) => !tabEmails.has(o.email))].filter((o) => {
    const key = JSON.stringify([o.email, o.priceName, o.amountCents, o.orderedAt]);
    return !seen.has(key) && seen.add(key);
  });
  for (const o of adherentOrders) if (!formatsOf(o.priceName)) throw stop(o.row, `price "${o.priceName}" is no membership price`);
  const adherents = byEmail(adherentOrders);
  const waiting = byEmail([ADHERENT_FILES.waitFive, ADHERENT_FILES.waitSeven].flatMap((file) => orders(load, file)).filter((o) => !adherents.has(o.email)));
  const genreOf = (email: string) => aggregate.find((o) => o.email === email && o.genre)?.genre ?? "";

  const paid = new Map<string, number>();
  for (const p of load.state.payments) paid.set(paymentKey(p), (paid.get(paymentKey(p)) ?? 0) + 1);

  for (const name of new Set(adherentOrders.map((o) => o.priceName))) {
    const { fiveASide, sevenASide } = formatsOf(name)!;
    const ticks = { five_a_side: fiveASide, seven_a_side: sevenASide };
    const known = load.state.prices.find((p) => p.name === name);
    if (!known) load.statements.push(insert("season_prices", { season_id: SEASON_ID, name, ...ticks }));
    // A price that the app has with no Format ticked gets the ticks of its name; a price with a tick keeps its ticks.
    else if (!known.fiveASide && !known.sevenASide && (fiveASide || sevenASide)) load.statements.push(update("season_prices", ticks, { season_id: SEASON_ID, name }));
  }
  for (const [email, unsorted] of adherents) {
    const rows = [...unsorted].sort((a, b) => a.orderedAt.localeCompare(b.orderedAt));
    const personId = person(load, rows, genreOf(email), true);
    if (!load.state.memberships.some((m) => m.personId === personId)) {
      const needs = rows.map((o) => o.medicalCertificateNeeded);
      load.statements.push(
        insert("memberships", {
          id: crypto.randomUUID(),
          person_id: personId,
          season_id: SEASON_ID,
          five_a_side: rows.some((o) => formatsOf(o.priceName)!.fiveASide),
          seven_a_side: rows.some((o) => formatsOf(o.priceName)!.sevenASide),
          player_level: firstOf(rows, (o) => o.playerLevel),
          regularity: firstOf(rows, (o) => o.regularity),
          team_preference: firstOf(rows, (o) => o.teamPreference),
          registered_at: rows[0]!.orderedAt,
          medical_certificate_needed: needs.includes(true) ? true : needs.includes(false) ? false : null,
        }),
      );
      load.state.memberships.push({ personId });
    }
    for (const o of rows) {
      const key = paymentKey({ ...o, personId });
      const left = paid.get(key) ?? 0;
      if (left) {
        paid.set(key, left - 1);
        continue;
      }
      const id = crypto.randomUUID();
      load.statements.push(
        insert("payments", {
          id,
          helloasso_id: `unconfirmed:${id}`,
          season_id: SEASON_ID,
          person_id: personId,
          amount_cents: o.amountCents,
          paid_at: o.paidAt,
          payer_email: "",
          payer_first_name: "",
          payer_surname: "",
          price_name: o.priceName,
          unconfirmed: true,
        }),
      );
    }
  }
  // A wait list row gives a person record only.
  for (const [email, rows] of waiting) person(load, rows, genreOf(email), false);
}
