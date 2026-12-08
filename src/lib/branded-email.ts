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
  const logoUrl = getAuthRedirectUrl("/schoolos-favicon-192.png", fallbackSiteUrl);

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#f5f6fa;font-family:Arial,Helvetica,sans-serif;color:#172033">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">An important update from SchoolOS.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6fa">
      <tr><td align="center" style="padding:36px 12px">
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" style="width:100%;max-width:620px;border-collapse:separate;border-spacing:0">
          <tr><td style="padding:0 4px 18px">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="padding-right:11px"><img src="${escapeHtml(logoUrl)}" width="42" height="42" alt="SchoolOS" style="display:block;width:42px;height:42px;border:0;border-radius:11px"></td>
                <td style="font-size:20px;font-weight:700;letter-spacing:-.35px;color:#4f1f7e">
                  SchoolOS<span style="color:#f38020">.</span>
                  <div style="padding-top:3px;font-size:10px;font-weight:700;letter-spacing:1.1px;color:#788092">SCHOOL MANAGEMENT PLATFORM</div>
                </td>
              </tr>
            </table>
          </td></tr>
          <tr><td style="border:1px solid #e7e8ef;border-top:4px solid #7027b8;border-radius:16px;background:#fff;overflow:hidden">
            <div style="padding:32px 32px 34px;color:#172033;line-height:1.65">${content}</div>
          </td></tr>
          <tr><td align="center" style="padding:19px 12px 0;color:#788092;font-size:11px;line-height:1.7">
            Sent by SchoolOS. For account or billing help, contact your school administrator.<br>
            <a href="${escapeHtml(siteUrl)}" style="color:#5d2a8b;font-weight:700;text-decoration:none">Visit SchoolOS</a>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
