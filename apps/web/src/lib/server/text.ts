/** The hook: the opening line a reader sees before "Show more". */
export function extractHook(text: string): string {
  const clean = text
    .replace(/https?:\/\/t\.co\/\S+/g, "")
    .replace(/\r/g, "")
    .trim();
  if (!clean) return "";
  const firstLine = clean.split(/\n+/).map((l) => l.trim()).find(Boolean) ?? "";
  if (firstLine.length <= 180) return firstLine;
  const sentence = firstLine.match(/^.{20,180}?[.!?](\s|$)/);
  return (sentence ? sentence[0] : firstLine.slice(0, 177) + "…").trim();
}

export function median(values: number[]): number | null {
  const v = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? (v[mid] ?? null) : ((v[mid - 1] ?? 0) + (v[mid] ?? 0)) / 2;
}

export const FORMATS = [
  "Story / personal arc",
  "Listicle or steps",
  "Hot take",
  "Demo video",
  "Long-form article",
  "Thread",
  "Results screenshot",
  "Launch or announcement",
  "Question or poll",
  "Meme or humour",
  "Resource drop",
  "Comparison",
  "News reaction",
  "Other",
] as const;

export const HOOK_TYPES = [
  "Number or result",
  "Curiosity gap",
  "Bold claim",
  "Personal confession",
  "How-to promise",
  "Question",
  "Breaking news",
  "Other",
] as const;
