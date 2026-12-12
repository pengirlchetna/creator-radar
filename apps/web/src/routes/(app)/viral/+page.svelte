<script lang="ts">
  import { createInfiniteQuery } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { hero } from "$lib/hero.svelte";
  import { n } from "$lib/format";
  import PostCard from "$lib/components/PostCard.svelte";
  import { plat, NET } from "$lib/platform.svelte";

  $effect(() => {
    hero.title = plat.p === "yt" ? "Outlier videos and their hooks" : plat.p === "ig" ? "Viral reels and their hooks" : "Viral posts and their hooks";
    hero.sub =
      plat.p === "yt"
        ? "This week's most viewed AI-for-business and AI-agency videos, plus every tracked channel's videos that beat its own average. Sort by outlier to see what won on the idea, not the channel size."
        : plat.p === "ig"
        ? "Top reels from your topic searches (last 30 days) plus every tracked Instagram creator's posts, with the caption's first line pulled out as the hook."
        : "The day's top posts from your topic searches plus every tracked creator's posts, with the opening line pulled out so you can study and copy hooks.";
  });
  $effect(() => {
    if (plat.p !== "x" && sort === "bookmarks") sort = "views";
    if (plat.p !== "yt" && sort === "outlier") sort = "views";
  });

  const FORMATS = ["Story / personal arc", "Listicle or steps", "Hot take", "Demo video", "Long-form article", "Thread", "Results screenshot", "Launch or announcement", "Question or poll", "Meme or humour", "Resource drop", "Comparison", "News reaction", "Other"];
  const windows = [["24h", "24 hours"], ["3d", "3 days"], ["7d", "7 days"], ["30d", "30 days"], ["all", "All time"]] as const;

  let win = $state<(typeof windows)[number][0]>("7d");
  let source = $state<"all" | "viral" | "tracked">("all");
  let topic = $state("");
  let format = $state("");
  let q = $state("");
  let qLive = $state("");
  let stars = $state(false);
  const BANDS = [
    ["", "Any follower count", undefined, undefined],
    ["0-10k", "Under 10k followers", undefined, 10_000],
    ["10k-50k", "10k – 50k", 10_000, 50_000],
    ["50k-100k", "50k – 100k", 50_000, 100_000],
    ["100k-500k", "100k – 500k", 100_000, 500_000],
    ["500k-1m", "500k – 1M", 500_000, 1_000_000],
    ["1m+", "1M+ followers", 1_000_000, undefined],
  ] as const;
  let band = $state("");
  const bandRange = $derived(BANDS.find((b) => b[0] === band) ?? BANDS[0]);
  let sort = $state<"views" | "likes" | "bookmarks" | "recent" | "outlier">("views");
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
        platform: plat.p,
        source,
        topic: topic || undefined,
        format: format || undefined,
        q: q || undefined,
        sort,
        stars,
        minFollowers: bandRange[2],
        maxFollowers: bandRange[3],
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
    <select class="field py-1.5" bind:value={band} aria-label="Creator followers" data-testid="follower-band">
      {#each BANDS as b (b[0])}<option value={b[0]}>{b[1]}</option>{/each}
    </select>
    <select class="field py-1.5" bind:value={sort} aria-label="Sort">
      <option value="views">Most views</option>
      <option value="likes">Most likes</option>
      {#if plat.p === "x"}<option value="bookmarks">Most saves</option>{/if}
      {#if plat.p === "yt"}<option value="outlier">Biggest outlier (× channel median)</option>{/if}
      <option value="recent">Newest</option>
    </select>
    <button
      class="rounded-lg border px-3 py-1.5 text-sm font-semibold {stars ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-stone-200 text-stone-600'}"
      aria-pressed={stars}
      title="Accounts under 20k followers with 100k+ views"
      onclick={() => (stars = !stars)}>★ Star reels</button
    >
    <input class="field min-w-[180px] flex-1 py-1.5" placeholder="Search text or handle" bind:value={qLive} data-testid="viral-search" />
  </div>
  <p class="mt-3 text-xs text-stone-500">{feed.isPending ? "Loading…" : `${n(total)} posts`}. Views are shown as {NET[plat.p].name} reports them; a dash means {NET[plat.p].name} did not return the number{plat.p === 'ig' ? ' (carousels and photos have no public view count, and Instagram does not show saves)' : plat.p === 'yt' ? ' (rounded, e.g. 13K; search lists carry no likes)' : ''}.</p>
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
