// Seeds the hub from the Phase 1 research capture so it is not empty on day one.
// Run: set -a; . ../../.env; set +a; bun scripts/seed.ts <path to audit.json>
import { readFileSync } from "node:fs";
import { db } from "../src/lib/server/db";
import { profiles, runs, topics } from "../src/lib/server/schema";
import { toPost } from "../src/lib/server/x";
import { savePosts, saveReplies } from "../src/lib/server/store";
import { median } from "../src/lib/server/text";

const path = process.argv[2];
if (!path) throw new Error("Pass the audit.json path");
const audit = JSON.parse(readFileSync(path, "utf8"));
const capturedMs = Date.parse(audit.capturedAt) || Date.now();

const defaultTopics = [
  { label: "AI agents", query: '"AI agent" OR "AI agents" OR agentic', minLikes: 500 },
  { label: "AI video & UGC", query: '"AI video" OR "AI UGC" OR UGC OR Seedance OR Kling OR Veo', minLikes: 300 },
  { label: "Personal brand & creators", query: '"personal brand" OR "content creator" OR "creator economy" OR "grow on X"', minLikes: 300 },
  { label: "Growth & marketing", query: '"growth marketing" OR "paid ads" OR "go-to-market" OR GTM OR "performance marketing"', minLikes: 300 },
  { label: "Founders & building in public", query: '"building in public" OR "my startup" OR founder OR "we raised"', minLikes: 1000 },
  { label: "Claude, ChatGPT & vibe coding", query: 'Claude OR ChatGPT OR "vibe coding" OR Codex OR Cursor', minLikes: 1500 },
  { label: "Everything on X", query: "lang:en", minLikes: 25000 },
];
const existingTopics = await db.select().from(topics);
if (!existingTopics.length) await db.insert(topics).values(defaultTopics);

for (const [handle, s] of Object.entries<any>(audit.accounts)) {
  const info = s.profile?.output?.data ?? {};
  const h = handle.toLowerCase();
  await db
    .insert(profiles)
    .values({
      handle: h,
      screenName: info.handle ?? handle,
      displayName: info.displayName ?? null,
      bio: info.bio ?? null,
      avatarUrl: (info.avatarUrl ?? "").replace("_normal.", "_200x200.") || null,
      followers: info.followers ?? null,
      following: info.following ?? null,
      keywords: [],
      dailyEnabled: true,
      status: "ready",
      timelineDone: true,
      pagesFetched: (s.postPages ?? []).length,
      source: "seed",
      addedAt: capturedMs,
      updatedAt: capturedMs,
      lastBackfillAt: capturedMs,
    })
    .onConflictDoNothing();

  const titles: Record<string, string> = {};
  for (const [tweetId, a] of Object.entries<any>(s.articles ?? {})) {
    const title = a?.output?.data?.title;
    if (title) titles[tweetId] = title;
  }
  const rows = (s.posts as any[])
    .map((t) => toPost(t, h))
    .filter((r) => r !== null)
    .map((r) => (titles[r.id] ? { ...r, isArticle: true, hook: titles[r.id] } : r));
  await savePosts(rows, { tracked: true });

  const byRoot = new Map(rows.map((r) => [r.id, r]));
  let replyCount = 0;
  for (const [rootId, conv] of Object.entries<any>(s.inbound ?? {})) {
    const items = (conv.pages ?? []).flatMap((p: any) => p?.output?.data?.items ?? []);
    const mapped = items
      .filter((r: any) => r.id && r.authorHandle)
      .map((r: any) => ({
        id: r.id,
        authorHandle: r.authorHandle,
        authorName: r.authorName ?? null,
        text: r.text ?? "",
        url: r.url ?? null,
        likes: r.likeCount ?? null,
        createdAt: r.createdUtc ?? null,
      }));
    replyCount += await saveReplies(h, rootId, mapped, byRoot.get(rootId)?.replies ?? null);
  }
  const latest = [...rows].sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
  const { eq } = await import("drizzle-orm");
  await db
    .update(profiles)
    .set({
      medianViews30: median(latest.map((r) => r.views ?? NaN)),
      oldestPostAt: Math.min(...rows.map((r) => r.createdAt)),
    })
    .where(eq(profiles.handle, h));
  console.log(`@${handle}: ${rows.length} posts, ${replyCount} replies`);
}

await db
  .insert(runs)
  .values({
    key: "seed:phase1",
    kind: "seed",
    status: "done",
    startedAt: capturedMs,
    finishedAt: capturedMs,
    note: "Imported from the Personal Brand Radar research capture",
  })
  .onConflictDoNothing();
console.log("seeded");
