// The one place for Bufala's contact address. Cloudflare Email Routing forwards
// it, for free, to the founder's own inbox (set up 2026-12-22), so replies go
// out from that inbox. The privacy notice must use the same address.
export const CONTACT_EMAIL = "info@bufala.app";

// Where people forward a suspicious email to have it checked (email-check.ts).
// Cloudflare Email Routing hands it to the Worker in email-worker/.
export const CHECK_EMAIL = "controlla@bufala.app";
