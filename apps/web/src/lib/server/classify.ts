import { generateObject } from "ai";
import { z } from "zod";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { gateway, CLASSIFY_MODEL } from "./ai";
import { db } from "./db";
import { posts } from "./schema";
import { FORMATS, HOOK_TYPES } from "./text";

const schema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      format: z.enum(FORMATS),
      hookType: z.enum(HOOK_TYPES),
    }),
  ),
});

/** Labels the format and hook type of posts that have none yet, with a cheap model. */
export async function classifyPosts(ids: string[]) {
  let labelled = 0;
  for (let i = 0; i < ids.length; i += 30) {
    const batch = await db
      .select({
        id: posts.id,
        text: posts.text,
        mediaType: posts.mediaType,
        isArticle: posts.isArticle,
      })
      .from(posts)
      .where(and(inArray(posts.id, ids.slice(i, i + 30)), isNull(posts.format)));
    if (!batch.length) continue;
    const prompt = batch
      .map(
        (p) =>
          `id=${p.id} media=${p.isArticle ? "article" : (p.mediaType ?? "text")}\n${p.text.slice(0, 500)}`,
      )
      .join("\n---\n");
    try {
      const { object } = await generateObject({
        model: gateway(CLASSIFY_MODEL),
        schema,
        system:
          "You label social posts from X, Instagram and YouTube. For each post give its content format and the type of its opening hook. " +
          "Use 'Demo video' only when media=video or media=reel shows a product or workflow (for Instagram reels, judge from the caption; for YouTube, media=video or media=short and the text is the video title, so judge the format from the title). Carousels that teach steps are 'Listicle or steps'. Use 'Long-form article' when media=article. " +
          "Use 'Thread' when the text signals a thread (🧵, 1/, 'a thread'). Return every id exactly once.",
        prompt,
      });
      for (const item of object.items) {
        if (!batch.some((b) => b.id === item.id)) continue;
        await db
          .update(posts)
          .set({ format: item.format, hookType: item.hookType })
          .where(eq(posts.id, item.id));
        labelled += 1;
      }
    } catch (error) {
      console.error("[classify]", error);
    }
  }
  return labelled;
}

/** Unlabelled posts most worth labelling: viral ones and each creator's best. */
export async function unlabelledIds(limit = 150) {
  const rows = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(isNull(posts.format), or(eq(posts.viral, true), eq(posts.tracked, true))))
    .orderBy(desc(posts.createdAt))
    .limit(limit);
  return rows.map((r) => r.id);
}
