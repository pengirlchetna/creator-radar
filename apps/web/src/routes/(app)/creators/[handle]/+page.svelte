<script lang="ts">
  import { createQuery, createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { orpc } from "$lib/rpc";
  import { access } from "$lib/access.svelte";
  import { hero } from "$lib/hero.svelte";
  import { n, ago, postDate, FORMAT_COLORS } from "$lib/format";
  import Avatar from "$lib/components/Avatar.svelte";
  import PostCard from "$lib/components/PostCard.svelte";
  import { NET, platformOf } from "$lib/platform.svelte";

  const qc = useQueryClient();
  const handle = $derived(page.params.handle ?? "");
  const net = $derived(NET[platformOf(handle)]);
  const q = createQuery(() => ({
    ...orpc.profiles.get.queryOptions({ input: { handle } }),
    refetchInterval: (s: { state: { data?: { profile: { status: string; busy: boolean } } } }) => {
      const p = s.state.data?.profile;
      return p && (p.status !== "ready" || p.busy) ? 4000 : false;
    },
  }));
  $effect(() => {
    const p = q.data?.profile;
    hero.title = p ? (p.displayName ?? `@${p.screenName}`) : `@${handle.replace(/^(ig|yt):/, "")}`;
    hero.sub = p?.bio ?? "";
  });

  let tab = $state<"best" | "recent" | "engagers">("best");
  const invalidate = () => qc.invalidateQueries();
  const setDaily = createMutation(() => ({ ...orpc.profiles.setDaily.mutationOptions(), onSuccess: invalidate }));
  const refresh = createMutation(() => ({
    ...orpc.profiles.refresh.mutationOptions(),
    onSuccess: () => setTimeout(invalidate, 1500),
  }));
  const remove = createMutation(() => ({
    ...orpc.profiles.remove.mutationOptions(),
    onSuccess: async () => {
      await invalidate();
      goto("/");
    },
  }));
  const maxFormat = $derived(Math.max(1, ...(q.data?.formatMix ?? []).map((f) => f.n)));
</script>

{#if q.isPending}
  <div class="card p-10 text-center text-stone-500">Loading…</div>
{:else if q.isError}
  <div class="card p-10 text-center text-red-600">{q.error.message} <a class="btn-ghost" href="/">Back</a></div>
{:else}
  {@const p = q.data.profile}
  <div class="card p-5">
    <div class="flex flex-wrap items-center gap-4">
      <Avatar src={p.avatarUrl} name={p.displayName ?? p.screenName} size={64} />
      <div class="min-w-0 flex-1">
        <a class="text-lg font-bold hover:underline" href={net.profileUrl(p.screenName)} target="_blank" rel="noreferrer">@{p.screenName} on {net.name} ↗</a>
        <div class="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-600 tabular-nums">
          <span><b class="text-stone-900">{n(p.followers)}</b> {net.name === "YouTube" ? "subscribers" : "followers"}</span>
          <span>Median views, latest 30: <b class="text-stone-900">{n(p.medianViews30)}</b></span>
          <span>Oldest post stored: <b class="text-stone-900">{p.oldestPostAt ? postDate(p.oldestPostAt) : "—"}</b></span>
          <span>Last daily fetch: <b class="text-stone-900">{ago(p.lastDailyAt ?? p.lastBackfillAt)}</b></span>
        </div>
        {#if p.status !== "ready" || p.busy}
          <p class="mt-2 flex items-center gap-2 text-sm text-moss-700"><span class="spinner"></span>{p.statusNote ?? "Fetching…"}</p>
        {/if}
        {#if p.status === "error"}<p class="mt-2 text-sm text-red-600">{p.statusNote}</p>{/if}
      </div>
      {#if access.canEdit}
      <div class="flex flex-wrap items-center gap-2">
        <label class="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-1.5 text-sm">
          <input
            type="checkbox"
            class="h-4 w-4 accent-moss-600"
            checked={p.dailyEnabled}
            onchange={(e) => setDaily.mutate({ handle: p.handle, enabled: e.currentTarget.checked })}
          />
          Daily fetch
        </label>
        <button class="btn-light" disabled={p.busy || refresh.isPending} onclick={() => refresh.mutate({ handle: p.handle })}>Fetch now</button>
        <button
          class="btn-light text-red-700"
          onclick={() => confirm(`Remove @${p.screenName} and their stored posts?`) && remove.mutate({ handle: p.handle })}>Remove</button
        >
      </div>
      {/if}
    </div>

    {#if q.data.formatMix.length}
      <div class="mt-5 grid gap-x-10 gap-y-1.5 border-t border-stone-100 pt-4 sm:grid-cols-2">
        {#each q.data.formatMix.slice(0, 8) as f (f.format)}
          <div class="flex items-center gap-2 text-xs">
            <span class="w-40 truncate text-stone-700">{f.format}</span>
            <span class="h-2 flex-1 rounded-full bg-stone-100">
              <span class="block h-2 rounded-full" style="width:{(f.n / maxFormat) * 100}%;background:{FORMAT_COLORS[f.format ?? ''] ?? '#94a3b8'}"></span>
            </span>
            <span class="w-48 text-right whitespace-nowrap text-stone-500 tabular-nums">{f.n} posts · {n(f.views)} avg views</span>
          </div>
        {/each}
        <p class="text-[11px] text-stone-400 sm:col-span-2">Format mix of labelled posts (labels cover the best posts first).</p>
      </div>
    {/if}
  </div>

  <div class="mt-6 flex gap-1 rounded-xl bg-stone-200/70 p-1 text-sm font-medium" role="tablist">
    {#each [["best", `Best posts to date (${q.data.best.length})`], ["recent", "Recent posts"], ["engagers", `Common engagers (${q.data.engagers.length})`]] as [key, label] (key)}
      <button
        role="tab"
        aria-selected={tab === key}
        class="flex-1 rounded-lg px-3 py-2 transition {tab === key ? 'bg-white shadow-sm' : 'text-stone-600 hover:text-stone-900'}"
        onclick={() => (tab = key as typeof tab)}>{label}</button
      >
    {/each}
  </div>

  {#if tab === "best"}
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      {#each q.data.best as post, i (post.id)}<PostCard {post} rank={i + 1} showAuthor={false} />{/each}
    </div>
    {#if !q.data.best.length}<p class="mt-6 text-center text-stone-500">No posts yet. The first fetch fills this in.</p>{/if}
  {:else if tab === "recent"}
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      {#each q.data.recent as post (post.id)}<PostCard {post} showAuthor={false} />{/each}
    </div>
  {:else}
    <div class="card mt-4 overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-stone-200">
          <tr>
            <th class="th w-10"></th><th class="th">Account</th><th class="th text-right">Posts {net.replies === "comments" ? "commented on" : "replied to"}</th>
            <th class="th text-right capitalize">{net.replies}</th><th class="th text-right">Likes on {net.replies}</th><th class="th">Latest {net.replies === "comments" ? "comment" : "reply"}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          {#each q.data.engagers as e, i (e.handle)}
            <tr>
              <td class="td text-stone-400 tabular-nums">{i + 1}.</td>
              <td class="td">
                <a class="font-semibold hover:underline" href={net.profileUrl(e.handle)} target="_blank" rel="noreferrer">{e.name ?? e.handle}</a>
                <span class="block text-xs text-stone-500">@{e.handle}</span>
              </td>
              <td class="td text-right font-semibold tabular-nums">{e.posts}</td>
              <td class="td text-right tabular-nums">{e.replies}</td>
              <td class="td text-right tabular-nums">{n(e.likes)}</td>
              <td class="td max-w-[340px]">
                <span class="line-clamp-2 text-xs text-stone-600">{(e.sample ?? "").replace(/^(@\w+\s*)+/, "") || e.sample}</span>
                <span class="text-[11px] text-stone-400">{e.lastAt ? postDate(e.lastAt) : ""}</span>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="border-t border-stone-100 px-4 py-3 text-xs text-stone-500">
        From {n(q.data.replyScan.total)} {net.replies} under {n(q.data.replyScan.roots)} of their posts. Ranked by how many different posts each account {net.replies === "comments" ? "commented on" : "replied to"}. Only the first page of {net.replies} is read on big posts, so counts are a floor.{#if net.replies === "comments"} On "Comment X" posts most comments are the keyword itself.{/if}
      </p>
    </div>
  {/if}
{/if}
