-- The table for the daily check counts (src/lib/usage.ts), in the D1 database
-- bufala-usage, kept in the EU. Created once, as the README says, with:
--   npx wrangler@4.176.2 d1 execute bufala-usage --remote --file usage/schema.sql
-- One row per day, channel and colour: nothing about the message or the person.
CREATE TABLE IF NOT EXISTS checks (
  day TEXT NOT NULL,      -- YYYY-MM-DD, Italian time
  channel TEXT NOT NULL,  -- site or email
  verdict TEXT NOT NULL,  -- scam, suspicious or no_signs
  count INTEGER NOT NULL,
  PRIMARY KEY (day, channel, verdict)
);
