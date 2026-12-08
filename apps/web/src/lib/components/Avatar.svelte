<script lang="ts">
  let { src, name, size = 40 }: { src?: string | null; name: string; size?: number } = $props();
  let failed = $state(false);
  const initials = $derived(
    name
      .replace(/^@/, "")
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
  );
</script>

{#if src && !failed}
  <img
    {src}
    alt=""
    width={size}
    height={size}
    class="shrink-0 rounded-full bg-stone-200 object-cover"
    style="width:{size}px;height:{size}px"
    onerror={() => (failed = true)}
    referrerpolicy="no-referrer"
  />
{:else}
  <span
    class="grid shrink-0 place-items-center rounded-full bg-moss-100 font-semibold text-moss-800"
    style="width:{size}px;height:{size}px;font-size:{size * 0.36}px">{initials}</span
  >
{/if}
