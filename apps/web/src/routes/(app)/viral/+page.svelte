<script lang="ts">
  import { createInfiniteQuery } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { hero } from "$lib/hero.svelte";
  import { n } from "$lib/format";
  import PostCard from "$lib/components/PostCard.svelte";

  hero.title = "Viral posts and their hooks";
  hero.sub = "The day's top posts from your topic searches plus every tracked creator's posts, with the opening line pulled out so you can study and copy hooks.";

  const FORMATS = ["Story / personal arc", "Listicle or steps", "Hot take", "Demo video", "Long-form article", "Thread", "Results screenshot", "Launch or announcement", "Question or poll", "Meme or humour", "Resource drop", "Comparison", "News reaction", "Other"];
  const windows = [["24h", "24 hours"], ["3d", "3 days"], ["7d", "7 days"], ["30d", "30 days"], ["all", "All time"]] as const;

  let win = $state<(typeof windows)[number][0]>("7d");
  let source = $state<"all" | "viral" | "tracked">("all");
  let topic = $state("");
  let format = $state("");
  let q = $state("");
  let qLive = $state("");
  let sort = $state<"views" | "likes" | "bookmarks" | "recent">("views");
  let timer: ReturnType<typeof setTimeout>;
  $effect(() => {
    const v = qLive;
    clearTimeout(timer);
    timer = setTimeout(() => (q = v), 350);
  });

  const feed = createInfiniteQuery(() =>
    orpc.posts.viral.infiniteOptions({
      input: (offset: number) => ({
        window: win,
        source,
        topic: topic || undefined,
        format: format || undefined,
        q: q || undefined,
        sort,
        limit: 24,
        offset,
      }),
      initialPageParam: 0,
      getNextPageParam: (last, all) => {
        const loaded = all.reduce((s, p) => s + p.items.length, 0);
        return loaded < last.total ? loaded : undefined;
      },
    }),
  );
  const items = $derived(feed.data?.pages.flatMap((p) => p.items) ?? []);
  const total = $derived(feed.data?.pages[0]?.total ?? 0);
  const topics = $derived(feed.data?.pages[0]?.topics ?? []);
</script>

<div class="card p-4">
  <div class="flex flex-wrap items-center gap-2">
    <div class="flex gap-1 rounded-lg bg-stone-100 p-1">
      {#each windows as [key, label] (key)}
        <button class="rounded-md px-2.5 py-1 text-sm {win === key ? 'bg-white font-semibold shadow-sm' : 'text-stone-600'}" onclick={() => (win = key)}>{label}</button>
      {/each}
    </div>
    <select class="field py-1.5" bind:value={source} aria-label="Source">
      <option value="all">All posts</option>
      <option value="viral">Topic searches</option>
      <option value="tracked">Tracked creators</option>
    </select>
    <select class="field py-1.5" bind:value={topic} aria-label="Topic">
      <option value="">Any topic</option>
      {#each topics as t (t.topic)}<option value={t.topic}>{t.topic} ({t.n})</option>{/each}
    </select>
    <select class="field py-1.5" bind:value={format} aria-label="Format">
      <option value="">Any format</option>
      {#each FORMATS as f (f)}<option value={f}>{f}</option>{/each}
    </select>
    <select class="field py-1.5" bind:value={sort} aria-label="Sort">
      <option value="views">Most views</option>
      <option value="likes">Most likes</option>
      <option value="bookmarks">Most saves</option>
      <option value="recent">Newest</option>
    </select>
    <input class="field min-w-[180px] flex-1 py-1.5" placeholder="Search text or handle" bind:value={qLive} data-testid="viral-search" />
  </div>
  <p class="mt-3 text-xs text-stone-500">{feed.isPending ? "Loading…" : `${n(total)} posts`}. Views are shown as X reports them; a dash means X did not return the number.</p>
</div>

<div class="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
  {#each items as post (post.id)}<PostCard {post} />{/each}
</div>
{#if !feed.isPending && !items.length}
  <p class="card mt-5 p-10 text-center text-stone-500">Nothing in this window yet. Try a longer window, or run a refresh from Refresh & topics.</p>
{/if}
{#if feed.hasNextPage}
  <div class="mt-6 text-center">
    <button class="btn-light" disabled={feed.isFetchingNextPage} onclick={() => feed.fetchNextPage()}>{feed.isFetchingNextPage ? "Loading…" : "Load more"}</button>
  </div>
{/if}
