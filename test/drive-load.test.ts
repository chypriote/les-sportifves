import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, payments, people, seasonPrices, seasons } from "../app/db/schema";
import type { HelloAssoClient } from "../app/helloasso.server";
import { importPayments } from "../app/payments.server";
import { driveLoad, STATE_SQL, type DriveState } from "../scripts/drive-load/plan";
import { addCurrentSeason, addMembership, addPerson, db, resetDb } from "./harness";

// The headers of the member tabs and the wait list tabs, as in the association's file. Every row below is invented.
const HEADERS = [
  "Date de la commande",
  "Nom adhérent",
  "Prénom adhérent",
  "Tarif",
  "Montant tarif",
  "Date de naissance",
  "Nationalité",
  "Photo",
  "Adresse Email",
  "Numéro de téléphone",
  "Adresse",
  "Code Postal",
  "Ville",
  "Etais-tu adhérent.e lors de la saison 2025/2026?",
  "Quel est ton niveau de football ?",
  "A quelle fréquence penses tu être présent cette année pour les matchs de ton équipe?",
  "Souhaites-tu jouer dans une équipe et/ou avec des personnes en particulier? Si oui, merci de citer le nom de l'équipe et/ou de tes coéquipier.ère.s (Nous ferons de notre mieux pour satisfaire ta demande)",
  "J'atteste que chacune des rubriques du questionnaire de santé (https://www.formulaires.service-public.fr/gf/cerfa_15699.do) a donné lieu à une réponse négative.",
  "Colonne 1",
];
// The aggregate tab has "Genre" before "Nationalité".
const AGGREGATE_HEADERS = [...HEADERS.slice(0, 6), "Genre", ...HEADERS.slice(6)];

const FIVE = "Foot à 5 - femme et non-binaire - Tarif Early Bird";
const SEVEN = "Foot à 7 - Femme et non-binaire  - Tarif Early Bird";
const BOTH = "Foot à 5 + Foot à 7 - femme et non binaire - Tarif normal";
const SIMPLE = "Adhésion simple Les Sportif.ve.s - homme et non-binaire";
const WAIT = "Liste d'attente - Foot à 5 Hommes";

type Row = Record<string, string>;

const ada: Row = {
  "Date de la commande": "07/08/2026 14:03:22",
  "Nom adhérent": "LOVELACE",
  "Prénom adhérent": "Ada",
  Tarif: FIVE,
  "Montant tarif": "170",
  "Date de naissance": "7/3/1990",
  Nationalité: "Britannique",
  "Adresse Email": "Ada@Example.org",
  "Numéro de téléphone": "612345678",
  Adresse: "1, rue de l'Exemple",
  "Code Postal": "75011",
  Ville: "Paris",
  [HEADERS[14]]: " 3-intermédiaire : j'arrive à prendre la balle, lève la tête puis fais un choix",
  [HEADERS[15]]: "Régulièrement",
  [HEADERS[16]]: "Avec l'équipe des Exemples",
  [HEADERS[17]]: "Non",
};

const grace: Row = {
  "Date de la commande": "10/09/2026 09:00:00",
  "Nom adhérent": "Hopper",
  "Prénom adhérent": "Grace",
  Tarif: WAIT,
  "Montant tarif": "0",
  "Adresse Email": "grace@example.org",
};

const cell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

function csv(rows: Row[], headers = HEADERS) {
  return [headers, ...rows.map((row) => headers.map((h) => row[h] ?? ""))].map((cells) => cells.map(cell).join(",")).join("\r\n") + "\r\n";
}

type Tabs = { all?: Row[]; five?: Row[]; seven?: Row[]; simple?: Row[]; waitFive?: Row[]; waitSeven?: Row[] };

const files = (tabs: Tabs) => ({
  "adherents-tous.csv": csv(tabs.all ?? [], AGGREGATE_HEADERS),
  "adherents-foot-5.csv": csv(tabs.five ?? []),
  "adherents-foot-7.csv": csv(tabs.seven ?? []),
  "adherents-simples.csv": csv(tabs.simple ?? []),
  "attente-foot-5.csv": csv(tabs.waitFive ?? []),
  "attente-foot-7.csv": csv(tabs.waitSeven ?? []),
});

