<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { createQuery, createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";
  import { ago, istTime } from "$lib/format";
  import { hero } from "$lib/hero.svelte";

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

  const code = $derived((status.error as { code?: string } | null)?.code);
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
  const active = (href: string) =>
    href === "/" ? page.url.pathname === "/" || page.url.pathname.startsWith("/creators") : page.url.pathname.startsWith(href);
</script>

<div class="hero text-white">
  <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 pt-6">
    <a href="/" class="flex items-center gap-2.5">
      <span class="grid h-8 w-8 place-items-center rounded-lg bg-blue-500 shadow-inner">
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
            class="rounded-md px-3 py-1.5 font-medium transition {active(item.href)
              ? 'bg-white/15 text-white'
              : 'text-blue-100/80 hover:bg-white/10 hover:text-white'}">{item.label}</a
          >
        {/each}
      </nav>
      <div class="ml-auto flex items-center gap-3 text-xs text-blue-100/90">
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
          class="rounded-md bg-white/15 px-2.5 py-1 font-semibold text-white hover:bg-white/25 disabled:opacity-50"
          disabled={!!status.data.running || runNow.isPending}
          onclick={() => runNow.mutate({})}>Refresh now</button
        >
        <button class="text-blue-100/70 hover:text-white" onclick={signOut}>Sign out</button>
      </div>
    {/if}
  </div>
  {#if status.isSuccess}
    <header class="mx-auto max-w-4xl px-5 pt-12 pb-28 text-center">
      <h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl">{hero.title}</h1>
      {#if hero.sub}<p class="mx-auto mt-4 max-w-2xl text-lg text-blue-100/90">{hero.sub}</p>{/if}
    </header>
  {:else}
    <div class="mx-auto max-w-md px-5 pt-24 pb-40 text-center">
      {#if status.isPending}
        <p class="text-blue-100">Loading…</p>
      {:else if code === "UNAUTHORIZED"}
        <h1 class="text-4xl font-bold tracking-tight">Your creator research hub</h1>
        <p class="mt-3 text-blue-100">Viral hooks, creator leaderboards, common engagers and the last 24 hours of formats on X. Private to its owner.</p>
        <button class="btn mt-8 bg-white text-slate-900 hover:bg-blue-50" disabled={signingIn} onclick={signIn}>
          {signingIn ? "Opening Google…" : "Sign in with Google"}
        </button>
        {#if signInError}<p class="mt-3 text-sm text-red-200">{signInError}</p>{/if}
      {:else if code === "FORBIDDEN"}
        <h1 class="text-3xl font-bold">This hub is private</h1>
        <p class="mt-3 text-blue-100">{status.error?.message}. Sign in with the owner's Google account.</p>
        <button class="btn-light mt-6" onclick={signOut}>Use another account</button>
      {:else}
        <p class="text-red-200">{status.error?.message ?? "Something went wrong"}</p>
      {/if}
    </div>
  {/if}
</div>

{#if status.isSuccess}
  <main class="mx-auto -mt-20 max-w-6xl px-5 pb-20">
    {@render children()}
  </main>
{/if}
