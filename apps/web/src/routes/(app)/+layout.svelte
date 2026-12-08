<script lang="ts">
  import type { Snippet } from "svelte";

  interface LayoutProps {
    children: Snippet;
  }

  let { children }: LayoutProps = $props();
</script>

<svelte:head>
  <meta name="robots" content="noindex" />
</svelte:head>

{@render children()}
