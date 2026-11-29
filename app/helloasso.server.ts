export type HelloAssoPayment = {
  id: string;
  amountCents: number;
  date: string;
  payer: { firstName: string; lastName: string; email: string };
  teamPreference: string | null;
};

// The import only needs this; tests give it a fake so no test reaches HelloAsso.
export interface HelloAssoClient {
  listMembershipPayments(formSlug: string): Promise<HelloAssoPayment[]>;
  listEventPayments(formSlug: string): Promise<HelloAssoPayment[]>;
}

type Credentials = { clientId: string; clientSecret: string; organizationSlug: string };

type Order = {
  payer?: { firstName?: string; lastName?: string; email?: string };
  items?: { customFields?: { name?: string; answer?: string }[] }[];
  payments?: { id: number | string; amount: number; date: string; state: string }[];
};

const API = "https://api.helloasso.com";
const TEAM_FIELD = /[ée]quipe|team/i;

export function paymentsFromOrders(orders: Order[]): HelloAssoPayment[] {
  return orders.flatMap((order) => {
    const answer = order.items
      ?.flatMap((i) => i.customFields ?? [])
      .find((f) => f.name && TEAM_FIELD.test(f.name) && f.answer?.trim())?.answer;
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
      }));
  });
}

export function createHelloAssoClient(credentials: Credentials, fetchFn: typeof fetch = fetch): HelloAssoClient {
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

  async function listPayments(formType: "Membership" | "Event", formSlug: string) {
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
    return paymentsFromOrders(orders);
  }

  return {
    listMembershipPayments: (formSlug) => listPayments("Membership", formSlug),
    listEventPayments: (formSlug) => listPayments("Event", formSlug),
  };
}

export function helloAssoClientFromEnv(env: Cloudflare.Env): HelloAssoClient | null {
  const { HELLOASSO_CLIENT_ID, HELLOASSO_CLIENT_SECRET, HELLOASSO_ORGANIZATION } = env;
  if (!HELLOASSO_CLIENT_ID || !HELLOASSO_CLIENT_SECRET || !HELLOASSO_ORGANIZATION) return null;
  return createHelloAssoClient({
    clientId: HELLOASSO_CLIENT_ID,
    clientSecret: HELLOASSO_CLIENT_SECRET,
    organizationSlug: HELLOASSO_ORGANIZATION,
  });
}
