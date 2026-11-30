import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { parisToUtc } from "../app/calendar";
import { fields, openEventLinks, openEvents, people, seasons, sundayTournaments, tournamentParticipations, memberships, payments } from "../app/db/schema";
import { calendarFeed, deleteOpenEvent, listOpenEvents, saveOpenEvent, splitOpenEvents } from "../app/open-events.server";
import { loader as adminLoader } from "../app/routes/admin-open-events";
import { loader as feedLoader } from "../app/routes/calendar-feed";
import { loader as listLoader } from "../app/routes/open-events";
import { updateTournament } from "../app/tournaments.server";

const db = drizzle(env.DB);
const input = {
  name: "Journée portes ouvertes",
  date: "2026-10-17",
  startTime: "14:00",
  address: "3 rue de la Paix, Paris",
  description: "Venez essayer le foot.",
  links: [
    { label: "S'inscrire", url: "https://example.org/inscription" },
    { label: "Programme", url: "https://example.org/programme" },
  ],
};

beforeEach(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  for (const table of [tournamentParticipations, payments, sundayTournaments, openEventLinks, openEvents, memberships, people, fields, seasons]) {
    await db.delete(table);
  }
  await db.insert(seasons).values({
    id: "2026-27",
    name: "2026-27",
    startDate: "2026-09-01",
    endDate: "2027-06-30",
    isCurrent: true,
  });
  await db.insert(fields).values({
    id: "gym",
    name: "Gymnase",
    address: "1 rue du Sport, Paris",
    isUsed: true,
    fiveASide: true,
  });
  await db.insert(sundayTournaments).values([
    {
      id: "t1",
      seasonId: "2026-27",
      month: "2026-10",
      date: "2026-10-04",
      fieldId: "gym",
      startTime: "10:00",
      registrationFormSlug: "tournoi-oct",
    },
    {
      id: "t2",
      seasonId: "2026-27",
      month: "2026-11",
      date: "2026-11-01",
      fieldId: "gym",
      status: "cancelled",
    },
  ]);
});

describe("Open Events", () => {
  it("are created and edited with name, date, time, address, description and links", async () => {
    const created = await saveOpenEvent(env.DB, null, input);
    expect(created).toHaveProperty("id");
    const id = (created as { id: string }).id;
    await saveOpenEvent(env.DB, id, {
      ...input,
      name: "Portes ouvertes",
      startTime: "15:30",
      links: [input.links[1]!],
    });
    expect(await listOpenEvents(env.DB)).toEqual([
      {
        id,
        name: "Portes ouvertes",
        date: "2026-10-17",
        startTime: "15:30",
        address: input.address,
        description: input.description,
        links: [input.links[1]],
      },
    ]);
  });

  it("keep their links in the Admin's order and drop empty link rows", async () => {
    const reversed = [...input.links].reverse();
    await saveOpenEvent(env.DB, null, {
      ...input,
      links: [reversed[0]!, { label: " ", url: "" }, reversed[1]!],
    });
    expect((await listOpenEvents(env.DB))[0]!.links).toEqual(reversed);
  });

  it("refuse bad input", async () => {
    expect(await saveOpenEvent(env.DB, null, { ...input, name: " " })).toEqual({
      error: "name",
    });
    expect(await saveOpenEvent(env.DB, null, { ...input, date: "17/10/2026" })).toEqual({ error: "date" });
    expect(await saveOpenEvent(env.DB, null, { ...input, startTime: "25:00" })).toEqual({ error: "time" });
    expect(await saveOpenEvent(env.DB, null, { ...input, address: "  " })).toEqual({ error: "address" });
    expect(
      await saveOpenEvent(env.DB, null, {
        ...input,
        links: [{ label: "Go", url: "javascript:x" }],
      }),
    ).toEqual({ error: "link" });
    expect(
      await saveOpenEvent(env.DB, null, {
        ...input,
        links: [{ label: "", url: "https://example.org" }],
      }),
    ).toEqual({ error: "link" });
    expect(await saveOpenEvent(env.DB, "nope", input)).toEqual({
      error: "openEvent",
    });
  });

  it("are deleted with their links and leave the calendar", async () => {
    const { id } = (await saveOpenEvent(env.DB, null, input)) as { id: string };
    expect(await deleteOpenEvent(env.DB, id)).toEqual({});
    expect(await listOpenEvents(env.DB)).toEqual([]);
    expect(await db.select().from(openEventLinks)).toEqual([]);
    expect(await calendarFeed(env.DB)).not.toContain("Journée");
    expect(await deleteOpenEvent(env.DB, id)).toEqual({ error: "openEvent" });
  });

  it("split into the next event, the upcoming ones and the past ones, newest past first", () => {
    const events = [{ date: "2026-09-01" }, { date: "2026-10-01" }, { date: "2026-11-30" }, { date: "2026-12-05" }, { date: "2027-01-10" }];
    expect(splitOpenEvents(events, "2026-11-30")).toEqual({
      next: { date: "2026-11-30" },
      upcoming: [{ date: "2026-12-05" }, { date: "2027-01-10" }],
      past: [{ date: "2026-10-01" }, { date: "2026-09-01" }],
    });
    expect(splitOpenEvents(events.slice(0, 2), "2026-11-30")).toMatchObject({
      next: null,
      upcoming: [],
    });
  });

  it("need a signed-in Adherent to list and an Admin to edit", async () => {
    const run = async (loader: (a: never) => unknown) => {
      try {
        return await loader({
          request: new Request("http://x/open-events"),
        } as never);
      } catch (e) {
        return e as Response;
      }
    };
    expect(((await run(listLoader)) as Response).headers.get("location")).toBe("/sign-in");
    expect(((await run(adminLoader)) as Response).headers.get("location")).toBe("/sign-in");
  });
});

