import { decideLimit } from "./limits.js";

// Receives the emails people forward to controlla@bufala.app, sends each one
// to the app (src/app/api/email-check/route.ts), which checks it like a pasted
// message, and replies with the answer. Everything is decided by the app except
// the daily limits, whose counters live here.
//
// The free plan allows 10 ms of CPU per email, so this only counts and passes
// the email on: reading it happens on Vercel.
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
        return;
      }
      answer = await response.json();
    } catch (error) {
      console.error("check failed:", error?.message ?? error);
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
    }
  },
};

export default worker;
