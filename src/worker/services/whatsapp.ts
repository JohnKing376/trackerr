import type { Env } from "../env";

export function whatsappConfigured(env: Env): boolean {
  return Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
}

/**
 * Sends a WhatsApp message through the Meta WhatsApp Cloud API.
 * Note: business-initiated messages outside a 24h customer window need an
 * approved template. Set WHATSAPP_TEMPLATE to use one; otherwise a text body is sent.
 */
export async function sendWhatsApp(env: Env & { WHATSAPP_TEMPLATE?: string }, to: string, name: string, teamName: string) {
  const text = `Hey ${name}! You haven't submitted your Trackerr update for ${teamName} today. Take a moment to document your progress: ${env.APP_URL}/app/dashboard`;
  const payload = env.WHATSAPP_TEMPLATE
    ? {
        messaging_product: "whatsapp",
        to: to.replace(/^\+/, ""),
        type: "template",
        template: {
          name: env.WHATSAPP_TEMPLATE,
          language: { code: "en" },
          components: [{ type: "body", parameters: [{ type: "text", text: name }, { type: "text", text: teamName }] }],
        },
      }
    : { messaging_product: "whatsapp", to: to.replace(/^\+/, ""), type: "text", text: { body: text } };
  const res = await fetch(`https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`WhatsApp API ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
