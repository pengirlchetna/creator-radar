import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, like, max, notLike, or, sql, type AnyColumn } from "drizzle-orm";
import { db } from "../db";
import { posts, profiles, replies, runs, topics, trends } from "../schema";
import { ownerProcedure } from "../orpc";
import { backfillProfile, dailyProfile, isBusy, LIMITS, runDaily } from "../jobs";
import { newMeter } from "../plugins";
import { nextDailyRun, dailyEnabled } from "../scheduler";
import { median } from "../text";

const platformEnum = z.enum(["x", "ig"]).default("x");
/** Instagram rows carry an "ig:" key prefix. */
const onPlatform = (platform: "x" | "ig", col: AnyColumn) =>
  platform === "ig" ? like(col, "ig:%") : notLike(col, "ig:%");

/** Instagram rule: a reel counts as viral only when it beats its own creator's average views,
 *  taken from that creator's tracked timeline. Accounts without a timeline have no baseline, so they are left out. */
const beatsOwnAverage = sql`posts.views > (select avg(b.views) from posts b where b.handle = posts.handle and b.tracked = 1 and b.views is not null)`;
const igAboveAvg = (platform: "x" | "ig") => (platform === "ig" ? beatsOwnAverage : undefined);

const windowSecs = { "24h": 86400, "3d": 3 * 86400, "7d": 7 * 86400, "30d": 30 * 86400, all: 0 } as const;
const windowEnum = z.enum(["24h", "3d", "7d", "30d", "all"]);
const sinceFor = (w: keyof typeof windowSecs) =>
  windowSecs[w] ? Math.floor(Date.now() / 1000) - windowSecs[w] : 0;

/** Followers from the post itself (X), else from the tracked profile (Instagram posts carry none). */
const followersSql = sql<number | null>`coalesce(${posts.authorFollowers}, (select p.followers from profiles p where p.handle = "posts"."handle"))`;
/** Star reel: a small account (under 20k followers) whose post reached 100k+ views. */
export const STAR = { maxFollowers: 20_000, minViews: 100_000 };
const starSql = sql`(${posts.views} >= ${STAR.minViews} and ${followersSql} < ${STAR.maxFollowers})`;

const postCols = {
  id: posts.id,
  handle: posts.handle,
  screenName: posts.screenName,
  authorName: posts.authorName,
  authorAvatar: posts.authorAvatar,
  authorFollowers: followersSql,
  star: sql<number>`coalesce(${starSql}, 0)`.mapWith(Boolean),
  url: posts.url,
  text: posts.text,
  hook: posts.hook,
  createdAt: posts.createdAt,
  views: posts.views,
  likes: posts.likes,
  reposts: posts.reposts,
  replies: posts.replies,
  quotes: posts.quotes,
  bookmarks: posts.bookmarks,
  mediaType: posts.mediaType,
  isArticle: posts.isArticle,
  tracked: posts.tracked,
  viral: posts.viral,
  topic: posts.topic,
  format: posts.format,
  hookType: posts.hookType,
  cta: posts.cta,
};

const lastRun = async () => {
  const [r] = await db
    .select()
    .from(runs)
    .where(and(inArray(runs.kind, ["daily", "manual", "seed"]), eq(runs.status, "done")))
    .orderBy(desc(runs.finishedAt))
    .limit(1);
  const [running] = await db
    .select()
    .from(runs)
    .where(and(inArray(runs.kind, ["daily", "manual"]), eq(runs.status, "running")))
    .orderBy(desc(runs.startedAt))
    .limit(1);
  return { last: r ?? null, running: running ?? null };
};

export const status = ownerProcedure.handler(async () => {
  const { last, running } = await lastRun();
  return {
    lastRefreshAt: last?.finishedAt ?? null,
    lastRefreshKind: last?.kind ?? null,
    running: running ? { key: running.key, startedAt: running.startedAt } : null,
    nextRunAt: dailyEnabled() ? nextDailyRun() : null,
    scheduleActive: dailyEnabled(),
  };
});

