export type AuthEmailKind = 'reset-password' | 'verify-email';

const copy: Record<
  AuthEmailKind,
  { subject: string; heading: string; intro: string; cta: string }
> = {
  'reset-password': {
    subject: 'Reset hasła — BezBarier',
    heading: 'Ustaw nowe hasło',
    intro:
      'Otrzymaliśmy prośbę o reset hasła do konta BezBarier. Użyj przycisku poniżej, aby wybrać nowe hasło. Link jest jednorazowy i wygasa.',
    cta: 'Ustaw nowe hasło',
  },
  'verify-email': {
    subject: 'Potwierdź e-mail — BezBarier',
    heading: 'Potwierdź adres e-mail',
    intro:
      'Dziękujemy za rejestrację w BezBarier. Potwierdź adres e-mail, aby korzystać z mapy, zgłoszeń barier i tras dopasowanych do profilu dostępności.',
    cta: 'Potwierdź e-mail',
  },
};

/** Accessible, table-based HTML for email clients + plain-text twin. */
export function buildAuthEmail(kind: AuthEmailKind, actionUrl: string) {
  const { subject, heading, intro, cta } = copy[kind];
  const safeUrl = actionUrl.replace(/"/g, '&quot;');

  const text = [
    `BezBarier — ${heading}`,
    '',
    intro,
    '',
    `${cta}:`,
    actionUrl,
    '',
    'Jeśli nie prosiłeś o tę wiadomość, zignoruj ją.',
    '— Zespół BezBarier',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f0;color:#1f241c;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f0;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #d9d6ce;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#1f241c;color:#f7f5ef;padding:20px 24px;font-size:20px;font-weight:700;letter-spacing:0.02em;">
              BezBarier
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 8px;font-size:22px;line-height:1.3;font-weight:700;color:#1f241c;">
              ${heading}
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 20px;font-size:16px;line-height:1.55;color:#2a3128;">
              ${intro}
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 28px;" align="left">
              <a href="${safeUrl}"
                 style="display:inline-block;min-height:44px;line-height:44px;padding:0 20px;background:#1f241c;color:#f7f5ef;text-decoration:none;border-radius:8px;font-size:16px;font-weight:600;">
                ${cta}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 24px;font-size:14px;line-height:1.5;color:#4a5248;">
              Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:<br />
              <a href="${safeUrl}" style="color:#1f241c;word-break:break-all;">${safeUrl}</a>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;border-top:1px solid #e8e5dc;font-size:13px;line-height:1.45;color:#5c645a;">
              Nawigacja piesza i zgłoszenia barier dostępności. Jeśli nie prosiłeś o tę wiadomość, zignoruj ją.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
