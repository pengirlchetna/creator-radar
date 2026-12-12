import { generateObject } from "ai";
import { z } from "zod";
import { gateway, CLASSIFY_MODEL } from "./ai";

/** What the hub is about. Viral posts and trends outside this are dropped. */
export const FOCUS =
  "AI (models, tools, agents, AI agencies and automation, vibe coding, AI video and UGC), " +
  "go-to-market and sales, growth and marketing, startups and scaling (fundraising, ARR, hiring, operating), " +
  "business strategy, and tech or AI markets (AI stocks, valuations, IPOs, capex, deals)";

const RULE =
  `The hub covers only: ${FOCUS}. ` +
  "Off-topic: sports, politics, celebrities, entertainment, religion, general life advice, fitness, personal finance stories, memes not about these subjects, posts that only mention an AI tool in passing, and any post not written in English.";

const keepSchema = z.object({ keep: z.array(z.string()) });

/** Ids of posts that are about the hub's focus. On a model error every post is kept. */
export async function relevantIds(items: { id: string; text: string }[]) {
  const keep = new Set<string>();
  for (let i = 0; i < items.length; i += 40) {
    const batch = items.slice(i, i + 40);
    try {
      const { object } = await generateObject({
        model: gateway(CLASSIFY_MODEL),
        schema: keepSchema,
        system: `You filter social posts (X, Instagram, YouTube titles) for a research hub. ${RULE} Return the ids of on-topic posts only.`,
        prompt: batch.map((p) => `id=${p.id}\n${p.text.slice(0, 400)}`).join("\n---\n"),
      });
      for (const id of object.keep) if (batch.some((b) => b.id === id)) keep.add(id);
    } catch (error) {
      console.error("[focus]", error);
      for (const b of batch) keep.add(b.id);
    }
  }
  return keep;
}

/** X's own trending names that fit the focus. On a model error none are kept. */
export async function relevantTrendNames(names: string[]) {
  if (!names.length) return [];
  try {
    const { object } = await generateObject({
      model: gateway(CLASSIFY_MODEL),
      schema: keepSchema,
      system: `You filter X trending topics. ${RULE} Return only names that are clearly about these subjects, spelled exactly as given.`,
      prompt: names.join("\n"),
    });
    return names.filter((n) => object.keep.includes(n));
  } catch (error) {
    console.error("[focus trends]", error);
    return [];
  }
}

const themeSchema = z.object({
  themes: z
    .array(z.object({ name: z.string(), query: z.string(), postIds: z.array(z.string()) }))
    .max(12),
});

/** The specific subjects today's on-topic viral posts keep returning to. */
export async function nicheThemes(items: { id: string; text: string }[]) {
  if (items.length < 5) return [];
  try {
    const { object } = await generateObject({
      model: gateway(CLASSIFY_MODEL),
      schema: themeSchema,
      system:
        `You find what is trending in a set of viral social posts from the recent window. ${RULE} ` +
        "Group the posts into at most 12 specific themes: a launch, a product, a company, a debate, a tactic (e.g. 'Claude Opus 5 launch', 'AI SDR agents', 'Seedance ads'), never a generic label like 'AI'. " +
        "name is 2 to 5 words. query is a short X search for it (keywords, OR allowed). postIds lists the posts in the theme. Skip themes with one post.",
      prompt: items.map((p) => `id=${p.id}\n${p.text.slice(0, 300)}`).join("\n---\n"),
    });
    return object.themes
      .map((t) => ({ ...t, postIds: t.postIds.filter((id) => items.some((p) => p.id === id)) }))
      .filter((t) => t.postIds.length >= 2)
      .sort((a, b) => b.postIds.length - a.postIds.length);
  } catch (error) {
    console.error("[focus themes]", error);
    return [];
  }
}
