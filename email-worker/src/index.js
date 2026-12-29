import { sendAlert, sendHeartbeat } from "./alerts.js";
import { decideLimit } from "./limits.js";

// Receives the emails people forward to controlla@bufala.app, sends each one
// to the app (src/app/api/email-check/route.ts), which checks it like a pasted
// message, and replies with the answer. Everything is decided by the app except
// the daily limits, whose counters live here.
//
// The free plan allows 10 ms of CPU per email, so this only counts and passes
// the email on: reading it happens on Vercel. Failures email the founder
// (alerts.js), and so does the hourly check of the app (scheduled, below).
const worker = {
  async email(message, env) {
    let limit;
    try {
      limit = await decideLimit(env.LIMITS, env.EMAIL_CHECK_SECRET, {
        sender: message.from,
        messageId: message.headers.get("message-id") ?? "",
        rawSize: message.rawSize,
      });
    } catch (error) {
      // Without the counters there is no limit, so nothing is checked.
      console.error("limits failed:", error?.message ?? error);
      await sendAlert(env, "limits", error?.message ?? "error");
      return;
    }
    if (limit === "repeat" || limit === "silent") return;

    let answer;
    try {
      const response = await fetch(env.CHECK_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${env.EMAIL_CHECK_SECRET}`,
          "x-bufala-limit": limit,
          "content-type": "message/rfc822",
        },
        body: limit === "too_big" ? null : message.raw,
      });
      if (!response.ok) {
        console.error("check failed:", response.status);
        await sendAlert(env, "check", `http_${response.status}`);
        return;
      }
      answer = await response.json();
    } catch (error) {
      console.error("check failed:", error?.message ?? error);
      await sendAlert(env, "check", "unreachable");
      return;
    }
    if (!answer.reply) return;

    const subject = message.headers.get("subject") ?? "";
    try {
      // The reply goes to the sender only, once, and only if the email passed
      // DMARC (Cloudflare's rules); the app has already checked that too.
      await message.reply({
        from: message.to,
        subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`,
        text: answer.reply.text,
        html: answer.reply.html,
      });
    } catch (error) {
      console.error("reply failed:", error?.code ?? error?.message ?? error);
      await sendAlert(env, "reply", error?.code ?? "error");
    }
  },

  // Every hour (wrangler.jsonc): asks the app whether the services a check
  // needs still answer, and emails the founder about any that don't.
  async scheduled(controller, env) {
    // Once ever, so the setup proves the alerts reach the inbox.
    const sent = [await sendAlert(env, "setup")];
    let failing;
    try {
      const response = await fetch(env.HEALTH_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${env.EMAIL_CHECK_SECRET}` },
      });
      failing = response.ok ? ((await response.json()).failing ?? []) : [{ part: "app", error: `http_${response.status}` }];
    } catch {
      failing = [{ part: "app", error: "unreachable" }];
    }
    for (const { part, error } of failing) sent.push(await sendAlert(env, `health:${part}`, `${part} ${error}`));
    // Only when the app answered and every alert went out: a missed heartbeat
    // is how Better Stack, outside Cloudflare, hears of what these emails can't say.
    if (!failing.some(({ part }) => part === "app") && !sent.includes("failed")) await sendHeartbeat(env);
  },
};

export default worker;
