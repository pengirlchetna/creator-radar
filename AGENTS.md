# This app

A web app and a mobile app that share one typed API. `apps/web` is SvelteKit:
pages plus the API in one process. `apps/mobile` is Expo (React Native) and
calls the same API. Both use oRPC through TanStack Query, so a procedure's input
and output types reach every screen.

## Commands

```sh
bun install                 # once, at the root
bun run dev                 # web + API on this computer only, http://localhost:5173 unless taken
bun run dev:phone           # the same, reachable from a phone on this network
bun run dev:mobile          # Expo; a for Android, i for iOS, w for the web preview
bun run check-types         # svelte-check + tsc; fix every error and warning
bun run build               # production web build into apps/web/build
bun run start               # serve it on $PORT (default 3000)
```

- `bun run dev` takes the next free port when another app holds 5173 and prints
  the one it took (`Local: http://localhost:5174/`). Read it from the log and
  open, expose and curl that port; 5173 would show the other app.
- Mobile reads the API from `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` (default
  `http://localhost:5173`; set it to the port `bun run dev` printed when that is
  another). A phone cannot reach `localhost`: run
  `bun run dev:phone` and use the machine's LAN address. Only then is the app
  open to the network.
- Add mobile packages with `bunx expo install <name>` in `apps/mobile`, never
  `bun add`, so versions match the Expo SDK.

## Where things go

```text
apps/web/src/routes/                         pages: +page.svelte, +layout.svelte
apps/web/src/routes/api/rpc/[...rest]/       the oRPC endpoint; do not change
apps/web/src/routes/api/health/              GET /api/health → { status: "ok" }; keep it
apps/web/src/routes/sitemap.xml/              every page without a [param] or (app); add detail slugs from the database
apps/web/src/routes/robots.txt/               allows all, names the sitemap
apps/web/src/routes/(app)/                   sign-in and signed-in pages: noindex, left out of the sitemap
apps/web/src/lib/server/procedures/<name>.ts one file per procedure
apps/web/src/lib/server/router.ts            every procedure, by name; mobile imports its type
apps/web/src/lib/rpc.ts                      orpc for web pages
apps/mobile/app/                             screens (expo-router): _layout.tsx, index.tsx
apps/mobile/lib/rpc.ts                       orpc for mobile screens
```

## Add a procedure

```ts
// apps/web/src/lib/server/procedures/todos.ts
import { os } from "@orpc/server";
import { z } from "zod";

export const addTodo = os
  .input(z.object({ title: z.string().min(1) }))
  .output(z.object({ id: z.string(), title: z.string() }))
  .handler(({ input }) => ({ id: crypto.randomUUID(), title: input.title }));
```

```ts
// apps/web/src/lib/server/router.ts
export const router = { ping, addTodo };
```

Web page:

```svelte
<script lang="ts">
  import { createMutation, useQueryClient } from "@tanstack/svelte-query";
  import { orpc } from "$lib/rpc";

  const queryClient = useQueryClient();
  const add = createMutation(() => ({
    ...orpc.addTodo.mutationOptions(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.key() }),
  }));
</script>

<form
  onsubmit={(event) => {
    event.preventDefault();
    add.mutate({ title: String(new FormData(event.currentTarget).get("title")) });
  }}
>
  <input name="title" required />
  <button>Add</button>
</form>
```

Mobile screen:

```tsx
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "react-native";
import { orpc } from "@/lib/rpc";

export default function Todos() {
  const queryClient = useQueryClient();
  const add = useMutation({
    ...orpc.addTodo.mutationOptions(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.key() }),
  });

  return (
    <Button title="Add" onPress={() => add.mutate({ title: "Buy milk" })} />
  );
}
```

- A form is a real `<form>`; a lead form's email and phone inputs are
  `type="email"` and `type="tel"`, so Runable's site script counts it.
- Validate every input with zod; declare `.output()` too.
- Throw `ORPCError` from `@orpc/server` for expected failures
  (`new ORPCError("NOT_FOUND")`); both clients receive its code.
- Server code reads `process.env`, not `$env/*`, and imports its own files by
  relative path: mobile type-checks the router's files too.
- Outside a query, call a procedure directly: `orpc.ping.call({ name })`.
- Plain HTTP routes (webhooks, streaming) go in
  `apps/web/src/routes/api/<name>/+server.ts`.

## Deploy

- `Dockerfile` builds `apps/web` and serves it on `$PORT` 8080 as the `bun`
  user. `website.json` names the site, its `mode` (`serverless` or `always-on`),
  port and health path.
- Secrets come from the environment at runtime, never from the image: `.env`
  files and `.runable/` stay out of the build (`.dockerignore`).
- The mobile app is not deployed; it points at the deployed web URL.