export const listProfiles = ownerProcedure
  .input(z.object({ platform: platformEnum }).default({ platform: "x" }))
  .handler(async ({ input }) => {
  const list = await db.select().from(profiles).where(onPlatform(input.platform, profiles.handle)).orderBy(desc(profiles.followers));
  const stats = await db
    .select({
      handle: posts.handle,
      n: count(),
      best: max(posts.views),
      last: max(posts.createdAt),
      eng: sql<number>`sum(case when ${posts.views} is not null then coalesce(${posts.likes},0)+coalesce(${posts.reposts},0)+coalesce(${posts.replies},0)+coalesce(${posts.quotes},0) else 0 end)`,
      v: sql<number>`sum(coalesce(${posts.views},0))`,
    })
    .from(posts)
    .where(and(eq(posts.tracked, true), onPlatform(input.platform, posts.handle)))
    .groupBy(posts.handle);
  const formats = await db
    .select({ handle: posts.handle, format: posts.format, n: count() })
    .from(posts)
    .where(and(eq(posts.tracked, true), isNotNull(posts.format), onPlatform(input.platform, posts.handle)))
    .groupBy(posts.handle, posts.format);
  const engagers = await db
    .select({ handle: replies.profileHandle, n: sql<number>`count(distinct ${replies.authorHandle})` })
    .from(replies)
    .where(onPlatform(input.platform, replies.profileHandle))
    .groupBy(replies.profileHandle);
  return list.map((p) => {
    const s = stats.find((x) => x.handle === p.handle);
    const topFormats = formats
      .filter((f) => f.handle === p.handle)
      .sort((a, b) => b.n - a.n)
      .slice(0, 3)
      .map((f) => f.format as string);
    return {
      ...p,
      cursor: undefined,
      busy: isBusy(p.handle),
      postCount: s?.n ?? 0,
      bestViews: s?.best ?? null,
      lastPostAt: s?.last ?? null,
      engagements: s?.eng ?? 0,
      engagementRate: s && s.v ? s.eng / s.v : null,
      topFormats,
      engagerCount: engagers.find((e) => e.handle === p.handle)?.n ?? 0,
    };
  });
});

