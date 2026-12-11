import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import Session from "../app/routes/session";

const base = {
  session: { id: "a", date: "2026-12-07", cancelled: false, isCurrent: true },
  tally: { invited: { women: 1, men: 1 }, registered: { women: 1, men: 2 } },
  invited: [
    { name: "Ada X", side: "women" },
    { name: "Bob X", side: "men" },
  ],
  note: { text: "Bring bibs", savedBy: "Lea D", savedAt: "2026-11-30T18:42:00.000Z" },
  registered: [],
  candidates: [],
  invitable: [],
  canEdit: false,
  editable: false,
  isAdmin: false,
  defaultInvitations: 15,
  adherentCounts: undefined,
};

const lead = {
  ...base,
  canEdit: true,
  editable: true,
  invited: [
    { personId: "ada", name: "Ada X", side: "women" },
    { personId: "bob", name: "Bob X", side: "men" },
  ],
  registered: [
    { personId: "ada", name: "Ada X", side: "women", count: 2, invited: true, leftOut: false, createdAt: "2026-09-01T10:00:00.000Z" },
    { personId: "bob", name: "Bob X", side: "men", count: 1, invited: true, leftOut: false, createdAt: "2026-09-01T10:00:01.000Z" },
    { personId: "cy", name: "Cy X", side: "men", count: 3, invited: false, leftOut: false, createdAt: "2026-09-01T10:00:02.000Z" },
  ],
  candidates: [{ id: "dee", name: "Dee X" }],
};

const render = (data: object) => {
  const Stub = createRoutesStub([{ id: "root", path: "*", Component: Session as () => React.ReactNode }]);
  return renderToString(
    <Stub initialEntries={["/admin/lundi/a"]} hydrationData={{ loaderData: { root: { headerLinks: [], view: null, identity: null, ...data } } }} />,
  );
};

describe("/admin/lundi/:id", () => {
  it("shows an Adherent the date, the note and the participants, with nothing to edit", () => {
    const html = render(base);
    expect(html).toContain('class="pitch-banner"');
    expect(html).toContain("Bring bibs");
    expect(html).toContain("Ada X");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("session-columns");
    expect(html).not.toContain("Inscrit.e.s");
  });

  it("shows a Session Lead two columns: registered with ticks and counts, participants with Remplir and the note form", () => {
    const html = render(lead);
    expect(html).toContain("session-columns");
    expect(html).toContain("Inscrit.e.s");
    expect(html).toContain("Remplir");
    expect(html).toContain("Changer le nombre");
    expect(html).toContain("<textarea");
    expect(html.match(/class="tick"/g)).toHaveLength(3);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).not.toContain("Annuler la séance");
  });

  it("keeps a past or cancelled Session read only, and offers cancelling to Admins only", () => {
    const past = render({ ...lead, editable: false, session: { ...base.session, isCurrent: false } });
    expect(past).not.toContain("Remplir");
    expect(past).not.toContain("<textarea");
    expect(past).not.toContain('name="intent" value="remove"');
    const admin = render({ ...lead, isAdmin: true });
    expect(admin).toContain("Annuler la séance");
    const cancelled = render({ ...lead, isAdmin: true, session: { ...base.session, cancelled: true } });
    expect(cancelled).not.toContain("Remplir");
    expect(cancelled).not.toContain("Annuler la séance");
    expect(cancelled).toContain("Annulé");
  });
});
