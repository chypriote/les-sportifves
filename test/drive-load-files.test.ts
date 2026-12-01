import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { memberships, people, teamPlayers, teams } from "../app/db/schema";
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
    expect((await db.select().from(teams)).map((t) => [t.name, t.format]).sort()).toEqual(SEVEN_TITLES.map((name) => [name, "seven"]).sort());
    expect(await playersOf("DEPORTIVO SAGRADES")).toEqual(["ada"]);
    expect(await playersOf("SPV FC")).toEqual(["grace"]);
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
