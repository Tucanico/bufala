import { findFailures } from "../../../lib/health";
import { refuseWithoutSecret } from "../../../lib/worker-secret";

// Called every hour by the Worker in email-worker/ (scheduled), which emails
// the founder about anything failing. Answers the failing services; an empty
// list means a check has everything it needs.
export async function POST(request: Request): Promise<Response> {
  const refused = refuseWithoutSecret(request);
  if (refused) return refused;
  const failing = await findFailures();
  // Only service names and status codes: never a key.
  if (failing.length > 0) console.error(`Health check: ${failing.map((f) => `${f.part} ${f.error}`).join(", ")}`);
  return Response.json({ failing });
}
