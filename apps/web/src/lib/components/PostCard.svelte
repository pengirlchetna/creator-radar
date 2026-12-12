<script lang="ts">
  import Avatar from "./Avatar.svelte";
  import { n, postDate, FORMAT_COLORS } from "$lib/format";
  import { NET, platformOf } from "$lib/platform.svelte";

  type Post = {
    id: string;
    handle: string;
    screenName: string;
    authorName: string | null;
    authorAvatar: string | null;
    authorFollowers: number | null;
    url: string;
    text: string;
    hook: string;
    createdAt: number;
    views: number | null;
    likes: number | null;
    reposts: number | null;
    replies: number | null;
    bookmarks: number | null;
    mediaType: string | null;
    isArticle: boolean;
    tracked: boolean;
    viral: boolean;
    topic: string | null;
    format: string | null;
    hookType: string | null;
    cta?: string | null;
    star?: boolean;
    outlier?: number | null;
  };
  let { post, rank, showAuthor = true }: { post: Post; rank?: number; showAuthor?: boolean } = $props();
  const kind = $derived(platformOf(post.id));
  const ig = $derived(kind !== "x");
  const yt = $derived(kind === "yt");
  const net = $derived(NET[kind]);
  const thumb = $derived(yt ? `https://i.ytimg.com/vi/${post.id.slice(3)}/mqdefault.jpg` : null);
  let copied = $state(false);
  let open = $state(false);

  const body = $derived.by(() => {
    const clean = post.text.replace(/https?:\/\/(t\.co|x\.com\/i\/article)\/\S+/g, "").trim();
    return (post.hook && clean.startsWith(post.hook) ? clean.slice(post.hook.length) : clean).trim();
  });

  async function copy() {
    await navigator.clipboard.writeText(post.hook);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<article class="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
  <header class="flex items-center gap-3">
    {#if rank}<span class="w-7 text-lg font-bold text-stone-400 tabular-nums">{rank}.</span>{/if}
    {#if showAuthor}
      <Avatar src={post.authorAvatar} name={post.authorName ?? post.screenName} size={32} />
      <div class="min-w-0 flex-1 leading-tight">
        <a href={post.tracked ? `/creators/${post.handle}` : net.profileUrl(post.screenName)} class="block truncate text-sm font-semibold text-stone-900 hover:underline"
          >{post.authorName ?? post.screenName}</a
        >
        <span class="text-xs text-stone-500"
          >@{post.screenName}{#if post.authorFollowers} · {n(post.authorFollowers)} {yt ? "subscribers" : "followers"}{/if}</span
        >
      </div>
    {:else}
      <div class="flex-1"></div>
    {/if}
    <span class="text-xs whitespace-nowrap text-stone-500">{postDate(post.createdAt)}</span>
  </header>

  {#if thumb}
    <a href={post.url} target="_blank" rel="noreferrer" class="block overflow-hidden rounded-lg bg-stone-100">
      <img src={thumb} alt="" loading="lazy" class="aspect-video w-full object-cover" />
    </a>
  {/if}

  <div>
    <p class="text-[15px] leading-snug font-semibold text-stone-900">{post.hook || "(no text)"}</p>
    {#if body}
      <p class="mt-1 text-sm whitespace-pre-line text-stone-600 {open ? '' : 'line-clamp-3'}">{body}</p>
      {#if body.length > 180}
        <button class="mt-1 text-xs font-medium text-moss-700 hover:underline" onclick={() => (open = !open)}
          >{open ? "Show less" : "Show more"}</button
        >
      {/if}
    {/if}
  </div>

  <div class="flex flex-wrap items-center gap-1.5">
    {#if post.format}
      <span class="chip" style="--c:{FORMAT_COLORS[post.format] ?? '#94a3b8'}">{post.format}</span>
    {/if}
    {#if post.hookType}<span class="chip-muted">Hook: {post.hookType}</span>{/if}
    {#if post.isArticle}<span class="chip-muted">X Article</span>{:else if post.mediaType}<span class="chip-muted">{post.mediaType}</span>{/if}
    {#if post.outlier && post.outlier >= 1.5}<span class="chip" style="--c:{post.outlier >= 3 ? '#dc2626' : '#d97706'}" title="Views over the channel's median of its latest 30 videos">{post.outlier >= 10 ? Math.round(post.outlier) : post.outlier.toFixed(1)}× channel median</span>{/if}
    {#if post.star}<span class="chip" style="--c:#d97706" title="Under 20k followers and 100k+ views">★ Star reel</span>{/if}
    {#if post.cta}<span class="chip-muted" title="The caption asks people to comment this word">Comment “{post.cta}”</span>{/if}
    {#if post.topic}<span class="chip-muted">{post.topic}</span>{/if}
  </div>

  <footer class="mt-auto flex items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-stone-600">
    <div class="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
      <span title="Views"><b class="text-stone-900">{n(post.views)}</b> views</span>
      {#if !yt}
        <span title="Likes"><b class="text-stone-900">{n(post.likes)}</b> likes</span>
        <span>{n(post.reposts)} {net.reposts}</span>
        <span>{n(post.replies)} {net.replies}</span>
      {:else if post.likes}
        <span title="Likes"><b class="text-stone-900">{n(post.likes)}</b> likes</span>
      {/if}
      {#if !ig}<span title="Bookmarks">{n(post.bookmarks)} saves</span>{/if}
    </div>
    <div class="flex shrink-0 gap-1">
      <button class="btn-ghost" onclick={copy} data-testid="copy-hook">{copied ? "Copied" : "Copy hook"}</button>
      <a class="btn-ghost" href={post.url} target="_blank" rel="noreferrer">Open ↗</a>
    </div>
  </footer>
</article>
