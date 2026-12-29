-- The tables of the D1 database bufala-usage, kept in the EU: the daily check
-- counts (src/lib/usage.ts) and the WhatsApp limits (src/lib/whatsapp/limits.ts).
-- Created, and new tables added, as the README says, with:
--   npx wrangler@4.176.2 d1 execute bufala-usage --remote --file usage/schema.sql
-- One row per day, channel and colour: nothing about the message or the person.
CREATE TABLE IF NOT EXISTS checks (
  day TEXT NOT NULL,      -- YYYY-MM-DD, Italian time
  channel TEXT NOT NULL,  -- site, email or whatsapp
  verdict TEXT NOT NULL,  -- scam, suspicious or no_signs
  count INTEGER NOT NULL,
  PRIMARY KEY (day, channel, verdict)
);

-- The WhatsApp limits: each message noted once, since Meta may deliver it
-- again, and the day's checks per sender, plus the day's total (sender '*').
-- Senders and message IDs only as keyed hashes; rows older than yesterday are
-- deleted by the hourly check (/api/health).
CREATE TABLE IF NOT EXISTS whatsapp_seen (
  id TEXT PRIMARY KEY,    -- hash of Meta's message ID
  day TEXT NOT NULL       -- YYYY-MM-DD, Italian time
);
CREATE TABLE IF NOT EXISTS whatsapp_counts (
  day TEXT NOT NULL,      -- YYYY-MM-DD, Italian time
  sender TEXT NOT NULL,   -- hash of the sender's WhatsApp ID, or '*' for the total
  n INTEGER NOT NULL,
  PRIMARY KEY (day, sender)
);
