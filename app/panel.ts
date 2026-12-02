import { langFromPath, localePath, prefixFor, type Lang } from "./i18n";
import type { MessageKey } from "./i18n/fr";
import type { View } from "./session.server";

// Where a signed-in person starts. A Visitor has no panel.
export function panelPath(view: View | null, lang: Lang): string {
  if (view === "admin") return `${prefixFor(lang)}/admin/people`;
  if (view === "adherent") return `${prefixFor(lang)}/me`;
  return localePath(lang);
}

export type Space = "me" | "admin";

// The sidebar shows the Administration space under /admin, Mon espace elsewhere.
export function spaceFor(pathname: string): Space {
  const rest = langFromPath(pathname) === "en" ? pathname.slice("/en".length) : pathname;
  return rest === "/admin" || rest.startsWith("/admin/") ? "admin" : "me";
}

type Link = readonly [path: string, key: MessageKey];
export type LinkGroup = { title: MessageKey; links: readonly Link[] };

// What the signed-in person may open.
export type NavAccess = { licences: boolean; calendarFive: boolean; calendarSeven: boolean };

// Order and groups follow #126.
export function memberGroups(access: NavAccess | null): readonly LinkGroup[] {
  return [
    {
      title: "panel.group.me",
      links: [
        ["/me", "record.title"],
        ["/payments", "payments.title"],
        ...(access?.licences ? ([["/licences", "licences.title"]] as const) : []),
      ],
    },
    {
      title: "panel.group.club",
      links: [
        ...(access?.calendarFive ? ([["/championnat", "calendar5.link"]] as const) : []),
        ...(access?.calendarSeven ? ([["/calendrier-foot-7", "calendar7.link"]] as const) : []),
        ["/fields", "fields.link"],
        ["/adherents", "adherents.title"],
        ["/adherent", "adherent.link"],
      ],
    },
    {
      title: "panel.group.also",
      links: [
        ["/teams", "teams.title"],
        ["/sessions", "sessions.link"],
        ["/tournaments", "tournaments.title"],
        ["/open-events", "openEvents.title"],
      ],
    },
  ];
}

export const ADMIN_GROUPS: readonly LinkGroup[] = [
  {
    title: "panel.group.members",
    links: [
      ["/admin/people", "admin.people.title"],
      ["/admin/payments", "admin.payments.title"],
      ["/admin/licences", "licences.title"],
      ["/admin/certificates", "docs.missing.link"],
      ["/admin/change-requests", "changeRequests.title"],
    ],
  },
  {
    title: "panel.group.events",
    links: [
      ["/admin/tournaments", "admin.tournaments.title"],
      ["/sessions", "sessions.link"],
      ["/admin/open-events", "admin.openEvents.title"],
    ],
  },
  {
    title: "panel.group.season",
    links: [
      ["/admin/teams", "admin.teams.title"],
      ["/admin/championnat", "admin.championnat.title"],
      ["/calendrier-foot-7", "calendar7.link"],
      ["/admin/opponents", "admin.opponents.title"],
    ],
  },
  {
    title: "panel.group.fields",
    links: [
      ["/fields", "fields.link"],
      ["/admin/shoe-advice", "shoeAdvice.title"],
    ],
  },
  {
    title: "panel.group.site",
    links: [
      ["/admin/sections/public", "admin.title"],
      ["/admin/seasons", "admin.seasons.title"],
      ["/admin/vault", "vault.title"],
    ],
  },
];
