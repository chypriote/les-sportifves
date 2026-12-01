import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getPublishedChampionnat } from "../app/championnat.server";
import { championnatFixtures, championnatPlans, championnatSlots, fields, memberships, people, sundayTournaments, teamPlayers, teams, tournamentParticipations } from "../app/db/schema";
import { driveLoad, STATE_SQL, type DriveState } from "../scripts/drive-load/plan";
import { addCurrentSeason, addMembership, addPerson, db, resetDb } from "./harness";

// The Adherents file with no row: the people of these tests are in the app before the load. Every row below is invented.
const ADHERENT_HEADERS = [
  "Date de la commande",
  "Nom adhérent",
  "Prénom adhérent",
  "Tarif",
  "Montant tarif",
  "Date de naissance",
  "Nationalité",
  "Adresse Email",
  "Numéro de téléphone",
  "Adresse",
  "Code Postal",
  "Ville",
  "Quel est ton niveau de football ?",
  "A quelle fréquence penses tu être présent cette année pour les matchs de ton équipe?",
  "Souhaites-tu jouer dans une équipe et/ou avec des personnes en particulier? Si oui, merci de citer le nom de l'équipe et/ou de tes coéquipier.ère.s (Nous ferons de notre mieux pour satisfaire ta demande)",
  "J'atteste que chacune des rubriques du questionnaire de santé (https://www.formulaires.service-public.fr/gf/cerfa_15699.do) a donné lieu à une réponse négative.",
];

const cell = (value: string) => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
const csv = (rows: string[][]) => rows.map((cells) => cells.map(cell).join(",")).join("\r\n") + "\r\n";

const noAdherents = {
  "adherents-tous.csv": csv([[...ADHERENT_HEADERS, "Genre"]]),
  "adherents-foot-5.csv": csv([ADHERENT_HEADERS]),
  "adherents-foot-7.csv": csv([ADHERENT_HEADERS]),
  "adherents-simples.csv": csv([ADHERENT_HEADERS]),
  "attente-foot-5.csv": csv([ADHERENT_HEADERS]),
  "attente-foot-7.csv": csv([ADHERENT_HEADERS]),
};

// What the script does, with the test database in place of wrangler. Gives the number of statements.
async function load(input: Record<string, string>) {
  const state = {} as Record<string, unknown[]>;
  for (const [name, sql] of Object.entries(STATE_SQL)) state[name] = (await env.DB.prepare(sql).all()).results;
  const statements = driveLoad({ ...noAdherents, ...input }, state as DriveState);
  if (statements.length) await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
  return statements.length;
}

const stop = async (input: Record<string, string>) => {
  try {
    await load(input);
  } catch (error) {
    return (error as Error).message;
  }
  return "no stop";
};

async function addAdherent(id: string, values: Parameters<typeof addMembership>[2] = {}) {
  await addPerson({ id });
  await addMembership(id, "2026-27", values);
}

beforeEach(async () => {
  await resetDb();
  await addCurrentSeason();
});

// The Equipes tabs have no header row. A block is 8 columns wide: number, surname, first name, price, email, phone, level, Régularité.
// The left blocks start in column A, the right blocks in column J; column I holds a note.
const LEVEL_4 = " 4-expérimenté: je fais des appels de balle et des passes assez précises";
const player = (n: number, id: string, level = "", regularity = "") => [String(n), "Test", id, "Foot", `${id}@Example.org`, "612345678", level, regularity];
const none = Array<string>(8).fill("");
const title = (name: string, at = 1) => none.map((_, i) => (i === at ? name : ""));
const side = (left: string[], right: string[] = none, note = "") => [...left, note, ...right];

const SEVEN_TITLES = ["DEPORTIVO SAGRADES", "RACING SPORTIF.VE.S", "PHOENIX", "SPV FC"];
const FIVE_TITLES = ["CARVA FMC", "FOU TCHEBALL", "FOOT & FURIOUS", "KITKATS", "MELTING POTES", "LOS AZULES LiBRES", "SPARTAK", "LES AILES de Pigeons"];
const FIVE_NAMES = ["Carva FMC", "Fou -Tcheball", "Foot & Furious", "Les Kitkats", "Les Melting Potes", "Los Azules", "Le Spartak", "Les Ailes de Pigeon"];

