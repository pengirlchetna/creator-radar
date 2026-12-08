export const n = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : Math.round(v).toLocaleString("en-US");

export const pct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${(v * 100).toFixed(digits)}%`;

export function ago(ms: number | null | undefined) {
  if (!ms) return "never";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export const postDate = (sec: number) =>
  new Date(sec * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const istTime = (ms: number | null | undefined) =>
  ms
    ? new Date(ms).toLocaleString("en-GB", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }) + " IST"
    : "—";

export const FORMAT_COLORS: Record<string, string> = {
  "Story / personal arc": "#f59e0b",
  "Listicle or steps": "#2563eb",
  "Hot take": "#ef4444",
  "Demo video": "#8b5cf6",
  "Long-form article": "#0ea5e9",
  Thread: "#14b8a6",
  "Results screenshot": "#22c55e",
  "Launch or announcement": "#ec4899",
  "Question or poll": "#a855f7",
  "Meme or humour": "#f97316",
  "Resource drop": "#06b6d4",
  Comparison: "#84cc16",
  "News reaction": "#64748b",
  Other: "#94a3b8",
};
