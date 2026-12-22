import type { ReactNode } from "react";
import { CHECK_EMAIL } from "@/lib/contact";

// The address for checks by email, for messages that say <b>{address}</b>:
// bold, and selected whole with one tap so it's easy to copy. Plain module, so
// server pages and client components can both use it.
export const forwardAddress = {
  address: CHECK_EMAIL,
  b: (chunks: ReactNode) => <b className="select-all">{chunks}</b>,
};
