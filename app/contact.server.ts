import { fr } from "./i18n/fr";
import type { Mailer } from "./mail.server";
import { EMAIL } from "./sections";
import { getSection } from "./sections.server";

const MAX_NAME = 200;
const MAX_MESSAGE = 5000;

export type ContactResult = "sent" | "invalid" | "spam" | "unavailable";
export type Verify = (token: string, ip: string) => Promise<boolean>;

export async function verifyTurnstile(
  secret: string,
  token: string,
  ip: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (!token) return false;
  try {
    const response = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    });
    return ((await response.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}

// The message is emailed and then forgotten: nothing here writes to the database.
export async function submitContact(
  deps: { db: D1Database; mailer: Mailer; verify: Verify },
  form: FormData,
  ip: string,
): Promise<ContactResult> {
  const str = (name: string) => String(form.get(name) ?? "").trim();
  if (!(await deps.verify(str("cf-turnstile-response"), ip))) return "spam";
  const name = str("name").replace(/\s+/g, " ");
  const email = str("email");
  const message = str("message");
  if (!name || name.length > MAX_NAME || !EMAIL.test(email) || !message || message.length > MAX_MESSAGE) {
    return "invalid";
  }
  const section = await getSection(deps.db, str("sectionId"));
  const to = section?.kind === "contact_form" ? section.content.recipient : undefined;
  if (!to) return "unavailable";
  await deps.mailer.send({
    to,
    subject: fr["mail.contact.subject"].replace("{name}", name),
    text: fr["mail.contact.body"].replace("{name}", name).replace("{email}", email).replace("{message}", message),
  });
  return "sent";
}
