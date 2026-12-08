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

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f4f1f8;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="display:none;max-height:0;overflow:hidden;opacity:0">A message from SchoolOS, the school management platform.</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1f8"><tr><td align="center" style="padding:32px 12px"><table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;border-collapse:separate;border-spacing:0"><tr><td style="padding:0 4px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:12px"><img src="${escapeHtml(logoUrl)}" width="48" height="48" alt="SchoolOS" style="display:block;width:48px;height:48px;border:0;border-radius:12px"></td><td style="font-size:20px;font-weight:700;letter-spacing:-.3px;color:#7027b8">SchoolOS<span style="color:#f38020">.</span><div style="padding-top:3px;font-size:12px;font-weight:400;letter-spacing:0;color:#64748b">School management, made simple.</div></td></tr></table></td></tr><tr><td style="border-top:4px solid #f38020;border-radius:14px;background:#fff;box-shadow:0 8px 28px rgba(34,24,55,.08);overflow:hidden"><div style="padding:4px 24px;color:#172033;line-height:1.6">${content}</div></td></tr><tr><td align="center" style="padding:20px 12px 0;color:#64748b;font-size:12px;line-height:1.6">Sent by SchoolOS · School management platform<br><a href="${escapeHtml(siteUrl)}" style="color:#7027b8;text-decoration:underline">Visit SchoolOS</a></td></tr></table></td></tr></table></body></html>`;
}
