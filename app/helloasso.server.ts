import { playerLevelFromAnswer, regularityFromAnswer, type PlayerLevel, type Regularity } from "./memberships";

export type HelloAssoPayment = {
  id: string;
  amountCents: number;
  date: string;
  payer: { firstName: string; lastName: string; email: string };
  teamPreference: string | null;
  // The name of the price that the person chose; an export file with no price column has none.
  priceName: string | null;
  playerLevel: PlayerLevel | null;
  regularity: Regularity | null;
};

// A form 1 order, paid or not: a man on the Wait List registers for free.
export type HelloAssoRegistration = {
  id: string;
  registeredAt: string;
  free: boolean;
  payer: { firstName: string; lastName: string; email: string };
};

// The import only needs this; tests give it a fake so no test reaches HelloAsso.
export interface HelloAssoClient {
  listMembershipPayments(formSlug: string): Promise<HelloAssoPayment[]>;
  listEventPayments(formSlug: string): Promise<HelloAssoPayment[]>;
  listEventRegistrations(formSlug: string): Promise<HelloAssoRegistration[]>;
}

// Only the Season form needs this, so the import fakes need not have it.
export interface HelloAssoPrices {
  listMembershipPrices(formSlug: string): Promise<string[]>;
}

type Credentials = { clientId: string; clientSecret: string; organizationSlug: string };

type Order = {
  id?: number | string;
  date?: string;
  amount?: { total?: number };
  payer?: { firstName?: string; lastName?: string; email?: string };
  items?: { name?: string; customFields?: { name?: string; answer?: string }[] }[];
  payments?: { id: number | string; amount: number; date: string; state: string }[];
};

const API = "https://api.helloasso.com";
const TEAM_FIELD = /[ée]quipe|team/i;
const PLAYER_LEVEL_FIELD = /niveau|level/i;

// The Player Level is the answer to the question that names a level. The Régularité is found by its answer: no other question has one of the 5 texts.
function formAnswers(fields: { name: string; answer: string }[]) {
  const first = <T,>(values: (T | null)[]) => values.find((v) => v !== null) ?? null;
  return {
    playerLevel: first(fields.filter((f) => PLAYER_LEVEL_FIELD.test(f.name)).map((f) => playerLevelFromAnswer(f.answer))),
    regularity: first(fields.map((f) => regularityFromAnswer(f.answer))),
  };
}

export function paymentsFromOrders(orders: Order[]): HelloAssoPayment[] {
  return orders.flatMap((order) => {
    const fields = (order.items ?? []).flatMap((i) => i.customFields ?? []).map((f) => ({ name: f.name ?? "", answer: f.answer ?? "" }));
    const answer = fields.find((f) => TEAM_FIELD.test(f.name) && f.answer.trim())?.answer;
    const priceName = order.items?.find((i) => i.name?.trim())?.name?.trim() ?? null;
    return (order.payments ?? [])
      .filter((p) => p.state === "Authorized")
      .map((p) => ({
        id: String(p.id),
        amountCents: p.amount,
        date: p.date.slice(0, 10),
        payer: {
          firstName: order.payer?.firstName ?? "",
          lastName: order.payer?.lastName ?? "",
          email: (order.payer?.email ?? "").trim().toLowerCase(),
        },
        teamPreference: answer?.trim() || null,
        priceName,
        ...formAnswers(fields),
      }));
  });
}

export function registrationsFromOrders(orders: Order[]): HelloAssoRegistration[] {
  return orders.map((order) => ({
    id: String(order.id),
    registeredAt: order.date ?? "",
    free: (order.amount?.total ?? 0) === 0,
    payer: {
      firstName: order.payer?.firstName ?? "",
      lastName: order.payer?.lastName ?? "",
      email: (order.payer?.email ?? "").trim().toLowerCase(),
    },
  }));
}

