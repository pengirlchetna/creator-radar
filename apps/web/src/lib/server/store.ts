import { sql, inArray } from "drizzle-orm";
import { db } from "./db";
import { posts, replies, replyScans } from "./schema";
import type { PostRow, ReplyRow } from "./x";

const chunk = <T>(arr: T[], n: number) =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** Database writes are idempotent upserts, so a dropped connection is retried. */
async function retry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i >= tries) throw error;
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

export const savePosts = (...args: Parameters<typeof savePostsOnce>) => retry(() => savePostsOnce(...args));
export const saveReplies = (...args: Parameters<typeof saveRepliesOnce>) => retry(() => saveRepliesOnce(...args));

/** Upserts posts, refreshing metrics and keeping tracked/viral flags once set. Returns ids that were new. */
async function savePostsOnce(
  rows: PostRow[],
  flags: { tracked?: boolean; viral?: boolean; topic?: string | null },
): Promise<string[]> {
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  if (!unique.length) return [];
  const existing = new Set<string>();
  for (const part of chunk(unique.map((r) => r.id), 200)) {
    const found = await db.select({ id: posts.id }).from(posts).where(inArray(posts.id, part));
    found.forEach((f) => existing.add(f.id));
  }
  const now = Date.now();
  for (const part of chunk(unique, 40)) {
    await db
      .insert(posts)
      .values(
        part.map((r) => ({
          ...r,
          tracked: flags.tracked ?? false,
          viral: flags.viral ?? false,
          topic: flags.topic ?? null,
          firstSeenAt: now,
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: posts.id,
        set: {
          views: sql`coalesce(excluded.views, ${posts.views})`,
          likes: sql`coalesce(excluded.likes, ${posts.likes})`,
          reposts: sql`coalesce(excluded.reposts, ${posts.reposts})`,
          replies: sql`coalesce(excluded.replies, ${posts.replies})`,
          quotes: sql`coalesce(excluded.quotes, ${posts.quotes})`,
          bookmarks: sql`coalesce(excluded.bookmarks, ${posts.bookmarks})`,
          authorFollowers: sql`coalesce(excluded.author_followers, ${posts.authorFollowers})`,
          authorAvatar: sql`coalesce(excluded.author_avatar, ${posts.authorAvatar})`,
          // A video first found by search moves to the tracked channel's key once that channel is tracked.
          handle: sql`case when excluded.tracked = 1 then excluded.handle else ${posts.handle} end`,
          screenName: sql`case when excluded.tracked = 1 then excluded.screen_name else ${posts.screenName} end`,
          mediaType: sql`coalesce(excluded.media_type, ${posts.mediaType})`,
          tracked: sql`max(${posts.tracked}, excluded.tracked)`,
          viral: sql`max(${posts.viral}, excluded.viral)`,
          topic: sql`coalesce(${posts.topic}, excluded.topic)`,
          cta: sql`coalesce(excluded.cta, ${posts.cta})`,
          updatedAt: now,
        },
      });
  }
  return unique.filter((r) => !existing.has(r.id)).map((r) => r.id);
}

async function saveRepliesOnce(
  profileHandle: string,
  rootId: string,
  rows: ReplyRow[],
  repliesAtScan: number | null,
) {
  const own = profileHandle.toLowerCase();
  const self = own.replace(/^(ig|yt):/, "");
  const others = rows.filter((r) => r.authorHandle.toLowerCase() !== self);
  for (const part of chunk(others, 40)) {
    await db
      .insert(replies)
      .values(part.map((r) => ({ ...r, rootId, profileHandle: own })))
      .onConflictDoNothing();
  }
  await db
    .insert(replyScans)
    .values({ rootId, profileHandle: own, scannedAt: Date.now(), repliesAtScan })
    .onConflictDoUpdate({
      target: replyScans.rootId,
      set: { scannedAt: Date.now(), repliesAtScan },
    });
  return others.length;
}
