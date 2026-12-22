// The daily limits for checks by email (decided 2026-12-22), counted in
// Cloudflare KV. KV is free up to 1,000 writes a day: each check writes twice
// (the sender's count and the day's total), so 300 checks stay well inside.
export const PER_SENDER = 10;
export const PER_DAY = 300;
// Vercel takes request bodies up to 4.5 MB.
export const MAX_RAW_BYTES = 4 * 1024 * 1024;
// Counters outlive their UTC day a little, then KV deletes them.
const KEEP_SECONDS = 2 * 24 * 60 * 60;

// A sender is stored only as a keyed hash, so the counters can't be turned
// back into addresses without the secret.
async function hash(secret, value) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// What to do with an email: "ok" to check it, "sender" or "total" to say a
// limit is reached (once a day for the sender), "too_big", or "silent" and
// "repeat" for no reply at all. A repeat is the same email delivered again,
// which Cloudflare does when a Worker runs too long.
export async function decideLimit(kv, secret, { sender, messageId, rawSize }, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const senderKey = `s:${day}:${await hash(secret, sender.toLowerCase())}`;
  const totalKey = `t:${day}`;
  const id = messageId ? (await hash(secret, messageId)).slice(0, 16) : null;

  const record = (await kv.get(senderKey, "json")) ?? { n: 0, ids: [] };
  if (id && record.ids.includes(id)) return "repeat";
  if (record.n > PER_SENDER) return "silent";
  const total = Number((await kv.get(totalKey)) ?? 0);

  let limit = "ok";
  if (record.n === PER_SENDER) limit = "sender";
  else if (total >= PER_DAY) limit = "total";
  else if (rawSize > MAX_RAW_BYTES) limit = "too_big";

  const next = { n: record.n + 1, ids: id ? [...record.ids, id].slice(-(PER_SENDER + 1)) : record.ids };
  await kv.put(senderKey, JSON.stringify(next), { expirationTtl: KEEP_SECONDS });
  if (limit === "ok") await kv.put(totalKey, String(total + 1), { expirationTtl: KEEP_SECONDS });
  return limit;
}
