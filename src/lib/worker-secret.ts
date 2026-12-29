import { timingSafeEqual } from "node:crypto";

// The Cloudflare Worker in email-worker/ calls the app's private endpoints
// (/api/email-check, /api/health) with the secret both sides share,
// EMAIL_CHECK_SECRET; the admin page reads /api/status with STATUS_TOKEN.
// Returns the refusal to send back, or null when the caller has the secret.
export function refuseWithoutSecret(request: Request, name: "EMAIL_CHECK_SECRET" | "STATUS_TOKEN" = "EMAIL_CHECK_SECRET"): Response | null {
  const secret = process.env[name];
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