/** An X handle, or an Instagram one keyed "ig:name". Profile links work too. */
const handleInput = z.object({
  handle: z
    .string()
    .trim()
    .transform((h) => {
      const ig = /^ig:/i.test(h) || /instagram\.com\//i.test(h);
      const name = h
        .replace(/^ig:/i, "")
        .replace(/^@/, "")
        .replace(/^https?:\/\/(www\.)?(x|twitter|instagram)\.com\//i, "")
        .split(/[/?]/)[0];
      return ig ? `ig:${name}` : (name ?? "");
    })
    .pipe(
      z
        .string()
        .regex(/^(ig:[A-Za-z0-9_.]{1,30}|[A-Za-z0-9_]{1,15})$/, "Use a handle like @irabukht, or an Instagram one like @champmack"),
    ),
});

export const addProfile = ownerProcedure
  .input(handleInput.extend({ daily: z.boolean().default(true), platform: platformEnum }))
  .handler(async ({ input }) => {
    const raw = input.platform === "ig" && !input.handle.startsWith("ig:") ? `ig:${input.handle}` : input.handle;
    const handle = raw.toLowerCase();
    const now = Date.now();
    await db
      .insert(profiles)
      .values({
        handle,
        screenName: raw.replace(/^ig:/, ""),
        dailyEnabled: input.daily,
        status: "queued",
        addedAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    const [p] = await db.select().from(profiles).where(eq(profiles.handle, handle));
    if (p && (p.status === "queued" || p.status === "error")) {
      await db.update(profiles).set({ status: "queued", statusNote: null }).where(eq(profiles.handle, handle));
      void backfillProfile(handle);
    }
    return { handle };
  });

export const getProfile = ownerProcedure.input(handleInput).handler(async ({ input }) => {
  const handle = input.handle.toLowerCase();
  const [p] = await db.select().from(profiles).where(eq(profiles.handle, handle));
  if (!p) throw new ORPCError("NOT_FOUND", { message: `@${handle.replace(/^ig:/, "")} is not in the hub yet` });
  const best = await db
    .select(postCols)
    .from(posts)
    .where(and(eq(posts.handle, handle), eq(posts.tracked, true)))
    .orderBy(sql`${posts.views} is null`, desc(posts.views), desc(posts.likes))
    .limit(50);
  const recent = await db
    .select(postCols)
    .from(posts)
    .where(and(eq(posts.handle, handle), eq(posts.tracked, true)))
    .orderBy(desc(posts.createdAt))
    .limit(30);
  const engagers = await db
    .select({
      handle: replies.authorHandle,
      name: max(replies.authorName),
      posts: sql<number>`count(distinct ${replies.rootId})`,
      replies: count(),
      likes: sql<number>`sum(coalesce(${replies.likes},0))`,
      lastAt: max(replies.createdAt),
      sample: max(replies.text),
    })
    .from(replies)
    .where(eq(replies.profileHandle, handle))
    .groupBy(replies.authorHandle)
    .orderBy(desc(sql`count(distinct ${replies.rootId})`), desc(count()), desc(sql`sum(coalesce(${replies.likes},0))`))
    .limit(60);
  const [scan] = await db
    .select({ roots: sql<number>`count(distinct ${replies.rootId})`, total: count() })
    .from(replies)
    .where(eq(replies.profileHandle, handle));
  const formatMix = await db
    .select({ format: posts.format, n: count(), views: sql<number>`avg(${posts.views})` })
    .from(posts)
    .where(and(eq(posts.handle, handle), eq(posts.tracked, true), isNotNull(posts.format)))
    .groupBy(posts.format)
    .orderBy(desc(count()));
  return {
    profile: { ...p, cursor: undefined, busy: isBusy(handle) },
    best,
    recent,
    engagers,
    replyScan: { roots: scan?.roots ?? 0, total: scan?.total ?? 0 },
    formatMix,
  };
});

export const setDaily = ownerProcedure
  .input(handleInput.extend({ enabled: z.boolean() }))
  .handler(async ({ input }) => {
    await db
      .update(profiles)
      .set({ dailyEnabled: input.enabled, updatedAt: Date.now() })
      .where(eq(profiles.handle, input.handle.toLowerCase()));
    return { ok: true };
  });

export const refreshProfile = ownerProcedure.input(handleInput).handler(async ({ input }) => {
  const handle = input.handle.toLowerCase();
  const [p] = await db.select().from(profiles).where(eq(profiles.handle, handle));
  if (!p) throw new ORPCError("NOT_FOUND");
  if (isBusy(handle)) return { started: false };
  if (p.status !== "ready") {
    void backfillProfile(handle);
  } else {
    void dailyProfile(handle, newMeter()).catch((e) => console.error("[refresh]", handle, e));
  }
  return { started: true };
});

export const removeProfile = ownerProcedure.input(handleInput).handler(async ({ input }) => {
  const handle = input.handle.toLowerCase();
  await db.delete(replies).where(eq(replies.profileHandle, handle));
  await db.update(posts).set({ tracked: false }).where(eq(posts.handle, handle));
  await db.delete(posts).where(and(eq(posts.handle, handle), eq(posts.viral, false)));
  await db.delete(profiles).where(eq(profiles.handle, handle));
  return { ok: true };
});

export const viralPosts = ownerProcedure
  .input(
    z.object({
      window: windowEnum.default("7d"),
      platform: platformEnum,
      source: z.enum(["all", "viral", "tracked"]).default("all"),
      topic: z.string().optional(),
      format: z.string().optional(),
      q: z.string().trim().max(80).optional(),
      sort: z.enum(["views", "likes", "bookmarks", "recent"]).default("views"),
      stars: z.boolean().default(false),
      minFollowers: z.number().int().min(0).optional(),
      maxFollowers: z.number().int().min(0).optional(),
      limit: z.number().int().min(1).max(100).default(48),
      offset: z.number().int().min(0).default(0),
    }),
  )
  .handler(async ({ input }) => {
    const since = sinceFor(input.window);
    const where = and(
      onPlatform(input.platform, posts.handle),
      input.stars ? starSql : igAboveAvg(input.platform),
      input.minFollowers !== undefined ? sql`${followersSql} >= ${input.minFollowers}` : undefined,
      input.maxFollowers !== undefined ? sql`${followersSql} < ${input.maxFollowers}` : undefined,
      since ? gte(posts.createdAt, since) : undefined,
      input.source === "viral"
        ? eq(posts.viral, true)
        : input.source === "tracked"
          ? eq(posts.tracked, true)
          : or(eq(posts.viral, true), eq(posts.tracked, true)),
      input.topic ? eq(posts.topic, input.topic) : undefined,
      input.format ? eq(posts.format, input.format) : undefined,
      input.q ? or(like(posts.text, `%${input.q}%`), like(posts.handle, `%${input.q.toLowerCase()}%`)) : undefined,
    );
    const order =
      input.sort === "recent"
        ? [desc(posts.createdAt)]
        : input.sort === "likes"
          ? [desc(posts.likes)]
          : input.sort === "bookmarks"
            ? [desc(posts.bookmarks)]
            : [sql`${posts.views} is null`, desc(posts.views)];
    const items = await db
      .select(postCols)
      .from(posts)
      .where(where)
      .orderBy(...order)
      .limit(input.limit)
      .offset(input.offset);
    const [counted] = await db.select({ total: count() }).from(posts).where(where);
    const total = counted?.total ?? 0;
    const topicList = await db
      .select({ topic: posts.topic, n: count() })
      .from(posts)
      .where(and(eq(posts.viral, true), isNotNull(posts.topic), onPlatform(input.platform, posts.handle), since ? gte(posts.createdAt, since) : undefined))
      .groupBy(posts.topic)
      .orderBy(desc(count()));
    return { items, total, topics: topicList };
  });

export const formatsBoard = ownerProcedure
  .input(z.object({ window: windowEnum.default("24h"), platform: platformEnum }))
  .handler(async ({ input }) => {
    const since = sinceFor(input.window);
    const prevSince = since ? since - 6 * windowSecs[input.window] : 0;
    const rows = await db
      .select(postCols)
      .from(posts)
      .where(and(onPlatform(input.platform, posts.handle), igAboveAvg(input.platform), gte(posts.createdAt, prevSince), or(eq(posts.viral, true), eq(posts.tracked, true))));
    const current = rows.filter((r) => r.createdAt >= since);
    const previous = rows.filter((r) => r.createdAt < since);
    // Viral searches only start on the first refresh, so the earlier windows hold just
    // tracked creators' posts. A share change means something once they hold viral posts too.
    const comparable = previous.filter((r) => r.viral).length >= 20;
    const group = (key: "format" | "hookType") => {
      const map = new Map<string, typeof current>();
      for (const r of current) {
        const k = r[key] ?? "Not labelled yet";
        map.set(k, [...(map.get(k) ?? []), r]);
      }
      return [...map.entries()]
        .map(([name, list]) => {
          const prevCount = previous.filter((r) => (r[key] ?? "Not labelled yet") === name).length;
          const share = list.length / Math.max(current.length, 1);
          const prevShare = comparable && previous.length ? prevCount / previous.length : null;
          return {
            name,
            posts: list.length,
            authors: new Set(list.map((l) => l.handle)).size,
            medianViews: median(list.map((l) => l.views ?? NaN)),
            medianLikes: median(list.map((l) => l.likes ?? NaN)),
            share,
            prevShare,
            examples: [...list].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 3),
          };
        })
        .sort((a, b) => b.posts - a.posts);
    };
    const latestTrendRun = await db
      .select({ runKey: trends.runKey, at: max(trends.capturedAt) })
      .from(trends)
      .where(eq(trends.platform, input.platform))
      .groupBy(trends.runKey)
      .orderBy(desc(max(trends.capturedAt)))
      .limit(1);
    const trendRows = latestTrendRun[0]
      ? await db
          .select()
          .from(trends)
          .where(and(eq(trends.runKey, latestTrendRun[0].runKey), eq(trends.platform, input.platform)))
          .orderBy(asc(trends.location), asc(trends.rank))
      : [];
    return {
      window: input.window,
      postCount: current.length,
      previousCount: previous.length,
      comparable,
      formats: group("format"),
      hookTypes: group("hookType"),
      ctas: [...current.reduce((m, r) => (r.cta ? m.set(r.cta, [...(m.get(r.cta) ?? []), r]) : m), new Map<string, typeof current>())]
        .map(([word, rs]) => ({
          word,
          n: rs.length,
          views: median(rs.map((r) => r.views ?? NaN)),
          example: [...rs].sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0))[0],
        }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 12),
      trends: { capturedAt: latestTrendRun[0]?.at ?? null, items: trendRows },
    };
  });

export const listTopics = ownerProcedure
  .input(z.object({ platform: platformEnum }).default({ platform: "x" }))
  .handler(({ input }) => db.select().from(topics).where(eq(topics.platform, input.platform)).orderBy(asc(topics.id)));

export const saveTopic = ownerProcedure
  .input(
    z.object({
      id: z.number().int().optional(),
      label: z.string().trim().min(1).max(60),
      query: z.string().trim().min(1).max(300),
      minLikes: z.number().int().min(0).max(1_000_000),
      enabled: z.boolean().default(true),
      platform: platformEnum,
    }),
  )
  .handler(async ({ input }) => {
    if (input.id) {
      const { id, ...rest } = input;
      await db.update(topics).set(rest).where(eq(topics.id, id));
    } else {
      await db.insert(topics).values(input);
    }
    return { ok: true };
  });

export const removeTopic = ownerProcedure
  .input(z.object({ id: z.number().int() }))
  .handler(async ({ input }) => {
    await db.delete(topics).where(eq(topics.id, input.id));
    return { ok: true };
  });

export const listRuns = ownerProcedure.handler(async () => {
  const list = await db.select().from(runs).orderBy(desc(runs.startedAt)).limit(30);
  const [spend] = await db
    .select({ cost: sql<number>`sum(${runs.costUsd})`, calls: sql<number>`sum(${runs.calls})` })
    .from(runs)
    .where(gte(runs.startedAt, Date.now() - 30 * 86400_000));
  return { runs: list, last30: { costUsd: spend?.cost ?? 0, calls: spend?.calls ?? 0 }, limits: LIMITS };
});

export const runNow = ownerProcedure.handler(async () => {
  const { running } = await lastRun();
  if (running && Date.now() - running.startedAt < 30 * 60_000) return { started: false };
  void runDaily("manual");
  return { started: true };
});
