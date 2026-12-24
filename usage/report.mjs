// The check counts for grant reports, read with your own Cloudflare login:
//   npm run usage              each month
//   npm run usage -- 2026-12   each day of December 2026
import { execFileSync } from "node:child_process";

const month = process.argv[2];
if (month && !/^\d{4}-\d{2}$/.test(month)) {
  console.error("Give the month as YYYY-MM, for example 2026-12.");
  process.exit(1);
}

// The month is checked above, so it can't change the query.
const period = month ? "day" : "substr(day, 1, 7)";
const where = month ? `WHERE day LIKE '${month}-%'` : "";
const colour = (verdict) => `SUM(CASE WHEN verdict = '${verdict}' THEN count ELSE 0 END) AS ${verdict}`;
const sql = `SELECT ${period} AS period, channel, ${colour("scam")}, ${colour("suspicious")}, ${colour("no_signs")}, SUM(count) AS total FROM checks ${where} GROUP BY period, channel ORDER BY period, channel`;

const output = execFileSync(
  "npx",
  ["wrangler@4.176.2", "d1", "execute", "bufala-usage", "--remote", "--json", "--command", sql],
  { encoding: "utf8", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } },
);
const [{ results }] = JSON.parse(output);
if (results.length === 0) console.log(month ? `No checks counted in ${month}.` : "No checks counted yet.");
else console.table(results);
