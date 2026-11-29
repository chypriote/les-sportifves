export type Mail = { to: string; subject: string; text: string };

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

// No email provider is chosen yet (ticket #35): this prints the email in the
// server log, which is how it is read in local development.
export const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.log(`\n--- email to ${to} ---\nSubject: ${subject}\n\n${text}\n---`);
  },
};
