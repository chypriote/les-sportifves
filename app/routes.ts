import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("en", "routes/home.tsx", { id: "home-en" }),
  route("adherent", "routes/adherent.tsx"),
  route("en/adherent", "routes/adherent.tsx", { id: "adherent-en" }),
  route("admin/sections/:page", "routes/admin-sections.tsx"),
  ...["", "en/"].flatMap((p) => {
    const id = p ? "-en" : "";
    return [
      route(`${p}reglement`, "routes/reglement.tsx", { id: `reglement${id}` }),
      route(`${p}admin/reglement`, "routes/admin-reglement.tsx", { id: `admin-reglement${id}` }),
    ];
  }),
  route("reglement/documents/:id", "routes/rule-document.tsx"),
  route("section-images/*", "routes/files.tsx"),
  route("contact", "routes/contact.tsx"),
  route("en/contact", "routes/contact.tsx", { id: "contact-en" }),
  route("sign-in", "routes/sign-in.tsx"),
  route("en/sign-in", "routes/sign-in.tsx", { id: "sign-in-en" }),
  ...["", "en/"].flatMap((p) => {
    const id = p ? "-en" : "";
    return [
      route(`${p}fields`, "routes/fields.tsx", { id: `fields${id}` }),
      route(`${p}fields/new`, "routes/field-edit.tsx", { id: `field-new${id}` }),
      route(`${p}fields/:id`, "routes/field.tsx", { id: `field${id}` }),
      route(`${p}fields/:id/edit`, "routes/field-edit.tsx", { id: `field-edit${id}` }),
    ];
  }),
  route("files/:id", "routes/photo.tsx"),
  route("shoe-advice/:id/picture", "routes/shoe-advice-picture.tsx"),
  ...["", "en/"].flatMap((p) => {
    const id = p ? "-en" : "";
    return [
      route(`${p}admin/shoe-advice`, "routes/admin-shoe-advice.tsx", { id: `admin-shoe-advice${id}` }),
      route(`${p}admin/shoe-advice/new`, "routes/admin-shoe-advice-edit.tsx", { id: `admin-shoe-advice-new${id}` }),
      route(`${p}admin/shoe-advice/:id`, "routes/admin-shoe-advice-edit.tsx", { id: `admin-shoe-advice-edit${id}` }),
    ];
  }),
  route("person-files/:kind/:id", "routes/person-file.tsx"),
  route("admin/certificates", "routes/admin-certificates.tsx"),
  route("en/admin/certificates", "routes/admin-certificates.tsx", { id: "admin-certificates-en" }),
  route("sign-out", "routes/sign-out.tsx"),
  route("admin/people", "routes/admin-people.tsx"),
  route("en/admin/people", "routes/admin-people.tsx", { id: "admin-people-en" }),
  route("admin/people/new", "routes/admin-person-new.tsx"),
  route("en/admin/people/new", "routes/admin-person-new.tsx", { id: "admin-person-new-en" }),
  route("admin/people/:id", "routes/admin-person.tsx"),
  route("en/admin/people/:id", "routes/admin-person.tsx", { id: "admin-person-en" }),
  ...["", "en/"].flatMap((p) => {
    const id = p ? "-en" : "";
    return [
      route(`${p}admin/licences`, "routes/admin-licences.tsx", { id: `admin-licences${id}` }),
      route(`${p}admin/licences/new`, "routes/admin-licence.tsx", { id: `admin-licence-new${id}` }),
      route(`${p}admin/licences/:number`, "routes/admin-licence.tsx", { id: `admin-licence${id}` }),
    ];
  }),
  route("adherents", "routes/adherents.tsx"),
  route("en/adherents", "routes/adherents.tsx", { id: "adherents-en" }),
  ...["", "en/"].flatMap((p) => {
    const id = p ? "-en" : "";
    return [
      route(`${p}teams`, "routes/teams.tsx", { id: `teams${id}` }),
      route(`${p}teams/:id`, "routes/team.tsx", { id: `team${id}` }),
      route(`${p}admin/teams`, "routes/admin-teams.tsx", { id: `admin-teams${id}` }, [
        route(":id", "routes/admin-team.tsx", { id: `admin-team${id}` }),
      ]),
      route(`${p}admin/teams/new`, "routes/admin-team-new.tsx", { id: `admin-team-new${id}` }),
      route(`${p}admin/teams/:teamId/fixtures/new`, "routes/admin-fixture.tsx", { id: `admin-fixture-new${id}` }),
      route(`${p}admin/fixtures/:id`, "routes/admin-fixture.tsx", { id: `admin-fixture${id}` }),
      route(`${p}admin/opponents`, "routes/admin-opponents.tsx", { id: `admin-opponents${id}` }),
      route(`${p}opponents/:id`, "routes/opponent.tsx", { id: `opponent${id}` }),
    ];
  }),
  route("licences", "routes/captain-licences.tsx"),
  route("en/licences", "routes/captain-licences.tsx", { id: "captain-licences-en" }),
  route("me", "routes/my-record.tsx"),
  route("en/me", "routes/my-record.tsx", { id: "my-record-en" }),
  route("admin/vault", "routes/admin-vault.tsx"),
  route("en/admin/vault", "routes/admin-vault.tsx", { id: "admin-vault-en" }),
  route("admin/seasons", "routes/admin-seasons.tsx"),
  route("en/admin/seasons", "routes/admin-seasons.tsx", { id: "admin-seasons-en" }),
  route("admin/seasons/new", "routes/admin-season-new.tsx"),
  route("en/admin/seasons/new", "routes/admin-season-new.tsx", { id: "admin-season-new-en" }),
  route("admin/seasons/draft", "routes/admin-season-draft.tsx"),
  route("en/admin/seasons/draft", "routes/admin-season-draft.tsx", { id: "admin-season-draft-en" }),
  route("admin/payments", "routes/admin-payments.tsx"),
  route("en/admin/payments", "routes/admin-payments.tsx", { id: "admin-payments-en" }),
  route("payments", "routes/payments.tsx"),
  route("en/payments", "routes/payments.tsx", { id: "payments-en" }),
  route("admin/change-requests", "routes/admin-change-requests.tsx"),
  route("en/admin/change-requests", "routes/admin-change-requests.tsx", { id: "admin-change-requests-en" }),
  route("admin/tournaments", "routes/admin-tournaments.tsx"),
  route("en/admin/tournaments", "routes/admin-tournaments.tsx", { id: "admin-tournaments-en" }),
  route("admin/tournaments/:id", "routes/admin-tournament.tsx"),
  route("en/admin/tournaments/:id", "routes/admin-tournament.tsx", { id: "admin-tournament-en" }),
  route("tournaments", "routes/tournaments.tsx"),
  route("en/tournaments", "routes/tournaments.tsx", { id: "tournaments-en" }),
  route("admin/open-events", "routes/admin-open-events.tsx"),
  route("en/admin/open-events", "routes/admin-open-events.tsx", { id: "admin-open-events-en" }),
  route("open-events", "routes/open-events.tsx"),
  route("en/open-events", "routes/open-events.tsx", { id: "open-events-en" }),
  route("calendar.ics", "routes/calendar-feed.tsx"),
  route("calendar/team/:token", "routes/team-calendar.tsx"),
  route("admin/lundi", "routes/sessions.tsx"),
  route("en/admin/lundi", "routes/sessions.tsx", { id: "sessions-en" }),
  route("admin/lundi/:id", "routes/session.tsx"),
  route("en/admin/lundi/:id", "routes/session.tsx", { id: "session-en" }),
  route("admin/calendrier-foot-5", "routes/admin-championnat.tsx"),
  route("en/admin/calendrier-foot-5", "routes/admin-championnat.tsx", { id: "admin-championnat-en" }),
  route("calendrier-foot-5", "routes/championnat.tsx"),
  route("en/calendrier-foot-5", "routes/championnat.tsx", { id: "championnat-en" }),
  route("calendrier-foot-7", "routes/calendar-seven.tsx"),
  route("en/calendrier-foot-7", "routes/calendar-seven.tsx", { id: "calendar-seven-en" }),
  route("admin/calendrier-foot-7", "routes/calendar-seven.tsx", { id: "admin-calendar-seven" }),
  route("en/admin/calendrier-foot-7", "routes/calendar-seven.tsx", { id: "admin-calendar-seven-en" }),
  route("championnat/:token/calendar.ics", "routes/championnat-feed.tsx"),
  route("api/auth/*", "routes/auth-api.tsx"),
] satisfies RouteConfig;