// A tab with an empty first row, then the Team titles two per row, the players of each title under it, and a row with a number only.
function tab(titles: string[], players: Record<string, string[][]> = {}) {
  const rows: string[][] = [side(none)];
  for (let i = 0; i < titles.length; i += 2) {
    const [left, right] = [players[titles[i]!] ?? [], players[titles[i + 1]!] ?? []];
    rows.push(side(title(titles[i]!), title(titles[i + 1]!)));
    for (let r = 0; r < Math.max(left.length, right.length); r++) rows.push(side(left[r] ?? none, right[r] ?? none));
    rows.push(side(["99", ...none.slice(1)]));
  }
  return csv(rows);
}

const playersOf = async (name: string) => {
  const [team] = (await db.select().from(teams)).filter((t) => t.name === name);
  return (await db.select().from(teamPlayers)).filter((p) => p.teamId === team?.id).map((p) => p.personId).sort();
};

describe("Drive load: Equipes file", () => {
  it("makes the 5-a-side Teams with the names of the Calendrier file, and their players", async () => {
    for (const id of ["ada", "grace", "alan"]) await addAdherent(id);
    await load({ "equipes-foot-5.csv": tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada"), player(2, "grace")], KITKATS: [player(1, "alan")] }) });
    const made = await db.select().from(teams);
    expect(made.map((t) => t.name).sort()).toEqual([...FIVE_NAMES].sort());
    expect(made.every((t) => t.format === "five" && t.seasonId === "2026-27" && t.captainId === null)).toBe(true);
    expect(await playersOf("Carva FMC")).toEqual(["ada", "grace"]);
    expect(await playersOf("Les Kitkats")).toEqual(["alan"]);
    expect(await playersOf("Le Spartak")).toEqual([]);
  });

  it("makes the 7-a-side Teams with the names of the file; a title can be in the first column of its block", async () => {
    for (const id of ["ada", "grace"]) await addAdherent(id);
    const rows = [side(title("DEPORTIVO SAGRADES", 0), title("RACING SPORTIF.VE.S", 0)), side(player(1, "ada")), side(title("PHOENIX"), title("SPV FC", 0)), side(none, player(1, "grace"))];
    await load({ "equipes-foot-7.csv": csv(rows) });
    expect((await db.select().from(teams)).map((t) => [t.name, t.format]).sort()).toEqual(["DEPORTIVO SAGRADES", "RACING SPORTIF.VE.S", "Team Phoenix", "SPV"].map((name) => [name, "seven"]).sort());
    expect(await playersOf("DEPORTIVO SAGRADES")).toEqual(["ada"]);
    expect(await playersOf("SPV")).toEqual(["grace"]);
  });

  it("uses a Team that has the name and the Format in the Season", async () => {
    await addAdherent("ada");
    await db.insert(teams).values([
      { id: "kitkats", seasonId: "2026-27", name: "Les Kitkats", format: "five" },
      { id: "seven", seasonId: "2026-27", name: "Le Spartak", format: "seven" },
    ]);
    await load({ "equipes-foot-5.csv": tab(FIVE_TITLES, { KITKATS: [player(1, "ada")] }) });
    expect(await db.select().from(teams)).toHaveLength(9);
    expect(await db.select().from(teamPlayers)).toEqual([{ teamId: "kitkats", personId: "ada" }]);
  });

  it("replaces the Player Level and the Régularité of the Membership; an empty cell changes nothing", async () => {
    for (const id of ["ada", "grace", "alan"]) await addAdherent(id, { playerLevel: 2, regularity: "rarely" });
    await load({
      "equipes-foot-5.csv": tab(FIVE_TITLES, { SPARTAK: [player(1, "ada", LEVEL_4, "Tout le temps"), player(2, "grace", "", "/"), player(3, "alan", "", "Une fois sur deux")] }),
    });
    const rows = await db.select().from(memberships);
    expect(rows.map((m) => [m.personId, m.playerLevel, m.regularity]).sort()).toEqual([
      ["ada", 4, "always"],
      ["alan", 2, "half"],
      ["grace", 2, "rarely"],
    ]);
  });

  it("ignores the other blocks: the rows after the last player, the notes and a block with another title", async () => {
    await addAdherent("ada");
    const rows = [
      ...FIVE_TITLES.slice(0, 7).map((name) => side(title(name))),
      side(title("LES AILES de Pigeons"), none, "a note"),
      side(player(1, "ada"), none, "Kitkats"),
      side(["", "suivi inscription", "Inscrit.e.s", "", "", "", "", ""]),
      side(player(2, "nobody")),
      side(title("A assigner à une équipe")),
      side(player(1, "stranger")),
    ];
    await load({ "equipes-foot-5.csv": csv(rows) });
    expect(await playersOf("Les Ailes de Pigeon")).toEqual(["ada"]);
    expect(await db.select().from(people)).toHaveLength(1);
  });

  it("keeps the players under an empty slot of a block", async () => {
    for (const id of ["ada", "grace", "alan"]) await addAdherent(id);
    const slot = ["2", ...none.slice(1)];
    await load({ "equipes-foot-5.csv": tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada"), slot, player(3, "grace")], "FOU TCHEBALL": [player(1, "alan")] }) });
    expect(await playersOf("Carva FMC")).toEqual(["ada", "grace"]);
    expect(await playersOf("Fou -Tcheball")).toEqual(["alan"]);
  });

  it("stops on a player row with a name and no email, with the file and the line", async () => {
    for (const id of ["ada", "grace"]) await addAdherent(id);
    const noEmail = player(2, "linus").map((c, i) => (i === 4 ? "" : c));
    expect(await stop({ "equipes-foot-5.csv": tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada"), noEmail, player(3, "grace")] }) })).toContain("equipes-foot-5.csv, line 4");
    expect([(await db.select().from(teams)).length, (await db.select().from(teamPlayers)).length]).toEqual([0, 0]);
  });

  it("adds nothing on a second run", async () => {
    await addAdherent("ada");
    const input = { "equipes-foot-5.csv": tab(FIVE_TITLES, { SPARTAK: [player(1, "ada", LEVEL_4, "Rarement")] }), "equipes-foot-7.csv": tab(SEVEN_TITLES, { PHOENIX: [player(1, "ada")] }) };
    expect(await load(input)).toBeGreaterThan(0);
    expect(await load(input)).toBe(0);
    expect([(await db.select().from(teams)).length, (await db.select().from(teamPlayers)).length]).toEqual([12, 2]);
  });

  it.each<[string, () => string, string]>([
    ["a player with no Membership", () => tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada"), player(2, "stranger")] }), "equipes-foot-5.csv, line 4"],
    ["a player cell that is no email", () => tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada").map((c, i) => (i === 4 ? "612345678" : c))] }), "equipes-foot-5.csv, line 3"],
    ["a level that is no level", () => tab(FIVE_TITLES, { "FOU TCHEBALL": [player(1, "ada", "Oui")] }), "equipes-foot-5.csv, line 3"],
    ["a Régularité that is not known", () => tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada", "", "Souvent")] }), "equipes-foot-5.csv, line 3"],
    ["a player in two Teams of one Format", () => tab(FIVE_TITLES, { "CARVA FMC": [player(1, "ada")], SPARTAK: [player(1, "ada")] }), "equipes-foot-5.csv, line 10"],
    ["a Team with no block in the file", () => tab(FIVE_TITLES.slice(0, 6)), 'equipes-foot-5.csv, no block for the Team "SPARTAK"'],
  ])("stops on %s, with the file and the line", async (_, file, where) => {
    await addAdherent("ada");
    expect(await stop({ "equipes-foot-5.csv": file() })).toContain(where);
    expect([(await db.select().from(teams)).length, (await db.select().from(teamPlayers)).length]).toEqual([0, 0]);
  });
});

// The Calendrier tab: the access notes in B1, a row "Dates" with one header per Field (4 columns each, from column C),
// then one row per Wednesday with a game per Field: home, "vs", away, time. The codes and addresses below are invented.
const NOTES = "Accès aux terrains\nLe ballon est dans le casier, code 0000\nUrban : réservation au nom de l'association";
const FIELD_HEADERS = [
  "EPMT - 1\n1 rue de l'Exemple, 75000 Paris. Digicode : 1111",
  "EPMT -2 \n1 rue de l'Exemple, 75000 Paris. Digicode : 1111",
  "URBAN SOCCER - QUAI D'IVRY\n2 quai de l'Exemple, 94200 Ivry-sur-Seine",
  "URBAN SOCCER PORTE D'AUBERVILLIERS\n3 avenue de l'Exemple, 93300 Aubervilliers",
  "",
  "Le Five Paris 13",
];
const game = (home = "", away = "", time = "", vs = "vs") => [home, vs, away, time];
const wednesday = (date: string, ...games: string[][]) => [date, "", ...games.flat()];
// The first Wednesday row is line 12 of the file: the notes take 3 lines and the row of the Field headers 5 (lines 5 to 9).
const calendar = (...rows: string[][]) =>
  csv([["", NOTES], [], ["Dates", "Info", ...FIELD_HEADERS.flatMap((h) => [h, "", "", ""])], ["2026", "Pot de début de saison"], [], ...rows]);
const SEPT_23 = wednesday(
  "23-sept.",
  game("Carva FMC", "Fou -Tcheball", "20:00"),
  game("Foot & Furious", "Les Kitkats", "21:00", ""),
  game("Les Melting Potes", "Los Azules", "20h15"),
  game("Le Spartak", "Les Ailes de Pigeon", "20:15"),
);
const SEPT_30 = wednesday("30-sept.", game("Le Spartak", "Carva FMC", "20:00"), game("Los Azules", "Les Kitkats", "21:00"), game("Fou -Tcheball", "Foot & Furious", "20:15"));

// The id of a Team is its name, so that a Fixture reads as two names.
const addFiveTeams = () => db.insert(teams).values(FIVE_NAMES.map((name) => ({ id: name, seasonId: "2026-27", name, format: "five" as const })));

const calendarTables = async () => [await db.select().from(championnatFixtures), await db.select().from(championnatPlans), await db.select().from(championnatSlots), await db.select().from(fields)];

describe("Drive load: Calendrier file", () => {
  it("shows the Fixtures of each Wednesday as published, on the Field and the Slot of the file, with the Byes", async () => {
    await addFiveTeams();
    await load({ "calendrier-foot-5.csv": calendar(SEPT_23, ["", "", "", "", "", "20h15"], SEPT_30) });
    const shown = await getPublishedChampionnat(env.DB, "adherent");
    const days = shown.days.map((day) => ({
      date: day.date,
      games: day.fields.flatMap((f) => f.games.map((g) => [shown.fieldNames[g.fieldId], g.startTime, g.teamA, g.teamB])).sort(),
      byes: day.byes,
    }));
    expect(days).toEqual([
      {
        date: "2026-09-23",
        games: [
          ["EPMT", "20:00", "Carva FMC", "Fou -Tcheball"],
          ["EPMT", "21:00", "Foot & Furious", "Les Kitkats"],
          ["URBAN SOCCER - QUAI D'IVRY", "20:15", "Les Melting Potes", "Los Azules"],
          ["URBAN SOCCER PORTE D'AUBERVILLIERS", "20:15", "Le Spartak", "Les Ailes de Pigeon"],
        ],
        byes: [],
      },
      {
        date: "2026-09-30",
        games: [
          ["EPMT", "20:00", "Le Spartak", "Carva FMC"],
          ["EPMT", "21:00", "Los Azules", "Les Kitkats"],
          ["URBAN SOCCER - QUAI D'IVRY", "20:15", "Fou -Tcheball", "Foot & Furious"],
        ],
        byes: ["Les Ailes de Pigeon", "Les Melting Potes"],
      },
    ]);
    const slots = await db.select().from(championnatSlots);
    expect(slots.map((s) => [shown.fieldNames[s.fieldId], s.startTime]).sort()).toEqual([
      ["EPMT", "20:00"],
      ["EPMT", "21:00"],
      ["URBAN SOCCER - QUAI D'IVRY", "20:15"],
      ["URBAN SOCCER PORTE D'AUBERVILLIERS", "20:15"],
    ]);
    expect(await db.select().from(championnatPlans)).toMatchObject([{ seasonId: "2026-27", firstDate: "2026-09-23", lastDate: "2026-09-30" }]);
  });

  it("loads the Wednesdays up to 16 December 2026 and ignores every row after them", async () => {
    await addFiveTeams();
    const old = (date: string) => wednesday(date, game("Spartak", "Unknown", "20h00"));
    await load({ "calendrier-foot-5.csv": calendar(SEPT_23, wednesday("16-déc.", game("Carva FMC", "Le Spartak", "20:00")), old("7-janv."), old("14-janv."), old("30-sept.")) });
    expect([...new Set((await db.select().from(championnatFixtures)).map((f) => f.date))].sort()).toEqual(["2026-09-23", "2026-12-16"]);
  });

  it("creates a missing Field with its name, address and access notes, and changes no Field that the app has", async () => {
    await addFiveTeams();
    await db.insert(fields).values({ id: "ivry", name: "Urban Soccer Quai d'Ivry", address: "kept", position: 4 });
    await load({ "calendrier-foot-5.csv": calendar(SEPT_23) });
    expect(await db.select().from(fields).orderBy(fields.position)).toMatchObject([
      { id: "ivry", name: "Urban Soccer Quai d'Ivry", address: "kept", isUsed: false, descriptionFr: null },
      { name: "EPMT", address: "1 rue de l'Exemple, 75000 Paris", isUsed: true, fiveASide: true, sevenASide: false, descriptionFr: `${NOTES}\n\nDigicode : 1111`, position: 5 },
      { name: "URBAN SOCCER PORTE D'AUBERVILLIERS", address: "3 avenue de l'Exemple, 93300 Aubervilliers", isUsed: true, descriptionFr: null, position: 6 },
    ]);
    expect((await db.select().from(championnatFixtures)).filter((f) => f.fieldId === "ivry")).toHaveLength(1);
  });

  it("puts the access notes on the Field that has a Digicode only: no other created Field gets its codes", async () => {
    await addFiveTeams();
    await load({ "calendrier-foot-5.csv": calendar(SEPT_23) });
    const made = await db.select().from(fields);
    expect(made.map((f) => [f.name, f.descriptionFr]).sort()).toEqual([
      ["EPMT", `${NOTES}\n\nDigicode : 1111`],
      ["URBAN SOCCER - QUAI D'IVRY", null],
      ["URBAN SOCCER PORTE D'AUBERVILLIERS", null],
    ]);
  });

  it("stops when the Season has a Championnat Interne plan with a Fixture that is not in the file", async () => {
    await addFiveTeams();
    await db.insert(fields).values({ id: "ivry", name: "Urban Soccer Quai d'Ivry", address: "kept", position: 4 });
    await db.insert(championnatPlans).values({ seasonId: "2026-27", firstDate: "2026-09-23", lastDate: "2026-09-30" });
    await db.insert(championnatFixtures).values({ id: "other", seasonId: "2026-27", date: "2026-09-23", fieldId: "ivry", startTime: "20:15", teamAId: "Carva FMC", teamBId: "Le Spartak" });
    expect(await stop({ "calendrier-foot-5.csv": calendar(SEPT_23) })).toContain("calendrier-foot-5.csv, Season 2026-27 has 1 Fixture");
    expect(await db.select().from(championnatFixtures)).toMatchObject([{ id: "other" }]);
    expect(await db.select().from(championnatPlans)).toMatchObject([{ publishedAt: null }]);
    expect(await db.select().from(fields)).toHaveLength(1);
  });

  it("reads the Teams that the Equipes file makes in the same run", async () => {
    await load({ "equipes-foot-5.csv": tab(FIVE_TITLES), "calendrier-foot-5.csv": calendar(SEPT_23) });
    expect(await db.select().from(championnatFixtures)).toHaveLength(4);
  });

  it("adds nothing on a second run", async () => {
    await addFiveTeams();
    const input = { "calendrier-foot-5.csv": calendar(SEPT_23, SEPT_30) };
    expect(await load(input)).toBeGreaterThan(0);
    const after = await calendarTables();
    expect(after.map((rows) => rows.length)).toEqual([7, 1, 4, 3]);
    expect(await load(input)).toBe(0);
    expect(await calendarTables()).toEqual(after);
  });

  it.each<[string, string[][], string]>([
    ["a Team name with no Team", [SEPT_23, wednesday("30-sept.", game("Carva FMC", "Spartak", "20:00"))], "calendrier-foot-5.csv, line 13"],
    ["a date that is no date", [SEPT_23, wednesday("Vacances")], "calendrier-foot-5.csv, line 13"],
    ["a date that is no Wednesday", [wednesday("24-sept.", game("Carva FMC", "Le Spartak", "20:00"))], "calendrier-foot-5.csv, line 12"],
    ["a time that is no time", [wednesday("23-sept.", game("Carva FMC", "Le Spartak", "soir"))], "calendrier-foot-5.csv, line 12"],
    ["a game with one Team", [wednesday("23-sept.", game("Carva FMC", "", "20:00"))], "calendrier-foot-5.csv, line 12"],
    ["a Team with two games on one Wednesday", [wednesday("23-sept.", game("Carva FMC", "Le Spartak", "20:00"), game("Los Azules", "Carva FMC", "21:00"))], "calendrier-foot-5.csv, line 12"],
    ["a game under no Field", [wednesday("23-sept.", game(), game(), game(), game(), game("Carva FMC", "Le Spartak", "20:00"))], "calendrier-foot-5.csv, line 12"],
    ["a new Field with no address", [wednesday("23-sept.", game(), game(), game(), game(), game(), game("Carva FMC", "Le Spartak", "20:00"))], "calendrier-foot-5.csv, line 5"],
    ["a file with no Wednesday of the Season", [wednesday("7-janv.", game("Carva FMC", "Le Spartak", "20:00"))], "calendrier-foot-5.csv, no Wednesday"],
  ])("stops on %s, with the file and the line", async (_, rows, where) => {
    await addFiveTeams();
    expect(await stop({ "calendrier-foot-5.csv": calendar(...rows) })).toContain(where);
    expect((await calendarTables()).map((rows) => rows.length)).toEqual([0, 0, 0, 0]);
  });
});

// The Suivi tournois tab: the Season labels in row 1, the headers in row 2, then one row per person.
// Columns G to Q are the months of 2025/2026, columns S to AC those of 2026/2027: S, T and U are September, October and November 2026.
const months = (year: number) => ["sept.", "oct.", "nov.", "déc.", "janv.", "févr.", "mars", "avr.", "mai", "juin", "juil."].map((m, i) => `${m}-${i < 4 ? year : year + 1}`);
const TOURNOIS_HEADERS = ["Nom", "Prénom", "Email", "Tarif", "Téléphone", "Nb particip 2025/2026", ...months(25), "Nb particip 2026/2027", ...months(26)];
// marks: September, October, November and December 2026.
const entrant = (id: string, marks: string[], tarif = "NON-ADHERENT - Homme cisgenre", past = "") =>
  ["TEST", id, id && `${id}@Example.org`, tarif, "0612345678\n0712345678", "1", past, ...Array<string>(10).fill(""), String(marks.filter(Boolean).length), ...marks];
const tournois = (rows: string[][], headers = TOURNOIS_HEADERS) => csv([["", "", "", "", "", "Saison 2025/2026"], headers, ...rows]);

const addTournaments = (...list: string[]) =>
  db.insert(sundayTournaments).values(list.map((month) => ({ id: month, seasonId: "2026-27", month, date: `${month}-01` })));

const tournamentTables = async () => [await db.select().from(tournamentParticipations), await db.select().from(people)];

describe("Drive load: Suivi tournois file", () => {
  beforeEach(() => addTournaments("2026-09", "2026-10", "2026-11", "2026-12"));

  it("makes a Tournament Participation with no Payment and no level of each X of September, October and November 2026", async () => {
    await addAdherent("ada");
    await addAdherent("grace");
    await load({ "tournois.csv": tournois([entrant("ada", ["X", "", "x", "3"], "ADHERENTE - Femme ou non-binaire", "X"), entrant("grace", ["", "X", "", "OK"])]) });
    const rows = await db.select().from(tournamentParticipations);
    expect(rows.map((p) => [p.personId, p.tournamentId]).sort()).toEqual([
      ["ada", "2026-09"],
      ["ada", "2026-11"],
      ["grace", "2026-10"],
    ]);
    expect(rows.every((p) => p.paymentId === null && p.level === null && p.teamId === null)).toBe(true);
    expect(await db.select().from(people)).toHaveLength(2);
  });

  it("makes a Tournament Guest of a row with an X and no person in the app, also when it is tagged as an Adherent", async () => {
    await load({ "tournois.csv": tournois([entrant("alan", ["X", "X", ""]), entrant("edsger", ["", "", "X"], "ADHERENT - Homme cisgenre")]) });
    expect(await db.select().from(people)).toMatchObject([
      { firstName: "alan", surname: "TEST", email: "alan@example.org", phone: null, gender: null },
      { firstName: "edsger", surname: "TEST", email: "edsger@example.org" },
    ]);
    expect(await db.select().from(memberships)).toHaveLength(0);
    expect(await db.select().from(tournamentParticipations)).toHaveLength(3);
  });

  it("makes no person of a row with no X in these months", async () => {
    await load({ "tournois.csv": tournois([entrant("alan", ["", "", "", "2"], undefined, "X"), entrant("", ["", "", ""])]) });
    expect((await tournamentTables()).map((rows) => rows.length)).toEqual([0, 0]);
  });

  it("adds nothing on a second run", async () => {
    await addAdherent("ada");
    const input = { "tournois.csv": tournois([entrant("ada", ["X", "X", "X"]), entrant("alan", ["X", "", ""])]) };
    expect(await load(input)).toBe(5);
    const after = await tournamentTables();
    expect(await load(input)).toBe(0);
    expect(await tournamentTables()).toEqual(after);
  });

  it.each<[string, string, string]>([
    ["a mark that is not an X", tournois([entrant("alan", ["X", "", ""]), entrant("ada", ["", "OK", ""])]), "tournois.csv, line 5"],
    ["a row with an X and no email", tournois([entrant("", ["X", "", ""])]), "tournois.csv, line 3"],
    ["a Tournament Guest with no name", tournois([entrant("alan", ["X", "", ""]).map((c, i) => (i === 0 ? "" : c))]), "tournois.csv, line 3"],
    ["a file with other columns", tournois([entrant("alan", ["X", "", ""])], TOURNOIS_HEADERS.filter((_, i) => i !== 5)), "tournois.csv, line 2"],
    ["a file with no header row", csv([entrant("alan", ["X", "", ""])]), "tournois.csv, no row"],
  ])("stops on %s, with the file and the line", async (_, file, where) => {
    expect(await stop({ "tournois.csv": file })).toContain(where);
    expect((await tournamentTables()).map((rows) => rows.length)).toEqual([0, 0]);
  });

  it("stops on two rows with an X that share an email, with the file and both lines", async () => {
    const again = entrant("alan", ["", "X", ""]).map((c, i) => (i === 2 ? "ALAN@example.org" : c));
    const message = await stop({ "tournois.csv": tournois([entrant("alan", ["X", "", ""]), entrant("ada", ["", "X", ""]), again]) });
    expect(message).toContain("tournois.csv, line 7");
    expect(message).toContain("line 3");
    expect((await tournamentTables()).map((rows) => rows.length)).toEqual([0, 0]);
  });

  it("loads a row with an X whose email is also in a row with no X", async () => {
    await load({ "tournois.csv": tournois([entrant("alan", ["", "", "", "2"]), entrant("alan", ["X", "", ""])]) });
    expect((await tournamentTables()).map((rows) => rows.length)).toEqual([1, 1]);
  });

  it("stops on an X in a month with no Sunday Tournament, with the file and the line", async () => {
    await db.delete(sundayTournaments).where(eq(sundayTournaments.month, "2026-10"));
    expect(await stop({ "tournois.csv": tournois([entrant("alan", ["X", "", ""]), entrant("ada", ["", "X", ""])]) })).toContain("tournois.csv, line 5");
    expect((await tournamentTables()).map((rows) => rows.length)).toEqual([0, 0]);
  });
});
