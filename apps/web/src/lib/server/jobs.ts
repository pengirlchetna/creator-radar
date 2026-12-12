import { and, desc, eq, gte, inArray, isNull, like, lt, notLike, or, sql } from "drizzle-orm";
import { db } from "./db";
import { posts, profiles, replyScans, runs, topics, trends } from "./schema";
import { newMeter, type Meter } from "./plugins";
import { fetchProfile, fetchReplies, fetchTimelinePage, fetchTrends, searchPage, toPost } from "./x";
import { savePosts, saveReplies } from "./store";
import { classifyPosts, unlabelledIds } from "./classify";
import { median } from "./text";
import { fetchIgComments, fetchIgPostsPage, fetchIgProfile, igName, isIg, searchIgReels, toIgPost } from "./ig";
import { nicheThemes, relevantIds, relevantTrendNames } from "./focus";
import { fetchYtChannel, fetchYtComments, fetchYtShortsPage, fetchYtVideosPage, isYt, searchYt, toYtPost, ytName } from "./yt";

/** Limits that keep each refresh cheap. Data runs are billed to the owner. */
export const LIMITS = {
  backfillTimelinePages: 40, // ~20 posts a page
  backfillTopSearchPages: 3,
  backfillReplyPosts: 15, // best posts whose replies are read for engagers
  dailyTimelinePages: 2,
  dailyReplyPosts: 8,
  viralPagesPerTopic: 1,
  igBackfillPages: 8, // 12 posts a page
  igDailyPages: 1,
  igKeywordsPerTopic: 3,
  igViralMaxAgeDays: 30,
  ytBackfillPages: 4, // 30 videos a page, newest first
  ytPopularPages: 1, // most viewed of all time
  ytShortsPages: 1,
  ytDailyPages: 1,
  ytKeywordsPerTopic: 3,
  trendLocations: [null, "United States"] as (string | null)[],
};

export const DAILY_CRON = "0 10 * * *";
export const DAILY_TZ = "Asia/Kolkata";

const busy = new Set<string>();

const istDate = (ms = Date.now()) =>
  new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);

async function startRun(key: string, kind: string) {
  const inserted = await db
    .insert(runs)
    .values({ key, kind, status: "running", startedAt: Date.now() })
    .onConflictDoNothing()
    .returning({ id: runs.id });
  return inserted[0]?.id ?? null;
}

async function finishRun(id: number, meter: Meter, notes: string[], failed = false) {
  await db
    .update(runs)
    .set({
      status: failed ? "error" : "done",
      finishedAt: Date.now(),
      calls: meter.calls,
      costUsd: Math.round(meter.costUsd * 10000) / 10000,
      note: notes.join(" · ").slice(0, 2000) || null,
    })
    .where(eq(runs.id, id));
}

/** YouTube medians use long-form videos only, so Shorts do not skew the outlier score. */
async function updateMedian(handle: string) {
  const latest = await db
    .select({ views: posts.views })
    .from(posts)
    .where(and(eq(posts.handle, handle), eq(posts.tracked, true), isYt(handle) ? eq(posts.mediaType, "video") : undefined))
    .orderBy(desc(posts.createdAt))
    .limit(30);
  const oldest = await db
    .select({ t: sql<number>`min(${posts.createdAt})` })
    .from(posts)
    .where(and(eq(posts.handle, handle), eq(posts.tracked, true)));
  await db
    .update(profiles)
    .set({
      medianViews30: median(latest.map((l) => l.views ?? NaN)),
      oldestPostAt: oldest[0]?.t ?? null,
      updatedAt: Date.now(),
    })
    .where(eq(profiles.handle, handle));
}

/** The channel a YouTube key points at, as stored (channel ids keep their case in screenName). */
async function ytOwner(handle: string) {
  const [p] = await db.select().from(profiles).where(eq(profiles.handle, handle));
  return {
    key: handle,
    screenName: p?.screenName ?? ytName(handle),
    name: p?.displayName ?? null,
    avatar: p?.avatarUrl ?? null,
  };
}

