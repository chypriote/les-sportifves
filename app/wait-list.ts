import { formatDate } from "./dates";
import { fr } from "./i18n/fr";

export type Waiting = { carriedOver: boolean; sundays: number; registeredAt: string; id: string };

// Men not picked from the previous Wait List first, then fewest Sunday Tournaments, then earliest registration.
export function orderWaitList<T extends Waiting>(entries: T[]): T[] {
  return [...entries].sort(
    (a, b) =>
      Number(b.carriedOver) - Number(a.carriedOver) ||
      a.sundays - b.sundays ||
      a.registeredAt.localeCompare(b.registeredAt) ||
      a.id.localeCompare(b.id),
  );
}

// An Adherent who is a woman or a non-binary woman follows the women rule, so she pays on form 1.
export function followsWomenRule(gender: string | null): boolean {
  return gender === "woman" || gender === "non_binary_woman";
}

export function invitationMail(date: string, link: string): { subject: string; text: string } {
  const fill = (s: string) => s.replace("{date}", formatDate("fr", date)).replace("{link}", link);
  return { subject: fill(fr["mail.invitation.subject"]), text: fill(fr["mail.invitation.body"]) };
}
