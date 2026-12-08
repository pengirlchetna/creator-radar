import { Cron } from "croner";
import { DAILY_CRON, DAILY_TZ, runDaily, sweepQueued } from "./jobs";

let started = false;

/** The daily refresh spends data credits, so it only runs once DAILY_ENABLED=1 is set. */
export const dailyEnabled = () => process.env.NODE_ENV === "production" && process.env.DAILY_ENABLED === "1";

export function startScheduler() {
  if (started) return;
  started = true;
  if (dailyEnabled()) new Cron(DAILY_CRON, { timezone: DAILY_TZ, protect: true, name: "daily-refresh" }, async () => {
    await runDaily("scheduled");
  });
  new Cron("* * * * *", { protect: true, name: "backfill-sweep" }, sweepQueued);
}

export function nextDailyRun(): number | null {
  const next = new Cron(DAILY_CRON, { timezone: DAILY_TZ, paused: true }).nextRun();
  return next ? next.getTime() : null;
}