async function refreshProfileInfo(handle: string, meter: Meter) {
  if (isYt(handle)) {
    const owner = await ytOwner(handle);
    const info = await fetchYtChannel(owner.screenName, meter);
    if (!info) throw new Error(`${owner.screenName} was not found on YouTube`);
    await db.update(profiles).set({ ...info, updatedAt: Date.now() }).where(eq(profiles.handle, handle));
    return;
  }
  const info = isIg(handle) ? await fetchIgProfile(igName(handle), meter) : await fetchProfile(handle, meter);
  if (!info) throw new Error(`@${isIg(handle) ? igName(handle) : handle} was not found on ${isIg(handle) ? "Instagram" : "X"}`);
  await db
    .update(profiles)
    .set({ ...info, updatedAt: Date.now() })
    .where(eq(profiles.handle, handle));
}

/** One page of a creator's own posts, on either platform. */
async function timelinePage(handle: string, cursor: string | null, meter: Meter) {
  if (isYt(handle)) return ytPage(handle, "latest", cursor, meter);
  if (isIg(handle)) {
    const page = await fetchIgPostsPage(igName(handle), cursor, meter);
    const rows = page.items.map((t) => toIgPost(t, igName(handle))).filter((r) => r !== null);
    return { rows, count: page.items.length, nextCursor: page.nextCursor };
  }
  const page = await fetchTimelinePage(handle, cursor, meter);
  const rows = page.tweets.map((t) => toPost(t, handle)).filter((r) => r !== null);
  return { rows, count: page.tweets.length, nextCursor: page.nextCursor };
}

/** One page of a channel's videos (latest or most viewed) or Shorts. */
async function ytPage(handle: string, sort: "latest" | "popular" | "shorts", cursor: string | null, meter: Meter) {
  const owner = await ytOwner(handle);
  const page =
    sort === "shorts"
      ? await fetchYtShortsPage(owner.screenName, cursor, meter)
      : await fetchYtVideosPage(owner.screenName, sort, cursor, meter);
  const rows = page.items.map((t) => toYtPost(t, owner, sort === "shorts" ? "short" : "video")).filter((r) => r !== null);
  return { rows, count: page.items.length, nextCursor: page.nextCursor };
}

/** Reads replies under a creator's posts to learn who engages. */
async function scanEngagers(handle: string, postIds: string[], meter: Meter) {
  let n = 0;
  const rows = await db
    .select({ id: posts.id, url: posts.url, replies: posts.replies })
    .from(posts)
    .where(inArray(posts.id, postIds));
  for (const p of rows) {
    if (!p.replies && !isYt(handle)) continue; // YouTube lists carry no comment count
    try {
      const got = isYt(handle)
        ? await fetchYtComments(p.url, meter)
        : isIg(handle)
          ? await fetchIgComments(p.url, meter)
          : await fetchReplies(p.url, meter);
      n += await saveReplies(handle, p.id, got, p.replies);
    } catch (error) {
      console.error("[engagers]", handle, p.id, error);
    }
  }
  return n;
}

