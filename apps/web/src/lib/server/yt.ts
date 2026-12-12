import { runData, type Meter } from "./plugins";
import type { PostRow, ProfileInfo, ReplyRow } from "./x";

/** YouTube rows share the X tables. Their keys carry a "yt:" prefix so handles never collide. */
export const YT = "yt:";
export const isYt = (key: string) => key.startsWith(YT);
export const ytName = (key: string) => key.slice(YT.length);

type Raw = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (...vals: unknown[]) => {
  for (const v of vals) if (typeof v === "string" && v) return v;
  return null;
};

/** A channel id (UC…) is passed as channelId, anything else as a handle. */
const target = (name: string) =>
  /^UC[A-Za-z0-9_-]{22}$/.test(name) ? { channelId: name } : { handle: name.replace(/^@/, "") };

/** The @handle in a channel URL, or the channel id when the URL has none. */
export function channelKey(v: { authorUrl?: unknown; authorId?: unknown }): string | null {
  const url = str(v.authorUrl) ?? "";
  const m = url.match(/youtube\.com\/@([^/?#]+)/i);
  if (m?.[1]) return decodeURIComponent(m[1]);
  const id = str(v.authorId) ?? url.match(/channel\/(UC[A-Za-z0-9_-]{22})/)?.[1] ?? null;
  return id;
}

/** "12:20" or "00:00:40" into seconds. */
const secs = (t: string | null) =>
  t ? t.split(":").reduce((s, p) => s * 60 + (Number(p) || 0), 0) : null;

/** A long-form video, a Short, or a search hit. key/screenName are the tracked channel when known. */
export function toYtPost(
  t: Raw,
  owner: { key: string; screenName: string; name?: string | null; avatar?: string | null } | null,
  kind: "video" | "short",
): PostRow | null {
  const id = str(t.id);
  if (!id) return null;
  let key = owner?.key ?? null;
  let screenName = owner?.screenName ?? null;
  if (!key) {
    const ch = channelKey(t);
    if (!ch) return null;
    key = `${YT}${ch.toLowerCase()}`;
    screenName = ch;
  }
  const title = str(t.title) ?? "";
  const length = secs(str(t.lengthText, t.duration));
  const isShort = kind === "short" || t.contentType === "short" || (length !== null && length > 0 && length <= 60);
  const created = num(t.createdUtc) ?? 0;
  return {
    id: `${YT}${id}`,
    handle: key,
    screenName: screenName ?? ytName(key),
    authorName: owner?.name ?? str(t.channel),
    authorAvatar: owner?.avatar ?? str(t.authorAvatarUrl),
    authorFollowers: null,
    url: str(t.url) ?? `https://www.youtube.com/watch?v=${id}`,
    text: title,
    hook: title,
    createdAt: created > 1e12 ? Math.floor(created / 1000) : created,
    views: num(t.views),
    likes: num(t.likes),
    reposts: null,
    replies: null,
    quotes: null,
    bookmarks: null,
    mediaType: isShort ? "short" : "video",
    isArticle: false,
    cta: null,
  };
}

export async function fetchYtChannel(name: string, meter: Meter): Promise<ProfileInfo | null> {
  const d = await runData<Raw>("youtube.channel", target(name), meter);
  if (!d) return null;
  return {
    screenName: (str(d.handle) ?? name).replace(/^@/, ""),
    displayName: str(d.title),
    bio: str(d.description)?.slice(0, 600) ?? null,
    avatarUrl: str(d.avatarUrl),
    followers: num(d.subscribers),
    following: null,
  };
}

/** Regular videos, 30 a page, newest first or most viewed first. */
export async function fetchYtVideosPage(name: string, sort: "latest" | "popular", cursor: string | null, meter: Meter) {
  const d = await runData<{ videos?: Raw[]; nextCursor?: string | null }>(
    "youtube.channel_videos",
    { ...target(name), sort, ...(cursor ? { cursor } : {}) },
    meter,
  );
  return { items: d?.videos ?? [], nextCursor: d?.nextCursor ?? null };
}

export async function fetchYtShortsPage(name: string, cursor: string | null, meter: Meter) {
  const d = await runData<{ shorts?: Raw[]; nextCursor?: string | null }>(
    "youtube.channel_shorts",
    { ...target(name), sort: "latest", ...(cursor ? { cursor } : {}) },
    meter,
  );
  return { items: d?.shorts ?? [], nextCursor: d?.nextCursor ?? null };
}

export async function fetchYtComments(url: string, meter: Meter): Promise<ReplyRow[]> {
  const d = await runData<{ comments?: Raw[] }>("youtube.video_comments", { url }, meter);
  return (d?.comments ?? []).flatMap((c) => {
    const id = str(c.id);
    const author = str(c.author)?.replace(/^@/, "");
    if (!id || !author) return [];
    return [
      {
        id: `${YT}${id}`,
        authorHandle: author,
        authorName: null,
        text: str(c.text) ?? "",
        url: str(c.authorUrl),
        likes: num(c.likes),
        createdAt: null,
      },
    ];
  });
}

/** This week's most viewed videos for a keyword. */
export async function searchYt(query: string, meter: Meter) {
  const d = await runData<{ videos?: Raw[] }>(
    "youtube.search",
    { query, sortBy: "popular", uploadDate: "this_week" },
    meter,
  );
  return d?.videos ?? [];
}
