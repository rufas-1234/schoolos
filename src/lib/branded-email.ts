import { getAuthRedirectUrl } from "./supabase/auth-redirect";

const fallbackSiteUrl = "https://www.kamlytics.com";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;",
    };
    return entities[character]!;
  });
}

function getEmailBody(html: string) {
  return html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
}

export function buildBrandedEmailHtml(html: string) {
  const content = getEmailBody(html).trim();
  const siteUrl = getAuthRedirectUrl("/", fallbackSiteUrl);
  const logoUrl = getAuthRedirectUrl("/api/platform/branding/logo", fallbackSiteUrl);

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">An important update from Kamlytics SchoolOS.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff">
      <tr><td align="center" style="padding:32px 12px">
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" style="width:100%;max-width:620px;border-collapse:separate;border-spacing:0">
          <tr><td style="padding:0 4px 18px">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="padding-right:14px"><img src="${escapeHtml(logoUrl)}" width="56" height="56" alt="Kamlytics SchoolOS logo" style="display:block;width:56px;height:56px;border:0;object-fit:contain"></td>
                <td style="font-size:20px;font-weight:700;letter-spacing:-.35px;color:#111">
                  Kamlytics SchoolOS
                  <div style="padding-top:3px;font-size:10px;font-weight:700;letter-spacing:1.1px;color:#555">SCHOOL MANAGEMENT PLATFORM</div>
                </td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="border:1px solid #d5d5d5;border-radius:12px;background:#fff;overflow:hidden">
            <div style="padding:30px 32px 32px;color:#111;line-height:1.65">${content}</div>
          </td></tr>
          <tr><td align="center" style="padding:19px 12px 0;color:#555;font-size:11px;line-height:1.7">
            Sent by Kamlytics SchoolOS. For account or billing help, contact your school administrator.<br>
            <a href="${escapeHtml(siteUrl)}" style="color:#111;font-weight:700;text-decoration:underline">Visit Kamlytics SchoolOS</a>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
