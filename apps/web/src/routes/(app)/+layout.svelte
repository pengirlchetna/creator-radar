<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { createQuery, createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { ago, istTime } from "$lib/format";
  import { hero } from "$lib/hero.svelte";
  import { plat, setPlatform, platformOf } from "$lib/platform.svelte";
  import { goto } from "$app/navigation";

  let { children }: { children: Snippet } = $props();
  const qc = useQueryClient();

  const status = createQuery(() => ({
    ...orpc.status.queryOptions(),
    refetchInterval: (q: { state: { data?: { running: unknown } } }) => (q.state.data?.running ? 5000 : 60_000),
  }));
  const runNow = createMutation(() => ({
    ...orpc.runs.runNow.mutationOptions(),
    onSuccess: () => setTimeout(() => qc.invalidateQueries(), 800),
  }));


  const nav = [
    { href: "/", label: "Creators" },
    { href: "/viral", label: "Viral hooks" },
    { href: "/formats", label: "24h formats" },
    { href: "/settings", label: "Refresh & topics" },
  ];
  // A creator page decides the network from its own handle.
  $effect(() => {
    const m = page.url.pathname.match(/^\/creators\/(.+)$/);
    if (m?.[1]) {
      const p = platformOf(decodeURIComponent(m[1]));
      if (p !== plat.p) setPlatform(p);
    }
  });
  function pick(p: "x" | "ig") {
    if (p === plat.p) return;
    setPlatform(p);
    if (page.url.pathname.startsWith("/creators")) goto("/");
  }
  const active = (href: string) =>
    href === "/" ? page.url.pathname === "/" || page.url.pathname.startsWith("/creators") : page.url.pathname.startsWith(href);
</script>

<div class="hero text-ink">
  <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 pt-6">
    <a href="/" class="flex items-center gap-2.5">
      <span class="grid h-8 w-8 place-items-center rounded-full bg-ink">
        <svg viewBox="0 0 24 24" class="h-4.5 w-4.5" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round"
          ><circle cx="12" cy="12" r="3" /><path d="M5 12a7 7 0 0 1 7-7M19 12a7 7 0 0 1-7 7" /></svg
        >
      </span>
      <span class="text-xl font-bold tracking-tight">Creator Radar</span>
    </a>
    {#if status.isSuccess}
      <nav class="flex flex-wrap gap-1 text-sm">
        {#each nav as item (item.href)}
          <a
            href={item.href}
            class="rounded-full px-3.5 py-1.5 font-medium transition {active(item.href)
              ? 'bg-white/80 text-ink shadow-sm'
              : 'text-stone-600 hover:bg-white/50 hover:text-ink'}">{item.label}</a
          >
        {/each}
      </nav>
      <div class="flex rounded-full bg-white/60 p-1 text-sm shadow-sm" role="group" aria-label="Network" data-testid="platform-switch">
        {#each [{ id: "x", label: "X" }, { id: "ig", label: "Instagram" }] as o (o.id)}
          <button
            class="flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold transition {plat.p === o.id
              ? 'bg-ink text-white'
              : 'text-stone-600 hover:text-ink'}"
            aria-pressed={plat.p === o.id}
            onclick={() => pick(o.id as "x" | "ig")}
          >
            {#if o.id === "x"}
              <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="currentColor"><path d="M17.8 3h3.1l-6.8 7.8 8 10.2h-6.3l-4.9-6.4L5.3 21H2.2l7.3-8.3L1.8 3h6.4l4.4 5.9L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" /></svg>
            {:else}
              <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
            {/if}
            {o.label}
          </button>
        {/each}
      </div>
      <div class="ml-auto flex items-center gap-3 text-xs text-stone-600">
        {#if status.data.running}
          <span class="flex items-center gap-2"><span class="spinner"></span> Refreshing now…</span>
        {:else}
          <span title={istTime(status.data.lastRefreshAt)}
            >Refreshed {ago(status.data.lastRefreshAt)}{#if status.data.lastRefreshKind === "seed"} (research import){/if}</span
          >
        {/if}
        <span class="hidden sm:inline">·</span>
        <span class="hidden sm:inline"
          >{status.data.scheduleActive ? `Next ${istTime(status.data.nextRunAt)}` : "Daily refresh off"}</span
        >
        <button
          class="rounded-full bg-ink px-3.5 py-1.5 font-semibold text-white hover:bg-black disabled:opacity-50"
          disabled={!!status.data.running || runNow.isPending}
          onclick={() => runNow.mutate({})}>Refresh now</button
        >
      </div>
    {/if}
  </div>
  {#if status.isSuccess}
    <header class="mx-auto max-w-4xl px-5 pt-14 pb-28 text-center">
      <h1 class="text-4xl font-semibold tracking-[-0.03em] text-ink sm:text-[3.4rem] sm:leading-[1.05]">{hero.title}</h1>
      {#if hero.sub}<p class="mx-auto mt-4 max-w-2xl text-lg text-stone-600">{hero.sub}</p>{/if}
    </header>
  {:else}
    <div class="mx-auto max-w-md px-5 pt-24 pb-40 text-center">
      {#if status.isPending}
        <p class="text-stone-500">Loading…</p>
      {:else}
        <p class="text-red-700">{status.error?.message ?? "Something went wrong"}</p>
      {/if}
    </div>
  {/if}
</div>

{#if status.isSuccess}
  <main class="mx-auto -mt-20 max-w-6xl px-5 pb-20">
    {@render children()}
  </main>
  <footer class="footer">
    <video class="footer-video" autoplay muted loop playsinline preload="auto" poster="/sky.jpg" aria-hidden="true">
      <source src="/sky-loop.webm" type="video/webm" />
      <source src="/sky-loop.mp4" type="video/mp4" />
    </video>
    <div class="footer-fade" aria-hidden="true"></div>
    <div class="relative">
    <div class="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-8 px-5 pt-14">
      <div class="max-w-sm">
        <a href="/" class="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <span class="grid h-7 w-7 place-items-center rounded-full bg-ink"
            ><svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round"
              ><circle cx="12" cy="12" r="3" /><path d="M5 12a7 7 0 0 1 7-7M19 12a7 7 0 0 1-7 7" /></svg
            ></span
          >Creator Radar</a
        >
        <p class="mt-3 text-[15px] leading-relaxed text-stone-600">
          Viral posts, hooks, engagers and 24-hour formats from the creators and growth leads you follow.
        </p>
      </div>
      <nav class="flex flex-col gap-2 text-sm text-stone-600">
        <span class="mb-1 font-medium text-ink">Hub</span>
        {#each nav as item (item.href)}<a class="hover:text-ink" href={item.href}>{item.label}</a>{/each}
      </nav>
    </div>
    <div class="mx-auto mt-10 flex max-w-6xl justify-between border-t border-black/[0.08] px-5 pt-4 text-xs text-stone-600">
      <span>Data refreshes daily at 10:00 IST</span><span>Creator Radar ©2026</span>
    </div>
    </div>
  </footer>
{/if}
