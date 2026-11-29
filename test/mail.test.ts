import { describe, expect, it } from "vitest";
import { consoleMailer, emailSendingMailer, mailerFor } from "../app/mail.server";

function fakeBinding() {
  const sent: unknown[] = [];
  return { sent, binding: { send: async (m: unknown) => { sent.push(m); return { messageId: "id" }; } } };
}

const mail = { to: "ana@example.org", subject: "Bonjour", text: "Corps du message" };

describe("emailSendingMailer", () => {
  it("sends to, from, subject and text through the binding", async () => {
    const { sent, binding } = fakeBinding();
    await emailSendingMailer(binding, "Sportif.ve.s <contact@example.org>").send(mail);
    expect(sent).toEqual([
      { to: "ana@example.org", from: "Sportif.ve.s <contact@example.org>", subject: "Bonjour", text: "Corps du message" },
    ]);
  });
});

describe("mailerFor", () => {
  it("uses the binding when it and the sender address are set", async () => {
    const { sent, binding } = fakeBinding();
    await mailerFor({ EMAIL: binding, MAIL_FROM: "contact@example.org" }).send(mail);
    expect(sent).toHaveLength(1);
  });

  it.each([
    ["no binding", { MAIL_FROM: "contact@example.org" }],
    ["no sender address", { EMAIL: fakeBinding().binding, MAIL_FROM: "" }],
  ])("falls back to the console with %s", async (_name, env) => {
    expect(mailerFor(env)).toBe(consoleMailer);
  });
});
