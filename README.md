# App template

The app every Runable agent starts from: a SvelteKit web app and an Expo mobile
app sharing one typed API.

When someone asks the agent for a website or an app, the agent copies this
folder, installs it, and builds on it. `apps/web` is one SvelteKit process with
pages and API procedures; `apps/mobile` is an Expo app that calls the same
procedures. Both reach the API through oRPC and TanStack Query, so a change to a
procedure's types shows up in every screen. It runs with no Runable services,
and it already carries what deploying needs: a `Dockerfile` and a
`website.json`.

```mermaid
flowchart LR
  WebPage["apps/web +page.svelte"] -- "createQuery(orpc.ping.queryOptions)" --> Handler["apps/web routes/api/rpc/[...rest]"]
  Screen["apps/mobile app/index.tsx"] -- "useQuery(orpc.ping.queryOptions)" --> Handler
  Handler --> Router["apps/web lib/server/router"] --> Ping["procedures/ping.ts"]
  Screen -. "import type { Router }" .-> Router
```

## Use it

```sh
mkdir -p /Users/chetnasharma/Documents/Runable Staging/apps && cp -RH /Users/chetnasharma/.runable-staging/templates/app /Users/chetnasharma/Documents/Runable Staging/apps/acme && chmod -R u+w /Users/chetnasharma/Documents/Runable Staging/apps/acme
cd /Users/chetnasharma/Documents/Runable Staging/apps/acme
bun install
bun run dev          # web + API on :5173, or the next free port; use the one it prints below
bun run dev:mobile   # Expo on :8081
curl -X POST localhost:5173/api/rpc/ping -H 'content-type: application/json' \
  -d '{"json":{"name":"Runable"}}'
# {"json":{"message":"Hello, Runable.","at":"2026-10-01T09:00:00.000Z"}}
```

- The agent's guide inside the app is [AGENTS.md](AGENTS.md).
- This Mac keeps a read-only copy at `/Users/chetnasharma/.runable-staging/templates/app`, synced from Runable. It
  has no `bun.lock`, so `bun install` in a copy downloads its packages.
- Mobile imports only the router's type (`@app/web/router`); the API allows
  cross-origin calls (oRPC's `CORSPlugin`) for Expo's web preview.
- `docker build .` installs only `@app/web`, builds it with
  `@sveltejs/adapter-node`, and ships `build/` alone, run by Bun as `bun`.
- Pinned to Expo SDK 57: React Native 0.86.3, React 19.2.3. Both apps pin
  `@tanstack/query-core` 5.103.1 so oRPC and TanStack Query share one core.

## Not here yet

Database, storage, mail, sign-in, desktop.