// What the script does, with the test database in place of wrangler.
async function load(input: Record<string, string>) {
  const state = {} as Record<string, unknown[]>;
  for (const [name, sql] of Object.entries(STATE_SQL)) state[name] = (await env.DB.prepare(sql).all()).results;
  const statements = driveLoad(input, state as DriveState);
  if (statements.length) await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
}

const stop = async (input: Record<string, string>) => {
  try {
    await load(input);
  } catch (error) {
    return (error as Error).message;
  }
  return "no stop";
};

const counts = async () => [(await db.select().from(people)).length, (await db.select().from(memberships)).length, (await db.select().from(payments)).length];

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason();
});

describe("Drive load: Adherents file", () => {
  it("makes the person, the Membership and the Unconfirmed Payment of a row", async () => {
    await load(files({ five: [ada] }));
    const [person] = await db.select().from(people);
    expect(person).toMatchObject({
      firstName: "Ada",
      surname: "LOVELACE",
      email: "ada@example.org",
      phone: "0612345678",
      gender: "woman",
      birthDate: "1990-03-07",
      nationality: "Britannique",
      address: "1, rue de l'Exemple",
      postalCode: "75011",
      city: "Paris",
    });
    expect(await db.select().from(memberships)).toMatchObject([
      {
        personId: person.id,
        seasonId: "2026-27",
        fiveASide: true,
        sevenASide: false,
        playerLevel: 3,
        regularity: "often",
        teamPreference: "Avec l'équipe des Exemples",
        registeredAt: "2026-08-07T12:03:22.000Z",
        medicalCertificateNeeded: true,
      },
    ]);
    const [payment] = await db.select().from(payments);
    expect(payment).toMatchObject({
      helloassoId: `unconfirmed:${payment.id}`,
      unconfirmed: true,
      personId: person.id,
      seasonId: "2026-27",
      amountCents: 17000,
      paidAt: "2026-08-07",
      priceName: FIVE,
      payerEmail: "",
      manualType: null,
      tournamentId: null,
    });
  });

  it("gives one Membership with both Formats and two Unconfirmed Payments to a person with two orders", async () => {
    const later = { ...ada, "Date de la commande": "20/08/2026 10:00:00", Tarif: SEVEN, "Montant tarif": "85", [HEADERS[14]]: "", [HEADERS[17]]: "Oui" };
    await load(files({ five: [ada], seven: [later] }));
    expect(await db.select().from(people)).toHaveLength(1);
    expect(await db.select().from(memberships)).toMatchObject([
      { fiveASide: true, sevenASide: true, playerLevel: 3, registeredAt: "2026-08-07T12:03:22.000Z", medicalCertificateNeeded: true },
    ]);
    const paid = await db.select().from(payments);
    expect(paid.map((p) => [p.priceName, p.amountCents, p.paidAt, p.unconfirmed]).sort()).toEqual([
      [FIVE, 17000, "2026-08-07", true],
      [SEVEN, 8500, "2026-08-20", true],
    ]);
  });

  it("reads the same order in two tabs as one Unconfirmed Payment, and its price name gives both Formats", async () => {
    const both = { ...ada, Tarif: BOTH, "Montant tarif": "265" };
    await load(files({ five: [both], seven: [both] }));
    expect(await db.select().from(memberships)).toMatchObject([{ fiveASide: true, sevenASide: true }]);
    expect(await db.select().from(payments)).toMatchObject([{ priceName: BOTH, amountCents: 26500 }]);
  });

  it("gives no Format to a simple membership, and reads a decimal amount with a comma", async () => {
    await load(files({ simple: [{ ...ada, Tarif: SIMPLE, "Montant tarif": "185,5", [HEADERS[17]]: "-" }] }));
    expect(await db.select().from(memberships)).toMatchObject([{ fiveASide: false, sevenASide: false, medicalCertificateNeeded: null }]);
    expect(await db.select().from(payments)).toMatchObject([{ amountCents: 18550 }]);
    expect(await db.select().from(people)).toMatchObject([{ gender: "man" }]);
  });

  it("keeps the Formats of each price name for the price ticks of the Season", async () => {
    await load(files({ five: [{ ...ada, Tarif: BOTH }] }));
    expect(await db.select().from(seasonPrices)).toEqual([{ seasonId: "2026-27", name: BOTH, fiveASide: true, sevenASide: true }]);
  });

  it.each([
    ["Homme", FIVE, "man"],
    ["Femme", SIMPLE, "woman"],
    ["Non-binaire", FIVE, "non_binary_woman"],
    ["Non-binaire", SIMPLE, "non_binary_man"],
  ])('takes the gender from "Genre" of the aggregate tab: %s with %s', async (Genre, Tarif, gender) => {
    await load(files({ all: [{ ...ada, Genre, Tarif }], five: [{ ...ada, Tarif }] }));
    expect(await db.select().from(people)).toMatchObject([{ gender }]);
    expect(await db.select().from(payments)).toHaveLength(1);
  });

  it("makes an Adherent of an aggregate row whose email is in no member tab", async () => {
    await load(files({ all: [{ ...ada, Genre: "Femme" }] }));
    expect(await counts()).toEqual([1, 1, 1]);
    expect(await db.select().from(memberships)).toMatchObject([{ fiveASide: true, sevenASide: false }]);
  });

  it("skips the empty rows and the total row", async () => {
    await load(files({ all: [{ ...ada, Genre: "Femme" }, {}, { "Date de naissance": "132" }], five: [{}, ada] }));
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it("fills the empty fields of a person who is in the app, and replaces none", async () => {
    await addPerson({ id: "ada", firstName: "A.", phone: "0100000000" });
    await load(files({ five: [ada] }));
    expect(await db.select().from(people)).toMatchObject([{ id: "ada", firstName: "A.", phone: "0100000000", birthDate: "1990-03-07", city: "Paris" }]);
    expect(await db.select().from(memberships)).toMatchObject([{ personId: "ada" }]);
  });

  it("leaves a Membership that the person already has, and adds the Unconfirmed Payment", async () => {
    await addPerson({ id: "ada" });
    await addMembership("ada", "2026-27", { teamPreference: "kept" });
    await load(files({ five: [ada] }));
    expect(await db.select().from(memberships)).toMatchObject([{ teamPreference: "kept", fiveASide: false }]);
    expect(await db.select().from(payments)).toMatchObject([{ personId: "ada", unconfirmed: true }]);
  });

  it("makes a person with no Membership of a wait list row", async () => {
    await load(files({ waitFive: [grace], waitSeven: [grace] }));
    expect(await db.select().from(people)).toMatchObject([{ firstName: "Grace", surname: "Hopper", email: "grace@example.org", gender: "man", phone: null }]);
    expect(await counts()).toEqual([1, 0, 0]);
  });

  it("adds nothing for a wait list person who is an Adherent", async () => {
    await load(files({ five: [ada], waitFive: [{ ...grace, "Adresse Email": "ada@example.org", "Prénom adhérent": "Other" }] }));
    expect(await counts()).toEqual([1, 1, 1]);
    expect(await db.select().from(people)).toMatchObject([{ firstName: "Ada" }]);
  });

  it("adds nothing on a second run", async () => {
    const input = files({ five: [ada, { ...ada, "Date de la commande": "07/08/2026 18:00:00" }], seven: [{ ...ada, Tarif: SEVEN }], waitSeven: [grace] });
    await load(input);
    const after = [await db.select().from(people), await db.select().from(memberships), await db.select().from(payments), await db.select().from(seasonPrices)];
    expect(after.map((rows) => rows.length)).toEqual([2, 1, 3, 2]);
    await load(input);
    expect([await db.select().from(people), await db.select().from(memberships), await db.select().from(payments), await db.select().from(seasonPrices)]).toEqual(after);
  });
});

describe("Drive load: stops before any write", () => {
  const good = { ...ada, "Adresse Email": "grace@example.org", "Prénom adhérent": "Grace", "Nom adhérent": "Hopper" };

  it.each<[string, Tabs, string]>([
    ["a row with no email", { five: [good, { ...ada, "Adresse Email": "" }] }, "adherents-foot-5.csv, line 3"],
    ["a misaligned row: the phone in the email column", { seven: [good, good, { ...ada, "Adresse Email": "612345678" }] }, "adherents-foot-7.csv, line 4"],
    ["a misaligned row: a gender as nationality", { waitFive: [{ ...grace, Nationalité: "Homme" }] }, "attente-foot-5.csv, line 2"],
    ["a misaligned row: a nationality as Genre", { all: [{ ...ada, Genre: "France" }], five: [good] }, "adherents-tous.csv, line 2"],
    ["one email with two names", { five: [good, ada], seven: [{ ...ada, Tarif: SEVEN, "Nom adhérent": "Byron" }] }, "adherents-foot-7.csv, line 2"],
    ["an order date that is no date", { simple: [good, { ...ada, "Date de la commande": "46241.58" }] }, "adherents-simples.csv, line 3"],
    ["an amount that is no number", { five: [good, { ...ada, "Montant tarif": "=265-79.5" }] }, "adherents-foot-5.csv, line 3"],
    ["a birth date that is no date", { five: [good, { ...ada, "Date de naissance": "31/02/1990" }] }, "adherents-foot-5.csv, line 3"],
    ["a level that is no level", { five: [good, { ...ada, [HEADERS[14]]: "Oui" }] }, "adherents-foot-5.csv, line 3"],
    ["a price that is no membership price", { five: [good, { ...ada, Tarif: WAIT }] }, "adherents-foot-5.csv, line 3"],
  ])("stops on %s, with the file and the line", async (_, tabs, where) => {
    expect(await stop(files(tabs))).toContain(where);
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it("counts the lines of a file with a line break inside a cell", async () => {
    expect(await stop(files({ five: [{ ...good, Adresse: "1 rue de l'Exemple\nBâtiment B" }, { ...ada, "Adresse Email": "" }] }))).toContain("adherents-foot-5.csv, line 4");
  });

  it("stops when a file is missing", async () => {
    const input: Record<string, string> = files({ five: [ada] });
    delete input["attente-foot-7.csv"];
    expect(await stop(input)).toContain("attente-foot-7.csv");
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it("stops when a file has not the columns of its tab", async () => {
    expect(await stop({ ...files({}), "adherents-tous.csv": csv([ada]) })).toBe('adherents-tous.csv, line 1, no column "Genre"');
  });

  it("stops when Season 2026-27 does not exist", async () => {
    await resetDb();
    expect(await stop(files({ five: [ada] }))).toContain("2026-27");
  });
});

describe("Drive load: with what the HelloAsso import left", () => {
  it("adds no Payment on a second run after the HelloAsso import completed the Unconfirmed Payment with another date", async () => {
    await load(files({ five: [ada] }));
    await db.update(seasons).set({ helloassoFormSlug: "adhesion-2026-27" });
    const client: HelloAssoClient = {
      listMembershipPayments: async () => [
        {
          id: "5001",
          amountCents: 17000,
          date: "2026-08-09",
          payer: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.org" },
          teamPreference: null,
          playerLevel: null,
          regularity: null,
          priceName: FIVE,
        },
      ],
      listEventPayments: async () => [],
      listEventRegistrations: async () => [],
    };
    await importPayments(env.DB, client, "2026-27");
    await load(files({ five: [ada] }));
    expect(await db.select().from(payments)).toMatchObject([{ helloassoId: "5001", unconfirmed: false, paidAt: "2026-08-09", amountCents: 17000 }]);
  });

  it("ticks the Formats of a price that the app has with no Format, and changes no price that has a tick", async () => {
    await db.insert(seasonPrices).values([
      { seasonId: "2026-27", name: FIVE },
      { seasonId: "2026-27", name: SEVEN, fiveASide: true, sevenASide: false },
    ]);
    const input = files({ five: [ada], seven: [{ ...ada, "Date de la commande": "20/08/2026 10:00:00", Tarif: SEVEN }] });
    await load(input);
    const ticks = async () => (await db.select().from(seasonPrices)).sort((a, b) => a.name.localeCompare(b.name));
    const after = await ticks();
    expect(after).toEqual([
      { seasonId: "2026-27", name: FIVE, fiveASide: true, sevenASide: false },
      { seasonId: "2026-27", name: SEVEN, fiveASide: true, sevenASide: false },
    ]);
    await load(input);
    expect(await ticks()).toEqual(after);
  });
});
