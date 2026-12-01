export function sqlText(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

// The Season runs September to June, named by its years (2026-27).
export function currentSeasonFor(today: Date) {
  const y = today.getUTCMonth() >= 8 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  const name = `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  return { id: name, name, startDate: `${y}-09-01`, endDate: `${y + 1}-06-30` };
}

// Safe to run twice: it adds nothing that is already there.
export function seedSql(adminEmail: string, today: Date): string {
  const s = currentSeasonFor(today);
  const email = adminEmail.trim().toLowerCase();
  return [
    `INSERT OR IGNORE INTO seasons (id, name, start_date, end_date, is_current) SELECT ${sqlText(s.id)}, ${sqlText(s.name)}, ${sqlText(s.startDate)}, ${sqlText(s.endDate)}, 1 WHERE NOT EXISTS (SELECT 1 FROM seasons WHERE is_current = 1);`,
    `INSERT OR IGNORE INTO people (id, first_name, surname, email, is_admin) VALUES (${sqlText(crypto.randomUUID())}, 'Admin', 'Admin', ${sqlText(email)}, 1);`,
    `UPDATE people SET is_admin = 1 WHERE lower(email) = ${sqlText(email)};`,
  ].join("\n");
}
