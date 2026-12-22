import { EmailMessage } from "cloudflare:email";

// The only line that needs Cloudflare's runtime, in a file of its own so the
// tests can replace it.
export function sendRaw(binding, from, to, raw) {
  return binding.send(new EmailMessage(from, to, raw));
}
