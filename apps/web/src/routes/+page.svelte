<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";

  let name = $state("world");

  const ping = createQuery(() =>
    orpc.ping.queryOptions({ input: { name: name.trim() || "world" } }),
  );
</script>

<svelte:head>
  <title>New app</title>
</svelte:head>

<main
  class="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-8"
>
  <h1 class="text-3xl font-semibold">It works</h1>
  <label class="flex flex-col gap-2 text-sm">
    Your name
    <input class="rounded-md border px-3 py-2" bind:value={name} />
  </label>
  {#if ping.isPending}
    <p class="text-gray-500">Calling the API…</p>
  {:else if ping.isError}
    <p class="text-red-600">{ping.error.message}</p>
  {:else}
    <p data-testid="ping">{ping.data.message}</p>
  {/if}
</main>
