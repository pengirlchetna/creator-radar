<script lang="ts">
  import { QueryClient, QueryClientProvider } from "@tanstack/svelte-query";
  import type { Snippet } from "svelte";
  import { browser } from "$app/environment";
  import "../app.css";

  let { children }: { children: Snippet } = $props();

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false, enabled: browser } },
  });

</script>

<svelte:head>
  <title>Creator Radar</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<QueryClientProvider client={queryClient}>
  {@render children()}
</QueryClientProvider>
