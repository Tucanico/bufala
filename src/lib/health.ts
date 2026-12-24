import { ENDPOINT as MISTRAL_ENDPOINT, MISTRAL_MODEL } from "./check/mistral";
import { LOOKUP_URL as WEB_RISK_URL } from "./check/web-risk";
import { usageDatabase } from "./usage";

// The hourly check the Worker runs (email-worker/src/index.js, scheduled): can
// the app still reach the services a check needs? Each probe is as small as it
// gets and carries no one's message. Mistral answers one token to "ok", so a
// wrong key, no credit left or an outage shows. Web Risk looks up bufala.app
// itself, so a wrong key or billing turned off (as when Google's free trial
// ends) shows. The usage database reads one row of the daily counts, so a
// revoked token or a missing table shows before a month of counts is lost.
export type Failure = { part: "mistral" | "web_risk" | "usage"; error: string };

const TIMEOUT_MS = 10_000;

// `answered`: for a service that reports a failed query inside a 200 answer.
async function probe(
  part: Failure["part"],
  request: () => Promise<Response>,
  answered: (response: Response) => Promise<boolean> = async () => true,
): Promise<Failure | null> {
  try {
    const response = await request();
    if (!response.ok) return { part, error: `http_${response.status}` };
    return (await answered(response)) ? null : { part, error: "query_failed" };
  } catch (error) {
    return { part, error: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "unreachable" };
  }
}

export async function findFailures(
  fetcher: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<Failure[]> {
  const mistralKey = env.MISTRAL_API_KEY;
  const webRiskKey = env.WEB_RISK_API_KEY;
  const params = new URLSearchParams({ uri: "https://bufala.app/", threatTypes: "MALWARE", key: webRiskKey ?? "" });
  const usage = usageDatabase(env);
  const results = await Promise.all([
    mistralKey
      ? probe("mistral", () =>
          fetcher(MISTRAL_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${mistralKey}` },
            body: JSON.stringify({ model: MISTRAL_MODEL, max_tokens: 1, messages: [{ role: "user", content: "ok" }] }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          }),
        )
      : ({ part: "mistral", error: "missing_api_key" } as const),
    webRiskKey
      ? probe("web_risk", () => fetcher(`${WEB_RISK_URL}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) }))
      : ({ part: "web_risk", error: "missing_api_key" } as const),
    usage
      ? probe(
          "usage",
          () =>
            fetcher(usage.url, {
              method: "POST",
              headers: { authorization: `Bearer ${usage.token}`, "content-type": "application/json" },
              body: JSON.stringify({ sql: "SELECT 1 FROM checks LIMIT 1" }),
              signal: AbortSignal.timeout(TIMEOUT_MS),
            }),
          async (response) => ((await response.json().catch(() => null)) as { success?: boolean } | null)?.success === true,
        )
      : ({ part: "usage", error: "not_set_up" } as const),
  ]);
  return results.filter((result): result is Failure => result !== null);
}
