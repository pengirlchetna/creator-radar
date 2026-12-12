<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { hero } from "$lib/hero.svelte";
  import { n, pct, ago, FORMAT_COLORS } from "$lib/format";
  import { plat } from "$lib/platform.svelte";

  let win = $state<"24h" | "3d" | "7d" | "30d">(plat.p === "x" ? "24h" : "7d");
  const winLabel = { "24h": "last 24 hours", "3d": "last 3 days", "7d": "last 7 days", "30d": "last 30 days" };
  $effect(() => {
    hero.title = `${plat.p === "yt" ? "YouTube AI-for-business formats" : plat.p === "ig" ? "Instagram trends and formats" : "Trends and formats"}, ${winLabel[win]}`;
    hero.sub =
      plat.p === "yt"
        ? "Which video formats and hook types the top AI-for-business and AI-agency videos used, and the themes this week's outliers share."
        : plat.p === "ig"
        ? "Which reel and carousel formats, hook types and comment keywords the top Instagram posts used. Instagram has no public trending list, so trends are themes from the viral reels."
        : "What X is talking about right now, and which post formats and hook types the day's top posts used, against the six windows before.";
  });
  const windowsFor = $derived(
    plat.p !== "x"
      ? [["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"]]
      : [["24h", "24 hours"], ["3d", "3 days"], ["7d", "7 days"]],
  );
  const board = createQuery(() => orpc.formats.board.queryOptions({ input: { window: win, platform: plat.p } }));
  const maxPosts = $derived(Math.max(1, ...(board.data?.formats ?? []).map((f) => f.posts)));
  const locations = $derived([...new Set((board.data?.trends.items ?? []).map((t) => t.location))]);

  const delta = (share: number, prev: number | null) => {
    if (prev === null) return { text: board.data?.comparable ? "new" : "—", cls: "text-stone-400" };
    const d = (share - prev) * 100;
    if (Math.abs(d) < 2) return { text: "steady", cls: "text-stone-400" };
    return d > 0 ? { text: `▲ ${d.toFixed(0)} pts`, cls: "text-emerald-600" } : { text: `▼ ${(-d).toFixed(0)} pts`, cls: "text-rose-600" };
  };
</script>