export function createHelloAssoClient(credentials: Credentials, fetchFn: typeof fetch = fetch): HelloAssoClient & HelloAssoPrices {
  async function token() {
    const res = await fetchFn(`${API}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
      }),
    });
    if (!res.ok) throw new Error(`HelloAsso sign-in failed (${res.status})`);
    return ((await res.json()) as { access_token: string }).access_token;
  }

  async function listOrders(formType: "Membership" | "Event", formSlug: string) {
    const bearer = await token();
    const orders: Order[] = [];
    // The end of the list is an empty page, not a missing token.
    for (let pageIndex = 1; ; pageIndex++) {
      const url = `${API}/v5/organizations/${credentials.organizationSlug}/forms/${formType}/${encodeURIComponent(formSlug)}/orders?withDetails=true&pageSize=100&pageIndex=${pageIndex}`;
      const res = await fetchFn(url, { headers: { authorization: `Bearer ${bearer}` } });
      if (!res.ok) throw new Error(`HelloAsso orders failed (${res.status})`);
      const { data } = (await res.json()) as { data: Order[] };
      if (!data.length) break;
      orders.push(...data);
    }
    return orders;
  }

  const listPayments = async (formType: "Membership" | "Event", formSlug: string) => paymentsFromOrders(await listOrders(formType, formSlug));

  return {
    listMembershipPayments: (formSlug) => listPayments("Membership", formSlug),
    listEventPayments: (formSlug) => listPayments("Event", formSlug),
    listEventRegistrations: async (formSlug) => registrationsFromOrders(await listOrders("Event", formSlug)),
    listMembershipPrices: async (formSlug) => {
      const url = `${API}/v5/organizations/${credentials.organizationSlug}/forms/Membership/${encodeURIComponent(formSlug)}/public`;
      const res = await fetchFn(url, { headers: { authorization: `Bearer ${await token()}` } });
      if (!res.ok) throw new Error(`HelloAsso form failed (${res.status})`);
      const { tiers } = (await res.json()) as { tiers?: { label?: string }[] };
      return (tiers ?? []).map((tier) => tier.label?.trim() ?? "").filter(Boolean);
    },
  };
}

export function helloAssoClientFromEnv(env: Cloudflare.Env): (HelloAssoClient & HelloAssoPrices) | null {
  const { HELLOASSO_CLIENT_ID, HELLOASSO_CLIENT_SECRET, HELLOASSO_ORGANIZATION } = env;
  if (!HELLOASSO_CLIENT_ID || !HELLOASSO_CLIENT_SECRET || !HELLOASSO_ORGANIZATION) return null;
  return createHelloAssoClient({
    clientId: HELLOASSO_CLIENT_ID,
    clientSecret: HELLOASSO_CLIENT_SECRET,
    organizationSlug: HELLOASSO_ORGANIZATION,
  });
}

// Parses a CSV text; the delimiter is the one used most in the header line (HelloAsso exports use ";").
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const header = src.split(/\r?\n/, 1)[0];
  const delimiter = (header.match(/;/g)?.length ?? 0) >= (header.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const COLUMNS = {
  id: ["numero de paiement", "reference paiement", "id paiement", "payment id"],
  amount: ["montant", "montant total", "montant du paiement", "amount"],
  date: ["date du paiement", "date paiement", "date", "payment date"],
  email: ["email payeur", "e mail payeur", "email du payeur", "payer email", "email"],
  firstName: ["prenom payeur", "prenom du payeur", "payer first name", "prenom"],
  lastName: ["nom payeur", "nom du payeur", "payer last name", "nom"],
};
const PRICE_COLUMNS = ["tarif", "formule"];

export type ExportRow = { line: number; payment: HelloAssoPayment } | { line: number; reason: string };

// One result per data row; a row that cannot be read is reported with its line and does not stop the others.
export function paymentsFromExport(text: string): ExportRow[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) return [];
  const names = header.map(normalize);
  const at = (candidates: string[]) => names.findIndex((n) => candidates.includes(n));
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([k, v]) => [k, at(v)])) as Record<keyof typeof COLUMNS, number>;
  const team = names.findIndex((n) => TEAM_FIELD.test(n));
  const price = names.findIndex((n) => PRICE_COLUMNS.includes(n));
  const missing = (Object.keys(index) as (keyof typeof COLUMNS)[]).find((k) => index[k] < 0);
  if (missing) return rows.map((_, i) => ({ line: i + 2, reason: `column:${missing}` }));
  return rows.map((cells, i) => {
    const line = i + 2;
    const get = (k: keyof typeof COLUMNS) => (cells[index[k]] ?? "").trim();
    const amount = get("amount").replace(/[\s€ ]/g, "").replace(",", ".");
    const cents = /^\d+(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : null;
    const date = get("date").match(/^(\d{4}-\d{2}-\d{2})|^(\d{2})\/(\d{2})\/(\d{4})/);
    const iso = date ? (date[1] ?? `${date[4]}-${date[3]}-${date[2]}`) : null;
    if (!get("id")) return { line, reason: "id" };
    if (cents === null) return { line, reason: "amount" };
    if (!iso || Number.isNaN(Date.parse(iso))) return { line, reason: "date" };
    return {
      line,
      payment: {
        id: get("id"),
        amountCents: cents,
        date: iso,
        payer: { firstName: get("firstName"), lastName: get("lastName"), email: get("email").toLowerCase() },
        teamPreference: (team >= 0 ? cells[team]?.trim() : "") || null,
        priceName: (price >= 0 ? cells[price]?.trim() : "") || null,
        ...formAnswers(cells.map((answer, c) => ({ name: header[c] ?? "", answer }))),
      },
    };
  });
}
