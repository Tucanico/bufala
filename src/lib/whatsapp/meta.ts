import { MAX_SCREENSHOT_BYTES } from "../check/limits";

// The two calls to Meta's WhatsApp Cloud API: download a screenshot someone
// sent, and send the answer. Read on Meta's pages on 2026-12-29 (media, text
// messages, business-scoped user IDs). Only status codes are ever logged.

export const GRAPH = "https://graph.facebook.com/v27.0";
const TIMEOUT_MS = 10_000;

type Env = Record<string, string | undefined>;
type Options = { fetcher?: typeof fetch; env?: Env };

// Someone with a WhatsApp username may come with no phone number, only the
// user ID Meta gives them; Meta then takes the reply addressed to that ID.
export type Recipient = { phone?: string; userId?: string };

// Where Meta serves media from. The token goes with the download, so it is
// never sent to an address elsewhere, whatever the answer says.
function isMetaAddress(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && /(?:^|\.)(?:fbsbx\.com|facebook\.com|whatsapp\.net)$/.test(hostname);
  } catch {
    return false;
  }
}

export async function downloadImage(
  mediaId: string,
  { fetcher = fetch, env = process.env }: Options = {},
): Promise<Blob | "too_big" | "failed"> {
  const token = env.WHATSAPP_ACCESS_TOKEN;
  if (!token) return "failed";
  const authorization = { authorization: `Bearer ${token}` };
  try {
    // First where the image is (an address valid for five minutes), then the image.
    const about = await fetcher(`${GRAPH}/${encodeURIComponent(mediaId)}`, {
      headers: authorization,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!about.ok) {
      console.error(`WhatsApp media lookup failed: http_${about.status}`);
      return "failed";
    }
    const media = (await about.json()) as { url?: unknown; mime_type?: unknown; file_size?: unknown };
    if (Number(media.file_size) > MAX_SCREENSHOT_BYTES) return "too_big";
    if (typeof media.url !== "string" || !isMetaAddress(media.url)) {
      console.error("WhatsApp media lookup failed: unexpected address");
      return "failed";
    }
    const download = await fetcher(media.url, { headers: authorization, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!download.ok) {
      console.error(`WhatsApp media download failed: http_${download.status}`);
      return "failed";
    }
    const bytes = await download.arrayBuffer();
    if (bytes.byteLength > MAX_SCREENSHOT_BYTES) return "too_big";
    return new Blob([bytes], { type: typeof media.mime_type === "string" ? media.mime_type : "" });
  } catch (error) {
    console.error("WhatsApp media download failed:", (error as Error)?.name ?? "unknown");
    return "failed";
  }
}

export async function sendText(
  recipient: Recipient,
  body: string,
  { fetcher = fetch, env = process.env }: Options = {},
): Promise<"sent" | "not_set_up" | { failed: string }> {
  const token = env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return "not_set_up";
  // Meta uses "to" when both are given, so only one is.
  const address = recipient.phone ? { to: recipient.phone } : { recipient: recipient.userId };
  try {
    const response = await fetcher(`${GRAPH}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...address,
        type: "text",
        // A preview of the disclaimer page would push the answer up the screen.
        text: { body, preview_url: false },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      // Meta's own code says why, as in the hourly check (health.ts).
      const answer = (await response.json().catch(() => null)) as { error?: { code?: unknown } } | null;
      const code = answer?.error?.code;
      const failed = typeof code === "number" ? `http_${response.status}_code_${code}` : `http_${response.status}`;
      console.error(`WhatsApp reply failed: ${failed}`);
      return { failed };
    }
    return "sent";
  } catch (error) {
    const failed = (error as Error)?.name === "TimeoutError" ? "timeout" : "unreachable";
    console.error(`WhatsApp reply failed: ${failed}`);
    return { failed };
  }
}
