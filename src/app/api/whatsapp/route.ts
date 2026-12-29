import { after } from "next/server";
import { noteFailedReply } from "../../../lib/whatsapp/failures";
import { answerSubscription, receiveNotification } from "../../../lib/whatsapp/webhook";
import { handleWhatsApp } from "../../../lib/whatsapp/whatsapp-check";

// Meta's webhook for the WhatsApp number (src/lib/whatsapp/). GET is Meta's
// check when the address is saved in its dashboard; POST brings each message,
// and our replies Meta couldn't deliver, signed with the app secret.

// Answered at once; the checks run after the answer, up to this long, for the
// few messages Meta can send together (three model calls each, plus reading
// a screenshot).
export const maxDuration = 60;

export async function GET(request: Request): Promise<Response> {
  return answerSubscription(new URL(request.url), process.env.WHATSAPP_VERIFY_TOKEN);
}

export async function POST(request: Request): Promise<Response> {
  return receiveNotification(request, after, { message: handleWhatsApp, failedReply: (reason) => noteFailedReply(reason) });
}
