<script lang="ts">
  import { createQuery, createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { goto } from "$app/navigation";
  import { orpc } from "$lib/rpc";
  import { access } from "$lib/access.svelte";
  import { hero } from "$lib/hero.svelte";
  import { n, pct, FORMAT_COLORS } from "$lib/format";
  import Avatar from "$lib/components/Avatar.svelte";
  import { plat, NET } from "$lib/platform.svelte";

  const net = $derived(NET[plat.p]);
  $effect(() => {
    hero.title =
      plat.p === "yt"
        ? "YouTube channels teaching AI for business and agencies"
        : plat.p === "ig"
          ? "The Instagram creators you're studying"
          : "The creators you're studying";
    hero.sub =
      plat.p === "yt"
        ? "Every tracked channel's best and newest videos and Shorts, scored against its own median so the real outliers stand out. Channels that keep ranking in the AI-for-business searches show up below to track."
        : plat.p === "ig"
          ? "Add any public Instagram account to pull its best reels and posts, keep a daily feed of new ones and see who keeps showing up in the comments."
          : "Add any X profile to pull their best posts to date, keep a daily feed of their new posts and see who keeps showing up in their replies.";
  });

  const qc = useQueryClient();
  const list = createQuery(() => ({
    ...orpc.profiles.list.queryOptions({ input: { platform: plat.p } }),
    refetchInterval: (q: { state: { data?: { status: string }[] } }) =>
      q.state.data?.some((p) => p.status === "queued" || p.status === "fetching") ? 4000 : false,
  }));

  let handle = $state("");
  let daily = $state(true);
  let formError = $state("");
  const add = createMutation(() => ({
    ...orpc.profiles.add.mutationOptions(),
    onSuccess: () => {
      handle = "";
      qc.invalidateQueries({ queryKey: orpc.profiles.list.key() });
    },
    onError: (e: Error) => (formError = e.message),
  }));
  const setDaily = createMutation(() => ({
    ...orpc.profiles.setDaily.mutationOptions(),
    onSuccess: () => qc.invalidateQueries({ queryKey: orpc.profiles.list.key() }),
  }));

  let formatFilter = $state<string | null>(null);
  let sort = $state<"followers" | "median" | "best" | "engagers">("followers");

  const allFormats = $derived([...new Set((list.data ?? []).flatMap((p) => p.topFormats))]);
  const rows = $derived(
    [...(list.data ?? [])]
      .filter((p) => !formatFilter || p.topFormats.includes(formatFilter))
      .sort((a, b) =>
        sort === "median"
          ? (b.medianViews30 ?? -1) - (a.medianViews30 ?? -1)
          : sort === "best"
            ? (b.bestViews ?? -1) - (a.bestViews ?? -1)
            : sort === "engagers"
              ? b.engagerCount - a.engagerCount
              : (b.followers ?? -1) - (a.followers ?? -1),
      ),
  );

  const discovered = createQuery(() => ({
    ...orpc.profiles.discovered.queryOptions(),
    enabled: plat.p === "yt",
  }));
  function track(h: string) {
    add.mutate({ handle: h, daily: true, platform: "yt" });
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    formError = "";
    if (!handle.trim()) return;
    add.mutate({ handle, daily, platform: plat.p });
  }
</script>

<div class="card overflow-hidden">
  {#if access.canEdit}
  <form class="flex flex-wrap items-center gap-3 border-b border-stone-200 bg-stone-50/70 px-5 py-4" onsubmit={submit}>
    <label class="flex min-w-[240px] flex-1 items-center gap-2">
      <span class="sr-only">{net.name} handle or profile link</span>
      <span class="text-stone-400">@</span>
      <input class="field w-full" placeholder={plat.p === "yt" ? "YouTube handle or channel link, e.g. LiamOttley" : plat.p === "ig" ? "Instagram handle or profile link, e.g. champmack" : "X handle or profile link, e.g. irabukht"} bind:value={handle} data-testid="add-handle" />
    </label>
    <label class="flex items-center gap-2 text-sm text-stone-700">
      <input type="checkbox" class="h-4 w-4 accent-moss-600" bind:checked={daily} />
      Fetch new posts daily
    </label>
    <button class="btn" disabled={add.isPending} data-testid="add-profile">{add.isPending ? "Adding…" : "Add profile"}</button>
    {#if formError}<p class="w-full text-sm text-red-600">{formError}</p>{/if}
  </form>
  {/if}

  <div class="flex flex-wrap items-center gap-2 px-5 py-3 text-sm">
    <span class="text-stone-500">Top formats:</span>
    <button class="chip-muted {formatFilter === null ? '!bg-stone-800 !text-white' : ''}" onclick={() => (formatFilter = null)}>All</button>
    {#each allFormats as f (f)}
      <button
        class="chip {formatFilter === f ? 'ring-2 ring-offset-1' : ''}"
        style="--c:{FORMAT_COLORS[f] ?? '#94a3b8'}"
        onclick={() => (formatFilter = formatFilter === f ? null : f)}>{f}</button
      >
    {/each}
    <label class="ml-auto flex items-center gap-2 text-stone-500"
      >Sort
      <select class="field py-1" bind:value={sort}>
        <option value="followers">Followers</option>
        <option value="median">Median views (latest 30)</option>
        <option value="best">Best post</option>
        <option value="engagers">Engagers</option>
      </select>
    </label>
  </div>

  <div class="overflow-x-auto">
    <table class="w-full text-sm">
      <thead class="border-y border-stone-200 bg-stone-50/50">
        <tr>
          <th class="th w-12"></th>
          <th class="th">Name</th>
          <th class="th">Top formats</th>
          <th class="th text-right"># {plat.p === "yt" ? "Subscribers" : "Followers"}</th>
          <th class="th text-right"># {plat.p === "yt" ? "Videos" : "Posts"}</th>
          <th class="th text-right">Best post</th>
          <th class="th text-right">Median views</th>
          <th class="th text-right">Eng. rate</th>
          <th class="th text-right">Engagers</th>
          <th class="th text-center">Daily</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-stone-100">
        {#if list.isPending}
          <tr><td class="td py-10 text-center text-stone-500" colspan="10">Loading creators…</td></tr>
        {:else if !rows.length}
          <tr><td class="td py-10 text-center text-stone-500" colspan="10">No creators yet. Add {plat.p === 'yt' ? 'a YouTube' : plat.p === 'ig' ? 'an Instagram' : 'an X'} handle above.</td></tr>
        {/if}
        {#each rows as p, i (p.handle)}
          <tr class="cursor-pointer transition hover:bg-white/60" onclick={() => goto(`/creators/${p.handle}`)}>
            <td class="td text-center text-xl font-bold text-stone-400 tabular-nums">{i + 1}.</td>
            <td class="td">
              <div class="flex items-center gap-3">
                <Avatar src={p.avatarUrl} name={p.displayName ?? p.screenName} size={40} />
                <div class="min-w-0">
                  <a href="/creators/{p.handle}" class="block truncate font-semibold text-stone-900 hover:underline">{p.displayName ?? p.screenName}</a>
                  <span class="text-xs text-stone-500">@{p.screenName}</span>
                  {#if p.status === "queued" || p.status === "fetching"}
                    <span class="mt-0.5 flex items-center gap-1.5 text-xs text-moss-700"><span class="spinner"></span>{p.statusNote ?? "Waiting to fetch"}</span>
                  {:else if p.status === "error"}
                    <span class="mt-0.5 block text-xs text-red-600">{p.statusNote}</span>
                  {/if}
                </div>
              </div>
            </td>
            <td class="td">
              <div class="flex max-w-[220px] flex-wrap gap-1">
                {#each p.topFormats as f (f)}<span class="chip" style="--c:{FORMAT_COLORS[f] ?? '#94a3b8'}">{f}</span>{/each}
              </div>
            </td>
            <td class="td text-right tabular-nums">{n(p.followers)}</td>
            <td class="td text-right tabular-nums" title="Original posts in the hub, oldest {p.oldestPostAt ? new Date(p.oldestPostAt * 1000).toDateString() : '—'}">{n(p.postCount)}</td>
            <td class="td text-right tabular-nums">{n(p.bestViews)}</td>
            <td class="td text-right tabular-nums">{n(p.medianViews30)}</td>
            <td class="td text-right tabular-nums" title="Likes, {net.reposts}, {net.replies} and quotes per view, over stored posts that report views">{pct(p.engagementRate, 2)}</td>
            <td class="td text-right tabular-nums">{n(p.engagerCount)}</td>
            <td class="td text-center" onclick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                class="h-4 w-4 accent-moss-600"
                checked={p.dailyEnabled}
                disabled={!access.canEdit}
                aria-label="Daily fetch for @{p.screenName}"
                onchange={(e) => setDaily.mutate({ handle: p.handle, enabled: e.currentTarget.checked })}
              />
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="border-t border-stone-100 px-5 py-3 text-xs text-stone-500">
    {#if plat.p === 'yt'}Median views use each channel's latest 30 long-form videos (Shorts are kept but left out of the median, so they don't drag it down). YouTube rounds view counts on lists, e.g. 13K. Engagers are distinct accounts in the comments the hub has read.{:else}Median views use each creator's latest 30 original posts{plat.p === 'ig' ? ' (carousels and photos have no view count, so they show as a dash)' : ''}. Engagers are distinct accounts in the {net.replies} the hub has read.{/if}
  </p>
</div>

{#if plat.p === "yt"}
  <div class="card mt-5 overflow-hidden" data-testid="discovered">
    <div class="border-b border-stone-200 bg-stone-50/70 px-5 py-4">
      <h2 class="text-base font-bold">Channels found in the AI-for-business searches</h2>
      <p class="mt-1 text-sm text-stone-600">Not tracked yet. Ranked by how many of this week's top videos for your YouTube topics they made. Track one to pull its back catalogue and daily uploads.</p>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-stone-200 bg-stone-50/50">
          <tr><th class="th">Channel</th><th class="th">Top video</th><th class="th text-right">Hits</th><th class="th text-right">Best views</th><th class="th"></th></tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          {#if discovered.isPending}
            <tr><td class="td py-8 text-center text-stone-500" colspan="5">Loading…</td></tr>
          {:else if !discovered.data?.length}
            <tr><td class="td py-8 text-center text-stone-500" colspan="5">Nothing yet. The daily refresh fills this from your YouTube topics in Refresh & topics.</td></tr>
          {/if}
          {#each discovered.data ?? [] as d (d.handle)}
            <tr>
              <td class="td">
                <a class="font-semibold hover:underline" href={net.profileUrl(d.screenName ?? '')} target="_blank" rel="noreferrer">{d.name ?? d.screenName}</a>
                <span class="block text-xs text-stone-500">{d.topics.join(" · ")}</span>
              </td>
              <td class="td max-w-[360px]"><span class="line-clamp-2 text-stone-700">{d.sample}</span></td>
              <td class="td text-right tabular-nums">{d.hits}</td>
              <td class="td text-right tabular-nums">{n(d.bestViews)}</td>
              <td class="td text-right">{#if access.canEdit}<button class="btn-light text-xs" disabled={add.isPending} onclick={() => track(d.handle)}>Track</button>{:else}<a class="btn-light text-xs" href={net.profileUrl(d.screenName ?? '')} target="_blank" rel="noreferrer">Open</a>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
{/if}
