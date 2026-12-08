import { extractHook } from "./text";
import { runData, type Meter } from "./plugins";

type Raw = Record<string, unknown>;

const num = (...vals: unknown[]): number | null => {
  for (const v of vals) {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
};
const str = (...vals: unknown[]): string | null => {
  for (const v of vals) if (typeof v === "string" && v) return v;
  return null;
};

export type PostRow = {
  id: string;
  handle: string;
  screenName: string;
  authorName: string | null;
  authorAvatar: string | null;
  authorFollowers: number | null;
  url: string;
  text: string;
  hook: string;
  createdAt: number;
  views: number | null;
  likes: number | null;
  reposts: number | null;
  replies: number | null;
  quotes: number | null;
  bookmarks: number | null;
  mediaType: string | null;
  isArticle: boolean;
  cta?: string | null;
};

/** Turns a tweet from user_posts or search into a post row; null for replies and reposts. */
export function toPost(t: Raw, expectHandle?: string): PostRow | null {
  const screenName = str(t.authorHandle, t.authorUsername) ?? "";
  const handle = screenName.toLowerCase();
  const id = str(t.id);
  const text = str(t.text) ?? "";
  if (!id || !handle) return null;
  if (t.isReply === true) return null;
  if (/^RT @/.test(text)) return null;
  if (expectHandle && handle !== expectHandle.toLowerCase()) return null;
  const media = Array.isArray(t.media) ? (t.media as Raw[]) : [];
  const mediaType = media.some((m) => m.type === "video" || m.type === "animated_gif")
    ? "video"
    : media.length
      ? "photo"
      : null;
  const stripped = text.replace(/https?:\/\/t\.co\/\S+/g, "").trim();
  const isArticle = /x\.com\/i\/article/.test(text) || (!stripped && !media.length);
  const created = num(t.createdUtc) ?? 0;
  return {
    id,
    handle,
    screenName,
    authorName: str(t.authorName),
    authorAvatar: str(t.authorImage),
    authorFollowers: num(t.authorFollowers),
    url: str(t.url) ?? `https://x.com/${screenName}/status/${id}`,
    text,
    hook: isArticle && !stripped ? "X Article (open to read the title)" : extractHook(text),
    createdAt: created > 1e12 ? Math.floor(created / 1000) : created,
    views: num(t.views, t.viewCount),
    likes: num(t.likes, t.likeCount),
    reposts: num(t.retweets, t.retweetCount, t.repostCount),
    replies: num(t.replies, t.replyCount),
    quotes: num(t.quotes, t.quoteCount),
    bookmarks: num(t.bookmarks, t.bookmarkCount),
    mediaType,
    isArticle,
  };
}

export type ProfileInfo = {
  screenName: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  followers: number | null;
  following: number | null;
};

export async function fetchProfile(handle: string, meter: Meter): Promise<ProfileInfo | null> {
  const d = await runData<Raw>("twitter.profile", { handle }, meter);
  if (!d) return null;
  return {
    screenName: str(d.handle) ?? handle,
    displayName: str(d.displayName, d.name),
    bio: str(d.bio, d.description),
    avatarUrl: str(d.avatarUrl)?.replace("_normal.", "_200x200.") ?? null,
    followers: num(d.followers, d.followersCount),
    following: num(d.following, d.followingCount),
  };
}

export async function fetchTimelinePage(handle: string, cursor: string | null, meter: Meter) {
  const d = await runData<{ tweets?: Raw[]; nextCursor?: string | null }>(
    "twitter.user_posts",
    cursor ? { handle, cursor } : { handle },
    meter,
  );
  return { tweets: d?.tweets ?? [], nextCursor: d?.nextCursor ?? null };
}

export async function searchPage(
  query: string,
  queryType: "Top" | "Latest",
  cursor: string | null,
  meter: Meter,
) {
  const d = await runData<{ items?: Raw[]; nextCursor?: string | null }>(
    "twitter.search",
    cursor ? { query, queryType, cursor } : { query, queryType },
    meter,
  );
  return { items: d?.items ?? [], nextCursor: d?.nextCursor ?? null };
}

export type ReplyRow = {
  id: string;
  authorHandle: string;
  authorName: string | null;
  text: string;
  url: string | null;
  likes: number | null;
  createdAt: number | null;
};

export async function fetchReplies(url: string, meter: Meter): Promise<ReplyRow[]> {
  const d = await runData<{ items?: Raw[] }>("twitter.replies", { url }, meter);
  return (d?.items ?? []).flatMap((r) => {
    const id = str(r.id);
    const authorHandle = str(r.authorHandle, r.authorUsername);
    if (!id || !authorHandle) return [];
    return [
      {
        id,
        authorHandle,
        authorName: str(r.authorName),
        text: str(r.text) ?? "",
        url: str(r.url),
        likes: num(r.likeCount, r.likes),
        createdAt: num(r.createdUtc),
      },
    ];
  });
}

export async function fetchTrends(location: string | null, meter: Meter) {
  const d = await runData<{ items?: Raw[] }>(
    "twitter.trends",
    location ? { location, limit: 25 } : { limit: 25 },
    meter,
  );
  return (d?.items ?? [])
    .filter((t) => t.promoted !== true)
    .flatMap((t) => {
      const name = str(t.name);
      return name ? [{ name, rank: num(t.rank), url: str(t.url) }] : [];
    });
}
