import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";

/** A creator the hub tracks. handle is stored lowercase. */
export const profiles = sqliteTable("profiles", {
  handle: text("handle").primaryKey(),
  screenName: text("screen_name").notNull(),
  displayName: text("display_name"),
  bio: text("bio"),
  avatarUrl: text("avatar_url"),
  followers: integer("followers"),
  following: integer("following"),
  keywords: text("keywords", { mode: "json" }).$type<string[]>().notNull().default([]),
  dailyEnabled: integer("daily_enabled", { mode: "boolean" }).notNull().default(true),
  // queued | fetching | ready | error
  status: text("status").notNull().default("queued"),
  statusNote: text("status_note"),
  cursor: text("cursor"),
  pagesFetched: integer("pages_fetched").notNull().default(0),
  timelineDone: integer("timeline_done", { mode: "boolean" }).notNull().default(false),
  oldestPostAt: integer("oldest_post_at"),
  medianViews30: real("median_views_30"),
  source: text("source").notNull().default("added"),
  addedAt: integer("added_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  lastBackfillAt: integer("last_backfill_at"),
  lastDailyAt: integer("last_daily_at"),
});

/** Original posts: from tracked creators (tracked = true) and from the viral search (viral = true). */
export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    handle: text("handle").notNull(), // author, lowercase
    screenName: text("screen_name").notNull(),
    authorName: text("author_name"),
    authorAvatar: text("author_avatar"),
    authorFollowers: integer("author_followers"),
    url: text("url").notNull(),
    text: text("text").notNull(),
    hook: text("hook").notNull(),
    createdAt: integer("created_at").notNull(), // unix seconds
    views: integer("views"),
    likes: integer("likes"),
    reposts: integer("reposts"),
    replies: integer("replies"),
    quotes: integer("quotes"),
    bookmarks: integer("bookmarks"),
    mediaType: text("media_type"), // video | photo | null
    isArticle: integer("is_article", { mode: "boolean" }).notNull().default(false),
    tracked: integer("tracked", { mode: "boolean" }).notNull().default(false),
    viral: integer("viral", { mode: "boolean" }).notNull().default(false),
    topic: text("topic"), // viral search topic that found it
    format: text("format"),
    hookType: text("hook_type"),
    cta: text("cta"), // Instagram "Comment X" keyword
    firstSeenAt: integer("first_seen_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    index("posts_handle_idx").on(t.handle),
    index("posts_created_idx").on(t.createdAt),
    index("posts_viral_idx").on(t.viral),
  ],
);

/** Replies other accounts left under a tracked creator's posts. */
export const replies = sqliteTable(
  "replies",
  {
    id: text("id").primaryKey(),
    rootId: text("root_id").notNull(),
    profileHandle: text("profile_handle").notNull(),
    authorHandle: text("author_handle").notNull(),
    authorName: text("author_name"),
    text: text("text").notNull(),
    url: text("url"),
    likes: integer("likes"),
    createdAt: integer("created_at"),
  },
  (t) => [index("replies_profile_idx").on(t.profileHandle)],
);

/** Root posts whose replies were already read, so the daily run does not pay twice. */
export const replyScans = sqliteTable("reply_scans", {
  rootId: text("root_id").primaryKey(),
  profileHandle: text("profile_handle").notNull(),
  scannedAt: integer("scanned_at").notNull(),
  repliesAtScan: integer("replies_at_scan"),
});

export const trends = sqliteTable(
  "trends",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runKey: text("run_key").notNull(),
    platform: text("platform").notNull().default("x"),
    location: text("location").notNull(),
    rank: integer("rank"),
    name: text("name").notNull(),
    url: text("url"),
    capturedAt: integer("captured_at").notNull(),
  },
  (t) => [index("trends_run_idx").on(t.runKey)],
);

/** Search topics for the viral dump. */
export const topics = sqliteTable("topics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  platform: text("platform").notNull().default("x"), // x | ig
  label: text("label").notNull(),
  query: text("query").notNull(),
  minLikes: integer("min_likes").notNull().default(500),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
});

/** One row per job run; key is unique so a daily run is claimed once. */
export const runs = sqliteTable("runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  key: text("key").notNull().unique(),
  kind: text("kind").notNull(),
  status: text("status").notNull(), // running | done | error
  startedAt: integer("started_at").notNull(),
  finishedAt: integer("finished_at"),
  calls: integer("calls").notNull().default(0),
  costUsd: real("cost_usd").notNull().default(0),
  note: text("note"),
});
export * from "./auth-schema";
