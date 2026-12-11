import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import AdminPayments from "../app/routes/admin-payments";
import AdminPerson from "../app/routes/admin-person";
import Payments from "../app/routes/payments";

const shell = { headerLinks: [], view: "admin", identity: null };
const season = { id: "2026-27", name: "2026-27", isCurrent: true };
const unconfirmed = { id: "u1", amountCents: 3000, paidAt: "2026-08-20", priceName: "Early Bird foot à 5", manualType: null, unconfirmed: true };

const personData = {
  ...shell,
  person: { id: "ada", firstName: "Ada", surname: "Lovelace", email: null, phone: null, gender: null, birthDate: null, payerEmails: [], photoKey: null, isAdmin: false },
  memberships: [],
  seasons: [season],
  notes: [],
  proRata: {},
  certificates: [],
  licences: [],
  payments: [{ ...unconfirmed, seasonId: "2026-27", seasonName: "2026-27", seasonStart: "2026-09-01", isCurrentSeason: true, tournamentDate: null }],
  status: { isCaptain: false, isFormer: false, teams: [] },
  isSelf: false,
};

const paymentsData = {
  ...shell,
  seasons: [{ id: "2026-27", name: "2026-27", helloassoFormSlug: null }],
  seasonId: "2026-27",
  payments: [
    {
      ...unconfirmed,
      personId: "ada",
      firstName: "Ada",
      surname: "Lovelace",
      email: null,
      payerEmail: "",
      payerFirstName: "",
      payerSurname: "",
      tournamentId: null,
      tournamentDate: null,
      suggestedPersonId: null,
    },
  ],
  people: [{ id: "ada", firstName: "Ada", surname: "Lovelace" }],
  tournaments: [],
};

const render = (Component: unknown, path: string, data: object) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: Component as never }]);
  return renderToString(<Stub initialEntries={[path]} hydrationData={{ loaderData: { root: data } }} />).replaceAll("<!-- -->", "");
};

describe("the mark of an Unconfirmed Payment", () => {
  it.each([
    ["/admin/people/ada", "non confirmé"],
    ["/en/admin/people/ada", "unconfirmed"],
  ])("shows on the person record at %s", (path, mark) => {
    expect(render(AdminPerson, path, personData)).toContain(mark);
  });

  it.each([
    ["/admin/payments", "non confirmé"],
    ["/en/admin/payments", "unconfirmed"],
  ])("shows in the Admin Payments list at %s", (path, mark) => {
    expect(render(AdminPayments, path, paymentsData)).toContain(mark);
  });

  it("does not show on a valid Payment", () => {
    const valid = { ...personData, payments: [{ ...personData.payments[0], unconfirmed: false }] };
    expect(render(AdminPerson, "/admin/people/ada", valid)).not.toContain("non confirmé");
  });

  it.each(["/payments", "/en/payments"])("does not show on the Adherent's own Payments page at %s", (path) => {
    const own = { ...shell, view: "adherent", seasons: [{ seasonId: "2026-27", name: "2026-27", isCurrent: true, totalCents: 3000, payments: personData.payments }] };
    const html = render(Payments, path, own);
    expect(html).toContain("Early Bird foot à 5");
    expect(html).not.toContain("non confirmé");
    expect(html).not.toContain("unconfirmed");
  });
});
