export type Mail = { to: string; subject: string; text: string };

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

// Local development and tests: prints the email in the server log.
export const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.log(`\n--- email to ${to} ---\nSubject: ${subject}\n\n${text}\n---`);
  },
};

type EmailBinding = { send(message: { to: string; from: string; subject: string; text: string }): Promise<unknown> };

export function emailSendingMailer(binding: EmailBinding, from: string): Mailer {
  return {
    async send({ to, subject, text }) {
      await binding.send({ to, from, subject, text });
    },
  };
}

// The real mailer needs both the Email Sending binding and the sender address (MAIL_FROM);
// without them, as in local development and tests, emails are printed.
export function mailerFor(env: { EMAIL?: EmailBinding; MAIL_FROM?: string }): Mailer {
  return env.EMAIL && env.MAIL_FROM ? emailSendingMailer(env.EMAIL, env.MAIL_FROM) : consoleMailer;
}