describe("Association Calendar feed", () => {
  it("holds Sunday Tournaments and Open Events; an Open Event has its links in the description and no location", async () => {
    await saveOpenEvent(env.DB, null, input);
    const ics = await calendarFeed(env.DB, "asso");
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(10); // 9 uncancelled Sunday Tournaments of the Season + 1 Open Event
    expect(ics).toContain("DTSTART:20261004T080000Z");
    expect(ics).toContain("DTSTART:20261017T120000Z");
    expect(ics).toContain("LOCATION:Gymnase\\, 1 rue du Sport\\, Paris");
    expect(ics).toContain("URL:https://www.helloasso.com/associations/asso/evenements/tournoi-oct");
    expect(ics.replace(/\r\n /g, "")).toContain("DESCRIPTION:Venez essayer le foot.\\nS'inscrire : https://example.org/inscription\\nProgramme : https://example.org/programme");
    expect(ics).not.toContain("3 rue de la Paix");
    expect(ics).toContain("SUMMARY:Journée portes ouvertes");
  });

  it("escapes semicolons in text", async () => {
    await saveOpenEvent(env.DB, null, { ...input, name: "Foot; fête" });
    expect(await calendarFeed(env.DB)).toContain("SUMMARY:Foot\\; fête");
  });

  it("makes the Sunday Tournaments the Season lacks, for the current Season only", async () => {
    await db.insert(seasons).values({
      id: "2025-26",
      name: "2025-26",
      startDate: "2025-09-01",
      endDate: "2026-06-30",
      isCurrent: false,
    });
    await db.delete(sundayTournaments);
    await db.insert(sundayTournaments).values({
      id: "old",
      seasonId: "2025-26",
      month: "2025-10",
      date: "2025-10-05",
    });
    const ics = await calendarFeed(env.DB);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(10);
    expect(ics).not.toContain("DTSTART;VALUE=DATE:20251005");
  });

  it("leaves out a cancelled Sunday Tournament", async () => {
    const ics = await calendarFeed(env.DB, "asso");
    expect(ics).not.toContain("20261101");
  });

  it("shows no names", async () => {
    await db.insert(people).values({
      id: "ada",
      firstName: "Ada",
      surname: "Lovelace",
      email: "ada@example.org",
    });
    await db.insert(tournamentParticipations).values({ id: "p1", tournamentId: "t1", personId: "ada" });
    const ics = (await calendarFeed(env.DB, "asso")).replace(/^UID:.*$/gm, "");
    expect(ics).not.toMatch(/Ada|Lovelace|ada@/);
  });

  it("is public and served as text/calendar", async () => {
    const res = (await feedLoader()) as Response;
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    expect(await res.text()).toContain("BEGIN:VCALENDAR");
  });

  it("makes a Sunday Tournament without a time an all-day event", async () => {
    const ics = await calendarFeed(env.DB);
    expect(ics).not.toContain("URL:");
    await updateTournament(env.DB, "t1", {
      date: "2026-10-04",
      status: "scheduled",
      startTime: "",
      registrationFormLink: "",
      paymentFormLink: "",
    });
    expect(await calendarFeed(env.DB)).toContain("DTSTART;VALUE=DATE:20261004");
  });

  it("converts Paris time with daylight saving", () => {
    expect(parisToUtc("2026-07-05", "10:00").toISOString()).toBe("2026-07-05T08:00:00.000Z");
    expect(parisToUtc("2026-12-06", "10:00").toISOString()).toBe("2026-12-06T09:00:00.000Z");
  });

  it("rejects a bad time on a Sunday Tournament", async () => {
    expect(
      await updateTournament(env.DB, "t1", {
        date: "2026-10-04",
        status: "scheduled",
        startTime: "9h",
        registrationFormLink: "",
        paymentFormLink: "",
      }),
    ).toEqual({ error: "time" });
  });
});
