import { extractHook } from "./text";
import { runData, type Meter } from "./plugins";
import type { PostRow, ProfileInfo, ReplyRow } from "./x";

/** Instagram rows share the X tables. Their keys carry an "ig:" prefix so handles never collide. */
export const IG = "ig:";
export const isIg = (key: string) => key.startsWith(IG);
export const igName = (key: string) => key.slice(IG.length);

type Raw = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (...vals: unknown[]) => {
  for (const v of vals) if (typeof v === "string" && v) return v;
  return null;
};

/** The keyword a "Comment X to get…" call to action asks for, if the caption has one. */
export function commentKeyword(caption: string): string | null {
  const m = caption.match(/\bcomment\s+(?:the\s+word\s+)?["“'‘*]*([A-Za-z0-9][A-Za-z0-9_-]{1,24})["”'’*]*/i);
  if (!m?.[1]) return null;
  const word = m[1];
  if (/^(below|down|and|if|with|your|what|a|an|the|this|for|to|me)$/i.test(word)) return null;
  return word.toUpperCase();
}

export function toIgPost(t: Raw, expectName?: string): PostRow | null {
  const username = str(t.username)?.toLowerCase();
  const id = str(t.id);
  if (!id || !username) return null;
  if (expectName && username !== expectName.toLowerCase()) return null;
  const caption = str(t.caption) ?? "";
  const media = Array.isArray(t.media) ? (t.media as Raw[]) : [];
  const product = str(t.productType);
  const mediaType =
    product === "clips" || (media.length === 1 && media[0]?.type === "video")
      ? "reel"
      : product === "carousel_container" || media.length > 1
        ? "carousel"
        : "photo";
  const hidden = t.countsHidden === true;
  const created = num(t.createdUtc) ?? 0;
  return {
    id: `${IG}${id}`,
    handle: `${IG}${username}`,
    screenName: str(t.username) ?? username,
    authorName: str(t.displayName),
    authorAvatar: str(t.avatarUrl),
    authorFollowers: null,
    url: str(t.url) ?? `https://www.instagram.com/p/${str(t.shortcode) ?? ""}/`,
    text: caption,
    hook: extractHook(caption),
    createdAt: created > 1e12 ? Math.floor(created / 1000) : created,
    views: num(t.views),
    likes: hidden ? null : num(t.likes),
    reposts: num(t.reshares),
    replies: num(t.comments),
    quotes: null,
    bookmarks: null,
    mediaType,
    isArticle: false,
    cta: commentKeyword(caption),
  };
}

export async function fetchIgProfile(name: string, meter: Meter): Promise<ProfileInfo | null> {
  const d = await runData<Raw>("instagram.profile", { handle: name }, meter);
  if (!d) return null;
  if (d.private === true) throw new Error(`@${name} is a private Instagram account`);
  return {
    screenName: str(d.handle) ?? name,
    displayName: str(d.displayName),
    bio: str(d.bio),
    avatarUrl: str(d.avatarUrl),
    followers: num(d.followers),
    following: num(d.following),
  };
}

/** Feed posts and reels, newest first, 12 a page. */
export async function fetchIgPostsPage(name: string, cursor: string | null, meter: Meter) {
  const d = await runData<{ posts?: Raw[]; nextCursor?: string | null }>(
    "instagram.user_posts",
    cursor ? { handle: name, cursor } : { handle: name },
    meter,
  );
  return { items: d?.posts ?? [], nextCursor: d?.nextCursor ?? null };
}

export async function fetchIgComments(url: string, meter: Meter): Promise<ReplyRow[]> {
  const d = await runData<{ comments?: Raw[] }>("instagram.post_comments", { url }, meter);
  return (d?.comments ?? []).flatMap((c) => {
    const id = str(c.id);
    const author = str(c.author);
    if (!id || !author) return [];
    return [
      {
        id: `${IG}${id}`,
        authorHandle: author,
        authorName: null,
        text: str(c.text) ?? "",
        url: null,
        likes: num(c.likes),
        createdAt: num(c.createdUtc),
      },
    ];
  });
}

/** Reels matching a keyword, relevance-ranked, with plays, likes and comments. */
export async function searchIgReels(query: string, cursor: string | null, meter: Meter) {
  const d = await runData<{ reels?: Raw[]; nextCursor?: string | null }>(
    "instagram.reels_search",
    cursor ? { query, cursor } : { query },
    meter,
  );
  return { items: d?.reels ?? [], nextCursor: d?.nextCursor ?? null };
}
