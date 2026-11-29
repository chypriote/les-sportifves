export const fr = {
  "site.name": "Sportif.ve.s",
  "lang.label": "Langue",
  "home.title": "Bienvenue",
  "home.intro": "Le site de l'association arrive bientôt.",
  "signIn.title": "Connexion",
  "signIn.email": "Adresse e-mail",
  "signIn.submit": "Recevoir le lien de connexion",
  "signIn.sent": "Si l'adresse est correcte, un lien de connexion vient d'être envoyé. Il est valable 15 minutes.",
  "signIn.invalidEmail": "Cette adresse e-mail n'est pas valide.",
  "signIn.badLink": "Ce lien est expiré ou a déjà été utilisé. Demandez-en un nouveau.",
  "signIn.link": "Se connecter",
  "signOut": "Se déconnecter",
  "view.visitor": "Vue Visiteur",
  "view.adherent": "Vue Adhérent",
  "view.admin": "Vue Admin",
  "mail.signIn.subject": "Votre lien de connexion",
  "mail.signIn.body":
    "Bonjour,\n\nPour vous connecter, ouvrez ce lien (valable {minutes} minutes, une seule fois) :\n\n{url}\n\nSi vous n'avez rien demandé, ignorez ce message.",
};

export type MessageKey = keyof typeof fr;
