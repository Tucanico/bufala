// The one place for Bufala's contact address. Cloudflare Email Routing forwards
// it, for free, to the founder's own inbox (set up 2026-12-22), so replies go
// out from that inbox. The privacy notice must use the same address.
export const CONTACT_EMAIL = "info@bufala.app";

// Where people forward a suspicious email to have it checked (email-check.ts).
// Cloudflare Email Routing hands it to the Worker in email-worker/.
export const CHECK_EMAIL = "controlla@bufala.app";

// Bufala's WhatsApp number, where people forward a message to have it checked
// (whatsapp-check.ts). Registered on the Cloud API on 2026-12-29. The webhook
// answers only the number whose Meta ID is in WHATSAPP_PHONE_NUMBER_ID, so a
// new number means changing both.
export const CHECK_WHATSAPP = "+39 353 449 0089";

// wa.me opens a chat with Bufala in WhatsApp, on a phone or a computer, with
// `text` already written when it's given.
export function whatsappChatLink(text?: string) {
  const link = `https://wa.me/${CHECK_WHATSAPP.replace(/\D/g, "")}`;
  return text ? `${link}?text=${encodeURIComponent(text)}` : link;
}
