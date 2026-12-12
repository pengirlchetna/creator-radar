<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { createQuery, createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { ago, istTime } from "$lib/format";
  import { hero } from "$lib/hero.svelte";
  import { plat, setPlatform, platformOf } from "$lib/platform.svelte";
  import { goto } from "$app/navigation";
  import { access } from "$lib/access.svelte";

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


  $effect(() => {
    access.canEdit = !!status.data?.canEdit;
    access.email = status.data?.email ?? null;
  });

  let signInError = $state("");
  let signingIn = $state(false);
  async function signIn() {
    signInError = "";
    signingIn = true;
    try {
      const { authClient } = await import("$lib/auth");
      const managed = (authClient as unknown as {
        managedAuth?: { signIn: (o: { provider: string }) => Promise<unknown> };
      }).managedAuth;
      if (!managed) throw new Error("Sign-in is not set up for this app yet.");
      await managed.signIn({ provider: "google" });
      await qc.invalidateQueries();
    } catch (e) {
      const err = e as { code?: string; message?: string };
      if (err.code !== "POPUP_CLOSED") signInError = err.message ?? "Sign-in failed";
    } finally {
      signingIn = false;
    }
  }
  async function signOut() {
    const { authClient } = await import("$lib/auth");
    await authClient.signOut();
    await qc.invalidateQueries();
  }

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
  function pick(p: "x" | "ig" | "yt") {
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
        {#each [{ id: "x", label: "X" }, { id: "ig", label: "Instagram" }, { id: "yt", label: "YouTube" }] as o (o.id)}
          <button
            class="rounded-full px-3 py-1 font-semibold transition {plat.p === o.id
              ? 'bg-ink text-white'
              : 'text-stone-600 hover:text-ink'}"
            aria-pressed={plat.p === o.id}
            onclick={() => pick(o.id as "x" | "ig" | "yt")}
          >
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
        {#if status.data.canEdit}
          <button
            class="rounded-full bg-ink px-3.5 py-1.5 font-semibold text-white hover:bg-black disabled:opacity-50"
            disabled={!!status.data.running || runNow.isPending}
            onclick={() => runNow.mutate({})}>Refresh now</button
          >
          <button class="hover:text-ink" onclick={signOut}>Sign out</button>
        {:else}
          <span class="rounded-full bg-white/60 px-3 py-1.5 font-medium" data-testid="read-only">View only</span>
          {#if status.data.email}
            <button class="hover:text-ink" onclick={signOut} title="{status.data.email} is not an owner">Sign out</button>
          {:else}
            <button class="hover:text-ink underline-offset-2 hover:underline" disabled={signingIn} onclick={signIn}
              >{signingIn ? "Opening Google…" : "Owner sign in"}</button
            >
          {/if}
        {/if}
        {#if signInError}<span class="text-red-700">{signInError}</span>{/if}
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