<div class="card flex flex-wrap items-center gap-3 p-4">
  <div class="flex gap-1 rounded-lg bg-stone-100 p-1">
    {#each windowsFor as [key, label] (key)}
      <button class="rounded-md px-2.5 py-1 text-sm {win === key ? 'bg-white font-semibold shadow-sm' : 'text-stone-600'}" onclick={() => (win = key as typeof win)}>{label}</button>
    {/each}
  </div>
  {#if board.data}
    <p class="text-sm text-stone-600">
      <b class="text-stone-900">{n(board.data.postCount)}</b> posts in this window, from topic searches and tracked creators.
      {#if board.data.comparable}Compared with {n(board.data.previousCount)} posts in the six windows before.{:else}Change against earlier windows shows after a few daily refreshes.{/if}
    </p>
  {/if}
</div>

{#if board.data}
  <div class="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
    <section class="card overflow-hidden">
      <h2 class="border-b border-stone-100 px-5 py-4 text-base font-bold">Formats</h2>
      {#if !board.data.formats.length}
        <p class="p-8 text-center text-sm text-stone-500">No posts in this window yet. Run a refresh to pull today's viral posts.</p>
      {/if}
      <ul class="divide-y divide-stone-100">
        {#each board.data.formats as f (f.name)}
          {@const d = delta(f.share, f.prevShare)}
          <li class="px-5 py-4">
            <div class="flex items-center gap-3">
              <span class="chip" style="--c:{FORMAT_COLORS[f.name] ?? '#94a3b8'}">{f.name}</span>
              <span class="h-2 flex-1 rounded-full bg-stone-100"><span class="block h-2 rounded-full" style="width:{(f.posts / maxPosts) * 100}%;background:{FORMAT_COLORS[f.name] ?? '#94a3b8'}"></span></span>
              <span class="w-44 text-right text-xs text-stone-600 tabular-nums">{f.posts} posts · {pct(f.share, 0)} · <span class={d.cls}>{d.text}</span></span>
            </div>
            <p class="mt-1.5 text-xs text-stone-500 tabular-nums">{f.authors} authors · median {n(f.medianViews)} views · median {n(f.medianLikes)} likes</p>
            <ul class="mt-2 space-y-1">
              {#each f.examples as ex (ex.id)}
                <li class="text-sm">
                  <a class="text-stone-800 hover:text-moss-700 hover:underline" href={ex.url} target="_blank" rel="noreferrer">“{ex.hook}”</a>
                  <span class="text-xs text-stone-400"> @{ex.screenName} · {ex.views !== null ? `${n(ex.views)} views` : `${n(ex.likes)} likes`}</span>
                </li>
              {/each}
            </ul>
          </li>
        {/each}
      </ul>
    </section>

    <div class="flex flex-col gap-5">
      <section class="card overflow-hidden">
        <div class="flex items-baseline justify-between border-b border-stone-100 px-5 py-4">
          <h2 class="text-base font-bold">Trending in AI & business</h2>
          <span class="text-xs text-stone-500">{ago(board.data.trends.capturedAt)}</span>
        </div>
        <p class="px-5 pt-3 text-xs text-stone-500">
          {#if plat.p === "yt"}Themes from this week's top AI-for-business and AI-agency videos. YouTube's own trending list is not niche, so it is left out.{:else if plat.p === "ig"}Themes from this week's on-topic viral reels. Instagram publishes no trending list, so there is nothing official to add.{:else}Themes from today's on-topic viral posts, plus anything on X's own trending lists that is about AI, GTM, growth, startups or markets.{/if}
        </p>
        {#if !locations.length}<p class="p-6 text-sm text-stone-500">No on-topic trends captured yet.</p>{/if}
        {#each locations as loc (loc)}
          <div class="px-5 py-3">
            <h3 class="text-[11px] font-semibold tracking-[0.08em] text-stone-500 uppercase">{loc}</h3>
            <ol class="mt-2 flex flex-wrap gap-1.5">
              {#each board.data.trends.items.filter((t) => t.location === loc).slice(0, 15) as t (t.id)}
                <li>
                  <a class="chip-muted hover:bg-moss-50 hover:text-moss-800" href={t.url ?? `https://x.com/search?q=${encodeURIComponent(t.name)}`} target="_blank" rel="noreferrer"
                    >{t.rank ? `${t.rank}. ` : ""}{t.name}</a
                  >
                </li>
              {/each}
            </ol>
          </div>
        {/each}
      </section>

      {#if plat.p === "ig"}
        <section class="card overflow-hidden">
          <h2 class="border-b border-stone-100 px-5 py-4 text-base font-bold">"Comment X" keywords</h2>
          <p class="px-5 pt-3 text-xs text-stone-500">The word captions ask people to comment to get a link or resource, a common Instagram call to action.</p>
          {#if !board.data.ctas.length}<p class="p-6 text-sm text-stone-500">No comment-keyword captions in this window.</p>{/if}
          <ul class="divide-y divide-stone-100">
            {#each board.data.ctas as c (c.word)}
              <li class="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span class="chip-muted font-semibold">{c.word}</span>
                <a class="min-w-0 flex-1 truncate text-stone-700 hover:underline" href={c.example?.url} target="_blank" rel="noreferrer" title={c.example?.hook}>{c.example?.hook}</a>
                <span class="text-xs text-stone-500 tabular-nums">{c.n} posts</span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="card overflow-hidden">
        <h2 class="border-b border-stone-100 px-5 py-4 text-base font-bold">Hook types</h2>
        <table class="w-full text-sm">
          <tbody class="divide-y divide-stone-100">
            {#each board.data.hookTypes as h (h.name)}
              {@const d = delta(h.share, h.prevShare)}
              <tr>
                <td class="td pl-5" title={h.examples[0]?.hook ?? ""}>{h.name}</td>
                <td class="td text-right tabular-nums">{h.posts}</td>
                <td class="td text-right text-xs text-stone-500 tabular-nums">{n(h.medianViews)} med. views</td>
                <td class="td pr-5 text-right text-xs {d.cls}">{d.text}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
    </div>
  </div>
  <p class="mt-4 text-xs text-stone-500">Formats and hook types are labelled by a model from each post's text and media, so treat them as observed patterns, not proof of what drove reach. Share change is in percentage points against the six windows before.</p>
{/if}
