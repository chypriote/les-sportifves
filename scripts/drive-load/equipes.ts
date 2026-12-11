// The Equipes file: one tab per Format, no header row. A Team is a block of 8 columns under a title cell:
// running number, surname, first name, price, email, phone, Player Level, Régularité. Left blocks start in column A, right blocks in column J.
// A player row has its running number or an email. A row with the running number only is an empty slot.
// The block ends at the first row with no running number and no email (a table, another title or an empty row).
import { playerLevelFromAnswer, regularityFromAnswer } from "../../app/memberships.ts";
import { EMAIL } from "../../app/sections.ts";
import { parseCsv } from "./csv.ts";
import { DriveLoadStop, insert, SEASON_ID, update, type Load } from "./load.ts";

type Format = "five" | "seven";

export const EQUIPES_FILES: Record<Format, string> = { seven: "equipes-foot-7.csv", five: "equipes-foot-5.csv" };

// The title of each Team block of the file (in upper case), and the name of the Team.
// 5-a-side: the spelling of the Calendrier file. 7-a-side: the spelling of this file.
const TEAMS: Record<Format, Record<string, string>> = {
  seven: {
    "DEPORTIVO SAGRADES": "DEPORTIVO SAGRADES",
    "RACING SPORTIF.VE.S": "RACING SPORTIF.VE.S",
    PHOENIX: "Team Phoenix",
    "SPV FC": "SPV",
  },
  five: {
    "CARVA FMC": "Carva FMC",
    "FOU TCHEBALL": "Fou -Tcheball",
    "FOOT & FURIOUS": "Foot & Furious",
    KITKATS: "Les Kitkats",
    "MELTING POTES": "Les Melting Potes",
    "LOS AZULES LIBRES": "Los Azules",
    SPARTAK: "Le Spartak",
    "LES AILES DE PIGEONS": "Les Ailes de Pigeon",
  },
};

const BLOCKS = [0, 9];

export const sameName = (a: string, b: string) => a.replace(/\s+/g, " ").toLowerCase() === b.replace(/\s+/g, " ").toLowerCase();

// The Team with this name and Format in the Season, else a new one. Gives the id.
function team(load: Load, name: string, format: Format): string {
  const known = load.state.teams.find((t) => t.format === format && sameName(t.name, name));
  if (known) return known.id;
  const id = crypto.randomUUID();
  load.statements.push(insert("teams", { id, season_id: SEASON_ID, name, format }));
  load.state.teams.push({ id, name, format });
  return id;
}

// "/" and "-" are empty answers.
const answer = (text = "") => (text === "/" || text === "-" ? "" : text);

function loadTab(load: Load, format: Format) {
  const file = EQUIPES_FILES[format];
  const text = load.files[file];
  if (text === undefined) return;
  const found = new Set<string>();
  // The Team of the block that is open on each side.
  const open: (string | null)[] = BLOCKS.map(() => null);
  for (const { line, cells } of parseCsv(text)) {
    const stop = (reason: string) => new DriveLoadStop(reason, file, line);
    BLOCKS.forEach((at, side) => {
      const title = [cells[at], cells[at + 1]].map((c) => (c ?? "").replace(/\s+/g, " ").toUpperCase()).find((c) => TEAMS[format][c]);
      if (title) {
        if (found.has(title)) throw stop(`the Team "${title}" has two blocks`);
        found.add(title);
        open[side] = team(load, TEAMS[format][title]!, format);
        return;
      }
      const teamId = open[side];
      if (!teamId) return;
      const email = (cells[at + 4] ?? "").toLowerCase();
      if (!EMAIL.test(email)) {
        if (!/^\d+$/.test(cells[at] ?? "")) {
          open[side] = null;
          return;
        }
        // An empty slot: the players under it are still in the block.
        if (cells.slice(at + 1, at + 8).every((cell) => !cell)) return;
        throw stop(email ? `"${email}" is in the email column of a player and is no email` : "the player row has no email");
      }
      const person = load.state.people.find((p) => p.email === email);
      const membership = person && load.state.memberships.find((m) => m.personId === person.id);
      if (!person || !membership) throw stop(`the player has no Membership in Season ${SEASON_ID}`);
      const formatTeams = new Set(load.state.teams.filter((t) => t.format === format).map((t) => t.id));
      const theirs = load.state.teamPlayers.filter((p) => p.personId === person.id && formatTeams.has(p.teamId));
      if (theirs.some((p) => p.teamId !== teamId)) throw stop("the player is in another Team of this Format");
      if (!theirs.length) {
        load.statements.push(insert("team_players", { team_id: teamId, person_id: person.id }));
        load.state.teamPlayers.push({ teamId, personId: person.id });
      }
      const [skill, often] = [answer(cells[at + 6]), answer(cells[at + 7])];
      const playerLevel = playerLevelFromAnswer(skill);
      if (skill && !playerLevel) throw stop(`Player Level "${skill}" is not a Player Level`);
      const regularity = regularityFromAnswer(often);
      if (often && !regularity) throw stop(`Régularité "${often}" is not known`);
      // An empty cell changes nothing.
      const changed = {
        ...(playerLevel && playerLevel !== membership.playerLevel ? { player_level: playerLevel } : {}),
        ...(regularity && regularity !== membership.regularity ? { regularity } : {}),
      };
      if (Object.keys(changed).length) load.statements.push(update("memberships", changed, { person_id: person.id, season_id: SEASON_ID }));
      membership.playerLevel = playerLevel ?? membership.playerLevel;
      membership.regularity = regularity ?? membership.regularity;
    });
  }
  for (const title of Object.keys(TEAMS[format])) if (!found.has(title)) throw new DriveLoadStop(`no block for the Team "${title}"`, file);
}

export function loadEquipes(load: Load) {
  loadTab(load, "seven");
  loadTab(load, "five");
}
