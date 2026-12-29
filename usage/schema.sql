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

-- WhatsApp replies that Meta refused or couldn't deliver, per hour (UTC) and
-- Meta's error code, for the hourly check's alert (src/lib/whatsapp/failures.ts):
-- nothing about the person or the message. Deleted with the counters.
CREATE TABLE IF NOT EXISTS whatsapp_failures (
  hour TEXT NOT NULL,     -- YYYY-MM-DDTHH, UTC
  reason TEXT NOT NULL,   -- for example code_131042 or http_401_code_190
  n INTEGER NOT NULL,
  PRIMARY KEY (hour, reason)
);

-- When each sender's last message was checked, so a short question right after
-- it ("è vero?") gets no "how to use Bufala" reply. Keyed hash as above; rows
-- older than five minutes are deleted by the hourly check.
CREATE TABLE IF NOT EXISTS whatsapp_recent (
  sender TEXT PRIMARY KEY, -- hash of the sender's WhatsApp ID
  at INTEGER NOT NULL      -- milliseconds since 1970
);

-- WhatsApp replies Meta accepted, per day (Italian time), against its 1,000
-- free replies a month (src/lib/whatsapp/replies.ts). A count only, kept like `checks`.
CREATE TABLE IF NOT EXISTS whatsapp_replies (
  day TEXT PRIMARY KEY,   -- YYYY-MM-DD, Italian time
  n INTEGER NOT NULL
);

-- The last hourly check's result, for /api/status (src/lib/status.ts): key
-- 'health', value the failing services and their codes as JSON.
CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  at TEXT NOT NULL        -- ISO time, UTC
);

-- Problems the email Worker sees (email-worker/src/alerts.js), also when that
-- day's alert email has gone already, for /api/status: per day (UTC) and kind,
-- with the last detail (codes only) and how many times. Written by the Worker
-- through its D1 binding; deleted after 31 days by the hourly check.
CREATE TABLE IF NOT EXISTS worker_problems (
  day TEXT NOT NULL,      -- YYYY-MM-DD, UTC
  kind TEXT NOT NULL,     -- as in alerts.js: limits, check, reply, health:<part>
  detail TEXT NOT NULL,
  n INTEGER NOT NULL,
  last_at TEXT NOT NULL,  -- ISO time, UTC
  PRIMARY KEY (day, kind)
);
