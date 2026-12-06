import { existsSync } from "node:fs";
import Database from "better-sqlite3";
import { config } from "../config.js";
import { type DailyCalls, earningsReport } from "../earnings.js";

if (!existsSync(config.DB_PATH)) {
  console.log(
    `No call log yet at ${config.DB_PATH}. It is created when the server first runs.`,
  );
  process.exit(0);
}

const db = new Database(config.DB_PATH, { readonly: true });

// Summed in SQLite, so a long log costs one row per tool and day.
const rows = db
  .prepare(
    `SELECT date(timestamp / 1000, 'unixepoch') AS day,
            tool_name AS toolName,
            SUM(success = 1 AND is_trial = 0) AS paidCalls,
            COALESCE(SUM(CASE WHEN success = 1 AND is_trial = 0 THEN amount_usdt END), 0) AS revenueUsd,
            SUM(success = 1 AND is_trial = 1) AS trialCalls,
            SUM(success = 0 AND is_trial = 0) AS failedCalls
     FROM calls
     GROUP BY day, tool_name`,
  )
  .all() as DailyCalls[];

const { payers } = db
  .prepare(
    `SELECT COUNT(DISTINCT payer_address) AS payers
     FROM calls
     WHERE success = 1 AND is_trial = 0`,
  )
  .get() as { payers: number };

for (const line of earningsReport(rows, {
  payers,
  baseFacilitatorUrl: config.BASE_FACILITATOR_URL,
})) {
  console.log(line);
}