/** First fetch for a newly added creator: timeline to date, their top posts, engagers. */
export async function backfillProfile(handle: string, meter: Meter = newMeter()) {
  if (busy.has(handle)) return;
  busy.add(handle);
  const runId = await startRun(`backfill:${handle}:${Date.now()}`, "backfill");
  const notes: string[] = [];
  try {
    await db
      .update(profiles)
      .set({ status: "fetching", statusNote: "Reading profile", updatedAt: Date.now() })
      .where(eq(profiles.handle, handle));
    await refreshProfileInfo(handle, meter);

    const [p] = await db.select().from(profiles).where(eq(profiles.handle, handle));
    let cursor = p?.timelineDone ? null : (p?.cursor ?? null);
    let pages = p?.pagesFetched ?? 0;
    let found = 0;
    let stale = 0;
    if (!p?.timelineDone) {
      const maxPages = isYt(handle) ? LIMITS.ytBackfillPages : isIg(handle) ? LIMITS.igBackfillPages : LIMITS.backfillTimelinePages;
      for (let i = 0; i < maxPages; i++) {
        const page = await timelinePage(handle, cursor, meter);
        const rows = page.rows;
        const fresh = await savePosts(rows, { tracked: true });
        found += rows.length;
        pages += 1;
        stale = fresh.length ? 0 : stale + 1;
        cursor = page.nextCursor;
        const done = !cursor || page.count === 0 || stale >= 2 || ((isIg(handle) || isYt(handle)) && i === maxPages - 1);
        await db
          .update(profiles)
          .set({
            cursor,
            pagesFetched: pages,
            timelineDone: done,
            statusNote: `Timeline page ${pages}, ${found} posts`,
            updatedAt: Date.now(),
          })
          .where(eq(profiles.handle, handle));
        if (done) break;
      }
    }
    notes.push(`${found} timeline posts`);

    // YouTube: the all-time most viewed videos and the latest Shorts.
    if (isYt(handle)) {
      for (const [sort, n] of [["popular", LIMITS.ytPopularPages], ["shorts", LIMITS.ytShortsPages]] as const) {
        let c: string | null = null;
        for (let i = 0; i < n; i++) {
          const page = await ytPage(handle, sort, c, meter);
          await savePosts(page.rows, { tracked: true });
          c = page.nextCursor;
          if (!c) break;
        }
      }
    }

    // X's "Top" search reaches older hits the timeline may not page back to.
    let topCursor: string | null = null;
    for (let i = 0; i < (isIg(handle) || isYt(handle) ? 0 : LIMITS.backfillTopSearchPages); i++) {
      const page = await searchPage(`from:${handle} -filter:replies`, "Top", topCursor, meter);
      const rows = page.items.map((t) => toPost(t, handle)).filter((r) => r !== null);
      await savePosts(rows, { tracked: true });
      topCursor = page.nextCursor;
      if (!topCursor || !page.items.length) break;
    }

    await db
      .update(profiles)
      .set({ statusNote: "Reading replies for engagers", updatedAt: Date.now() })
      .where(eq(profiles.handle, handle));
    const best = await db
      .select({ id: posts.id })
      .from(posts)
      .leftJoin(replyScans, eq(replyScans.rootId, posts.id))
      .where(and(eq(posts.handle, handle), eq(posts.tracked, true), isNull(replyScans.rootId)))
      .orderBy(desc(posts.views))
      .limit(LIMITS.backfillReplyPosts);
    const engagerReplies = await scanEngagers(handle, best.map((b) => b.id), meter);
    notes.push(`${engagerReplies} replies read`);

    await updateMedian(handle);
    const top = await db
      .select({ id: posts.id })
      .from(posts)
      .where(and(eq(posts.handle, handle), isNull(posts.format)))
      .orderBy(desc(posts.views))
      .limit(40);
    await classifyPosts(top.map((t) => t.id));

    await db
      .update(profiles)
      .set({ status: "ready", statusNote: null, lastBackfillAt: Date.now(), updatedAt: Date.now() })
      .where(eq(profiles.handle, handle));
    if (runId) await finishRun(runId, meter, [`@${handle}`, ...notes]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[backfill]", handle, error);
    await db
      .update(profiles)
      .set({ status: "error", statusNote: message.slice(0, 300), updatedAt: Date.now() })
      .where(eq(profiles.handle, handle));
    if (runId) await finishRun(runId, meter, [`@${handle}`, message], true);
  } finally {
    busy.delete(handle);
  }
}

/** Daily: newest posts with fresh metrics, plus engagers on the last three days of posts. */
export async function dailyProfile(handle: string, meter: Meter) {
  await refreshProfileInfo(handle, meter);
  let cursor: string | null = null;
  const fresh: string[] = [];
  for (let i = 0; i < (isYt(handle) ? LIMITS.ytDailyPages : isIg(handle) ? LIMITS.igDailyPages : LIMITS.dailyTimelinePages); i++) {
    const page = await timelinePage(handle, cursor, meter);
    fresh.push(...(await savePosts(page.rows, { tracked: true })));
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  if (isYt(handle)) fresh.push(...(await savePosts((await ytPage(handle, "shorts", null, meter)).rows, { tracked: true })));
  const since = Math.floor(Date.now() / 1000) - 3 * 86400;
  const recent = await db
    .select({ id: posts.id, replies: posts.replies, scanned: replyScans.repliesAtScan })
    .from(posts)
    .leftJoin(replyScans, eq(replyScans.rootId, posts.id))
    .where(and(eq(posts.handle, handle), eq(posts.tracked, true), gte(posts.createdAt, since)))
    .orderBy(desc(posts.views))
    .limit(30);
  const toScan = recent
    .filter((r) =>
      isYt(handle)
        ? r.scanned === null
        : (r.replies ?? 0) > (r.scanned ?? 0) + 2 || (r.scanned === null && (r.replies ?? 0) > 0),
    )
    .slice(0, LIMITS.dailyReplyPosts)
    .map((r) => r.id);
  const read = await scanEngagers(handle, toScan, meter);
  await updateMedian(handle);
  await db
    .update(profiles)
    .set({ lastDailyAt: Date.now(), updatedAt: Date.now() })
    .where(eq(profiles.handle, handle));
  return { newPosts: fresh.length, replies: read };
}

export async function refreshViral(meter: Meter) {
  const since = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const list = await db.select().from(topics).where(eq(topics.enabled, true));
  let total = 0;
  for (const t of list) {
    if (t.platform === "ig") {
      total += await refreshIgTopic(t, meter);
      continue;
    }
    if (t.platform === "yt") {
      total += await refreshYtTopic(t, meter);
      continue;
    }
    const query = `(${t.query}) min_faves:${t.minLikes} -filter:replies -filter:nativeretweets since:${since}`;
    let cursor: string | null = null;
    for (let i = 0; i < LIMITS.viralPagesPerTopic; i++) {
      try {
        const page = await searchPage(query, "Top", cursor, meter);
        const found = page.items.map((x) => toPost(x)).filter((r) => r !== null);
        const keep = await relevantIds(found);
        const rows = found.filter((r) => keep.has(r.id));
        await savePosts(rows, { viral: true, topic: t.label });
        total += rows.length;
        cursor = page.nextCursor;
        if (!cursor) break;
      } catch (error) {
        console.error("[viral]", t.label, error);
        break;
      }
    }
  }
  return total;
}

/** Instagram has no date-bounded search, so recent reels above the like bar are kept.
 *  A topic's query holds keywords split by "|", one search page each. */
async function refreshIgTopic(t: typeof topics.$inferSelect, meter: Meter) {
  const oldest = Math.floor(Date.now() / 1000) - LIMITS.igViralMaxAgeDays * 86400;
  let total = 0;
  const keywords = t.query.split("|").map((k) => k.trim()).filter(Boolean).slice(0, LIMITS.igKeywordsPerTopic);
  for (const keyword of keywords) {
    try {
      const page = await searchIgReels(keyword, null, meter);
      const found = page.items
        .map((x) => toIgPost(x))
        .filter((r) => r !== null && r.createdAt >= oldest && (r.likes ?? 0) >= t.minLikes) as NonNullable<ReturnType<typeof toIgPost>>[];
      const keep = await relevantIds(found);
      const rows = found.filter((r) => keep.has(r.id));
      await savePosts(rows, { viral: true, topic: t.label });
      total += rows.length;
    } catch (error) {
      console.error("[viral ig]", t.label, keyword, error);
    }
  }
  return total;
}

/** YouTube: this week's most viewed videos per keyword, kept above the topic's view bar.
 *  A topic's query holds keywords split by "|", one search each; minLikes is a minimum view count here. */
/** YouTube search is broad (news, think pieces). Keep only titles that teach or show doing business with AI. */
export const YT_PRACTICAL =
  /(agenc|client|automat|n8n|zapier|make\.com|workflow|make money|\$\s?\d|\d+k\b|revenue|\bsell|freelanc|side hustle|income|how to|how i|tutorial|step[- ]by[- ]step|beginner|guide|build|replace|employee|small business|lead|sales|outreach|prompt)/i;

export async function refreshYtTopic(t: typeof topics.$inferSelect, meter: Meter) {
  let total = 0;
  const keywords = t.query.split("|").map((k) => k.trim()).filter(Boolean).slice(0, LIMITS.ytKeywordsPerTopic);
  for (const keyword of keywords) {
    try {
      const found = (await searchYt(keyword, meter))
        .map((x) => toYtPost(x, null, "video"))
        .filter((r) => r !== null && (r.views ?? 0) >= t.minLikes && YT_PRACTICAL.test(r.text)) as NonNullable<ReturnType<typeof toYtPost>>[];
      const keep = await relevantIds(found);
      const rows = found.filter((r) => keep.has(r.id));
      await savePosts(rows, { viral: true, topic: t.label });
      total += rows.length;
    } catch (error) {
      console.error("[viral yt]", t.label, keyword, error);
    }
  }
  return total;
}

export async function refreshTrends(meter: Meter, runKey: string) {
  const at = Date.now();
  let n = 0;
  // 1. Themes in the latest on-topic viral posts, per platform.
  for (const platform of ["x", "ig", "yt"] as const) {
    const hours = platform === "x" ? 36 : 7 * 24;
    const recent = await db
      .select({ id: posts.id, text: posts.text })
      .from(posts)
      .where(
        and(
          eq(posts.viral, true),
          gte(posts.createdAt, Math.floor(at / 1000) - hours * 3600),
          platform === "x"
            ? and(notLike(posts.handle, "ig:%"), notLike(posts.handle, "yt:%"))
            : like(posts.handle, `${platform}:%`),
        ),
      )
      .orderBy(desc(posts.likes))
      .limit(150);
    const themes = await nicheThemes(recent);
    if (!themes.length) continue;
    await db.insert(trends).values(
      themes.map((t, i) => ({
        runKey,
        platform,
        location: platform === "x" ? "In your niche today" : "In your niche this week",
        rank: i + 1,
        name: t.name,
        url:
          platform === "ig"
            ? `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(t.name)}`
            : platform === "yt"
              ? `https://www.youtube.com/results?search_query=${encodeURIComponent(t.name)}&sp=CAMSAggD`
              : `https://x.com/search?q=${encodeURIComponent(t.query)}&f=top`,
        capturedAt: at,
      })),
    );
    n += themes.length;
  }
  // 2. X's own trending lists, kept only where a trend fits the focus.
  for (const location of LIMITS.trendLocations) {
    try {
      const items = await fetchTrends(location, meter);
      const keep = new Set(await relevantTrendNames(items.map((t) => t.name)));
      const rows = items.filter((t) => keep.has(t.name));
      if (!rows.length) continue;
      await db.insert(trends).values(
        rows.map((t) => ({
          runKey,
          location: `X trending, ${location ?? "Worldwide"}`,
          rank: t.rank,
          name: t.name,
          url: t.url,
          capturedAt: at,
        })),
      );
      n += rows.length;
    } catch (error) {
      console.error("[trends]", location, error);
    }
  }
  return n;
}

/** The 24-hour refresh. A scheduled run is claimed once per IST day. */
export async function runDaily(trigger: "scheduled" | "manual") {
  const key = trigger === "scheduled" ? `daily:${istDate()}` : `manual:${Date.now()}`;
  const runId = await startRun(key, trigger === "scheduled" ? "daily" : "manual");
  if (!runId) return { skipped: true, key };
  const meter = newMeter();
  const notes: string[] = [];
  try {
    notes.push(`${await refreshViral(meter)} viral posts`);
    notes.push(`${await refreshTrends(meter, key)} trends`);
    const list = await db
      .select({ handle: profiles.handle, timelineDone: profiles.timelineDone })
      .from(profiles)
      .where(and(eq(profiles.dailyEnabled, true), eq(profiles.status, "ready")));
    for (const p of list) {
      try {
        const r = await dailyProfile(p.handle, meter);
        notes.push(`@${p.handle} +${r.newPosts} posts, ${r.replies} replies`);
      } catch (error) {
        notes.push(`@${p.handle} failed: ${error instanceof Error ? error.message : error}`);
      }
    }
    const labelled = await classifyPosts(await unlabelledIds(300));
    notes.push(`${labelled} posts labelled`);
    await finishRun(runId, meter, notes);
  } catch (error) {
    notes.push(error instanceof Error ? error.message : String(error));
    await finishRun(runId, meter, notes, true);
  }
  return { skipped: false, key };
}

/** Each minute: start creators still waiting for their first fetch, or ones a restart interrupted. */
export async function sweepQueued() {
  const stuckBefore = Date.now() - 10 * 60_000;
  const waiting = await db
    .select({ handle: profiles.handle })
    .from(profiles)
    .where(
      or(
        eq(profiles.status, "queued"),
        and(eq(profiles.status, "fetching"), lt(profiles.updatedAt, stuckBefore)),
      ),
    )
    .limit(2);
  for (const w of waiting) void backfillProfile(w.handle);
}

export function isBusy(handle: string) {
  return busy.has(handle);
}
