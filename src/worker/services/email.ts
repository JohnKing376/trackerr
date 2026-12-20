import type { Env } from "../env";

export function emailConfigured(env: Env): boolean {
  return Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
}

export async function sendPasswordResetEmail(env: Env, to: string, name: string, url: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to,
      subject: "Reset your Trackerr password",
      text: `Hi ${name},\n\nUse this link to reset your Trackerr password. It expires in one hour.\n\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
    }),
  });
  if (!res.ok) throw new Error(`Email provider returned ${res.status}`);
}
