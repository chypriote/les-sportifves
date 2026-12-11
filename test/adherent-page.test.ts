import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { loader } from "../app/routes/adherent";
import { addSection } from "../app/sections.server";
import { resetDb, addCurrentSeason, addPerson, addMembership, cookieFor, callLoader } from "./harness";

describe("/adherent loader", () => {
  const call = async (cookie: string) =>
    (await callLoader(loader, { path: "/adherent", cookie })) as Response | { sections: unknown[]; admin: boolean };

  beforeEach(async () => {
    await resetDb();
    await addCurrentSeason();
    await addPerson({ id: "ada", firstName: "Ada", surname: "L" });
    await addPerson({ id: "old", firstName: "Old", surname: "T" });
    await addPerson({ id: "boss", firstName: "Boss", surname: "B", isAdmin: true });
    await addMembership("ada", "2026-27");
    await addSection(env.DB, "adherent", "text");
    await addSection(env.DB, "public", "text");
  });

  it("answers 401 to a signed-out person and 403 to a Visitor", async () => {
    for (const [cookie, status] of [["", 401], [await cookieFor("old@example.org"), 403]] as const) {
      const out = (await call(cookie).catch((e) => e)) as Response;
      expect(out.status).toBe(status);
    }
  });

  it("gives an Adherent the Sections of this page only, without the admin flag", async () => {
    const data = (await call(await cookieFor("ada@example.org"))) as { sections: unknown[]; admin: boolean };
    expect(data.sections).toHaveLength(1);
    expect(data.admin).toBe(false);
  });

  it("flags an Admin", async () => {
    expect(await call(await cookieFor("boss@example.org"))).toMatchObject({ admin: true });
  });
});
