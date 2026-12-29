import { readStatus } from "../../../lib/status";
import { refuseWithoutSecret } from "../../../lib/worker-secret";

// For the founder's admin page: Bufala's state as JSON (src/lib/status.ts).
// Its own token, STATUS_TOKEN, not the Worker's secret, so whoever holds it can
// only read: never run a check, the hourly probes or a clean-up.
export async function GET(request: Request): Promise<Response> {
  const refused = refuseWithoutSecret(request, "STATUS_TOKEN");
  if (refused) return refused;
  return Response.json(await readStatus(), { headers: { "cache-control": "no-store" } });
}
