// Builds the Supabase Auth email templates into supabase/templates/*.html.
// Paste each file into Supabase → Authentication → Emails (subject is in the <title>).
// Run: node scripts/build-auth-emails.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const SITE = "https://www.foodrino.com";
const ACCENT = "#ff6b35";
const INK = "#0b0b0e";

const button = (label, url = "{{ .ConfirmationURL }}") => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px">
  <tr><td bgcolor="${ACCENT}" style="border-radius:10px">
    <a href="${url}" target="_blank" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:${INK};text-decoration:none;border-radius:10px">${label}</a>
  </td></tr>
</table>
<p style="margin:20px 0 0;font-size:13px;line-height:20px;color:#71717a">Dugme ne radi? Kopiraj ovaj link u pregledač:<br>
<a href="${url}" style="color:${ACCENT};word-break:break-all">${url}</a></p>`;

const code = `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px">
  <tr><td style="background:#fff4ee;border:1px solid #ffd2bf;border-radius:12px;padding:16px 28px;font-family:'SFMono-Regular',Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:${INK}">{{ .Token }}</td></tr>
</table>`;

const layout = ({ subject, preheader, title, body, action, note }) => `<!doctype html>
<html lang="sr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4f5">
  <tr><td align="center" style="padding:32px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
      <tr><td style="background:${INK};border-radius:16px 16px 0 0;padding:22px 32px">
        <a href="${SITE}" style="text-decoration:none">
          <img src="${SITE}/icons/icon-192-v3.png" width="36" height="36" alt="" style="vertical-align:middle;border-radius:9px;border:0">
          <span style="vertical-align:middle;margin-left:10px;font-size:20px;font-weight:700;color:#ffffff">Foodrino</span>
        </a>
      </td></tr>
      <tr><td style="background:${ACCENT};height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>
      <tr><td style="background:#ffffff;border-radius:0 0 16px 16px;padding:36px 32px 32px">
        <h1 style="margin:0 0 16px;font-size:24px;line-height:32px;font-weight:700;color:${INK}">${title}</h1>
        <p style="margin:0;font-size:16px;line-height:26px;color:#3f3f46">${body}</p>
        ${action}
        <p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #e4e4e7;font-size:13px;line-height:20px;color:#71717a">${note}</p>
      </td></tr>
      <tr><td align="center" style="padding:24px 16px 0;font-size:12px;line-height:18px;color:#a1a1aa">
        Foodrino · kalkulator troška porcije za restorane<br>
        <a href="${SITE}" style="color:#a1a1aa">foodrino.com</a> · <a href="${SITE}/privatnost" style="color:#a1a1aa">Privatnost</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
`;

const ignore = "Ako ovaj zahtev nije tvoj, slobodno zanemari mejl. Tvoj nalog ostaje nepromenjen.";

const templates = {
  confirmation: {
    subject: "Potvrdi svoju email adresu – Foodrino",
    preheader: "Još jedan klik i tvoj Foodrino nalog je spreman.",
    title: "Dobrodošli u Foodrino 👋",
    body: "Hvala na registraciji. Potvrdi svoju email adresu ({{ .Email }}) da aktiviraš nalog i počneš da računaš trošak porcija.",
    action: button("Potvrdi email adresu"),
    note: `Link važi ograničeno vreme. ${ignore}`,
  },
  invite: {
    subject: "Poziv za Foodrino",
    preheader: "Prihvati poziv i napravi svoj Foodrino nalog.",
    title: "Imaš poziv za Foodrino",
    body: "Neko te je pozvao da se pridružiš Foodrino-u. Klikni na dugme ispod da prihvatiš poziv i podesiš svoj nalog.",
    action: button("Prihvati poziv"),
    note: "Ako ne očekuješ ovaj poziv, slobodno zanemari mejl.",
  },
  magic_link: {
    subject: "Tvoj link za prijavu – Foodrino",
    preheader: "Prijavi se u Foodrino jednim klikom.",
    title: "Prijava u Foodrino",
    body: "Klikni na dugme ispod da se prijaviš. Link možeš iskoristiti samo jednom.",
    action: `${button("Prijavi se")}
<p style="margin:20px 0 0;font-size:14px;line-height:22px;color:#3f3f46">Ili unesi jednokratni kod:</p>${code}`,
    note: ignore,
  },
  email_change: {
    subject: "Potvrdi novu email adresu – Foodrino",
    preheader: "Potvrdi promenu email adrese na Foodrino nalogu.",
    title: "Potvrdi novu email adresu",
    body: "Zatražena je promena email adrese sa <strong>{{ .Email }}</strong> na <strong>{{ .NewEmail }}</strong>. Klikni na dugme da potvrdiš promenu.",
    action: button("Potvrdi promenu"),
    note: "Ako ne prepoznaješ ovu promenu, odmah promeni lozinku i javi nam se.",
  },
  recovery: {
    subject: "Resetuj lozinku – Foodrino",
    preheader: "Postavi novu lozinku za svoj Foodrino nalog.",
    title: "Resetovanje lozinke",
    body: "Primili smo zahtev za novu lozinku za nalog {{ .Email }}. Klikni na dugme ispod i izaberi novu lozinku.",
    // token_hash link works in any browser; {{ .ConfirmationURL }} uses PKCE and fails off-device.
    action: button("Postavi novu lozinku", "{{ .SiteURL }}/auth/callback?next=/reset-password&token_hash={{ .TokenHash }}&type=recovery"),
    note: `Link važi ograničeno vreme i može se iskoristiti samo jednom. ${ignore}`,
  },
  reauthentication: {
    subject: "Kod za potvrdu identiteta – Foodrino",
    preheader: "Tvoj jednokratni kod za Foodrino.",
    title: "Potvrdi da si to ti",
    body: "Za ovu osetljivu radnju treba da potvrdimo tvoj identitet. Unesi kod ispod u aplikaciji:",
    action: code,
    note: "Kod važi kratko. Nikome ga ne šalji, Foodrino tim ga nikada neće tražiti.",
  },
};

const out = new URL("../supabase/templates/", import.meta.url);
mkdirSync(out, { recursive: true });
for (const [name, t] of Object.entries(templates)) {
  writeFileSync(new URL(`${name}.html`, out), layout(t));
}
console.log(`wrote ${Object.keys(templates).length} templates to supabase/templates/`);
