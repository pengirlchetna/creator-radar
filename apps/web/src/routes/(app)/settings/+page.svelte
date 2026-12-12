<script lang="ts">
  import { createQuery, createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { access } from "$lib/access.svelte";
  import { hero } from "$lib/hero.svelte";
  import { n, istTime } from "$lib/format";
  import { plat } from "$lib/platform.svelte";

  hero.title = "Refresh and topics";
  hero.sub = "The daily refresh pulls X trends, the top X posts and Instagram reels for each topic below, and new posts from creators with daily fetch on.";

  const qc = useQueryClient();
  const status = createQuery(() => orpc.status.queryOptions());
  const runs = createQuery(() => ({ ...orpc.runs.list.queryOptions(), refetchInterval: 8000 }));
  const topics = createQuery(() => orpc.topics.list.queryOptions({ input: { platform: plat.p } }));
  const done = () => qc.invalidateQueries();
  const save = createMutation(() => ({ ...orpc.topics.save.mutationOptions(), onSuccess: done }));
  const remove = createMutation(() => ({ ...orpc.topics.remove.mutationOptions(), onSuccess: done }));
  const runNow = createMutation(() => ({ ...orpc.runs.runNow.mutationOptions(), onSuccess: () => setTimeout(done, 800) }));

  let label = $state("");
  let query = $state("");
  let minLikes = $state(500);
</script>

<div class="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
  <section class="card p-5">
    <h2 class="text-base font-bold">Daily refresh</h2>
    {#if status.data}
      <p class="mt-2 text-sm text-stone-600">
        {#if status.data.scheduleActive}
          Runs every day at 10:00 IST. Next run: <b>{istTime(status.data.nextRunAt)}</b>.
        {:else}
          The daily refresh is off. Once it is switched on in the live app, it runs at 10:00 IST every day. Until then, refreshes run only when you press the button.
        {/if}
      </p>
      <p class="mt-2 text-sm text-stone-600">Last refresh: <b>{istTime(status.data.lastRefreshAt)}</b></p>
    {/if}
    {#if runs.data}
      <p class="mt-2 text-sm text-stone-600">
        Data spend, last 30 days: <b>${runs.data.last30.costUsd.toFixed(2)}</b> over {n(runs.data.last30.calls)} calls.
      </p>
    {/if}
    {#if access.canEdit}
    <button class="btn mt-4" disabled={!!status.data?.running || runNow.isPending} onclick={() => runNow.mutate({})}>
      {status.data?.running ? "Refreshing…" : "Refresh now"}
    </button>
    {:else}
    <p class="mt-4 text-sm text-stone-500" data-testid="read-only-note">This hub is view only. Only its owner can change topics or run a refresh.</p>
    {/if}
  </section>

  <section class="card overflow-hidden">
    <h2 class="border-b border-stone-100 px-5 py-4 text-base font-bold">Viral search topics, {plat.p === "yt" ? "YouTube" : plat.p === "ig" ? "Instagram" : "X"}</h2>
    <ul class="divide-y divide-stone-100">
      {#each topics.data ?? [] as t (t.id)}
        <li class="flex items-start gap-3 px-5 py-3">
          <input
            type="checkbox"
            class="mt-1 h-4 w-4 accent-moss-600"
            checked={t.enabled}
            disabled={!access.canEdit}
            aria-label="Use {t.label}"
            onchange={(e) => save.mutate({ id: t.id, label: t.label, query: t.query, minLikes: t.minLikes, enabled: e.currentTarget.checked, platform: plat.p })}
          />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{t.label}</p>
            <p class="truncate font-mono text-xs text-stone-500" title={t.query}>{t.query}</p>
          </div>
          <span class="text-xs whitespace-nowrap text-stone-500 tabular-nums">≥ {n(t.minLikes)} {plat.p === "yt" ? "views" : "likes"}</span>
          {#if access.canEdit}<button class="btn-ghost text-xs text-red-600" onclick={() => remove.mutate({ id: t.id })}>Remove</button>{/if}
        </li>
      {/each}
    </ul>
    {#if access.canEdit}
    <form
      class="grid gap-2 border-t border-stone-200 bg-stone-50/70 px-5 py-4 sm:grid-cols-[1fr_2fr_110px_auto]"
      onsubmit={(e) => {
        e.preventDefault();
        if (!label.trim() || !query.trim()) return;
        save.mutate({ label, query, minLikes, enabled: true, platform: plat.p }, { onSuccess: () => ((label = ""), (query = "")) });
      }}
    >
      <input class="field" placeholder="Label" bind:value={label} />
      <input class="field font-mono" placeholder={'"cold email" OR outbound'} bind:value={query} />
      <input class="field" type="number" min="0" bind:value={minLikes} aria-label={plat.p === "yt" ? "Minimum views" : "Minimum likes"} />
      <button class="btn">Add</button>
      <p class="text-xs text-stone-500 sm:col-span-4">{#if plat.p === "yt"}A plain keyword, searched on YouTube for this week's most viewed videos. Videos above the view bar are kept. Separate keywords with |, each costs one search a day.{:else if plat.p === "ig"}A plain keyword, searched in Instagram reels. Reels from the last 30 days above the like bar are kept. Separate keywords with |, each costs one search page a day.{:else}X search syntax. Words are ANDed, so join alternatives with OR. Each topic costs one search page a day.{/if}</p>
    </form>
    {/if}
  </section>
</div>

<section class="card mt-5 overflow-x-auto">
  <h2 class="border-b border-stone-100 px-5 py-4 text-base font-bold">Run history</h2>
  <table class="w-full text-sm">
    <thead class="border-b border-stone-200">
      <tr><th class="th pl-5">Started</th><th class="th">Kind</th><th class="th">Status</th><th class="th text-right">Calls</th><th class="th text-right">Cost</th><th class="th">What happened</th></tr>
    </thead>
    <tbody class="divide-y divide-stone-100">
      {#each runs.data?.runs ?? [] as r (r.id)}
        <tr>
          <td class="td pl-5 whitespace-nowrap">{istTime(r.startedAt)}</td>
          <td class="td">{r.kind}</td>
          <td class="td"><span class="chip-muted {r.status === 'error' ? '!bg-red-50 !text-red-700' : r.status === 'running' ? '!bg-moss-50 !text-moss-700' : ''}">{r.status}</span></td>
          <td class="td text-right tabular-nums">{n(r.calls)}</td>
          <td class="td text-right tabular-nums">{r.costUsd !== null ? `$${r.costUsd.toFixed(3)}` : "—"}</td>
          <td class="td text-xs text-stone-600">{r.note ?? ""}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>
