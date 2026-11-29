export function phoneLast4(phone: string | null): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits ? digits.slice(-4) : null;
}

const key = (s: string) => s.normalize("NFC").toLocaleLowerCase();

// The short form of a name: first name and surname initial. Adherents with the same first name and
// initial get more letters of the surname, just enough to tell them apart.
export function shortNames(people: { id: string; firstName: string; surname: string }[]): Map<string, string> {
  const groups = new Map<string, typeof people>();
  for (const p of people) {
    const initial = Array.from(key(p.surname))[0] ?? "";
    const k = `${key(p.firstName)}\u0000${initial}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const result = new Map<string, string>();
  for (const group of groups.values()) {
    for (const p of group) {
      const letters = Array.from(p.surname);
      const others = group.filter((o) => o.id !== p.id).map((o) => Array.from(key(o.surname)));
      let n = 1;
      while (n < letters.length && others.some((o) => o.slice(0, n).join("") === Array.from(key(p.surname)).slice(0, n).join(""))) n++;
      result.set(p.id, `${p.firstName} ${letters.slice(0, n).join("")}${n < letters.length ? "." : ""}`);
    }
  }
  return result;
}
