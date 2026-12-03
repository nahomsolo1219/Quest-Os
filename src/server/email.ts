// Transactional email through Resend's HTTP API (D702). No SDK: one fetch. Without RESEND_API_KEY nothing is sent
// (the app keeps working; password resets then go through an owner on Settings → Team).
// No next/* imports: Better Auth calls this from inside its handler.

export type Email = { to: string; subject: string; html: string; text: string };

export function emailEnabled(): boolean {
  return !!process.env.RESEND_API_KEY;
}

/** Sends one email. Returns false (and logs) instead of throwing, so a mail outage never breaks a request. */
export async function sendEmail(e: Email): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn(`[email] RESEND_API_KEY not set; not sending "${e.subject}"`);
    return false;
  }
  const from = process.env.EMAIL_FROM || "Quest Meals <no-reply@questaddis.com>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [e.to], subject: e.subject, html: e.html, text: e.text }),
    });
    if (!res.ok) {
      console.error(`[email] Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[email] Resend request failed", err);
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function resetPasswordEmail(to: string, name: string, url: string): Email {
  const first = name.trim().split(/\s+/)[0] || "there";
  return {
    to,
    subject: "Reset your Quest password",
    text: `Hi ${first},\n\nSomeone (hopefully you) asked to reset your Quest password. Open this link within 1 hour to choose a new one:\n\n${url}\n\nIf you didn't ask, ignore this email; your password stays the same.\n\nQuest Meals`,
    html: `<!doctype html><html><body style="margin:0;background:#EAF3DD;font-family:Inter,Arial,sans-serif;color:#11301A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FDFEFB;border-radius:16px;padding:28px">
<tr><td style="font-size:22px;font-weight:800;color:#11301A;padding-bottom:4px">Quest</td></tr>
<tr><td style="font-size:20px;font-weight:700;padding:12px 0 8px">Reset your password</td></tr>
<tr><td style="font-size:15px;line-height:1.5;padding-bottom:20px">Hi ${esc(first)}, someone (hopefully you) asked to reset your Quest password. The link works for 1 hour.</td></tr>
<tr><td style="padding-bottom:20px"><a href="${esc(url)}" style="display:inline-block;background:#11301A;color:#F3F9EB;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">Choose a new password</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#2E3830">If you didn't ask, ignore this email; your password stays the same.</td></tr>
</table></td></tr></table></body></html>`,
  };
}
