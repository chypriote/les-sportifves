import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import AdminPerson from "../app/routes/admin-person";

const season = { id: "2026-27", name: "2026-27", isCurrent: true };
const payment = { id: "m1", seasonId: "2026-27", seasonName: "2026-27", seasonStart: "2026-09-01", isCurrentSeason: true, amountCents: -2000, paidAt: "2026-11-02", priceName: null, tournamentDate: null, manualType: "Remboursement" };
const loaderData = {
  headerLinks: [],
  view: "admin",
  identity: null,
  person: { id: "ada", firstName: "Ada", surname: "Lovelace", email: null, phone: null, gender: null, birthDate: null, payerEmails: [], photoKey: null, isAdmin: false },
  memberships: [],
  seasons: [season],
  notes: [],
  proRata: {},
  certificates: [],
  licences: [],
  payments: [payment, { ...payment, id: "m2", manualType: "Don" }],
  status: { isCaptain: false, isFormer: false, teams: [] },
  isSelf: false,
};

const render = (actionData?: object, data: object = loaderData) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: AdminPerson as never }]);
  return renderToString(
    <Stub initialEntries={["/admin/people/ada"]} hydrationData={{ loaderData: { root: data }, ...(actionData ? { actionData: { root: actionData } } : {}) }} />,
  ).replaceAll("<!-- -->", "");
};

describe("/admin/people/:id, manual Payments", () => {
  it("shows no edit form before an Admin asks for it", () => {
    expect(render()).not.toContain('value="editPayment"');
  });

  it("keeps the edit form open with the typed values and marks the field when the server refuses them", () => {
    const html = render({ error: "amount", paymentId: "m1", values: { seasonId: "2026-27", paidAt: "2026-12-24", amount: "vingt", type: "Avoir" } });
    expect(html).toContain('role="alert"');
    expect(html.split('value="editPayment"')).toHaveLength(2);
    const form = html.split('value="editPayment"')[1].split("</form>")[0];
    expect(form).toContain('name="paymentId" value="m1"');
    const input = (name: string) => form.split("<input").find((tag) => tag.includes(`name="${name}"`))!.split(">")[0];
    expect(input("amount")).toContain('value="vingt"');
    expect(input("amount")).toContain('aria-invalid="true"');
    expect(input("paidAt")).toContain('value="2026-12-24"');
    expect(input("type")).toContain('value="Avoir"');
    expect(input("type")).not.toContain("aria-invalid");
  });
});

describe("/admin/people/:id, Admin role", () => {
  const adminSwitch = (html: string) => html.split("<input").find((tag) => tag.includes('name="isAdmin"'))!.split(">")[0];

  it("lets an Admin change the role of another person", () => {
    expect(adminSwitch(render())).not.toContain("disabled");
  });

  it("locks the switch on the Admin's own page", () => {
    expect(adminSwitch(render(undefined, { ...loaderData, person: { ...loaderData.person, isAdmin: true }, isSelf: true }))).toContain("disabled");
  });
});
