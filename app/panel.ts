import { localePath, prefixFor, type Lang } from "./i18n";
import type { View } from "./views.server";

// Where a signed-in person starts. A Visitor has no panel.
export function panelPath(view: View | null, lang: Lang): string {
  if (view === "admin") return `${prefixFor(lang)}/admin/people`;
  if (view === "adherent") return `${prefixFor(lang)}/me`;
  return localePath(lang);
}

export const MEMBER_LINKS = [
  ["/me", "record.title"],
  ["/adherents", "adherents.title"],
  ["/payments", "payments.title"],
  ["/tournaments", "tournaments.title"],
  ["/open-events", "openEvents.title"],
  ["/sessions", "sessions.link"],
  ["/fields", "fields.link"],
  ["/adherent", "adherent.link"],
] as const;

export const ADMIN_LINKS = [
  ["/admin/people", "admin.people.title"],
  ["/admin/teams", "admin.teams.title"],
  ["/admin/championnat", "admin.championnat.title"],
  ["/admin/tournaments", "admin.tournaments.title"],
  ["/admin/open-events", "admin.openEvents.title"],
  ["/admin/opponents", "admin.opponents.title"],
  ["/admin/payments", "admin.payments.title"],
  ["/admin/seasons", "admin.seasons.title"],
  ["/admin/certificates", "docs.missing.link"],
] as const;
