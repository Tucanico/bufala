import type { ReactNode } from "react";
import { CHECK_EMAIL, CHECK_WHATSAPP, whatsappChatLink } from "@/lib/contact";

// Where to forward a message next time, for texts that say <b>{address}</b>
// and <wa>{number}</wa>. The address is bold and selected whole with one tap,
// so it's easy to copy; the number is a link that opens a chat with Bufala in
// WhatsApp. Plain module, so server pages and client components can both use it.
export const forwardAddress = {
  address: CHECK_EMAIL,
  b: (chunks: ReactNode) => <b className="select-all">{chunks}</b>,
  number: CHECK_WHATSAPP,
  wa: (chunks: ReactNode) => (
    <a
      href={whatsappChatLink()}
      target="_blank"
      rel="noopener noreferrer"
      className="whitespace-nowrap font-bold text-brand underline underline-offset-4"
    >
      {chunks}
    </a>
  ),
};
